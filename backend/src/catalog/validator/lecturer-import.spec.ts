import { describe, expect, it } from "vitest";
import { LecturerImportValidator } from "./lecturer-import.validator";
import { ImportFileParser } from "../service/import-file.parser";

const context = {
  lecturers: [],
  accounts: [],
  departments: [{ id: "dept", code: "CNPM", name: "Công nghệ phần mềm" }],
  areas: [
    {
      id: "area",
      name: "Phần mềm",
      description: null,
      isActive: true,
      createdAt: new Date(),
    },
  ],
};
const raw = {
  lecturerCode: "001GV",
  fullName: "Nguyễn Văn Mẫu",
  departmentCode: "CNPM",
  researchAreas: "Phần mềm",
  maxStudents: "5",
};
const normalize = (values = raw) =>
  LecturerImportValidator.normalize(values, 2);
describe("lecturer import", () => {
  it("accepts new codes with no email and preserves leading zeros", () => {
    expect(
      LecturerImportValidator.validate([normalize()], context)[0],
    ).toMatchObject({
      action: "CREATE",
      status: "VALID",
      errors: [],
      values: { lecturerCode: "001GV", email: null, maxStudents: 5 },
    });
  });
  it("rejects unknown departments, areas and invalid quotas", () => {
    const row = normalize({
      ...raw,
      departmentCode: "missing",
      researchAreas: "missing",
      maxStudents: "-1",
    });
    expect(
      LecturerImportValidator.validate([row], context)[0].errors.map(
        (e) => e.code,
      ),
    ).toEqual(
      expect.arrayContaining([
        "DEPARTMENT_NOT_FOUND",
        "AREAS_INVALID",
        "QUOTA_INVALID",
      ]),
    );
  });
  it("marks all duplicate codes and emails, blocking conflicting accounts", () => {
    const rows = [
      normalize({ ...raw, email: "same@example.test" } as typeof raw),
      normalize({ ...raw, email: "same@example.test" } as typeof raw),
    ];
    const result = LecturerImportValidator.validate(rows, {
      ...context,
      accounts: [
        { id: "other", username: "001GV", email: "same@example.test" },
      ],
    });
    for (const row of result)
      expect(row.errors.map((e) => e.code)).toEqual(
        expect.arrayContaining([
          "DUPLICATE_IN_FILE",
          "EMAIL_DUPLICATE_IN_FILE",
          "ACCOUNT_CONFLICT",
          "EMAIL_TAKEN",
        ]),
      );
  });
  it("plans an update for an existing lecturer and permits their email", () => {
    const lecturer = {
      id: "lecturer",
      userId: "user",
      lecturerCode: "001GV",
      fullName: "Cũ",
      departmentId: "dept",
      titleId: null,
      phone: null,
      isActive: true,
      maxStudents: 3,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const row = LecturerImportValidator.normalize(
      { ...raw, email: "own@example.test" },
      2,
    );
    expect(
      LecturerImportValidator.validate([row], {
        ...context,
        lecturers: [lecturer],
        accounts: [
          { id: "user", username: "001GV", email: "own@example.test" },
        ],
      })[0],
    ).toMatchObject({ action: "UPDATE", lecturerId: "lecturer", errors: [] });
  });
  it("reads lecturer CSV headers and rejects student-only files", async () => {
    const buffer = Buffer.from(
      "lecturerCode,fullName,departmentCode,researchAreas,maxStudents\n001GV,Nguyễn Văn Mẫu,CNPM,Phần mềm,5",
    );
    const file = {
      originalname: "lecturers.csv",
      mimetype: "text/csv",
      size: buffer.length,
      buffer,
    };
    expect(
      (await ImportFileParser.parse(file, "lecturer"))[0].lecturerCode,
    ).toBe("001GV");
    await expect(ImportFileParser.parse(file, "student")).rejects.toThrow(
      "Thiếu cột",
    );
  });
});

describe("lecturer import: title, degree, rank and quota (UC05)", () => {
  const titles = [
    { name: "Giảng viên chính", abbreviation: "GVC" },
    { name: "Giảng viên", abbreviation: "GV" },
  ];
  const existing = {
    id: "lecturer",
    userId: "user",
    lecturerCode: "001GV",
    maxStudents: 6,
  };
  const run = (
    extra: Record<string, unknown> = {},
    over: Record<string, unknown> = {},
  ) =>
    LecturerImportValidator.validate(
      [normalize({ ...raw, ...extra } as typeof raw)],
      { ...context, titles, ...over },
    )[0];
  it("keeps the optional columns empty when the file does not have them", () => {
    const row = run();
    expect(row.errors).toEqual([]);
    expect(row.values).toMatchObject({
      title: null,
      academicDegree: null,
      academicRank: null,
    });
  });
  it.each([
    ["Thạc sĩ", "MASTER"],
    ["ThS", "MASTER"],
    ["thac si", "MASTER"],
    ["MASTER", "MASTER"],
    ["Tiến sĩ", "DOCTOR"],
    ["TS", "DOCTOR"],
    ["PhD", "DOCTOR"],
  ])("reads the degree %s as %s", (text, expected) => {
    const row = run({ academicDegree: text });
    expect(row.values.academicDegree).toBe(expected);
    expect(row.errors).toEqual([]);
  });
  it.each([
    ["Không có", "NONE"],
    ["NONE", "NONE"],
    ["Phó giáo sư", "ASSOCIATE_PROFESSOR"],
    ["PGS", "ASSOCIATE_PROFESSOR"],
    ["Giáo sư", "PROFESSOR"],
    ["gs", "PROFESSOR"],
  ])("reads the rank %s as %s", (text, expected) => {
    const row = run({ academicRank: text });
    expect(row.values.academicRank).toBe(expected);
    expect(row.errors).toEqual([]);
  });
  it("matches a title by name or abbreviation, ignoring case", () => {
    expect(run({ title: "giảng viên chính" }).errors).toEqual([]);
    expect(run({ title: "gvc" }).errors).toEqual([]);
  });
  it("rejects a title, degree or rank it cannot map, naming the field", () => {
    const row = run({
      title: "Cố vấn",
      academicDegree: "Cử nhân",
      academicRank: "Viện sĩ",
    });
    expect(row.errors.map((e) => e.code)).toEqual(
      expect.arrayContaining(["TITLE_NOT_FOUND", "DEGREE_INVALID", "RANK_INVALID"]),
    );
    expect(row.action).toBe("ERROR");
    expect(row.values.academicDegree).toBe("Cử nhân");
  });
  it("treats every title as unknown when the title catalog is unavailable", () => {
    expect(
      run({ title: "Giảng viên" }, { titles: undefined }).errors.map(
        (e) => e.code,
      ),
    ).toContain("TITLE_NOT_FOUND");
  });
  it("blocks lowering the quota below the students currently advised", () => {
    const over = { lecturers: [existing], assigned: { lecturer: 4 } };
    const low = run({ maxStudents: "3" }, over);
    expect(low.action).toBe("ERROR");
    expect(low.errors.map((e) => e.code)).toContain("QUOTA_BELOW_ASSIGNED");
    expect(low.errors.find((e) => e.code === "QUOTA_BELOW_ASSIGNED")?.message).toContain(
      "(4)",
    );
    expect(run({ maxStudents: "4" }, over).errors).toEqual([]);
    expect(run({ maxStudents: "6" }, over).errors).toEqual([]);
    expect(run({ maxStudents: "10" }, over).errors).toEqual([]);
  });
  it("does not apply the lowering rule when the quota is not being lowered", () => {
    // Đã vượt chỉ tiêu từ trước (tải 9 > chỉ tiêu 6): giữ nguyên chỉ tiêu vẫn hợp lệ.
    const over = { lecturers: [existing], assigned: { lecturer: 9 } };
    expect(run({ maxStudents: "6" }, over).errors).toEqual([]);
  });
  it("does not apply the lowering rule to a lecturer who is not in the system yet", () => {
    expect(run({ maxStudents: "0" }).errors).toEqual([]);
  });
  it("accepts quotas from 0 to 500 and rejects anything above", () => {
    expect(run({ maxStudents: "500" }).errors).toEqual([]);
    const row = run({ maxStudents: "501" });
    expect(row.errors.map((e) => e.code)).toContain("QUOTA_INVALID");
    expect(row.errors.find((e) => e.code === "QUOTA_INVALID")?.message).toContain(
      "500",
    );
    expect(run({ maxStudents: "2.5" }).errors.map((e) => e.code)).toContain(
      "QUOTA_INVALID",
    );
  });
  it("explains how to fix a numeric lecturer code", () => {
    const row = LecturerImportValidator.validate(
      [LecturerImportValidator.normalize({ ...raw, lecturerCode: 12345 }, 2)],
      context,
    )[0];
    expect(
      row.errors.find((e) => e.code === "CODE_MUST_BE_TEXT")?.message,
    ).toContain("Văn bản");
  });
  it("reads the optional columns from a CSV and from Vietnamese headers", async () => {
    const buffer = Buffer.from(
      "lecturerCode,fullName,departmentCode,researchAreas,maxStudents,title,academicDegree,academicRank\n001GV,Nguyễn Văn Mẫu,CNPM,Phần mềm,5,GVC,Tiến sĩ,PGS",
    );
    const parsed = await ImportFileParser.parse(
      {
        originalname: "lecturers.csv",
        mimetype: "text/csv",
        size: buffer.length,
        buffer,
      },
      "lecturer",
    );
    const row = LecturerImportValidator.normalize(parsed[0], parsed[0].__sourceRow);
    expect(row.values).toMatchObject({
      title: "GVC",
      academicDegree: "DOCTOR",
      academicRank: "ASSOCIATE_PROFESSOR",
    });
    const vietnamese = LecturerImportValidator.normalize(
      { ...raw, "Chức danh": "GV", "Học vị": "ThS", "Học hàm": "GS" },
      2,
    );
    expect(vietnamese.values).toMatchObject({
      title: "GV",
      academicDegree: "MASTER",
      academicRank: "PROFESSOR",
    });
  });
});
