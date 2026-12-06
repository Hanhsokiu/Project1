import { AUTH_API } from "../../shared/api/api-session";
import { AcceptanceBanner } from "../../shared/components/AcceptanceBanner";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useApiSession } from "../../shared/hooks/use-api-session";
import {
  Link,
  matchPath,
  NavLink,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  ListChecks,
  FolderKanban,
  MessageSquareText,
  UserRound,
  Upload,
  FileClock,
} from "lucide-react";
import {
  navigationRoutes,
  routeManifest,
  routeTitle,
} from "../router/route-manifest";
import {
  DataBoundary,
  Person,
  Confirm,
  labels,
} from "../../shared/components/kit";
import {
  currentUser,
  resetDemo,
  getWorkspaceSelection,
} from "../../shared/data/store";
import {
  snapshotScopeForPath,
  type SnapshotScope,
} from "../../shared/data/snapshot-scope";
import { SnapshotContext } from "../../shared/hooks/snapshot-context";
import {
  WorkspaceProvider,
  WorkspaceSnapshotProvider,
  useWorkspace,
} from "../../shared/hooks/use-workspace";
import { authService } from "../../features/auth/services/auth-service";
import type { DemoDb } from "../../shared/data/types";
import { termDisplayLabel } from "../../shared/data/term-selection";
import type { TermListStatus } from "../../shared/hooks/use-workflow-terms";
import "./utc-registration-shell.css";
import { prefetchRoute } from "../router/route-prefetch";
/** Chữ trong ô "Đợt đồ án" khi chưa có danh sách để chọn (thay cho một dòng mẫu chung cho mọi trường hợp). */
const TERM_LIST_PLACEHOLDERS = {
  loading: "Đang tải danh sách đợt…",
  empty: "Chưa có đợt nào",
  error: "Lỗi tải danh sách đợt",
} as const;
const TERM_LIST_HINTS = {
  loading: "Đang tải danh sách đợt trong phạm vi tài khoản của bạn.",
  empty: "Chưa có đợt nào trong phạm vi tài khoản của bạn.",
  error: "Không tải được danh sách đợt trong phạm vi tài khoản.",
} as const;
/** Tên nhóm menu: sinh viên giữ tên nhóm gốc (như thiết kế mẫu), cán bộ đi theo công việc. */
const STUDENT_GROUP_LABELS: Record<string, string> = {
  "Không gian làm việc": "Tổng quan",
  "Báo cáo & biểu mẫu": "Biểu mẫu",
};
const STAFF_GROUP_LABELS: Record<string, string> = {
  "Không gian làm việc": "Trang chủ",
  "Danh mục & kế hoạch": "Chuẩn bị đợt đồ án",
  "Đăng ký & đề cương": "Đăng ký & phân công",
  "Đề cương & xét duyệt": "Đề cương & xét duyệt",
  "Hướng dẫn đồ án": "Hướng dẫn & báo cáo tuần",
  "Xét điều kiện & bảo vệ": "Bảo vệ & chấm điểm",
};
/** Bỏ dấu tiếng Việt để gõ "dang ky" vẫn ra "Đăng ký". */
function normalizeSearch(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .trim();
}
export default function WorkspaceLayout(props: {
  children?: ReactNode;
  data?: DemoDb;
  selectionReady?: boolean;
  /** Chỉ các trang tự nạp danh sách đợt (xét duyệt, hướng dẫn) truyền vào để ô đợt báo đúng tình trạng. */
  termStatus?: TermListStatus;
}) {
  const location = useLocation();
  const scope = AUTH_API
    ? snapshotScopeForPath(location.pathname, location.search)
    : "full";
  const route = location.pathname + location.search;
  // Saving the initially selected term must not start a second cold snapshot.
  // Actual term changes navigate through termDestination and update this route.
  const saved = useRef({ route, termId: getWorkspaceSelection().termId });
  if (saved.current.route !== route)
    saved.current = { route, termId: getWorkspaceSelection().termId };
  const termId =
    /^\/terms\/([^/]+)/.exec(location.pathname)?.[1] ||
    new URLSearchParams(location.search).get("termId") ||
    undefined;
  return (
    <SnapshotContext.Provider
      value={{ scope, termId, savedTermId: saved.current.termId }}
    >
      <WorkspaceContent {...props} scope={scope} />
    </SnapshotContext.Provider>
  );
}
function WorkspaceContent({
  children,
  data,
  selectionReady = true,
  scope,
  termStatus,
}: {
  children?: ReactNode;
  data?: DemoDb;
  selectionReady?: boolean;
  scope: SnapshotScope;
  termStatus?: TermListStatus;
}) {
  const location = useLocation();
  const apiUser = useApiSession();
  if (AUTH_API && !apiUser)
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (data) {
    if (apiUser?.mustChangePassword)
      return <Navigate to="/change-password" replace />;
    return (
      <WorkspaceSnapshotProvider db={data} selectionReady={selectionReady}>
        <Shell termStatus={termStatus}>{children}</Shell>
      </WorkspaceSnapshotProvider>
    );
  }
  return (
    <DataBoundary scope={scope}>
      {(db) => {
        const user = currentUser(db);
        if (!user)
          return (
            <Navigate to="/login" state={{ from: location.pathname }} replace />
          );
        if (user.mustChangePassword && location.pathname !== "/change-password")
          return <Navigate to="/change-password" replace />;
        if (
          AUTH_API &&
          user.studentId &&
          !user.mustChangePassword &&
          !user.profileComplete &&
          !["/profile", "/change-password"].includes(location.pathname)
        )
          return <Navigate to="/profile" replace />;
        return (
          <WorkspaceProvider scope={scope}>
            <Shell>{children}</Shell>
          </WorkspaceProvider>
        );
      }}
    </DataBoundary>
  );
}
function Shell({
  children,
  termStatus,
}: {
  children?: ReactNode;
  termStatus?: TermListStatus;
}) {
  const { db, user, termId, setTermId } = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("utc-sidebar-collapsed") === "true";
    } catch {
      return false;
    }
  });
  const [reset, setReset] = useState(false);
  const [navQuery, setNavQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const closeMobileMenu = useCallback(() => {
    setMobile(false);
    mainRef.current?.removeAttribute("inert");
    menuButtonRef.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("utc-sidebar-collapsed", String(collapsed));
    } catch {
      /* Browser storage may be unavailable. */
    }
  }, [collapsed]);
  useEffect(() => {
    // Ctrl/⌘ + K nhảy tới ô tìm kiếm chức năng (chỉ khi thanh bên hiện cố định, không đè lên hộp thoại).
    const onShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k")
        return;
      if (!window.matchMedia("(min-width: 1024px)").matches) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      if (collapsedRef.current) setCollapsed(false);
      requestAnimationFrame(() => {
        searchRef.current?.focus();
        searchRef.current?.select();
      });
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);
  useEffect(() => {
    setMobile(false);
    const toggle = menuButtonRef.current;
    if (
      toggle?.getClientRects().length &&
      sidebarRef.current?.contains(document.activeElement)
    )
      toggle.focus({ preventScroll: true });
  }, [location.pathname]);
  useEffect(() => {
    if (!mobile) return;
    mainRef.current?.setAttribute("inert", "");
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusSidebar = () =>
      sidebarRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    const focusFrame = requestAnimationFrame(focusSidebar);
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMobileMenu();
      if (event.key === "Tab") {
        const items = Array.from(
          sidebarRef.current?.querySelectorAll<HTMLElement>(
            "a[href],button:not(:disabled)",
          ) || [],
        ).filter((item) => item.getClientRects().length);
        const first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", close);
    return () => {
      if (focusFrame !== undefined) cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", close);
      document.body.style.overflow = previousOverflow;
      mainRef.current?.removeAttribute("inert");
    };
  }, [mobile, closeMobileMenu]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => {
      if (desktop.matches) setMobile(false);
      // Closing animation must not leave off-screen navigation tabbable.
      if (desktop.matches || mobile)
        sidebarRef.current?.removeAttribute("inert");
      else sidebarRef.current?.setAttribute("inert", "");
    };
    onResize();
    desktop.addEventListener("change", onResize);
    return () => desktop.removeEventListener("change", onResize);
  }, [mobile]);
  const routes = navigationRoutes(user, AUTH_API);
  const active = routeManifest.find((r) =>
    matchPath({ path: r.path, end: true }, location.pathname),
  );
  // Giữ hành vi gốc: trang quy trình thu gọn các nhóm khác, còn lại mở hết để người mới thấy trọn các bước.
  const compactMenu =
    location.pathname.startsWith("/guidance/") ||
    /^\/topic\/(review|proposal|dossier)/.test(location.pathname);
  const isStudentOnly = user.roles.every((role) => role === "STUDENT");
  const groupLabel = (group: string) =>
    (isStudentOnly ? STUDENT_GROUP_LABELS : STAFF_GROUP_LABELS)[group] ??
    group;
  const query = normalizeSearch(navQuery);
  const visibleRoutes = query
    ? routes.filter((r) =>
        normalizeSearch(`${routeTitle(r, user)} ${groupLabel(r.group)}`).includes(
          query,
        ),
      )
    : routes;
  const groups = [...new Set(visibleRoutes.map((r) => r.group))];
  const unreadCount = db.notifications.filter(
    (n) => n.userId === user.id && !n.read,
  ).length;
  const hasUnread = unreadCount > 0;
  const routeHref = (path: string) =>
    path.startsWith("/topic/") || path.startsWith("/guidance/")
      ? `${path}?${new URLSearchParams(termId ? { termId } : {})}`
      : path;
  const shortcutLabel =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "")
      ? "⌘K"
      : "Ctrl K";
  const primaryTab = [
    "/topic/my",
    "/guidance/tasks",
    "/terms",
    "/admin/accounts",
  ].find((path) => routes.some((r) => r.path === path));
  const tabs = [
    { to: "/", label: "Trang chủ", Icon: Home, dot: false },
    ...(primaryTab
      ? [
          {
            to: primaryTab,
            label: isStudentOnly ? "Đồ án" : "Công việc",
            Icon: FolderKanban,
            dot: false,
          },
        ]
      : []),
    { to: "/notifications", label: "Thông báo", Icon: Bell, dot: hasUnread },
    { to: "/profile", label: "Cá nhân", Icon: UserRound, dot: false },
  ];
  const currentTerm = db.terms.find((t) => t.id === termId);
  // Sinh viên chỉ thấy đợt có tên mình; các vai trò khác thấy mọi đợt trong dữ liệu.
  const termOptions = db.terms.filter(
    (t) => !user.studentId || t.studentIds.includes(user.studentId),
  );
  // Danh sách đang tải / trống / lỗi phải nói rõ lý do, không chỉ một dòng mẫu chung.
  const termListState: TermListStatus =
    termStatus === "loading" || termStatus === "error"
      ? termStatus
      : termOptions.length
        ? "ready"
        : "empty";
  const navigationIcon = (path: string) => {
    if (path === "/") return Home;
    if (path.includes("notifications")) return Bell;
    if (path.includes("accounts")) return Users;
    if (path.includes("roles")) return ShieldCheck;
    if (path.includes("audit")) return FileClock;
    if (path.includes("students")) return GraduationCap;
    if (path.includes("lecturers")) return UserRound;
    if (path.includes("import")) return Upload;
    if (path.includes("reference")) return Layers;
    if (path.startsWith("/terms")) return CalendarDays;
    if (path.includes("review-group")) return Users;
    if (path.includes("review")) return MessageSquareText;
    if (path.includes("tasks")) return ListChecks;
    if (path.includes("plan") || path.includes("assignment"))
      return FolderKanban;
    if (path.includes("registration")) return ClipboardList;
    if (path.includes("topic")) return BookOpen;
    return FileText;
  };
  const isDemo =
    !AUTH_API &&
    (import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true");
  return (
    <div
      className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} utc-shell`}
    >
      <a className="skip-link" href="#workspace-main">
        Đi đến nội dung chính
      </a>
      {mobile && (
        <button
          aria-label="Đóng điều hướng"
          className={`sidebar-shade ${mobile ? "open" : ""}`}
          onClick={closeMobileMenu}
          title="Đóng điều hướng"
        />
      )}
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        className={`sidebar ${mobile ? "open" : ""}`}
        aria-label="Thanh điều hướng"
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile ? true : undefined}
      >
        <Link to="/" className="brand" title="Tổng quan hệ thống">
          <img
            className="utc-seal"
            src="/brand/utc-seal.png"
            alt="Logo Trường Đại học Giao thông vận tải"
            width={58}
            height={58}
          />
          <div className="utc-brand-copy">
            <strong>
              TRƯỜNG ĐẠI HỌC
              <br />
              GIAO THÔNG VẬN TẢI
            </strong>
            <small>
              University of Transport
              <br />
              and Communications
            </small>
            <b>UTC</b>
          </div>
        </Link>
        {mobile && (
          <button
            type="button"
            className="icon-btn sidebar-close"
            aria-label="Đóng menu điều hướng"
            onClick={closeMobileMenu}
            title="Đóng menu điều hướng"
          >
            <X size={18} />
          </button>
        )}
        <div className="sidebar-search" role="search">
          <Search size={18} aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            inputMode="search"
            autoComplete="off"
            spellCheck={false}
            className="sidebar-search-input"
            placeholder="Tìm kiếm chức năng…"
            aria-label="Tìm kiếm chức năng"
            value={navQuery}
            onChange={(event) => setNavQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && navQuery) {
                event.stopPropagation();
                setNavQuery("");
              }
              if (event.key === "Enter" && visibleRoutes[0]) {
                event.preventDefault();
                navigate(routeHref(visibleRoutes[0].path));
                setNavQuery("");
              }
            }}
          />
          {navQuery ? (
            <button
              type="button"
              className="sidebar-search-clear"
              aria-label="Xóa nội dung tìm chức năng"
              title="Xóa nội dung tìm chức năng"
              onClick={() => {
                setNavQuery("");
                searchRef.current?.focus();
              }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : (
            <kbd aria-hidden="true">{shortcutLabel}</kbd>
          )}
        </div>
        <div className="sidebar-context">
          <span className="sidebar-context-label">Không gian làm việc</span>
          <div className="sidebar-context-pill">
            <UserRound size={19} aria-hidden="true" />
            <strong>{user.roles.map((role) => labels[role]).join(" · ")}</strong>
          </div>
        </div>
        <nav className="sidebar-nav" aria-label="Điều hướng chính">
          {groups.map((group, i) => {
            const expanded =
              collapsed ||
              !!query ||
              (expandedGroups[group] ??
                (!compactMenu ||
                  group === active?.group ||
                  group === "Không gian làm việc"));
            return (
              <div className="nav-group" key={group}>
                {query ? (
                  <p className="nav-group-toggle nav-group-title">
                    {groupLabel(group)}
                  </p>
                ) : (
                  <button
                    type="button"
                    className="nav-group-toggle"
                    aria-expanded={expanded}
                    aria-controls={`nav-group-${i}`}
                    onClick={() =>
                      setExpandedGroups((previous) => ({
                        ...previous,
                        [group]: !expanded,
                      }))
                    }
                  >
                    <span>{groupLabel(group)}</span>
                    <ChevronRight
                      size={14}
                      className={expanded ? "expanded" : ""}
                    />
                  </button>
                )}
                <div id={`nav-group-${i}`} hidden={!expanded}>
                  {visibleRoutes
                    .filter((r) => r.group === group)
                    .map((r) => {
                      const Icon = navigationIcon(r.path);
                      return (
                        <NavLink
                          key={r.path}
                          to={routeHref(r.path)}
                          end={r.path === "/"}
                          title={routeTitle(r, user)}
                          aria-label={
                            r.path === "/notifications" && unreadCount > 0
                              ? `${routeTitle(r, user)} (${unreadCount} chưa đọc)`
                              : routeTitle(r, user)
                          }
                          onClick={() => {
                            if (mobile) closeMobileMenu();
                          }}
                          onMouseEnter={() => prefetchRoute(r.path)}
                          onFocus={() => prefetchRoute(r.path)}
                          onTouchStart={() => prefetchRoute(r.path)}
                          className={({ isActive }) =>
                            `nav-item ${isActive ? "active" : ""}`
                          }
                        >
                          <Icon />
                          <span>{routeTitle(r, user)}</span>
                          {r.path === "/notifications" && unreadCount > 0 && (
                            <b className="nav-badge" aria-hidden="true">
                              {unreadCount > 9 ? "9+" : unreadCount}
                            </b>
                          )}
                        </NavLink>
                      );
                    })}
                </div>
              </div>
            );
          })}
          {query && !groups.length && (
            <p className="nav-empty" role="status">
              Không tìm thấy chức năng phù hợp.
            </p>
          )}
        </nav>
        <div className="sidebar-footer flex items-center justify-between">
          <Link to="/profile" title="Thông tin cá nhân">
            <Person
              name={user.name}
              sub={user.roles.map((r) => labels[r]).join(" · ")}
            />
          </Link>
          <button
            title="Đăng xuất"
            aria-label="Đăng xuất"
            className="icon-btn"
            onClick={async () => {
              try {
                await authService.logout();
              } catch {
                // Logout clears the browser session even when the API is unavailable.
              }
              await cache.invalidateQueries({ queryKey: ["demo"] });
              navigate("/login");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
        <div className="utc-campus-panel" aria-hidden="true" />
        <button
          type="button"
          className="sidebar-collapse"
          aria-label={
            collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"
          }
          title={
            collapsed ? "Mở rộng thanh điều hướng" : "Thu gọn thanh điều hướng"
          }
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((value) => !value)}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
          <span>Thu gọn thanh điều hướng</span>
        </button>
      </aside>
      <div className="app-main" ref={mainRef}>
        <header className="topbar">
          <button
            ref={menuButtonRef}
            className="icon-btn mobile-menu"
            aria-label={mobile ? "Đóng menu" : "Mở điều hướng"}
            aria-controls="workspace-navigation"
            aria-expanded={mobile}
            onClick={() => setMobile((open) => !open)}
            title={mobile ? "Đóng menu" : "Mở điều hướng"}
          >
            <Menu size={22} />
          </button>
          {
            <Link
              to="/"
              className="utc-mobile-brand"
              aria-label="UTC — Tổng quan"
            >
              <img src="/brand/utc-seal.png" alt="" width={32} height={32} />
              <strong>UTC</strong>
            </Link>
          }
          <nav className="breadcrumbs" aria-label="Đường dẫn trang">
            <Link to="/" title="Tổng quan" aria-label="Tổng quan">
              <Home size={16} />
            </Link>
            <ChevronRight size={13} aria-hidden="true" />
            {active?.path !== "/" && (
              <>
                <span className="breadcrumb-group">
                  {active ? groupLabel(active.group) : ""}
                </span>
                <ChevronRight
                  className="breadcrumb-group"
                  size={13}
                  aria-hidden="true"
                />
              </>
            )}
            <span aria-current="page">
              {active ? routeTitle(active, user) : "Trang không tồn tại"}
            </span>
          </nav>
          <div className="topbar-controls">
            <div className="term-picker-wrap">
              <span className="term-picker-label" aria-hidden="true">
                Đợt đồ án
              </span>
              <select
                className="term-picker"
                aria-label="Đợt làm việc"
                aria-busy={termListState === "loading" || undefined}
                disabled={termListState !== "ready"}
                title={
                  termListState !== "ready"
                    ? TERM_LIST_HINTS[termListState]
                    : currentTerm
                      ? termDisplayLabel(currentTerm, {
                          withCode: !isStudentOnly,
                        })
                      : undefined
                }
                value={termId}
                onChange={(e) => {
                  if (e.target.value) setTermId(e.target.value);
                }}
              >
                {!termId && (
                  <option value="">
                    {termListState === "ready"
                      ? "Chọn đợt trong phạm vi được phép"
                      : TERM_LIST_PLACEHOLDERS[termListState]}
                  </option>
                )}
                {termOptions.map((t) => (
                  <option value={t.id} key={t.id}>
                    {termDisplayLabel(t, { withCode: !isStudentOnly })}
                  </option>
                ))}
              </select>
            </div>
            <span className="topbar-divider" />
            <Link
              to="/notifications"
              aria-label="Thông báo"
              title="Thông báo"
              className="icon-btn"
            >
              <Bell size={19} />
              {hasUnread && <span className="notification-dot" />}
            </Link>
            <Link
              to="/profile"
              title="Thông tin cá nhân"
              className="topbar-profile"
            >
              <Person
                name={user.name}
                sub={user.roles.map((r) => labels[r]).join(" · ")}
              />
              <ChevronDown
                size={16}
                className="topbar-profile-chevron"
                aria-hidden="true"
              />
            </Link>
            <Link
              to="/profile"
              aria-label={`${user.name
                .split(" ")
                .slice(-2)
                .map((s) => s[0])
                .join("")} — Mở hồ sơ của ${user.name}`}
              className="avatar topbar-avatar"
              title="Mở hồ sơ"
            >
              {user.name
                .split(" ")
                .slice(-2)
                .map((s) => s[0])
                .join("")}
            </Link>
          </div>
        </header>
        <AcceptanceBanner />
        <main
          id="workspace-main"
          tabIndex={-1}
          className="page-content"
          key={`${termId}-${user.id}`}
        >
          {children ?? <Outlet />}
        </main>
        <nav className="mobile-tabbar" aria-label="Điều hướng nhanh">
          {tabs.map(({ to, label, Icon, dot }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `mobile-tab ${isActive ? "active" : ""}`
              }
            >
              <Icon size={22} aria-hidden="true" />
              <span>{label}</span>
              {dot && (
                <i
                  className="mobile-tab-dot"
                  role="img"
                  aria-label="Có thông báo chưa đọc"
                />
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      {isDemo && (
        <div
          className="demo-control"
          role="region"
          aria-label="Điều khiển dữ liệu demo"
        >
          <span>
            <Sparkles size={13} /> DEMO
          </span>
          <select
            aria-label="Tài khoản demo"
            value={user.id}
            onChange={async (e) => {
              authService.demoLogin(e.target.value);
              await cache.invalidateQueries({ queryKey: ["demo"] });
              navigate("/");
            }}
          >
            {db.accounts
              .filter((a) => !a.locked)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.roles.map((r) => labels[r]).join("/")}
                </option>
              ))}
          </select>
          <button
            aria-label="Mô phỏng lỗi tải dữ liệu"
            title="Mô phỏng lỗi tải dữ liệu"
            className="icon-btn demo-secondary"
            onClick={() => {
              sessionStorage.setItem("utc-demo-error", "1");
              cache.invalidateQueries({ queryKey: ["demo"] });
            }}
          >
            <Activity size={15} />
          </button>
          <button
            aria-label="Đặt lại dữ liệu demo"
            title="Đặt lại dữ liệu demo"
            className="icon-btn"
            onClick={() => setReset(true)}
          >
            <RotateCcw size={15} />
          </button>
        </div>
      )}
      {reset && (
        <Confirm
          title="Đặt lại dữ liệu demo?"
          description="Xóa các thay đổi demo trên trình duyệt này và khôi phục bộ hồ sơ ban đầu. Bạn sẽ cần đăng nhập lại."
          onClose={() => setReset(false)}
          onConfirm={async () => {
            resetDemo();
            setReset(false);
            await cache.invalidateQueries({ queryKey: ["demo"] });
            navigate("/login");
          }}
        />
      )}
    </div>
  );
}
