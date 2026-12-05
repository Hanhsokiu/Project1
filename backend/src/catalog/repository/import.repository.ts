import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import type {
  ConfirmMode,
  StudentImportRow,
  LecturerImportRow,
  LecturerImportValues,
} from "../dto/catalog.dto";
import { CatalogInputValidator } from "../validator/catalog.validator";
import { hashInitialPasswords as hashPasswords } from "./initial-password";
import { officialAdvisingLoad } from "./lecturer-load.query";
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
/** Số dòng mỗi lệnh createMany, giữ số tham số mỗi lệnh dưới giới hạn của PostgreSQL. */
const BATCH_SIZE = 200;
/** Giao dịch import ghi theo lô nên nhanh, nhưng vẫn chừa dư cho CSDL ở xa và tệp 1000 dòng. */
export const IMPORT_TRANSACTION_TIMEOUT_MS = 120_000;
function chunks<T>(items: T[], size = BATCH_SIZE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
const titleKey = (value: string) => value.trim().toLowerCase();
type Indexed<Row> = { row: Row; index: number };
function indexed<Row extends { action: string }>(
  rows: Row[],
  action: string,
): Indexed<Row>[] {
  return rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.action === action);
}
type LecturerContext = Awaited<
  ReturnType<ImportUnitOfWork["lecturerContext"]>
>;
export class ImportUnitOfWork {
  constructor(
    private readonly db: Prisma.TransactionClient,
    private readonly audit: AuditService,
  ) {}
  job(id: string) {
    return this.db.importJob.findUnique({ where: { id } });
  }
  async context(termId: string, codes: string[], emails: string[]) {
    const [term, students, accounts] = await Promise.all([
      this.db.thesisTerm.findUnique({
        where: { id: termId },
        include: { trainingSystem: true, parameters: true },
      }),
      this.db.student.findMany({
        where: { studentCode: { in: codes } },
        include: {
          // Mọi đợt của sinh viên: đợt đích cho biết đã có trong đợt,
          // các đợt còn lại dùng để cảnh báo sinh viên đang ở đợt khác.
          termStudents: {
            include: {
              term: { select: { id: true, code: true, name: true, status: true } },
            },
          },
          user: { select: { email: true } },
        },
      }),
      this.db.userAccount.findMany({
        where: { OR: [{ username: { in: codes } }, { email: { in: emails } }] },
        select: { id: true, username: true, email: true },
      }),
    ]);
    return { term, students, accounts };
  }
  /**
   * Ghi các dòng sinh viên đã được kiểm tra (CREATE hoặc UPDATE) và trả về mã
   * hồ sơ theo đúng thứ tự dòng đầu vào. Sinh viên mới được ghi theo lô nên
   * thời gian không còn tăng theo từng dòng; mật khẩu đã băm sẵn ngoài giao dịch.
   */
  async applyStudents(
    rows: StudentImportRow[],
    termId: string,
    trainingSystemId: string,
    hashes: ReadonlyMap<string, string> = new Map(),
  ): Promise<string[]> {
    const ids = new Array<string>(rows.length);
    const created = indexed(rows, "CREATE");
    const updated = indexed(rows, "UPDATE");
    if (created.length)
      await this.createStudents(created, ids, termId, trainingSystemId, hashes);
    if (updated.length)
      await this.updateStudents(updated, ids, termId, trainingSystemId);
    return ids;
  }
  private async createStudents(
    items: Indexed<StudentImportRow>[],
    ids: string[],
    termId: string,
    trainingSystemId: string,
    hashes: ReadonlyMap<string, string>,
  ) {
    const role = await this.db.role.findUnique({ where: { name: "STUDENT" } });
    CatalogInputValidator.exists(role, "Thiếu vai trò STUDENT trong hệ thống.");
    // Dự phòng khi dòng chỉ trở thành CREATE sau lúc băm (hiếm); không làm chậm đường chính.
    const missing = items
      .map(({ row }) => row.values.studentCode)
      .filter((code) => !hashes.has(code));
    const fallback = missing.length
      ? await hashPasswords(missing)
      : new Map<string, string>();
    for (const batch of chunks(items)) {
      const entries = batch.map(({ row, index }) => ({
        row,
        index,
        userId: randomUUID(),
        studentId: randomUUID(),
      }));
      await this.db.userAccount.createMany({
        data: entries.map(({ row, userId }) => ({
          id: userId,
          username: row.values.studentCode,
          passwordHash:
            hashes.get(row.values.studentCode) ??
            fallback.get(row.values.studentCode)!,
          displayName: row.values.fullName,
          email: row.values.email,
          status: "ACTIVE" as const,
          mustChangePassword: true,
        })),
      });
      await this.db.userRole.createMany({
        data: entries.map(({ userId }) => ({ userId, roleId: role.id })),
      });
      await this.db.student.createMany({
        data: entries.map(({ row, userId, studentId }) => {
          const v = row.values;
          return {
            id: studentId,
            userId,
            studentCode: v.studentCode,
            fullName: v.fullName,
            className: v.className,
            majorName: v.majorName || "",
            cohort: v.cohort,
            trainingSystemId,
            gpa: v.gpa!,
            academicEligible: v.academicEligible,
            phone: v.phone,
          };
        }),
      });
      await this.db.termStudent.createMany({
        data: entries.map(({ studentId }) => ({ termId, studentId })),
      });
      for (const { index, studentId } of entries) ids[index] = studentId;
    }
  }
  private async updateStudents(
    items: Indexed<StudentImportRow>[],
    ids: string[],
    termId: string,
    trainingSystemId: string,
  ) {
    const found = await this.db.student.findMany({
      where: { id: { in: items.map(({ row }) => row.studentId!) } },
      select: { id: true, userId: true, studentCode: true, trainingSystemId: true },
    });
    const byId = new Map(found.map((s) => [s.id, s]));
    const joining: string[] = [];
    for (const { row, index } of items) {
      const v = row.values;
      const existing = row.studentId ? byId.get(row.studentId) : undefined;
      CatalogInputValidator.exists(existing, "Sinh viên không tồn tại.");
      if (
        existing.studentCode !== v.studentCode ||
        existing.trainingSystemId !== trainingSystemId
      )
        throw new NotFoundException("Sinh viên không tồn tại.");
      ids[index] = existing.id;
      if (!row.inTerm) joining.push(existing.id);
      // Hồ sơ đã khớp hoàn toàn với tệp: chỉ cần thêm vào đợt, khỏi ghi lại.
      if (row.changes && row.changes.length === 0) continue;
      await this.db.userAccount.update({
        where: { id: existing.userId },
        data: {
          displayName: v.fullName,
          ...(v.email ? { email: v.email } : {}),
        },
      });
      await this.db.student.update({
        where: { id: existing.id },
        data: {
          fullName: v.fullName,
          className: v.className,
          ...(v.majorName ? { majorName: v.majorName } : {}),
          ...(v.cohort ? { cohort: v.cohort } : {}),
          gpa: v.gpa!,
          academicEligible: v.academicEligible,
          ...(v.phone ? { phone: v.phone } : {}),
        },
      });
    }
    for (const batch of chunks(joining))
      await this.db.termStudent.createMany({
        data: batch.map((studentId) => ({ termId, studentId })),
      });
  }
  async lecturerContext(codes: string[], emails: string[]) {
    const [lecturers, accounts, departments, areas, titles] = await Promise.all(
      [
        this.db.lecturer.findMany({ where: { lecturerCode: { in: codes } } }),
        this.db.userAccount.findMany({
          where: {
            OR: [{ username: { in: codes } }, { email: { in: emails } }],
          },
          select: { id: true, username: true, email: true },
        }),
        this.db.department.findMany(),
        this.db.researchArea.findMany({ where: { isActive: true } }),
        this.db.titleConfig.findMany(),
      ],
    );
    const assigned = await officialAdvisingLoad(
      this.db,
      lecturers.map((l) => l.id),
    );
    return { lecturers, accounts, departments, areas, titles, assigned };
  }
  /** Chức danh/học vị/học hàm chỉ được ghi khi tệp có cung cấp; bỏ trống thì giữ nguyên. */
  private lecturerProfile(v: LecturerImportValues, context: LecturerContext) {
    const title = v.title ? titleKey(v.title) : "";
    const titleId = title
      ? context.titles.find(
          (t) => titleKey(t.name) === title || titleKey(t.abbreviation) === title,
        )?.id
      : undefined;
    return {
      ...(titleId ? { titleId } : {}),
      ...(v.academicDegree ? { academicDegree: v.academicDegree } : {}),
      ...(v.academicRank ? { academicRank: v.academicRank } : {}),
    };
  }
  private lecturerAreaIds(v: LecturerImportValues, context: LecturerContext) {
    return v.researchAreas.map(
      (name) => context.areas.find((a) => a.name === name)!.id,
    );
  }
  /** Ghi các dòng giảng viên hợp lệ; trả về mã hồ sơ theo đúng thứ tự dòng đầu vào. */
  async applyLecturers(
    rows: LecturerImportRow[],
    context: LecturerContext,
    hashes: ReadonlyMap<string, string> = new Map(),
  ): Promise<string[]> {
    const ids = new Array<string>(rows.length);
    const created = indexed(rows, "CREATE");
    const updated = indexed(rows, "UPDATE");
    if (created.length) await this.createLecturers(created, ids, context, hashes);
    if (updated.length) await this.updateLecturers(updated, ids, context);
    return ids;
  }
  private async createLecturers(
    items: Indexed<LecturerImportRow>[],
    ids: string[],
    context: LecturerContext,
    hashes: ReadonlyMap<string, string>,
  ) {
    const role = await this.db.role.findUnique({ where: { name: "LECTURER" } });
    CatalogInputValidator.exists(role, "Thiếu vai trò LECTURER trong hệ thống.");
    const missing = items
      .map(({ row }) => row.values.lecturerCode)
      .filter((code) => !hashes.has(code));
    const fallback = missing.length
      ? await hashPasswords(missing)
      : new Map<string, string>();
    for (const batch of chunks(items)) {
      const entries = batch.map(({ row, index }) => ({
        row,
        index,
        userId: randomUUID(),
        lecturerId: randomUUID(),
      }));
      await this.db.userAccount.createMany({
        data: entries.map(({ row, userId }) => ({
          id: userId,
          username: row.values.lecturerCode,
          passwordHash:
            hashes.get(row.values.lecturerCode) ??
            fallback.get(row.values.lecturerCode)!,
          displayName: row.values.fullName,
          email: row.values.email,
          status: "ACTIVE" as const,
          mustChangePassword: true,
        })),
      });
      await this.db.userRole.createMany({
        data: entries.map(({ userId }) => ({ userId, roleId: role.id })),
      });
      await this.db.lecturer.createMany({
        data: entries.map(({ row, userId, lecturerId }) => {
          const v = row.values;
          const department = context.departments.find(
            (d) => d.code === v.departmentCode,
          )!;
          return {
            id: lecturerId,
            userId,
            lecturerCode: v.lecturerCode,
            fullName: v.fullName,
            departmentId: department.id,
            maxStudents: v.maxStudents!,
            ...(v.phone ? { phone: v.phone } : {}),
            ...this.lecturerProfile(v, context),
          };
        }),
      });
      await this.db.lecturerArea.createMany({
        data: entries.flatMap(({ row, lecturerId }) =>
          this.lecturerAreaIds(row.values, context).map((researchAreaId) => ({
            lecturerId,
            researchAreaId,
          })),
        ),
      });
      for (const { index, lecturerId } of entries) ids[index] = lecturerId;
    }
  }
  private async updateLecturers(
    items: Indexed<LecturerImportRow>[],
    ids: string[],
    context: LecturerContext,
  ) {
    for (const { row, index } of items) {
      const v = row.values;
      const existing = context.lecturers.find((l) => l.id === row.lecturerId)!;
      const department = context.departments.find(
        (d) => d.code === v.departmentCode,
      )!;
      await this.db.userAccount.update({
        where: { id: existing.userId },
        data: {
          displayName: v.fullName,
          ...(v.email ? { email: v.email } : {}),
        },
      });
      await this.db.lecturer.update({
        where: { id: existing.id },
        data: {
          fullName: v.fullName,
          departmentId: department.id,
          maxStudents: v.maxStudents!,
          ...(v.phone ? { phone: v.phone } : {}),
          ...this.lecturerProfile(v, context),
        },
      });
      ids[index] = existing.id;
    }
    // Hướng chuyên môn được thay thế đồng loạt thay vì từng giảng viên.
    await this.db.lecturerArea.deleteMany({
      where: { lecturerId: { in: items.map(({ row }) => row.lecturerId!) } },
    });
    for (const batch of chunks(items))
      await this.db.lecturerArea.createMany({
        data: batch.flatMap(({ row }) =>
          this.lecturerAreaIds(row.values, context).map((researchAreaId) => ({
            lecturerId: row.lecturerId!,
            researchAreaId,
          })),
        ),
      });
  }
  async finish(
    id: string,
    rows: (StudentImportRow | LecturerImportRow)[],
    mode: ConfirmMode,
    actorId: string,
  ) {
    const errorRows = rows.filter((r) => r.status === "ERROR").length;
    const skippedRows = rows.filter((r) => r.status === "SKIPPED").length;
    const successRows = rows.filter((r) => r.status === "IMPORTED").length;
    const job = await this.db.importJob.update({
      where: { id },
      data: {
        rows: json(rows),
        mode,
        status: errorRows ? "PARTIAL" : "DONE",
        successRows,
        errorRows,
        errorReport: json(
          rows
            .filter((r) => r.errors.length)
            .map((r) => ({ rowNumber: r.rowNumber, errors: r.errors })),
        ),
        confirmedAt: new Date(),
        completedAt: new Date(),
      },
    });
    await this.audit.log(
      {
        userId: actorId,
        action: `${job.type}_IMPORT_CONFIRMED`,
        resource: "import",
        resourceId: id,
        newValue: {
          termId: job.termId,
          mode,
          totalRows: rows.length,
          successRows,
          errorRows,
          skippedRows,
        },
      },
      this.db,
    );
    return job;
  }
}
@Injectable()
export class ImportRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}
  unit() {
    return new ImportUnitOfWork(this.prisma, this.audit);
  }
  job(id: string) {
    return this.unit().job(id);
  }
  context(termId: string, codes: string[], emails: string[]) {
    return this.unit().context(termId, codes, emails);
  }
  lecturerContext(codes: string[], emails: string[]) {
    return this.unit().lecturerContext(codes, emails);
  }
  /** Băm mật khẩu ban đầu trước khi mở giao dịch, xem initial-password.ts. */
  hashInitialPasswords(codes: Iterable<string>) {
    return hashPasswords(codes);
  }
  createPreview(input: {
    termId?: string;
    type?: "STUDENT" | "LECTURER";
    createdBy: string;
    fileName: string;
    fileHash: string;
    rows: (StudentImportRow | LecturerImportRow)[];
  }) {
    return this.prisma.$transaction(async (tx) => {
      const job = await tx.importJob.create({
        data: {
          type: input.type || "STUDENT",
          termId: input.termId,
          createdBy: input.createdBy,
          fileName: input.fileName,
          fileHash: input.fileHash,
          filePath: "",
          rows: json(input.rows),
          status: "VALIDATED",
          totalRows: input.rows.length,
          errorRows: input.rows.filter((r) => r.errors.length).length,
          errorReport: json(
            input.rows
              .filter((r) => r.errors.length)
              .map((r) => ({ rowNumber: r.rowNumber, errors: r.errors })),
          ),
        },
      });
      await this.audit.log(
        {
          userId: input.createdBy,
          action: `${job.type}_IMPORT_PREVIEWED`,
          resource: "import",
          resourceId: job.id,
          newValue: {
            termId: input.termId,
            fileName: input.fileName,
            totalRows: job.totalRows,
            errorRows: job.errorRows,
          },
        },
        tx,
      );
      return job;
    });
  }
  async serializable<T>(
    callback: (unit: ImportUnitOfWork) => Promise<T>,
    options: { timeout?: number } = {},
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(
          (tx) => callback(new ImportUnitOfWork(tx, this.audit)),
          {
            isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
            maxWait: 10000,
            timeout: options.timeout ?? 30000,
          },
        );
      } catch (error) {
        const code =
          error && typeof error === "object" && "code" in error
            ? error.code
            : "";
        if (!["P2034", "P2002"].includes(String(code))) throw error;
        if (attempt === 2)
          throw new ConflictException(
            "Dữ liệu import vừa thay đổi bởi thao tác khác. Vui lòng kiểm tra lại bản xem trước.",
          );
      }
    }
    throw new ConflictException("Không xác nhận được import");
  }
}
