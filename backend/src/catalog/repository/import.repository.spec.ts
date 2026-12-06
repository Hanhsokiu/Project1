import { describe, expect, it, vi } from "vitest";
import {
  IMPORT_TRANSACTION_TIMEOUT_MS,
  ImportRepository,
  ImportUnitOfWork,
} from "./import.repository";
import type { LecturerImportRow, StudentImportRow } from "../dto/catalog.dto";

/** Bản ghi giả: data có thể là mảng (createMany) hoặc một đối tượng (update). */
type Row = { [key: string]: unknown; id: string };
type Call = { op: string; args: { data: Row[] & Row; where: Row } };
/** CSDL giả ghi lại từng lệnh để kiểm tra số lượt gọi, thứ tự và nội dung dữ liệu. */
function fakeDb(extra: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  const op = (name: string) =>
    vi.fn(async (args: unknown) => {
      calls.push({ op: name, args: args as Call["args"] });
      return { count: 0 };
    });
  const db = {
    role: {
      findUnique: vi.fn(async ({ where }: { where: { name: string } }) => ({
        id: `role-${where.name}`,
        name: where.name,
      })),
    },
    userAccount: {
      createMany: op("userAccount.createMany"),
      update: op("userAccount.update"),
    },
    userRole: { createMany: op("userRole.createMany") },
    student: {
      createMany: op("student.createMany"),
      update: op("student.update"),
      findMany: vi.fn(async () => []),
    },
    termStudent: { createMany: op("termStudent.createMany") },
    lecturer: {
      createMany: op("lecturer.createMany"),
      update: op("lecturer.update"),
    },
    lecturerArea: {
      createMany: op("lecturerArea.createMany"),
      deleteMany: op("lecturerArea.deleteMany"),
    },
    ...extra,
  };
  return {
    db,
    calls,
    named: (name: string) => calls.filter((c) => c.op === name),
    unit: () => new ImportUnitOfWork(db as never, {} as never),
  };
}

const code = (n: number) => `SV${String(n).padStart(5, "0")}`;
const studentRow = (
  n: number,
  over: Partial<StudentImportRow> = {},
): StudentImportRow => ({
  rowNumber: n + 1,
  action: "CREATE",
  status: "VALID",
  errors: [],
  values: {
    studentCode: code(n),
    fullName: `Sinh viên ${n}`,
    className: "CNTT",
    cohort: "K64",
    trainingSystemCode: "CQ",
    gpa: 3.1,
    email: null,
    phone: null,
    academicEligible: true,
  },
  ...over,
});
const hashesFor = (rows: StudentImportRow[]) =>
  new Map(rows.map((r) => [r.values.studentCode, `hash:${r.values.studentCode}`]));

describe("ImportUnitOfWork.applyStudents: creating students in batches", () => {
  it("writes 450 new students in 3 batches of at most 200, parents before children", async () => {
    const { unit, calls, named } = fakeDb();
    const rows = Array.from({ length: 450 }, (_, i) => studentRow(i));
    const ids = await unit().applyStudents(rows, "term", "system", hashesFor(rows));
    // 4 lệnh mỗi lô thay vì vài lệnh cho từng sinh viên.
    expect(calls).toHaveLength(12);
    expect(named("userAccount.createMany").map((c) => c.args.data.length)).toEqual(
      [200, 200, 50],
    );
    expect(calls.slice(0, 4).map((c) => c.op)).toEqual([
      "userAccount.createMany",
      "userRole.createMany",
      "student.createMany",
      "termStudent.createMany",
    ]);
    expect(ids).toHaveLength(450);
    expect(new Set(ids).size).toBe(450);
  });
  it("links each student to their own account and returns ids in input order", async () => {
    const { unit, named } = fakeDb();
    const rows = [studentRow(1), studentRow(2), studentRow(3)];
    const ids = await unit().applyStudents(rows, "term", "system", hashesFor(rows));
    const accounts = named("userAccount.createMany")[0].args.data;
    const students = named("student.createMany")[0].args.data;
    expect(students.map((s: Row) => s.studentCode)).toEqual(
      rows.map((r) => r.values.studentCode),
    );
    expect(students.map((s: Row) => s.userId)).toEqual(
      accounts.map((a: Row) => a.id),
    );
    expect(students.map((s: Row) => s.id)).toEqual(ids);
    expect(named("userRole.createMany")[0].args.data).toEqual(
      accounts.map((a: Row) => ({ userId: a.id, roleId: "role-STUDENT" })),
    );
    expect(named("termStudent.createMany")[0].args.data).toEqual(
      ids.map((studentId) => ({ termId: "term", studentId })),
    );
  });
  it("uses the pre-computed password hashes and requires a change at first login", async () => {
    const { unit, named } = fakeDb();
    const rows = [studentRow(7)];
    await unit().applyStudents(rows, "term", "system", hashesFor(rows));
    expect(named("userAccount.createMany")[0].args.data[0]).toMatchObject({
      username: code(7),
      passwordHash: `hash:${code(7)}`,
      displayName: "Sinh viên 7",
      status: "ACTIVE",
      mustChangePassword: true,
      email: null,
    });
  });
  it("fills the student profile with the file's values and safe defaults", async () => {
    const { unit, named } = fakeDb();
    const rows = [
      studentRow(1, {
        values: {
          ...studentRow(1).values,
          majorName: undefined,
          email: "a@b.vn",
          phone: "0912345678",
        },
      }),
    ];
    await unit().applyStudents(rows, "term", "system-1", hashesFor(rows));
    expect(named("student.createMany")[0].args.data[0]).toMatchObject({
      studentCode: code(1),
      className: "CNTT",
      majorName: "",
      cohort: "K64",
      trainingSystemId: "system-1",
      gpa: 3.1,
      academicEligible: true,
      phone: "0912345678",
    });
    expect(named("userAccount.createMany")[0].args.data[0].email).toBe("a@b.vn");
  });
  it("does not touch the database when there is nothing to write", async () => {
    const { unit, calls, db } = fakeDb();
    expect(await unit().applyStudents([], "term", "system")).toEqual([]);
    expect(calls).toHaveLength(0);
    expect(db.role.findUnique).toHaveBeenCalledTimes(0);
  });
});

describe("ImportUnitOfWork.applyStudents: updating existing students", () => {
  const existing = (n: number, over: Record<string, unknown> = {}) => ({
    id: `student-${n}`,
    userId: `user-${n}`,
    studentCode: code(n),
    trainingSystemId: "system",
    ...over,
  });
  const updateRow = (n: number, over: Partial<StudentImportRow> = {}) =>
    studentRow(n, {
      action: "UPDATE",
      studentId: `student-${n}`,
      inTerm: false,
      changes: [{ field: "gpa", label: "GPA", from: "3.00", to: "3.10" }],
      ...over,
    });
  it("updates profiles and adds to the term only those who are not in it yet", async () => {
    const { unit, named, db } = fakeDb();
    db.student.findMany = vi.fn(async () => [
      existing(1),
      existing(2),
      existing(3),
    ]) as never;
    const rows = [
      updateRow(1),
      updateRow(2, { inTerm: true }),
      updateRow(3, { changes: [] }),
    ];
    const ids = await unit().applyStudents(rows, "term", "system");
    expect(ids).toEqual(["student-1", "student-2", "student-3"]);
    // Dòng thứ 3 khớp hoàn toàn với hồ sơ nên không ghi lại.
    expect(named("student.update").map((c) => c.args.where.id)).toEqual([
      "student-1",
      "student-2",
    ]);
    expect(named("userAccount.update").map((c) => c.args.where.id)).toEqual([
      "user-1",
      "user-2",
    ]);
    expect(named("termStudent.createMany")).toHaveLength(1);
    expect(named("termStudent.createMany")[0].args.data).toEqual([
      { termId: "term", studentId: "student-1" },
      { termId: "term", studentId: "student-3" },
    ]);
  });
  it("only overwrites columns the file actually supplies", async () => {
    const { unit, named, db } = fakeDb();
    db.student.findMany = vi.fn(async () => [existing(1)]) as never;
    await unit().applyStudents([updateRow(1)], "term", "system");
    const data = named("student.update")[0].args.data;
    expect(data).toMatchObject({ fullName: "Sinh viên 1", gpa: 3.1 });
    expect("majorName" in data).toBe(false);
    expect("phone" in data).toBe(false);
    expect(named("userAccount.update")[0].args.data).toEqual({
      displayName: "Sinh viên 1",
    });
  });
  it("refuses a profile that no longer matches the code or the training system", async () => {
    const { unit, named, db } = fakeDb();
    db.student.findMany = vi.fn(async () => [
      existing(1, { trainingSystemId: "another" }),
    ]) as never;
    await expect(
      unit().applyStudents([updateRow(1)], "term", "system"),
    ).rejects.toThrow("Sinh viên không tồn tại");
    expect(named("student.update")).toHaveLength(0);
  });
  it("keeps results aligned when creating and updating in the same file", async () => {
    const { unit, db } = fakeDb();
    db.student.findMany = vi.fn(async () => [existing(2)]) as never;
    const rows = [studentRow(1), updateRow(2), studentRow(3)];
    const ids = await unit().applyStudents(rows, "term", "system", hashesFor(rows));
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe("student-2");
    expect(ids[0]).not.toBe(ids[2]);
  });
});

const lecturerContext = (over: Record<string, unknown> = {}) => ({
  lecturers: [] as Record<string, unknown>[],
  accounts: [],
  departments: [{ id: "dept-1", code: "CNPM", name: "Phần mềm" }],
  areas: [
    { id: "area-1", name: "Phần mềm" },
    { id: "area-2", name: "Dữ liệu" },
  ],
  titles: [{ id: "title-1", name: "Giảng viên chính", abbreviation: "GVC" }],
  assigned: {},
  ...over,
});
const lecturerRow = (
  n: number,
  over: Partial<LecturerImportRow["values"]> = {},
  row: Partial<LecturerImportRow> = {},
): LecturerImportRow => ({
  rowNumber: n + 1,
  action: "CREATE",
  status: "VALID",
  errors: [],
  values: {
    lecturerCode: `GV${n}`,
    fullName: `Giảng viên ${n}`,
    departmentCode: "CNPM",
    researchAreas: ["Phần mềm", "Dữ liệu"],
    maxStudents: 5,
    email: null,
    phone: null,
    ...over,
  },
  ...row,
});

describe("ImportUnitOfWork.applyLecturers", () => {
  it("creates lecturers in batches with title, degree, rank and research areas", async () => {
    const { unit, named, calls } = fakeDb();
    const rows = [
      lecturerRow(1, { title: "gvc", academicDegree: "DOCTOR", academicRank: "PROFESSOR" }),
      lecturerRow(2),
    ];
    const hashes = new Map([
      ["GV1", "hash:GV1"],
      ["GV2", "hash:GV2"],
    ]);
    const ids = await unit().applyLecturers(rows, lecturerContext() as never, hashes);
    expect(calls.map((c) => c.op)).toEqual([
      "userAccount.createMany",
      "userRole.createMany",
      "lecturer.createMany",
      "lecturerArea.createMany",
    ]);
    const lecturers = named("lecturer.createMany")[0].args.data;
    expect(lecturers[0]).toMatchObject({
      lecturerCode: "GV1",
      departmentId: "dept-1",
      maxStudents: 5,
      titleId: "title-1",
      academicDegree: "DOCTOR",
      academicRank: "PROFESSOR",
    });
    // Không khai báo thì không ghi đè: cột để trống không xuất hiện trong dữ liệu ghi.
    expect("titleId" in lecturers[1]).toBe(false);
    expect("academicDegree" in lecturers[1]).toBe(false);
    expect("academicRank" in lecturers[1]).toBe(false);
    expect(named("userRole.createMany")[0].args.data[0].roleId).toBe("role-LECTURER");
    expect(named("lecturerArea.createMany")[0].args.data).toEqual([
      { lecturerId: ids[0], researchAreaId: "area-1" },
      { lecturerId: ids[0], researchAreaId: "area-2" },
      { lecturerId: ids[1], researchAreaId: "area-1" },
      { lecturerId: ids[1], researchAreaId: "area-2" },
    ]);
    expect(named("userAccount.createMany")[0].args.data[0]).toMatchObject({
      username: "GV1",
      passwordHash: "hash:GV1",
      mustChangePassword: true,
    });
  });
  it("updates lecturers and replaces their research areas in bulk", async () => {
    const { unit, named } = fakeDb();
    const context = lecturerContext({
      lecturers: [
        { id: "lecturer-1", userId: "user-1", lecturerCode: "GV1", maxStudents: 5 },
        { id: "lecturer-2", userId: "user-2", lecturerCode: "GV2", maxStudents: 5 },
      ],
    });
    const rows = [
      lecturerRow(1, { title: "Giảng viên chính", maxStudents: 8 }, { action: "UPDATE", lecturerId: "lecturer-1" }),
      lecturerRow(2, { researchAreas: ["Dữ liệu"] }, { action: "UPDATE", lecturerId: "lecturer-2" }),
    ];
    const ids = await unit().applyLecturers(rows, context as never);
    expect(ids).toEqual(["lecturer-1", "lecturer-2"]);
    expect(named("lecturer.update")[0].args.data).toMatchObject({
      maxStudents: 8,
      departmentId: "dept-1",
      titleId: "title-1",
    });
    expect("titleId" in named("lecturer.update")[1].args.data).toBe(false);
    expect(named("lecturerArea.deleteMany")).toHaveLength(1);
    expect(named("lecturerArea.deleteMany")[0].args.where).toEqual({
      lecturerId: { in: ["lecturer-1", "lecturer-2"] },
    });
    expect(named("lecturerArea.createMany")[0].args.data).toEqual([
      { lecturerId: "lecturer-1", researchAreaId: "area-1" },
      { lecturerId: "lecturer-1", researchAreaId: "area-2" },
      { lecturerId: "lecturer-2", researchAreaId: "area-2" },
    ]);
  });
  it("creates 450 lecturers in 3 batches", async () => {
    const { unit, named } = fakeDb();
    const rows = Array.from({ length: 450 }, (_, i) => lecturerRow(i));
    const hashes = new Map(rows.map((r) => [r.values.lecturerCode, "h"]));
    const ids = await unit().applyLecturers(rows, lecturerContext() as never, hashes);
    expect(ids).toHaveLength(450);
    expect(named("lecturer.createMany").map((c) => c.args.data.length)).toEqual([
      200, 200, 50,
    ]);
  });
});

describe("ImportRepository.serializable", () => {
  const make = () => {
    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: unknown) => unknown, _options?: unknown) =>
          callback({}),
      ),
    };
    return { prisma, repo: new ImportRepository(prisma as never, {} as never) };
  };
  it("keeps the 30 second default for ordinary callers", async () => {
    const { prisma, repo } = make();
    await repo.serializable(async () => "ok");
    expect(prisma.$transaction.mock.calls[0][1]).toMatchObject({
      isolationLevel: "Serializable",
      timeout: 30000,
    });
  });
  it("lets the import ask for a longer transaction", async () => {
    const { prisma, repo } = make();
    await repo.serializable(async () => "ok", {
      timeout: IMPORT_TRANSACTION_TIMEOUT_MS,
    });
    expect(prisma.$transaction.mock.calls[0][1]).toMatchObject({
      timeout: IMPORT_TRANSACTION_TIMEOUT_MS,
    });
    expect(IMPORT_TRANSACTION_TIMEOUT_MS).toBeGreaterThan(30000);
  });
  it("retries a serialization conflict and then reports a friendly conflict", async () => {
    const { prisma, repo } = make();
    const conflict = Object.assign(new Error("conflict"), { code: "P2034" });
    prisma.$transaction
      .mockImplementationOnce(async () => {
        throw conflict;
      })
      .mockImplementationOnce(async (callback: (tx: unknown) => unknown) =>
        callback({}),
      );
    await expect(repo.serializable(async () => "done")).resolves.toBe("done");
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    prisma.$transaction.mockImplementation(async () => {
      throw conflict;
    });
    await expect(repo.serializable(async () => "never")).rejects.toThrow(
      "Dữ liệu import vừa thay đổi",
    );
  });
});
