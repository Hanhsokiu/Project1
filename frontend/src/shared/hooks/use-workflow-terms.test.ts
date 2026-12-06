import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  invalidateWorkflowTerms,
  preferredWorkflowTerm,
  termListStatus,
  type WorkflowTerm,
} from "./use-workflow-terms";

describe("workflow term synchronization", () => {
  const terms: WorkflowTerm[] = [
    { id: "old", name: "Đợt trước", status: "IN_PROGRESS" },
    { id: "new", name: "Đợt Khoa vừa tạo", status: "DRAFT" },
  ];
  it("keeps the selected new term even if the API returns an older term first", () => {
    expect(preferredWorkflowTerm(terms, "new")?.id).toBe("new");
  });
  it("falls back only to a term inside the returned academic scope", () => {
    expect(preferredWorkflowTerm(terms, "outside-scope")?.id).toBe("old");
    expect(preferredWorkflowTerm([], "new")).toBeUndefined();
  });
  it("invalidates every account's workflow term lists and dependent options after a term mutation", async () => {
    const client = new QueryClient();
    const keys = [
      ["review-group-terms", "faculty"],
      ["proposal-review-terms", "faculty"],
      ["proposal-review-terms", "student"],
      ["review-group-options", "new"],
      ["proposal-review-options", "new"],
      ["progress-options"],
    ];
    for (const key of keys) client.setQueryData(key, terms);
    client.setQueryData(["unrelated"], "keep");
    await invalidateWorkflowTerms(client);
    for (const key of keys)
      expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(["unrelated"])?.isInvalidated).toBe(false);
    client.clear();
  });
});

describe("term picker status", () => {
  it("shows loading until the first answer arrives", () => {
    expect(termListStatus({ data: undefined, isError: false })).toBe("loading");
  });
  it("tells an empty account scope apart from a failed request", () => {
    expect(termListStatus({ data: [], isError: false })).toBe("empty");
    expect(termListStatus({ data: undefined, isError: true })).toBe("error");
  });
  it("keeps using the previous list when only a background refresh fails", () => {
    expect(termListStatus({ data: [{ id: "t" }], isError: true })).toBe("ready");
  });
});
