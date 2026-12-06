import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, ClipboardList } from "lucide-react";
import { Card, date } from "../../../shared/components/kit";
import type { DemoDb } from "../../../shared/data/types";
import type { DashboardData } from "../services/dashboard-service";

/**
 * Các khối giao diện dùng chung cho trang chủ của mọi vai trò (sinh viên, giảng viên, giáo vụ, quản trị, hội đồng).
 * Chỉ là phần trình bày: dữ liệu và quyền truy cập vẫn do từng trang quyết định.
 */

/** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD để so sánh trực tiếp với ngày của các mốc. */
export function todayVN() {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

/** Trạng thái của đợt, viết bằng câu dễ hiểu thay cho nhãn kỹ thuật. */
export const TERM_STATUS_TEXT: Record<string, string> = {
  DRAFT: "Đang chuẩn bị, chưa mở đăng ký",
  OPEN_REGISTRATION: "Đang mở đăng ký cho sinh viên",
  CLOSED_REGISTRATION: "Đã đóng đăng ký, đang phân công giảng viên",
  IN_PROGRESS: "Đang thực hiện đồ án",
  DEFENDING: "Đang tổ chức bảo vệ",
  COMPLETED: "Đợt đã hoàn thành",
  CANCELLED: "Đợt đã bị hủy",
};

export function RouteButton({
  to,
  children,
  secondary = false,
  onClick,
}: {
  to: string;
  children: ReactNode;
  secondary?: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className={`btn ${secondary ? "btn-secondary" : "btn-primary"}`}
    >
      {children}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  );
}

export type TodoTone = "warning" | "info" | "success" | "danger";

export interface Todo {
  /** Nhãn ngắn cho biết mức cấp bách: "Cần làm ngay", "Đang chờ Khoa"... */
  tag: string;
  tone?: TodoTone;
  title: string;
  text: string;
  to: string;
  cta: string;
  deadline?: string;
}

/** Việc quan trọng nhất cần làm lúc này, kèm đúng một nút bấm. */
export function TodoCard({
  todo,
  heading = "Việc cần làm",
  titleId = "ux-todo-title",
}: {
  todo: Todo;
  heading?: string;
  titleId?: string;
}) {
  return (
    <section className="ux-todo" aria-labelledby={titleId}>
      <header>
        <span className="ux-todo-icon" aria-hidden="true">
          <ClipboardList size={20} />
        </span>
        <h2 id={titleId}>{heading}</h2>
      </header>
      <div className="ux-todo-body">
        <div className="ux-todo-text">
          <div className="ux-todo-meta">
            <span className={`ux-tag is-${todo.tone ?? "warning"}`}>
              {todo.tag}
            </span>
            {todo.deadline && (
              <span className="ux-todo-deadline">
                <CalendarDays size={14} aria-hidden="true" />
                {todo.deadline}
              </span>
            )}
          </div>
          <h3>{todo.title}</h3>
          <p>{todo.text}</p>
        </div>
        <RouteButton to={todo.to}>{todo.cta}</RouteButton>
      </div>
    </section>
  );
}

export interface ChecklistItem {
  key: string;
  title: string;
  /** Dòng phụ nhỏ: số liệu cụ thể, ví dụ "12/40 sinh viên đã nộp". */
  detail?: string;
  done: boolean;
  to: string;
  /** Thay chữ "Đã xong / Chưa xong" khi việc đó không có trạng thái hoàn tất (việc làm thường xuyên). */
  stateText?: string;
}

/** Danh sách việc có dấu tick: mỗi dòng bấm vào được và luôn ghi rõ chữ "Đã xong" / "Chưa xong". */
export function ChecklistCard({
  title,
  description,
  items,
}: {
  title: string;
  description?: string;
  items: ChecklistItem[];
}) {
  return (
    <Card title={title} description={description}>
      <ul className="ux-checklist">
        {items.map((item) => (
          <li key={item.key} className={item.done ? "is-done" : ""}>
            <Link to={item.to}>
              <span className="ux-check-dot" aria-hidden="true">
                {item.done && <Check size={14} />}
              </span>
              <span className="ux-check-text">
                <span className="ux-check-title">{item.title}</span>
                {item.detail && (
                  <small className="ux-check-detail">{item.detail}</small>
                )}
              </span>
              <span className="ux-check-state">
                {item.stateText ?? (item.done ? "Đã xong" : "Chưa xong")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export interface Kpi {
  label: string;
  value: ReactNode;
  sub?: string;
  to?: string;
}

/** Hàng số liệu nhanh; bấm vào ô nào sẽ mở đúng trang xử lý số liệu đó. */
export function Kpis({ items, label }: { items: Kpi[]; label?: string }) {
  return (
    <ul className="ux-kpis" aria-label={label}>
      {items.map((item) => {
        const body = (
          <>
            <span className="ux-kpi-label">{item.label}</span>
            <strong className="ux-kpi-value">{item.value}</strong>
            {item.sub && <span className="ux-kpi-sub">{item.sub}</span>}
          </>
        );
        return (
          <li key={item.label} className="ux-kpi">
            {item.to ? <Link to={item.to}>{body}</Link> : <div>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

export interface Shortcut {
  title: string;
  text: string;
  to: string;
  icon: ReactNode;
}

/** Các lối tắt tới trang hay dùng, mỗi lối có một dòng giải thích bằng lời. */
export function ShortcutsCard({
  title = "Lối tắt thường dùng",
  items,
}: {
  title?: string;
  items: Shortcut[];
}) {
  return (
    <Card title={title}>
      <ul className="ux-shortcuts">
        {items.map((item) => (
          <li key={item.to + item.title} className="ux-shortcut">
            <Link to={item.to}>
              <span className="ux-shortcut-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>
                <strong>{item.title}</strong>
                <small>{item.text}</small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Thông tin ngắn dạng "nhãn: giá trị", dùng ở cột bên phải. */
export function FactsCard({
  title,
  facts,
  link,
}: {
  title: string;
  facts: { label: string; value: ReactNode }[];
  link?: { to: string; label: string };
}) {
  return (
    <Card title={title}>
      <dl className="ux-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {link && (
        <Link className="ux-more-link" to={link.to}>
          {link.label} <ArrowRight size={14} aria-hidden="true" />
        </Link>
      )}
    </Card>
  );
}

type NotificationRow = DemoDb["notifications"][number];

/** Vài thông báo mới nhất (bỏ thư email), chưa đọc được in đậm và ghi chữ "Chưa đọc". */
export function NoticeCard({
  notifications,
  emptyText,
}: {
  notifications: NotificationRow[];
  emptyText: string;
}) {
  const recent = notifications.filter((n) => n.channel !== "EMAIL").slice(0, 4);
  return (
    <Card
      title="Thông báo mới"
      action={
        <Link className="ux-more-link" to="/notifications">
          Xem tất cả
        </Link>
      }
    >
      {recent.length ? (
        <ul className="ux-notice-list">
          {recent.map((n) => (
            <li key={n.id} className={n.read ? "" : "is-unread"}>
              <Link to="/notifications">
                <span className="ux-notice-dot" aria-hidden="true" />
                <span>
                  <strong>{n.title}</strong>
                  {!n.read && (
                    <small className="ux-unread-label">Chưa đọc</small>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted text-sm leading-6">{emptyText}</p>
      )}
    </Card>
  );
}

/** Các mốc thời gian sắp tới của đợt (chỉ mốc chưa khóa và chưa quá hạn). */
export function NextDeadline({ data }: { data: DashboardData }) {
  const today = todayVN();
  const upcoming = data.phases
    .filter((p) => !p.locked && p.end >= today)
    .sort((a, b) => a.end.localeCompare(b.end));
  return (
    <Card title="Lịch công việc">
      {upcoming.length ? (
        <div className="space-y-3">
          {upcoming.map((phase) => (
            <div key={phase.id} className="deadline-item">
              <CalendarDays
                size={19}
                className="text-primary shrink-0 mt-1"
                aria-hidden="true"
              />
              <div>
                <strong className="text-sm">{phase.name}</strong>
                <p className="muted text-xs mt-1">
                  Hạn hoàn thành {date(phase.end)}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="deadline-empty">
          <CalendarDays size={27} className="mx-auto mb-3" aria-hidden="true" />
          <strong className="text-sm">Chưa có mốc sắp tới</strong>
          <p className="muted text-xs leading-5 mt-2">
            Lịch đăng ký, phân công và nộp đề cương được cập nhật theo kế hoạch
            của đợt.
          </p>
        </div>
      )}
    </Card>
  );
}
