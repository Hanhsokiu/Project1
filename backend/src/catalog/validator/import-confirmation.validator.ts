import {
  BadRequestException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import type {
  ConfirmMode,
  ConfirmOptions,
  StudentImportRow,
} from "../dto/catalog.dto";
export class ImportConfirmationValidator {
  static mode(value: unknown): ConfirmMode {
    if (value !== "STRICT" && value !== "VALID_ONLY")
      throw new BadRequestException("mode phải là STRICT hoặc VALID_ONLY");
    return value;
  }
  /**
   * Lựa chọn của Khoa cho các dòng có cảnh báo. Khi không gửi thì giữ hành vi
   * cũ: sinh viên đã có trong đợt bị bỏ qua, sinh viên ở đợt khác vẫn được nhập.
   */
  static options(raw: unknown): ConfirmOptions {
    const body =
      raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const inTerm = body.inTerm ?? "SKIP";
    const otherTerm = body.otherTerm ?? "INCLUDE";
    if (inTerm !== "SKIP" && inTerm !== "UPDATE")
      throw new BadRequestException("inTerm phải là SKIP hoặc UPDATE");
    if (otherTerm !== "INCLUDE" && otherTerm !== "SKIP")
      throw new BadRequestException("otherTerm phải là INCLUDE hoặc SKIP");
    return { inTerm, otherTerm };
  }
  /**
   * Áp lựa chọn của Khoa lên các dòng đã được kiểm tra lại. Dòng có lỗi không
   * bao giờ được ghi, nên không bị đổi hành động.
   */
  static resolve(
    rows: StudentImportRow[],
    options: ConfirmOptions,
  ): StudentImportRow[] {
    return rows.map((row) => {
      if (row.errors.length) return row;
      const codes = new Set((row.warnings ?? []).map((w) => w.code));
      // Đã có trong đợt: chỉ cập nhật khi Khoa chọn và hồ sơ thực sự có thay đổi.
      if (
        row.action === "SKIP" &&
        codes.has("ALREADY_IN_TERM") &&
        options.inTerm === "UPDATE" &&
        row.changes?.length
      )
        return { ...row, action: "UPDATE" as const };
      // Đang ở đợt khác còn hiệu lực: Khoa chọn bỏ qua thì không thêm vào đợt này.
      if (
        row.action === "UPDATE" &&
        codes.has("IN_OTHER_TERM") &&
        options.otherTerm === "SKIP"
      )
        return { ...row, action: "SKIP" as const };
      return row;
    });
  }
  static term(
    term: {
      trainingSystemId: string | null;
      isLocked: boolean;
      status: string;
    } | null,
  ) {
    if (!term) throw new BadRequestException("Đợt đích không tồn tại");
    if (!term.trainingSystemId)
      throw new UnprocessableEntityException(
        "Đợt chưa được cấu hình hệ đào tạo",
      );
    if (term.isLocked || !["DRAFT", "OPEN_REGISTRATION"].includes(term.status))
      throw new ConflictException(
        "Chỉ nhập SV vào đợt Nháp/Mở đăng ký và chưa khóa",
      );
  }
  static rows(rows: Pick<StudentImportRow, "errors">[], mode: ConfirmMode) {
    if (mode === "STRICT" && rows.some((r) => r.errors.length))
      throw new UnprocessableEntityException({
        success: false,
        error: {
          code: "IMPORT_HAS_ERRORS",
          message:
            "Chế độ STRICT yêu cầu sửa tất cả dòng lỗi trước khi xác nhận",
          details: { invalidRows: rows.filter((r) => r.errors.length).length },
        },
      });
    if (!rows.some((r) => !r.errors.length))
      throw new UnprocessableEntityException("Không có dòng hợp lệ để nhập");
  }
}
