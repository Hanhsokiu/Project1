import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
  Chip,
  DetailBack,
  DetailHero,
  DetailSection,
  EmptyNote,
  Facts,
  NextStep,
  TechDetails,
  Timeline,
  formatDateTime,
} from "./workflow-detail";

vi.mock("../../shared/hooks/use-workspace", () => ({
  useWorkspace: () => ({ user: { roles: ["FACULTY"], permissions: [] } }),
}));

const html = (node: React.ReactElement) =>
  renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);
const count = (text: string, part: string) => text.split(part).length - 1;

describe("formatDateTime", () => {
  it("shows Vietnam local time as dd/mm/yyyy with a 24-hour clock", () => {
    const text = formatDateTime("2026-11-02T03:00:00Z");
    expect(text).toContain("10:00");
    expect(text).toContain("02/11/2026");
  });

  it("never shows 'Invalid Date': empty or malformed values use the fallback", () => {
    expect(formatDateTime(undefined)).toBe("Chưa có dữ liệu");
    expect(formatDateTime(null)).toBe("Chưa có dữ liệu");
    expect(formatDateTime("")).toBe("Chưa có dữ liệu");
    expect(formatDateTime("không phải ngày")).toBe("Chưa có dữ liệu");
    expect(formatDateTime("không phải ngày", "—")).toBe("—");
  });
});

describe("DetailBack", () => {
  it("links back to the given list with a decorative arrow", () => {
    const text = html(<DetailBack to="/topic/dossier">Danh sách hồ sơ</DetailBack>);
    expect(text).toContain('href="/topic/dossier"');
    expect(text).toContain("Danh sách hồ sơ");
    expect(text).toContain('aria-hidden="true"');
  });
});

describe("DetailHero", () => {
  it("puts the topic in the h1 and the person, code and quick facts around it", () => {
    const text = html(
      <DetailHero
        eyebrow="Hồ sơ đề cương chính thức"
        title="Xây dựng hệ thống quản lý thư viện số"
        person={{ name: "Nguyễn Văn An", code: "225140010", note: "K64" }}
        badges={<span>Đã chốt</span>}
        facts={[
          { label: "Giảng viên hướng dẫn", value: "TS. Trần Văn Hùng" },
          { label: "Đợt đồ án", value: "Đợt 1/2026" },
        ]}
      />,
    );
    expect(text).toContain("<h1>Xây dựng hệ thống quản lý thư viện số</h1>");
    expect(text).toContain("Hồ sơ đề cương chính thức");
    expect(text).toContain("<strong>Nguyễn Văn An</strong> · 225140010 · K64");
    expect(text).toContain(">VA<");
    expect(text).toContain("<dt>Giảng viên hướng dẫn</dt><dd>TS. Trần Văn Hùng</dd>");
    expect(text).toContain("Đã chốt");
    expect(count(text, 'class="wd-fact"')).toBe(2);
  });

  it("has no avatar, person line or facts block when they are not given", () => {
    const text = html(<DetailHero eyebrow="Mở đề cương" title="Đề tài A" facts={[]} />);
    expect(text).toContain("<h1>Đề tài A</h1>");
    expect(text).not.toContain("wd-hero-avatar");
    expect(text).not.toContain("wd-hero-sub");
    expect(text).not.toContain("wd-facts");
    expect(text).not.toContain("wd-hero-badges");
  });

  it("omits the code and note when the person has none", () => {
    const text = html(
      <DetailHero eyebrow="x" title="y" person={{ name: "Lê Thu", code: null }} />,
    );
    expect(text).toContain("<strong>Lê Thu</strong></p>");
  });
});

describe("Facts", () => {
  it("lists every label with its value as a description list", () => {
    const text = html(
      <Facts
        items={[
          { label: "Lớp", value: "CNTT1-K64" },
          { label: "Ngành", value: "Công nghệ thông tin" },
        ]}
      />,
    );
    expect(text.startsWith('<dl class="wd-facts">')).toBe(true);
    expect(text).toContain("<dt>Lớp</dt><dd>CNTT1-K64</dd>");
    expect(text).toContain("<dt>Ngành</dt><dd>Công nghệ thông tin</dd>");
  });
});

describe("DetailSection", () => {
  it("renders one card: icon, h2 title, short description, aside and body", () => {
    const text = html(
      <DetailSection
        title="Việc có thể làm"
        description="Chỉ hiện thao tác được phép."
        icon={<i>ic</i>}
        aside={<b>2 bản</b>}
        label="Thao tác với hồ sơ"
      >
        <p>nội dung</p>
      </DetailSection>,
    );
    expect(text).toContain('aria-label="Thao tác với hồ sơ"');
    expect(text).toContain("<h2>Việc có thể làm</h2>");
    expect(text).toContain("<p>Chỉ hiện thao tác được phép.</p>");
    expect(text).toContain('class="wd-card-icon" aria-hidden="true"');
    expect(text).toContain('class="wd-card-aside"><b>2 bản</b>');
    expect(text).toContain('class="wd-card-body"><p>nội dung</p>');
    expect(text).toContain("wd-card-default");
  });

  it("marks warning and success cards and accepts an extra class", () => {
    const warn = html(
      <DetailSection title="a" tone="warn" className="wd-card-paper">
        x
      </DetailSection>,
    );
    expect(warn).toContain("wd-card-warn");
    expect(warn).toContain("wd-card-paper");
    expect(html(<DetailSection title="a" tone="success">x</DetailSection>)).toContain(
      "wd-card-success",
    );
  });

  it("skips the icon, description and aside when they are not given", () => {
    const text = html(<DetailSection title="Chỉ tiêu đề">x</DetailSection>);
    expect(text).not.toContain("wd-card-icon");
    expect(text).not.toContain("wd-card-aside");
    expect(text).not.toContain("<p>");
  });
});

describe("NextStep", () => {
  it("announces the next step politely with a title and an optional explanation", () => {
    const text = html(
      <NextStep tone="warn" icon={<i>!</i>} title="Cần chọn nhóm duyệt">
        Chọn một nhóm rồi bấm Phân công.
      </NextStep>,
    );
    expect(text).toContain('role="status"');
    expect(text).toContain("wd-next-warn");
    expect(text).toContain("<strong>Cần chọn nhóm duyệt</strong>");
    expect(text).toContain("<p>Chọn một nhóm rồi bấm Phân công.</p>");
  });

  it("renders only the title when there is no explanation", () => {
    const text = html(<NextStep title="Xong rồi" />);
    expect(text).toContain("wd-next-info");
    expect(text).not.toContain("<p>");
  });
});

describe("Chip", () => {
  it("defaults to neutral and can carry a tooltip", () => {
    expect(html(<Chip>Nhãn</Chip>)).toContain("wd-chip-neutral");
    const text = html(
      <Chip tone="danger" title="Giải thích">
        Lỗi
      </Chip>,
    );
    expect(text).toContain("wd-chip-danger");
    expect(text).toContain('title="Giải thích"');
  });
});

describe("Timeline", () => {
  it("keeps the given order and renders title, chips, time, note and actions of each step", () => {
    const text = html(
      <Timeline
        label="Lịch sử xét duyệt"
        items={[
          {
            key: "a",
            tone: "done",
            title: "Vòng 2",
            chips: <Chip tone="success">Đã duyệt</Chip>,
            meta: "10:00 02/11/2026",
            body: "Đề cương đạt yêu cầu.",
            actions: <a href="/x">Xem nội dung</a>,
          },
          { key: "b", title: "Vòng 1" },
        ]}
      />,
    );
    expect(text).toContain('aria-label="Lịch sử xét duyệt"');
    expect(text.indexOf("Vòng 2") < text.indexOf("Vòng 1")).toBe(true);
    expect(text).toContain("wd-tl-done");
    expect(text).toContain("wd-tl-idle");
    expect(text).toContain("Đã duyệt");
    expect(text).toContain('<p class="wd-tl-meta">10:00 02/11/2026</p>');
    expect(text).toContain('<div class="wd-tl-text">Đề cương đạt yêu cầu.</div>');
    expect(text).toContain('<div class="wd-tl-actions"><a href="/x">Xem nội dung</a></div>');
    expect(count(text, "<li ")).toBe(2);
    expect(count(text, 'class="wd-tl-actions"')).toBe(1);
  });
});

describe("TechDetails", () => {
  it("is collapsed by default so beginners are not shown raw codes", () => {
    const text = html(
      <TechDetails
        description="Dùng khi cần đối chiếu."
        items={[{ label: "Mã đề cương", value: "p-1" }]}
      />,
    );
    expect(text).toContain("<summary>Thông tin kỹ thuật</summary>");
    expect(text).not.toContain("<details open");
    expect(text).toContain("Dùng khi cần đối chiếu.");
    expect(text).toContain("<dt>Mã đề cương</dt><dd>p-1</dd>");
  });
});

describe("EmptyNote", () => {
  it("shows a plain note", () => {
    expect(html(<EmptyNote>Chưa có dữ liệu.</EmptyNote>)).toBe(
      '<p class="wd-note">Chưa có dữ liệu.</p>',
    );
  });
});
