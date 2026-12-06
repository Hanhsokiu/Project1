import { academicDegreeLabels, academicRankLabels } from "@doan/shared";
import type {
  ImportConfirmOptions,
  ImportRowDto,
  ImportRowWarning,
} from "./import-api";

export type PlannedAction = "CREATE" | "UPDATE" | "SKIP" | "ERROR";
export interface ImportPlan {
  create: number;
  update: number;
  skip: number;
  error: number;
}
const hasWarning = (row: ImportRowDto, code: ImportRowWarning["code"]) =>
  !!row.warnings?.some((w) => w.code === code);

/**
 * Hành động dự kiến của một dòng sau khi áp lựa chọn của Khoa. Quy tắc này phải
 * khớp với `ImportConfirmationValidator.resolve` ở máy chủ; máy chủ vẫn là nơi
 * quyết định cuối cùng vì nó kiểm tra lại dữ liệu lúc xác nhận.
 */
export function plannedAction(
  row: ImportRowDto,
  options: ImportConfirmOptions,
): PlannedAction {
  if (row.errors.length) return "ERROR";
  if (
    row.action === "SKIP" &&
    hasWarning(row, "ALREADY_IN_TERM") &&
    options.inTerm === "UPDATE" &&
    row.changes?.length
  )
    return "UPDATE";
  if (
    row.action === "UPDATE" &&
    hasWarning(row, "IN_OTHER_TERM") &&
    options.otherTerm === "SKIP"
  )
    return "SKIP";
  return row.action as PlannedAction;
}
export function planSummary(
  rows: ImportRowDto[],
  options: ImportConfirmOptions,
): ImportPlan {
  const plan: ImportPlan = { create: 0, update: 0, skip: 0, error: 0 };
  for (const row of rows) {
    const action = plannedAction(row, options);
    if (action === "CREATE") plan.create++;
    else if (action === "UPDATE") plan.update++;
    else if (action === "SKIP") plan.skip++;
    else plan.error++;
  }
  return plan;
}
/** Các dòng hợp lệ có cảnh báo loại này; dòng lỗi không cần Khoa quyết định. */
export function rowsWithWarning(
  rows: ImportRowDto[],
  code: ImportRowWarning["code"],
) {
  return rows.filter((row) => !row.errors.length && hasWarning(row, code));
}
/** Nhãn ngắn đủ để đặt trong ô bảng; câu giải thích dài nằm ở khung lựa chọn. */
export function warningLabel(warning: ImportRowWarning): string {
  if (warning.code === "ALREADY_IN_TERM") return "Đã có trong đợt";
  const terms = (warning.terms ?? [])
    .map((term) => term.code || term.name)
    .filter(Boolean);
  return terms.length ? `Đang ở đợt ${terms.join(", ")}` : "Đang ở đợt khác";
}
export function describePlan(plan: ImportPlan): string {
  return `tạo mới ${plan.create} · cập nhật ${plan.update} · bỏ qua ${plan.skip}`;
}
const labelOf = (labels: Record<string, string>, key?: string | null) =>
  key ? (labels[key] ?? key) : "";
/** Chức danh, học vị, học hàm trong tệp giảng viên; chỉ liệt kê cột nào có điền. */
export function lecturerProfileLine(values: ImportRowDto["values"]): string {
  return [
    values.title ? `Chức danh: ${values.title}` : "",
    values.academicDegree
      ? `Học vị: ${labelOf(academicDegreeLabels, values.academicDegree)}`
      : "",
    values.academicRank
      ? `Học hàm: ${labelOf(academicRankLabels, values.academicRank)}`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
