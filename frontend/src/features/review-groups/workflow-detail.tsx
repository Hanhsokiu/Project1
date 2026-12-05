import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { formatVietnamTime, initials } from "./workflow-ui";

/*
 * Khối giao diện dùng chung cho các trang CHI TIẾT của nhóm "Đề cương & xét duyệt":
 * Hồ sơ / phân công, Mở đề cương và lịch sử, Xem hồ sơ chính thức.
 * Chỉ là phần trình bày: không gọi API, không đổi dữ liệu hay phân quyền.
 */

/** "dd/mm/yyyy hh:mm" theo giờ Việt Nam; giá trị trống hoặc sai định dạng trả về `fallback`. */
export function formatDateTime(
  value?: string | null,
  fallback = "Chưa có dữ liệu",
): string {
  if (!value || Number.isNaN(Date.parse(value))) return fallback;
  return formatVietnamTime(value);
}

/** Nút quay lại danh sách, đặt ngay phía trên trang. */
export function DetailBack({
  to,
  children,
}: {
  to: string;
  children: ReactNode;
}) {
  return (
    <Link className="wd-back" to={to}>
      <ArrowLeft size={16} aria-hidden="true" />
      {children}
    </Link>
  );
}

export type Fact = { label: string; value: ReactNode };

/** Cặp "nhãn — giá trị" ngắn gọn, tự xuống dòng theo bề rộng. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <dl className="wd-facts">
      {items.map((item) => (
        <div className="wd-fact" key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Khung tiêu đề của trang chi tiết: đề tài là chính, kèm sinh viên, trạng thái và vài thông tin nhanh. */
export function DetailHero({
  eyebrow,
  title,
  person,
  badges,
  facts,
  children,
}: {
  eyebrow: string;
  title: string;
  person?: { name: string; code?: string | null; note?: string | null };
  badges?: ReactNode;
  facts?: Fact[];
  children?: ReactNode;
}) {
  return (
    <header className="wd-hero">
      <div className="wd-hero-top">
        {person && (
          <span className="wd-hero-avatar" aria-hidden="true">
            {initials(person.name)}
          </span>
        )}
        <div className="wd-hero-main">
          <span className="workflow-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          {person && (
            <p className="wd-hero-sub">
              <strong>{person.name}</strong>
              {person.code ? ` · ${person.code}` : ""}
              {person.note ? ` · ${person.note}` : ""}
            </p>
          )}
        </div>
        {badges && <div className="wd-hero-badges">{badges}</div>}
      </div>
      {!!facts?.length && <Facts items={facts} />}
      {children}
    </header>
  );
}

/** Thẻ nội dung có tiêu đề và mô tả ngắn: một khối = một việc. */
export function DetailSection({
  title,
  description,
  icon,
  aside,
  tone = "default",
  children,
  className = "",
  label,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  aside?: ReactNode;
  tone?: "default" | "warn" | "success";
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <section className={`wd-card wd-card-${tone} ${className}`} aria-label={label}>
      <header className="wd-card-head">
        {icon && (
          <span className="wd-card-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <div className="wd-card-title">
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {aside && <div className="wd-card-aside">{aside}</div>}
      </header>
      <div className="wd-card-body">{children}</div>
    </section>
  );
}

/** Lời nhắc "việc cần làm tiếp theo" cho người mới: một câu tiêu đề + một đoạn hướng dẫn. */
export function NextStep({
  tone = "info",
  icon,
  title,
  children,
}: {
  tone?: "info" | "success" | "warn";
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={`wd-next wd-next-${tone}`} role="status">
      {icon && (
        <span className="wd-next-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <div className="wd-next-body">
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
    </div>
  );
}

/** Nhãn nhỏ dạng viên thuốc (số liệu, trạng thái phụ). */
export function Chip({
  tone = "neutral",
  title,
  children,
}: {
  tone?: "neutral" | "info" | "success" | "warn" | "danger";
  title?: string;
  children: ReactNode;
}) {
  return (
    <span className={`wd-chip wd-chip-${tone}`} title={title}>
      {children}
    </span>
  );
}

export type TimelineItem = {
  key: string;
  tone?: "done" | "active" | "warn" | "idle";
  title: ReactNode;
  chips?: ReactNode;
  meta?: ReactNode;
  body?: ReactNode;
  /** Các nút/liên kết nhỏ ở cuối mốc (xem nội dung, so sánh…). */
  actions?: ReactNode;
};

/** Dòng thời gian dọc: mới nhất ở trên, mỗi mốc có tiêu đề, nhãn, thời điểm và ghi chú. */
export function Timeline({
  items,
  label,
}: {
  items: TimelineItem[];
  label: string;
}) {
  return (
    <ol className="wd-timeline" aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className={`wd-tl-item wd-tl-${item.tone ?? "idle"}`}>
          <span className="wd-tl-dot" aria-hidden="true" />
          <div className="wd-tl-body">
            <div className="wd-tl-head">
              <strong className="wd-tl-title">{item.title}</strong>
              {item.chips}
            </div>
            {item.meta && <p className="wd-tl-meta">{item.meta}</p>}
            {item.body && <div className="wd-tl-text">{item.body}</div>}
            {item.actions && <div className="wd-tl-actions">{item.actions}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Thông tin kỹ thuật (mã, mã đối chiếu…) thu gọn mặc định để không làm rối người dùng mới. */
export function TechDetails({
  title = "Thông tin kỹ thuật",
  description,
  items,
}: {
  title?: string;
  description?: string;
  items: Fact[];
}) {
  return (
    <details className="wd-tech">
      <summary>{title}</summary>
      {description && <p className="wd-tech-note">{description}</p>}
      <dl>
        {items.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/** Ghi chú khi chưa có dữ liệu hoặc chưa có thao tác nào khả dụng. */
export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="wd-note">{children}</p>;
}
