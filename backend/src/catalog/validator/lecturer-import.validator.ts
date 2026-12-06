import { AcademicDegreeSchema, AcademicRankSchema, MAX_QUOTA } from "@doan/shared";
import type { LecturerImportRow } from "../dto/catalog.dto";
import { LecturerQuotaValidator } from "./lecturer-quota.validator";
interface Context {
  lecturers: {
    id: string;
    userId: string;
    lecturerCode: string;
    maxStudents?: number;
  }[];
  accounts: { id: string; username: string; email: string | null }[];
  departments: { code: string }[];
  areas: { name: string }[];
  /** Danh mục chức danh; thiếu thì mọi chức danh trong tệp bị coi là không có. */
  titles?: { name: string; abbreviation: string }[];
  /** Số sinh viên đang hướng dẫn chính thức của từng giảng viên, theo mã hồ sơ. */
  assigned?: Record<string, number>;
}
/** Bỏ dấu, chữ hoa và ký tự lạ để nhận cả "Thạc sĩ", "ThS" lẫn "MASTER". */
const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
const DEGREE_ALIASES: Record<string, string> = {
  master: "MASTER",
  thacsi: "MASTER",
  ths: "MASTER",
  doctor: "DOCTOR",
  tiensi: "DOCTOR",
  ts: "DOCTOR",
  phd: "DOCTOR",
};
const RANK_ALIASES: Record<string, string> = {
  none: "NONE",
  khong: "NONE",
  khongco: "NONE",
  associateprofessor: "ASSOCIATE_PROFESSOR",
  phogiaosu: "ASSOCIATE_PROFESSOR",
  pgs: "ASSOCIATE_PROFESSOR",
  professor: "PROFESSOR",
  giaosu: "PROFESSOR",
  gs: "PROFESSOR",
};
export class LecturerImportValidator {
  /** Giá trị lạ được giữ nguyên để validate() báo lỗi đúng chữ người dùng đã nhập. */
  static degree(text: string) {
    return DEGREE_ALIASES[fold(text)] ?? text;
  }
  static rank(text: string) {
    return RANK_ALIASES[fold(text)] ?? text;
  }
  static normalize(
    raw: Record<string, unknown>,
    rowNumber: number,
  ): LecturerImportRow {
    const value = (...keys: string[]) =>
      keys.map((k) => raw[k]).find((v) => v !== undefined && v !== null) ?? "";
    const text = (...keys: string[]) => String(value(...keys)).trim();
    const code = value("lecturerCode", "code", "Mã GV");
    const quota = text("maxStudents", "quota", "Chỉ tiêu");
    const title = text("title", "Chức danh");
    const degree = text("academicDegree", "Học vị");
    const rank = text("academicRank", "Học hàm");
    return {
      rowNumber,
      action: "CREATE",
      status: "VALID",
      errors: [],
      numericCode: typeof code === "number",
      values: {
        lecturerCode: String(code).trim(),
        fullName: text("fullName", "name", "Họ và tên"),
        departmentCode: text("departmentCode", "Bộ môn"),
        researchAreas: text("researchAreas", "Hướng chuyên môn")
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
        maxStudents: quota ? Number(quota) : null,
        title: title || null,
        academicDegree: degree ? LecturerImportValidator.degree(degree) : null,
        academicRank: rank ? LecturerImportValidator.rank(rank) : null,
        email: text("email", "Email").toLowerCase() || null,
        phone: text("phone", "SĐT") || null,
      },
    };
  }
  static validate(
    input: LecturerImportRow[],
    context: Context,
  ): LecturerImportRow[] {
    return input.map((original) => {
      const row: LecturerImportRow = {
        ...original,
        errors: [],
        status: "VALID",
        action: "CREATE",
        lecturerId: undefined,
      };
      const v = row.values;
      const error = (field: string, code: string, message: string) =>
        row.errors.push({ field, code, message });
      if (v.lecturerCode.length < 2 || v.lecturerCode.length > 50)
        error("lecturerCode", "CODE_INVALID", "Mã GV phải từ 2 đến 50 ký tự");
      if (row.numericCode)
        error(
          "lecturerCode",
          "CODE_MUST_BE_TEXT",
          "Mã GV đang ở dạng số nên có thể mất số 0 đầu. Trong Excel, hãy định dạng cột mã là Văn bản (Text) rồi nhập lại, hoặc dùng tệp mẫu",
        );
      if (
        input.filter((r) => r.values.lecturerCode === v.lecturerCode).length > 1
      )
        error("lecturerCode", "DUPLICATE_IN_FILE", "Mã GV bị trùng trong tệp");
      if (v.fullName.length < 3 || v.fullName.length > 200)
        error("fullName", "NAME_INVALID", "Họ tên phải từ 3 đến 200 ký tự");
      if (!context.departments.some((d) => d.code === v.departmentCode))
        error(
          "departmentCode",
          "DEPARTMENT_NOT_FOUND",
          "Mã bộ môn không tồn tại",
        );
      if (
        !v.researchAreas.length ||
        v.researchAreas.some(
          (name) => !context.areas.some((a) => a.name === name),
        ) ||
        new Set(v.researchAreas).size !== v.researchAreas.length
      )
        error(
          "researchAreas",
          "AREAS_INVALID",
          "Chọn hướng chuyên môn đang hoạt động, không trùng; phân cách bằng dấu chấm phẩy",
        );
      if (
        v.maxStudents === null ||
        !Number.isInteger(v.maxStudents) ||
        v.maxStudents < 0 ||
        v.maxStudents > MAX_QUOTA
      )
        error(
          "maxStudents",
          "QUOTA_INVALID",
          `Chỉ tiêu phải là số nguyên từ 0 đến ${MAX_QUOTA}`,
        );
      if (
        v.title &&
        !(context.titles ?? []).some(
          (t) =>
            t.name.trim().toLowerCase() === v.title!.trim().toLowerCase() ||
            t.abbreviation.trim().toLowerCase() ===
              v.title!.trim().toLowerCase(),
        )
      )
        error(
          "title",
          "TITLE_NOT_FOUND",
          "Chức danh không có trong danh mục chức danh",
        );
      if (
        v.academicDegree &&
        !(AcademicDegreeSchema.options as readonly string[]).includes(
          v.academicDegree,
        )
      )
        error(
          "academicDegree",
          "DEGREE_INVALID",
          "Học vị phải là Thạc sĩ hoặc Tiến sĩ",
        );
      if (
        v.academicRank &&
        !(AcademicRankSchema.options as readonly string[]).includes(
          v.academicRank,
        )
      )
        error(
          "academicRank",
          "RANK_INVALID",
          "Học hàm phải là Không có, Phó giáo sư hoặc Giáo sư",
        );
      if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
        error("email", "EMAIL_INVALID", "Email không hợp lệ");
      if (v.phone && !/^(0|\+84)[0-9]{9,10}$/.test(v.phone))
        error("phone", "PHONE_INVALID", "Số điện thoại không hợp lệ");
      if (v.email && input.filter((r) => r.values.email === v.email).length > 1)
        error("email", "EMAIL_DUPLICATE_IN_FILE", "Email bị trùng trong tệp");
      const existing = context.lecturers.find(
        (l) => l.lecturerCode === v.lecturerCode,
      );
      if (existing) {
        row.action = "UPDATE";
        row.lecturerId = existing.id;
        if (v.maxStudents !== null && Number.isInteger(v.maxStudents)) {
          const quota = LecturerQuotaValidator.violation(
            v.maxStudents,
            existing.maxStudents,
            context.assigned?.[existing.id] ?? 0,
          );
          if (quota) error("maxStudents", "QUOTA_BELOW_ASSIGNED", quota);
        }
      }
      if (
        context.accounts.some(
          (a) => a.username === v.lecturerCode && a.id !== existing?.userId,
        )
      )
        error(
          "lecturerCode",
          "ACCOUNT_CONFLICT",
          "Tên đăng nhập đã thuộc tài khoản khác",
        );
      if (
        v.email &&
        context.accounts.some(
          (a) => a.email === v.email && a.id !== existing?.userId,
        )
      )
        error("email", "EMAIL_TAKEN", "Email đã thuộc tài khoản khác");
      if (row.errors.length) {
        row.action = "ERROR";
        row.status = "ERROR";
      }
      return row;
    });
  }
}
