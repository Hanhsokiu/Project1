import { useState } from "react";
import {
  Mail,
  MailWarning,
  FolderOpen,
  Send,
  Bell,
  MailCheck,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Empty,
  Notice,
  PageHeader,
  Stat,
  ActionMenu,
} from "../../../shared/components/kit";
import { useWorkspace } from "../../../shared/hooks/use-workspace";
import { useAction } from "../../../shared/hooks/use-demo";
import { notificationService } from "../services/notification-service";
import { registrationService } from "../../registration/services/registration-service";
import { STEP3_API } from "../../registration/services/assignment-api";
export default function NotificationsPage() {
  const { db, user, term } = useWorkspace();
  const action = useAction();
  const manager = user.roles.some((r) => r === "ADMIN" || r === "FACULTY");
  const [tab, setTab] = useState<"inbox" | "delivery">("inbox");
  const [filter, setFilter] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const mine = db.notifications.filter(
    (n) => n.userId === user.id && n.channel !== "EMAIL",
  );
  const rows = (
    tab === "inbox"
      ? mine
      : db.notifications.filter(
          (n) => n.termId === term.id && n.channel !== "IN_APP",
        )
  ).filter(
    (n) => !filter || (filter === "UNREAD" ? !n.read : n.status === filter),
  );
  if (!manager) {
    // Giao diện đơn giản cho sinh viên/giảng viên: danh sách thông báo, không có bảng kỹ thuật.
    const unread = mine.filter((n) => !n.read);
    const visible = unreadOnly ? unread : mine;
    return (
      <>
        <PageHeader
          title="Thông báo của tôi"
          description="Các thông báo về phân công, đề tài, nhiệm vụ và lịch bảo vệ của bạn."
          actions={
            <Button
              variant="secondary"
              disabled={action.pending || !unread.length}
              onClick={() =>
                action.run(() => notificationService.readAll()).catch(() => {})
              }
              loading={action.pending}
            >
              <MailCheck size={16} />
              Đánh dấu đã đọc tất cả
            </Button>
          }
        />
        <div className="tabs mb-5" role="tablist" aria-label="Lọc thông báo">
          <button
            role="tab"
            aria-selected={!unreadOnly}
            className={`tab ${!unreadOnly ? "active" : ""}`}
            onClick={() => setUnreadOnly(false)}
          >
            Tất cả ({mine.length})
          </button>
          <button
            role="tab"
            aria-selected={unreadOnly}
            className={`tab ${unreadOnly ? "active" : ""}`}
            onClick={() => setUnreadOnly(true)}
          >
            Chưa đọc ({unread.length})
          </button>
        </div>
        {!visible.length ? (
          <Card>
            <Empty
              title={unreadOnly ? "Bạn đã đọc hết thông báo" : "Chưa có thông báo nào"}
              description="Khi có thay đổi về hồ sơ, phân công hoặc lịch của bạn, thông báo sẽ hiện ở đây."
            />
          </Card>
        ) : (
          <ul className="ux-inbox" aria-label="Danh sách thông báo">
            {visible.map((n) => (
              <li key={n.id} className={n.read ? "" : "is-unread"}>
                <span className="ux-inbox-dot" aria-hidden="true" />
                <div className="ux-inbox-text">
                  <strong>{n.title}</strong>
                  <p>{n.content}</p>
                  {!n.read && <span className="ux-inbox-new">Mới</span>}
                </div>
                <div className="ux-inbox-actions">
                  {n.link?.startsWith("/") && !n.link.startsWith("//") && (
                    <Link className="btn btn-secondary" to={n.link}>
                      <FolderOpen size={16} aria-hidden="true" />
                      Mở
                    </Link>
                  )}
                  {!n.read && (
                    <Button
                      variant="ghost"
                      disabled={action.pending}
                      onClick={() =>
                        action
                          .run(() => notificationService.read(n.id))
                          .catch(() => {})
                      }
                    >
                      <MailCheck size={16} aria-hidden="true" />
                      Đã đọc
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </>
    );
  }
  return (
    <>
      <PageHeader
        title="Trung tâm thông báo"
        description="Theo dõi hồ sơ, kết quả phân công và trạng thái gửi thông báo trong đợt."
        actions={
          <Button
            variant="secondary"
            disabled={action.pending || !mine.some((n) => !n.read)}
            onClick={() =>
              action.run(() => notificationService.readAll()).catch(() => {})
            } loading={action.pending}
          >
            <MailCheck size={16} />
            Đánh dấu đã đọc tất cả
          </Button>
        }
      />
      <div className="stat-grid">
        <Stat label="Thông báo của bạn" value={mine.length} icon={<Bell />} />
        <Stat
          label="Chưa đọc"
          value={mine.filter((n) => !n.read).length}
          icon={<Mail size={18} aria-hidden="true" />}
        />
        <Stat
          label="Thông báo trong đợt"
          value={
            manager
              ? db.notifications.filter((n) => n.termId === term.id).length
              : mine.filter((n) => n.termId === term.id).length
          }
          icon={<Bell size={18} aria-hidden="true" />}
        />
        <Stat
          label="Gửi thất bại"
          value={
            (manager ? db.notifications : mine).filter(
              (n) => n.status === "FAILED",
            ).length
          }
          icon={<MailWarning size={18} aria-hidden="true" />}
        />
      </div>
      {manager && (
        <div className="tabs mb-5">
          <button
            className={`tab ${tab === "inbox" ? "active" : ""}`}
            onClick={() => {
              setTab("inbox");
              setFilter("");
            }}
          >
            Hộp thư của tôi
          </button>
          <button
            className={`tab ${tab === "delivery" ? "active" : ""}`}
            onClick={() => {
              setTab("delivery");
              setFilter("");
            }}
          >
            Theo dõi gửi thông báo
          </button>
        </div>
      )}
      <Card
        title={
          tab === "inbox" ? "Thông báo nhận được" : `Thông báo · ${term.code}`
        }
      >
        <DataTable
          rows={rows}
          filterCount={filter ? 1 : 0}
          selectionActions={tab === "inbox" ? (selected) => <Button variant="secondary" loading={action.pending} disabled={!selected.some(n => !n.read)} onClick={() => action.run(() => Promise.all(selected.filter(n => !n.read && n.userId === user.id).map(n => notificationService.read(n.id)))).catch(() => {})}><MailCheck size={16} />Đánh dấu {selected.filter(n => !n.read).length} thông báo đã đọc</Button> : undefined}
          searchText={(n) =>
            `${n.title} ${n.content} ${db.accounts.find((a) => a.id === n.userId)?.name}`
          }
          filters={
            <select
              value={filter}
              aria-label="Lọc thông báo"
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              {tab === "inbox" && <option value="UNREAD">Chưa đọc</option>}
              <option value="SENT">Đã gửi</option>
              <option value="FAILED">Thất bại</option>
              <option value="PENDING">Đang chờ</option>
            </select>
          }
          columns={[
            {
              key: "title",
              title: "Thông báo",
              sortValue: (n) => n.title,
              render: (n) => (
                <div>
                  <strong>{n.title}</strong>
                  <p className="text-wrap mt-2">{n.content}</p>
                </div>
              ),
            },
            {
              key: "recipient",
              title: "Người nhận",
              render: (n) =>
                db.accounts.find((a) => a.id === n.userId)?.name || n.userId,
            },
            {
              key: "state",
              title: "Trạng thái",
              render: (n) => (
                <div>
                  <Badge value={n.status} />
                  {tab === "inbox" && (
                    <small className="block muted mt-2">
                      {n.read ? "Đã đọc" : "Chưa đọc"}
                    </small>
                  )}
                </div>
              ),
            },
            {
              key: "actions",
              title: "Thao tác",
              render: (n) => (
                <ActionMenu label={`Thao tác thông báo ${n.title}`}>
                  {n.userId === user.id &&
                    n.link?.startsWith("/") &&
                    !n.link.startsWith("//") && (
                      <Link className="btn btn-secondary" to={n.link}>
                        <FolderOpen size={16} aria-hidden="true" />
                        Mở hồ sơ
                      </Link>
                    )}
                  {n.userId === user.id && !n.read && (
                    <Button
                      variant="ghost"
                      disabled={action.pending}
                      onClick={() =>
                        action
                          .run(() => notificationService.read(n.id))
                          .catch(() => {})
                      } loading={action.pending}
                    >
                      <MailCheck size={16} aria-hidden="true" />
                      Đã đọc
                    </Button>
                  )}
                  {manager && n.status === "FAILED" && (
                    <Button
                      variant="secondary"
                      disabled={action.pending}
                      onClick={() =>
                        action
                          .run(() =>
                            registrationService.retryNotification(n.id),
                          )
                          .catch(() => {})
                      } loading={action.pending}
                    >
                      <Send size={16} aria-hidden="true" />
                      Gửi lại
                    </Button>
                  )}
                </ActionMenu>
              ),
            },
          ]}
        />
      </Card>
      <div className="mt-5">
        <Notice>
          {STEP3_API
            ? "Thông báo được lưu trên máy chủ. Trạng thái email SENT chỉ được ghi sau khi SMTP chấp nhận thư; trạng thái đã đọc được quản lý riêng."
            : "Thông báo và email đang được mô phỏng trong lớp dữ liệu demo."}
        </Notice>
      </div>
    </>
  );
}
