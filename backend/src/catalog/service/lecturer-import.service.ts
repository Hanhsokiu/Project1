import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "crypto";
import * as ExcelJS from "exceljs";
import {
  IMPORT_TRANSACTION_TIMEOUT_MS,
  ImportRepository,
  type ImportUnitOfWork,
} from "../repository/import.repository";
import { ImportFileParser } from "./import-file.parser";
import { LecturerImportValidator } from "../validator/lecturer-import.validator";
import { ImportConfirmationValidator } from "../validator/import-confirmation.validator";
import { jobDto } from "./import.service";
import type {
  ConfirmMode,
  ImportFile,
  LecturerImportRow,
} from "../dto/catalog.dto";

const emailsOf = (rows: LecturerImportRow[]) =>
  rows.flatMap((r) => (r.values.email ? [r.values.email] : []));
/** Nguồn dữ liệu đối chiếu: kho dữ liệu thường hoặc đơn vị công việc trong giao dịch. */
type ContextSource = Pick<ImportUnitOfWork, "lecturerContext">;

@Injectable()
export class LecturerImportService {
  constructor(private readonly repo: ImportRepository) {}
  async template(format: string) {
    if (!["csv", "xlsx"].includes(format))
      throw new BadRequestException("format phải là csv hoặc xlsx");
    const context = await this.repo.lecturerContext([], []);
    // Cột chức danh, học vị, học hàm là tùy chọn; bỏ trống thì giữ nguyên hồ sơ hiện có.
    const values = {
      lecturerCode: "GV_MAU_01",
      fullName: "Trần Văn Mẫu",
      departmentCode: context.departments[0]?.code || "CNPM",
      researchAreas: context.areas[0]?.name || "Phần mềm",
      maxStudents: 5,
      title: context.titles[0]?.name ?? "",
      academicDegree: "Thạc sĩ",
      academicRank: "Không có",
      email: "",
      phone: "",
    };
    const headers = Object.keys(values);
    if (format === "csv") {
      const escape = (v: unknown) => `"${String(v).replace(/"/g, '""')}"`;
      return Buffer.from(
        "﻿" +
          headers.map(escape).join(",") +
          "\r\n" +
          Object.values(values).map(escape).join(",") +
          "\r\n",
        "utf8",
      );
    }
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Giảng viên");
    sheet.columns = headers.map((key) => ({
      header: key,
      key,
      width: 25,
      style: { numFmt: key === "maxStudents" ? "0" : "@" },
    }));
    sheet.addRow(values);
    sheet.getRow(1).font = { bold: true };
    return Buffer.from(await book.xlsx.writeBuffer());
  }
  async preview(file: ImportFile, actorId: string) {
    const raw = await ImportFileParser.parse(file, "lecturer");
    const normalized = raw.map((r) =>
      LecturerImportValidator.normalize(r, r.__sourceRow),
    );
    const context = await this.repo.lecturerContext(
      normalized.map((r) => r.values.lecturerCode),
      emailsOf(normalized),
    );
    const rows = LecturerImportValidator.validate(normalized, context);
    return jobDto<LecturerImportRow>(
      await this.repo.createPreview({
        type: "LECTURER",
        createdBy: actorId,
        fileName: file.originalname.slice(0, 255),
        fileHash: createHash("sha256").update(file.buffer).digest("hex"),
        rows,
      }),
    );
  }
  async detail(id: string) {
    const job = await this.repo.job(id);
    if (!job || job.type !== "LECTURER")
      throw new NotFoundException("Không tìm thấy công việc import giảng viên");
    return jobDto<LecturerImportRow>(job);
  }
  /** Đối chiếu lại với dữ liệu hiện tại; chế độ STRICT dừng ngay nếu còn dòng lỗi. */
  private async checked(
    source: ContextSource,
    original: LecturerImportRow[],
    mode: ConfirmMode,
  ) {
    const context = await source.lecturerContext(
      original.map((r) => r.values.lecturerCode),
      emailsOf(original),
    );
    const rows = LecturerImportValidator.validate(original, context);
    ImportConfirmationValidator.rows(rows, mode);
    return { context, rows };
  }
  async confirm(id: string, mode: ConfirmMode, actorId: string) {
    ImportConfirmationValidator.mode(mode);
    const current = await this.repo.job(id);
    if (!current || current.type !== "LECTURER")
      throw new NotFoundException("Không tìm thấy công việc import giảng viên");
    if (current.confirmedAt) return jobDto<LecturerImportRow>(current);
    if (current.status !== "VALIDATED" || !Array.isArray(current.rows))
      throw new ConflictException("Công việc import chưa sẵn sàng xác nhận");
    const original = current.rows as unknown as LecturerImportRow[];
    // Báo lỗi sớm và băm mật khẩu ban đầu NGOÀI giao dịch, giống import sinh viên.
    const preflight = await this.checked(this.repo, original, mode);
    const hashes = await this.repo.hashInitialPasswords(
      preflight.rows
        .filter((r) => !r.errors.length && r.action === "CREATE")
        .map((r) => r.values.lecturerCode),
    );
    const result = await this.repo.serializable(
      async (tx) => {
        const job = await tx.job(id);
        if (!job || job.type !== "LECTURER")
          throw new NotFoundException(
            "Không tìm thấy công việc import giảng viên",
          );
        if (job.confirmedAt) return job;
        if (job.status !== "VALIDATED" || !Array.isArray(job.rows))
          throw new ConflictException("Công việc import chưa sẵn sàng xác nhận");
        const { context, rows } = await this.checked(tx, original, mode);
        const writable = rows.filter((r) => !r.errors.length);
        const ids = await tx.applyLecturers(writable, context, hashes);
        writable.forEach((row, index) => {
          row.lecturerId = ids[index];
          row.status = "IMPORTED";
        });
        return tx.finish(id, rows, mode, actorId);
      },
      { timeout: IMPORT_TRANSACTION_TIMEOUT_MS },
    );
    return jobDto<LecturerImportRow>(result);
  }
}
