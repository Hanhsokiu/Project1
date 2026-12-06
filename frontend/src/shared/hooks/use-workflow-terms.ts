import { useQuery, type QueryClient } from "@tanstack/react-query";
import { httpClient } from "../api/http-client";
import { AUTH_API } from "../api/api-session";
import { getWorkspaceSelection } from "../data/store";
import type { TermStatus } from "../data/types";
import { useApiSession } from "./use-api-session";
import type { TermIdentity } from "../data/term-selection";

export type WorkflowTerm = TermIdentity & {
  status: TermStatus;
  canManage?: boolean;
};

/** Tình trạng danh sách đợt của ô "Đợt đồ án": đang tải, đã có đợt, chưa có đợt nào, hoặc lỗi. */
export type TermListStatus = "loading" | "ready" | "empty" | "error";

/**
 * Chỉ báo lỗi khi chưa có gì để hiển thị: nếu lần tải nền thất bại nhưng vẫn còn
 * danh sách cũ thì người dùng tiếp tục dùng danh sách đó.
 */
export function termListStatus(query: {
  data?: readonly unknown[];
  isError: boolean;
}): TermListStatus {
  if (query.data) return query.data.length ? "ready" : "empty";
  return query.isError ? "error" : "loading";
}

export function useWorkflowTerms(
  groups: boolean | "guidance" = false,
  enabled = true,
) {
  const user = useApiSession();
  return useQuery({
    queryKey: [
      groups === "guidance"
        ? "weekly-options"
        : groups
          ? "review-group-terms"
          : "proposal-review-terms",
      user?.id,
    ],
    enabled: enabled && (!AUTH_API || !!user),
    queryFn: async () =>
      (
        await httpClient.get<{ data: WorkflowTerm[] }>(
          groups === "guidance"
            ? "/weekly-plans/options"
            : groups
              ? "/review-group-options/terms"
              : "/proposal-review-options/terms",
        )
      ).data.data,
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 30000,
    meta: { ownsPolling: true },
  });
}

export function preferredWorkflowTerm(
  terms: WorkflowTerm[] | undefined,
  selectedId = getWorkspaceSelection().termId,
) {
  return terms?.find((term) => term.id === selectedId) ?? terms?.[0];
}

export async function invalidateWorkflowTerms(client: QueryClient) {
  await Promise.all(
    [
      "review-group-terms",
      "proposal-review-terms",
      "review-group-options",
      "proposal-review-options",
      "progress-options",
      "weekly-options",
      "weekly-plans",
      "weekly-summary",
      "weekly-coverage",
      "guidance-context",
    ].map((key) => client.invalidateQueries({ queryKey: [key] })),
  );
}
