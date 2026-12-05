import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";

export type StageState = "done" | "current" | "upcoming";

export interface Stage {
  key: string;
  title: string;
  /** Gợi ý ngắn hiển thị khi rê chuột / đọc bằng trình đọc màn hình. */
  hint?: string;
  /** Chữ thay cho nhãn mặc định ("Đã xong" / "Đang thực hiện" / "Sắp tới"), ví dụ lời nhắc ngắn cho từng bước. */
  stateLabel?: string;
  icon: ReactNode;
  state: StageState;
  to?: string;
}

const STAGE_STATE_LABEL: Record<StageState, string> = {
  done: "Đã xong",
  current: "Đang thực hiện",
  upcoming: "Sắp tới",
};

/**
 * Thanh các giai đoạn của đồ án: người dùng luôn biết mình đang ở đâu,
 * đã xong gì và còn gì phía sau. Chỉ là phần trình bày, không tự suy ra dữ liệu.
 */
export function StageStepper({
  stages,
  label = "Các giai đoạn của đồ án",
}: {
  stages: Stage[];
  label?: string;
}) {
  return (
    <nav className="ux-stages" aria-label={label}>
      <ol style={{ "--ux-stage-count": stages.length } as CSSProperties}>
        {stages.map((stage) => {
          const body = (
            <>
              <span className="ux-stage-dot" aria-hidden="true">
                {stage.state === "done" ? <Check size={20} /> : stage.icon}
              </span>
              <span className="ux-stage-title">{stage.title}</span>
              <span className="ux-stage-state">
                {stage.stateLabel ?? STAGE_STATE_LABEL[stage.state]}
              </span>
            </>
          );
          return (
            <li
              key={stage.key}
              className={`ux-stage ux-stage-${stage.state}`}
              aria-current={stage.state === "current" ? "step" : undefined}
              title={stage.hint}
            >
              {stage.to ? (
                <Link to={stage.to} className="ux-stage-body">
                  {body}
                </Link>
              ) : (
                <div className="ux-stage-body">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface ProgressStep {
  title: string;
  done: boolean;
}

/** Các bước của một biểu mẫu dài; bấm vào bước để nhảy tới phần tương ứng. */
export function ProgressSteps({
  steps,
  onSelect,
  label = "Các bước thực hiện",
}: {
  steps: ProgressStep[];
  onSelect?: (index: number) => void;
  label?: string;
}) {
  const current = steps.findIndex((step) => !step.done);
  return (
    <ol className="ux-progress-steps" aria-label={label}>
      {steps.map((step, index) => {
        const isCurrent = index === current;
        return (
          <li
            key={step.title}
            className={`ux-progress-step ${step.done ? "is-done" : ""} ${isCurrent ? "is-current" : ""}`}
          >
            <button
              type="button"
              aria-current={isCurrent ? "step" : undefined}
              onClick={() => onSelect?.(index)}
            >
              <span className="ux-progress-num" aria-hidden="true">
                {step.done ? <Check size={16} /> : index + 1}
              </span>
              <span className="ux-progress-text">
                {step.title}
                <small>
                  {step.done
                    ? "Đã xong"
                    : isCurrent
                      ? "Đang thực hiện"
                      : "Chưa làm"}
                </small>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
