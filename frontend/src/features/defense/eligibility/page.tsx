import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { EligibilityQuerySchema } from "@doan/shared";
import type {
  EligibilityDecision,
  EligibilityReview,
  EligibilityView,
} from "@doan/shared";
import { AUTH_API } from "../../../shared/api/api-session";
import { useApiSession } from "../../../shared/hooks/use-api-session";
import { preferredWorkflowTerm } from "../../../shared/hooks/use-workflow-terms";
import {
  Anchored,
  Button,
  Card,
  DefensePage,
  FilterPanel,
  Guide,
  ListPager,
  ListPanel,
  Loading,
  Notice,
  TermSelect,
  ToolbarField,
  Field,
  Actions,
} from "../defense-ui";
import { eligibilityApi as api } from "./api";
import {
  EligibilityCommandForm,
  EligibilityEvidence,
  EligibilityRows,
  eligibilityError,
  eligibilityLabels,
} from "./components";
import { useDebouncedValue } from "../../../shared/hooks/use-debounced-value";
import { keepPreviousForTerm } from "../../../shared/data/keep-previous";

const TITLE = "Xét điều kiện bảo vệ";
export function EligibilityPage() {
  return AUTH_API ? (
    <EligibilityContent />
  ) : (
    <DefensePage step="eligibility" title={TITLE}>
      <Notice>
        Xét điều kiện bảo vệ cần API và tài khoản của hệ thống nhóm.
      </Notice>
    </DefensePage>
  );
}
function EligibilityContent() {
  const user = useApiSession(),
    client = useQueryClient(),
    [params, setParams] = useSearchParams();
  const termId = params.get("termId") ?? "",
    requested = params.get("termStudentId") ?? "";
  const querySearch = useDebouncedValue(params.get("search") ?? "");
  const parsed = EligibilityQuerySchema.safeParse({
    termId,
    page: params.get("page") ?? 1,
    limit: 20,
    search: querySearch,
    preview: params.get("preview") || undefined,
    official: params.get("official") || undefined,
  });
  const query = parsed.success ? parsed.data : null;
  const [chosen, setChosen] = useState<EligibilityView[]>([]),
    [message, setMessage] = useState("");
  const keys = useRef(new Map<string, string>());
  const key = (action: string, body: unknown) => {
    const identity = JSON.stringify([
      user?.id,
      termId,
      requested,
      action,
      body,
    ]);
    if (!keys.current.has(identity))
      keys.current.set(identity, crypto.randomUUID());
    return keys.current.get(identity)!;
  };
  const terms = useQuery({
    queryKey: ["eligibility-terms", user?.id],
    queryFn: api.terms,
    enabled: !!user,
  });
  useEffect(() => {
    if (!termId && terms.data?.length)
      setParams(
        { termId: preferredWorkflowTerm(terms.data)!.id },
        { replace: true },
      );
  }, [termId, terms.data, setParams]);
  useEffect(() => {
    setChosen([]);
    setMessage("");
  }, [termId, user?.id]);
  const list = useQuery({
    queryKey: ["eligibility-list", user?.id, query],
    queryFn: () => api.list(query!),
    enabled: !!user && !!query,
    placeholderData: keepPreviousForTerm("eligibility-list", user?.id, termId),
  });
  const detail = useQuery({
    queryKey: ["eligibility-detail", user?.id, termId, requested],
    queryFn: () => api.detail(requested, termId),
    enabled: !!user && !!requested && !!query,
  });
  const mutation = useMutation({
    mutationFn: async (
      command:
        | {
            action: "review" | "decide";
            body: EligibilityReview | EligibilityDecision;
          }
        | { action: "finalize"; reason: string },
    ) => {
      if (command.action === "finalize") {
        if (!chosen.length || chosen.some((v) => v.termId !== termId))
          throw new Error("Chọn hồ sơ đúng đợt.");
        const body = {
          termId,
          reason: command.reason,
          members: chosen.map((v) => ({
            termStudentId: v.termStudentId,
            expectedRevision: v.revision,
            evidenceHash: v.evidenceHash,
          })),
        };
        return api.finalize(body, key("finalize", body));
      }
      if (
        !detail.data ||
        detail.data.termId !== termId ||
        detail.data.termStudentId !== requested
      )
        throw new Error("Tải lại đúng hồ sơ.");
      return command.action === "review"
        ? api.review(
            requested,
            command.body as EligibilityReview,
            key("review", command.body),
          )
        : api.decide(
            requested,
            command.body as EligibilityDecision,
            key("decide", command.body),
          );
    },
    onMutate: () => setMessage(""),
    onSuccess: async () => {
      setMessage("Đã lưu thao tác của Khoa trên hệ thống.");
      setChosen([]);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["eligibility-list"] }),
        client.invalidateQueries({ queryKey: ["eligibility-detail"] }),
      ]);
    },
  });
  const view =
    detail.data?.termId === termId && detail.data.termStudentId === requested
      ? detail.data
      : undefined;
  const update = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page");
    next.delete("termStudentId");
    setChosen([]);
    setMessage("");
    setParams(next);
  };
  const isFaculty = !!user?.roles.includes("FACULTY"),
    isStudent =
      !isFaculty &&
      !user?.roles.includes("LECTURER") &&
      !!user?.roles.includes("STUDENT");
  const goPage = (page: number) => {
    const next = new URLSearchParams(params);
    next.set("page", String(page));
    setParams(next);
  };
  return (
    <DefensePage
      step="eligibility"
      title={TITLE}
      termId={termId}
      description={
        isFaculty
          ? "Kiểm tra chứng cứ của từng sinh viên, quyết định ai đủ điều kiện bảo vệ rồi chốt danh sách. Kiểm tra, quyết định và chốt là ba bước riêng."
          : isStudent
            ? "Xem hồ sơ của bạn đã đủ điều kiện bảo vệ chưa và còn thiếu gì."
            : "Xem tình trạng đủ điều kiện bảo vệ của các sinh viên trong phạm vi bạn phụ trách."
      }
    >
      <Guide>
        {isFaculty ? (
          <ol>
            <li>
              Chọn đợt đồ án ở khung bên dưới để hiện danh sách sinh viên.
            </li>
            <li>
              Bấm “Xem chứng cứ” ở một sinh viên để đọc các mục hệ thống đã kiểm
              tra.
            </li>
            <li>
              Ở phần “Khoa kiểm tra và quyết định”, lưu kết quả kiểm tra rồi ghi
              quyết định.
            </li>
            <li>
              Tick các sinh viên đã được quyết định đủ điều kiện, ghi lý do và
              bấm chốt danh sách.
            </li>
          </ol>
        ) : (
          <ol>
            <li>Chọn đợt đồ án ở khung bên dưới.</li>
            <li>Bấm “Xem chứng cứ” để biết từng mục đã đạt hay còn thiếu.</li>
          </ol>
        )}
      </Guide>
      {terms.isLoading && <Loading text="Đang tải đợt…" />}
      {terms.error && (
        <Notice tone="danger">{eligibilityError(terms.error)}</Notice>
      )}
      <FilterPanel
        description="Chọn đợt rồi lọc theo sinh viên hoặc trạng thái."
        badge={list.data ? `${list.data.total} hồ sơ` : undefined}
      >
        <TermSelect
          value={termId}
          terms={terms.data}
          onChange={(value) => update("termId", value)}
        />
        <ToolbarField label="Tìm mã sinh viên, họ tên, đề tài" grow>
          <input
            value={params.get("search") ?? ""}
            onChange={(e) => update("search", e.target.value)}
            maxLength={200}
          />
        </ToolbarField>
        <ToolbarField label="Kết quả kiểm tra">
          <select
            value={params.get("preview") ?? ""}
            onChange={(e) => update("preview", e.target.value)}
          >
            <option value="">Tất cả</option>
            {[
              "QUALIFIED",
              "NEGATIVE",
              "PENDING",
              "MISSING",
              "STALE",
              "UNVERIFIED",
            ].map((s) => (
              <option key={s} value={s}>
                {eligibilityLabels[s]}
              </option>
            ))}
          </select>
        </ToolbarField>
        <ToolbarField label="Trạng thái Khoa">
          <select
            value={params.get("official") ?? ""}
            onChange={(e) => update("official", e.target.value)}
          >
            <option value="">Tất cả</option>
            {[
              "NONE",
              "REVIEWED",
              "DECIDED",
              "FINALIZED",
              "STALE",
              "LEGACY_UNVERIFIED",
            ].map((s) => (
              <option key={s} value={s}>
                {eligibilityLabels[s]}
              </option>
            ))}
          </select>
        </ToolbarField>
      </FilterPanel>
      {!!termId && !query && (
        <Notice tone="warning">Bộ lọc không hợp lệ.</Notice>
      )}
      {list.isLoading && <Loading text="Đang tải hồ sơ…" />}
      {list.error && (
        <Notice tone="danger">{eligibilityError(list.error)}</Notice>
      )}
      {message && (
        <Anchored>
          <Notice tone="success">{message}</Notice>
        </Anchored>
      )}
      {mutation.error && (
        <Anchored>
          <Notice tone="danger">{eligibilityError(mutation.error)}</Notice>
        </Anchored>
      )}
      {list.data && (
        <ListPanel
          title="Danh sách hồ sơ"
          description={
            isFaculty
              ? "Tick ô đầu dòng để chọn hồ sơ cần chốt, hoặc bấm “Xem chứng cứ” để mở chi tiết."
              : "Bấm “Xem chứng cứ” để mở chi tiết từng hồ sơ."
          }
          badge={`${list.data.total} hồ sơ`}
        >
          <EligibilityRows
            items={list.data.items}
            chosen={chosen.map((v) => v.termStudentId)}
            selectable={isFaculty}
            selectedId={requested}
            select={(v) => {
              const next = new URLSearchParams(params);
              next.set("termStudentId", v.termStudentId);
              setMessage("");
              setParams(next);
            }}
            toggle={(v) =>
              setChosen((prev) =>
                prev.some((i) => i.termStudentId === v.termStudentId)
                  ? prev.filter((i) => i.termStudentId !== v.termStudentId)
                  : [...prev, v],
              )
            }
          />
          <ListPager
            page={list.data.page}
            limit={list.data.limit}
            total={list.data.total}
            noun="hồ sơ"
            onChange={goPage}
          />
        </ListPanel>
      )}
      {detail.isLoading && requested && <Loading text="Đang tải chứng cứ…" />}
      {detail.error && (
        <Notice tone="danger">{eligibilityError(detail.error)}</Notice>
      )}
      {view && (
        <Anchored key={view.termStudentId}>
          <EligibilityEvidence view={view} />
          {view.proposalId &&
            user?.permissions?.includes("final-report:read") &&
            user.permissions.includes("defense-confirmation:read") && (
              <Actions>
                <Link
                  className="btn btn-secondary"
                  to={`/guidance/final-report?termId=${encodeURIComponent(view.termId)}&proposalId=${encodeURIComponent(view.proposalId)}`}
                >
                  Xem và tải PDF qua hồ sơ cuối
                </Link>
              </Actions>
            )}
          {isFaculty && (
            <EligibilityCommandForm
              key={`${view.termStudentId}:${view.revision}`}
              view={view}
              pending={mutation.isPending}
              submit={(action, body) => mutation.mutate({ action, body })}
            />
          )}
        </Anchored>
      )}
      {isFaculty && (
        <Card
          title={`Chốt các hồ sơ được chọn (${chosen.length})`}
          description="Chỉ chốt nhóm được chọn trong phạm vi được cấp quyền; thao tác này không khóa toàn đợt."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate({
                action: "finalize",
                reason: String(
                  new FormData(e.currentTarget).get("reason") ?? "",
                ),
              });
            }}
          >
            <Field label="Lý do chốt danh sách">
              <textarea name="reason" required maxLength={4000} />
            </Field>
            <Actions>
              <Button
                type="submit"
                disabled={
                  mutation.isPending ||
                  !chosen.length ||
                  !user?.permissions?.includes("defense-eligibility:finalize")
                }
              >
                Chốt danh sách được chọn
              </Button>
            </Actions>
          </form>
          {!chosen.length && (
            <Notice>
              Chọn hồ sơ có quyết định đủ điều kiện, chứng cứ hiện hành và quyền
              chốt.
            </Notice>
          )}
        </Card>
      )}
    </DefensePage>
  );
}
