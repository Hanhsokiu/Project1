import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Award,
  ClipboardList,
  FileText,
  Upload,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  DataBoundary,
  Empty,
  PageHeader,
  Person,
  date,
  labels,
} from "../../../shared/components/kit";
import type { DemoDb, Role } from "../../../shared/data/types";
import { useWorkspace } from "../../../shared/hooks/use-workspace";
import { StageStepper, type Stage } from "../../../shared/components/stage-stepper";
import { termDisplayLabel } from "../../../shared/data/term-selection";
import { hasEligibleGpa } from "../../../shared/utils/gpa";
import {
  dashboardData,
  type DashboardData,
} from "../services/dashboard-service";
import {
  ChecklistCard,
  NextDeadline,
  NoticeCard,
  RouteButton,
  TodoCard,
  todayVN,
  type Todo,
} from "./dashboard-parts";
import {
  AdminDashboard,
  CommitteeDashboard,
  FacultyDashboard,
  LecturerDashboard,
} from "./staff-dashboards";

/** Mỗi giai đoạn của đồ án gắn với các mốc của đợt theo tên mốc (ưu tiên từ cuối về đầu). */
const STUDENT_STAGES = [
  {
    key: "register",
    title: "Đăng ký hướng & GVHD",
    hint: "Chọn hướng đồ án, xếp thứ tự giảng viên và chờ Khoa phân công.",
    match: /đăng ký|phân công/i,
    to: "/registration",
  },
  {
    key: "proposal",
    title: "Đề tài & đề cương",
    hint: "Thống nhất đề tài với giảng viên, soạn và nộp đề cương.",
    match: /đề cương|đề tài|xét duyệt/i,
    to: "/topic/my",
  },
  {
    key: "guidance",
    title: "Thực hiện & nộp báo cáo",
    hint: "Làm theo nhiệm vụ giảng viên giao và nộp báo cáo hằng tuần.",
    match: /hướng dẫn|báo cáo|nộp|thực hiện/i,
    to: "/guidance/tasks",
  },
  {
    key: "defense",
    title: "Bảo vệ đồ án",
    hint: "Xem lịch bảo vệ, hội đồng và các điều kiện được bảo vệ.",
    match: /bảo vệ|hội đồng|phản biện/i,
    to: "/defense/schedule",
  },
  {
    key: "result",
    title: "Công bố kết quả",
    hint: "Xem điểm thành phần và điểm tổng kết sau khi Khoa công bố.",
    match: /công bố|kết quả|điểm/i,
    to: "/defense/results",
  },
] as const;
type StudentStageKey = (typeof STUDENT_STAGES)[number]["key"];
const STAGE_CLASSIFY_ORDER: StudentStageKey[] = [
  "defense",
  "result",
  "guidance",
  "proposal",
  "register",
];
const STAGE_ICONS: Record<StudentStageKey, ReactNode> = {
  register: <ClipboardList size={20} />,
  proposal: <FileText size={20} />,
  guidance: <Upload size={20} />,
  defense: <Users size={20} />,
  result: <Award size={20} />,
};

function StudentDashboard({ data, db }: { data: DashboardData; db: DemoDb }) {
  const { user } = useWorkspace();
  const student = db.students.find((s) => s.id === user.studentId);
  const registration = data.registrations[0],
    topic = data.topics[0],
    assignment = data.assignments[0];
  const lecturer = db.lecturers.find((l) => l.id === assignment?.lecturerId);
  const submittedProposal = !!topic?.versions.length;
  const directionCount = db.catalogs.filter(
    (c) => c.kind === "direction" && c.active,
  ).length;
  const today = todayVN();
  // Việc nhỏ của riêng sinh viên, dùng cho danh sách "Tiến độ của tôi" và "Việc cần làm".
  const steps = [
    {
      key: "profile",
      title: "Cập nhật email và số điện thoại",
      done: !!student?.email && !!student.phone,
      to: "/profile",
    },
    {
      key: "registration",
      title: "Nộp đăng ký hướng và nguyện vọng",
      done: registration?.status === "SUBMITTED",
      to: "/registration",
    },
    {
      key: "assignment",
      title: "Nhận kết quả giảng viên hướng dẫn",
      done: !!assignment,
      to: "/registration/result",
    },
    {
      key: "topic",
      title: "Thống nhất đề tài với giảng viên",
      done: !!topic?.advisorAgreed,
      to: "/topic/my",
    },
    {
      key: "proposal",
      title: "Nộp đề cương",
      done: submittedProposal,
      to: "/topic/draft",
    },
  ];
  const first = steps.find((s) => !s.done);
  const eligible =
    !!student?.eligible &&
    hasEligibleGpa(
      student.gpa,
      data.term.parameters.passing_gpa_threshold ?? 2,
    );

  // Giai đoạn chung của cả đồ án: làm xong việc của mình hoặc mốc của đợt đã kết thúc.
  const classify = (name: string): StudentStageKey =>
    STAGE_CLASSIFY_ORDER.find(
      (key) => STUDENT_STAGES.find((stage) => stage.key === key)!.match.test(name),
    ) ?? "register";
  const phaseEnded = (key: StudentStageKey) => {
    const phases = data.term.phases.filter((p) => classify(p.name) === key);
    return phases.length > 0 && phases.every((p) => p.end < today);
  };
  const stageDone: Record<StudentStageKey, boolean> = {
    register: !!assignment,
    proposal: !!assignment && submittedProposal && !!topic?.advisorAgreed,
    guidance: false,
    defense: false,
    result: false,
  };
  stageDone.guidance = stageDone.proposal && phaseEnded("guidance");
  stageDone.defense = stageDone.guidance && phaseEnded("defense");
  stageDone.result = stageDone.defense && !!data.term.resultsPublished;
  const currentStage = STUDENT_STAGES.find((stage) => !stageDone[stage.key]);
  const stages: Stage[] = STUDENT_STAGES.map((stage): Stage => ({
    key: stage.key,
    title: stage.title,
    hint: stage.hint,
    icon: STAGE_ICONS[stage.key],
    to: stage.to,
    state: stageDone[stage.key]
      ? "done"
      : stage.key === currentStage?.key
        ? "current"
        : "upcoming",
  }));

  const todo: Todo = !data.students.length
    ? {
        tag: "Cần liên hệ Khoa",
        title: "Bạn chưa thuộc danh sách tham gia đợt này",
        text: "Liên hệ Giáo vụ Khoa để được thêm vào danh sách đợt đồ án.",
        to: "/profile",
        cta: "Xem hồ sơ cá nhân",
      }
    : !eligible
      ? {
          tag: "Cần xử lý",
          title: "Hồ sơ của bạn chưa đủ điều kiện học vụ",
          text: "Kiểm tra lại thông tin cá nhân hoặc liên hệ Giáo vụ Khoa để được hướng dẫn.",
          to: "/profile",
          cta: "Kiểm tra hồ sơ",
        }
      : first?.key === "profile"
        ? {
            tag: "Cần làm ngay",
            title: "Cập nhật email và số điện thoại",
            text: "Khoa và giảng viên dùng thông tin này để liên hệ với bạn. Bạn cần làm bước này trước khi đăng ký.",
            to: "/profile",
            cta: "Cập nhật hồ sơ",
          }
        : first?.key === "registration"
          ? {
              tag: registration ? "Đang lưu nháp" : "Cần làm ngay",
              title: "Đăng ký hướng đồ án và giảng viên hướng dẫn",
              text: registration
                ? "Bạn đã lưu nháp nhưng chưa nộp. Hãy kiểm tra lại rồi bấm Nộp đăng ký."
                : `Chọn 1 trong ${directionCount} hướng đồ án và sắp xếp tối đa 3 giảng viên theo thứ tự bạn mong muốn.`,
              to: "/registration",
              cta: registration ? "Tiếp tục đăng ký" : "Bắt đầu đăng ký",
              deadline: `Hạn đăng ký: ${date(data.term.registrationEnd)}`,
            }
          : first?.key === "assignment"
            ? {
                tag: "Đang chờ Khoa",
                tone: "info",
                title: "Chờ Khoa công bố giảng viên hướng dẫn",
                text: "Bạn đã nộp đăng ký. Kết quả sẽ hiện ở đây ngay sau khi Khoa công bố.",
                to: "/registration/result",
                cta: "Xem kết quả phân công",
              }
            : first?.key === "topic"
              ? {
                  tag: "Cần làm ngay",
                  title: "Thống nhất đề tài với giảng viên hướng dẫn",
                  text: "Liên hệ giảng viên và thống nhất một đề tài đồ án cá nhân.",
                  to: "/topic/my",
                  cta: "Mở đề tài của tôi",
                }
              : first?.key === "proposal"
                ? {
                    tag: "Cần làm ngay",
                    title: "Soạn và nộp đề cương",
                    text: "Điền mục tiêu, phạm vi, công nghệ và kế hoạch theo tuần. Có thể lưu nháp, nộp phiên bản rồi xuất PDF.",
                    to: "/topic/draft",
                    cta: "Soạn đề cương",
                  }
                : currentStage?.key === "defense"
                  ? {
                      tag: "Sắp tới",
                      tone: "info",
                      title: "Chuẩn bị bảo vệ đồ án",
                      text: "Xem lịch bảo vệ, hội đồng và các điều kiện để được bảo vệ.",
                      to: "/defense/schedule",
                      cta: "Xem lịch bảo vệ",
                    }
                  : currentStage?.key === "result"
                    ? {
                        tag: "Sắp tới",
                        tone: "info",
                        title: "Chờ công bố kết quả",
                        text: "Điểm thành phần và điểm tổng kết sẽ hiển thị sau khi Khoa công bố.",
                        to: "/defense/results",
                        cta: "Xem kết quả",
                      }
                    : currentStage
                      ? {
                          tag: "Thường xuyên",
                          tone: "info",
                          title: "Nộp báo cáo tuần cho giảng viên",
                          text: "Xem nhiệm vụ giảng viên giao, nộp báo cáo đúng hạn và đọc nhận xét.",
                          to: "/guidance/tasks",
                          cta: "Mở nhiệm vụ & nộp báo cáo",
                        }
                      : {
                          tag: "Hoàn thành",
                          tone: "success",
                          title: "Bạn đã hoàn thành các giai đoạn của đồ án",
                          text: "Xem lại kết quả chính thức của bạn.",
                          to: "/defense/results",
                          cta: "Xem kết quả",
                        };

  const doneCount = steps.filter((s) => s.done).length;
  const direction = db.catalogs.find((c) => c.id === registration?.directionId);
  return (
    <>
      <StageStepper stages={stages} />
      <div className="ux-dash-grid">
        <div className="ux-dash-main">
          <TodoCard todo={todo} />
          <ChecklistCard
            title="Tiến độ của tôi"
            description={`Đã xong ${doneCount}/${steps.length} việc ở giai đoạn đăng ký và đề cương`}
            items={steps}
          />
          <div className="grid md:grid-cols-3 gap-4">
            <Card title="Giảng viên hướng dẫn">
              {lecturer ? (
                <div className="space-y-3">
                  <Person name={lecturer.name} sub={lecturer.code} />
                  <a
                    className="text-sm text-primary break-all block"
                    href={`mailto:${lecturer.email}`}
                  >
                    {lecturer.email}
                  </a>
                  <p className="muted text-sm">{lecturer.phone}</p>
                </div>
              ) : (
                <div>
                  <p className="font-semibold text-sm">Chưa được phân công</p>
                  <p className="muted text-sm mt-3 leading-6">
                    Thông tin giảng viên sẽ hiện ra sau khi Khoa công bố phân
                    công.
                  </p>
                </div>
              )}
            </Card>
            <Card title="Đề tài tốt nghiệp">
              {topic ? (
                <div>
                  <Badge value={topic.advisorAgreed ? "APPROVED" : "PENDING"}>
                    {topic.advisorAgreed
                      ? "Giảng viên đã đồng ý"
                      : "Chờ giảng viên đồng ý"}
                  </Badge>
                  <p className="font-semibold text-sm mt-3 leading-6">
                    {topic.title}
                  </p>
                  <Link
                    className="text-sm text-primary block mt-3"
                    to="/topic/my"
                  >
                    Xem chi tiết đề tài →
                  </Link>
                </div>
              ) : (
                <p className="muted text-sm leading-6">
                  Sau khi có giảng viên, bạn trao đổi để thống nhất đề tài.
                </p>
              )}
            </Card>
            <Card title="Đề cương">
              <strong className="text-3xl">{topic?.versions.length || 0}</strong>
              <p className="muted text-sm mt-2">phiên bản đã nộp</p>
              <div className="my-4">
                <Badge value={submittedProposal ? "SUBMITTED" : "DRAFT"} />
              </div>
              <Link to="/topic/draft" className="text-sm text-primary">
                Soạn đề cương / xuất PDF →
              </Link>
            </Card>
          </div>
        </div>
        <div className="ux-dash-side">
          <Card title="Thông tin đợt đồ án">
            <dl className="ux-facts">
              <div>
                <dt>Đợt</dt>
                <dd>{termDisplayLabel(data.term)}</dd>
              </div>
              <div>
                <dt>Học kỳ</dt>
                <dd>{data.term.semester}</dd>
              </div>
              <div>
                <dt>Thời gian đăng ký</dt>
                <dd>
                  {date(data.term.registrationStart)} –{" "}
                  {date(data.term.registrationEnd)}
                </dd>
              </div>
              <div>
                <dt>Hướng đồ án</dt>
                <dd>{direction?.name || "Bạn chưa chọn"}</dd>
              </div>
              <div>
                <dt>Học vụ</dt>
                <dd>GPA {student?.gpa ?? "—"} / 4.0</dd>
              </div>
            </dl>
            <Link className="ux-more-link" to="/registration">
              Xem chi tiết đăng ký <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </Card>
          <NoticeCard
            notifications={data.notifications}
            emptyText="Chưa có thông báo. Khi Khoa hoặc giảng viên gửi tin, bạn sẽ thấy ở đây."
          />
          <NextDeadline data={data} />
        </div>
      </div>
    </>
  );
}

export function DashboardContent({ db }: { db: DemoDb }) {
  const { user, termId } = useWorkspace();
  const availableRoles = user.roles;
  const [selectedRole, setSelectedRole] = useState<Role>(
    availableRoles[0] || user.roles[0],
  );
  const role = availableRoles.some((item) => item === selectedRole)
    ? selectedRole
    : availableRoles[0];
  if (!role) return <CommitteeDashboard db={db} />;
  if (!db.terms.some(t => t.id === termId))
    return (
      <>
        <PageHeader
          eyebrow="GPMS · KHÔNG GIAN LÀM VIỆC"
          title="Chưa có đợt đồ án"
          description="Chưa có đợt đồ án trong phạm vi tài khoản đang chọn."
        />
        <Card>
          <Empty
            title={
              user.roles.some((r) => r === "ADMIN" || r === "FACULTY")
                ? "Bắt đầu thiết lập đợt đồ án"
                : "Chưa có đợt để đăng ký"
            }
            description={
              user.roles.some((r) => r === "ADMIN" || r === "FACULTY")
                ? "Tạo kỳ học và đợt, sau đó thiết lập giai đoạn, sinh viên đủ điều kiện và chỉ tiêu giảng viên."
                : "Thông tin đăng ký và phân công sẽ xuất hiện sau khi Khoa thiết lập đợt."
            }
            action={
              user.roles.some((r) => r === "ADMIN" || r === "FACULTY") ? (
                <RouteButton to="/terms">Tạo đợt đồ án</RouteButton>
              ) : undefined
            }
          />
        </Card>
      </>
    );
  const data = dashboardData(db, user, termId, role);
  const student = db.students.find((s) => s.id === user.studentId);
  const lecturer = db.lecturers.find((l) => l.id === user.lecturerId);
  return (
    <>
      <PageHeader
        eyebrow={`GPMS · KHOA CÔNG NGHỆ THÔNG TIN · ${labels[role]}`}
        title={`Xin chào, ${user.name}!`}
        description={
          role === "STUDENT"
            ? `${student?.code || user.username} · ${student?.className || "Hồ sơ sinh viên"} · ${data.term.program}`
            : role === "LECTURER"
              ? `${lecturer?.code || user.username} · ${db.catalogs.find((c) => c.id === lecturer?.departmentId)?.name || "Khoa Công nghệ Thông tin"}`
              : role === "ADMIN"
                ? "Quản lý tài khoản, vai trò và theo dõi hoạt động của hệ thống"
                : role === "COMMITTEE"
                  ? "Theo dõi lịch bảo vệ và thông báo dành cho thành viên hội đồng"
                  : "Tổng quan công tác quản lý đợt, đăng ký và hồ sơ đề tài"
        }
        actions={
          role === "COMMITTEE" ? (
            <RouteButton to="/notifications">Xem thông báo</RouteButton>
          ) : role === "STUDENT" ? (
            <Badge value={data.term.status} />
          ) : undefined
        }
      />
      {availableRoles.length > 1 && (
        <div
          className="role-switcher flex flex-wrap gap-2 mb-6"
          role="group"
          aria-label="Không gian vai trò"
        >
          {availableRoles.map((item) => (
            <Button
              key={item}
              variant="ghost"
              aria-pressed={role === item}
              onClick={() => setSelectedRole(item)}
            >
              {labels[item]}
            </Button>
          ))}
        </div>
      )}
      {role === "ADMIN" ? (
        <AdminDashboard db={db} />
      ) : role === "FACULTY" ? (
        <FacultyDashboard data={data} />
      ) : role === "STUDENT" ? (
        <StudentDashboard db={db} data={data} />
      ) : role === "COMMITTEE" ? (
        <CommitteeDashboard db={db} withHeader={false} />
      ) : (
        <LecturerDashboard db={db} data={data} />
      )}
    </>
  );
}
export default function DashboardPage() {
  return <DataBoundary>{(db) => <DashboardContent db={db} />}</DataBoundary>;
}
