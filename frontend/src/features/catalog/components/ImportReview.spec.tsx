import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ImportRowDto } from "../services/import-api";
import {
  ImportChoicePanel,
  ImportRowNotes,
  INITIAL_CHOICES,
  choicesComplete,
  toConfirmOptions,
} from "./ImportReview";

const row = (over: Partial<ImportRowDto> = {}): ImportRowDto => ({
  rowNumber: 2,
  values: { studentCode: "001234567", fullName: "Nguyễn Văn An" },
  action: "CREATE",
  status: "VALID",
  errors: [],
  ...over,
});
const change = { field: "gpa", label: "GPA", from: "3.00", to: "3.50" };
const inTermRow = row({
  action: "SKIP",
  inTerm: true,
  changes: [change],
  warnings: [{ code: "ALREADY_IN_TERM", message: "Đã có trong đợt này" }],
});
const otherTermRow = row({
  action: "UPDATE",
  changes: [],
  warnings: [
    {
      code: "IN_OTHER_TERM",
      message: "Đang thuộc đợt khác",
      terms: [{ code: "DA1", name: "Đợt 1", status: "IN_PROGRESS" }],
    },
  ],
});
const defaults = { inTerm: "SKIP", otherTerm: "INCLUDE" } as const;
const render = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("ImportChoicePanel", () => {
  it("renders nothing when no row collides with an existing student", () => {
    expect(
      render(
        <ImportChoicePanel
          rows={[row(), row()]}
          choices={INITIAL_CHOICES}
          onChange={() => {}}
        />,
      ),
    ).toBe("");
  });
  it("asks about students already in the term, defaulting to skipping them", () => {
    const html = render(
      <ImportChoicePanel
        rows={[inTermRow]}
        choices={INITIAL_CHOICES}
        onChange={() => {}}
      />,
    );
    expect(html).toContain("1 sinh viên đã có trong đợt này");
    expect(html).toContain("Cập nhật thông tin theo tệp");
    expect(html).toContain("1 sinh viên có thông tin khác hồ sơ");
    expect(html).not.toContain("đang thuộc đợt khác");
    // Chỉ có một lựa chọn "bỏ qua" được chọn sẵn.
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toContain("import-choice-option selected");
  });
  it("forces an explicit choice for students that belong to another active term", () => {
    const rows = [otherTermRow];
    const empty = render(
      <ImportChoicePanel rows={rows} choices={INITIAL_CHOICES} onChange={() => {}} />,
    );
    expect(empty).toContain("1 sinh viên đang thuộc đợt khác còn hiệu lực");
    expect(empty).toContain("Chọn một cách xử lý để có thể xác nhận nhập");
    expect(empty).not.toContain('checked=""');
    const chosen = render(
      <ImportChoicePanel
        rows={rows}
        choices={{ inTerm: "SKIP", otherTerm: "SKIP" }}
        onChange={() => {}}
      />,
    );
    expect(chosen).not.toContain("Chọn một cách xử lý");
    expect(chosen.match(/checked=""/g)).toHaveLength(1);
  });
  it("disables the radios while a request is running", () => {
    const html = render(
      <ImportChoicePanel
        rows={[inTermRow, otherTermRow]}
        choices={defaults}
        onChange={() => {}}
        disabled
      />,
    );
    expect(html.match(/<fieldset[^>]*disabled/g)).toHaveLength(2);
  });
});

describe("choices helpers", () => {
  it("only requires the other-term choice when such students exist", () => {
    expect(choicesComplete([row(), inTermRow], INITIAL_CHOICES)).toBe(true);
    expect(choicesComplete([otherTermRow], INITIAL_CHOICES)).toBe(false);
    expect(
      choicesComplete([otherTermRow], { inTerm: "SKIP", otherTerm: "SKIP" }),
    ).toBe(true);
  });
  it("turns an undecided choice into the server's compatible default", () => {
    expect(toConfirmOptions(INITIAL_CHOICES)).toEqual({
      inTerm: "SKIP",
      otherTerm: "INCLUDE",
    });
    expect(toConfirmOptions({ inTerm: "UPDATE", otherTerm: "SKIP" })).toEqual({
      inTerm: "UPDATE",
      otherTerm: "SKIP",
    });
  });
});

describe("ImportRowNotes", () => {
  it("shows the status and a short chip for each warning", () => {
    const html = render(
      <ImportRowNotes row={otherTermRow} completed={false} options={defaults} />,
    );
    expect(html).toContain("Hợp lệ");
    expect(html).toContain("Đang ở đợt DA1");
    expect(html).toContain('title="Đang thuộc đợt khác"');
  });
  it("lists what an update would overwrite only when the row will be updated", () => {
    const skipped = render(
      <ImportRowNotes row={inTermRow} completed={false} options={defaults} />,
    );
    expect(skipped).toContain("Đã có trong đợt");
    expect(skipped).not.toContain("GPA");
    const updated = render(
      <ImportRowNotes
        row={inTermRow}
        completed={false}
        options={{ inTerm: "UPDATE", otherTerm: "INCLUDE" }}
      />,
    );
    expect(updated).toContain("Thông tin sẽ được cập nhật");
    expect(updated).toContain("3.00 → 3.50");
  });
  it("says so when the profile already matches the file", () => {
    const html = render(
      <ImportRowNotes row={otherTermRow} completed={false} options={defaults} />,
    );
    expect(html).toContain("Hồ sơ đã khớp với tệp, chỉ thêm vào đợt này");
  });
  it("reports the recorded outcome once the job is finished", () => {
    const html = render(
      <ImportRowNotes
        row={{ ...inTermRow, action: "UPDATE", status: "IMPORTED" }}
        completed
        options={defaults}
      />,
    );
    expect(html).toContain("Đã nhập");
    expect(html).toContain("Thông tin đã cập nhật");
    expect(html).toContain("3.00 → 3.50");
  });
  it("marks a skipped row as skipped after the job finished", () => {
    const html = render(
      <ImportRowNotes
        row={{ ...inTermRow, action: "SKIP", status: "SKIPPED" }}
        completed
        options={defaults}
      />,
    );
    expect(html).toContain("Đã bỏ qua");
    expect(html).not.toContain("3.00 → 3.50");
  });
});
