import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ProposalReviewSummary } from "@doan/shared";
import type { Role } from "../../shared/data/types";
import {
  FilterChips,
  PROPOSAL_STATUS_CHIPS,
  ProposalList,
  ProposalStatusBadge,
  ReviewPhaseCard,
  WorkflowEmptyView,
  WorkflowSteps,
  emptyReason,
  flowStages,
  initials,
  reviewPhaseState,
} from "./workflow-ui";

const state = vi.hoisted(() => ({
  role: "FACULTY" as string,
  permissions: ["proposal:read", "review-group:read", "review-group:manage"],
}));
vi.mock("../../shared/hooks/use-workspace", () => ({
  useWorkspace: () => ({
    user: { roles: [state.role as Role], permissions: state.permissions },
  }),
}));

const user = (role: Role) => ({ roles: [role], permissions: state.permissions });
const page = (node: React.ReactElement) =>
  renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);
const count = (html: string, part: string) => html.split(part).length - 1;

describe("flowStages: the steps of the proposal and review workflow", () => {
  it("gives faculty the four steps in working order and marks the current one", () => {
    const stages = flowStages("reviews", user("FACULTY"), "t 1");
    expect(stages.map((stage) => stage.key)).toEqual([
      "groups",
      "proposal",
      "reviews",
      "dossier",
    ]);
    expect(stages.map((stage) => stage.title)).toEqual([
      "Nhóm duyệt đề cương",
      "Tra cứu đề cương",
      "Phân công & xét duyệt",
      "Chốt hồ sơ & nhận bản giấy",
    ]);
    expect(stages.map((stage) => stage.state)).toEqual([
      "upcoming",
      "upcoming",
      "current",
      "upcoming",
    ]);
    expect(stages[2].stateLabel).toBe("Bạn đang ở đây");
    expect(stages[2].to).toBeUndefined();
    expect(stages[0].to).toBe("/topic/review-groups?termId=t%201");
  });

  it("uses the lecturer's own page names", () => {
    const stages = flowStages("groups", user("LECTURER"), "t-1");
    expect(stages.map((stage) => stage.title)).toEqual([
      "Nhóm duyệt của tôi",
      "Đề cương sinh viên",
      "Đề cương cần xét duyệt",
      "Hồ sơ sinh viên",
    ]);
  });

  it("shows students only the pages they can open", () => {
    const stages = flowStages("proposal", user("STUDENT"), "t-1");
    expect(stages.map((stage) => stage.key)).toEqual([
      "proposal",
      "reviews",
      "dossier",
    ]);
    expect(stages.map((stage) => stage.title)).toEqual([
      "Đề cương của tôi",
      "Kết quả xét duyệt",
      "Hồ sơ & bản in",
    ]);
  });

  it("returns nothing for roles that cannot open any of these pages", () => {
    expect(flowStages("groups", user("ADMIN"), "t-1")).toHaveLength(0);
  });

  it("leaves the links without a term when none is selected yet", () => {
    const stages = flowStages("groups", user("FACULTY"));
    expect(stages[1].to).toBe("/topic/proposal");
  });
});

describe("WorkflowSteps", () => {
  it("renders an accessible list of steps with the current one marked", () => {
    state.role = "FACULTY";
    const html = page(<WorkflowSteps current="proposal" termId="t-1" />);
    expect(html).toContain('aria-label="Quy trình đề cương và xét duyệt"');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("Bạn đang ở đây");
    expect(html).toContain('href="/topic/reviews?termId=t-1"');
    expect(html).not.toContain('href="/topic/proposal?termId=t-1"');
  });

  it("renders nothing when fewer than two steps are available", () => {
    state.role = "ADMIN";
    expect(page(<WorkflowSteps current="groups" />)).toBe("");
  });
});

describe("reviewPhaseState", () => {
  const phase = {
    startsAt: "2026-10-01T00:00:00Z",
    endsAt: "2026-11-30T16:59:00Z",
    isLocked: false,
  };
  const at = (iso: string) => Date.parse(iso);

  it("is open between the start and the end", () => {
    expect(reviewPhaseState(phase, at("2026-10-15T00:00:00Z"))).toEqual({
      tone: "success",
      label: "Đang mở",
    });
  });

  it("warns before the phase opens and after it ends", () => {
    expect(reviewPhaseState(phase, at("2026-09-30T00:00:00Z"))).toEqual({
      tone: "warning",
      label: "Chưa đến ngày mở",
    });
    expect(reviewPhaseState(phase, at("2026-12-01T00:00:00Z"))).toEqual({
      tone: "warning",
      label: "Đã hết hạn",
    });
  });

  it("is locked whatever the dates say", () => {
    expect(
      reviewPhaseState({ ...phase, isLocked: true }, at("2026-10-15T00:00:00Z")),
    ).toEqual({ tone: "danger", label: "Đã khóa" });
  });
});

describe("ReviewPhaseCard", () => {
  it("explains what is missing and links faculty to the place that fixes it", () => {
    state.role = "FACULTY";
    const html = page(<ReviewPhaseCard phase={null} termId="t-1" />);
    expect(html).toContain("Chưa mở giai đoạn Xét duyệt đề cương");
    expect(html).toContain("Thiết lập giai đoạn");
    expect(html).toContain('href="/terms/t-1/phases"');
  });

  it("sends everyone else to the faculty office", () => {
    state.role = "LECTURER";
    const html = page(<ReviewPhaseCard phase={null} termId="t-1" />);
    expect(html).toContain("Hãy liên hệ Giáo vụ Khoa.");
    expect(html).not.toContain("Thiết lập giai đoạn");
  });

  it("shows the phase window in Vietnam time", () => {
    state.role = "FACULTY";
    const html = page(
      <ReviewPhaseCard
        phase={{
          startsAt: "2026-10-01T00:00:00Z",
          endsAt: "2026-11-30T16:59:00Z",
          isLocked: true,
        }}
        termId="t-1"
      />,
    );
    expect(html).toContain("Giai đoạn xét duyệt đề cương");
    expect(html).toContain("07:00");
    expect(html).toContain("01/10/2026");
    expect(html).toContain("23:59");
    expect(html).toContain("30/11/2026");
    expect(html).toContain("giờ Việt Nam");
    expect(html).toContain("Đã khóa");
  });
});

describe("emptyReason", () => {
  it("tells a missing term from an over-strict filter and from genuinely no data", () => {
    expect(emptyReason("", false)).toBe("no-term");
    expect(emptyReason("", true)).toBe("no-term");
    expect(emptyReason("t-1", true)).toBe("filtered");
    expect(emptyReason("t-1", false)).toBe("no-data");
  });
});

describe("WorkflowEmptyView", () => {
  const TITLES: Array<[Role, "groups" | "reviews" | "proposal" | "dossier", string]> = [
    ["FACULTY", "groups", "Chưa có nhóm duyệt nào trong đợt này"],
    ["FACULTY", "reviews", "Chưa có hồ sơ đề cương nào để xét duyệt"],
    ["FACULTY", "proposal", "Chưa có đề cương nào trong đợt này"],
    ["FACULTY", "dossier", "Chưa có hồ sơ nào để chốt"],
    ["LECTURER", "groups", "Bạn chưa thuộc nhóm duyệt nào"],
    ["LECTURER", "reviews", "Chưa có đề cương nào được giao cho bạn"],
    ["LECTURER", "proposal", "Chưa có đề cương của sinh viên bạn phụ trách"],
    ["LECTURER", "dossier", "Chưa có hồ sơ nào để tra cứu"],
    ["STUDENT", "reviews", "Bạn chưa có đề cương nào đang chờ xét duyệt"],
    ["STUDENT", "proposal", "Bạn chưa có đề cương"],
    ["STUDENT", "dossier", "Bạn chưa có hồ sơ chính thức"],
  ];

  for (const [role, which, title] of TITLES) {
    it(`tells ${role} why the ${which} list is empty and what to do next`, () => {
      state.role = role;
      const html = page(
        <WorkflowEmptyView page={which} reason="no-data" termId="t-1" />,
      );
      expect(html).toContain(title);
      // Luôn có ít nhất một lối đi tiếp, không bao giờ chỉ là một dòng "không có dữ liệu".
      expect(html).toContain("<a ");
    });
  }

  it("lists what faculty can prepare while waiting for the first submissions", () => {
    state.role = "FACULTY";
    const html = page(
      <WorkflowEmptyView page="reviews" reason="no-data" termId="t-1" />,
    );
    expect(html).toContain('aria-label="Việc cần chuẩn bị"');
    expect(html).toContain("Lập nhóm duyệt cho từng bộ môn");
    expect(html).toContain('href="/topic/review-groups?termId=t-1"');
  });

  it("asks for a term first when none is selected", () => {
    state.role = "FACULTY";
    const faculty = page(<WorkflowEmptyView page="reviews" reason="no-term" />);
    expect(faculty).toContain("Chưa chọn được đợt đồ án");
    expect(faculty).toContain('href="/terms"');
    state.role = "LECTURER";
    const lecturer = page(<WorkflowEmptyView page="reviews" reason="no-term" />);
    expect(lecturer).toContain("Chưa chọn được đợt đồ án");
    expect(lecturer).not.toContain('href="/terms"');
  });

  it("offers to clear the filters when they hide everything", () => {
    state.role = "FACULTY";
    const groups = page(
      <WorkflowEmptyView
        page="groups"
        reason="filtered"
        termId="t-1"
        onClearFilters={() => {}}
      />,
    );
    expect(groups).toContain("Không có nhóm nào khớp bộ lọc");
    expect(groups).toContain("Xóa bộ lọc");
    const reviews = page(
      <WorkflowEmptyView page="reviews" reason="filtered" termId="t-1" />,
    );
    expect(reviews).toContain("Không có hồ sơ nào khớp bộ lọc");
    expect(reviews).not.toContain("Xóa bộ lọc");
  });

  it("offers to create the first group only while the term still allows it", () => {
    state.role = "FACULTY";
    const allowed = page(
      <WorkflowEmptyView
        page="groups"
        reason="no-data"
        termId="t-1"
        createGroup={{ allowed: true }}
      />,
    );
    expect(allowed).toContain("Tạo nhóm duyệt đầu tiên");
    expect(allowed).toContain('href="/topic/review-groups/new?termId=t-1"');

    const blocked = page(
      <WorkflowEmptyView
        page="groups"
        reason="no-data"
        termId="t-1"
        createGroup={{ allowed: false, statusLabel: "Hoàn thành" }}
      />,
    );
    expect(blocked).not.toContain("Tạo nhóm duyệt đầu tiên");
    expect(blocked).toContain("Chỉ tạo được nhóm khi đợt ở trạng thái");
    expect(blocked).toContain("(hiện tại: Hoàn thành)");

    const unknown = page(
      <WorkflowEmptyView page="groups" reason="no-data" termId="t-1" />,
    );
    expect(unknown).not.toContain("Tạo nhóm duyệt đầu tiên");
    expect(unknown).not.toContain("Chỉ tạo được nhóm khi đợt ở trạng thái");
  });
});

describe("FilterChips", () => {
  it("marks only the chosen option as pressed", () => {
    const html = renderToStaticMarkup(
      <FilterChips
        label="Lọc nhanh theo trạng thái"
        options={PROPOSAL_STATUS_CHIPS}
        value="APPROVED"
        onChange={() => {}}
      />,
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Lọc nhanh theo trạng thái"');
    expect(count(html, 'aria-pressed="true"')).toBe(1);
    expect(count(html, 'aria-pressed="false"')).toBe(4);
    expect(html).toContain("Chờ duyệt");
    expect(html).toContain("Đã duyệt");
  });

  it("adds an optional on/off chip after the options", () => {
    const html = renderToStaticMarkup(
      <FilterChips
        label="Lọc nhanh"
        options={PROPOSAL_STATUS_CHIPS}
        value=""
        onChange={() => {}}
        toggle={{
          label: "Chỉ hồ sơ chưa có vòng đang hoạt động",
          pressed: true,
          onChange: () => {},
        }}
      />,
    );
    expect(html).toContain("wf-chip-toggle");
    expect(html).toContain("Chỉ hồ sơ chưa có vòng đang hoạt động");
    // "Tất cả" và công tắc đang bật.
    expect(count(html, 'aria-pressed="true"')).toBe(2);
    expect(count(html, 'aria-pressed="false"')).toBe(4);
  });

  it("has no on/off chip unless asked", () => {
    const html = renderToStaticMarkup(
      <FilterChips
        label="Lọc nhanh"
        options={PROPOSAL_STATUS_CHIPS}
        value=""
        onChange={() => {}}
      />,
    );
    expect(html).not.toContain("wf-chip-toggle");
  });
});

describe("ProposalStatusBadge", () => {
  it("uses the same wording and colour family as the rest of the review pages", () => {
    expect(renderToStaticMarkup(<ProposalStatusBadge status="APPROVED" />)).toContain(
      "badge-APPROVED",
    );
    const revision = renderToStaticMarkup(
      <ProposalStatusBadge status="REVISION_REQUESTED" />,
    );
    expect(revision).toContain("badge-REVISION");
    expect(revision).toContain("Yêu cầu sửa");
    expect(renderToStaticMarkup(<ProposalStatusBadge status="SOMETHING_NEW" />)).toContain(
      "badge-neutral",
    );
  });
});

describe("initials", () => {
  it("takes the last two words of a Vietnamese name", () => {
    expect(initials("Nguyễn Văn An")).toBe("VA");
    expect(initials("  Trần   Thị Bình ")).toBe("TB");
    expect(initials("An")).toBe("A");
    expect(initials("")).toBe("?");
  });
});

describe("ProposalList", () => {
  const row = (over: Partial<ProposalReviewSummary> = {}) =>
    ({
      id: "p-1",
      title: "Hệ thống thư viện số",
      studentName: "Nguyễn Văn An",
      studentCode: "22514010",
      departmentName: "Bộ môn Công nghệ phần mềm",
      groupName: "Nhóm duyệt 01",
      status: "SUBMITTED",
      versionNumber: 2,
      ...over,
    }) as ProposalReviewSummary;

  it("shows who, what, where it stands and where to go next", () => {
    const html = page(
      <ProposalList
        items={[row()]}
        to={(id) => `/topic/proposal/${id}`}
        actionLabel="Mở đề cương & lịch sử"
      />,
    );
    expect(html).toContain("Hệ thống thư viện số");
    expect(html).toContain("Nguyễn Văn An");
    expect(html).toContain("22514010");
    expect(html).toContain("Bộ môn Công nghệ phần mềm");
    expect(html).toContain("Nhóm duyệt 01");
    expect(html).toContain(">VA<");
    expect(html).toContain("Chờ duyệt");
    expect(html).toContain("v2");
    expect(html).toContain('href="/topic/proposal/p-1"');
    expect(html).toContain("Mở đề cương &amp; lịch sử");
  });

  it("copes with a proposal that has no department, group or version yet", () => {
    const html = page(
      <ProposalList
        items={[row({ departmentName: null, groupName: null, versionNumber: null })]}
        to={(id) => `/topic/dossier/${id}`}
        actionLabel="Xem hồ sơ"
      />,
    );
    expect(html).toContain("Chưa xác định bộ môn");
    expect(html).not.toContain("wf-version");
  });
});
