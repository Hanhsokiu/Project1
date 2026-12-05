import { describe, expect, it } from "vitest";
import { termScopeHints } from "./term-scope-hints";

describe("why an account sees no term on workflow pages", () => {
  it("tells faculty they see every term by default and where to add one", () => {
    const [hint, ...rest] = termScopeHints(["FACULTY"], false);
    expect(hint).toContain("mọi đợt và mọi bộ môn");
    expect(hint).toContain("Kỳ học & đợt đồ án");
    expect(hint).toContain("giới hạn phạm vi riêng");
    expect(rest).toEqual([]);
  });
  it("tells lecturers what is needed, depending on the workflow", () => {
    expect(termScopeHints(["LECTURER"], false)[0]).toContain("nhóm duyệt");
    const guidance = termScopeHints(["LECTURER"], true)[0];
    expect(guidance).toContain("danh sách giảng viên");
    expect(guidance).not.toContain("nhóm duyệt");
  });
  it("tells students they must be on the term roster", () => {
    expect(termScopeHints(["STUDENT"], false)).toEqual([
      "Sinh viên cần có tên trong danh sách tham gia của đợt.",
    ]);
  });
  it("combines hints for accounts holding several roles and stays silent for others", () => {
    expect(termScopeHints(["FACULTY", "LECTURER"], true)).toHaveLength(2);
    expect(termScopeHints(["ADMIN"], false)).toEqual([]);
  });
});
