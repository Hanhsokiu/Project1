import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  registrationApi,
  REGISTRATION_API,
} from "../services/registration-api";
import {
  RotateCcw,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Mail,
  Phone,
  Plus,
  Save,
  Send,
  Target,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Confirm,
  Field,
  Notice,
  PageHeader,
  Person,
  date,
} from "../../../shared/components/kit";
import { useWorkspace } from "../../../shared/hooks/use-workspace";
import { vietnamInstant } from "../../../shared/utils/vietnam-time";
import { useAction } from "../../../shared/hooks/use-demo";
import { contactSchema } from "../../../shared/data/schemas";
import {
  registrationService,
  registrationWindow,
} from "../services/registration-service";
import "./student-registration.css";

/** "05/11/2026 – 10:24" theo giờ Việt Nam; rỗng nếu chưa có giá trị. */
function dateTime(value?: string | null) {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(vietnamInstant(value)));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} – ${part("hour")}:${part("minute")}`;
}

export default function StudentRegistrationPage() {
  const { termId, user } = useWorkspace();
  return <RegistrationForm key={`${user.id}:${termId}`} />;
}
function RegistrationForm() {
  const { db, user, term, termId } = useWorkspace();
  const student = db.students.find((s) => s.id === user.studentId);
  const existing = db.registrations.find(
    (r) => r.termId === termId && r.studentId === user.studentId,
  );
  const [email, setEmail] = useState(user.email || student?.email || "");
  const [phone, setPhone] = useState(user.phone || student?.phone || "");
  useEffect(() => {
    setEmail(user.email || "");
    setPhone(user.phone || "");
  }, [user.email, user.phone]);
  const [direction, setDirection] = useState(existing?.directionId || "");
  const [prefs, setPrefs] = useState<string[]>(existing?.preferences || []);
  const preferencesRef = useRef<HTMLDivElement>(null);
  const previousPositions = useRef(new Map<string, number>());
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stopMotion = () => {
      if (media.matches)
        preferencesRef.current
          ?.querySelectorAll<HTMLElement>(".preference-row")
          .forEach((row) =>
            row.getAnimations().forEach((animation) => animation.cancel()),
          );
    };
    media.addEventListener("change", stopMotion);
    return () => media.removeEventListener("change", stopMotion);
  }, []);
  useLayoutEffect(() => {
    const positions = previousPositions.current;
    previousPositions.current = new Map();
    const rows =
      preferencesRef.current?.querySelectorAll<HTMLElement>(".preference-row");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      rows?.forEach((row) =>
        row.getAnimations().forEach((animation) => animation.cancel()),
      );
      return;
    }
    if (!positions.size) return;
    const tokens = getComputedStyle(document.documentElement);
    rows?.forEach((row) => {
      const previous = positions.get(row.id);
      if (previous === undefined) return;
      row.getAnimations().forEach((animation) => animation.cancel());
      const offset = previous - row.getBoundingClientRect().top;
      if (Math.abs(offset) > 1)
        row.animate(
          [
            { transform: `translateY(${offset}px)` },
            { transform: "translateY(0)" },
          ],
          {
            duration:
              parseFloat(tokens.getPropertyValue("--utc-motion-reorder")) ||
              240,
            easing: tokens.getPropertyValue("--utc-ease").trim() || "ease-out",
          },
        );
    });
  }, [prefs]);
  const [note, setNote] = useState(existing?.note || "");
  const [confirm, setConfirm] = useState(false);
  const [success, setSuccess] = useState("");
  const [bannerOpen, setBannerOpen] = useState(true);
  const [touched, setTouched] = useState({ email: false, phone: false });
  const action = useAction();
  const context = useQuery({
    queryKey: ["registration", user.id, termId],
    queryFn: () => registrationApi.current(termId),
    enabled: REGISTRATION_API && !!termId,
    retry: false,
    refetchInterval: 15000,
    meta: { ownsPolling: true },
  });
  const [serverElapsed, setServerElapsed] = useState(0);
  useEffect(() => {
    setServerElapsed(0);
    const started = performance.now();
    const timer = setInterval(
      () => setServerElapsed(performance.now() - started),
      1000,
    );
    return () => clearInterval(timer);
  }, [context.dataUpdatedAt]);
  const savedRow = context.data?.registration;
  useEffect(() => {
    if (!REGISTRATION_API || !context.data) return;
    setDirection(savedRow?.directionId || "");
    setPrefs(savedRow?.preferences.map((p) => p.lecturerId) || []);
    setNote(savedRow?.note || "");
  }, [savedRow?.id, savedRow?.updatedAt]);
  const serverWindow = context.data?.window;
  const serverClosed =
    !!serverWindow?.endAt &&
    Date.parse(serverWindow.serverNow) + serverElapsed >=
      Date.parse(serverWindow.endAt);
  const reason =
    (REGISTRATION_API
      ? context.isPending
        ? "Đang tải đăng ký từ máy chủ…"
        : context.isError
          ? context.error.message
          : serverClosed
            ? "Đã hết hạn đăng ký."
            : serverWindow?.canWrite
              ? ""
              : serverWindow?.reason || "Chưa thể đăng ký."
      : registrationWindow(db, termId)) ||
    (!term.studentIds.includes(student?.id || "")
      ? "Bạn chưa thuộc danh sách sinh viên đủ điều kiện của đợt này."
      : "");
  const lecturers = db.lecturers.filter(
    (l) =>
      term.lecturers.some((t) => t.lecturerId === l.id) &&
      l.isActive !== false &&
      (!REGISTRATION_API || context.data?.lecturerIds.includes(l.id)) &&
      l.directionIds.includes(direction),
  );
  async function save(submit: boolean) {
    setSuccess("");
    try {
      await action.run(() =>
        registrationService.save(
          termId,
          { directionId: direction, preferences: prefs, note },
          submit,
          email,
          phone,
        ),
      );
      setConfirm(false);
      setSuccess(
        submit
          ? "Đăng ký đã được ghi nhận. Bạn có thể sửa trước khi hết hạn hoặc bị khóa."
          : "Đã lưu bản nháp đăng ký.",
      );
    } catch {
      setConfirm(false);
    }
  }
  function move(index: number, offset: number) {
    previousPositions.current = new Map(
      Array.from(
        preferencesRef.current?.querySelectorAll<HTMLElement>(
          ".preference-row",
        ) || [],
      ).map((row) => [row.id, row.getBoundingClientRect().top]),
    );
    const next = [...prefs];
    [next[index], next[index + offset]] = [next[index + offset], next[index]];
    setPrefs(next);
    requestAnimationFrame(() => {
      document
        .getElementById(`registration-preference-${next[index + offset]}`)
        ?.focus({ preventScroll: true });
    });
  }
  const maxPreferences = Math.min(3, term.parameters.max_preferences || 3);
  const maxSelectable = Math.min(3, term.parameters.max_preferences);
  const missing = [
    !email && "email",
    !phone && "số điện thoại",
    !direction && "hướng đồ án",
    prefs.length === 0 && "ít nhất 1 giảng viên nguyện vọng",
  ].filter((item): item is string => !!item);
  // Dấu tích xanh dùng đúng bộ kiểm tra mà bước lưu/nộp áp dụng (contactSchema).
  const emailValid = contactSchema.shape.email.safeParse(email).success;
  const phoneValid = contactSchema.shape.phone.safeParse(phone).success;
  const emailInvalid =
    !!email && !emailValid && (touched.email || !!action.error);
  const phoneInvalid =
    !!phone && !phoneValid && (touched.phone || !!action.error);
  const submitted = existing?.status === "SUBMITTED";
  const processSteps = [
    { title: "Chọn hướng đồ án", done: !!direction },
    { title: "Sắp xếp nguyện vọng", done: prefs.length > 0 },
    { title: "Nộp đăng ký", done: submitted },
    {
      title: "Chờ phân công",
      done: submitted && !!term.assignmentPublished,
    },
  ];
  const daysLeft = Math.ceil(
    (new Date(vietnamInstant(term.registrationEnd)).getTime() - Date.now()) /
      86400000,
  );
  const daysLabel = Number.isFinite(daysLeft)
    ? daysLeft > 0
      ? `Còn ${daysLeft} ngày`
      : daysLeft === 0
        ? "Hôm nay là hạn cuối"
        : ""
    : "";
  const savedAt = dateTime(existing?.updatedAt);
  return (
    <div className="registration-pilot">
      <div className="registration-hero">
        <PageHeader
          title="Đăng ký hướng đồ án & GVHD"
          description="Chọn một hướng phù hợp và sắp xếp tối đa 3 giảng viên theo thứ tự ưu tiên."
        />
      </div>
      <section
        className="registration-period"
        aria-label="Đợt và thời gian đăng ký"
      >
        <div className="registration-period-item">
          <span className="registration-period-icon" aria-hidden="true">
            <Layers size={24} />
          </span>
          <div>
            <span className="registration-label">Đợt đăng ký</span>
            <p className="registration-term-name">{term.name}</p>
            <p className="registration-meta">{term.program}</p>
          </div>
        </div>
        <div className="registration-period-item registration-dates">
          <span className="registration-period-icon" aria-hidden="true">
            <CalendarDays size={24} />
          </span>
          <div>
            <span className="registration-label">Thời gian đăng ký</span>
            <p>
              {date(term.registrationStart)}
              <span aria-hidden="true"> – </span>
              <span className="sr-only"> đến </span>
              {date(term.registrationEnd)}
            </p>
          </div>
          {!reason && daysLabel && (
            <span className="registration-days">
              <Clock size={16} aria-hidden="true" />
              {daysLabel}
            </span>
          )}
        </div>
        <div className="registration-period-item registration-status">
          <span className="registration-period-icon" aria-hidden="true">
            <FileText size={24} />
          </span>
          <div>
            <span className="registration-label">Trạng thái hồ sơ</span>
            <div>
              {existing ? (
                <Badge value={existing.status} />
              ) : (
                <span className="registration-meta">Chưa có đăng ký</span>
              )}
            </div>
          </div>
        </div>
      </section>
      <div className="registration-feedback">
        {reason ? (
          <Notice tone="warning">{reason}</Notice>
        ) : (
          bannerOpen && (
            <Notice tone="info" onDismiss={() => setBannerOpen(false)}>
              Cổng đăng ký đang mở. Bạn có thể chỉnh sửa và nộp lại trước khi
              hết hạn đăng ký. Quota không được giữ chỗ khi đăng ký.
            </Notice>
          )
        )}
      </div>
      {success && (
        <div className="mb-5">
          <Notice tone="success">{success}</Notice>
        </div>
      )}
      {action.error && <Notice tone="danger">{action.error.message}</Notice>}
      {context.isError && (
        <Button variant="secondary" onClick={() => context.refetch()}>
          <RotateCcw size={16} aria-hidden="true" />
          Tải lại đăng ký
        </Button>
      )}
      {savedRow?.legacyStatus && (
        <Notice tone="warning">
          Đăng ký cũ chưa có hướng hoặc thời điểm nộp hợp lệ. Vui lòng chọn
          hướng và nộp lại trong thời gian mở.
        </Notice>
      )}
      <div className="registration-layout">
        <div className="registration-sections">
          <RegistrationSection
            revealError={!!action.error}
            collapseOnMobile={!!(email && phone)}
            done={emailValid && phoneValid}
            title="Thông tin liên hệ"
            description="Khoa và giảng viên sử dụng thông tin này để trao đổi về đồ án. Các trường có * là bắt buộc."
          >
            <div className="registration-student">
              <Person
                name={student?.name || user.name}
                sub={`${student?.code || ""} · ${student?.className || ""}`}
              />
              <GraduationCap
                className="registration-student-art"
                size={72}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </div>
            <fieldset
              aria-label="Thông tin liên hệ"
              disabled={!!reason || action.pending}
            >
              <div className="form-grid">
                <div className="registration-field">
                  <Field label="Email liên hệ *">
                    <span className="registration-control">
                      <Mail
                        className="registration-control-icon"
                        size={18}
                        aria-hidden="true"
                      />
                      <input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        aria-invalid={emailInvalid || undefined}
                        aria-describedby={
                          emailInvalid ? "registration-email-error" : undefined
                        }
                        onChange={(e) => setEmail(e.target.value)}
                        onBlur={() =>
                          setTouched((value) => ({ ...value, email: true }))
                        }
                      />
                      {emailValid && (
                        <Check
                          className="registration-control-valid"
                          size={18}
                          strokeWidth={2.6}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </Field>
                  {emailInvalid && (
                    <p
                      id="registration-email-error"
                      className="registration-field-error"
                    >
                      Email chưa đúng định dạng, ví dụ ten@truong.edu.vn.
                    </p>
                  )}
                </div>
                <div className="registration-field">
                  <Field label="Số điện thoại *">
                    <span className="registration-control">
                      <Phone
                        className="registration-control-icon"
                        size={18}
                        aria-hidden="true"
                      />
                      <input
                        type="tel"
                        autoComplete="tel"
                        required
                        value={phone}
                        aria-invalid={phoneInvalid || undefined}
                        aria-describedby={
                          phoneInvalid ? "registration-phone-error" : undefined
                        }
                        onChange={(e) => setPhone(e.target.value)}
                        onBlur={() =>
                          setTouched((value) => ({ ...value, phone: true }))
                        }
                      />
                      {phoneValid && (
                        <Check
                          className="registration-control-valid"
                          size={18}
                          strokeWidth={2.6}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </Field>
                  {phoneInvalid && (
                    <p
                      id="registration-phone-error"
                      className="registration-field-error"
                    >
                      Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0 hoặc +84.
                    </p>
                  )}
                </div>
              </div>
            </fieldset>
          </RegistrationSection>
          <RegistrationSection
            title="Hướng đồ án"
            description="Chọn duy nhất một hướng. Khi đổi hướng, danh sách nguyện vọng sẽ được chọn lại theo chuyên môn của giảng viên."
            revealError={!!action.error}
            collapseOnMobile={!!direction}
            done={!!direction}
          >
            <fieldset
              aria-label="Hướng đồ án"
              className="registration-direction"
              disabled={!!reason || action.pending}
            >
              <Field label="Chọn duy nhất một hướng *">
                <span className="registration-control">
                  <Layers
                    className="registration-control-icon"
                    size={18}
                    aria-hidden="true"
                  />
                  <select
                    aria-describedby="registration-selected-direction"
                    value={direction}
                    onChange={(e) => {
                      setDirection(e.target.value);
                      setPrefs([]);
                    }}
                  >
                    <option value="">Chọn hướng đồ án</option>
                    {db.catalogs
                      .filter(
                        (c) =>
                          c.kind === "direction" &&
                          c.active &&
                          (!REGISTRATION_API ||
                            context.data?.directions.some(
                              (d) => d.id === c.id,
                            )),
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </span>
              </Field>
              <p
                id="registration-selected-direction"
                className="registration-selected-direction"
              >
                {direction && (
                  <>
                    Hướng đã chọn:{" "}
                    <strong>
                      {db.catalogs.find((c) => c.id === direction)?.name}
                    </strong>
                  </>
                )}
              </p>
            </fieldset>
          </RegistrationSection>
          <RegistrationSection
            revealError={!!action.error}
            title="Thứ tự nguyện vọng"
            description={`Sắp xếp tối đa ${maxPreferences} giảng viên. Nguyện vọng 1 được xét trước; dùng mũi tên để đổi thứ tự.`}
            action={
              <span
                className="registration-count"
                role="status"
                aria-label={`${prefs.length}/${maxSelectable} nguyện vọng đã chọn`}
              >
                {prefs.length} / {maxSelectable}
                <span className="registration-count-label"> nguyện vọng</span>
              </span>
            }
          >
            <fieldset
              aria-label="Thứ tự nguyện vọng"
              disabled={!!reason || action.pending}
            >
              <div
                className="stack registration-preferences"
                ref={preferencesRef}
              >
                {prefs.map((id, i) => {
                  const l = db.lecturers.find((l) => l.id === id);
                  return (
                    <div
                      className="preference-row"
                      key={id}
                      id={`registration-preference-${id}`}
                      role="group"
                      tabIndex={-1}
                      aria-label={`Nguyện vọng ${i + 1}: ${l?.name || "Giảng viên không còn tham gia"}`}
                    >
                      <span className="preference-number" aria-hidden="true">
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <Person
                          name={l?.name || "Giảng viên không còn tham gia"}
                          sub={l?.email}
                        />
                      </div>
                      <div className="registration-preference-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Nâng NV${i + 1}`}
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                          title={`Nâng NV${i + 1}`}
                        >
                          <ArrowUp size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`Hạ NV${i + 1}`}
                          disabled={i === prefs.length - 1}
                          onClick={() => move(i, 1)}
                          title={`Hạ NV${i + 1}`}
                        >
                          <ArrowDown size={18} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="icon-btn registration-remove"
                          aria-label={`Xóa NV${i + 1}`}
                          onClick={() =>
                            setPrefs(prefs.filter((x) => x !== id))
                          }
                          title={`Xóa NV${i + 1}`}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {prefs.length < maxSelectable && (
                  <div
                    className={`registration-add-preference ${direction ? "" : "is-disabled"}`}
                  >
                    <span className="registration-add-icon" aria-hidden="true">
                      <Plus size={16} strokeWidth={2.6} />
                    </span>
                    <Field label={`Thêm nguyện vọng ${prefs.length + 1}`}>
                      <select
                        value=""
                        disabled={!direction}
                        onChange={(e) => {
                          if (e.target.value)
                            setPrefs([...prefs, e.target.value]);
                        }}
                      >
                        <option value="">
                          {direction
                            ? "Chọn giảng viên"
                            : "Chọn hướng đồ án trước"}
                        </option>
                        {lecturers
                          .filter((l) => !prefs.includes(l.id))
                          .map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name} · quota{" "}
                              {
                                term.lecturers.find(
                                  (t) => t.lecturerId === l.id,
                                )?.quota
                              }
                            </option>
                          ))}
                      </select>
                    </Field>
                  </div>
                )}
                {direction && !lecturers.length && (
                  <Notice tone="warning">
                    Chưa có giảng viên cùng hướng tham gia đợt này. Liên hệ Giáo
                    vụ Khoa.
                  </Notice>
                )}
                <RegistrationNote value={note}>
                  <Field label="Ghi chú / Kinh nghiệm đã làm việc cùng GV">
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Thông tin bổ sung để Khoa tham khảo khi phân công"
                    />
                  </Field>
                </RegistrationNote>
              </div>
            </fieldset>
          </RegistrationSection>
          <p
            className={`ux-missing ${missing.length ? "" : "is-ready"}`}
            role="status"
          >
            {missing.length
              ? `Trước khi nộp, bạn còn thiếu: ${missing.join(", ")}.`
              : "Bạn đã điền đủ thông tin. Kiểm tra lại rồi bấm Nộp đăng ký."}
          </p>
          <div className="registration-footer">
            <p
              className={`registration-save-state ${savedAt ? "is-saved" : ""}`}
            >
              {savedAt && <CheckCircle2 size={20} aria-hidden="true" />}
              <span>
                {savedAt ? `Đã lưu lần cuối: ${savedAt}. ` : ""}
                <span className="registration-save-note">
                  Lưu nháp chưa phải là nộp đăng ký.
                </span>
              </span>
            </p>
            <div className="registration-buttons">
              <Button
                variant="secondary"
                disabled={!!reason || action.pending}
                onClick={() => save(false)}
                loading={action.pending}
              >
                <Save size={17} aria-hidden="true" />
                Lưu nháp
              </Button>
              <Button
                disabled={!!reason || action.pending}
                onClick={() => setConfirm(true)}
                loading={action.pending}
              >
                <Send size={17} aria-hidden="true" />
                Nộp đăng ký
              </Button>
            </div>
          </div>
        </div>
        <aside
          className="registration-aside"
          aria-label="Hồ sơ đã lưu và hướng dẫn"
        >
          {existing && (
            <section
              className="card registration-saved"
              aria-labelledby="registration-saved-title"
            >
              <div className="registration-saved-head">
                <h2 id="registration-saved-title">
                  <FileText size={24} aria-hidden="true" />
                  Hồ sơ đăng ký
                </h2>
                <Badge value={existing.status} />
              </div>
              <ul className="registration-saved-list">
                <li>
                  <span className="registration-saved-icon" aria-hidden="true">
                    <Layers size={19} />
                  </span>
                  <div>
                    <span className="registration-saved-label">
                      Hướng đồ án
                    </span>
                    <span className="registration-saved-value">
                      {
                        db.catalogs.find((c) => c.id === existing.directionId)
                          ?.name
                      }
                    </span>
                  </div>
                </li>
                <li>
                  <span className="registration-saved-icon" aria-hidden="true">
                    <CalendarDays size={19} />
                  </span>
                  <div>
                    <span className="registration-saved-label">
                      Cập nhật lần cuối
                    </span>
                    <span className="registration-saved-value">
                      {dateTime(existing.updatedAt) || date(existing.updatedAt)}
                    </span>
                  </div>
                </li>
                {existing.submittedAt && (
                  <li>
                    <span
                      className="registration-saved-icon"
                      aria-hidden="true"
                    >
                      <CheckCircle2 size={19} />
                    </span>
                    <div>
                      <span className="registration-saved-label">
                        Thời điểm nộp hợp lệ
                      </span>
                      <span className="registration-saved-value">
                        {dateTime(existing.submittedAt) ||
                          date(existing.submittedAt)}
                      </span>
                    </div>
                  </li>
                )}
                <li>
                  <span className="registration-saved-icon" aria-hidden="true">
                    <ListChecks size={19} />
                  </span>
                  <div>
                    <span className="registration-saved-label">
                      Thứ tự ưu tiên
                    </span>
                    {existing.preferences.map((id, i) => (
                      <span
                        className="registration-saved-value registration-saved-line"
                        key={id}
                      >
                        <span className="registration-saved-rank">{i + 1}</span>
                        {db.lecturers.find((l) => l.id === id)?.name}
                      </span>
                    ))}
                  </div>
                </li>
              </ul>
            </section>
          )}
          <section
            className="registration-rules"
            aria-labelledby="registration-rules-title"
          >
            <h2 id="registration-rules-title">
              <BookOpen size={24} aria-hidden="true" />
              Nguyên tắc đăng ký
            </h2>
            <ul>
              <li>
                <CheckCircle2 size={22} aria-hidden="true" />
                <span>
                  Mỗi sinh viên chỉ chọn một hướng và thực hiện một đề tài trong
                  mỗi đợt.
                </span>
              </li>
              <li>
                <CheckCircle2 size={22} aria-hidden="true" />
                <span>
                  Chọn tối đa {maxPreferences} giảng viên khác nhau, cùng hướng
                  chuyên môn. Nguyện vọng 1 được xét trước.
                </span>
              </li>
              <li>
                <CheckCircle2 size={22} aria-hidden="true" />
                <span>
                  Lưu nháp chưa phải là nộp. Hãy bấm Nộp đăng ký khi đã xong.
                </span>
              </li>
              <li>
                <CheckCircle2 size={22} aria-hidden="true" />
                <span>
                  Bạn có thể sửa lại khi cổng còn mở. Sau khi Khoa công bố, xem
                  kết quả tại{" "}
                  <Link to="/registration/result">Kết quả phân công</Link>.
                </span>
              </li>
            </ul>
          </section>
        </aside>
      </div>
      <RegistrationProcess steps={processSteps} />
      {confirm && (
        <Confirm
          title="Nộp đăng ký nguyện vọng?"
          description="Kiểm tra Email, SĐT, hướng đồ án và thứ tự ưu tiên. Bạn được sửa đăng ký trong thời gian cổng còn mở."
          onClose={() => setConfirm(false)}
          onConfirm={() => save(true)}
          pending={action.pending}
        />
      )}
    </div>
  );
}

/** Quy trình 4 bước cuối trang: bước xong màu xanh lá, bước hiện tại màu xanh dương. */
function RegistrationProcess({
  steps,
}: {
  steps: { title: string; done: boolean }[];
}) {
  const current = steps.findIndex((step) => !step.done);
  return (
    <section
      className="registration-process"
      aria-labelledby="registration-process-title"
    >
      <div className="registration-process-head">
        <span className="registration-process-icon" aria-hidden="true">
          <Target size={28} />
        </span>
        <div>
          <h2 id="registration-process-title">Quy trình đăng ký</h2>
          <p>{steps.length} bước đơn giản, rõ ràng</p>
        </div>
      </div>
      <ol className="registration-process-steps">
        {steps.map((step, index) => {
          const state = step.done
            ? "done"
            : index === current
              ? "current"
              : "upcoming";
          return (
            <li
              key={step.title}
              className={`is-${state}`}
              aria-current={state === "current" ? "step" : undefined}
            >
              <span className="registration-process-dot" aria-hidden="true">
                {step.done ? <Check size={17} strokeWidth={3} /> : index + 1}
              </span>
              <span className="registration-process-title">{step.title}</span>
              <span className="sr-only">
                {step.done
                  ? " — đã xong"
                  : state === "current"
                    ? " — đang thực hiện"
                    : " — chưa thực hiện"}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Optional text stays discoverable; an existing note is always expanded on load. */
function RegistrationNote({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(!!value);
  useEffect(() => {
    if (value) setExpanded(true);
  }, [value]);
  return (
    <details
      className="registration-note"
      open={expanded}
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>
        Ghi chú thêm <span>(không bắt buộc)</span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}

/** Mobile disclosure keeps the same mounted fields, values and service actions. */
function RegistrationSection({
  title,
  description,
  action,
  children,
  revealError,
  collapseOnMobile = false,
  done = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  revealError: boolean;
  collapseOnMobile?: boolean;
  /** Mục đã điền đủ: hiện dấu tích xanh cạnh tiêu đề trên điện thoại. */
  done?: boolean;
}) {
  const contentId = useId();
  // CSS keeps desktop sections open. Mobile starts compact only when values exist.
  const [expanded, setExpanded] = useState(!collapseOnMobile);
  useEffect(() => {
    if (revealError) setExpanded(true);
  }, [revealError]);
  return (
    <Card
      className={`registration-section ${expanded ? "" : "is-collapsed"}`}
      title={title}
      description={description}
      action={
        <div className="registration-section-controls">
          {action}
          {done && (
            <span
              className="registration-section-done"
              role="img"
              aria-label="Đã điền đủ"
            >
              <CheckCircle2 size={22} aria-hidden="true" />
            </span>
          )}
          <button
            type="button"
            className="registration-section-toggle"
            aria-expanded={expanded}
            aria-controls={contentId}
            aria-label={`${expanded ? "Thu gọn" : "Mở rộng"} ${title}`}
            onClick={() => setExpanded((value) => !value)}
          >
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        </div>
      }
    >
      <div id={contentId}>{children}</div>
    </Card>
  );
}
