import { useState } from "react";
import { ReviewerGradeCommandSchema } from "@doan/shared";
import type { ReviewerGradeCommand, ReviewerGradeView } from "@doan/shared";
import {
  Actions,
  Button,
  Card,
  Empty,
  Field,
  Notice,
  Reasons,
  StatePill,
  Table,
} from "../defense-ui";
export const gradeLabels: Record<string, string> = {
  SCORE_PRECISION_UNSUPPORTED:
    "Policy yêu cầu độ chính xác vượt Decimal(4,1); cần review schema, không tự làm tròn",
  RUBRIC_RANGE_UNSUPPORTED:
    "Rubric vượt giới hạn 0–10 của SCORE_DETAIL; cần review schema",
  NONE: "Chưa chấm",
  DRAFT: "Bản nháp",
  FINALIZED: "Đã chốt",
  STALE: "Không còn hiệu lực",
  LEGACY_UNVERIFIED: "Điểm cũ cần đối soát",
  UC22_NOT_ENABLED: "Nhóm chưa bật ghi UC22",
  UC22_POLICY_REQUIRED: "Chưa có chính sách phản biện được duyệt",
  UC22_SCHEMA_REQUIRED: "Cần triển khai schema UC22 đã review",
  UC20_SCHEMA_REQUIRED: "Cần schema phân công phản biện UC20",
  REVIEWER_NOT_CURRENT: "Phân công phản biện không còn hiệu lực",
  FINAL_PDF_REQUIRED: "Chưa có PDF cuối hợp lệ",
  FILE_NOT_AVAILABLE: "Không đọc được PDF trên storage",
  FILE_INTEGRITY_FAILED: "PDF sai checksum",
  GRADE_SOURCE_CHANGED: "Nguồn phiếu đã thay đổi",
  PDF_OR_ASSIGNMENT_CHANGED_REVIEW_REQUIRED:
    "PDF hoặc phân công đã đổi; cần đối soát trước khi đánh giá lại",
  GRADE_FINALIZED_IMMUTABLE:
    "Phiếu đã chốt, chưa có quy trình sửa sau chốt được duyệt",
  UC21_CURRENT_SCHEDULE_REQUIRED:
    "Policy yêu cầu lịch UC21 đã chốt còn hiệu lực",
  UC21_PUBLISHED_REQUIRED: "Policy yêu cầu công bố lịch",
  GRADING_WINDOW_CLOSED: "Ngoài cửa sổ chấm theo lịch",
  RUBRIC_SOURCE_MISMATCH: "Rubric không khớp dữ liệu của đợt",
};
export function ReviewerGradeRows({
  items,
  select,
  selectedKey,
}: {
  items: ReviewerGradeView[];
  select: (v: ReviewerGradeView) => void;
  selectedKey?: string;
}) {
  if (!items.length)
    return <Empty title="Không có hồ sơ phản biện trong phạm vi/bộ lọc" />;
  return (
    <Table label="Danh sách hồ sơ phản biện">
      <thead>
        <tr>
          <th>Sinh viên / Đề tài</th>
          <th>GVHD / Hội đồng</th>
          <th>Lịch</th>
          <th>Phiếu</th>
          <th>Chi tiết</th>
        </tr>
      </thead>
      <tbody>
        {items.map((v) => {
          const key = `${v.termStudentId}:${v.reviewerId}`;
          return (
            <tr
              key={key}
              className={selectedKey === key ? "is-selected" : undefined}
            >
              <td data-label="Sinh viên / Đề tài">
                <div>
                  <strong>
                    {v.studentCode} · {v.studentName}
                  </strong>
                  <small>{v.title}</small>
                </div>
              </td>
              <td data-label="GVHD / Hội đồng">
                <div>
                  <strong>{v.advisorName ?? "Chưa xác minh GVHD"}</strong>
                  <small>{v.committeeId ?? "Chưa xác minh hội đồng"}</small>
                </div>
              </td>
              <td data-label="Lịch">
                {v.schedule
                  ? `${v.schedule.date} · ${v.schedule.period}`
                  : "Không yêu cầu lịch hoặc chưa có lịch được phép xem"}
              </td>
              <td data-label="Phiếu">
                <StatePill state={v.state}>{gradeLabels[v.state]}</StatePill>
              </td>
              <td data-label="Chi tiết">
                <Button variant="secondary" onClick={() => select(v)}>
                  Xem phiếu phản biện
                </Button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}
export function ReviewerGradeEditor({
  view,
  pending,
  download,
  submit,
}: {
  view: ReviewerGradeView;
  pending: boolean;
  download: () => Promise<void>;
  submit: (action: "save" | "finalize", body: ReviewerGradeCommand) => void;
}) {
  const [score, setScore] = useState(view.score?.totalScore ?? ""),
    [criteria, setCriteria] = useState<Record<string, string>>(
      view.score?.criterionScores ?? {},
    ),
    [feedback, setFeedback] = useState(
      view.feedback ?? {
        comment: "",
        strengths: "",
        weaknesses: "",
        questions: "",
      },
    ),
    [downloaded, setDownloaded] = useState(false),
    [error, setError] = useState(""),
    [downloading, setDownloading] = useState(false);
  const blocked =
    pending || view.blockers.length > 0 || !view.report || !view.assignment;
  const send = (action: "save" | "finalize") => {
    const parsed = ReviewerGradeCommandSchema.safeParse({
      termId: view.termId,
      expectedRevision: view.revision,
      assignmentId: view.assignment?.assignmentId,
      assignmentRevision: view.assignment?.revision,
      assignmentEvidenceHash: view.assignment?.evidenceHash,
      reportVersionId: view.report?.id,
      reportChecksum: view.report?.checksum,
      policyHash: view.policyHash,
      rubricHash: view.rubricHash,
      scheduleHash: view.schedule?.hash ?? null,
      totalScore: score.trim() || null,
      criterionScores: Object.fromEntries(
        Object.entries(criteria).filter(([, v]) => v !== ""),
      ),
      ...feedback,
    });
    if (!parsed.success) {
      setError(
        "Kiểm tra điểm dạng số thập phân và binding hồ sơ; tải lại nếu nguồn đã đổi.",
      );
      return;
    }
    if (!downloaded) {
      setError("Hãy tải đúng PDF hiện hành trước khi lưu/chốt.");
      return;
    }
    setError("");
    submit(action, parsed.data);
  };
  const canEdit = view.permissions.save || view.permissions.finalize;
  return (
    <Card
      title={`${view.studentCode} · ${view.studentName}`}
      description={
        canEdit
          ? "Làm lần lượt: tải và đọc PDF, nhập điểm, viết nhận xét, rồi lưu nháp hoặc chốt phiếu."
          : undefined
      }
    >
      <div className="dfn-pills">
        <StatePill state={view.state}>{gradeLabels[view.state]}</StatePill>
      </div>
      <p>{view.title}</p>
      {view.proposalSummary && (
        <details>
          <summary>Đề cương đã chốt</summary>
          {Object.entries({
            "Mục tiêu": view.proposalSummary.objectives,
            "Phạm vi": view.proposalSummary.scope,
            "Nội dung": view.proposalSummary.mainContents,
            "Công cụ": view.proposalSummary.tools,
            "Kết quả dự kiến": view.proposalSummary.expectedResults,
          }).map(([label, text]) => (
            <p key={label}>
              <strong>{label}: </strong>
              {text}
            </p>
          ))}
        </details>
      )}
      <p>
        {gradeLabels[view.state]} · Revision {view.revision}
      </p>
      {view.report ? (
        <p>
          PDF phiên bản {view.report.sequence} · {view.report.name}
        </p>
      ) : (
        <Notice tone="warning">Chưa có PDF cuối hợp lệ để phản biện.</Notice>
      )}
      <Actions>
        <Button
          variant="secondary"
          disabled={!view.permissions.download || downloading || pending}
          onClick={async () => {
            setDownloading(true);
            setError("");
            try {
              await download();
              setDownloaded(true);
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : "Không tải được PDF; tải lại hồ sơ.",
              );
            } finally {
              setDownloading(false);
            }
          }}
        >
          {downloading ? "Đang tải PDF…" : "Tải PDF cuối qua API private"}
        </Button>
      </Actions>
      {downloaded && (
        <Notice tone="success">
          Đã tải PDF phiên bản hiện hành trong phiên làm việc này.
        </Notice>
      )}
      <Reasons
        values={view.blockers}
        translate={(x) => gradeLabels[x] ?? x}
        title="Chưa thể chấm phiếu này"
      />
      <p>
        Policy: {view.policy?.version ?? "Chờ phê duyệt"}. Điểm/nhận xét chưa
        công bố cho sinh viên.
      </p>
      {view.policy?.rubric && (
        <p>
          Rubric: {view.policy.rubric.version}; tổng quy đổi thang 10 chính xác,
          không tự làm tròn.
        </p>
      )}
      {canEdit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send("finalize");
          }}
        >
          <h3>Điểm</h3>
          <div className="dfn-criteria">
            {view.policy?.rubric?.criteria.map((c) => (
              <div key={c.id} className="dfn-criterion">
                <Field
                  label={`${c.name} · trọng số ${c.weight} · tối đa ${c.maxScore} · bước ${c.step}`}
                >
                  <input
                    inputMode="decimal"
                    value={criteria[c.id] ?? ""}
                    disabled={blocked}
                    onChange={(e) =>
                      setCriteria({ ...criteria, [c.id]: e.target.value })
                    }
                  />
                </Field>
              </div>
            ))}
          </div>
          <Field
            label={`Điểm tổng (0–10); bước ${view.policy?.scoreStep ?? "chờ phê duyệt"}`}
          >
            <input
              inputMode="decimal"
              value={score}
              disabled={blocked}
              onChange={(e) => setScore(e.target.value)}
            />
          </Field>
          <h3>Nhận xét</h3>
          {(
            [
              ["comment", "Nhận xét phản biện"],
              ["strengths", "Ưu điểm"],
              ["weaknesses", "Nhược điểm"],
              ["questions", "Câu hỏi phản biện"],
            ] as const
          ).map(([key, label]) => (
            <Field
              key={key}
              label={`${label}${view.policy?.requiredFeedback.includes(key) ? " (bắt buộc khi chốt)" : ""}`}
            >
              <textarea
                maxLength={12000}
                value={feedback[key]}
                disabled={blocked}
                onChange={(e) =>
                  setFeedback({ ...feedback, [key]: e.target.value })
                }
              />
            </Field>
          ))}
          {!downloaded && (
            <Notice>
              Tải và đọc PDF hiện hành trước khi lưu/chốt. Mỗi phiếu gắn đúng
              PDF và phân công.
            </Notice>
          )}
          {pending && <Notice>Đang lưu phiếu…</Notice>}
          <Actions>
            {view.policy?.draftAllowed && (
              <Button
                type="button"
                disabled={blocked || !view.permissions.save || !downloaded}
                onClick={() => send("save")}
              >
                Lưu nháp
              </Button>
            )}
            <Button
              type="submit"
              disabled={blocked || !view.permissions.finalize || !downloaded}
            >
              Chốt phiếu phản biện
            </Button>
          </Actions>
        </form>
      ) : (
        <div>
          {view.score && (
            <p>Điểm phản biện: {view.score.totalScore ?? "Chưa nhập"}</p>
          )}
          {view.feedback && (
            <div>
              {Object.values(view.feedback).map((v, i) => (
                <p key={i}>{v}</p>
              ))}
            </div>
          )}
          <Notice>
            Chế độ theo dõi/đã chốt hoặc chưa có quyền chấm. Nội dung được hiển
            thị theo quyền của tài khoản.
          </Notice>
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {view.history.length > 0 && <h3>Lịch sử phiếu</h3>}
      <ul>
        {view.history.map((h, i) => (
          <li key={`${h.revision}:${i}`}>
            Revision {h.revision} · {h.action} · {h.at}
          </li>
        ))}
      </ul>
    </Card>
  );
}
