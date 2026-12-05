import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { createHash } from "crypto";
import type { ImportJob } from "@prisma/client";
import {
  IMPORT_TRANSACTION_TIMEOUT_MS,
  ImportRepository,
} from "../repository/import.repository";
import { ImportFileParser } from "./import-file.parser";
import {
  ImportRowValidator,
  type ImportValidationContext,
} from "../validator/import-row.validator";
import { ImportConfirmationValidator } from "../validator/import-confirmation.validator";
import type {
  ConfirmMode,
  ImportFile,
  StudentImportRow,
} from "../dto/catalog.dto";
type ImportContext = Awaited<ReturnType<ImportRepository["context"]>>;
/** Đợt đã kết thúc không còn "hiệu lực" nên không cần cảnh báo sinh viên đang thuộc đợt đó. */
const FINISHED_TERMS = new Set(["COMPLETED", "CANCELLED"]);
function validationContext(context: ImportContext): ImportValidationContext {
  const term = context.term!;
  return {
    trainingSystem: term.trainingSystem!,
    threshold: Number(
      term.parameters.find((p) => p.key === "passing_gpa_threshold")?.value ??
        2,
    ),
    students: context.students.map((s) => ({
      id: s.id,
      studentCode: s.studentCode,
      trainingSystemId: s.trainingSystemId,
      userId: s.userId,
      inTerm: s.termStudents.some((t) => t.termId === term.id),
      otherTerms: s.termStudents
        .filter((t) => t.termId !== term.id && !FINISHED_TERMS.has(t.term.status))
        .map((t) => ({
          code: t.term.code,
          name: t.term.name,
          status: t.term.status,
        })),
      profile: {
        fullName: s.fullName,
        className: s.className,
        majorName: s.majorName,
        cohort: s.cohort,
        gpa: Number(s.gpa),
        academicEligible: s.academicEligible,
        phone: s.phone,
        email: s.user?.email ?? null,
      },
    })),
    accounts: context.accounts,
  };
}
export function jobDto<
  Row extends
    StudentImportRow | import("../dto/catalog.dto").LecturerImportRow =
    StudentImportRow,
>(job: ImportJob) {
  const rows = (Array.isArray(job.rows) ? job.rows : []) as unknown as Row[];
  return {
    id: job.id,
    type: job.type,
    termId: job.termId,
    fileName: job.fileName,
    status: job.status,
    totalRows: job.totalRows,
    validRows: rows.filter((r) => !r.errors.length).length,
    invalidRows: rows.filter((r) => r.errors.length).length,
    successRows: job.successRows,
    errorRows: job.errorRows,
    skippedRows: rows.filter(
      (r) => r.status === "SKIPPED" || r.action === "SKIP",
    ).length,
    createdAt: job.createdAt,
    confirmedAt: job.confirmedAt,
    mode: job.mode,
    rows,
    canConfirm:
      job.status === "VALIDATED" && rows.some((r) => !r.errors.length),
  };
}
const emailsOf = (rows: StudentImportRow[]) =>
  rows.flatMap((r) => (r.values.email ? [r.values.email] : []));
@Injectable()
export class ImportService {
  constructor(private readonly repo: ImportRepository) {}
  template(format: string) {
    if (!["csv", "xlsx"].includes(format))
      throw new BadRequestException("format phải là csv hoặc xlsx");
    return ImportFileParser.template(format as "csv" | "xlsx");
  }
  async preview(file: ImportFile, termId: string, actorId: string) {
    if (!termId) throw new BadRequestException("Chọn đợt đích");
    const raw = await ImportFileParser.parse(file);
    if (!raw.length) throw new BadRequestException("Tệp không có dòng dữ liệu");
    const preliminary = raw.map((r) =>
      ImportRowValidator.normalize(r, r.__sourceRow, ""),
    );
    const context = await this.repo.context(
      termId,
      preliminary.map((r) => r.values.studentCode),
      emailsOf(preliminary),
    );
    ImportConfirmationValidator.term(context.term);
    const target = context.term!.trainingSystem!;
    const normalized = raw.map((r) =>
      ImportRowValidator.normalize(r, r.__sourceRow, target.code),
    );
    const rows = ImportRowValidator.validate(
      normalized,
      validationContext(context),
    );
    const job = await this.repo.createPreview({
      termId,
      createdBy: actorId,
      fileName: file.originalname.slice(0, 255),
      fileHash: createHash("sha256").update(file.buffer).digest("hex"),
      rows,
    });
    return jobDto(job);
  }
  async detail(id: string) {
    const job = await this.repo.job(id);
    if (!job || job.type !== "STUDENT")
      throw new NotFoundException("Không tìm thấy công việc import");
    return jobDto(job);
  }
  /**
   * Kiểm tra lại dữ liệu hiện tại và áp lựa chọn của Khoa cho các dòng có cảnh
   * báo (bỏ qua/cập nhật sinh viên đã có, bỏ qua/nhập sinh viên đang ở đợt khác).
   */
  private resolveRows(
    originalRows: StudentImportRow[],
    context: ImportContext,
    mode: ConfirmMode,
    options: ReturnType<typeof ImportConfirmationValidator.options>,
  ) {
    ImportConfirmationValidator.term(context.term);
    const rows = ImportConfirmationValidator.resolve(
      ImportRowValidator.validate(originalRows, validationContext(context)),
      options,
    );
    ImportConfirmationValidator.rows(rows, mode);
    return rows;
  }
  async confirm(
    id: string,
    mode: ConfirmMode,
    actorId: string,
    rawOptions?: unknown,
  ) {
    ImportConfirmationValidator.mode(mode);
    const options = ImportConfirmationValidator.options(rawOptions);
    const current = await this.repo.job(id);
    if (!current || current.type !== "STUDENT")
      throw new NotFoundException("Không tìm thấy công việc import");
    if (current.confirmedAt) return jobDto(current);
    if (current.status !== "VALIDATED" || !current.termId)
      throw new ConflictException("Công việc import chưa sẵn sàng xác nhận");
    const originalRows = current.rows as unknown as StudentImportRow[];
    if (!Array.isArray(originalRows))
      throw new UnprocessableEntityException("Dữ liệu xem trước không hợp lệ");
    // Bước chuẩn bị nằm NGOÀI giao dịch: báo lỗi sớm (đợt đã khóa, chế độ STRICT
    // còn dòng lỗi) và băm mật khẩu ban đầu. Băm bcrypt là phần chậm nhất; để
    // trong giao dịch thì tệp vài trăm dòng đã vượt thời gian chờ của giao dịch.
    const preflight = this.resolveRows(
      originalRows,
      await this.repo.context(
        current.termId,
        originalRows.map((r) => r.values.studentCode),
        emailsOf(originalRows),
      ),
      mode,
      options,
    );
    const hashes = await this.repo.hashInitialPasswords(
      preflight
        .filter((r) => !r.errors.length && r.action === "CREATE")
        .map((r) => r.values.studentCode),
    );
    const result = await this.repo.serializable(
      async (tx) => {
        const job = await tx.job(id);
        if (!job)
          throw new NotFoundException("Không tìm thấy công việc import");
        if (job.confirmedAt) return job;
        if (job.status !== "VALIDATED" || !job.termId)
          throw new ConflictException("Trạng thái công việc đã thay đổi");
        // Kiểm tra lại trong giao dịch: dữ liệu có thể đã đổi từ lúc xem trước.
        const context = await tx.context(
          job.termId,
          originalRows.map((r) => r.values.studentCode),
          emailsOf(originalRows),
        );
        const rows = this.resolveRows(originalRows, context, mode, options);
        const writable: StudentImportRow[] = [];
        for (const row of rows) {
          if (row.errors.length) continue;
          if (row.action === "SKIP") {
            row.status = "SKIPPED";
            continue;
          }
          writable.push(row);
        }
        const ids = writable.length
          ? await tx.applyStudents(
              writable,
              job.termId,
              context.term!.trainingSystemId!,
              hashes,
            )
          : [];
        writable.forEach((row, index) => {
          row.studentId = ids[index];
          row.status = "IMPORTED";
        });
        return tx.finish(job.id, rows, mode, actorId);
      },
      { timeout: IMPORT_TRANSACTION_TIMEOUT_MS },
    );
    return jobDto(result);
  }
}
