import { RotateCcw } from "lucide-react";
import React, { useRef, useState } from "react";
import { WeeklyReopenSchema } from "@doan/shared";
import { progressApi } from "./api";
import { fromVietnamInput } from "../guidance-tasks/components";
import { getErrorMessage } from "../../shared/api/error-message";
import { Callout, FormField, Section } from "../review-groups/guidance-ui";
export function ReopenReportForm({
  submissionId,
  taskRevision,
  onSaved,
}: {
  submissionId: string;
  taskRevision: number;
  onSaved: () => Promise<void>;
}) {
  const [reason, setReason] = useState(""),
    [due, setDue] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const keys = useRef(new Map<string, string>());
  return (
    <Section
      tone="warn"
      icon={<RotateCcw size={20} />}
      title="Mở lại báo cáo Không đạt"
      description="Báo cáo này được đánh giá Không đạt nên sinh viên chưa nộp lại được. Mở lại để sinh viên nộp bản mới; kết quả cũ vẫn được giữ trong lịch sử."
    >
      <form
        className="wg-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            !window.confirm(
              "Mở lại báo cáo Không đạt? Kết quả cũ vẫn được giữ trong lịch sử.",
            )
          )
            return;
          setBusy(true);
          setError("");
          try {
            const input = WeeklyReopenSchema.parse({
              expectedTaskRevision: taskRevision,
              reason,
              revisionDueAt: fromVietnamInput(due),
            });
            const hash = JSON.stringify(input);
            if (!keys.current.has(hash))
              keys.current.set(hash, crypto.randomUUID());
            await progressApi.reopen(
              submissionId,
              input,
              keys.current.get(hash)!,
            );
            await onSaved();
          } catch (e) {
            setError(getErrorMessage(e, "Không thể xử lý yêu cầu."));
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormField
          label="Lý do mở lại"
          required
          hint="Sinh viên sẽ đọc lý do này khi được mở lại."
          wide
        >
          <textarea
            required
            maxLength={2000}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
        <FormField
          label="Hạn nộp lại"
          required
          hint="Giờ Việt Nam (UTC+7). Sau hạn này sinh viên không nộp được nữa."
        >
          <input
            type="datetime-local"
            required
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
        </FormField>
        {error && (
          <Callout tone="danger" role="alert">
            {error}
          </Callout>
        )}
        <div className="wg-form-foot">
          <p className="wd-hint">
            Sau khi mở lại, sinh viên được báo và nộp bản mới trước hạn trên.
          </p>
          <div className="wg-actionbar-buttons">
            <button
              className="btn btn-primary action-with-icon"
              disabled={busy || !reason.trim() || !due}
            >
              <RotateCcw size={16} aria-hidden="true" />
              {busy ? "Đang mở lại…" : "Xác nhận mở lại"}
            </button>
          </div>
        </div>
      </form>
    </Section>
  );
}
