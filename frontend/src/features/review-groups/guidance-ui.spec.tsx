import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
  Callout,
  Checklist,
  DuePill,
  FormField,
  GuidanceSteps,
  Metric,
  Metrics,
  Pager,
  Pill,
  ProgressBar,
  READINESS_TEXT,
  Section,
  TermPicker,
  decisionTone,
  dueHint,
  formatDate,
  formatDateTime,
  formatDayMonth,
  guidanceGroupLabel,
  guidanceStages,
  readinessText,
  statusTone,
  useGuidanceRole,
} from "./guidance-ui";
import type { Role } from "../../shared/data/types";

type TestUser = { roles: Role[]; permissions: string[] };
const PERMISSIONS: Record<string, string[]> = {
  STUDENT: ["guidance:read", "submission:read", "final-report:read"],
  LECTURER: [
    "guidance:read",
    "submission:read",
    "task:manage",
    "task:review",
    "defense-confirmation:read",
  ],
  FACULTY: ["guidance:read", "guidance:monitor", "defense-confirmation:read"],
};
const account = (...roles: Role[]): TestUser => ({
  roles,
  permissions: [...new Set(roles.flatMap((role) => PERMISSIONS[role]))],
});

const state = vi.hoisted(() => ({
  user: { roles: ["STUDENT"], permissions: [] } as TestUser,
}));
// Kiểm theo chế độ API (quyền thật) để kết quả không phụ thuộc biến môi trường VITE_AUTH_API.
vi.mock("../../shared/api/api-session", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../shared/api/api-session")>()),
  AUTH_API: true,
}));
vi.mock("../../shared/hooks/use-workspace", () => ({
  useWorkspace: () => ({ user: state.user }),
}));

const asUser = (user: TestUser) =>
  user as unknown as Parameters<typeof guidanceStages>[1];

describe("Vietnam date and time formats", () => {
  it("shows hh:mm dd/mm/yyyy in Vietnam time whatever the browser's zone", () => {
    const text = formatDateTime("2026-12-01T10:00:00.000Z");
    expect(text).toContain("17:00");
    expect(text).toContain("01/12/2026");
  });
  it("rolls the date over at Vietnam midnight", () => {
    expect(formatDate("2026-12-01T17:30:00.000Z")).toBe("02/12/2026");
    expect(formatDayMonth("2026-12-01T17:30:00.000Z")).toBe("02/12");
  });
  it("falls back instead of printing 'Invalid Date'", () => {
    expect(formatDateTime("")).toBe("Chưa có dữ liệu");
    expect(formatDateTime(null, "—")).toBe("—");
    expect(formatDate("không phải ngày")).toBe("Chưa có dữ liệu");
    expect(formatDayMonth(undefined)).toBe("—");
  });
});

describe("due-date hints", () => {
  const now = Date.parse("2026-12-04T00:00:00.000Z");
  const at = (offsetMs: number) => new Date(now + offsetMs).toISOString();
  const HOUR = 3_600_000;
  const DAY = 24 * HOUR;
  it("counts days for a distant deadline and warns in the last three days", () => {
    expect(dueHint(at(10 * DAY), now)).toEqual({
      tone: "info",
      label: "Còn 10 ngày",
    });
    expect(dueHint(at(3 * DAY + HOUR), now)).toEqual({
      tone: "warn",
      label: "Còn 3 ngày",
    });
  });
  it("switches to hours on the last day", () => {
    expect(dueHint(at(5 * HOUR), now)).toEqual({
      tone: "warn",
      label: "Còn 5 giờ",
    });
    expect(dueHint(at(20 * 60_000), now)).toEqual({
      tone: "warn",
      label: "Còn dưới 1 giờ",
    });
  });
  it("marks a missed deadline in red with how long ago it passed", () => {
    expect(dueHint(at(-(2 * DAY + HOUR)), now)).toEqual({
      tone: "danger",
      label: "Quá hạn 2 ngày",
    });
    expect(dueHint(at(-5 * HOUR), now)).toEqual({
      tone: "danger",
      label: "Quá hạn 5 giờ",
    });
    expect(dueHint(at(-30 * 60_000), now)).toEqual({
      tone: "danger",
      label: "Quá hạn 1 giờ",
    });
  });
  it("says nothing without a valid deadline", () => {
    expect(dueHint(null, now)).toBe(null);
    expect(dueHint(undefined, now)).toBe(null);
    expect(dueHint("không phải ngày", now)).toBe(null);
  });
  it("renders the hint as a pill and hides it for finished work", () => {
    expect(
      renderToStaticMarkup(<DuePill due="2000-01-01T00:00:00Z" />),
    ).toContain("wd-chip-danger");
    expect(
      renderToStaticMarkup(<DuePill due="2999-01-01T00:00:00Z" />),
    ).toContain("wd-chip-info");
    expect(
      renderToStaticMarkup(<DuePill due="2000-01-01T00:00:00Z" hidden />),
    ).toBe("");
    expect(renderToStaticMarkup(<DuePill due={null} />)).toBe("");
  });
});

describe("status colours", () => {
  it("colours task and plan states", () => {
    expect(statusTone.COMPLETED).toBe("success");
    expect(statusTone.REVISION_REQUESTED).toBe("warn");
    expect(statusTone.TODO).toBe("neutral");
    expect(statusTone.ACTIVE).toBe("success");
  });
  it("colours review results: pass green, fail red, revision yellow", () => {
    expect(decisionTone.PASS).toBe("success");
    expect(decisionTone.FAIL).toBe("danger");
    expect(decisionTone.REVISION_REQUIRED).toBe("warn");
  });
  it("renders a pill with its tone and tooltip", () => {
    const html = renderToStaticMarkup(
      <Pill tone="warn" title="Giải thích">
        Cần sửa
      </Pill>,
    );
    expect(html).toContain("wd-chip wd-chip-warn");
    expect(html).toContain('title="Giải thích"');
    expect(html).toContain("Cần sửa");
    expect(renderToStaticMarkup(<Pill>Mặc định</Pill>)).toContain(
      "wd-chip-neutral",
    );
  });
});

describe("guidance steps per role", () => {
  it("lists a student's menu pages in sidebar order and marks the current one", () => {
    const stages = guidanceStages("weeks", asUser(account("STUDENT")));
    expect(stages.map((s) => s.key)).toEqual([
      "plan",
      "tasks",
      "weeks",
      "final-report",
    ]);
    expect(stages.map((s) => s.title)).toEqual([
      "Kế hoạch của tôi",
      "Nhiệm vụ & nộp báo cáo",
      "Kế hoạch và báo cáo tuần",
      "Báo cáo cuối kỳ",
    ]);
    const current = stages.find((s) => s.state === "current")!;
    expect(current.key).toBe("weeks");
    expect(current.stateLabel).toBe("Bạn đang ở đây");
    expect(current.to).toBeUndefined();
    expect(stages[0].stateLabel).toBe("Xem kế hoạch của bạn");
    expect(stages[0].to).toBe("/guidance/plan");
  });
  it("lists a lecturer's five pages, ending with the final-defense confirmation", () => {
    const stages = guidanceStages("review", asUser(account("LECTURER")));
    expect(stages.map((s) => s.key)).toEqual([
      "plan",
      "tasks",
      "weeks",
      "review",
      "defense-confirm",
    ]);
    expect(stages[4].stateLabel).toBe("Nhận xét tổng kết, xác nhận");
    expect(stages[3].stateLabel).toBe("Bạn đang ở đây");
  });
  it("gives the faculty only the three pages it works with", () => {
    const stages = guidanceStages("progress", asUser(account("FACULTY")));
    expect(stages.map((s) => s.key)).toEqual([
      "weeks",
      "progress",
      "defense-confirm",
    ]);
    expect(stages[0].stateLabel).toBe("Lập lịch tuần, theo dõi nộp");
    expect(stages[2].stateLabel).toBe("Theo dõi GVHD xác nhận");
  });
  it("keeps the chosen term on every link", () => {
    const stages = guidanceStages(
      "tasks",
      asUser(account("STUDENT")),
      "đợt 1/a",
    );
    expect(stages.find((s) => s.key === "plan")!.to).toBe(
      "/guidance/plan?termId=%C4%91%E1%BB%A3t%201%2Fa",
    );
    expect(stages.find((s) => s.key === "tasks")!.to).toBeUndefined();
  });
  it("returns nothing for a page that is not in the role's menu", () => {
    expect(guidanceStages("plan", asUser(account("FACULTY")))).toEqual([]);
    expect(guidanceStages("review", asUser(account("STUDENT")))).toEqual([]);
  });
  it("renders one nav with exactly one current step and term-aware links", () => {
    state.user = account("STUDENT");
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <GuidanceSteps current="final-report" termId="t1" />
      </MemoryRouter>,
    );
    expect(html).toContain('aria-label="Quy trình hướng dẫn đồ án"');
    expect(html.split('aria-current="step"').length - 1).toBe(1);
    expect(html).toContain('href="/guidance/plan?termId=t1"');
    expect(html).toContain("Bạn đang ở đây");
    expect(html).not.toContain('href="/guidance/final-report');
  });
  it("renders nothing for an account that sees fewer than two pages", () => {
    state.user = { roles: ["STUDENT"], permissions: [] };
    expect(
      renderToStaticMarkup(
        <MemoryRouter>
          <GuidanceSteps current="plan" />
        </MemoryRouter>,
      ),
    ).toBe("");
  });
  it("names the menu group the way the sidebar does", () => {
    expect(guidanceGroupLabel({ roles: ["STUDENT"] })).toBe("Hướng dẫn đồ án");
    expect(guidanceGroupLabel({ roles: ["LECTURER"] })).toBe(
      "Hướng dẫn & báo cáo tuần",
    );
    expect(guidanceGroupLabel({ roles: ["STUDENT", "LECTURER"] })).toBe(
      "Hướng dẫn & báo cáo tuần",
    );
    expect(guidanceGroupLabel({ roles: ["FACULTY"] })).toBe(
      "Hướng dẫn & báo cáo tuần",
    );
  });
  it("picks one audience: faculty over lecturer over student", () => {
    const Probe = () => {
      const r = useGuidanceRole();
      return <p>{[r.isFaculty, r.isLecturer, r.isStudent].join(",")}</p>;
    };
    const show = (user: TestUser) => {
      state.user = user;
      return renderToStaticMarkup(<Probe />);
    };
    expect(show(account("STUDENT"))).toContain("false,false,true");
    expect(show(account("STUDENT", "LECTURER"))).toContain("false,true,false");
    expect(show(account("LECTURER", "FACULTY"))).toContain("true,false,false");
  });
});

describe("toolbar and form building blocks", () => {
  it("lists the terms by their readable label under a visible caption", () => {
    const html = renderToStaticMarkup(
      <TermPicker
        value="t2"
        onChange={() => {}}
        terms={[
          { id: "t1", name: "Đợt 1", code: "DA-1" },
          { id: "t2", name: "Đợt 2" },
        ]}
      />,
    );
    expect(html).toContain('<span class="wg-field-label">Đợt đồ án</span>');
    expect(html).toContain('<option value="">Chọn đợt</option>');
    expect(html).toContain("DA-1 · Đợt 1");
    expect(html).toContain('value="t2" selected=""');
    expect(html).toContain('aria-label="Đợt đồ án"');
  });
  it("keeps each page's own accessible name and can be disabled while saving", () => {
    const html = renderToStaticMarkup(
      <TermPicker
        value=""
        onChange={() => {}}
        ariaLabel="Đợt hướng dẫn"
        disabled
      />,
    );
    expect(html).toContain('aria-label="Đợt hướng dẫn"');
    expect(html).toContain("disabled");
  });
  it("renders a titled card with optional description, icon and side note", () => {
    const html = renderToStaticMarkup(
      <Section
        title="Tiêu đề"
        description="Mô tả ngắn"
        icon={<i>icon</i>}
        aside={<b>bên phải</b>}
        tone="warn"
        label="Khối A"
      >
        nội dung
      </Section>,
    );
    expect(html).toContain("wd-card-warn");
    expect(html).toContain('aria-label="Khối A"');
    expect(html).toContain("<h2>Tiêu đề</h2>");
    expect(html).toContain("<p>Mô tả ngắn</p>");
    expect(html).toContain('class="wd-card-aside"');
    const plain = renderToStaticMarkup(
      <Section title="Chỉ tiêu đề">x</Section>,
    );
    expect(plain).toContain("wd-card-default");
    expect(plain).not.toContain("<p>");
    expect(plain).not.toContain("wd-card-icon");
  });
  it("marks required fields with a star and shows the hint under the label", () => {
    const html = renderToStaticMarkup(
      <FormField label="Tên" hint="Gợi ý ngắn" required wide>
        <input />
      </FormField>,
    );
    expect(html).toContain("wd-field is-wide");
    expect(html).toContain('class="wg-req" aria-hidden="true"');
    expect(html).toContain('<span class="wd-field-hint">Gợi ý ngắn</span>');
    const optional = renderToStaticMarkup(
      <FormField label="Ghi chú">
        <input />
      </FormField>,
    );
    expect(optional).not.toContain("wg-req");
    expect(optional).not.toContain("wd-field-hint");
  });
  it("numbers the open checklist items and ticks the finished ones", () => {
    const html = renderToStaticMarkup(
      <Checklist
        label="Việc cần làm"
        items={[
          { state: "ok", title: "Đã xong" },
          { state: "todo", title: "Chưa xong", detail: "Thiếu tệp" },
          { state: "info", title: "Lưu ý" },
        ]}
      />,
    );
    expect(html).toContain('aria-label="Việc cần làm"');
    expect(html).toContain("wf-check-ok");
    expect(html).toContain("wf-check-todo");
    expect(html).toContain("<small>Thiếu tệp</small>");
    expect(html).toContain('aria-hidden="true">2</span>');
    expect(html).toContain('aria-hidden="true">3</span>');
  });
  it("announces errors as alerts and everything else as status messages", () => {
    expect(
      renderToStaticMarkup(
        <Callout tone="danger" title="Lỗi">
          nội dung
        </Callout>,
      ),
    ).toContain('role="alert"');
    expect(renderToStaticMarkup(<Callout>nội dung</Callout>)).toContain(
      'role="status"',
    );
    expect(
      renderToStaticMarkup(
        <Callout tone="danger" role="status">
          nội dung
        </Callout>,
      ),
    ).toContain('role="status"');
    const titled = renderToStaticMarkup(
      <Callout tone="warn" title="Chú ý" icon={<i>!</i>}>
        chi tiết
      </Callout>,
    );
    expect(titled).toContain("<strong>Chú ý</strong>");
    expect(titled).toContain("wg-callout-warn");
    expect(titled).toContain('class="wg-callout-icon"');
  });
});

describe("numbers, progress and paging", () => {
  const cells = (count: number) =>
    Array.from({ length: count }, (_, i) => (
      <Metric key={i} label={`Ô ${i + 1}`} value={i} />
    ));
  it("groups metrics under an accessible label", () => {
    const html = renderToStaticMarkup(
      <Metrics label="Số liệu">{cells(4)}</Metrics>,
    );
    expect(html).toContain('class="wg-metrics"');
    expect(html).toContain('role="group" aria-label="Số liệu"');
  });
  it("spreads seven or eight metrics over four columns and tightens five dense ones", () => {
    expect(
      renderToStaticMarkup(<Metrics label="x">{cells(7)}</Metrics>),
    ).toContain("wg-metrics wg-metrics-wide");
    expect(
      renderToStaticMarkup(<Metrics label="x">{cells(6)}</Metrics>),
    ).not.toContain("wg-metrics-wide");
    expect(
      renderToStaticMarkup(
        <Metrics label="x" dense>
          {cells(5)}
        </Metrics>,
      ),
    ).toContain("wg-metrics wg-metrics-dense");
  });
  it("shows a metric's tone, hint and test hook", () => {
    const html = renderToStaticMarkup(
      <Metric
        label="Quá hạn"
        value={3}
        tone="danger"
        hint="cần xử lý"
        metric="overdue"
      />,
    );
    expect(html).toContain("wg-metric wg-metric-danger");
    expect(html).toContain('data-metric="overdue"');
    expect(html).toContain('<small class="wg-metric-hint">cần xử lý</small>');
    expect(renderToStaticMarkup(<Metric label="A" value={1} />)).toContain(
      "wg-metric-neutral",
    );
  });
  it("draws the completed share and never overflows the bar", () => {
    const half = renderToStaticMarkup(
      <ProgressBar value={9} max={12} label="Tiến độ" />,
    );
    expect(half).toContain('role="progressbar"');
    expect(half).toContain('aria-valuenow="9"');
    expect(half).toContain('aria-valuemax="12"');
    expect(half).toContain("width:75%");
    const over = renderToStaticMarkup(
      <ProgressBar value={15} max={12} label="Tiến độ" />,
    );
    expect(over).toContain('aria-valuenow="12"');
    expect(over).toContain("width:100%");
    expect(
      renderToStaticMarkup(<ProgressBar value={0} max={0} label="Tiến độ" />),
    ).toContain("width:0%");
  });
  it("hides the pager when everything fits on one page", () => {
    expect(
      renderToStaticMarkup(
        <Pager page={1} totalPages={1} onChange={() => {}} />,
      ),
    ).toBe("");
  });
  it("shows where you are, the total, and disables the ends", () => {
    const first = renderToStaticMarkup(
      <Pager
        page={1}
        totalPages={3}
        total={45}
        noun="hồ sơ"
        onChange={() => {}}
      />,
    );
    expect(first).toContain("Trang 1 / 3 · 45 hồ sơ");
    expect(first).toContain("Trang trước");
    expect(first.split("disabled").length - 1).toBe(1);
    const last = renderToStaticMarkup(
      <Pager page={3} totalPages={3} onChange={() => {}} />,
    );
    expect(last).not.toContain("·");
    expect(last.split("disabled").length - 1).toBe(1);
    const middle = renderToStaticMarkup(
      <Pager
        page={2}
        totalPages={3}
        onChange={() => {}}
        prevLabel="Trước"
        nextLabel="Sau"
      />,
    );
    expect(middle).not.toContain("disabled");
    expect(middle).toContain("Trước");
    expect(middle).toContain("Sau");
  });
});

describe("plain-language reasons", () => {
  it("translates technical codes and falls back for unknown ones", () => {
    expect(readinessText("TERM_003")).toBe(
      "Giai đoạn hướng dẫn chưa mở, đã khóa hoặc đã hết hạn.",
    );
    expect(readinessText("MÃ_LẠ")).toBe(
      "Cần kiểm tra lại dữ liệu đầu vào trước khi ghi.",
    );
    expect(readinessText("MÃ_LẠ", "Mặc định riêng")).toBe("Mặc định riêng");
  });
  it("never leaves a code without a sentence", () => {
    const entries = Object.entries(READINESS_TEXT);
    expect(entries.length > 10).toBe(true);
    expect(entries.every(([, text]) => text.trim().length > 0)).toBe(true);
  });
});
