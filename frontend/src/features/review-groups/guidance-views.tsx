import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CalendarClock, SearchX } from "lucide-react";
import {
  Callout,
  guidanceGroupLabel,
  readinessText,
  useGuidanceRole,
} from "./guidance-ui";
import { WorkflowEmpty } from "./workflow-ui";

/*
 * Các khối trình bày dùng lại giữa những trang của nhóm "Hướng dẫn & báo cáo tuần".
 * Khác guidance-ui.tsx ở chỗ có nhập workflow-ui, nên chỉ dùng trong pages.tsx, không dùng trong components.tsx.
 */

/** Đầu khung lọc/danh sách: tiêu đề, một câu mô tả và số lượng. */
export function PanelHead({
  title,
  description,
  badge,
}: {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
}) {
  const hasBadge = badge !== undefined && badge !== null && badge !== false;
  return (
    <div className="rg-panel-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {hasBadge && <span className="rg-panel-badge">{badge}</span>}
    </div>
  );
}

/** Nút liên kết có mũi tên, cùng dáng với các nút ở khung trống của nhóm Đề cương. */
export function LinkButton({
  to,
  primary,
  children,
}: {
  to: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <Link className={`btn ${primary ? "btn-primary" : "btn-secondary"}`} to={to}>
      {children}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}

/** Chưa chọn được đợt đồ án (tài khoản chưa thuộc đợt nào). */
export function NoTermEmpty({ noun = "dữ liệu" }: { noun?: string }) {
  return (
    <WorkflowEmpty
      icon={<CalendarClock size={30} />}
      title="Chưa chọn được đợt đồ án"
      description={`Chưa có đợt nào trong phạm vi tài khoản của bạn nên chưa có ${noun} để hiển thị. Khi có đợt, nội dung sẽ tự hiện ở đây.`}
    />
  );
}

/** Bộ lọc quá chặt nên không còn dòng nào. */
export function FilteredEmpty({
  noun,
  onClear,
}: {
  noun: string;
  onClear?: () => void;
}) {
  return (
    <WorkflowEmpty
      icon={<SearchX size={30} />}
      title={`Không có ${noun} nào khớp bộ lọc`}
      description="Thử bỏ bớt điều kiện lọc hoặc tìm bằng từ khóa khác."
      actions={
        onClear ? (
          <button type="button" className="btn btn-secondary" onClick={onClear}>
            Xóa bộ lọc
          </button>
        ) : undefined
      }
    />
  );
}

/** Lý do chưa thao tác được, dịch từ mã kỹ thuật ra lời; không hiện gì nếu không có lý do. */
export function ReadinessCallout({
  codes,
  title = "Chưa thể thao tác vì:",
}: {
  codes: readonly string[];
  title?: string;
}) {
  const unique = [...new Set(codes)];
  if (!unique.length) return null;
  return (
    <Callout tone="warn" icon={<AlertTriangle size={18} />} title={title}>
      <ul>
        {unique.map((code) => (
          <li key={code}>{readinessText(code)}</li>
        ))}
      </ul>
    </Callout>
  );
}

/**
 * Khung tiêu đề tạm cho trang chi tiết khi dữ liệu chưa về hoặc tải lỗi:
 * trang luôn có đúng một tiêu đề h1 và không bị giật bố cục khi dữ liệu xuất hiện.
 */
export function PendingHero({ title }: { title: string }) {
  const { user } = useGuidanceRole();
  return (
    <header className="wd-hero">
      <div className="wd-hero-top">
        <div className="wd-hero-main">
          <span className="workflow-eyebrow">{guidanceGroupLabel(user)}</span>
          <h1>{title}</h1>
        </div>
      </div>
    </header>
  );
}
