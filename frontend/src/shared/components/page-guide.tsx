import { useEffect, useState } from "react";
import { HelpCircle } from "lucide-react";

/**
 * Khung "Hướng dẫn nhanh" hiện ở đầu mỗi trang để người mới biết:
 * trang này dùng làm gì và cần làm gì tiếp theo.
 * Chỉ là nội dung hiển thị – không đọc/ghi dữ liệu, không gọi API.
 */
type Audience = "student" | "lecturer" | "staff";
interface Guide {
  what: string;
  steps: string[];
  tip?: string;
}
type GuideSet = Partial<Record<Audience | "all", Guide>>;

const GUIDES: Record<string, GuideSet> = {
  "/registration/result": {
    student: {
      what: "Xem Khoa đã phân công giảng viên hướng dẫn (GVHD) nào cho bạn.",
      steps: [
        "Đọc tên GVHD và hướng đề tài được phân công.",
        "Liên hệ GVHD qua email/SĐT hiển thị để hẹn buổi gặp đầu tiên.",
        "Sang mục “Đề tài & đề cương” để thống nhất đề tài với GVHD.",
      ],
      tip: "Nếu chưa thấy kết quả, Khoa chưa công bố phân công – bạn không cần làm gì thêm.",
    },
    lecturer: {
      what: "Xem danh sách sinh viên đã được phân công cho bạn hướng dẫn.",
      steps: [
        "Kiểm tra danh sách và liên hệ từng sinh viên.",
        "Thống nhất đề tài với sinh viên ở mục “Thống nhất đề tài”.",
      ],
    },
  },
  "/topic/my": {
    student: {
      what: "Theo dõi đề tài của bạn và việc GVHD đã đồng ý đề tài hay chưa.",
      steps: [
        "Gặp GVHD để thống nhất tên đề tài.",
        "Chờ GVHD xác nhận đồng ý đề tài trên hệ thống.",
        "Khi đã được đồng ý, bấm sang bước Soạn đề cương.",
      ],
      tip: "Chưa có GVHD xác nhận thì chưa thể nộp đề cương.",
    },
    lecturer: {
      what: "Xác nhận đề tài đã thống nhất với từng sinh viên bạn hướng dẫn.",
      steps: [
        "Chọn sinh viên cần xử lý.",
        "Kiểm tra tên đề tài và xác nhận đồng ý (hoặc yêu cầu sinh viên sửa).",
      ],
    },
  },
  "/topic/draft": {
    student: {
      what: "Soạn nội dung đề cương đồ án để nộp cho GVHD và Hội đồng xét duyệt.",
      steps: [
        "Điền lần lượt các mục của đề cương, bấm lưu nháp thường xuyên.",
        "Kiểm tra lại các mục còn trống trước khi nộp.",
        "Bấm nộp đề cương khi đã hoàn chỉnh.",
      ],
      tip: "Bản nháp chưa nộp thì chưa ai xét duyệt – nhớ bấm nộp.",
    },
  },
  "/topic/proposal": {
    student: {
      what: "Xem các phiên bản đề cương bạn đã nộp và trạng thái xét duyệt.",
      steps: [
        "Mở phiên bản mới nhất để xem nhận xét.",
        "Nếu cần chỉnh sửa, sửa theo nhận xét rồi nộp lại.",
      ],
    },
    lecturer: {
      what: "Xem đề cương của sinh viên bạn hướng dẫn.",
      steps: ["Mở đề cương cần xem.", "Góp ý với sinh viên trực tiếp hoặc theo quy trình của Khoa."],
    },
    staff: {
      what: "Tra cứu đề cương theo sinh viên hoặc giảng viên.",
      steps: ["Dùng ô tìm kiếm/bộ lọc để tìm hồ sơ.", "Mở hồ sơ để xem phiên bản và trạng thái."],
    },
  },
  "/topic/reviews": {
    student: {
      what: "Xem kết quả xét duyệt đề cương của bạn.",
      steps: [
        "Nếu “Cần chỉnh sửa”: đọc nhận xét, sửa đề cương và nộp lại.",
        "Nếu “Đã duyệt”: chuyển sang thực hiện đồ án theo nhiệm vụ GVHD giao.",
      ],
    },
    lecturer: {
      what: "Xét duyệt các đề cương được giao cho bạn.",
      steps: ["Mở từng đề cương.", "Cho nhận xét và chọn kết quả: đạt, cần chỉnh sửa hoặc không đạt.", "Gửi kết quả."],
    },
    staff: {
      what: "Phân công nhóm xét duyệt và theo dõi tiến độ xét duyệt đề cương.",
      steps: ["Kiểm tra các đề cương chưa có nhóm xét duyệt.", "Phân công nhóm và theo dõi kết quả."],
    },
  },
  "/topic/dossier": {
    student: {
      what: "Chốt hồ sơ đề cương và theo dõi việc nộp bản giấy cho Khoa.",
      steps: [
        "Kiểm tra thông tin hồ sơ đã đúng chưa.",
        "In bản giấy theo biểu mẫu, ký và nộp cho Khoa.",
        "Chờ Khoa xác nhận đã nhận bản giấy.",
      ],
    },
    staff: {
      what: "Chốt hồ sơ đề cương và xác nhận đã nhận bản giấy từ sinh viên.",
      steps: ["Mở hồ sơ sinh viên.", "Kiểm tra bản giấy rồi xác nhận đã nhận."],
    },
  },
  "/guidance/plan": {
    student: {
      what: "Xem kế hoạch hướng dẫn của bạn cùng GVHD (các buổi gặp, mốc cần đạt).",
      steps: ["Xem các mốc và thời hạn.", "Ghi lại nội dung sau mỗi buổi gặp GVHD."],
    },
    lecturer: {
      what: "Lập kế hoạch hướng dẫn cho từng sinh viên.",
      steps: ["Chọn sinh viên.", "Đặt các mốc và giao nhiệm vụ cho sinh viên."],
    },
  },
  "/guidance/tasks": {
    student: {
      what: "Xem các nhiệm vụ GVHD giao và nộp báo cáo cho từng nhiệm vụ.",
      steps: [
        "Mở nhiệm vụ gần hạn nhất trước.",
        "Làm việc theo yêu cầu, rồi nộp báo cáo (tệp) trước hạn.",
        "Theo dõi nhận xét của GVHD; nếu cần sửa thì nộp lại.",
      ],
      tip: "Nhiệm vụ quá hạn sẽ được đánh dấu – hãy nộp sớm hoặc báo GVHD.",
    },
    lecturer: {
      what: "Theo dõi nhiệm vụ đã giao và tiến độ của sinh viên.",
      steps: ["Xem nhiệm vụ nào đã được nộp.", "Vào “Nhận xét báo cáo” để xem và cho nhận xét."],
    },
  },
  "/guidance/weeks": {
    all: {
      what: "Lập kế hoạch và báo cáo công việc theo từng tuần.",
      steps: ["Chọn tuần cần làm.", "Ghi kế hoạch đầu tuần và kết quả cuối tuần.", "Lưu để GVHD theo dõi."],
    },
  },
  "/guidance/review": {
    lecturer: {
      what: "Xem và nhận xét các báo cáo sinh viên đã nộp.",
      steps: ["Chọn một báo cáo chờ nhận xét.", "Đọc tệp, ghi nhận xét và chọn kết quả.", "Gửi để sinh viên nhận được phản hồi."],
    },
  },
  "/guidance/progress": {
    staff: {
      what: "Theo dõi tiến độ thực hiện đồ án của sinh viên trong đợt.",
      steps: ["Lọc theo lớp/GVHD.", "Chú ý các sinh viên chậm tiến độ để nhắc nhở."],
    },
  },
  "/guidance/final-report": {
    student: {
      what: "Nộp quyển báo cáo đồ án hoàn chỉnh (PDF) để GVHD xét điều kiện bảo vệ.",
      steps: [
        "Chuẩn bị tệp PDF cuối cùng.",
        "Tải tệp lên và kiểm tra đã đúng tệp.",
        "Chờ GVHD nhận xét; nếu được yêu cầu, thay tệp mới – lịch sử các lần nộp vẫn được giữ.",
      ],
      tip: "Chỉ nộp khi đã chắc chắn là bản cuối.",
    },
  },
  "/guidance/defense-confirm": {
    lecturer: {
      what: "Cho nhận xét, điểm hướng dẫn và xác nhận sinh viên đủ điều kiện bảo vệ.",
      steps: ["Mở báo cáo cuối của sinh viên.", "Nhận xét, cho điểm và chọn quyết định."],
    },
    staff: {
      what: "Theo dõi GVHD đã xác nhận cho sinh viên bảo vệ hay chưa.",
      steps: ["Xem trạng thái từng sinh viên.", "Nhắc GVHD còn chậm xác nhận."],
    },
  },
  "/defense/eligibility": {
    student: {
      what: "Xem bạn đã đủ điều kiện bảo vệ đồ án chưa.",
      steps: ["Đọc kết quả xét điều kiện của Khoa.", "Nếu chưa đủ điều kiện, xem lý do và liên hệ GVHD hoặc Khoa."],
    },
    lecturer: {
      what: "Xem kết quả xét điều kiện bảo vệ của sinh viên bạn hướng dẫn.",
      steps: ["Kiểm tra danh sách.", "Trao đổi với sinh viên chưa đủ điều kiện."],
    },
    staff: {
      what: "Xét điều kiện bảo vệ và chốt danh sách sinh viên được bảo vệ.",
      steps: ["Kiểm tra chứng cứ của từng sinh viên.", "Ra quyết định của Khoa.", "Chốt danh sách khi đã rà xong."],
    },
  },
  "/defense/schedule": {
    student: {
      what: "Xem ngày, giờ, phòng và thứ tự bảo vệ của bạn.",
      steps: ["Ghi lại thời gian và phòng bảo vệ.", "Có mặt trước giờ bảo vệ và chuẩn bị slide."],
      tip: "Chưa thấy lịch nghĩa là Khoa chưa công bố.",
    },
    lecturer: {
      what: "Xem lịch bảo vệ có bạn tham gia.",
      steps: ["Kiểm tra ngày giờ và phòng.", "Báo Khoa sớm nếu bị trùng lịch."],
    },
    staff: {
      what: "Lập và công bố lịch bảo vệ.",
      steps: ["Xếp hội đồng, phòng, buổi cho từng sinh viên.", "Kiểm tra trùng phòng/trùng người.", "Công bố khi đã ổn."],
    },
  },
  "/defense/results": {
    student: {
      what: "Xem kết quả bảo vệ đồ án của bạn.",
      steps: ["Xem điểm và kết luận khi Khoa đã công bố.", "Nếu có yêu cầu chỉnh sửa sau bảo vệ, làm theo thời hạn được nêu."],
    },
    lecturer: {
      what: "Xem kết quả bảo vệ của sinh viên bạn hướng dẫn.",
      steps: ["Kiểm tra kết quả đã công bố."],
    },
    staff: {
      what: "Tổng hợp, xác nhận, chốt và công bố kết quả bảo vệ.",
      steps: ["Kiểm tra điểm đã đủ.", "Chốt kết quả.", "Công bố cho sinh viên."],
    },
  },
  "/defense/committees": {
    staff: {
      what: "Lập hội đồng bảo vệ (chủ tịch, thư ký, ủy viên).",
      steps: ["Tạo hội đồng.", "Thêm thành viên đủ vai trò.", "Lưu để dùng khi xếp lịch."],
    },
  },
  "/defense/reviewers": {
    staff: {
      what: "Phân công giảng viên phản biện cho từng đồ án.",
      steps: ["Chọn đồ án.", "Chọn giảng viên phản biện theo gợi ý của trang.", "Lưu phân công."],
    },
  },
  "/defense/reviewer-grading": {
    lecturer: {
      what: "Chấm điểm phản biện cho các đồ án bạn được phân công.",
      steps: ["Mở đồ án cần chấm.", "Nhập điểm và nhận xét.", "Gửi khi đã hoàn tất."],
    },
    staff: {
      what: "Theo dõi việc chấm điểm phản biện.",
      steps: ["Xem đồ án nào chưa có điểm.", "Nhắc giảng viên còn thiếu."],
    },
  },
  "/defense/committee-grading": {
    lecturer: {
      what: "Chấm điểm bảo vệ trước Hội đồng.",
      steps: ["Mở phiên bảo vệ.", "Nhập điểm cho từng sinh viên.", "Gửi khi hoàn tất."],
    },
    staff: {
      what: "Theo dõi điểm Hội đồng đã nhập.",
      steps: ["Xem hội đồng nào chưa nhập đủ điểm."],
    },
  },
  "/defense/reports": {
    all: {
      what: "Xem báo cáo và biểu mẫu tổng hợp về bảo vệ đồ án.",
      steps: ["Chọn loại báo cáo.", "Xem hoặc xuất tệp để lưu/in."],
    },
  },
  "/report/export": {
    all: {
      what: "Tải về biểu mẫu và dữ liệu (danh sách, phân công, đề tài…) của đợt đang chọn.",
      steps: ["Chọn đúng đợt đồ án ở thanh trên cùng.", "Chọn loại dữ liệu cần xuất.", "Bấm xuất và mở tệp tải về."],
    },
  },
  "/registration/assignment": {
    staff: {
      what: "Phân công GVHD cho sinh viên dựa trên nguyện vọng và chỉ tiêu.",
      steps: ["Bảo đảm chỉ tiêu hướng dẫn của giảng viên đã được chốt.", "Dùng “Xem trước phân bổ bổ sung” hoặc “Tính lại toàn bộ” để có phương án, rà soát và điều chỉnh thủ công nếu cần.", "Bấm “Chốt & công bố” khi đã ổn."],
    },
  },
  "/registration/list": {
    staff: {
      what: "Xem danh sách sinh viên đã đăng ký nguyện vọng.",
      steps: ["Lọc để tìm sinh viên chưa đăng ký.", "Nhắc sinh viên còn thiếu trước hạn."],
    },
  },
  "/registration/manual": {
    staff: {
      what: "Điều chỉnh tay phân công GVHD khi cần.",
      steps: ["Chọn sinh viên cần đổi.", "Chọn giảng viên mới (xem cảnh báo về chỉ tiêu nếu có).", "Lưu thay đổi."],
    },
  },
  "/terms": {
    staff: {
      what: "Quản lý các đợt đồ án: tạo đợt, đặt thời gian, mở đăng ký.",
      steps: ["Bấm “Tạo đợt mới” hoặc mở một đợt có sẵn.", "Thiết lập giai đoạn, tham số và thời gian mở/đóng đăng ký (giờ Việt Nam).", "Thêm danh sách sinh viên và giảng viên tham gia."],
      tip: "Thứ tự gợi ý: tạo đợt → lập giai đoạn → thêm sinh viên → mở đăng ký.",
    },
  },
  "/catalog/students": {
    staff: {
      what: "Tra cứu và quản lý danh sách sinh viên.",
      steps: ["Dùng ô tìm kiếm và bộ lọc để tìm sinh viên.", "Mở sinh viên để xem chi tiết."],
    },
  },
  "/catalog/lecturers": {
    all: {
      what: "Tra cứu danh sách giảng viên và hướng nghiên cứu.",
      steps: ["Dùng ô tìm kiếm hoặc bộ lọc.", "Mở giảng viên để xem thông tin."],
    },
  },
  "/catalog/reference": {
    staff: {
      what: "Xem các danh mục dùng chung (ngành, hệ đào tạo, bộ môn…).",
      steps: ["Chọn danh mục cần xem.", "Chỉ sửa khi chắc chắn – dữ liệu này dùng ở nhiều nơi."],
    },
  },
  "/catalog/import": {
    staff: {
      what: "Nhập dữ liệu hàng loạt từ tệp.",
      steps: ["Chuẩn bị tệp đúng định dạng yêu cầu trên trang.", "Tải tệp lên và đọc kết quả kiểm tra dữ liệu.", "Chỉ bấm “Xác nhận nhập” khi không còn lỗi."],
    },
  },
  "/admin/accounts": {
    staff: {
      what: "Quản lý tài khoản người dùng.",
      steps: ["Dùng ô tìm kiếm và bộ lọc để tìm tài khoản.", "Mở tài khoản để xem hoặc cập nhật thông tin, vai trò.", "Chú ý số tài khoản đang bị khóa hoặc cần đổi mật khẩu ở các ô thống kê phía trên."],
    },
  },
  "/admin/roles": {
    staff: {
      what: "Xem vai trò và quyền của từng nhóm người dùng.",
      steps: ["Chọn vai trò để xem các quyền được cấp."],
    },
  },
  "/admin/audit-logs": {
    staff: {
      what: "Xem lại ai đã làm gì và khi nào trên hệ thống.",
      steps: ["Lọc theo người dùng hoặc thời gian.", "Mở dòng nhật ký để xem chi tiết."],
    },
  },
};

function audienceOf(roles: string[]): Audience {
  if (roles.includes("ADMIN") || roles.includes("FACULTY")) return "staff";
  if (roles.includes("LECTURER")) return "lecturer";
  return "student";
}

function pickGuide(path: string | undefined, roles: string[]): Guide | undefined {
  if (!path) return;
  // Trang chi tiết dùng chung hướng dẫn của trang cha (vd /topic/proposal/:id).
  const key = GUIDES[path]
    ? path
    : Object.keys(GUIDES)
        .filter((k) => path.startsWith(`${k}/`))
        .sort((a, b) => b.length - a.length)[0];
  const set = key ? GUIDES[key] : undefined;
  if (!set) return;
  const audience = audienceOf(roles);
  return set[audience] ?? set.all;
}

const storageKey = (path: string, audience: string) => `utc-guide-seen:${audience}:${path}`;

export function PageGuide({
  routePath,
  roles,
}: {
  routePath?: string;
  roles: string[];
}) {
  const guide = pickGuide(routePath, roles);
  const audience = audienceOf(roles);
  const [open, setOpen] = useState(false);

  // Lần đầu vào một trang: mở sẵn hướng dẫn; các lần sau: thu gọn thành 1 dòng.
  useEffect(() => {
    if (!guide || !routePath) return;
    let seen = false;
    try {
      seen = localStorage.getItem(storageKey(routePath, audience)) === "1";
      localStorage.setItem(storageKey(routePath, audience), "1");
    } catch {
      /* trình duyệt chặn lưu trữ: coi như chưa xem */
    }
    // Trình duyệt tự động hóa (test) không tự mở khung, để không chen vào nội dung trang.
    const automated = typeof navigator !== "undefined" && navigator.webdriver === true;
    setOpen(!seen && !automated);
  }, [guide, routePath, audience]);

  if (!guide) return null;
  return (
    <details
      className="ux-guide"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <HelpCircle size={16} aria-hidden="true" />
        <span>Hướng dẫn nhanh cho trang này</span>
        <span className="ux-guide-toggle" aria-hidden="true">
          {open ? "Thu gọn" : "Xem"}
        </span>
      </summary>
      {open && (
        <div className="ux-guide-body">
          <p className="ux-guide-what">{guide.what}</p>
          <ol>
            {guide.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {guide.tip && <p className="ux-guide-tip">Lưu ý: {guide.tip}</p>}
        </div>
      )}
    </details>
  );
}
