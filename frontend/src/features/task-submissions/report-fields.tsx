import React from "react";
import type { WeeklyReportContent } from "@doan/shared";
export const reportLabels: Record<keyof WeeklyReportContent, string> = {
  assignedWork: "Công việc được giao",
  completedWork: "Công việc đã thực hiện",
  results: "Kết quả đạt được",
  unfinishedWork: "Công việc chưa hoàn thành",
  unfinishedReason: "Nguyên nhân chưa hoàn thành",
  difficulties: "Khó khăn / vướng mắc",
  solutions: "Phương án giải quyết",
  nextWork: "Dự kiến công việc tiếp theo",
  notes: "Ghi chú bổ sung",
};
export const emptyReport = Object.fromEntries(
  Object.keys(reportLabels).map((k) => [k, ""]),
) as WeeklyReportContent;
/** Bốn mục bắt buộc khi nộp chính thức (khớp WeeklyReportSubmitSchema). */
export const REPORT_REQUIRED: ReadonlyArray<keyof WeeklyReportContent> = [
  "assignedWork",
  "completedWork",
  "results",
  "nextWork",
];
/** Gợi ý ngắn dưới mỗi mục để người mới biết cần viết gì. */
export const reportHints: Record<keyof WeeklyReportContent, string> = {
  assignedWork: "Những việc GVHD giao cho bạn trong tuần này.",
  completedWork: "Bạn đã làm được những gì? Nêu cụ thể.",
  results: "Sản phẩm hoặc kết quả đo được, ví dụ chức năng đã chạy được.",
  unfinishedWork: "Việc chưa xong, nếu có.",
  unfinishedReason:
    "Vì sao chưa xong? Bắt buộc nếu bạn đã ghi việc chưa hoàn thành.",
  difficulties: "Điều gì làm bạn bị chậm hoặc vướng?",
  solutions: "Bạn đã hoặc sẽ xử lý khó khăn đó thế nào?",
  nextWork: "Tuần tới bạn sẽ làm gì?",
  notes: "Điều khác bạn muốn GVHD biết.",
};
/** Các mục báo cáo gom thành ba nhóm theo mạch kể: đã làm gì, vướng gì, làm gì tiếp. */
export const reportGroups: Array<{
  title: string;
  description: string;
  keys: Array<keyof WeeklyReportContent>;
}> = [
  {
    title: "Bạn đã làm gì?",
    description: "Việc được giao, việc đã làm và kết quả.",
    keys: ["assignedWork", "completedWork", "results"],
  },
  {
    title: "Việc chưa xong và vướng mắc",
    description: "Chỉ điền nếu có; nếu không có thì để trống.",
    keys: ["unfinishedWork", "unfinishedReason", "difficulties", "solutions"],
  },
  {
    title: "Kế hoạch tiếp theo",
    description: "Tuần tới bạn dự định làm gì.",
    keys: ["nextWork", "notes"],
  },
];
export function ReportContent({
  value,
}: {
  value?: Partial<WeeklyReportContent> | null;
}) {
  return value ? (
    <dl className="wg-report">
      {Object.entries(reportLabels).map(([key, label]) => {
        const text = value[key as keyof WeeklyReportContent];
        return (
          <div key={key}>
            <dt>{label}</dt>
            <dd className={text ? undefined : "is-empty"}>{text || "—"}</dd>
          </div>
        );
      })}
    </dl>
  ) : null;
}
