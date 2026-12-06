import { describe, expect, it } from "vitest";
import { ConflictException } from "@nestjs/common";
import { LecturerQuotaValidator } from "./lecturer-quota.validator";

describe("LecturerQuotaValidator", () => {
  it("allows a quota that stays at or above the students being advised", () => {
    expect(LecturerQuotaValidator.violation(4, 6, 4)).toBeNull();
    expect(LecturerQuotaValidator.violation(5, 6, 4)).toBeNull();
    expect(LecturerQuotaValidator.violation(0, 3, 0)).toBeNull();
  });
  it("blocks lowering the quota below the advised students and says by how many", () => {
    const message = LecturerQuotaValidator.violation(3, 6, 4);
    expect(message).toContain("Chỉ tiêu 3");
    expect(message).toContain("(4)");
    expect(message).toContain("điều chỉnh phân công");
  });
  it("never blocks keeping or raising the quota, even when the lecturer is already over quota", () => {
    expect(LecturerQuotaValidator.violation(6, 6, 9)).toBeNull();
    expect(LecturerQuotaValidator.violation(8, 6, 9)).toBeNull();
  });
  it("treats a lecturer with no current quota as new and only compares with the load", () => {
    expect(LecturerQuotaValidator.violation(2, null, 0)).toBeNull();
    expect(LecturerQuotaValidator.violation(2, undefined, 3)).not.toBeNull();
  });
  it("assertNotBelowLoad throws a conflict for a violation and returns quietly otherwise", () => {
    expect(() => LecturerQuotaValidator.assertNotBelowLoad(2, 6, 4)).toThrow(
      ConflictException,
    );
    expect(() =>
      LecturerQuotaValidator.assertNotBelowLoad(4, 6, 4),
    ).not.toThrow();
  });
});
