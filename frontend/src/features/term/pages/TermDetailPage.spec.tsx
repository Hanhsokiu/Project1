import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createSeed } from "../../../shared/data/seed";
import type { Term, TermStatus } from "../../../shared/data/types";
import TermDetailPage from "./TermDetailPage";

const mocks = vi.hoisted(() => ({ workspace: vi.fn(), pending: false }));
vi.mock("../../../shared/hooks/use-workspace", () => ({ useWorkspace: mocks.workspace }));
vi.mock("../../../shared/hooks/use-demo", () => ({
  useAction: () => ({ run: vi.fn(), pending: mocks.pending }),
}));
vi.mock("../../../shared/api/api-session", () => ({ AUTH_API: true }));

function render(options: {
  locked?: boolean;
  permission?: boolean;
  status?: TermStatus;
  tweak?: (term: Term) => void;
} = {}) {
  const db = createSeed();
  const term = db.terms[0];
  term.status = options.status ?? "IN_PROGRESS";
  term.locked = options.locked ?? false;
  options.tweak?.(term);
  mocks.workspace.mockReturnValue({
    db,
    setTermId: vi.fn(),
    user: { roles: ["FACULTY"], permissions: options.permission === false ? [] : ["term:transition"] },
  });
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[`/terms/${term.id}`]}>
      <Routes><Route path="/terms/:id" element={<TermDetailPage />} /></Routes>
    </MemoryRouter>,
  );
}

function transitionButton(html: string) {
  return html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
    ?.find(button => button.includes("Chuyển sang bảo vệ"));
}

describe("term defense transition entry", () => {
  beforeEach(() => { mocks.pending = false; });

  it("exposes the supported transition for an authorized faculty member", () => {
    const button = transitionButton(render());
    expect(button).toBeDefined();
    expect(button).not.toContain("disabled");
  });

  it.each([
    { locked: true },
    { permission: false },
  ])("prevents transitions when the term or permission blocks editing: %j", options => {
    expect(transitionButton(render(options))).toContain("disabled");
  });

  it("prevents a second transition while a request is pending", () => {
    mocks.pending = true;
    expect(transitionButton(render())).toContain("disabled");
  });

  it("does not expose this transition again or unlock completion in DEFENDING", () => {
    const html = render({ status: "DEFENDING" });
    expect(transitionButton(html)).toBeUndefined();
    expect(html).not.toMatch(/<button\b[^>]*>Hoàn thành<\/button>/);
  });
});

describe("term detail page layout", () => {
  beforeEach(() => { mocks.pending = false; });

  it("names the checklist for the thesis workflow and has no separate lifecycle card", () => {
    const html = render();
    expect(html).toContain("Chuẩn bị cho đợt đồ án");
    expect(html).not.toContain("Điều khiển vòng đời");
    expect(html).not.toContain("Cấu hình");
  });

  it("asks to add what is missing and only to update what is already complete", () => {
    const html = render({ tweak: term => { term.studentIds = ["sv-1"]; term.phases = []; } });
    expect(html).toContain("Bổ sung: Kế hoạch các giai đoạn");
    expect(html).toContain("Cập nhật: Sinh viên đủ điều kiện");
  });

  it("opens the lecturers tab from the lecturer row", () => {
    expect(render()).toContain("/roster?tab=lecturers");
  });

  it("keeps the status actions in the term info card while a step is left", () => {
    const html = render({ status: "IN_PROGRESS" });
    expect(html).toContain("Chuyển trạng thái đợt");
    expect(transitionButton(html)).toBeDefined();
  });

  it("leaves no empty actions block when no button remains", () => {
    const html = render({ status: "DEFENDING" });
    expect(html).not.toContain("Chuyển trạng thái đợt");
    expect(html).not.toContain("Đợt đã kết thúc");
  });

  it.each(["COMPLETED", "CANCELLED"] as const)("only notes that a %s term is kept for reference", (status: TermStatus) => {
    const html = render({ status });
    expect(html).toContain("Đợt đã kết thúc, dữ liệu được giữ để tra cứu.");
    expect(html).not.toContain("Chuyển trạng thái đợt");
  });
});
