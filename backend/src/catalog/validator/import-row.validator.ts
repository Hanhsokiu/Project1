import type {
  ImportRowChange,
  ImportRowWarning,
  ImportValues,
  StudentImportRow,
} from "../dto/catalog.dto";
/** Hồ sơ sinh viên hiện có, để Khoa thấy những gì sẽ bị ghi đè khi cập nhật. */
export interface ExistingStudentProfile {
  fullName: string;
  className: string;
  majorName: string;
  cohort: string;
  gpa: number | null;
  academicEligible: boolean;
  phone: string | null;
  email: string | null;
}
export interface ImportValidationContext {
  trainingSystem: { id: string; code: string; name: string };
  threshold: number;
  students: Array<{
    id: string;
    studentCode: string;
    trainingSystemId: string;
    userId: string;
    inTerm: boolean;
    /** Các đợt khác (chưa hoàn thành/hủy) mà sinh viên đang thuộc. */
    otherTerms?: { code: string; name: string; status: string }[];
    profile?: ExistingStudentProfile;
  }>;
  accounts: Array<{ id: string; username: string; email: string | null }>;
}
const gpaText = (value: number | null) =>
  value === null || !Number.isFinite(value) ? "" : value.toFixed(2);
export class ImportRowValidator {
  /**
   * Excel/CSV tiếng Việt thường viết số thập phân bằng dấu phẩy (3,20); chấp
   * nhận cả hai dạng thay vì báo GPA không hợp lệ. Ô trống là chưa có GPA.
   */
  static parseGpa(raw: unknown): number | null {
    if (typeof raw === "number") return raw;
    const text = String(raw ?? "")
      .trim()
      .replace(/\s+/g, "");
    if (text === "") return null;
    return Number(/^\d+,\d+$/.test(text) ? text.replace(",", ".") : text);
  }
  static normalize(
    raw: Record<string, unknown>,
    rowNumber: number,
    targetCode: string,
  ): StudentImportRow {
    const value = (...keys: string[]) => {
      for (const key of keys)
        if (raw[key] !== undefined && raw[key] !== null) return raw[key];
      return "";
    };
    const text = (...keys: string[]) => String(value(...keys)).trim();
    const rawCode = value("studentCode", "code", "Mã SV", "MSSV");
    const rawGpa = value("gpa", "GPA");
    const academic = text("academicEligible", "eligible");
    const values: ImportValues = {
      studentCode: String(rawCode).trim(),
      fullName: text("fullName", "name", "Họ và tên"),
      className: text("className", "Lớp"),
      ...(text("majorName", "Ngành học", "Ngành")
        ? { majorName: text("majorName", "Ngành học", "Ngành") }
        : {}),
      cohort: text("cohort", "Khóa"),
      trainingSystemCode:
        text("trainingSystemCode", "program", "Hệ đào tạo") || targetCode,
      gpa: ImportRowValidator.parseGpa(rawGpa),
      email: text("email", "Email").toLowerCase() || null,
      phone: text("phone", "SĐT") || null,
      academicEligible: !["false", "0", "không"].includes(
        academic.toLowerCase(),
      ),
    };
    return {
      rowNumber,
      values,
      action: "CREATE",
      status: "VALID",
      errors: [],
      ...(typeof rawCode === "number" ? { numericCode: true } : {}),
      ...(academic &&
      !["true", "false", "1", "0", "có", "không"].includes(
        academic.toLowerCase(),
      )
        ? { invalidAcademicFlag: true }
        : {}),
    };
  }
  /**
   * Những trường của hồ sơ hiện có sẽ bị ghi đè nếu dòng được cập nhật. Chỉ liệt
   * kê đúng các trường mà bước ghi dữ liệu thực sự thay (cột bỏ trống thì giữ nguyên).
   */
  static changes(
    v: ImportValues,
    profile: ExistingStudentProfile,
  ): ImportRowChange[] {
    const out: ImportRowChange[] = [];
    const push = (field: string, label: string, from: string, to: string) => {
      if (from !== to)
        out.push({ field, label, from: from || "—", to: to || "—" });
    };
    push("fullName", "Họ tên", profile.fullName ?? "", v.fullName);
    push("className", "Lớp", profile.className ?? "", v.className);
    if (v.majorName)
      push("majorName", "Ngành", profile.majorName ?? "", v.majorName);
    if (v.cohort) push("cohort", "Khóa", profile.cohort ?? "", v.cohort);
    if (v.gpa !== null && Number.isFinite(v.gpa))
      push("gpa", "GPA", gpaText(profile.gpa), gpaText(v.gpa));
    push(
      "academicEligible",
      "Đủ điều kiện học vụ",
      profile.academicEligible ? "Có" : "Không",
      v.academicEligible ? "Có" : "Không",
    );
    if (v.email) push("email", "Email", profile.email ?? "", v.email);
    if (v.phone) push("phone", "Điện thoại", profile.phone ?? "", v.phone);
    return out;
  }
  static validate(
    input: StudentImportRow[],
    context: ImportValidationContext,
  ): StudentImportRow[] {
    const counts = new Map<string, number>();
    const emails = new Map<string, number>();
    input.forEach((row) => {
      counts.set(
        row.values.studentCode,
        (counts.get(row.values.studentCode) || 0) + 1,
      );
      if (row.values.email)
        emails.set(row.values.email, (emails.get(row.values.email) || 0) + 1);
    });
    return input.map((original) => {
      const row: StudentImportRow = {
        ...original,
        values: { ...original.values },
        errors: [],
        status: "VALID",
        action: "CREATE",
        studentId: undefined,
        inTerm: undefined,
        warnings: undefined,
        changes: undefined,
      };
      const v = row.values;
      const error = (field: string, code: string, message: string) =>
        row.errors.push({ field, code, message });
      if (v.studentCode.length < 3 || v.studentCode.length > 50)
        error("studentCode", "CODE_REQUIRED", "Mã SV phải từ 3 đến 50 ký tự");
      if (row.numericCode)
        error(
          "studentCode",
          "CODE_MUST_BE_TEXT",
          "Mã SV đang ở dạng số nên có thể mất số 0 đầu. Trong Excel, hãy định dạng cột mã là Văn bản (Text) rồi nhập lại, hoặc dùng tệp mẫu",
        );
      if ((counts.get(v.studentCode) || 0) > 1)
        error("studentCode", "DUPLICATE_IN_FILE", "Mã SV bị trùng trong tệp");
      if (v.fullName.length < 3)
        error("fullName", "NAME_REQUIRED", "Họ tên ít nhất 3 ký tự");
      if (!v.className) error("className", "CLASS_REQUIRED", "Thiếu lớp");
      if (v.majorName && v.majorName.length > 200)
        error("majorName", "MAJOR_INVALID", "Ngành học tối đa 200 ký tự");
      if (v.gpa === null || !Number.isFinite(v.gpa) || v.gpa < 0 || v.gpa > 4)
        error("gpa", "GPA_INVALID", "GPA bắt buộc từ 0 đến 4");
      if (v.gpa !== null && Number.isFinite(v.gpa) && v.gpa < context.threshold)
        error(
          "gpa",
          "GPA_INELIGIBLE",
          `GPA chưa đạt ngưỡng ${context.threshold} của đợt`,
        );
      if (row.invalidAcademicFlag)
        error(
          "academicEligible",
          "ACADEMIC_FLAG_INVALID",
          "Điều kiện học vụ phải là true hoặc false",
        );
      if (!v.academicEligible)
        error(
          "academicEligible",
          "ACADEMIC_INELIGIBLE",
          "Sinh viên chưa đủ điều kiện học vụ",
        );
      if (
        ![context.trainingSystem.code, context.trainingSystem.name].includes(
          v.trainingSystemCode,
        )
      )
        error(
          "trainingSystemCode",
          "PROGRAM_MISMATCH",
          "Hệ đào tạo không khớp với đợt đích",
        );
      if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
        error("email", "EMAIL_INVALID", "Email không hợp lệ");
      if (v.phone && !/^(0|\+84)[0-9]{9,10}$/.test(v.phone))
        error("phone", "PHONE_INVALID", "Số điện thoại không hợp lệ");
      if (v.email && (emails.get(v.email) || 0) > 1)
        error(
          "email",
          "EMAIL_DUPLICATE_IN_FILE",
          "Email bị trùng giữa các dòng trong tệp",
        );
      const existing = context.students.find(
        (s) => s.studentCode === v.studentCode,
      );
      if (existing) {
        row.studentId = existing.id;
        row.inTerm = existing.inTerm;
        row.action = existing.inTerm ? "SKIP" : "UPDATE";
        if (existing.trainingSystemId !== context.trainingSystem.id)
          error(
            "trainingSystemCode",
            "STUDENT_PROGRAM_CONFLICT",
            "SV hiện có thuộc hệ khác; cần xử lý hồ sơ trước khi nhập",
          );
        if (existing.profile)
          row.changes = ImportRowValidator.changes(v, existing.profile);
        const warnings: ImportRowWarning[] = [];
        if (existing.inTerm)
          warnings.push({
            code: "ALREADY_IN_TERM",
            message: "Đã có trong đợt này. Mặc định bỏ qua, có thể chọn cập nhật thông tin",
          });
        else if (existing.otherTerms?.length)
          warnings.push({
            code: "IN_OTHER_TERM",
            message: `Đang thuộc đợt còn hiệu lực: ${existing.otherTerms
              .map((t) => t.code || t.name)
              .join(", ")}`,
            terms: existing.otherTerms,
          });
        if (warnings.length) row.warnings = warnings;
      }
      const usernameOwner = context.accounts.find(
        (a) => a.username === v.studentCode,
      );
      if (usernameOwner && usernameOwner.id !== existing?.userId)
        error(
          "studentCode",
          "ACCOUNT_CONFLICT",
          "Tên đăng nhập đã thuộc tài khoản khác",
        );
      const emailOwner = v.email
        ? context.accounts.find((a) => a.email === v.email)
        : undefined;
      if (emailOwner && emailOwner.id !== existing?.userId)
        error("email", "EMAIL_TAKEN", "Email đã thuộc tài khoản khác");
      if (row.errors.length) {
        row.action = "ERROR";
        row.status = "ERROR";
      }
      return row;
    });
  }
}
