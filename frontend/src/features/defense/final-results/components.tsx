import { useState } from "react";
import type {
  FinalResultCommand,
  FinalResultState,
  FinalResultView,
} from "@doan/shared";
import {
  Actions,
  Button,
  Card,
  Empty,
  Field,
  Notice,
  StatePill,
  Table,
} from "../defense-ui";
export const resultStates: Record<FinalResultState, string> = {
  INCOMPLETE: "Chưa đủ dữ liệu",
  READY: "Đủ dữ liệu để tính thử",
  AWAITING_CONFIRMATION: "Chờ hội đồng xác nhận",
  CONFIRMED: "Hội đồng đã xác nhận — chờ Khoa chốt",
  FINALIZED: "Đã chốt — chưa công bố",
  PUBLISHED: "Đã công bố",
  STALE: "Nguồn đã thay đổi — cần Khoa xử lý",
  LEGACY_UNVERIFIED: "Kết quả cũ chưa xác minh",
};
const sourceNames: Record<string, string> = {
  ADVISOR_UC17: "GVHD (tổng kết UC17)",
  PROCESS_UC16: "Đánh giá giai đoạn UC16",
  REVIEWER: "Phản biện",
  COMMITTEE: "Hội đồng",
};
const reasons: Record<string, string> = {
  UC24_POLICY_REQUIRED: "Chưa có chính sách tổng hợp được duyệt.",
  UNSUPPORTED_POLICY: "Công thức hoặc quy trình chưa được hỗ trợ/phê duyệt.",
  INVALID_WEIGHTS: "Trọng số chưa hợp lệ.",
  ADVISOR_SOURCE_UNVERIFIED: "Chưa xác nhận nguồn điểm hướng dẫn.",
  UC16_OFFICIAL_GRADE_READER_REQUIRED:
    "Chưa có nguồn điểm quá trình chính thức để tổng hợp.",
  UC24_SCHEMA_REQUIRED: "Database chưa sẵn sàng cho kết quả bảo vệ.",
  UC17_UC23_SCHEMA_REQUIRED: "Các nguồn điểm chưa sẵn sàng.",
  UC24_NOT_ENABLED: "Thao tác ghi chưa được nhóm cho phép bật.",
  COMMITTEE_CONFIRMATION_REQUIRED: "Chưa đủ xác nhận của hội đồng.",
  COMMITTEE_CONFIRM_PERMISSION_REQUIRED:
    "Chỉ thành viên được phân quyền mới được xác nhận.",
  FACULTY_PERMISSION_REQUIRED: "Cần quyền và phạm vi quản lý của Khoa.",
  FINALIZED_CURRENT_RESULT_REQUIRED: "Cần kết quả đã chốt và còn hiệu lực.",
  FINALIZATION_WINDOW_CLOSED: "Ngoài mốc xác nhận/chốt kết quả.",
  PUBLICATION_WINDOW_CLOSED: "Chưa đến hoặc đã hết mốc công bố.",
  DEFENSE_PHASE_CLOSED: "Giai đoạn bảo vệ chưa mở hoặc đã khóa.",
  RESULT_SOURCE_CHANGED:
    "Nguồn đã thay đổi; cần Khoa xử lý, không tự tính lại kết quả cũ.",
  RESULT_IMMUTABLE: "Kết quả đã chốt được khóa.",
  ROLE_ALREADY_CONFIRMED: "Vai trò này đã xác nhận.",
  SEPARATION_OF_DUTIES_REQUIRED:
    "Cần người thực hiện khác theo quy định phân tách trách nhiệm.",
  RESULT_NOT_RELEASED: "Kết quả chưa được phép hiển thị.",
  LEGACY_RESULT_UNVERIFIED: "Kết quả cũ chưa có chứng cứ xác minh.",
  NOT_PERMITTED: "Không có quyền thực hiện.",
  SCHEDULE_NOT_CURRENT: "Lịch bảo vệ chưa chốt hoặc không còn hiệu lực.",
  COMMITTEE_NOT_CURRENT: "Hội đồng/phân công chưa có hiệu lực.",
  ADVISOR_GRADE_UNVERIFIED: "Điểm hoặc xác nhận của GVHD chưa được xác minh.",
  CONFIRMATION_NOT_CURRENT: "Xác nhận hội đồng không còn hiệu lực.",
};
export function resultReason(code: string) {
  if (code.startsWith("COMMITTEE_GRADE_MISSING"))
    return "Còn thiếu phiếu hội đồng bắt buộc.";
  if (code.startsWith("REVIEWER_GRADE_MISSING"))
    return "Còn thiếu phiếu phản biện bắt buộc.";
  if (code.includes("GRADE_UNVERIFIED"))
    return "Phiếu điểm chưa chốt hoặc không còn hiệu lực.";
  return reasons[code] ?? code;
}
export function FinalResultRows({
  items,
  select,
  selectedId,
}: {
  items: FinalResultView[];
  select: (v: FinalResultView) => void;
  selectedId?: string;
}) {
  if (!items.length)
    return <Empty title="Không có kết quả trong phạm vi được cấp quyền." />;
  const headings = [
    "Sinh viên",
    "Hội đồng",
    "Trạng thái",
    "Phiếu hợp lệ / bắt buộc",
    "GVHD",
    "Phản biện",
    "Hội đồng",
    "Điểm cuối",
    "Chi tiết",
  ];
  return (
    <Table label="Danh sách kết quả bảo vệ">
      <thead>
        <tr>
          {headings.map((c, i) => (
            <th key={i}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {items.map((v) => {
          const score = v.savedCalculation ?? v.calculation;
          return (
            <tr
              key={v.termStudentId}
              className={
                selectedId === v.termStudentId ? "is-selected" : undefined
              }
            >
              <td data-label="Sinh viên">
                {v.studentCode} — {v.studentName}
              </td>
              <td data-label="Hội đồng">{v.committeeCode ?? "—"}</td>
              <td data-label="Trạng thái">
                <StatePill state={v.state}>{resultStates[v.state]}</StatePill>
              </td>
              <td data-label="Phiếu hợp lệ / bắt buộc">
                {v.visibility === "STUDENT"
                  ? "—"
                  : `${v.validCount} / ${v.requiredCount ?? "chưa xác minh"}`}
              </td>
              <td data-label="GVHD">{score?.components.ADVISOR_UC17 ?? "—"}</td>
              <td data-label="Phản biện">{score?.reviewerScore ?? "—"}</td>
              <td data-label="Điểm hội đồng">{score?.committeeScore ?? "—"}</td>
              <td data-label="Điểm cuối">
                <strong>{score?.finalScore ?? "—"}</strong>
                {v.state === "READY" ? " (dự kiến)" : ""}
              </td>
              <td data-label="Chi tiết">
                <Button type="button" onClick={() => select(v)}>
                  Chi tiết
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
export function FinalResultDetail({
  value: v,
  pending,
  command,
  preview,
}: {
  value: FinalResultView;
  pending: boolean;
  command: (
    action: "confirm" | "finalize" | "publish",
    b: FinalResultCommand,
  ) => void;
  preview: () => void;
}) {
  const [reason, setReason] = useState("");
  const saved = v.savedCalculation,
    score = saved ?? v.calculation,
    displayedPolicy = saved ? v.savedPolicy : v.policy,
    displayedSources = saved ? v.savedSources : v.sources;
  return (
    <Card>
      <h2>
        {v.studentCode} — {v.studentName}
      </h2>
      <p>{v.title}</p>
      <div className="dfn-pills">
        <StatePill state={v.state}>{resultStates[v.state]}</StatePill>
      </div>
      {v.schedule && (
        <p>
          Lịch bảo vệ: {v.schedule.startAt} → {v.schedule.endAt}
        </p>
      )}
      {v.blockers.map((b, i) => (
        <Notice key={i} tone="warning">
          {resultReason(b)}
        </Notice>
      ))}
      {score && (
        <>
          <div className="dfn-total">
            <span>
              {saved
                ? "Kết quả đã lưu"
                : v.visibility === "STUDENT"
                  ? "Kết quả chính thức"
                  : "Kết quả tính thử, chưa chốt"}
              :
            </span>{" "}
            <strong>{score.finalScore}</strong>
          </div>
          <p>
            {score.isPassed === null
              ? "Chưa áp dụng quy định đạt/xếp loại."
              : score.isPassed
                ? "Đạt"
                : "Chưa đạt"}{" "}
            {score.classification ?? ""}
          </p>
        </>
      )}
      {v.visibility === "INTERNAL" && (
        <>
          <p>
            Phiếu hợp lệ: {v.validCount}/{v.requiredCount ?? "chưa xác minh"};
            còn thiếu: {v.missingCount ?? "chưa xác minh"}.
          </p>
          {!!displayedSources.length && (
            <Table label="Các nguồn điểm">
              <thead>
                <tr>
                  <th>Nguồn điểm</th>
                  <th>Giảng viên</th>
                  <th>Vai trò</th>
                  <th>Điểm</th>
                  <th>Phiên bản</th>
                </tr>
              </thead>
              <tbody>
                {displayedSources.map((s) => (
                  <tr key={s.source + s.lecturerId}>
                    <td data-label="Nguồn điểm">{sourceNames[s.source]}</td>
                    <td data-label="Giảng viên">
                      {v.lecturerNames[s.lecturerId] ?? s.lecturerId}
                    </td>
                    <td data-label="Vai trò">{s.role}</td>
                    <td data-label="Điểm">{s.totalScore}</td>
                    <td data-label="Phiên bản">{s.revision}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {displayedPolicy && (
            <div>
              <h3>Quy định {displayedPolicy.version}</h3>
              <p>{displayedPolicy.reference}</p>
              <p>
                {displayedPolicy.components
                  .map((c) => `${sourceNames[c.source]} × ${c.weight}`)
                  .join(" + ")}
              </p>
              <p>
                Tổng hợp phản biện: {displayedPolicy.reviewerAggregate.mode};
                hội đồng: {displayedPolicy.committeeAggregate.mode}. Làm tròn
                cuối: {displayedPolicy.finalRounding.mode},{" "}
                {displayedPolicy.finalRounding.decimalPlaces} chữ số; bước điểm{" "}
                {displayedPolicy.finalStep}.
              </p>
            </div>
          )}
          {v.confirmations.map((c) => (
            <p key={c.role}>
              Đã xác nhận: {c.role} — {c.actor}, {c.at}
            </p>
          ))}
          {v.finalizedAt && (
            <p>
              Khoa chốt: {v.finalizedBy}, {v.finalizedAt}
            </p>
          )}
          {v.publishedAt && (
            <p>
              Công bố: {v.publishedBy}, {v.publishedAt}
            </p>
          )}
          <Actions>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={preview}
            >
              Tính thử / kiểm tra lại nguồn
            </Button>
          </Actions>
          <Field label="Lý do xác nhận (nếu quy định yêu cầu)">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={4000}
              disabled={pending}
            />
          </Field>
          {(["confirm", "finalize", "publish"] as const).map((action) => (
            <div key={action} className="dfn-action-item">
              <Button
                type="button"
                disabled={
                  pending ||
                  v.actions[action].length > 0 ||
                  (action === "confirm" &&
                    !!v.policy?.confirmation.reasonRequired &&
                    !reason.trim())
                }
                onClick={() =>
                  command(action, {
                    termId: v.termId,
                    expectedRevision: v.revision,
                    policyHash: v.policyHash,
                    evidenceHash: v.evidenceHash,
                    ...(reason.trim() ? { reason: reason.trim() } : {}),
                  })
                }
              >
                {
                  {
                    confirm: "Hội đồng xác nhận",
                    finalize: "Khoa chốt và khóa kết quả",
                    publish: "Công bố kết quả",
                  }[action]
                }
              </Button>
              {v.actions[action].map((b, i) => (
                <p key={i}>{resultReason(b)}</p>
              ))}
            </div>
          ))}
          {!!v.history.length && (
            <details>
              <summary>Lịch sử thao tác</summary>
              {v.history.map((h, i) => (
                <p key={i}>
                  {h.at} — {h.action} — {h.actor} — phiên bản {h.revision}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </Card>
  );
}
