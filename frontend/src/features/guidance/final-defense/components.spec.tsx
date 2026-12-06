import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { FinalDefenseView } from "@doan/shared";
import {
  AdvisorDecisionForm,
  AdvisorSummaryForm,
  FinalTrack,
  finalBlockerLabel,
  finalHistoryLabel,
  finalNextStep,
  finalPerspective,
  finalStatusLabel,
  finalStatusTone,
  finalTrack,
  formatBytes,
  ActionBlockedNotice,
} from "./components";

const view = {
  proposalId: "synthetic",
  revision: 2,
  versions: [{ id: "synthetic-version" }],
  summary: null,
  policy: { scoreStep: 0.5, rubric: null },
  permissions: { review: true, decide: true },
} as unknown as FinalDefenseView;

/** Hồ sơ giả có đủ các trường mà phần trình bày đọc; `over` ghi đè từng trường. */
const record = (over: Record<string, unknown> = {}) =>
  ({
    proposalId: "p-1",
    revision: 3,
    status: "PENDING",
    versions: [],
    summary: null,
    decision: null,
    blockers: [],
    actionBlockers: {},
    policy: { scoreStep: 0.5, rubric: null },
    permissions: {
      upload: false,
      review: false,
      decide: false,
      download: true,
    },
    ...over,
  }) as unknown as FinalDefenseView;
const pdf = {
  id: "v-1",
  sequence: 1,
  name: "bao-cao.pdf",
  sizeBytes: 2048,
  submittedAt: "2026-12-01T10:00:00.000Z",
};
/** Thẻ `<input>` của một lựa chọn radio, để kiểm tra có `checked` hay không. */
const radioTag = (html: string, value: string) => {
  const at = html.indexOf(`value="${value}"`);
  const start = html.lastIndexOf("<input", at);
  return html.slice(start, html.indexOf(">", at) + 1);
};

describe("UC17 advisor forms", () => {
  it("explains a disabled action with its actual blocker instead of a missing-summary guess", () => {
    const blocked = {
      ...view,
      blockers: ["UC17_NOT_ENABLED"],
      permissions: { ...view.permissions, decide: false },
      actionBlockers: { decide: ["UC17_NOT_ENABLED"] },
    } as FinalDefenseView;
    const html = renderToStaticMarkup(
      <ActionBlockedNotice view={blocked} action="decide" />,
    );
    expect(html).toContain("Nhóm chưa bật thao tác ghi UC17");
    expect(html).not.toContain("Cần lưu nhận xét");
  });
  it("reloads saved rubric values, rejection selection and reason", () => {
    const saved = {
      ...view,
      policy: {
        ...view.policy!,
        rubric: [{ key: "work", label: "Work", maxScore: 10, weight: 1 }],
      },
      summary: { current: true, criterionScores: { work: 8 } },
      decision: { current: true, status: "REJECTED", reason: "Lý do đã lưu" },
    };
    expect(
      renderToStaticMarkup(
        <AdvisorSummaryForm view={saved} pending={false} submit={() => {}} />,
      ),
    ).toContain('value="8"');
    const html = renderToStaticMarkup(
      <AdvisorDecisionForm view={saved} pending={false} submit={() => {}} />,
    );
    expect(html).toContain("Lý do đã lưu");
    expect(radioTag(html, "REJECTED")).toContain("checked");
    expect(radioTag(html, "CONFIRMED")).not.toContain("checked");
  });
  it("collects a scale-10 score using the configured step and a separate decision", () => {
    const html = renderToStaticMarkup(
      <AdvisorSummaryForm view={view} pending={false} submit={() => {}} />,
    );
    expect(html).toContain('max="10"');
    expect(html).toContain('step="0.5"');
    expect(html).toContain("Nhận xét tổng kết");
    expect(html).not.toContain('value="CONFIRMED"');
    const decision = renderToStaticMarkup(
      <AdvisorDecisionForm view={view} pending={false} submit={() => {}} />,
    );
    expect(decision).toContain('value="CONFIRMED"');
    expect(decision).toContain('value="REJECTED"');
    expect(decision).toContain("Lý do quyết định");
  });
  it("blocks controls while a write is pending or backend permissions deny the action", () => {
    expect(
      renderToStaticMarkup(
        <AdvisorSummaryForm view={view} pending submit={() => {}} />,
      ),
    ).toContain("<fieldset disabled");
    const disabled = {
      ...view,
      permissions: { ...view.permissions, decide: false },
    };
    expect(
      renderToStaticMarkup(
        <AdvisorDecisionForm
          view={disabled}
          pending={false}
          submit={() => {}}
        />,
      ),
    ).toContain("<fieldset disabled");
  });
  it("renders configured rubric criteria instead of inserting a fixed rubric", () => {
    const configured = {
      ...view,
      policy: {
        ...view.policy!,
        rubric: [
          { key: "test", label: "Tiêu chí được duyệt", maxScore: 5, weight: 1 },
        ],
      },
    };
    const html = renderToStaticMarkup(
      <AdvisorSummaryForm
        view={configured}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(html).toContain("Tiêu chí được duyệt");
    expect(html).toContain('max="5"');
  });
  it("shows each criterion's maximum and weight so the advisor can score without guessing", () => {
    const configured = {
      ...view,
      policy: {
        ...view.policy!,
        rubric: [
          { key: "a", label: "Nội dung", maxScore: 6, weight: 0.6 },
          { key: "b", label: "Trình bày", maxScore: 4, weight: 0.4 },
        ],
      },
    };
    const html = renderToStaticMarkup(
      <AdvisorSummaryForm
        view={configured}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(html).toContain("Tối đa 6 điểm");
    expect(html).toContain("trọng số 60%");
    expect(html).toContain("Tối đa 4 điểm");
    expect(html).toContain("trọng số 40%");
  });
  it("locks the summary form until the student has uploaded a PDF", () => {
    const html = renderToStaticMarkup(
      <AdvisorSummaryForm
        view={{ ...view, versions: [] } as FinalDefenseView}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(html).toContain("<fieldset disabled");
  });
  it("distinguishes stale/legacy decisions from an effective confirmation", () => {
    expect(finalStatusLabel("STALE")).toBe("Cần GVHD xem xét lại");
    expect(finalStatusLabel("LEGACY_UNVERIFIED")).toContain("đối soát");
    expect(finalStatusLabel("CONFIRMED")).toBe("GVHD đồng ý");
  });
});

describe("UC17 decision choices", () => {
  it("offers confirmation and rejection as two radio cards, confirmation first", () => {
    const html = renderToStaticMarkup(
      <AdvisorDecisionForm
        view={record({ versions: [pdf], permissions: { decide: true } })}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain("Đồng ý cho bảo vệ");
    expect(html).toContain("Không đồng ý");
    expect(radioTag(html, "CONFIRMED")).toContain("checked");
    expect(radioTag(html, "REJECTED")).not.toContain("checked");
    expect(html).not.toContain("is-disabled");
  });
  it("keeps the note optional while confirming and asks for a reason when rejecting", () => {
    const confirming = renderToStaticMarkup(
      <AdvisorDecisionForm
        view={record({ versions: [pdf], permissions: { decide: true } })}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(confirming).toContain("Ghi chú quyết định");
    expect(confirming).not.toContain("Lý do không đồng ý");
    const rejected = renderToStaticMarkup(
      <AdvisorDecisionForm
        view={record({
          versions: [pdf],
          permissions: { decide: true },
          decision: {
            current: true,
            status: "REJECTED",
            reason: "Thiếu kiểm thử",
          },
        })}
        pending={false}
        submit={() => {}}
      />,
    );
    expect(rejected).toContain("Lý do không đồng ý");
    expect(rejected).toContain("Bắt buộc.");
  });
  it("greys the choices out and explains why when the account may not decide", () => {
    const view = record({
      versions: [pdf],
      actionBlockers: { decide: ["OFFICIAL_ADVISOR_REQUIRED"] },
    });
    const html = renderToStaticMarkup(
      <AdvisorDecisionForm view={view} pending={false} submit={() => {}} />,
    );
    expect(html).toContain("<fieldset disabled");
    expect(html).toContain("is-disabled");
    expect(html).toContain("Chỉ GVHD chính thức của hồ sơ");
  });
  it("shows a saving notice instead of a blocker while the request is running", () => {
    const html = renderToStaticMarkup(
      <AdvisorDecisionForm
        view={record({ versions: [pdf], permissions: { decide: true } })}
        pending
        submit={() => {}}
      />,
    );
    expect(html).toContain("<fieldset disabled");
    expect(html).toContain("Đang lưu hồ sơ, vui lòng chờ");
  });
});

describe("UC17 blocker notices", () => {
  it("says it is saving while a write is pending", () => {
    const html = renderToStaticMarkup(
      <ActionBlockedNotice view={record()} action="review" pending />,
    );
    expect(html).toContain("Đang lưu hồ sơ, vui lòng chờ");
    expect(html).not.toContain("Chưa thể thao tác vì");
  });
  it("renders nothing for an action the account may perform", () => {
    expect(
      renderToStaticMarkup(
        <ActionBlockedNotice
          view={record({ permissions: { review: true } })}
          action="review"
        />,
      ),
    ).toBe("");
  });
  it("lists every blocker of the action in plain Vietnamese", () => {
    const html = renderToStaticMarkup(
      <ActionBlockedNotice
        view={record({
          actionBlockers: { upload: ["TERM_003", "OWNER_STUDENT_REQUIRED"] },
        })}
        action="upload"
      />,
    );
    expect(html).toContain("Chưa thể thao tác vì:");
    expect(html).toContain("Giai đoạn FINAL chưa mở");
    expect(html).toContain("Chỉ sinh viên sở hữu hồ sơ được nộp PDF.");
  });
  it("does not repeat reasons that the record-level banner already shows", () => {
    const mixed = record({
      blockers: ["TERM_003"],
      actionBlockers: { upload: ["TERM_003", "OWNER_STUDENT_REQUIRED"] },
    });
    const html = renderToStaticMarkup(
      <ActionBlockedNotice
        view={mixed}
        action="upload"
        hideCodes={mixed.blockers}
      />,
    );
    expect(html).not.toContain("Giai đoạn FINAL chưa mở");
    expect(html).toContain("Chỉ sinh viên sở hữu hồ sơ được nộp PDF.");
    const onlyGlobal = record({
      blockers: ["TERM_003"],
      actionBlockers: { upload: ["TERM_003"] },
    });
    expect(
      renderToStaticMarkup(
        <ActionBlockedNotice
          view={onlyGlobal}
          action="upload"
          hideCodes={onlyGlobal.blockers}
        />,
      ),
    ).toBe("");
  });
  it("falls back to a generic sentence when the backend names no reason", () => {
    const html = renderToStaticMarkup(
      <ActionBlockedNotice view={record()} action="decide" />,
    );
    expect(html).toContain("Tài khoản chưa được phép thực hiện thao tác này.");
  });
  it("prefers the term's own explanation for a closed FINAL window", () => {
    const closed = record({
      writeWindow: { reason: "Đã quá hạn nộp ngày 01/12/2026." },
    });
    expect(finalBlockerLabel("TERM_003", closed)).toBe(
      "Đã quá hạn nộp ngày 01/12/2026.",
    );
    expect(finalBlockerLabel("TERM_003", record())).toBe(
      "Giai đoạn FINAL chưa mở, đã hết hạn hoặc đợt đã khóa.",
    );
    expect(finalBlockerLabel("FINAL_PDF_REQUIRED", record())).toBe(
      "Sinh viên chưa nộp PDF đồ án cuối hợp lệ.",
    );
    expect(finalBlockerLabel("SOMETHING_NEW", record())).toBe("SOMETHING_NEW");
  });
});

describe("final-defense presentation helpers", () => {
  it("picks one perspective from the account's roles", () => {
    expect(finalPerspective(["STUDENT"])).toBe("student");
    expect(finalPerspective(["LECTURER"])).toBe("advisor");
    expect(finalPerspective(["FACULTY"])).toBe("viewer");
    expect(finalPerspective([])).toBe("viewer");
  });
  it("lets a student-and-lecturer account follow the record's upload permission", () => {
    const own = record({ permissions: { upload: true } });
    const supervised = record({ permissions: { upload: false } });
    expect(finalPerspective(["STUDENT", "LECTURER"], own)).toBe("student");
    expect(finalPerspective(["STUDENT", "LECTURER"], supervised)).toBe(
      "advisor",
    );
    expect(finalPerspective(["STUDENT", "LECTURER"])).toBe("advisor");
  });
  it("formats sizes the way the weekly-report upload does", () => {
    expect(formatBytes(0)).toBe("0 byte");
    expect(formatBytes(512)).toBe("512 byte");
    expect(formatBytes(2048)).toBe("2.0 KiB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MiB");
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.NaN)).toBe("—");
  });
  it("colours each status: green agree, red disagree, yellow needs review", () => {
    expect(finalStatusTone("CONFIRMED")).toBe("success");
    expect(finalStatusTone("REJECTED")).toBe("danger");
    expect(finalStatusTone("STALE")).toBe("warn");
    expect(finalStatusTone("LEGACY_UNVERIFIED")).toBe("warn");
    expect(finalStatusTone("PENDING")).toBe("info");
    expect(finalStatusTone("HIDDEN")).toBe("neutral");
    expect(finalStatusTone("UNKNOWN")).toBe("neutral");
  });
  it("names history entries in everyday words", () => {
    expect(finalHistoryLabel("FINAL_PDF_SUBMITTED")).toBe(
      "Nộp phiên bản PDF mới",
    );
    expect(finalHistoryLabel("ADVISOR_SUMMARY_RECORDED")).toBe(
      "Lưu nhận xét và điểm hướng dẫn",
    );
    expect(finalHistoryLabel("ADVISOR_DEFENSE_DECIDED")).toBe(
      "Lưu quyết định bảo vệ",
    );
    expect(finalHistoryLabel("SOMETHING_NEW")).toBe("Cập nhật hồ sơ");
  });
});

describe("final-defense next step", () => {
  it("tells a student to upload the PDF first", () => {
    const step = finalNextStep(
      record({ permissions: { upload: true } }),
      "student",
    );
    expect(step.icon).toBe("upload");
    expect(step.title).toBe("Việc của bạn: nộp PDF đồ án cuối");
    expect(step.text).toContain("Nộp phiên bản PDF mới");
  });
  it("warns a student who cannot upload instead of asking for the impossible", () => {
    const step = finalNextStep(record(), "student");
    expect(step.tone).toBe("warn");
    expect(step.title).toBe("Bạn chưa nộp được PDF đồ án cuối");
  });
  it("tells a student who has uploaded whether the advisor has commented yet", () => {
    expect(finalNextStep(record({ versions: [pdf] }), "student").title).toBe(
      "Bạn đã nộp PDF, đang chờ GVHD nhận xét",
    );
    expect(
      finalNextStep(
        record({ versions: [pdf], summary: { current: true } }),
        "student",
      ).title,
    ).toBe("GVHD đã nhận xét, đang chờ quyết định");
  });
  it("reports the advisor's decision to the student, with a way forward after a rejection", () => {
    expect(finalNextStep(record({ status: "CONFIRMED" }), "student").tone).toBe(
      "success",
    );
    const rejected = finalNextStep(
      record({ status: "REJECTED", permissions: { upload: true } }),
      "student",
    );
    expect(rejected.tone).toBe("warn");
    expect(rejected.text).toContain("nộp PDF mới");
    expect(
      finalNextStep(record({ status: "REJECTED" }), "student").text,
    ).not.toContain("nộp PDF mới");
    expect(finalNextStep(record({ status: "STALE" }), "student").title).toBe(
      "GVHD cần xem xét lại hồ sơ của bạn",
    );
  });
  it("walks the advisor through review, then decision", () => {
    expect(finalNextStep(record(), "advisor").title).toBe(
      "Sinh viên chưa nộp PDF đồ án cuối",
    );
    const review = finalNextStep(
      record({ versions: [pdf], permissions: { review: true, decide: true } }),
      "advisor",
    );
    expect(review.icon).toBe("review");
    expect(review.title).toBe("Việc của bạn: nhận xét tổng kết và cho điểm");
    const decide = finalNextStep(
      record({
        versions: [pdf],
        summary: { current: true },
        permissions: { review: true, decide: true },
      }),
      "advisor",
    );
    expect(decide.icon).toBe("decide");
    expect(decide.title).toBe("Việc của bạn: quyết định cho sinh viên bảo vệ");
  });
  it("tells a lecturer who is not the official advisor that this is view-only", () => {
    const step = finalNextStep(record({ versions: [pdf] }), "advisor");
    expect(step.title).toBe("Bạn đang ở chế độ xem");
  });
  it("points the advisor to the decision block after a rejection or a stale decision", () => {
    expect(
      finalNextStep(
        record({ status: "REJECTED", permissions: { decide: true } }),
        "advisor",
      ).text,
    ).toContain("Quyết định của GVHD");
    const stale = finalNextStep(record({ status: "STALE" }), "advisor");
    expect(stale.tone).toBe("warn");
    expect(stale.icon).toBe("decide");
  });
  it("gives the faculty a read-only summary of where the record stands", () => {
    expect(finalNextStep(record(), "viewer").title).toBe(
      "Sinh viên chưa nộp PDF đồ án cuối",
    );
    expect(finalNextStep(record({ versions: [pdf] }), "viewer").title).toBe(
      "GVHD đang xử lý hồ sơ này",
    );
    expect(finalNextStep(record({ status: "CONFIRMED" }), "viewer").tone).toBe(
      "success",
    );
    expect(finalNextStep(record({ status: "HIDDEN" }), "viewer").title).toBe(
      "Tài khoản chưa được phép xem quyết định của GVHD",
    );
  });
});

describe("final-defense progress track", () => {
  const states = (
    v: FinalDefenseView,
    who: "student" | "advisor" = "advisor",
  ) => finalTrack(v, who).map((item) => item.state);
  it("moves the 'current' marker from the PDF to the review to the decision", () => {
    expect(states(record())).toEqual(["current", "idle", "idle"]);
    expect(states(record({ versions: [pdf] }))).toEqual([
      "done",
      "current",
      "idle",
    ]);
    expect(
      states(record({ versions: [pdf], summary: { current: true, score: 8 } })),
    ).toEqual(["done", "done", "current"]);
  });
  it("ends in done for an agreement and bad for a disagreement", () => {
    const base = { versions: [pdf], summary: { current: true, score: 8 } };
    expect(states(record({ ...base, status: "CONFIRMED" }))).toEqual([
      "done",
      "done",
      "done",
    ]);
    expect(states(record({ ...base, status: "REJECTED" }))).toEqual([
      "done",
      "done",
      "bad",
    ]);
  });
  it("flags an outdated review and decision for another look", () => {
    expect(
      states(
        record({
          versions: [pdf],
          summary: { current: false },
          status: "STALE",
        }),
      ),
    ).toEqual(["done", "warn", "warn"]);
  });
  it("speaks to the student as 'bạn' and to others as 'sinh viên'", () => {
    expect(finalTrack(record(), "student")[0].title).toBe(
      "Bạn nộp PDF đồ án cuối",
    );
    expect(finalTrack(record(), "advisor")[0].title).toBe(
      "Sinh viên nộp PDF đồ án cuối",
    );
  });
  it("quotes the saved score and the version number", () => {
    const items = finalTrack(
      record({ versions: [pdf], summary: { current: true, score: 8.5 } }),
      "advisor",
    );
    expect(items[0].detail).toContain("Phiên bản 1");
    expect(items[1].detail).toBe("Điểm hướng dẫn 8.5/10");
  });
  it("renders an ordered list with exactly one current step", () => {
    const html = renderToStaticMarkup(
      <FinalTrack view={record({ versions: [pdf] })} perspective="student" />,
    );
    expect(html).toContain('aria-label="Tiến trình hồ sơ"');
    expect(html).toContain('class="fd-track-item is-done"');
    expect(html.split('aria-current="step"').length - 1).toBe(1);
  });
});
