import { Link } from "react-router-dom";
import {
  Award,
  ClipboardList,
  FileCheck2,
  FileText,
  GraduationCap,
  LockKeyhole,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import {
  Badge,
  Card,
  DataTable,
  Empty,
  PageHeader,
  Person,
  date,
} from "../../../shared/components/kit";
import type { DemoDb } from "../../../shared/data/types";
import { useWorkspace } from "../../../shared/hooks/use-workspace";
import {
  LECTURER_FLOW,
  STAFF_FLOW,
} from "../../../shared/components/process-flow";
import {
  StageStepper,
  type Stage,
} from "../../../shared/components/stage-stepper";
import { termDisplayLabel } from "../../../shared/data/term-selection";
import { auditActionLabel } from "../../../shared/utils/audit-action-label";
import type { DashboardData } from "../services/dashboard-service";
import {
  ChecklistCard,
  FactsCard,
  Kpis,
  NextDeadline,
  NoticeCard,
  RouteButton,
  ShortcutsCard,
  TERM_STATUS_TEXT,
  TodoCard,
  todayVN,
  type ChecklistItem,
  type Todo,
} from "./dashboard-parts";

/* ------------------------------------------------------------------ */
/* Giáo vụ Khoa                                                        */
/* ------------------------------------------------------------------ */

type FacultyStageKey =
  | "prepare"
  | "register"
  | "proposal"
  | "guidance"
  | "defense";

function facultyStages(termId: string) {
  return [
    {
      key: "prepare",
      title: STAFF_FLOW[0].title,
      hint: "Thêm sinh viên, chọn giảng viên và chỉ tiêu, lập kế hoạch rồi mở đăng ký.",
      to: `/terms/${termId}`,
      icon: <ClipboardList size={20} />,
    },
    {
      key: "register",
      title: STAFF_FLOW[1].title,
      hint: "Sinh viên đăng ký nguyện vọng, Khoa phân công và công bố giảng viên hướng dẫn.",
      to: "/registration/assignment",
      icon: <Users size={20} />,
    },
    {
      key: "proposal",
      title: STAFF_FLOW[2].title,
      hint: "Giảng viên thống nhất đề tài, sinh viên nộp đề cương, Khoa tổ chức xét duyệt.",
      to: "/topic/reviews",
      icon: <FileText size={20} />,
    },
    {
      key: "guidance",
      title: STAFF_FLOW[3].title,
      hint: "Theo dõi sinh viên thực hiện và nộp báo cáo hằng tuần.",
      to: "/guidance/progress",
      icon: <Upload size={20} />,
    },
    {
      key: "defense",
      title: STAFF_FLOW[4].title,
      hint: "Xét điều kiện, lập hội đồng, xếp lịch, chấm điểm và công bố kết quả.",
      to: "/defense/eligibility",
      icon: <Award size={20} />,
    },
  ] as const satisfies readonly (Omit<Stage, "state"> & {
    key: FacultyStageKey;
  })[];
}

interface FacultyFacts {
  termId: string;
  status: string;
  total: number;
  submitted: number;
  agreed: number;
  proposals: number;
  lecturerCount: number;
  phaseCount: number;
  quotaReady: boolean;
  assignmentPublished: boolean;
  resultsPublished: boolean;
  proposalsReady: boolean;
  registrationEnd: string;
}

/** Việc quan trọng nhất của giáo vụ lúc này, suy ra từ trạng thái thật của đợt. */
function facultyTodo(f: FacultyFacts): Todo {
  const termPage = `/terms/${f.termId}`;
  if (f.status === "CANCELLED")
    return {
      tag: "Đã hủy",
      tone: "danger",
      title: "Đợt đồ án này đã bị hủy",
      text: "Dữ liệu vẫn được giữ để tra cứu. Chọn đợt khác ở ô “Đợt đồ án” phía trên hoặc tạo đợt mới.",
      to: "/terms",
      cta: "Xem các đợt đồ án",
    };
  if (f.status === "DRAFT") {
    if (!f.total)
      return {
        tag: "Cần làm ngay",
        title: "Thêm sinh viên vào đợt",
        text: "Đợt này chưa có sinh viên nào. Chọn các sinh viên đủ điều kiện từ danh mục để đưa vào đợt.",
        to: `${termPage}/roster`,
        cta: "Thêm sinh viên",
      };
    if (!f.lecturerCount)
      return {
        tag: "Cần làm ngay",
        title: "Chọn giảng viên và chỉ tiêu hướng dẫn",
        text: "Chọn các giảng viên tham gia và số sinh viên tối đa mỗi người được nhận. Hệ thống dựa vào đây để phân công.",
        to: `${termPage}/roster?tab=lecturers`,
        cta: "Chọn giảng viên",
      };
    if (!f.phaseCount)
      return {
        tag: "Cần làm ngay",
        title: "Thiết lập kế hoạch các giai đoạn",
        text: "Đặt thời gian cho từng giai đoạn của đợt: đăng ký, phân công, đề cương, thực hiện, bảo vệ.",
        to: `${termPage}/phases`,
        cta: "Thiết lập kế hoạch",
      };
    return {
      tag: "Sẵn sàng",
      tone: "success",
      title: "Mở đăng ký cho sinh viên",
      text: "Thông tin đợt đã đủ. Vào trang điều khiển đợt, kiểm tra lần cuối rồi bấm “Mở đăng ký”.",
      to: termPage,
      cta: "Mở trang điều khiển đợt",
    };
  }
  if (f.status === "OPEN_REGISTRATION")
    return {
      tag: "Đang diễn ra",
      tone: "info",
      title: "Sinh viên đang đăng ký nguyện vọng",
      text: `${f.submitted}/${f.total} sinh viên đã nộp đăng ký. Khi hết hạn, vào trang điều khiển đợt và bấm “Đóng đăng ký”.`,
      to: "/registration/list",
      cta: "Xem danh sách đăng ký",
      deadline: `Hạn đăng ký: ${date(f.registrationEnd)}`,
    };
  if (f.status === "CLOSED_REGISTRATION") {
    if (f.assignmentPublished)
      return {
        tag: "Cần làm ngay",
        title: "Chuyển đợt sang giai đoạn thực hiện",
        text: "Phân công đã được công bố. Vào trang điều khiển đợt và bấm “Đang thực hiện” để sinh viên và giảng viên bắt đầu làm đồ án.",
        to: termPage,
        cta: "Mở trang điều khiển đợt",
      };
    if (!f.quotaReady)
      return {
        tag: "Cần làm ngay",
        title: "Tính và chốt chỉ tiêu hướng dẫn",
        text: "Chỉ tiêu chưa được chốt hoặc đã thay đổi nên chưa thể phân công. Hãy tính và chốt chỉ tiêu trước.",
        to: `${termPage}/roster?tab=lecturers`,
        cta: "Chốt chỉ tiêu",
      };
    return {
      tag: "Cần làm ngay",
      title: "Phân công giảng viên hướng dẫn",
      text: "Xem trước phương án phân công, điều chỉnh nếu cần rồi bấm “Chốt & công bố” để sinh viên biết giảng viên của mình.",
      to: "/registration/assignment",
      cta: "Mở trang phân công",
    };
  }
  if (f.status === "IN_PROGRESS") {
    if (!f.proposalsReady)
      return {
        tag: "Đang diễn ra",
        tone: "info",
        title: "Theo dõi đề tài và đề cương",
        text: `${f.agreed}/${f.total} đề tài đã được giảng viên thống nhất, ${f.proposals}/${f.total} sinh viên đã nộp đề cương. Lập nhóm duyệt và phân công xét duyệt đề cương.`,
        to: "/topic/reviews",
        cta: "Phân công & xét duyệt đề cương",
      };
    return {
      tag: "Đang diễn ra",
      tone: "info",
      title: "Theo dõi tiến độ hướng dẫn",
      text: "Đề tài và đề cương đã đầy đủ. Theo dõi sinh viên nộp báo cáo tuần; khi kết thúc giai đoạn hướng dẫn, vào trang điều khiển đợt và bấm “Chuyển sang bảo vệ”.",
      to: "/guidance/progress",
      cta: "Xem tiến độ hướng dẫn",
    };
  }
  if (f.status === "DEFENDING") {
    if (f.resultsPublished)
      return {
        tag: "Đã công bố",
        tone: "success",
        title: "Kết quả bảo vệ đã được công bố",
        text: "Bạn có thể xem lại kết quả bảo vệ của cả đợt.",
        to: "/defense/results",
        cta: "Xem kết quả",
      };
    return {
      tag: "Đang diễn ra",
      tone: "info",
      title: "Tổ chức bảo vệ và chấm điểm",
      text: "Làm lần lượt: xét điều kiện bảo vệ, lập hội đồng, phân công phản biện, xếp lịch, nhập điểm rồi công bố kết quả.",
      to: "/defense/eligibility",
      cta: "Xét điều kiện bảo vệ",
    };
  }
  return {
    tag: "Hoàn thành",
    tone: "success",
    title: "Đợt đồ án đã hoàn thành",
    text: "Bạn có thể xem lại kết quả bảo vệ của cả đợt.",
    to: "/defense/results",
    cta: "Xem kết quả",
  };
}

export function FacultyDashboard({ data }: { data: DashboardData }) {
  const { term, students, assignments, topics, registrations } = data;
  const total = students.length;
  const submitted = registrations.filter(
    (r) => r.status === "SUBMITTED",
  ).length;
  const published = term.assignmentPublished
    ? assignments.filter((a) => a.published).length
    : 0;
  const agreed = topics.filter((t) => t.advisorAgreed).length;
  const proposals = topics.filter((t) => t.versions.length > 0).length;
  const quotaTotal = term.lecturers.reduce((sum, l) => sum + l.quota, 0);
  const lecturerCount = term.lecturers.filter((l) => l.quota > 0).length;
  const status = term.status;
  const cancelled = status === "CANCELLED";
  const opened = status !== "DRAFT" && !cancelled;
  const afterGuidance = status === "DEFENDING" || status === "COMPLETED";
  const proposalsReady =
    total > 0 &&
    topics.length >= total &&
    topics.every((t) => t.advisorAgreed && t.versions.length > 0);

  // Giai đoạn nào đã xong do trạng thái thật của đợt quyết định, không đoán theo ngày.
  const stageDone: Record<FacultyStageKey, boolean> = {
    prepare: opened,
    register: opened && term.assignmentPublished,
    proposal:
      opened &&
      term.assignmentPublished &&
      (proposalsReady || afterGuidance),
    guidance: opened && term.assignmentPublished && afterGuidance,
    defense: status === "COMPLETED" && term.resultsPublished,
  };
  const definitions = facultyStages(term.id);
  const currentKey = cancelled
    ? undefined
    : definitions.find((stage) => !stageDone[stage.key])?.key;
  const stages: Stage[] = definitions.map(
    (stage): Stage => ({
      key: stage.key,
      title: stage.title,
      hint: stage.hint,
      icon: stage.icon,
      to: stage.to,
      state: stageDone[stage.key]
        ? "done"
        : stage.key === currentKey
          ? "current"
          : "upcoming",
    }),
  );

  const todo = facultyTodo({
    termId: term.id,
    status,
    total,
    submitted,
    agreed,
    proposals,
    lecturerCount,
    phaseCount: term.phases.length,
    quotaReady: term.quotaReady !== false,
    assignmentPublished: term.assignmentPublished,
    resultsPublished: term.resultsPublished,
    proposalsReady,
    registrationEnd: term.registrationEnd,
  });

  const items: ChecklistItem[] = [
    {
      key: "students",
      title: "Thêm sinh viên vào đợt",
      detail: `${total} sinh viên trong danh sách`,
      done: total > 0,
      to: `/terms/${term.id}/roster`,
    },
    {
      key: "lecturers",
      title: "Chọn giảng viên và chỉ tiêu hướng dẫn",
      detail: `${lecturerCount} giảng viên · ${quotaTotal} chỉ tiêu${
        total > quotaTotal ? ` (chưa đủ cho ${total} sinh viên)` : ""
      }`,
      done: lecturerCount > 0,
      to: `/terms/${term.id}/roster?tab=lecturers`,
    },
    {
      key: "phases",
      title: "Lập kế hoạch các giai đoạn",
      detail: `${term.phases.length} giai đoạn đã lập`,
      done: term.phases.length > 0,
      to: `/terms/${term.id}/phases`,
    },
    {
      key: "open",
      title: "Mở đăng ký cho sinh viên",
      detail: TERM_STATUS_TEXT[status] ?? status,
      done: opened,
      to: `/terms/${term.id}`,
    },
    {
      key: "registrations",
      title: "Sinh viên nộp đăng ký nguyện vọng",
      detail: `${submitted}/${total} sinh viên đã nộp`,
      done: total > 0 && submitted >= total,
      to: "/registration/list",
    },
    {
      key: "assignment",
      title: "Phân công và công bố giảng viên hướng dẫn",
      detail: `${published}/${total} sinh viên đã có giảng viên`,
      done: term.assignmentPublished,
      to: "/registration/assignment",
    },
    {
      key: "topics",
      title: "Giảng viên thống nhất đề tài với sinh viên",
      detail: `${agreed}/${total} đề tài đã thống nhất`,
      done: total > 0 && agreed >= total,
      to: "/topic/overview",
    },
    {
      key: "proposals",
      title: "Sinh viên nộp đề cương",
      detail: `${proposals}/${total} sinh viên đã nộp`,
      done: total > 0 && proposals >= total,
      to: "/topic/proposal",
    },
  ];
  const doneCount = items.filter((item) => item.done).length;

  return (
    <>
      <section
        className="dashboard-overview ux-term-banner"
        aria-labelledby="ux-term-title"
      >
        <div className="ux-term-head">
          <div>
            <p className="eyebrow">ĐỢT ĐỒ ÁN ĐANG LÀM VIỆC · {term.code}</p>
            <h2 id="ux-term-title">{term.name}</h2>
            <p className="ux-term-sub">
              {term.program} · {term.semester} · {date(term.start)} –{" "}
              {date(term.end)}
            </p>
            <p className="ux-term-status">
              {TERM_STATUS_TEXT[status] ?? status}
            </p>
          </div>
          <RouteButton to={`/terms/${term.id}`} secondary>
            Xem chi tiết và điều khiển đợt
          </RouteButton>
        </div>
        <Kpis
          label="Số liệu nhanh của đợt"
          items={[
            {
              label: "Sinh viên trong đợt",
              value: total,
              to: `/terms/${term.id}/roster`,
            },
            {
              label: "Đã nộp đăng ký",
              value: submitted,
              sub: `trên ${total} sinh viên`,
              to: "/registration/list",
            },
            {
              label: "Đã có giảng viên",
              value: published,
              sub: `trên ${total} sinh viên`,
              to: "/registration/assignment",
            },
            {
              label: "Đã nộp đề cương",
              value: proposals,
              sub: `trên ${total} sinh viên`,
              to: "/topic/proposal",
            },
          ]}
        />
      </section>
      <StageStepper stages={stages} label="Các giai đoạn của đợt đồ án" />
      <div className="ux-dash-grid">
        <div className="ux-dash-main">
          <TodoCard todo={todo} />
          <ChecklistCard
            title="Tiến độ của đợt"
            description={`Đã xong ${doneCount}/${items.length} bước. Bấm vào một dòng để mở đúng trang xử lý.`}
            items={items}
          />
          <ShortcutsCard
            items={[
              {
                title: "Quản lý sinh viên",
                text: "Danh sách học vụ, liên hệ và điều kiện tham gia.",
                to: "/catalog/students",
                icon: <GraduationCap size={20} />,
              },
              {
                title: "Quản lý giảng viên",
                text: "Hướng chuyên môn, danh sách tham gia và chỉ tiêu.",
                to: "/catalog/lecturers",
                icon: <Users size={20} />,
              },
              {
                title: "Đề tài và đề cương",
                text: "Theo dõi hồ sơ từng sinh viên và biểu mẫu PDF.",
                to: "/topic/overview",
                icon: <FileCheck2 size={20} />,
              },
            ]}
          />
        </div>
        <div className="ux-dash-side">
          <FactsCard
            title="Thông tin đợt đồ án"
            facts={[
              { label: "Đợt", value: termDisplayLabel(term) },
              { label: "Hệ đào tạo", value: term.program },
              {
                label: "Thời gian đăng ký",
                value: `${date(term.registrationStart)} – ${date(term.registrationEnd)}`,
              },
              {
                label: "Chỉ tiêu",
                value: `${quotaTotal} sinh viên (${lecturerCount} giảng viên)`,
              },
              {
                label: "Phân công",
                value: term.assignmentPublished ? "Đã công bố" : "Chưa công bố",
              },
            ]}
            link={{ to: `/terms/${term.id}`, label: "Chi tiết đợt" }}
          />
          <NoticeCard
            notifications={data.notifications}
            emptyText="Chưa có thông báo. Khi sinh viên hoặc giảng viên gửi tin, bạn sẽ thấy ở đây."
          />
          <NextDeadline data={data} />
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Giảng viên                                                          */
/* ------------------------------------------------------------------ */

type LecturerStageKey = "receive" | "proposal" | "guidance" | "defense";

const LECTURER_STAGES = [
  {
    key: "receive",
    title: LECTURER_FLOW[0].title,
    hint: "Xem danh sách sinh viên được giao sau khi Khoa công bố phân công.",
    to: "/registration/result",
    icon: <Users size={20} />,
  },
  {
    key: "proposal",
    title: LECTURER_FLOW[1].title,
    hint: "Thống nhất đề tài với từng sinh viên và theo dõi việc nộp đề cương.",
    to: "/topic/my",
    icon: <FileText size={20} />,
  },
  {
    key: "guidance",
    title: LECTURER_FLOW[2].title,
    hint: "Giao nhiệm vụ, nhận báo cáo tuần và gửi nhận xét cho sinh viên.",
    to: "/guidance/tasks",
    icon: <ClipboardList size={20} />,
  },
  {
    key: "defense",
    title: LECTURER_FLOW[3].title,
    hint: "Xem lịch bảo vệ, chấm điểm khi được phân công và xem kết quả.",
    to: "/defense/schedule",
    icon: <Award size={20} />,
  },
] as const satisfies readonly (Omit<Stage, "state"> & {
  key: LecturerStageKey;
})[];

export function LecturerDashboard({
  data,
  db,
}: {
  data: DashboardData;
  db: DemoDb;
}) {
  const { setStudentId } = useWorkspace();
  const { term, students, topics, lecturer, quota } = data;
  const department = db.catalogs.find((c) => c.id === lecturer?.departmentId);
  const total = students.length;
  const topicOf = (studentId: string) =>
    topics.find((t) => t.studentId === studentId);
  const agreed = students.filter((s) => topicOf(s.id)?.advisorAgreed).length;
  const proposals = students.filter(
    (s) => (topicOf(s.id)?.versions.length ?? 0) > 0,
  ).length;
  const waiting = total - agreed;
  const status = term.status;
  const afterGuidance = status === "DEFENDING" || status === "COMPLETED";
  const received = term.assignmentPublished && total > 0;
  const proposalsReady = received && agreed >= total && proposals >= total;

  const stageDone: Record<LecturerStageKey, boolean> = {
    receive: received,
    proposal: received && (proposalsReady || afterGuidance),
    guidance: received && afterGuidance,
    defense: received && afterGuidance && term.resultsPublished,
  };
  const currentKey = LECTURER_STAGES.find((stage) => !stageDone[stage.key])
    ?.key;
  const stages: Stage[] = LECTURER_STAGES.map(
    (stage): Stage => ({
      key: stage.key,
      title: stage.title,
      hint: stage.hint,
      icon: stage.icon,
      to: stage.to,
      state: stageDone[stage.key]
        ? "done"
        : stage.key === currentKey
          ? "current"
          : "upcoming",
    }),
  );

  const todo: Todo = !term.assignmentPublished
    ? {
        tag: "Đang chờ Khoa",
        tone: "info",
        title: "Chờ Khoa công bố phân công",
        text: `Khi Khoa công bố, danh sách sinh viên của bạn sẽ hiện ở đây. Chỉ tiêu của bạn trong đợt này là ${quota} sinh viên.`,
        to: "/registration/result",
        cta: "Xem kết quả phân công",
      }
    : !total
      ? {
          tag: "Thông tin",
          tone: "info",
          title: "Bạn chưa có sinh viên hướng dẫn trong đợt này",
          text: "Khoa đã công bố phân công nhưng chưa giao sinh viên nào cho bạn. Liên hệ Giáo vụ Khoa nếu bạn cần kiểm tra lại.",
          to: "/registration/result",
          cta: "Xem kết quả phân công",
        }
      : status === "COMPLETED" || term.resultsPublished
        ? {
            tag: "Hoàn thành",
            tone: "success",
            title: "Kết quả bảo vệ đã được công bố",
            text: "Xem điểm của các sinh viên bạn hướng dẫn.",
            to: "/defense/results",
            cta: "Xem kết quả",
          }
        : status === "DEFENDING"
          ? {
              tag: "Sắp tới",
              tone: "info",
              title: "Chuẩn bị bảo vệ đồ án",
              text: "Xem lịch bảo vệ và các hội đồng bạn tham gia. Nếu được phân công phản biện hoặc chấm điểm, bạn nhập điểm trong mục Bảo vệ & chấm điểm.",
              to: "/defense/schedule",
              cta: "Xem lịch bảo vệ",
            }
          : waiting > 0
            ? {
                tag: "Cần làm ngay",
                title: `Thống nhất đề tài với ${waiting} sinh viên`,
                text: "Liên hệ sinh viên, trao đổi và thống nhất một đề tài đồ án cá nhân, rồi bấm “Thống nhất đề tài”.",
                to: "/topic/my",
                cta: "Mở danh sách đề tài",
              }
            : proposals < total
              ? {
                  tag: "Cần theo dõi",
                  tone: "info",
                  title: `Còn ${total - proposals} sinh viên chưa nộp đề cương`,
                  text: "Nhắc sinh viên soạn và nộp đề cương đúng hạn. Bạn xem được đề cương đã nộp trong mục Đề cương sinh viên.",
                  to: "/topic/proposal",
                  cta: "Xem đề cương sinh viên",
                }
              : {
                  tag: "Thường xuyên",
                  tone: "info",
                  title: "Giao nhiệm vụ và nhận xét báo cáo tuần",
                  text: "Giao việc cho sinh viên, đọc báo cáo họ nộp và gửi nhận xét để họ chỉnh sửa kịp thời.",
                  to: "/guidance/tasks",
                  cta: "Mở nhiệm vụ sinh viên",
                };

  const items: ChecklistItem[] = [
    {
      key: "receive",
      title: "Nhận danh sách sinh viên được phân công",
      detail: `${total} sinh viên · chỉ tiêu ${quota}`,
      done: received,
      to: "/registration/result",
    },
    {
      key: "topics",
      title: "Thống nhất đề tài với từng sinh viên",
      detail: `${agreed}/${total} đề tài đã thống nhất`,
      done: total > 0 && agreed >= total,
      to: "/topic/my",
    },
    {
      key: "proposals",
      title: "Sinh viên nộp đề cương",
      detail: `${proposals}/${total} sinh viên đã nộp`,
      done: total > 0 && proposals >= total,
      to: "/topic/proposal",
    },
    {
      key: "guidance",
      title: "Giao nhiệm vụ và nhận xét báo cáo tuần",
      detail: "Việc làm đều đặn trong suốt giai đoạn hướng dẫn",
      done: false,
      stateText: "Thường xuyên",
      to: "/guidance/tasks",
    },
  ];
  const doneCount = items.filter((item) => item.done).length;
  const directionNames =
    lecturer?.directionIds
      .map((id) => db.catalogs.find((c) => c.id === id)?.name || id)
      .join(", ") || "Chưa cập nhật";

  return (
    <>
      <StageStepper stages={stages} label="Các việc của giảng viên hướng dẫn" />
      <div className="ux-dash-grid">
        <div className="ux-dash-main">
          <TodoCard todo={todo} />
          <ChecklistCard
            title="Việc của tôi trong đợt"
            description={`Đã xong ${doneCount}/${items.length} việc. Bấm vào một dòng để mở đúng trang xử lý.`}
            items={items}
          />
          <Card
            title="Sinh viên tôi hướng dẫn"
            description="Chỉ hiển thị sinh viên trong phân công đã được Khoa công bố."
            action={<Badge>{total} sinh viên</Badge>}
          >
            <DataTable
              rows={students}
              label="Sinh viên tôi hướng dẫn"
              searchText={(s) => `${s.code} ${s.name}`}
              emptyTitle="Chưa có sinh viên được phân công"
              columns={[
                {
                  key: "student",
                  title: "Sinh viên",
                  render: (s) => <Person name={s.name} sub={s.code} />,
                },
                {
                  key: "contact",
                  title: "Liên hệ",
                  render: (s) => (
                    <div className="text-xs space-y-1">
                      <a className="text-primary" href={`mailto:${s.email}`}>
                        {s.email}
                      </a>
                      <p>{s.phone}</p>
                    </div>
                  ),
                },
                {
                  key: "topic",
                  title: "Đề tài",
                  render: (s) => {
                    const t = topicOf(s.id);
                    return (
                      <div>
                        <p className="text-sm max-w-xs line-clamp-2">
                          {t?.title || "Chưa có đề tài"}
                        </p>
                        <div className="mt-1">
                          <Badge
                            value={t?.advisorAgreed ? "APPROVED" : "PENDING"}
                          >
                            {t?.advisorAgreed
                              ? "Đã thống nhất"
                              : "Chờ trao đổi"}
                          </Badge>
                        </div>
                      </div>
                    );
                  },
                },
                {
                  key: "proposal",
                  title: "Đề cương",
                  render: (s) => {
                    const count = topicOf(s.id)?.versions.length ?? 0;
                    return (
                      <Badge value={count ? "SUBMITTED" : "PENDING"}>
                        {count ? `Đã nộp (${count})` : "Chưa nộp"}
                      </Badge>
                    );
                  },
                },
                {
                  key: "action",
                  title: "Thao tác",
                  render: (s) => (
                    <RouteButton
                      to="/topic/my"
                      secondary
                      onClick={() => setStudentId(s.id)}
                    >
                      Mở đề tài
                    </RouteButton>
                  ),
                },
              ]}
            />
          </Card>
        </div>
        <div className="ux-dash-side">
          <FactsCard
            title="Thông tin của tôi"
            facts={[
              { label: "Đợt", value: termDisplayLabel(term) },
              {
                label: "Trạng thái đợt",
                value: TERM_STATUS_TEXT[status] ?? status,
              },
              {
                label: "Giảng viên",
                value: lecturer
                  ? `${lecturer.name} (${lecturer.code})`
                  : "Chưa có hồ sơ giảng viên",
              },
              { label: "Bộ môn", value: department?.name || "Chưa cập nhật" },
              {
                label: "Chỉ tiêu",
                value: `${total}/${quota} sinh viên`,
              },
              { label: "Hướng nghiên cứu", value: directionNames },
            ]}
            link={{ to: "/catalog/lecturers", label: "Xem hồ sơ giảng viên" }}
          />
          <NoticeCard
            notifications={data.notifications}
            emptyText="Chưa có thông báo. Khi Khoa hoặc sinh viên gửi tin, bạn sẽ thấy ở đây."
          />
          <NextDeadline data={data} />
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Quản trị hệ thống                                                   */
/* ------------------------------------------------------------------ */

export function AdminDashboard({ db }: { db: DemoDb }) {
  const locked = db.accounts.filter((a) => a.locked).length;
  const mustChange = db.accounts.filter((a) => a.mustChangePassword).length;
  // Trang chủ chỉ tải 100 thao tác mới nhất (toàn bộ nhật ký nằm ở trang Nhật ký).
  const today = todayVN();
  const recent = db.audits.filter(
    (entry) =>
      new Date(entry.at).toLocaleDateString("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
      }) === today,
  ).length;
  const todo: Todo =
    locked || mustChange
      ? {
          tag: "Cần xem",
          title: "Có tài khoản cần xử lý",
          text: `${locked} tài khoản đang bị khóa, ${mustChange} tài khoản cần đổi mật khẩu. Mở danh sách để mở khóa hoặc đặt lại mật khẩu khi cần.`,
          to: "/admin/accounts",
          cta: "Quản lý tài khoản",
        }
      : {
          tag: "Ổn định",
          tone: "success",
          title: "Không có tài khoản nào cần xử lý",
          text: "Mọi tài khoản đang hoạt động bình thường. Bạn có thể tạo tài khoản mới hoặc xem lại nhật ký hoạt động.",
          to: "/admin/accounts",
          cta: "Quản lý tài khoản",
        };
  return (
    <div className="ux-dash-grid">
      <div className="ux-dash-main">
        <TodoCard todo={todo} />
        <Card
          title="Tổng quan hệ thống"
          description="Bấm vào một ô để mở đúng trang quản lý."
        >
          <Kpis
            label="Số liệu hệ thống"
            items={[
              {
                label: "Tổng tài khoản",
                value: db.accounts.length,
                to: "/admin/accounts",
              },
              {
                label: "Tài khoản bị khóa",
                value: locked,
                to: "/admin/accounts",
              },
              {
                label: "Cần đổi mật khẩu",
                value: mustChange,
                to: "/admin/accounts",
              },
              {
                label: "Thao tác hôm nay",
                value: recent >= 100 ? "100+" : recent,
                to: "/admin/audit-logs",
              },
            ]}
          />
        </Card>
        <Card
          title="Hoạt động gần đây"
          description="20 thao tác mới nhất trên hệ thống."
          action={
            <Link className="ux-more-link" to="/admin/audit-logs">
              Xem toàn bộ nhật ký
            </Link>
          }
        >
          <DataTable
            rows={db.audits.slice(0, 20).map((entry) => ({
              ...entry,
              action: auditActionLabel(entry.action),
            }))}
            searchText={(a) => `${a.actor} ${a.action} ${a.detail}`}
            columns={[
              {
                key: "at",
                title: "Thời gian",
                render: (a) =>
                  new Date(a.at).toLocaleString("vi-VN", {
                    timeZone: "Asia/Ho_Chi_Minh",
                  }),
              },
              {
                key: "actor",
                title: "Người thực hiện",
                render: (a) => a.actor,
              },
              {
                key: "action",
                title: "Thao tác",
                render: (a) => <strong>{a.action}</strong>,
              },
              {
                key: "detail",
                title: "Nội dung",
                render: (a) => <p className="max-w-sm text-sm">{a.detail}</p>,
              },
            ]}
          />
        </Card>
      </div>
      <div className="ux-dash-side">
        <ShortcutsCard
          title="Lối tắt quản trị"
          items={[
            {
              title: "Tài khoản và đăng nhập",
              text: "Tạo tài khoản, khóa/mở và đặt lại mật khẩu.",
              to: "/admin/accounts",
              icon: <Users size={20} />,
            },
            {
              title: "Vai trò và quyền",
              text: "Kiểm tra quyền của từng vai trò trong hệ thống.",
              to: "/admin/roles",
              icon: <ShieldCheck size={20} />,
            },
            {
              title: "Nhật ký hoạt động",
              text: "Tra cứu người thực hiện, thao tác và thời gian.",
              to: "/admin/audit-logs",
              icon: <LockKeyhole size={20} />,
            },
          ]}
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Thành viên Hội đồng                                                 */
/* ------------------------------------------------------------------ */

export function CommitteeDashboard({
  db,
  withHeader = true,
}: {
  db: DemoDb;
  withHeader?: boolean;
}) {
  const { user, termId } = useWorkspace();
  const committees = db.committees.filter(
    (c) =>
      c.termId === termId &&
      c.members.some((member) => member.lecturerId === user.lecturerId),
  );
  const sessions = db.defenses.filter(
    (d) =>
      d.termId === termId &&
      d.schedulePublished !== false &&
      committees.some((c) => c.id === d.committeeId),
  );
  const notifications = db.notifications.filter((n) => n.userId === user.id);
  const today = todayVN();
  const next = [...sessions]
    .filter((d) => d.date >= today)
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))[0];
  const nextCommittee = committees.find((c) => c.id === next?.committeeId);
  const todo: Todo = next
    ? {
        tag: "Sắp tới",
        tone: "info",
        title: `Buổi bảo vệ tiếp theo: ${date(next.date)}, ${next.start} – ${next.end}`,
        text: `${nextCommittee?.name ?? "Hội đồng của bạn"} · ${next.room || "Chưa có phòng"}. Lịch có thể được Khoa cập nhật, hãy xem thông báo để biết thay đổi mới nhất.`,
        to: "/notifications",
        cta: "Xem thông báo",
      }
    : sessions.length
      ? {
          tag: "Hoàn thành",
          tone: "success",
          title: "Các buổi bảo vệ của bạn đã diễn ra",
          text: "Bạn có thể xem lại lịch bên dưới hoặc theo dõi thông báo mới từ Khoa.",
          to: "/notifications",
          cta: "Xem thông báo",
        }
      : {
          tag: "Đang chờ Khoa",
          tone: "info",
          title: "Chưa có lịch bảo vệ được công bố",
          text: "Lịch và hồ sơ sẽ xuất hiện khi Khoa công bố phân công hội đồng. Bạn có thể xem thông báo để theo dõi cập nhật.",
          to: "/notifications",
          cta: "Xem thông báo",
        };
  return (
    <>
      {withHeader && (
        <PageHeader
          title="Không gian hội đồng"
          description="Theo dõi lịch bảo vệ đã công bố và thông báo dành cho bạn."
          actions={<RouteButton to="/notifications">Xem thông báo</RouteButton>}
        />
      )}
      <div className="ux-dash-grid">
        <div className="ux-dash-main">
          <TodoCard todo={todo} />
          <Card
            title="Lịch bảo vệ của bạn"
            description="Chỉ hiển thị lịch đã công bố trong các hội đồng bạn tham gia."
          >
            {sessions.length ? (
              <DataTable
                rows={sessions}
                label="Lịch bảo vệ của hội đồng"
                searchText={(d) =>
                  `${d.date} ${d.room} ${db.students.find((s) => s.id === d.studentId)?.name || ""}`
                }
                columns={[
                  {
                    key: "time",
                    title: "Thời gian",
                    sortValue: (d) => `${d.date} ${d.start}`,
                    render: (d) => (
                      <>
                        <strong>{date(d.date)}</strong>
                        <p>
                          {d.start} – {d.end}
                        </p>
                      </>
                    ),
                  },
                  {
                    key: "student",
                    title: "Sinh viên",
                    render: (d) =>
                      db.students.find((s) => s.id === d.studentId)?.name ||
                      "Hồ sơ theo phân công",
                  },
                  {
                    key: "committee",
                    title: "Hội đồng / Phòng",
                    render: (d) => (
                      <>
                        <strong>
                          {committees.find((c) => c.id === d.committeeId)?.name}
                        </strong>
                        <p>{d.room || "Chưa có phòng"}</p>
                      </>
                    ),
                  },
                ]}
              />
            ) : (
              <Empty
                title="Chưa có lịch bảo vệ được công bố"
                description="Lịch và hồ sơ sẽ xuất hiện khi Khoa công bố phân công hội đồng. Bạn có thể kiểm tra thông báo để theo dõi cập nhật."
              />
            )}
          </Card>
        </div>
        <div className="ux-dash-side">
          <NoticeCard
            notifications={notifications}
            emptyText="Chưa có thông báo. Các cập nhật dành cho hội đồng sẽ xuất hiện tại đây."
          />
        </div>
      </div>
    </>
  );
}
