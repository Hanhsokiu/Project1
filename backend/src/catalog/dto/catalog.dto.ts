import { z } from "zod";
import {
  AcademicDegreeSchema,
  AcademicRankSchema,
  MAX_QUOTA,
} from "@doan/shared";
const contactEmail = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z.string().trim().email("Email không hợp lệ").nullable().optional(),
);
const phone = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z
    .string()
    .trim()
    .regex(/^(0|\+84)[0-9]{9,10}$/, "Số điện thoại không hợp lệ")
    .nullable()
    .optional(),
);
const gpa = z.preprocess(
  (v) => (v === null || (typeof v === "string" && !v.trim()) ? undefined : v),
  z.coerce.number().min(0, "GPA phải từ 0 đến 4").max(4, "GPA phải từ 0 đến 4"),
);
export const studentSchema = z.object({
  studentCode: z.string().trim().min(3).max(50),
  fullName: z.string().trim().min(3).max(200),
  className: z.string().trim().min(1).max(100),
  majorName: z.string().trim().min(1).max(200).optional(),
  cohort: z.string().trim().max(50).optional().default(""),
  trainingSystemId: z.string().uuid(),
  gpa,
  academicEligible: z.boolean().optional().default(true),
  email: contactEmail,
  phone,
  isActive: z.boolean().optional().default(true),
});
export const studentPatchSchema = studentSchema.partial();
export const lecturerSchema = z.object({
  lecturerCode: z.string().trim().min(2).max(50),
  fullName: z.string().trim().min(3).max(200),
  departmentId: z.string().uuid(),
  titleId: z.string().uuid().nullable().optional(),
  academicDegree: AcademicDegreeSchema.nullable().optional(),
  academicRank: AcademicRankSchema.optional(),
  email: contactEmail,
  phone,
  maxStudents: z.coerce.number().int().min(0).max(MAX_QUOTA).default(5),
  researchAreaIds: z
    .array(z.string().uuid())
    .min(1)
    .refine((v) => new Set(v).size === v.length, "Hướng chuyên môn bị trùng"),
  isActive: z.boolean().default(true),
});
export const lecturerPatchSchema = lecturerSchema.partial();
export const namedCatalogSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(2).max(200),
});
export const areaSchema = z.object({
  isActive: z.boolean().optional(),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(3000).nullable().optional(),
  departmentId: z.string().uuid().optional(),
});
export type StudentInput = z.infer<typeof studentSchema>;
export type LecturerInput = z.infer<typeof lecturerSchema>;
export interface CatalogQuery {
  page: number;
  pageSize: number;
  search?: string;
  termId?: string;
  trainingSystemId?: string;
  className?: string;
  academicEligible?: boolean;
  departmentId?: string;
  researchAreaId?: string;
  isActive?: boolean;
}
export interface ImportValues {
  majorName?: string;
  studentCode: string;
  fullName: string;
  className: string;
  cohort: string;
  trainingSystemCode: string;
  gpa: number | null;
  email: string | null;
  phone: string | null;
  academicEligible: boolean;
}
export interface ImportRowError {
  field: string;
  code: string;
  message: string;
}
/** Cảnh báo không chặn dòng, để Khoa quyết định ở bước xác nhận (UC04). */
export interface ImportRowWarning {
  code: "ALREADY_IN_TERM" | "IN_OTHER_TERM";
  message: string;
  /** Các đợt khác còn hiệu lực mà sinh viên đang thuộc (chỉ có với IN_OTHER_TERM). */
  terms?: { code: string; name: string; status: string }[];
}
/** Một trường của hồ sơ hiện có sẽ bị ghi đè nếu dòng được cập nhật. */
export interface ImportRowChange {
  field: string;
  label: string;
  from: string;
  to: string;
}
export interface StudentImportRow {
  rowNumber: number;
  values: ImportValues;
  action: "CREATE" | "UPDATE" | "SKIP" | "ERROR";
  status: "VALID" | "ERROR" | "IMPORTED" | "SKIPPED";
  errors: ImportRowError[];
  studentId?: string;
  numericCode?: boolean;
  invalidAcademicFlag?: boolean;
  /** Sinh viên đã có trong đợt đích; không thêm lại vào danh sách đợt. */
  inTerm?: boolean;
  warnings?: ImportRowWarning[];
  /** Có mặt khi hồ sơ hiện có đã biết; rỗng nghĩa là cập nhật không đổi gì. */
  changes?: ImportRowChange[];
}
export interface ImportFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}
export interface LecturerImportValues {
  lecturerCode: string;
  fullName: string;
  departmentCode: string;
  researchAreas: string[];
  maxStudents: number | null;
  /** Tên hoặc viết tắt của chức danh trong danh mục; bỏ trống thì giữ nguyên. */
  title?: string | null;
  /** MASTER | DOCTOR (giá trị lạ được giữ nguyên để báo lỗi); bỏ trống thì giữ nguyên. */
  academicDegree?: string | null;
  /** NONE | ASSOCIATE_PROFESSOR | PROFESSOR (giá trị lạ được giữ nguyên để báo lỗi). */
  academicRank?: string | null;
  email: string | null;
  phone: string | null;
}
export interface LecturerImportRow {
  rowNumber: number;
  values: LecturerImportValues;
  action: StudentImportRow["action"];
  status: StudentImportRow["status"];
  errors: ImportRowError[];
  lecturerId?: string;
  numericCode?: boolean;
}
export type ConfirmMode = "STRICT" | "VALID_ONLY";
/** Lựa chọn của Khoa cho các dòng có cảnh báo khi xác nhận import sinh viên. */
export interface ConfirmOptions {
  /** Sinh viên đã có trong đợt: bỏ qua (mặc định) hoặc cập nhật thông tin. */
  inTerm: "SKIP" | "UPDATE";
  /** Sinh viên đang thuộc đợt khác còn hiệu lực: vẫn nhập (mặc định, như trước) hoặc bỏ qua. */
  otherTerm: "INCLUDE" | "SKIP";
}
export type ReferenceKind =
  "departments" | "training-systems" | "research-areas";
