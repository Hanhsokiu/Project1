import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WorkflowHeading } from "./workflow-heading";
import type { Role } from "../../shared/data/types";

const state = vi.hoisted(() => ({ role: "STUDENT" as string }));
vi.mock("../../shared/hooks/use-workspace", () => ({
  useWorkspace: () => ({ user: { roles: [state.role as Role] } }),
}));

describe("workflow headings by audience", () => {
  it("shows student actions without instructions to assign or finalize", () => {
    state.role = "STUDENT";
    const dossier = renderToStaticMarkup(
      <WorkflowHeading path="/topic/dossier" />,
    );
    expect(dossier).toContain("Hồ sơ &amp; bản in");
    expect(dossier).toContain("in, ký, nộp");
    expect(dossier).not.toContain("xác nhận tiếp nhận");
    const tasks = renderToStaticMarkup(
      <WorkflowHeading path="/guidance/tasks" />,
    );
    expect(tasks).toContain("nộp báo cáo");
    expect(tasks).not.toContain("giao nhiệm vụ");
  });
  it("shows faculty finalization responsibilities", () => {
    state.role = "FACULTY";
    const html = renderToStaticMarkup(
      <WorkflowHeading path="/topic/dossier" />,
    );
    expect(html).toContain("chốt hồ sơ chính thức");
    expect(html).toContain("xác nhận tiếp nhận bản giấy");
  });
  it("places the page's main action inside the heading only when one is given", () => {
    state.role = "FACULTY";
    const withAction = renderToStaticMarkup(
      <WorkflowHeading
        path="/topic/review-groups"
        actions={<a href="/topic/review-groups/new">Tạo nhóm</a>}
      />,
    );
    expect(withAction).toContain("workflow-heading-actions");
    expect(withAction).toContain("Tạo nhóm");
    const without = renderToStaticMarkup(
      <WorkflowHeading path="/topic/review-groups" />,
    );
    expect(without).not.toContain("workflow-heading-actions");
  });
  it("labels every guidance page with the same group name as the sidebar", () => {
    state.role = "STUDENT";
    const student = renderToStaticMarkup(
      <WorkflowHeading path="/guidance/weeks" />,
    );
    expect(student).toContain("Hướng dẫn đồ án");
    expect(student).toContain("hạn nộp");
    expect(student).not.toContain("Hướng dẫn &amp; báo cáo tuần");
    state.role = "FACULTY";
    const faculty = renderToStaticMarkup(
      <WorkflowHeading path="/guidance/weeks" />,
    );
    expect(faculty).toContain("Hướng dẫn &amp; báo cáo tuần");
    expect(faculty).toContain("Lập các tuần báo cáo");
    state.role = "LECTURER";
    const lecturer = renderToStaticMarkup(
      <WorkflowHeading path="/guidance/weeks" />,
    );
    expect(lecturer).toContain("Hướng dẫn &amp; báo cáo tuần");
    expect(lecturer).toContain("sinh viên bạn hướng dẫn");
  });
  it("describes the review, progress and final report pages for their audience", () => {
    state.role = "LECTURER";
    expect(
      renderToStaticMarkup(<WorkflowHeading path="/guidance/review" />),
    ).toContain("viết nhận xét");
    expect(
      renderToStaticMarkup(
        <WorkflowHeading path="/guidance/defense-confirm" />,
      ),
    ).toContain("quyết định cho sinh viên bảo vệ");
    state.role = "FACULTY";
    expect(
      renderToStaticMarkup(<WorkflowHeading path="/guidance/progress" />),
    ).toContain("nhiệm vụ quá hạn");
    state.role = "STUDENT";
    expect(
      renderToStaticMarkup(<WorkflowHeading path="/guidance/final-report" />),
    ).toContain("quyển báo cáo đồ án");
  });
  it("shows lecturer guidance and assigned review responsibilities", () => {
    state.role = "LECTURER";
    const plan = renderToStaticMarkup(
      <WorkflowHeading path="/guidance/plan" />,
    );
    expect(plan).toContain("giao nhiệm vụ");
    const groups = renderToStaticMarkup(
      <WorkflowHeading path="/topic/review-groups" />,
    );
    expect(groups).toContain("Nhóm duyệt của tôi");
    expect(groups).not.toContain("Tổ chức nhóm duyệt");
  });
});
