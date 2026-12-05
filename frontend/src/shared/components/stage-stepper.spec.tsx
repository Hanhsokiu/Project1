import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { StageStepper, type Stage } from "./stage-stepper";

const stages: Stage[] = [
  { key: "a", title: "Bước A", icon: null, state: "done", to: "/a" },
  { key: "b", title: "Bước B", icon: null, state: "current", stateLabel: "Bạn đang ở đây" },
  { key: "c", title: "Bước C", icon: null, state: "upcoming", to: "/c" },
  { key: "d", title: "Bước D", icon: null, state: "upcoming", stateLabel: "Lời nhắc riêng", to: "/d" },
];

describe("StageStepper", () => {
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <StageStepper stages={stages} label="Các bước thử" />
    </MemoryRouter>,
  );

  it("is a labelled navigation list that marks the current step", () => {
    expect(html).toContain('aria-label="Các bước thử"');
    expect(html).toContain('aria-current="step"');
  });

  it("uses the default wording for a step state unless a label is given", () => {
    expect(html).toContain("Đã xong");
    expect(html).toContain("Sắp tới");
    expect(html).toContain("Bạn đang ở đây");
    expect(html).toContain("Lời nhắc riêng");
    // Nhãn tùy chỉnh thay thế nhãn mặc định của bước hiện tại.
    expect(html).not.toContain("Đang thực hiện");
  });

  it("links only the steps that have a destination", () => {
    expect(html).toContain('href="/a"');
    expect(html).toContain('href="/c"');
    expect(html).toContain('href="/d"');
    expect(html).not.toContain('href="/b"');
  });
});
