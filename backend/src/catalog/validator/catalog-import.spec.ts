import { describe, expect, it } from "vitest";
import * as ExcelJS from "exceljs";
import { CatalogInputValidator } from "./catalog.validator";
import { studentSchema } from "../dto/catalog.dto";
import {
  ImportRowValidator,
  type ImportValidationContext,
} from "./import-row.validator";
import { ImportConfirmationValidator } from "./import-confirmation.validator";
import { ImportFileParser, decodeCsv } from "../service/import-file.parser";
import type { StudentImportRow } from "../dto/catalog.dto";
const context: ImportValidationContext = {
  trainingSystem: { id: "sys1", code: "CQ", name: "Chính quy" },
  threshold: 2,
  students: [
    {
      id: "existing-student",
      studentCode: "001234567",
      trainingSystemId: "sys1",
      userId: "existing-account",
      inTerm: false,
    },
  ],
  accounts: [],
};
const raw = {
  studentCode: "001234567",
  fullName: "Nguyễn Văn An",
  className: "CNTT 1",
  gpa: "3.2",
  email: "",
  phone: "",
  trainingSystemCode: "CQ",
};
const normalized = (value: Record<string, unknown> = raw) =>
  ImportRowValidator.normalize(value, 2, "CQ");
describe("CatalogInputValidator", () => {
  it("validates pagination filters with bounded page size and aliases", () => {
    expect(
      CatalogInputValidator.query({ limit: "25", academicEligible: "false" }),
    ).toMatchObject({ page: 1, pageSize: 25, academicEligible: false });
    expect(() => CatalogInputValidator.query({ page: "0" })).toThrow();
    expect(() => CatalogInputValidator.query({ pageSize: "1000" })).toThrow();
  });
  it("requires supplied GPA and valid contact fields while permitting absent email", () => {
    const fields = {
      ...raw,
      trainingSystemId: "11111111-1111-4111-8111-111111111111",
    };
    expect(
      CatalogInputValidator.parse(studentSchema, fields).email,
    ).toBeUndefined();
    expect(() =>
      CatalogInputValidator.parse(studentSchema, { ...fields, gpa: "" }),
    ).toThrow();
    expect(() =>
      CatalogInputValidator.parse(studentSchema, { ...fields, gpa: "   " }),
    ).toThrow();
    expect(() =>
      CatalogInputValidator.parse(studentSchema, { ...fields, email: "bad" }),
    ).toThrow();
  });
});
describe("ImportRowValidator", () => {
  it("plans account creation for an unknown student", () => {
    const result = ImportRowValidator.validate([normalized()], {
      ...context,
      students: [],
    })[0];
    expect(result).toMatchObject({
      action: "CREATE",
      status: "VALID",
      errors: [],
    });
    expect(result.studentId).toBeUndefined();
  });
  it("rejects creation when the code already belongs to another account", () => {
    const result = ImportRowValidator.validate([normalized()], {
      ...context,
      students: [],
      accounts: [{ id: "other", username: raw.studentCode, email: null }],
    })[0];
    expect(result.action).toBe("ERROR");
    expect(result.errors.some((e) => e.code === "ACCOUNT_CONFLICT")).toBe(true);
  });
  it("accepts an existing student and clears stale identifiers from an old preview", () => {
    const result = ImportRowValidator.validate(
      [
        {
          ...normalized(),
          action: "CREATE",
          studentId: "untrusted-stale-id",
        },
      ],
      context,
    )[0];
    expect(result).toMatchObject({
      action: "UPDATE",
      studentId: "existing-student",
      errors: [],
    });
  });
  it("preserves leading zeros and missing contacts without inventing GPA", () => {
    const row = normalized();
    expect(row.values).toMatchObject({
      studentCode: "001234567",
      gpa: 3.2,
      email: null,
      phone: null,
    });
    expect(ImportRowValidator.validate([row], context)[0].errors).toHaveLength(
      0,
    );
    const missing = ImportRowValidator.validate(
      [normalized({ ...raw, gpa: "" })],
      context,
    )[0];
    expect(missing.values.gpa).toBeNull();
    expect(missing.errors.some((e) => e.field === "gpa")).toBe(true);
  });
  it("reports numeric Excel identifiers, duplicate rows, GPA and program errors", () => {
    const rows = ImportRowValidator.validate(
      [
        normalized({
          ...raw,
          studentCode: 12345,
          gpa: 1,
          trainingSystemCode: "LT",
        }),
        normalized({ ...raw, studentCode: 12345 }),
      ],
      context,
    );
    expect(rows[0].errors.map((e) => e.code)).toEqual(
      expect.arrayContaining([
        "CODE_MUST_BE_TEXT",
        "DUPLICATE_IN_FILE",
        "GPA_INELIGIBLE",
        "PROGRAM_MISMATCH",
      ]),
    );
    expect(rows[1].status).toBe("ERROR");
  });
  it("recognizes already-rostered students and allows their own email, rejecting another owner", () => {
    const previous = {
      ...context,
      students: [
        {
          id: "s1",
          studentCode: raw.studentCode,
          userId: "u1",
          trainingSystemId: "sys1",
          inTerm: true,
        },
      ],
      accounts: [
        { id: "u1", username: raw.studentCode, email: "old@example.com" },
        { id: "u2", username: "other", email: "taken@example.com" },
      ],
    };
    expect(
      ImportRowValidator.validate(
        [normalized({ ...raw, email: "old@example.com" })],
        previous,
      )[0].action,
    ).toBe("SKIP");
    expect(
      ImportRowValidator.validate(
        [normalized({ ...raw, email: "taken@example.com" })],
        previous,
      )[0].errors.some((e) => e.code === "EMAIL_TAKEN"),
    ).toBe(true);
  });
  it("marks duplicate emails on every conflicting row and rejects an unknown eligibility value", () => {
    const rows = ImportRowValidator.validate(
      [
        normalized({ ...raw, email: "same@example.com" }),
        normalized({
          ...raw,
          studentCode: "000000002",
          email: "same@example.com",
          academicEligible: "maybe",
        }),
      ],
      context,
    );
    expect(
      rows.every((r) =>
        r.errors.some((e) => e.code === "EMAIL_DUPLICATE_IN_FILE"),
      ),
    ).toBe(true);
    expect(rows[1].errors.some((e) => e.code === "ACADEMIC_FLAG_INVALID")).toBe(
      true,
    );
  });
});
describe("ImportRowValidator GPA parsing", () => {
  it.each([
    ["3.20", 3.2],
    ["3,20", 3.2],
    [" 3,5 ", 3.5],
    [3.2, 3.2],
    ["4", 4],
  ])("reads %s as %s", (input, expected) => {
    expect(ImportRowValidator.parseGpa(input)).toBe(expected);
  });
  it("treats a blank cell as no GPA and keeps garbage invalid", () => {
    expect(ImportRowValidator.parseGpa("")).toBeNull();
    expect(ImportRowValidator.parseGpa("   ")).toBeNull();
    expect(ImportRowValidator.parseGpa(undefined)).toBeNull();
    expect(Number.isNaN(ImportRowValidator.parseGpa("3,2,1"))).toBe(true);
    expect(Number.isNaN(ImportRowValidator.parseGpa("ba"))).toBe(true);
  });
  it("accepts a decimal comma through the full row validation and still range-checks it", () => {
    const ok = ImportRowValidator.validate(
      [normalized({ ...raw, gpa: "3,20" })],
      context,
    )[0];
    expect(ok.values.gpa).toBe(3.2);
    expect(ok.errors).toEqual([]);
    const high = ImportRowValidator.validate(
      [normalized({ ...raw, gpa: "4,5" })],
      context,
    )[0];
    expect(high.errors.map((e) => e.code)).toContain("GPA_INVALID");
    const junk = ImportRowValidator.validate(
      [normalized({ ...raw, gpa: "3,2,1" })],
      context,
    )[0];
    expect(junk.errors.map((e) => e.code)).toContain("GPA_INVALID");
  });
  it("explains how to fix a numeric identifier instead of only naming the problem", () => {
    const row = ImportRowValidator.validate(
      [normalized({ ...raw, studentCode: 1234567 })],
      { ...context, students: [] },
    )[0];
    const message = row.errors.find((e) => e.code === "CODE_MUST_BE_TEXT")?.message;
    expect(message).toContain("Văn bản");
    expect(message).toContain("tệp mẫu");
  });
});
describe("ImportRowValidator duplicate handling (UC04)", () => {
  const profile = {
    fullName: "Nguyễn Văn An",
    className: "CNTT 1",
    majorName: "",
    cohort: "",
    gpa: 3.2,
    academicEligible: true,
    phone: null,
    email: null,
  };
  const existing = (over: Record<string, unknown> = {}) => ({
    id: "s1",
    studentCode: raw.studentCode,
    userId: "u1",
    trainingSystemId: "sys1",
    inTerm: false,
    profile,
    ...over,
  });
  const run = (value: Record<string, unknown>, student = existing()) =>
    ImportRowValidator.validate([normalized(value)], {
      ...context,
      students: [student],
    })[0];
  it("flags a student already in this term and finds nothing to change when identical", () => {
    const row = run(raw, existing({ inTerm: true }));
    expect(row).toMatchObject({ action: "SKIP", inTerm: true, changes: [] });
    expect(row.warnings).toEqual([
      expect.objectContaining({ code: "ALREADY_IN_TERM" }),
    ]);
  });
  it("lists exactly the fields an update would overwrite", () => {
    const row = run(
      {
        ...raw,
        fullName: "Nguyễn Văn Bình",
        gpa: "3,55",
        phone: "0912345678",
        majorName: "Công nghệ thông tin",
      },
      existing({ inTerm: true }),
    );
    expect(row.changes).toEqual([
      {
        field: "fullName",
        label: "Họ tên",
        from: "Nguyễn Văn An",
        to: "Nguyễn Văn Bình",
      },
      {
        field: "majorName",
        label: "Ngành",
        from: "—",
        to: "Công nghệ thông tin",
      },
      { field: "gpa", label: "GPA", from: "3.20", to: "3.55" },
      { field: "phone", label: "Điện thoại", from: "—", to: "0912345678" },
    ]);
  });
  it("does not report blank optional columns as changes because they keep the stored value", () => {
    const row = run(
      { ...raw, email: "", phone: "" },
      existing({
        inTerm: true,
        profile: {
          ...profile,
          phone: "0900000000",
          email: "a@b.vn",
          majorName: "KTPM",
          cohort: "K64",
        },
      }),
    );
    expect(row.changes).toEqual([]);
  });
  it("warns about other active terms only for students not yet in this term", () => {
    const otherTerms = [{ code: "DA1", name: "Đợt 1", status: "IN_PROGRESS" }];
    const row = run(raw, existing({ otherTerms }));
    expect(row.action).toBe("UPDATE");
    expect(row.warnings).toEqual([
      expect.objectContaining({ code: "IN_OTHER_TERM", terms: otherTerms }),
    ]);
    expect(row.warnings?.[0].message).toContain("DA1");
    const joined = run(raw, existing({ inTerm: true, otherTerms }));
    expect(joined.warnings?.map((w) => w.code)).toEqual(["ALREADY_IN_TERM"]);
  });
  it("clears warnings, changes and the in-term flag carried over from an old preview", () => {
    const stale = {
      ...normalized(),
      inTerm: true,
      changes: [],
      warnings: [{ code: "ALREADY_IN_TERM" as const, message: "cũ" }],
    };
    const row = ImportRowValidator.validate([stale], {
      ...context,
      students: [],
    })[0];
    expect(row.inTerm).toBeUndefined();
    expect(row.changes).toBeUndefined();
    expect(row.warnings).toBeUndefined();
  });
});
describe("ImportConfirmationValidator", () => {
  it("accepts valid mutable terms and rejects locked, completed and unconfigured terms", () => {
    expect(() =>
      ImportConfirmationValidator.term({
        trainingSystemId: "sys1",
        isLocked: false,
        status: "DRAFT",
      }),
    ).not.toThrow();
    expect(() =>
      ImportConfirmationValidator.term({
        trainingSystemId: "sys1",
        isLocked: true,
        status: "DRAFT",
      }),
    ).toThrow();
    expect(() =>
      ImportConfirmationValidator.term({
        trainingSystemId: null,
        isLocked: false,
        status: "DRAFT",
      }),
    ).toThrow();
  });
  it("requires strict completeness but explicitly permits partial valid-only confirmation", () => {
    const rows = ImportRowValidator.validate(
      [
        normalized(),
        {
          ...normalized({ ...raw, studentCode: "0002", gpa: "" }),
          rowNumber: 3,
        },
      ],
      context,
    );
    expect(() => ImportConfirmationValidator.rows(rows, "STRICT")).toThrow();
    expect(() =>
      ImportConfirmationValidator.rows(rows, "VALID_ONLY"),
    ).not.toThrow();
    expect(() =>
      ImportConfirmationValidator.rows(
        rows.filter((r) => r.errors.length),
        "VALID_ONLY",
      ),
    ).toThrow();
  });
});
describe("ImportConfirmationValidator duplicate choices", () => {
  const row = (over: Partial<StudentImportRow>): StudentImportRow => ({
    ...normalized(),
    ...over,
  });
  const inTermRow = (changes: StudentImportRow["changes"]) =>
    row({
      action: "SKIP",
      inTerm: true,
      changes,
      warnings: [{ code: "ALREADY_IN_TERM", message: "đã có" }],
    });
  const otherTermRow = row({
    action: "UPDATE",
    warnings: [{ code: "IN_OTHER_TERM", message: "đợt khác" }],
  });
  const change = [{ field: "gpa", label: "GPA", from: "3.00", to: "3.50" }];
  it("defaults to skipping duplicates and importing students from other terms", () => {
    expect(ImportConfirmationValidator.options(undefined)).toEqual({
      inTerm: "SKIP",
      otherTerm: "INCLUDE",
    });
    expect(ImportConfirmationValidator.options({ inTerm: undefined })).toEqual({
      inTerm: "SKIP",
      otherTerm: "INCLUDE",
    });
    expect(
      ImportConfirmationValidator.options({ inTerm: "UPDATE", otherTerm: "SKIP" }),
    ).toEqual({ inTerm: "UPDATE", otherTerm: "SKIP" });
  });
  it("rejects choices it does not know", () => {
    expect(() => ImportConfirmationValidator.options({ inTerm: "DELETE" })).toThrow(
      "inTerm",
    );
    expect(() =>
      ImportConfirmationValidator.options({ otherTerm: "MAYBE" }),
    ).toThrow("otherTerm");
  });
  it("turns a skipped duplicate into an update only when the file changes something", () => {
    const options = { inTerm: "UPDATE", otherTerm: "INCLUDE" } as const;
    expect(
      ImportConfirmationValidator.resolve([inTermRow(change)], options)[0].action,
    ).toBe("UPDATE");
    expect(
      ImportConfirmationValidator.resolve([inTermRow([])], options)[0].action,
    ).toBe("SKIP");
    expect(
      ImportConfirmationValidator.resolve(
        [inTermRow(change)],
        { inTerm: "SKIP", otherTerm: "INCLUDE" },
      )[0].action,
    ).toBe("SKIP");
  });
  it("turns an update for a student in another active term into a skip when asked", () => {
    expect(
      ImportConfirmationValidator.resolve([otherTermRow], {
        inTerm: "SKIP",
        otherTerm: "SKIP",
      })[0].action,
    ).toBe("SKIP");
    expect(
      ImportConfirmationValidator.resolve([otherTermRow], {
        inTerm: "SKIP",
        otherTerm: "INCLUDE",
      })[0].action,
    ).toBe("UPDATE");
  });
  it("never touches rows that already have errors and does not mutate its input", () => {
    const bad = row({
      action: "ERROR",
      status: "ERROR",
      errors: [{ field: "gpa", code: "GPA_INVALID", message: "x" }],
      warnings: [{ code: "IN_OTHER_TERM", message: "đợt khác" }],
    });
    const rows = [bad, inTermRow(change)];
    const out = ImportConfirmationValidator.resolve(rows, {
      inTerm: "UPDATE",
      otherTerm: "SKIP",
    });
    expect(out[0]).toBe(bad);
    expect(out[1].action).toBe("UPDATE");
    expect(rows[1].action).toBe("SKIP");
  });
});
describe("decodeCsv", () => {
  const text = "studentCode,fullName\r\n001234567,Nguyễn Văn Mẫu";
  const supportsWindows1258 = (() => {
    try {
      new TextDecoder("windows-1258");
      return true;
    } catch {
      return false;
    }
  })();
  it("reads UTF-8 with and without a byte order mark", () => {
    expect(decodeCsv(Buffer.from("\uFEFF" + text, "utf8"))).toBe(text);
    expect(decodeCsv(Buffer.from(text, "utf8"))).toBe(text);
  });
  it("reads UTF-16 files saved as Unicode text by Excel", () => {
    const little = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from(text, "utf16le"),
    ]);
    expect(decodeCsv(little)).toBe(text);
    const body = Buffer.from(text, "utf16le");
    const big = Buffer.concat([Buffer.from([0xfe, 0xff]), body.swap16()]);
    expect(decodeCsv(big)).toBe(text);
  });
  // Bản Node không có đủ bảng mã (small-icu) sẽ rơi vào nhánh latin1, nên bỏ qua ca này ở đó.
  (supportsWindows1258 ? it : it.skip)(
    "falls back to Windows-1258 when the bytes are not valid UTF-8",
    () => {
      // "Nguyễn Văn Mẫu" in Windows-1258: dấu thanh là ký tự ghép riêng.
      const ansi = Buffer.from([
        0x4e, 0x67, 0x75, 0x79, 0xea, 0xde, 0x6e, 0x20, 0x56, 0xe3, 0x6e, 0x20,
        0x4d, 0xe2, 0xde, 0x75,
      ]);
      expect(decodeCsv(ansi)).toBe("Nguyễn Văn Mẫu".normalize("NFC"));
    },
  );
  it("does not choke on a stray odd byte after a UTF-16BE mark", () => {
    expect(
      decodeCsv(Buffer.from([0xfe, 0xff, 0x00, 0x41, 0x00])),
    ).toBe("A");
  });
});
describe("ImportFileParser", () => {
  it("keeps CSV physical record starts after blank lines and quoted CRLF without trusting a file metadata column", async () => {
    const buffer = Buffer.from(
      'studentCode,fullName,className,gpa,__sourceRow\r\n\r\n001234567,"Nguyễn Văn\r\nMẫu",CNTT,3.2,999\r\n\r\n001234568,Sinh Viên Thiếu GPA,CNTT,,999',
      "utf8",
    );
    const parsed = await ImportFileParser.parse({
      originalname: "blank-lines.csv",
      mimetype: "text/csv",
      size: buffer.length,
      buffer,
    });
    expect(parsed.map((r) => r.__sourceRow)).toEqual([3, 6]);
    expect(parsed[0].fullName).toBe("Nguyễn Văn\r\nMẫu");
    const rows = ImportRowValidator.validate(
      parsed.map((r) => ImportRowValidator.normalize(r, r.__sourceRow, "CQ")),
      context,
    );
    expect(rows[1].rowNumber).toBe(6);
    expect(rows[1].errors.some((e) => e.field === "gpa")).toBe(true);
  });
  it("keeps worksheet row numbers across sparse blank rows and ignores newlines inside a cell", async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("SV");
    sheet.getRow(1).values = ["studentCode", "fullName", "className", "gpa"];
    sheet.getRow(3).values = ["001234567", "Nguyễn Văn\nMẫu", "CNTT", 3.2];
    sheet.getRow(7).values = ["001234568", "Sinh Viên Thiếu GPA", "CNTT", ""];
    const buffer = Buffer.from(await book.xlsx.writeBuffer());
    const parsed = await ImportFileParser.parse({
      originalname: "sparse.xlsx",
      mimetype:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      size: buffer.length,
      buffer,
    });
    expect(parsed.map((r) => r.__sourceRow)).toEqual([3, 7]);
    const rows = ImportRowValidator.validate(
      parsed.map((r) => ImportRowValidator.normalize(r, r.__sourceRow, "CQ")),
      context,
    );
    expect(rows[1].rowNumber).toBe(7);
    expect(rows[1].status).toBe("ERROR");
  });
  it("handles quoted CSV, BOM and multiline fields and rejects broken files", async () => {
    expect(
      ImportFileParser.csv('\uFEFFcode,name\r\n001,"An, Bình\nChi"')[1],
    ).toEqual(["001", "An, Bình\nChi"]);
    expect(() => ImportFileParser.csv('code,name\n001,"broken')).toThrow();
    await expect(
      ImportFileParser.parse({
        originalname: "wrong.pdf",
        mimetype: "application/pdf",
        size: 1,
        buffer: Buffer.from("a"),
      }),
    ).rejects.toThrow("CSV");
  });
  it("reads a semicolon CSV with decimal-comma GPA saved as UTF-16 by Excel", async () => {
    const csv =
      "studentCode;fullName;className;gpa\r\n001234567;Nguyễn Văn Mẫu;CNTT;3,20\r\n";
    const buffer = Buffer.concat([
      Buffer.from([0xff, 0xfe]),
      Buffer.from(csv, "utf16le"),
    ]);
    const parsed = await ImportFileParser.parse({
      originalname: "excel.csv",
      mimetype: "text/csv",
      size: buffer.length,
      buffer,
    });
    const row = ImportRowValidator.normalize(parsed[0], parsed[0].__sourceRow, "CQ");
    expect(row.values).toMatchObject({
      studentCode: "001234567",
      fullName: "Nguyễn Văn Mẫu",
      gpa: 3.2,
    });
  });
  it("produces a real XLSX template that round-trips leading-zero identifiers", async () => {
    const buffer = await ImportFileParser.template("xlsx");
    expect(buffer.subarray(0, 2).toString()).toBe("PK");
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    expect(book.worksheets[0].getCell("A2").value).toBe("001234567");
    const rows = await ImportFileParser.parse({
      originalname: "template.xlsx",
      mimetype:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      size: buffer.length,
      buffer,
    });
    expect(rows[0].studentCode).toBe("001234567");
    expect(rows[0].gpa).toBe(3.2);
  });
});
