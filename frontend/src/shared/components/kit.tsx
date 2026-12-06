import { useEffect, useId, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  CheckCheck,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSearch,
  Info,
  Loader2,
  X,
} from "lucide-react";
import { useDemo } from "../hooks/use-demo";
import { vietnamInstant } from "../utils/vietnam-time";
import type { DemoDb, StoredFile } from "../data/types";
import { PageActions } from "./action-menu";
export { ActionMenu, PageActions } from "./action-menu";
export { DataTable } from "./data-table";
export const labels: Record<string, string> = {
  DRAFT: "Bản nháp",
  OPEN_REGISTRATION: "Mở đăng ký",
  CLOSED_REGISTRATION: "Đóng đăng ký",
  IN_PROGRESS: "Đang thực hiện",
  DEFENDING: "Đang bảo vệ",
  COMPLETED: "Hoàn thành",
  CANCELLED: "Đã hủy",
  SUBMITTED: "Đã nộp",
  REVISION: "Cần chỉnh sửa",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  LOCKED: "Đã chốt",
  PASS: "Đạt",
  FAIL: "Không đạt",
  PENDING: "Đang chờ",
  SENT: "Đã gửi",
  PROCESSING: "Đang gửi",
  UNREAD: "Chưa đọc",
  READ: "Đã đọc",
  UNDER_REVIEW: "Đang duyệt",
  FAILED: "Thất bại",
  ADMIN: "Quản trị viên",
  FACULTY: "Giáo vụ Khoa",
  LECTURER: "Giảng viên",
  STUDENT: "Sinh viên",
  COMMITTEE: "Thành viên Hội đồng",
  ADVISOR: "Hướng dẫn",
  REVIEWER: "Phản biện",
  CHAIR: "Chủ tịch",
  SECRETARY: "Thư ký",
  MEMBER: "Ủy viên",
  // Nhãn tiếng Việt cho các trạng thái kỹ thuật hay gặp (chỉ thêm, không đổi nhãn cũ).
  FINALIZED: "Đã chốt",
  PUBLISHED: "Đã công bố",
  OPEN: "Đang mở",
  ACTIVE: "Đang hoạt động",
  TODO: "Cần làm",
  LATE: "Trễ hạn",
  NOT_DUE: "Chưa đến hạn",
  REVIEWED: "Đã nhận xét",
  REVISION_REQUIRED: "Cần chỉnh sửa",
  REVISION_REQUESTED: "Yêu cầu chỉnh sửa",
  SUPERSEDED: "Đã được thay thế",
  STALE: "Cần cập nhật",
  READY: "Sẵn sàng",
  MISSING: "Còn thiếu",
  UNASSIGNED: "Chưa phân công",
  DECIDED: "Đã quyết định",
  ELIGIBLE: "Đủ điều kiện",
  QUALIFIED: "Đủ điều kiện",
  INELIGIBLE: "Chưa đủ điều kiện",
  UNVERIFIED: "Chưa xác minh",
  LEGACY_UNVERIFIED: "Dữ liệu cũ chưa xác minh",
  NOT_CONFIGURED: "Chưa thiết lập",
};
export function Badge({
  value,
  children,
}: {
  value?: string;
  children?: ReactNode;
}) {
  return (
    <span className={`badge badge-${value || "neutral"}`}>
      {children || labels[value || ""] || value}
    </span>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="page-heading utc-page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted mt-2">{description}</p>}
      </div>
      {actions && <PageActions>{actions}</PageActions>}
    </div>
  );
}
export function Card({
  title,
  description,
  children,
  action,
  className = "",
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card-heading">
          <div>
            <h2>{title}</h2>
            {description && <p className="muted text-sm mt-1">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}
export function Button({
  children,
  variant = "primary",
  className = "",
  loading = false,
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
}) {
  return (
    <button className={`btn btn-${variant} ${className}`} title={props.title || props["aria-label"]} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {children}
      {loading && <Loader2 size={16} className="btn-spinner animate-spin" aria-hidden="true" />}
    </button>
  );
}
export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
      {error && <small className="text-red-600">{error}</small>}
    </label>
  );
}
export function Empty({
  title = "Chưa có dữ liệu",
  description = "Dữ liệu sẽ xuất hiện khi có hồ sơ phù hợp với bộ lọc.",
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <FileSearch size={28} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
const NOTICE_ICONS = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
};
export function Notice({
  children,
  tone = "info",
  onDismiss,
}: {
  children: ReactNode;
  tone?: "info" | "warning" | "success" | "danger";
  /** Có hàm này thì thông báo có nút ẩn đi (chỉ dùng cho tin chỉ để tham khảo). */
  onDismiss?: () => void;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <div
      className={`notice notice-${tone}`}
      role={tone === "danger" ? "alert" : "status"}
    >
      <Icon size={18} aria-hidden="true" />
      <div>{children}</div>
      {onDismiss && (
        <button
          type="button"
          className="notice-dismiss"
          aria-label="Ẩn thông báo này"
          title="Ẩn thông báo này"
          onClick={onDismiss}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>(
          "button,input,select,textarea,a[href]",
        ) || []).filter(node => !node.matches(":disabled") && node.getClientRects().length > 0 && node.tabIndex >= 0);
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    Array.from(ref.current?.querySelectorAll<HTMLElement>("input,select,textarea,button,a[href]") || [])
      .find(node => !node.matches(":disabled") && node.getClientRects().length > 0)?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal ${wide ? "modal-wide" : ""}`}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="modal-heading">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-btn" aria-label="Đóng" onClick={onClose} title="Đóng">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function Confirm({
  title,
  description,
  onConfirm,
  onClose,
  pending = false,
}: {
  title: string;
  description: string;
  onConfirm: () => void;
  onClose: () => void;
  pending?: boolean;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="muted">{description}</p>
      <div className="dialog-actions">
        <Button variant="secondary" onClick={onClose}>
          <X size={16} aria-hidden="true" />
          Hủy
        </Button>
        <Button disabled={pending} onClick={onConfirm}>
          <CheckCheck size={16} aria-hidden="true" />
          {pending ? "Đang xử lý…" : "Xác nhận"}
        </Button>
      </div>
    </Modal>
  );
}
export function DataBoundary({
  children,
  scope,
}: {
  children: (db: DemoDb) => ReactNode;
  scope?: import("../data/snapshot-api").SnapshotScope;
}) {
  const q = useDemo(scope);
  if (q.isPending)
    return (
      <div className="loading-skeleton">
        <div className="skeleton-header">
          <div className="skeleton" style={{ width: '45%', height: 28 }} />
          <div className="skeleton" style={{ width: '70%', height: 14, marginTop: 10 }} />
        </div>
        <div className="skeleton-grid">
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
          <div className="skeleton skeleton-card" />
        </div>
        <div className="skeleton skeleton-table" />
      </div>
    );
  if (q.isError)
    return (
      <Card>
        <Notice tone="danger">{q.error.message}</Notice>
        <Button className="mt-4" onClick={() => q.refetch()}>
          <RotateCcw size={16} aria-hidden="true" />
          Thử lại
        </Button>
      </Card>
    );
  return <>{children(q.data)}</>;
}
export function Person({ name, sub }: { name: string; sub?: string }) {
  return (
    <div className="person">
      <span className="avatar" aria-hidden="true">
        {name
          .split(" ")
          .slice(-2)
          .map((x) => x[0])
          .join("")}
      </span>
      <div>
        <strong>{name}</strong>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}
export function Stat({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  icon: ReactNode;
}) {
  return (
    <div className="stat-card">
      <div className="flex justify-between items-center">
        <span className="muted text-sm">{label}</span>
        <span className="stat-icon">{icon}</span>
      </div>
      <strong>{value}</strong>
      {sub && <small>{sub}</small>}
    </div>
  );
}
export function Back({ to = "/" }: { to?: string }) {
  return (
    <Link className="back-link" to={to}>
      <ArrowLeft size={16} /> Quay lại
    </Link>
  );
}
export function downloadFile(file: StoredFile) {
  if (file.dataUrl) {
    const a = document.createElement("a");
    a.href = file.dataUrl;
    a.download = file.name;
    a.click();
  } else if (file.url) {
    window.open(file.url, "_blank", "noopener,noreferrer");
  }
}
export function FileLink({ file }: { file: StoredFile }) {
  return (
    <button className="file-link" onClick={() => downloadFile(file)}>
      <Download size={16} />
      {file.name}
      <small>
        {file.size ? `${(file.size / 1024).toFixed(1)} KB` : "Liên kết"}
      </small>
    </button>
  );
}
export function readFile(file: File): Promise<StoredFile> {
  if (file.size > 4 * 1024 * 1024)
    return Promise.reject(
      new Error(
        "Tệp demo tối đa 4 MB. Có thể dùng liên kết repository cho mã nguồn.",
      ),
    );
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được tệp"));
    reader.onload = () =>
      resolve({
        name: file.name,
        size: file.size,
        type: file.type,
        dataUrl: String(reader.result),
      });
    reader.readAsDataURL(file);
  });
}
export const date = (value: string) =>
  value
    ? new Date(
        vietnamInstant(value),
      ).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "—";
export function Progress({ value }: { value: number }) {
  return (
    <div className="flex gap-3 items-center">
      <div className="progress-track">
        <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
      <small>{value}%</small>
    </div>
  );
}
