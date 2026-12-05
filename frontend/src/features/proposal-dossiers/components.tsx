import { Check, FolderCheck } from "lucide-react";
import React from "react";
import type { DossierView, DossierPrintSnapshot } from "@doan/shared";
import { ProposalContent } from "../proposal-reviews/components";
export const dossierStateLabel = (state: DossierView["state"]) =>
  state
    ? {
        DRAFT: "Chưa chốt",
        FINALIZED: "Đã chốt chính thức",
        RECEIVED: "Đã tiếp nhận bản giấy",
        REOPENED: "Đã mở lại",
      }[state]
    : "Hồ sơ cần đối soát";
const viTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
/** Thời điểm theo giờ Việt Nam; giá trị sai định dạng được giữ nguyên thay vì hiện "Invalid Date". */
const when = (value: string) => {
  const time = Date.parse(value);
  return Number.isNaN(time) ? value : viTime.format(time);
};
const NONE = "Chưa có dữ liệu";
const SIGNERS = [
  "Trưởng Khoa",
  "Trưởng Bộ môn",
  "Giảng viên hướng dẫn",
  "Sinh viên",
] as const;
function PaperFacts({
  title,
  name,
  rows,
}: {
  title: string;
  name: string;
  rows: Array<[string, string]>;
}) {
  return (
    <div className="wd-paper-box">
      <h3>{title}</h3>
      <p className="wd-paper-name">{name}</p>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
/** Nội dung in như một tờ giấy: thông tin sinh viên, GVHD, nội dung đề cương và bốn ô ký. */
export function DossierSnapshotPreview({
  snapshot,
}: {
  snapshot: DossierPrintSnapshot;
}) {
  const student = snapshot.student,
    advisor = snapshot.advisor;
  return (
    <section className="wd-paper" aria-label="Xem trước nội dung in">
      <header className="wd-paper-head">
        <span className="wd-paper-kicker">
          Đề cương đồ án{snapshot.termName ? ` · ${snapshot.termName}` : ""}
        </span>
        <h3>{snapshot.title}</h3>
      </header>
      <div className="wd-paper-people">
        <PaperFacts
          title="Sinh viên thực hiện"
          name={`${student.name} · ${student.code}`}
          rows={[
            ["Lớp", student.className || NONE],
            ["Ngành", student.majorName || NONE],
            ["Khóa", student.cohort || NONE],
            ["Hệ đào tạo", student.trainingSystem || NONE],
            ["Số điện thoại", student.phone || NONE],
            ["Email", student.email || NONE],
          ]}
        />
        <PaperFacts
          title="Giảng viên hướng dẫn (GVHD)"
          name={advisor.name}
          rows={[
            ["Bộ môn", advisor.department || NONE],
            ["Số điện thoại GVHD", advisor.phone || NONE],
            ["Email GVHD", advisor.email || NONE],
          ]}
        />
      </div>
      <div className="wd-paper-body">
        <ProposalContent content={snapshot.content} plain />
      </div>
      <div className="wd-paper-sign" role="group" aria-label="Vị trí ký giấy">
        {SIGNERS.map((signer) => (
          <div className="wd-sign-box" key={signer}>
            <strong>{signer}</strong>
            <span>(Ký, ghi rõ họ tên)</span>
          </div>
        ))}
      </div>
      <p className="wd-paper-note">
        Bản in có bốn vị trí ký giấy: Trưởng Khoa, Trưởng Bộ môn, GVHD và sinh
        viên. Chưa có chữ ký trên hệ thống.
      </p>
    </section>
  );
}
type TrackStep = { key: string; title: string; value: string; done: boolean };
/** Câu hướng dẫn "việc tiếp theo" theo bước đầu tiên chưa xong. */
function nextText(steps: TrackStep[], state: DossierView["state"]) {
  if (state === null)
    return "Dữ liệu hồ sơ cần được đối soát trước khi tiếp tục các bước dưới đây.";
  const next = steps.find((step) => !step.done);
  if (!next) return "Hồ sơ đã hoàn tất: Khoa đã tiếp nhận bản giấy.";
  return {
    approve: "Đề cương cần được duyệt trước khi Khoa chốt hồ sơ chính thức.",
    finalize:
      "Đề cương đã được duyệt. Việc tiếp theo: Khoa xác nhận lớp/ngành và chốt đúng phiên bản được duyệt; sau đó sinh viên tải PDF để in, xin chữ ký và nộp Khoa.",
    pdf: "Việc tiếp theo: tải PDF từ bản đã chốt để in và xin đủ chữ ký giấy.",
    receive:
      "Việc tiếp theo: sinh viên nộp bản giấy đã ký cho Khoa; Khoa ghi nhận khi đã nhận.",
  }[next.key as "approve" | "finalize" | "pdf" | "receive"];
}
/** Tiến trình hồ sơ qua bốn bước: duyệt → chốt → PDF → nhận bản giấy. */
export function DossierStatus({
  dossier: d,
  action,
}: {
  dossier: DossierView;
  /** Nút phụ ở góc phải khung (ví dụ tải lại trạng thái). */
  action?: React.ReactNode;
}) {
  const f = d.currentFinalization;
  const approved = d.proposalStatus === "APPROVED";
  const steps: TrackStep[] = [
    {
      key: "approve",
      title: "Duyệt đề cương",
      value: approved ? "Đã được duyệt" : "Chưa đủ điều kiện chốt",
      done: approved,
    },
    {
      key: "finalize",
      title: "Khoa chốt hồ sơ",
      value: f
        ? `v${f.versionNumber} · ${when(f.finalizedAt)}`
        : "Chưa chốt",
      done: !!f,
    },
    {
      key: "pdf",
      title: "PDF để in và ký",
      value: f?.pdfGeneratedAt ? "Đã tạo từ snapshot đã chốt" : "Chưa tạo",
      done: !!f?.pdfGeneratedAt,
    },
    {
      key: "receive",
      title: "Khoa nhận bản giấy",
      value: d.receipt ? when(d.receipt.receivedAt) : "Chưa ghi nhận",
      done: !!d.receipt,
    },
  ];
  const current = steps.findIndex((step) => !step.done);
  return (
    <section className="wd-card wd-track-card" aria-label="Trạng thái hồ sơ">
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <FolderCheck size={20} />
        </span>
        <div className="wd-card-title">
          <h2>{dossierStateLabel(d.state)}</h2>
          <p>{nextText(steps, d.state)}</p>
        </div>
        {action && <div className="wd-card-aside">{action}</div>}
      </header>
      <ol className="wd-track">
        {steps.map((step, index) => {
          const status = step.done
            ? "done"
            : index === current
              ? "current"
              : "todo";
          return (
            <li
              key={step.key}
              className={`wd-track-step is-${status}`}
              aria-current={status === "current" ? "step" : undefined}
            >
              <span className="wd-track-dot" aria-hidden="true">
                {step.done ? <Check size={16} /> : index + 1}
              </span>
              <div className="wd-track-text">
                <strong>{step.title}</strong>
                <span>{step.value}</span>
                {status === "current" && (
                  <em className="wd-track-flag">Việc tiếp theo</em>
                )}
                <span className="wd-visually-hidden">
                  {step.done
                    ? " (đã xong)"
                    : status === "current"
                      ? " (bước hiện tại)"
                      : " (chưa đến)"}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
