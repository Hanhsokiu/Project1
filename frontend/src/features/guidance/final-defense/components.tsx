import { useId, useState } from "react";
import { AlertTriangle, Check, Info, Save, X } from "lucide-react";
import { AdvisorConfirmationSchema, AdvisorSummarySchema } from "@doan/shared";
import type {
  AdvisorConfirmation,
  AdvisorSummary,
  FinalDefenseView,
} from "@doan/shared";
import {
  Callout,
  FormField,
  formatDateTime,
  type Tone,
} from "../../review-groups/guidance-ui";

const blockerText: Record<string, string> = {
  UC17_SCHEMA_REQUIRED: "Nhóm chưa triển khai đầy đủ schema và ràng buộc UC17.",
  UC17_POLICY_REQUIRED: "Đợt chưa có chính sách UC17 hợp lệ được phê duyệt.",
  UC17_NOT_ENABLED: "Nhóm chưa bật thao tác ghi UC17.",
  TERM_003: "Giai đoạn FINAL chưa mở, đã hết hạn hoặc đợt đã khóa.",
  INPUT_NOT_READY: "Đầu vào từ bước trước chưa được xác nhận hợp lệ.",
  OFFICIAL_ADVISOR_REQUIRED:
    "Chỉ GVHD chính thức của hồ sơ được thực hiện thao tác này.",
  TOPIC_NOT_AGREED: "GVHD cần xác nhận lại đề tài theo phân công hiện hành.",
  LEGACY_REPORT_RECONCILIATION_REQUIRED:
    "PDF cũ hoặc lần nộp dang dở cần được đối soát trước khi nộp tiếp.",
  OWNER_STUDENT_REQUIRED: "Chỉ sinh viên sở hữu hồ sơ được nộp PDF.",
  UPLOAD_PERMISSION_REQUIRED: "Tài khoản chưa có quyền nộp PDF cuối.",
  ADVISOR_PERMISSION_REQUIRED:
    "Tài khoản chưa có quyền lưu đánh giá hoặc quyết định này.",
  DOWNLOAD_PERMISSION_REQUIRED: "Tài khoản chưa có quyền tải PDF cuối.",
  FINAL_PDF_REQUIRED: "Sinh viên chưa nộp PDF đồ án cuối hợp lệ.",
  ADVISOR_SUMMARY_REQUIRED:
    "Cần lưu nhận xét và điểm cho PDF, phân công và chính sách hiện hành trước khi xác nhận.",
  SCORE_LOCKED: "Điểm GVHD đã khóa; không thể sửa đánh giá.",
  REPORT_LOCKED:
    "Chính sách đã duyệt không cho thay PDF sau quyết định của GVHD.",
};
export const finalBlockerLabel = (code: string, view: FinalDefenseView) =>
  code === "TERM_003" && view.writeWindow?.reason
    ? view.writeWindow.reason
    : (blockerText[code] ?? code);

/**
 * Lý do một nút đang bị khóa, viết bằng lời; đang lưu thì chỉ báo "vui lòng chờ".
 * `hideCodes`: các lý do đã được nêu ở khung chung đầu hồ sơ, không nhắc lại để khỏi lặp.
 */
export function ActionBlockedNotice({
  view,
  action,
  pending = false,
  hideCodes = [],
}: {
  view: FinalDefenseView;
  action: keyof FinalDefenseView["permissions"];
  pending?: boolean;
  hideCodes?: readonly string[];
}) {
  if (pending)
    return (
      <Callout tone="info" role="status" icon={<Info size={18} />}>
        Đang lưu hồ sơ, vui lòng chờ…
      </Callout>
    );
  if (view.permissions[action]) return null;
  const all = view.actionBlockers?.[action] ?? view.blockers ?? [];
  const reasons = all.filter((code) => !hideCodes.includes(code));
  if (!reasons.length && all.length) return null;
  return (
    <Callout
      tone="warn"
      icon={<AlertTriangle size={18} />}
      title="Chưa thể thao tác vì:"
    >
      <ul>
        {reasons.length ? (
          reasons.map((code) => (
            <li key={code}>{finalBlockerLabel(code, view)}</li>
          ))
        ) : (
          <li>Tài khoản chưa được phép thực hiện thao tác này.</li>
        )}
      </ul>
    </Callout>
  );
}

export const finalStatusLabel = (status: string) =>
  ({
    PENDING: "Chờ GVHD xác nhận",
    CONFIRMED: "GVHD đồng ý",
    REJECTED: "GVHD không đồng ý",
    STALE: "Cần GVHD xem xét lại",
    LEGACY_UNVERIFIED: "Quyết định cũ cần đối soát",
    HIDDEN: "Chưa được phép xem trạng thái",
  })[status] ?? status;

/** Màu nhãn trạng thái: xanh lá = đồng ý, đỏ = không đồng ý, vàng = cần xem lại. */
export const finalStatusTone = (status: string): Tone =>
  (
    ({
      PENDING: "info",
      CONFIRMED: "success",
      REJECTED: "danger",
      STALE: "warn",
      LEGACY_UNVERIFIED: "warn",
      HIDDEN: "neutral",
    }) as Record<string, Tone>
  )[status] ?? "neutral";

export const finalHistoryLabel = (action: string) =>
  (
    ({
      FINAL_PDF_STAGED: "Tiếp nhận yêu cầu nộp PDF",
      FINAL_PDF_SUBMITTED: "Nộp phiên bản PDF mới",
      ADVISOR_SUMMARY_RECORDED: "Lưu nhận xét và điểm hướng dẫn",
      ADVISOR_DEFENSE_DECIDED: "Lưu quyết định bảo vệ",
    }) as Record<string, string>
  )[action] ?? "Cập nhật hồ sơ";

/** Dung lượng tệp dễ đọc (cùng cách ghi KiB/MiB với trang nộp báo cáo tuần). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} byte`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

/* ───────── Góc nhìn của người đang xem hồ sơ ───────── */

/** Sinh viên nộp PDF; GVHD nhận xét và quyết định; Khoa chỉ theo dõi. */
export type FinalPerspective = "student" | "advisor" | "viewer";

export function finalPerspective(
  roles: readonly string[],
  view?: Pick<FinalDefenseView, "permissions">,
): FinalPerspective {
  const student = roles.includes("STUDENT");
  const lecturer = roles.includes("LECTURER");
  if (student && lecturer)
    return view?.permissions.upload ? "student" : "advisor";
  return student ? "student" : lecturer ? "advisor" : "viewer";
}

export type FinalStep = {
  tone: "info" | "success" | "warn";
  /** Gợi ý biểu tượng: việc cần làm là nộp PDF, nhận xét hay quyết định. */
  icon?: "upload" | "review" | "decide";
  title: string;
  text: string;
};

/** Câu "việc tiếp theo" ở đầu hồ sơ, viết riêng cho sinh viên, GVHD và Khoa. */
export function finalNextStep(
  view: FinalDefenseView,
  perspective: FinalPerspective,
): FinalStep {
  const status = view.status;
  const hasPdf = view.versions.length > 0;
  const summaryCurrent = !!view.summary?.current;
  if (perspective === "student") {
    const canUpload = view.permissions.upload;
    if (status === "CONFIRMED")
      return {
        tone: "success",
        title: "GVHD đã đồng ý cho bạn bảo vệ",
        text: "Bạn không cần nộp thêm. Khoa sẽ xét điều kiện học vụ ở bước tiếp theo.",
      };
    if (status === "REJECTED")
      return {
        tone: "warn",
        title: "GVHD chưa đồng ý cho bạn bảo vệ",
        text: canUpload
          ? "Đọc lý do ở phần “Kết quả từ GVHD” và trao đổi với GVHD. Khi đã sửa xong, bạn có thể nộp PDF mới."
          : "Đọc lý do ở phần “Kết quả từ GVHD” và trao đổi với GVHD.",
      };
    if (status === "STALE")
      return {
        tone: "warn",
        title: "GVHD cần xem xét lại hồ sơ của bạn",
        text: "PDF hoặc hồ sơ đã thay đổi sau quyết định gần nhất nên quyết định cũ không còn hiệu lực.",
      };
    if (status === "LEGACY_UNVERIFIED")
      return {
        tone: "warn",
        title: "Có quyết định cũ cần đối soát",
        text: "Quyết định này chưa được xác minh theo hồ sơ hiện tại. GVHD hoặc Khoa sẽ đối soát.",
      };
    if (!hasPdf)
      return canUpload
        ? {
            tone: "info",
            icon: "upload",
            title: "Việc của bạn: nộp PDF đồ án cuối",
            text: "Chọn tệp PDF quyển báo cáo hoàn chỉnh ở phần “PDF đồ án cuối” rồi bấm “Nộp phiên bản PDF mới”. Báo cáo tuần không thay thế PDF này.",
          }
        : {
            tone: "warn",
            title: "Bạn chưa nộp được PDF đồ án cuối",
            text: "Xem lý do ở phần “PDF đồ án cuối” bên dưới.",
          };
    return summaryCurrent
      ? {
          tone: "info",
          title: "GVHD đã nhận xét, đang chờ quyết định",
          text: "GVHD đã nhận xét PDF của bạn. Quyết định cuối sẽ hiện ngay tại trang này.",
        }
      : {
          tone: "info",
          title: "Bạn đã nộp PDF, đang chờ GVHD nhận xét",
          text: "GVHD sẽ nhận xét, cho điểm rồi quyết định cho bảo vệ. Kết quả hiện ngay tại trang này.",
        };
  }
  if (perspective === "advisor") {
    if (status === "CONFIRMED")
      return {
        tone: "success",
        title: "Bạn đã đồng ý cho sinh viên bảo vệ",
        text: "Nếu sinh viên nộp PDF mới hoặc bạn sửa đánh giá, hệ thống sẽ yêu cầu bạn xác nhận lại.",
      };
    if (status === "REJECTED")
      return {
        tone: "warn",
        title: "Bạn đã không đồng ý cho sinh viên bảo vệ",
        text: view.permissions.decide
          ? "Lý do đã được lưu. Bạn có thể đổi quyết định ở khối “Quyết định của GVHD” bên dưới."
          : "Lý do đã được lưu cùng quyết định.",
      };
    if (status === "STALE")
      return {
        tone: "warn",
        icon: "decide",
        title: "Quyết định cũ không còn khớp hồ sơ hiện tại",
        text: "PDF hoặc phân công đã thay đổi. Hãy xem lại, lưu nhận xét và điểm nếu cần rồi xác nhận lại quyết định.",
      };
    if (status === "LEGACY_UNVERIFIED")
      return {
        tone: "warn",
        icon: "decide",
        title: "Có quyết định cũ cần đối soát",
        text: "Hãy lưu nhận xét, điểm và quyết định theo hồ sơ hiện tại để thay thế.",
      };
    if (!hasPdf)
      return {
        tone: "info",
        title: "Sinh viên chưa nộp PDF đồ án cuối",
        text: "Bạn chưa nhận xét hoặc quyết định được cho đến khi sinh viên nộp PDF.",
      };
    if (view.permissions.review && !summaryCurrent)
      return {
        tone: "info",
        icon: "review",
        title: "Việc của bạn: nhận xét tổng kết và cho điểm",
        text: "Đọc PDF ở phần “PDF đồ án cuối”, rồi điền nhận xét và điểm ở khối “Nhận xét tổng kết và điểm”.",
      };
    if (view.permissions.decide)
      return {
        tone: "info",
        icon: "decide",
        title: "Việc của bạn: quyết định cho sinh viên bảo vệ",
        text: "Chọn “Đồng ý cho bảo vệ” hoặc “Không đồng ý” ở khối “Quyết định của GVHD”.",
      };
    return {
      tone: "info",
      title: "Bạn đang ở chế độ xem",
      text: "Chỉ GVHD chính thức của hồ sơ mới được nhận xét, cho điểm và quyết định. Lý do cụ thể nằm ở các khối bên dưới.",
    };
  }
  if (status === "CONFIRMED")
    return {
      tone: "success",
      title: "GVHD đã đồng ý cho sinh viên bảo vệ",
      text: "Khoa xét điều kiện học vụ ở bước sau (trang Điều kiện bảo vệ).",
    };
  if (status === "REJECTED")
    return {
      tone: "warn",
      title: "GVHD không đồng ý cho sinh viên bảo vệ",
      text: "Lý do (nếu tài khoản được xem) nằm ở phần “Kết quả từ GVHD”.",
    };
  if (status === "STALE")
    return {
      tone: "warn",
      title: "Quyết định của GVHD cần xem xét lại",
      text: "PDF hoặc hồ sơ đã thay đổi sau quyết định gần nhất. Hãy nhắc GVHD xác nhận lại.",
    };
  if (status === "LEGACY_UNVERIFIED")
    return {
      tone: "warn",
      title: "Quyết định cũ cần đối soát",
      text: "Quyết định này chưa được xác minh theo hồ sơ hiện tại.",
    };
  if (status === "HIDDEN")
    return {
      tone: "info",
      title: "Tài khoản chưa được phép xem quyết định của GVHD",
      text: "Bạn vẫn xem được tiến độ và PDF nếu được cấp quyền.",
    };
  return {
    tone: "info",
    title: hasPdf
      ? "GVHD đang xử lý hồ sơ này"
      : "Sinh viên chưa nộp PDF đồ án cuối",
    text: "Khoa theo dõi trạng thái. Nhận xét, điểm và quyết định do GVHD thực hiện.",
  };
}

/* ───────── Tiến trình hồ sơ: nộp PDF → nhận xét, điểm → quyết định ───────── */

export type TrackState = "done" | "current" | "idle" | "warn" | "bad";
export type TrackItem = {
  key: "pdf" | "summary" | "decision";
  title: string;
  detail: string;
  state: TrackState;
};

export function finalTrack(
  view: FinalDefenseView,
  perspective: FinalPerspective,
): TrackItem[] {
  const latest = view.versions[0];
  const who = perspective === "student" ? "Bạn" : "Sinh viên";
  const summaryCurrent = !!view.summary?.current;
  const pdf: TrackItem = latest
    ? {
        key: "pdf",
        title: `${who} nộp PDF đồ án cuối`,
        detail: `Phiên bản ${latest.sequence} · ${formatDateTime(latest.submittedAt)}`,
        state: "done",
      }
    : {
        key: "pdf",
        title: `${who} nộp PDF đồ án cuối`,
        detail: `${who} chưa nộp PDF`,
        state: "current",
      };
  const summary: TrackItem = summaryCurrent
    ? {
        key: "summary",
        title: "GVHD nhận xét và cho điểm",
        detail:
          view.summary?.score !== undefined
            ? `Điểm hướng dẫn ${view.summary.score}/10`
            : "Đã nhận xét cho PDF hiện hành",
        state: "done",
      }
    : view.summary
      ? {
          key: "summary",
          title: "GVHD nhận xét và cho điểm",
          detail: "Cần cập nhật theo PDF và hồ sơ hiện hành",
          state: "warn",
        }
      : {
          key: "summary",
          title: "GVHD nhận xét và cho điểm",
          detail: "Chưa có nhận xét",
          state: latest ? "current" : "idle",
        };
  const decisionBase = {
    key: "decision" as const,
    title: "GVHD quyết định cho bảo vệ",
  };
  const decision: TrackItem =
    view.status === "CONFIRMED"
      ? { ...decisionBase, detail: "GVHD đồng ý cho bảo vệ", state: "done" }
      : view.status === "REJECTED"
        ? { ...decisionBase, detail: "GVHD không đồng ý", state: "bad" }
        : view.status === "STALE"
          ? {
              ...decisionBase,
              detail: "Quyết định cũ cần GVHD xem xét lại",
              state: "warn",
            }
          : view.status === "LEGACY_UNVERIFIED"
            ? {
                ...decisionBase,
                detail: "Quyết định cũ cần đối soát",
                state: "warn",
              }
            : view.status === "HIDDEN"
              ? {
                  ...decisionBase,
                  detail: "Tài khoản chưa được phép xem quyết định",
                  state: "idle",
                }
              : {
                  ...decisionBase,
                  detail: "Chưa có quyết định",
                  state: summaryCurrent ? "current" : "idle",
                };
  return [pdf, summary, decision];
}

export function FinalTrack({
  view,
  perspective,
}: {
  view: FinalDefenseView;
  perspective: FinalPerspective;
}) {
  return (
    <ol className="fd-track" aria-label="Tiến trình hồ sơ">
      {finalTrack(view, perspective).map((item, index) => (
        <li
          key={item.key}
          className={`fd-track-item is-${item.state}`}
          aria-current={item.state === "current" ? "step" : undefined}
        >
          <span className="fd-track-mark" aria-hidden="true">
            {item.state === "done" ? (
              <Check size={16} />
            ) : item.state === "bad" ? (
              <X size={16} />
            ) : item.state === "warn" ? (
              <AlertTriangle size={15} />
            ) : (
              index + 1
            )}
          </span>
          <span className="fd-track-body">
            <strong>{item.title}</strong>
            <small>{item.detail}</small>
          </span>
        </li>
      ))}
    </ol>
  );
}

/* ───────── Biểu mẫu của GVHD ───────── */

const percent = (weight: number) => `${Math.round(weight * 1000) / 10}%`;

export function AdvisorSummaryForm({
  view,
  pending,
  submit,
  hideCodes,
}: {
  view: FinalDefenseView;
  pending: boolean;
  submit: (input: AdvisorSummary) => void;
  /** Lý do đã nêu ở khung chung đầu hồ sơ nên không lặp lại dưới nút. */
  hideCodes?: readonly string[];
}) {
  const [comment, setComment] = useState(view.summary?.comment ?? "");
  const [score, setScore] = useState(view.summary?.score?.toString() ?? "");
  const [criteria, setCriteria] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (view.policy?.rubric ?? []).map((r) => [
        r.key,
        view.summary?.criterionScores?.[r.key]?.toString() ?? "",
      ]),
    ),
  );
  const [error, setError] = useState("");
  const rubric = view.policy?.rubric ?? [];
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const result = AdvisorSummarySchema.safeParse({
          expectedRevision: view.revision,
          reportVersionId: view.versions[0]?.id,
          comment,
          score: score.trim() ? Number(score) : NaN,
          criterionScores: Object.fromEntries(
            Object.entries(criteria).map(([k, v]) => [
              k,
              v.trim() ? Number(v) : NaN,
            ]),
          ),
        });
        if (!result.success) {
          setError(result.error.issues[0].message);
          return;
        }
        setError("");
        submit(result.data);
      }}
      className="wg-form"
    >
      <fieldset
        disabled={pending || !view.permissions.review || !view.versions.length}
      >
        <FormField
          label="Nhận xét tổng kết"
          required
          hint="Nhận xét chung về quá trình thực hiện và quyển báo cáo cuối của sinh viên."
          wide
        >
          <textarea
            aria-label="Nhận xét tổng kết"
            required
            maxLength={20000}
            rows={6}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </FormField>
        {rubric.length > 0 && (
          <div className="fd-rubric">
            <h3 className="fd-subhead">Điểm theo tiêu chí</h3>
            <p className="wd-hint">
              Mỗi tiêu chí có điểm tối đa và trọng số do đợt quy định.
            </p>
            <div className="wg-row">
              {rubric.map((r) => (
                <FormField
                  key={r.key}
                  label={r.label}
                  required
                  hint={`Tối đa ${r.maxScore} điểm · trọng số ${percent(r.weight)}`}
                >
                  <input
                    aria-label={r.label}
                    type="number"
                    required
                    min="0"
                    max={r.maxScore}
                    step="any"
                    value={criteria[r.key] ?? ""}
                    onChange={(e) =>
                      setCriteria({ ...criteria, [r.key]: e.target.value })
                    }
                  />
                </FormField>
              ))}
            </div>
          </div>
        )}
        <FormField
          label="Điểm hướng dẫn (thang 10)"
          required
          hint="Điểm này không tự quyết định việc đồng ý cho bảo vệ."
        >
          <input
            aria-label="Điểm hướng dẫn"
            type="number"
            required
            min="0"
            max="10"
            step={view.policy?.scoreStep ?? "any"}
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </FormField>
        <div className="wg-form-foot">
          <p className="wd-hint">
            Sửa đánh giá đã xác nhận sẽ yêu cầu GVHD xác nhận lại quyết định.
          </p>
          <button type="submit" className="btn btn-primary action-with-icon">
            <Save size={16} aria-hidden="true" />
            Lưu nhận xét và điểm
          </button>
        </div>
      </fieldset>
      <ActionBlockedNotice
        view={view}
        action="review"
        pending={pending}
        hideCodes={hideCodes}
      />
      {error && (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      )}
    </form>
  );
}

const decisionChoices = [
  {
    value: "CONFIRMED",
    label: "Đồng ý cho bảo vệ",
    tone: "is-pass",
    text: "Bạn xác nhận sinh viên đủ điều kiện từ phía hướng dẫn. Khoa vẫn xét điều kiện học vụ ở bước sau.",
  },
  {
    value: "REJECTED",
    label: "Không đồng ý",
    tone: "is-fail",
    text: "Sinh viên chưa được bảo vệ ở thời điểm này. Bạn cần ghi rõ lý do.",
  },
] as const;

export function AdvisorDecisionForm({
  view,
  pending,
  submit,
  hideCodes,
}: {
  view: FinalDefenseView;
  pending: boolean;
  submit: (input: AdvisorConfirmation) => void;
  /** Lý do đã nêu ở khung chung đầu hồ sơ nên không lặp lại dưới nút. */
  hideCodes?: readonly string[];
}) {
  const [status, setStatus] = useState<"CONFIRMED" | "REJECTED">(
    view.decision?.status === "REJECTED" ? "REJECTED" : "CONFIRMED",
  );
  const [reason, setReason] = useState(view.decision?.reason ?? "");
  const [error, setError] = useState("");
  const groupId = useId();
  const locked = pending || !view.permissions.decide;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const parsed = AdvisorConfirmationSchema.safeParse({
          expectedRevision: view.revision,
          reportVersionId: view.versions[0]?.id,
          status,
          reason,
        });
        if (!parsed.success) {
          setError(parsed.error.issues[0].message);
          return;
        }
        setError("");
        submit(parsed.data);
      }}
      className="wg-form"
    >
      <fieldset disabled={locked}>
        <div
          className="wg-choices is-two"
          role="radiogroup"
          aria-label="Quyết định của GVHD"
        >
          {decisionChoices.map((choice) => {
            const selected = status === choice.value;
            return (
              <label
                key={choice.value}
                className={`wg-choice ${choice.tone}${selected ? " is-selected" : ""}${locked ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name={`${groupId}-decision`}
                  aria-label={choice.label}
                  aria-describedby={`${groupId}-${choice.value}`}
                  value={choice.value}
                  checked={selected}
                  onChange={() => setStatus(choice.value)}
                />
                {selected && (
                  <span className="wg-choice-check" aria-hidden="true">
                    <Check size={14} />
                  </span>
                )}
                <strong>{choice.label}</strong>
                <span id={`${groupId}-${choice.value}`}>{choice.text}</span>
              </label>
            );
          })}
        </div>
        <FormField
          label={
            status === "REJECTED" ? "Lý do không đồng ý" : "Ghi chú quyết định"
          }
          required={status === "REJECTED"}
          hint={
            status === "REJECTED"
              ? "Bắt buộc. Nói rõ vì sao để sinh viên biết cần sửa gì."
              : "Không bắt buộc. Có thể ghi thêm góp ý cho sinh viên."
          }
          wide
        >
          <textarea
            aria-label="Lý do quyết định"
            required={status === "REJECTED"}
            maxLength={4000}
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
        <div className="wg-form-foot">
          <p className="wd-hint">
            Quyết định áp dụng cho đúng phiên bản PDF mới nhất và nhận xét hiện
            hành.
          </p>
          <button type="submit" className="btn btn-primary action-with-icon">
            <Save size={16} aria-hidden="true" />
            Lưu quyết định
          </button>
        </div>
      </fieldset>
      <ActionBlockedNotice
        view={view}
        action="decide"
        pending={pending}
        hideCodes={hideCodes}
      />
      {error && (
        <Callout tone="danger" role="alert">
          {error}
        </Callout>
      )}
    </form>
  );
}
