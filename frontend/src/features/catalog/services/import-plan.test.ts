import { describe, expect, it } from "vitest";
import type { ImportRowDto } from "./import-api";
import {
  describePlan,
  lecturerProfileLine,
  planSummary,
  plannedAction,
  rowsWithWarning,
  warningLabel,
} from "./import-plan";

const row = (over: Partial<ImportRowDto> = {}): ImportRowDto => ({
  rowNumber: 2,
  values: { studentCode: "001234567", fullName: "Nguyễn Văn An" },
  action: "CREATE",
  status: "VALID",
  errors: [],
  ...over,
});
const change = { field: "gpa", label: "GPA", from: "3.00", to: "3.50" };
const inTermRow = (changes = [change]) =>
  row({
    action: "SKIP",
    inTerm: true,
    changes,
    warnings: [{ code: "ALREADY_IN_TERM", message: "Đã có trong đợt này" }],
  });
const otherTermRow = row({
  action: "UPDATE",
  warnings: [
    {
      code: "IN_OTHER_TERM",
      message: "Đang thuộc đợt khác",
      terms: [{ code: "DA1", name: "Đợt 1", status: "IN_PROGRESS" }],
    },
  ],
});
const defaults = { inTerm: "SKIP", otherTerm: "INCLUDE" } as const;

describe("plannedAction mirrors the server's handling of warnings", () => {
  it("keeps the action decided at preview time by default", () => {
    expect(plannedAction(row(), defaults)).toBe("CREATE");
    expect(plannedAction(inTermRow(), defaults)).toBe("SKIP");
    expect(plannedAction(otherTermRow, defaults)).toBe("UPDATE");
  });
  it("updates a student already in the term only when asked and something differs", () => {
    const update = { inTerm: "UPDATE", otherTerm: "INCLUDE" } as const;
    expect(plannedAction(inTermRow(), update)).toBe("UPDATE");
    expect(plannedAction(inTermRow([]), update)).toBe("SKIP");
  });
  it("skips a student from another active term when asked", () => {
    expect(
      plannedAction(otherTermRow, { inTerm: "SKIP", otherTerm: "SKIP" }),
    ).toBe("SKIP");
  });
  it("never rewrites a row that has errors", () => {
    const bad = row({
      action: "ERROR",
      errors: [{ field: "gpa", code: "GPA_INVALID", message: "x" }],
      warnings: otherTermRow.warnings,
    });
    expect(plannedAction(bad, { inTerm: "UPDATE", otherTerm: "SKIP" })).toBe(
      "ERROR",
    );
  });
});

describe("planSummary", () => {
  const rows = [row(), row(), inTermRow(), otherTermRow, row({ action: "ERROR", errors: [{ field: "a", code: "b", message: "c" }] })];
  it("counts rows by what will happen with the default choices", () => {
    expect(planSummary(rows, defaults)).toEqual({
      create: 2,
      update: 1,
      skip: 1,
      error: 1,
    });
  });
  it("moves rows between buckets as the Faculty changes the choices", () => {
    expect(
      planSummary(rows, { inTerm: "UPDATE", otherTerm: "SKIP" }),
    ).toEqual({ create: 2, update: 1, skip: 1, error: 1 });
    expect(
      planSummary(rows, { inTerm: "UPDATE", otherTerm: "INCLUDE" }),
    ).toEqual({ create: 2, update: 2, skip: 0, error: 1 });
    expect(describePlan(planSummary(rows, defaults))).toBe(
      "tạo mới 2 · cập nhật 1 · bỏ qua 1",
    );
  });
});

describe("warnings", () => {
  it("lists only valid rows that carry a given warning", () => {
    const bad = row({
      errors: [{ field: "a", code: "b", message: "c" }],
      warnings: otherTermRow.warnings,
    });
    expect(
      rowsWithWarning([inTermRow(), otherTermRow, bad], "IN_OTHER_TERM"),
    ).toEqual([otherTermRow]);
    expect(rowsWithWarning([inTermRow(), otherTermRow], "ALREADY_IN_TERM")).toHaveLength(1);
  });
  it("labels warnings briefly for the table", () => {
    expect(warningLabel(inTermRow().warnings![0])).toBe("Đã có trong đợt");
    expect(warningLabel(otherTermRow.warnings![0])).toBe("Đang ở đợt DA1");
    expect(
      warningLabel({
        code: "IN_OTHER_TERM",
        message: "m",
        terms: [
          { code: "DA1", name: "Đợt 1", status: "OPEN_REGISTRATION" },
          { code: "", name: "Đợt không mã", status: "DRAFT" },
        ],
      }),
    ).toBe("Đang ở đợt DA1, Đợt không mã");
    expect(warningLabel({ code: "IN_OTHER_TERM", message: "m" })).toBe(
      "Đang ở đợt khác",
    );
  });
});

describe("lecturerProfileLine", () => {
  it("shows only the columns the file filled in, with Vietnamese labels", () => {
    expect(
      lecturerProfileLine({
        fullName: "x",
        title: "Giảng viên chính",
        academicDegree: "DOCTOR",
        academicRank: "ASSOCIATE_PROFESSOR",
      }),
    ).toBe("Chức danh: Giảng viên chính · Học vị: Tiến sĩ · Học hàm: Phó giáo sư");
    expect(lecturerProfileLine({ fullName: "x", academicDegree: "MASTER" })).toBe(
      "Học vị: Thạc sĩ",
    );
    expect(lecturerProfileLine({ fullName: "x", title: null })).toBe("");
  });
  it("passes an unknown code through instead of hiding it", () => {
    expect(
      lecturerProfileLine({ fullName: "x", academicRank: "LEGACY" }),
    ).toBe("Học hàm: LEGACY");
  });
});
