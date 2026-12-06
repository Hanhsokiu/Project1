import React from "react";
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DossierFinalizeSchema,
  DossierReceiptSchema,
  emptyProposalContent,
} from "@doan/shared";
import type { DossierPrintSnapshot, DossierView } from "@doan/shared";
import {
  DossierSnapshotPreview,
  DossierStatus,
  dossierStateLabel,
} from "./components";
const base = {
  proposalStatus: "APPROVED",
  state: "FINALIZED",
  currentFinalization: {
    versionNumber: 2,
    finalizedAt: "2026-10-22T00:00:00Z",
    pdfGeneratedAt: null,
  },
  receipt: null,
} as DossierView;
describe("Step 7 dossier presentation", () => {
  it("separates approval/finalization/PDF and physical receipt", () => {
    const html = renderToStaticMarkup(<DossierStatus dossier={base} />);
    expect(html).toContain("Đã được duyệt");
    expect(html).toContain("v2");
    expect(html).toContain("Chưa tạo");
    expect(html).toContain("Chưa ghi nhận");
  });
  it("generating a PDF never presents paper as received", () => {
    const html = renderToStaticMarkup(
      <DossierStatus
        dossier={{
          ...base,
          currentFinalization: {
            ...base.currentFinalization!,
            pdfGeneratedAt: "2026-10-22Z",
          },
        }}
      />,
    );
    expect(html).toContain("Đã tạo từ snapshot đã chốt");
    expect(html).toContain("Chưa ghi nhận");
  });
  it("uses explicit received/reopened labels and validates stale/revision inputs", () => {
    expect(dossierStateLabel("RECEIVED")).toBe("Đã tiếp nhận bản giấy");
    expect(dossierStateLabel("REOPENED")).toBe("Đã mở lại");
    expect(
      DossierFinalizeSchema.safeParse({ approvedVersionId: "v" }).success,
    ).toBe(false);
    expect(
      DossierReceiptSchema.safeParse({
        expectedRevision: -1,
        finalizationId: "f",
      }).success,
    ).toBe(false);
  });
});

const count = (text: string, part: string) => text.split(part).length - 1;
const steps = (html: string) =>
  [...html.matchAll(/wd-track-step is-(done|current|todo)/g)].map((m) => m[1]);
const render = (dossier: DossierView, action?: React.ReactNode) =>
  renderToStaticMarkup(<DossierStatus dossier={dossier} action={action} />);

describe("Dossier progress tracker", () => {
  it("marks approval done and finalization as the step to do next", () => {
    const html = render({
      ...base,
      state: "DRAFT",
      currentFinalization: null,
    } as DossierView);
    expect(steps(html)).toEqual(["done", "current", "todo", "todo"]);
    expect(count(html, 'aria-current="step"')).toBe(1);
    expect(html).toContain("Chưa chốt");
    expect(html).toContain("Khoa xác nhận lớp/ngành và chốt đúng phiên bản được duyệt");
    expect(html).toContain("(đã xong)");
    expect(html).toContain("(bước hiện tại)");
    expect(html).toContain("(chưa đến)");
  });

  it("starts at approval while the proposal is not approved yet", () => {
    const html = render({
      ...base,
      proposalStatus: "UNDER_REVIEW",
      state: "DRAFT",
      currentFinalization: null,
    } as DossierView);
    expect(steps(html)).toEqual(["current", "todo", "todo", "todo"]);
    expect(html).toContain("Chưa đủ điều kiện chốt");
    expect(html).toContain("Đề cương cần được duyệt trước khi Khoa chốt hồ sơ chính thức.");
  });

  it("asks for the PDF after finalization and for the paper copy after the PDF", () => {
    const finalized = render(base);
    expect(steps(finalized)).toEqual(["done", "done", "current", "todo"]);
    expect(finalized).toContain("tải PDF từ bản đã chốt để in");
    const withPdf = render({
      ...base,
      currentFinalization: { ...base.currentFinalization!, pdfGeneratedAt: "2026-10-22T01:00:00Z" },
    } as DossierView);
    expect(steps(withPdf)).toEqual(["done", "done", "done", "current"]);
    expect(withPdf).toContain("sinh viên nộp bản giấy đã ký cho Khoa");
  });

  it("is complete only once the Faculty has recorded the paper copy", () => {
    const html = render({
      ...base,
      state: "RECEIVED",
      currentFinalization: { ...base.currentFinalization!, pdfGeneratedAt: "2026-10-22T01:00:00Z" },
      receipt: { id: "r", finalizationId: "f", receivedAt: "2026-10-25T02:30:00Z", receivedByUserId: "u", note: null },
    } as DossierView);
    expect(steps(html)).toEqual(["done", "done", "done", "done"]);
    expect(count(html, 'aria-current="step"')).toBe(0);
    expect(count(html, "Việc tiếp theo</em>")).toBe(0);
    expect(html).toContain("Đã tiếp nhận bản giấy");
    expect(html).toContain("Hồ sơ đã hoàn tất: Khoa đã tiếp nhận bản giấy.");
    expect(html).toContain("09:30 25/10/2026");
  });

  it("flags only one step as the next one", () => {
    expect(count(render(base), "Việc tiếp theo</em>")).toBe(1);
  });

  it("asks for reconciliation instead of guessing when the dossier state is unknown", () => {
    const html = render({ ...base, state: null, currentFinalization: null } as DossierView);
    expect(html).toContain("Hồ sơ cần đối soát");
    expect(html).toContain("Dữ liệu hồ sơ cần được đối soát");
  });

  it("shows times in Vietnam time and never 'Invalid Date'", () => {
    expect(render(base)).toContain("07:00 22/10/2026");
    const broken = render({
      ...base,
      currentFinalization: { ...base.currentFinalization!, finalizedAt: "không phải ngày" },
    } as DossierView);
    expect(broken).toContain("v2 · không phải ngày");
    expect(broken).not.toContain("Invalid Date");
  });

  it("renders the optional action next to the heading", () => {
    expect(render(base, <button>Tải lại</button>)).toContain(
      '<div class="wd-card-aside"><button>Tải lại</button></div>',
    );
    expect(render(base)).not.toContain("wd-card-aside");
  });
});

const snapshot: DossierPrintSnapshot = {
  schemaVersion: 1,
  title: "Hệ thống quản lý thư viện",
  termName: "Đợt 1/2026",
  student: {
    id: "s",
    name: "Nguyễn Văn An",
    code: "225140010",
    className: "CNTT1-K64",
    majorName: "Công nghệ thông tin",
    trainingSystem: "Đại học chính quy",
    cohort: null,
    phone: null,
    email: "an@st.utc.edu.vn",
  },
  advisor: { id: "l", name: "TS. Trần Văn Hùng", department: "Bộ môn CNPM", phone: null },
  academicProfileRevision: 1,
  assignmentId: "a",
  assignmentRevision: 1,
  topicRevision: 1,
  content: { ...emptyProposalContent, objectives: "<script>alert(1)</script>" },
};

describe("Dossier printed sheet preview", () => {
  const html = renderToStaticMarkup(<DossierSnapshotPreview snapshot={snapshot} />);

  it("shows who the sheet is for and who advises", () => {
    expect(html).toContain("Đề cương đồ án · Đợt 1/2026");
    expect(html).toContain("<h3>Hệ thống quản lý thư viện</h3>");
    expect(html).toContain("Nguyễn Văn An · 225140010");
    expect(html).toContain("CNTT1-K64");
    expect(html).toContain("TS. Trần Văn Hùng");
    expect(html).toContain("Bộ môn CNPM");
    expect(html).toContain("an@st.utc.edu.vn");
  });

  it("says 'Chưa có dữ liệu' for contact details missing from older snapshots", () => {
    // Khóa, số điện thoại sinh viên, số điện thoại GVHD và email GVHD đều thiếu.
    expect(count(html, "<dd>Chưa có dữ liệu</dd>")).toBe(4);
  });

  it("keeps four signature boxes and says no signature exists on the system", () => {
    for (const signer of ["Trưởng Khoa", "Trưởng Bộ môn", "Giảng viên hướng dẫn", "Sinh viên"])
      expect(html).toContain(`<strong>${signer}</strong>`);
    expect(count(html, 'class="wd-sign-box"')).toBe(4);
    expect(html).toContain("Chưa có chữ ký trên hệ thống.");
  });

  it("escapes the proposal text instead of running it", () => {
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("omits the term from the heading when the snapshot has none", () => {
    const text = renderToStaticMarkup(
      <DossierSnapshotPreview snapshot={{ ...snapshot, termName: "" }} />,
    );
    expect(text).toContain("Đề cương đồ án</span>");
  });
});
