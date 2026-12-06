import { describe, expect, it, vi } from "vitest";
import { StudentService } from "./student.service";
import { LecturerService } from "./lecturer.service";
import { ImportService } from "./import.service";
import { ImportRowValidator } from "../validator/import-row.validator";

const systemId = "11111111-1111-4111-8111-111111111111";
const studentInput = {
  studentCode: "001234567",
  fullName: "Sinh viên kiểm thử",
  className: "CNTT",
  trainingSystemId: systemId,
  gpa: 3.2,
};
const lecturerInput = {
  lecturerCode: "GV001",
  fullName: "Giảng viên kiểm thử",
  departmentId: systemId,
  researchAreaIds: [systemId],
  maxStudents: 5,
};

describe("catalog only accepts profiles already provisioned by Admin", () => {
  it("rejects an unknown student before writing any catalog or account data", async () => {
    const repo = {
      studentByCode: vi.fn().mockResolvedValue(null),
      saveStudent: vi.fn(),
    };
    await expect(
      new StudentService(repo as never).save(
        undefined,
        studentInput,
        "faculty",
      ),
    ).rejects.toThrow("Sinh viên không tồn tại");
    expect(repo.saveStudent).not.toHaveBeenCalled();
  });
  it("updates an existing student by code without supplying a password or role", async () => {
    const student = {
      ...studentInput,
      id: "student",
      userId: "user",
      user: { email: null },
      termStudents: [],
    };
    const repo = {
      studentByCode: vi.fn().mockResolvedValue(student),
      studentReferences: vi.fn().mockResolvedValue([{ id: systemId }, null]),
      saveStudent: vi.fn().mockResolvedValue(student),
    };
    await expect(
      new StudentService(repo as never).save(
        undefined,
        studentInput,
        "faculty",
      ),
    ).resolves.toMatchObject({ id: "student" });
    expect(repo.saveStudent).toHaveBeenCalledWith(
      "student",
      expect.objectContaining(studentInput),
      "faculty",
    );
  });
  it("rejects an unknown lecturer before writing any catalog or account data", async () => {
    const repo = {
      lecturerByCode: vi.fn().mockResolvedValue(null),
      saveLecturer: vi.fn(),
    };
    await expect(
      new LecturerService(repo as never).save(
        undefined,
        lecturerInput,
        "faculty",
      ),
    ).rejects.toThrow("Giảng viên không tồn tại");
    expect(repo.saveLecturer).not.toHaveBeenCalled();
  });
  it("updates an existing lecturer by code without supplying a password or role", async () => {
    const lecturer = {
      ...lecturerInput,
      id: "lecturer",
      userId: "user",
      user: { email: null },
      researchAreas: [],
    };
    const repo = {
      lecturerByCode: vi.fn().mockResolvedValue(lecturer),
      lecturerReferences: vi
        .fn()
        .mockResolvedValue([{ id: systemId }, null, [{ id: systemId }], null]),
      saveLecturer: vi.fn().mockResolvedValue(lecturer),
    };
    await expect(
      new LecturerService(repo as never).save(
        undefined,
        lecturerInput,
        "faculty",
      ),
    ).resolves.toMatchObject({ id: "lecturer" });
    expect(repo.saveLecturer).toHaveBeenCalledWith(
      "lecturer",
      expect.objectContaining(lecturerInput),
      "faculty",
    );
  });
});

describe("UC05: lowering a lecturer's quota below the current advising load", () => {
  function setup(load: number) {
    const lecturer = {
      ...lecturerInput,
      id: "lecturer",
      userId: "user",
      user: { email: null },
      researchAreas: [],
    };
    const repo = {
      lecturerByCode: vi.fn().mockResolvedValue(lecturer),
      lecturerReferences: vi
        .fn()
        .mockResolvedValue([{ id: systemId }, null, [{ id: systemId }], null]),
      lecturerAdvisingLoad: vi.fn().mockResolvedValue(load),
      saveLecturer: vi.fn().mockResolvedValue(lecturer),
    };
    const save = (maxStudents: number) =>
      new LecturerService(repo as never).save(
        undefined,
        { ...lecturerInput, maxStudents },
        "faculty",
      );
    return { repo, save };
  }
  it("blocks a quota lower than the number of advised students", async () => {
    const { repo, save } = setup(3);
    await expect(save(2)).rejects.toThrow("thấp hơn số sinh viên đang hướng dẫn");
    expect(repo.saveLecturer).not.toHaveBeenCalled();
  });
  it("allows lowering the quota down to exactly the advised students", async () => {
    const { repo, save } = setup(3);
    await expect(save(3)).resolves.toMatchObject({ id: "lecturer" });
    expect(repo.saveLecturer).toHaveBeenCalledTimes(1);
  });
  it("does not look at the advising load when the quota is unchanged or raised", async () => {
    const { repo, save } = setup(99);
    await save(5);
    await save(8);
    expect(repo.lecturerAdvisingLoad).not.toHaveBeenCalled();
    expect(repo.saveLecturer).toHaveBeenCalledTimes(2);
  });
});

const termInfo = {
  id: "term",
  code: "DA-2026-1",
  name: "Đợt 1",
  status: "DRAFT",
};
/** Hồ sơ sinh viên hiện có trong CSDL, mặc định khớp hoàn toàn với dòng trong tệp. */
const existingStudent = (over: Record<string, unknown> = {}) => ({
  id: "actual-profile",
  userId: "account",
  studentCode: studentInput.studentCode,
  trainingSystemId: systemId,
  fullName: studentInput.fullName,
  className: studentInput.className,
  majorName: "",
  cohort: "",
  gpa: "3.20",
  academicEligible: true,
  phone: null,
  user: { email: null },
  termStudents: [],
  ...over,
});
const inThisTerm = { termId: "term", term: termInfo };
const inOtherTerm = (status: string) => ({
  termId: "other",
  term: { id: "other", code: "DA-2025-2", name: "Đợt cũ", status },
});

describe("confirmation revalidates legacy import previews", () => {
  function setup(students: ReturnType<typeof existingStudent>[] = []) {
    const row = ImportRowValidator.normalize(
      { ...studentInput, trainingSystemCode: "CQ" },
      2,
      "CQ",
    );
    row.action = "CREATE";
    row.studentId = "stale-profile";
    const job = {
      id: "job",
      type: "STUDENT",
      termId: "term",
      status: "VALIDATED",
      confirmedAt: null,
      rows: [row],
    };
    const events: string[] = [];
    const unit = {
      job: vi.fn().mockResolvedValue(job),
      context: vi.fn().mockResolvedValue({
        term: {
          id: "term",
          trainingSystemId: systemId,
          status: "DRAFT",
          isLocked: false,
          trainingSystem: { id: systemId, code: "CQ", name: "Chính quy" },
          parameters: [],
        },
        students,
        accounts: [],
      }),
      applyStudents: vi
        .fn()
        .mockImplementation(async (rows: unknown[]) =>
          rows.map(() => "actual-profile"),
        ),
      finish: vi.fn().mockImplementation(async (_id, rows) => ({
        ...job,
        rows,
        status: "DONE",
      })),
    };
    const hashInitialPasswords = vi.fn().mockImplementation(async () => {
      events.push("hash");
      return new Map([[studentInput.studentCode, "hashed"]]);
    });
    const serializable = vi
      .fn()
      .mockImplementation(
        async (callback: (tx: typeof unit) => unknown, _options?: unknown) => {
          events.push("transaction");
          return callback(unit);
        },
      );
    const service = new ImportService({
      job: unit.job,
      context: unit.context,
      hashInitialPasswords,
      serializable,
    } as never);
    return { service, unit, hashInitialPasswords, serializable, events };
  }
  it.each(["STRICT", "VALID_ONLY"] as const)(
    "revalidates a legacy CREATE preview for a new student in %s mode",
    async (mode) => {
      const { service, unit } = setup();
      unit.applyStudents.mockImplementation(async (rows) => {
        expect(rows).toHaveLength(1);
        expect(rows[0].action).toBe("CREATE");
        expect(rows[0].studentId).toBeUndefined();
        return ["actual-profile"];
      });
      await expect(
        service.confirm("job", mode, "faculty"),
      ).resolves.toMatchObject({
        status: "DONE",
      });
      expect(unit.applyStudents).toHaveBeenCalledTimes(1);
      expect(unit.applyStudents).toHaveBeenCalledWith(
        [
          expect.objectContaining({
            action: "CREATE",
            errors: [],
            values: expect.objectContaining({
              studentCode: studentInput.studentCode,
            }),
          }),
        ],
        "term",
        systemId,
        new Map([[studentInput.studentCode, "hashed"]]),
      );
      expect(unit.finish).toHaveBeenCalledWith(
        "job",
        [
          expect.objectContaining({
            status: "IMPORTED",
            studentId: "actual-profile",
          }),
        ],
        mode,
        "faculty",
      );
    },
  );
  it.each(["STRICT", "VALID_ONLY"] as const)(
    "rejects a legacy CREATE preview when its code now belongs to another account in %s mode",
    async (mode) => {
      const { service, unit, hashInitialPasswords, serializable } = setup();
      const context = await unit.context();
      unit.context.mockResolvedValue({
        ...context,
        accounts: [
          {
            id: "other-account",
            username: studentInput.studentCode,
            email: null,
          },
        ],
      } as never);
      await expect(service.confirm("job", mode, "faculty")).rejects.toThrow();
      // Báo lỗi ngay ở bước chuẩn bị: không tốn công băm mật khẩu, không mở giao dịch.
      expect(hashInitialPasswords).not.toHaveBeenCalled();
      expect(serializable).not.toHaveBeenCalled();
      expect(unit.applyStudents).not.toHaveBeenCalled();
      expect(unit.finish).not.toHaveBeenCalled();
    },
  );
  it("uses the current existing profile rather than a stale preview identifier", async () => {
    const { service, unit, hashInitialPasswords } = setup([
      existingStudent({ fullName: "Tên cũ trong CSDL" }),
    ]);
    await service.confirm("job", "STRICT", "faculty");
    expect(unit.applyStudents).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          action: "UPDATE",
          studentId: "actual-profile",
        }),
      ],
      "term",
      systemId,
      expect.any(Map),
    );
    // Không có sinh viên mới nên không phải băm mật khẩu cho ai.
    expect(hashInitialPasswords).toHaveBeenCalledWith([]);
  });
});

describe("import confirmation keeps heavy work out of the transaction", () => {
  it("hashes initial passwords before the transaction opens, only for new students", async () => {
    const row = ImportRowValidator.normalize(
      { ...studentInput, trainingSystemCode: "CQ" },
      2,
      "CQ",
    );
    const events: string[] = [];
    const unit = {
      job: vi.fn().mockResolvedValue({
        id: "job",
        type: "STUDENT",
        termId: "term",
        status: "VALIDATED",
        confirmedAt: null,
        rows: [row],
      }),
      context: vi.fn().mockResolvedValue({
        term: {
          id: "term",
          trainingSystemId: systemId,
          status: "DRAFT",
          isLocked: false,
          trainingSystem: { id: systemId, code: "CQ", name: "Chính quy" },
          parameters: [],
        },
        students: [],
        accounts: [],
      }),
      applyStudents: vi.fn().mockResolvedValue(["id"]),
      finish: vi
        .fn()
        .mockImplementation(async (_id, rows) => ({ rows, type: "STUDENT" })),
    };
    const hashInitialPasswords = vi.fn().mockImplementation(async () => {
      events.push("hash");
      return new Map();
    });
    const serializable = vi.fn().mockImplementation(async (callback, options) => {
      events.push(`transaction:${options?.timeout}`);
      return callback(unit);
    });
    const service = new ImportService({
      job: unit.job,
      context: unit.context,
      hashInitialPasswords,
      serializable,
    } as never);
    await service.confirm("job", "STRICT", "faculty");
    expect(hashInitialPasswords).toHaveBeenCalledWith([studentInput.studentCode]);
    // Băm xong mới mở giao dịch, và giao dịch có thời gian chờ dài hơn mặc định 30 giây.
    expect(events[0]).toBe("hash");
    expect(events[1]).toMatch(/^transaction:\d+$/);
    expect(Number(events[1].split(":")[1])).toBeGreaterThan(30_000);
  });
});

describe("UC04: students that already exist", () => {
  function setup(students: ReturnType<typeof existingStudent>[]) {
    const row = ImportRowValidator.normalize(
      { ...studentInput, trainingSystemCode: "CQ", gpa: "3,50" },
      2,
      "CQ",
    );
    const job = {
      id: "job",
      type: "STUDENT",
      termId: "term",
      status: "VALIDATED",
      confirmedAt: null,
      rows: [row],
    };
    const unit = {
      job: vi.fn().mockResolvedValue(job),
      context: vi.fn().mockResolvedValue({
        term: {
          id: "term",
          trainingSystemId: systemId,
          status: "DRAFT",
          isLocked: false,
          trainingSystem: { id: systemId, code: "CQ", name: "Chính quy" },
          parameters: [],
        },
        students,
        accounts: [],
      }),
      applyStudents: vi
        .fn()
        .mockImplementation(async (rows: unknown[]) => rows.map(() => "id")),
      finish: vi
        .fn()
        .mockImplementation(async (_id, rows) => ({ ...job, rows })),
    };
    const service = new ImportService({
      job: unit.job,
      context: unit.context,
      hashInitialPasswords: vi.fn().mockResolvedValue(new Map()),
      serializable: async (callback: (tx: typeof unit) => unknown) =>
        callback(unit),
    } as never);
    const rowsWritten = () =>
      unit.finish.mock.calls[0]?.[1] as { status: string; action: string }[];
    return { service, unit, rowsWritten };
  }
  const staleGpa = { gpa: "3.00" };
  it("skips a student already in the term by default", async () => {
    const { service, unit, rowsWritten } = setup([
      existingStudent({ ...staleGpa, termStudents: [inThisTerm] }),
    ]);
    await service.confirm("job", "STRICT", "faculty");
    expect(unit.applyStudents).not.toHaveBeenCalled();
    expect(rowsWritten()[0]).toMatchObject({ status: "SKIPPED", action: "SKIP" });
  });
  it("updates a student already in the term when the Faculty chooses UPDATE", async () => {
    const { service, unit, rowsWritten } = setup([
      existingStudent({ ...staleGpa, termStudents: [inThisTerm] }),
    ]);
    await service.confirm("job", "STRICT", "faculty", { inTerm: "UPDATE" });
    expect(unit.applyStudents).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          action: "UPDATE",
          inTerm: true,
          changes: [expect.objectContaining({ field: "gpa", from: "3.00", to: "3.50" })],
        }),
      ],
      "term",
      systemId,
      expect.any(Map),
    );
    expect(rowsWritten()[0]).toMatchObject({ status: "IMPORTED" });
  });
  it("keeps skipping an identical student even when UPDATE is chosen", async () => {
    const { service, unit, rowsWritten } = setup([
      existingStudent({ gpa: "3.50", termStudents: [inThisTerm] }),
    ]);
    await service.confirm("job", "STRICT", "faculty", { inTerm: "UPDATE" });
    expect(unit.applyStudents).not.toHaveBeenCalled();
    expect(rowsWritten()[0]).toMatchObject({ status: "SKIPPED" });
  });
  it("warns about a student in another active term and imports them by default", async () => {
    const { service, unit } = setup([
      existingStudent({ termStudents: [inOtherTerm("IN_PROGRESS")] }),
    ]);
    await service.confirm("job", "STRICT", "faculty");
    expect(unit.applyStudents).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          action: "UPDATE",
          warnings: [
            expect.objectContaining({
              code: "IN_OTHER_TERM",
              terms: [expect.objectContaining({ code: "DA-2025-2" })],
            }),
          ],
        }),
      ],
      "term",
      systemId,
      expect.any(Map),
    );
  });
  it("leaves a student in another active term out when the Faculty chooses SKIP", async () => {
    const { service, unit, rowsWritten } = setup([
      existingStudent({ termStudents: [inOtherTerm("OPEN_REGISTRATION")] }),
    ]);
    await service.confirm("job", "STRICT", "faculty", { otherTerm: "SKIP" });
    expect(unit.applyStudents).not.toHaveBeenCalled();
    expect(rowsWritten()[0]).toMatchObject({ status: "SKIPPED" });
  });
  it.each(["COMPLETED", "CANCELLED"])(
    "does not warn about a student whose other term is %s",
    async (status) => {
      const { service, unit } = setup([
        existingStudent({ termStudents: [inOtherTerm(status)] }),
      ]);
      await service.confirm("job", "STRICT", "faculty", { otherTerm: "SKIP" });
      // Đợt cũ đã kết thúc nên lựa chọn "bỏ qua" không áp dụng: vẫn thêm vào đợt này.
      expect(unit.applyStudents).toHaveBeenCalledTimes(1);
      expect(unit.applyStudents.mock.calls[0][0][0].warnings).toBeUndefined();
    },
  );
  it("rejects unknown choices before touching the database", async () => {
    const { service, unit } = setup([]);
    await expect(
      service.confirm("job", "STRICT", "faculty", { inTerm: "DELETE" }),
    ).rejects.toThrow("inTerm");
    await expect(
      service.confirm("job", "STRICT", "faculty", { otherTerm: "MAYBE" }),
    ).rejects.toThrow("otherTerm");
    expect(unit.job).not.toHaveBeenCalled();
  });
});
