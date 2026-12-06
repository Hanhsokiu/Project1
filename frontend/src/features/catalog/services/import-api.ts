import { httpClient } from "../../../shared/api/http-client";
import { apiData } from "../../../shared/api/api-data";
export type ImportKind = "student" | "lecturer";
export type ImportMode = "STRICT" | "VALID_ONLY";
/**
 * Lựa chọn của Khoa cho các dòng có cảnh báo khi xác nhận import sinh viên.
 * Máy chủ đối chiếu lại dữ liệu lúc xác nhận nên đây chỉ là ý định của người dùng.
 */
export interface ImportConfirmOptions {
  /** Sinh viên đã có trong đợt: bỏ qua (mặc định) hoặc cập nhật theo tệp. */
  inTerm: "SKIP" | "UPDATE";
  /** Sinh viên đang ở đợt khác còn hiệu lực: vẫn thêm vào đợt này hoặc bỏ qua. */
  otherTerm: "INCLUDE" | "SKIP";
}
/**
 * Xác nhận nhập hàng trăm dòng phải băm mật khẩu cho từng tài khoản mới nên lâu
 * hơn nhiều so với thời gian chờ 20 giây của các yêu cầu thông thường.
 */
export const IMPORT_CONFIRM_TIMEOUT_MS = 180_000;
export interface ImportRowWarning {
  code: "ALREADY_IN_TERM" | "IN_OTHER_TERM";
  message: string;
  terms?: { code: string; name: string; status: string }[];
}
export interface ImportRowChange {
  field: string;
  label: string;
  from: string;
  to: string;
}
export interface ImportRowDto {
  rowNumber: number;
  values: {
    studentCode?: string;
    lecturerCode?: string;
    fullName: string;
    className?: string;
    departmentCode?: string;
    researchAreas?: string[];
    maxStudents?: number | null;
    title?: string | null;
    academicDegree?: string | null;
    academicRank?: string | null;
    cohort?: string;
    trainingSystemCode?: string;
    gpa?: number | null;
    email?: string | null;
    phone?: string | null;
  };
  action: string;
  status: string;
  errors: { field: string; code: string; message: string }[];
  /** Chỉ có ở import sinh viên. */
  inTerm?: boolean;
  warnings?: ImportRowWarning[];
  changes?: ImportRowChange[];
}
export interface ImportJobDto {
  id: string;
  type: "STUDENT" | "LECTURER";
  termId: string | null;
  fileName: string;
  status: "VALIDATED" | "DONE" | "PARTIAL";
  totalRows: number;
  validRows: number;
  invalidRows: number;
  successRows: number;
  errorRows: number;
  skippedRows: number;
  canConfirm: boolean;
  mode?: ImportMode | null;
  rows: ImportRowDto[];
}
const jobPath = (id: string, kind: ImportKind) =>
  kind === "student" ? `/imports/${id}` : `/imports/lecturers/${id}`;
/** Axios báo quá thời gian bằng câu tiếng Anh; máy chủ có thể vẫn đang ghi dữ liệu. */
function explainTimeout(error: unknown): unknown {
  const message = error instanceof Error ? error.message : "";
  if (!/timeout of \d+\s*ms exceeded/i.test(message)) return error;
  return Object.assign(
    new Error(
      "Máy chủ xử lý quá lâu nên chưa nhận được kết quả. Việc nhập có thể vẫn đang chạy; hãy chờ ít phút rồi bấm “Tải lại kết quả” để kiểm tra trước khi nhập lại.",
    ),
    { code: "IMPORT_CONFIRM_TIMEOUT" },
  );
}
export const importApi = {
  async preview(file: File, termId: string, kind: ImportKind = "student") {
    const body = new FormData();
    body.append("file", file);
    body.append("termId", termId);
    const response = await httpClient.post<{ data: ImportJobDto }>(
      `/imports/${kind === "student" ? "students" : "lecturers"}/preview`,
      body,
      { headers: { "Content-Type": "multipart/form-data" } },
    );
    return response.data.data;
  },
  async confirm(
    id: string,
    mode: ImportMode,
    kind: ImportKind = "student",
    options?: ImportConfirmOptions,
  ) {
    try {
      const response = await httpClient.post<{ data: ImportJobDto }>(
        `${jobPath(id, kind)}/confirm`,
        { mode, ...(kind === "student" ? options : undefined) },
        { timeout: IMPORT_CONFIRM_TIMEOUT_MS },
      );
      return response.data.data;
    } catch (error) {
      throw explainTimeout(error);
    }
  },
  get: (id: string, kind: ImportKind = "student") =>
    apiData<ImportJobDto>("GET", jobPath(id, kind)),
  async template(format: "csv" | "xlsx", kind: ImportKind = "student") {
    const response = await httpClient.get(
      `/imports/${kind === "student" ? "students" : "lecturers"}/template?format=${format}`,
      { responseType: "blob" },
    );
    const url = URL.createObjectURL(response.data);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `mau-${kind === "student" ? "sinh-vien" : "giang-vien"}.${format}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
