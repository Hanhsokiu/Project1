import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { FinalResultQuerySchema } from "@doan/shared";
import type { FinalResultCommand } from "@doan/shared";
import { AUTH_API } from "../../../shared/api/api-session";
import { useApiSession } from "../../../shared/hooks/use-api-session";
import { preferredWorkflowTerm } from "../../../shared/hooks/use-workflow-terms";
import {
  Anchored,
  Button,
  DefensePage,
  FilterPanel,
  Guide,
  ListPager,
  ListPanel,
  Loading,
  Notice,
  TermSelect,
  ToolbarField,
  useDefenseRole,
} from "../defense-ui";
import { eligibilityError } from "../eligibility/components";
import { finalResultApi as api, finalResultKeys as keys } from "./api";
import { FinalResultRows, FinalResultDetail, resultStates } from "./components";
import { useDebouncedValue } from "../../../shared/hooks/use-debounced-value";
import { keepPreviousForTerm } from "../../../shared/data/keep-previous";
const TITLE = "Kết quả bảo vệ";
const DESCRIPTION =
  "Tổng hợp, xác nhận, chốt và công bố theo quy định được duyệt.";
export function FinalResultPage() {
  return AUTH_API ? (
    <Content />
  ) : (
    <DefensePage step="results" title={TITLE} description={DESCRIPTION}>
      <Notice>Kết quả bảo vệ cần API và tài khoản của hệ thống nhóm.</Notice>
    </DefensePage>
  );
}
function Content() {
  const u = useApiSession(),
    { isFaculty, isLecturer } = useDefenseRole(),
    actor = u?.id ?? "",
    client = useQueryClient(),
    [params, setParams] = useSearchParams(),
    term = params.get("termId") ?? "",
    member = params.get("termStudentId") ?? "",
    [message, setMessage] = useState<{ scope: string; text: string } | null>(
      null,
    ),
    allowed =
      !!u &&
      u.roles.some((r) => ["FACULTY", "LECTURER", "STUDENT"].includes(r)) &&
      !!u.permissions?.includes("defense-result:read"),
    scope = JSON.stringify([actor, term, member]),
    live = useRef(scope),
    idempotency = useRef(new Map<string, string>());
  live.current = scope;
  const querySearch = useDebouncedValue(params.get("search") ?? "");
  const parsed = FinalResultQuerySchema.safeParse({
      termId: term,
      committeeId: params.get("committeeId") || undefined,
      state: params.get("state") || undefined,
      search: querySearch,
      page: params.get("page") ?? 1,
      limit: 20,
    }),
    q = parsed.success ? parsed.data : null;
  const options = useQuery({
    queryKey: keys.options(actor),
    queryFn: api.options,
    enabled: allowed,
  });
  useEffect(() => {
    if (!term && options.data?.terms.length)
      setParams(
        { termId: preferredWorkflowTerm(options.data.terms)!.id },
        { replace: true },
      );
  }, [term, options.data, setParams]);
  const list = useQuery({
      queryKey: q ? keys.list(actor, q) : ["final-result-invalid", actor, term],
      queryFn: () => api.list(q!),
      enabled: allowed && !!q,
      placeholderData: keepPreviousForTerm("final-result-list", actor, term),
    }),
    detail = useQuery({
      queryKey: keys.detail(actor, term, member),
      queryFn: () => api.detail(member, term),
      enabled: allowed && !!q && !!member,
    });
  const mutation = useMutation({
    mutationFn: async (v: {
      action: "preview" | "confirm" | "finalize" | "publish";
      origin: string;
      body?: FinalResultCommand;
    }) => {
      if (
        v.origin !== live.current ||
        !detail.data ||
        detail.data.termId !== term ||
        detail.data.termStudentId !== member
      )
        throw Error("Tài khoản/đợt/hồ sơ đã thay đổi; tải lại.");
      if (v.action === "preview")
        return { preview: await api.preview(member, term) };
      const identity = JSON.stringify([v.origin, v.action, v.body]);
      if (!idempotency.current.has(identity))
        idempotency.current.set(identity, crypto.randomUUID());
      await api.command(
        member,
        v.action,
        v.body!,
        idempotency.current.get(identity)!,
      );
      return { preview: null };
    },
    onSuccess: async (result, v) => {
      if (v.origin !== live.current) return;
      if (result.preview)
        client.setQueryData(keys.detail(actor, term, member), result.preview);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["final-result-list", actor] }),
        client.invalidateQueries({ queryKey: ["final-result-detail", actor] }),
      ]);
      if (v.origin === live.current)
        setMessage({
          scope: v.origin,
          text:
            v.action === "preview"
              ? "Đã kiểm tra lại dữ liệu; tính thử chưa phải chốt."
              : "Thao tác đã được backend lưu thành công.",
        });
    },
  });
  const reset = mutation.reset;
  useEffect(() => {
    reset();
    setMessage(null);
  }, [scope, reset]);
  const update = (key: string, value: string) => {
    const n = new URLSearchParams(params);
    value ? n.set(key, value) : n.delete(key);
    if (key !== "page") n.delete("page");
    if (key === "termId") n.delete("committeeId");
    n.delete("termStudentId");
    setParams(n);
  };
  if (!allowed)
    return (
      <DefensePage step="results" title={TITLE} description={DESCRIPTION}>
        <Notice tone="warning">Bạn chưa có quyền xem kết quả bảo vệ.</Notice>
      </DefensePage>
    );
  return (
    <DefensePage
      step="results"
      title={TITLE}
      description={DESCRIPTION}
      termId={term}
    >
      <Guide>
        {isFaculty ? (
          <ol>
            <li>Chọn đợt đồ án để xem điểm tổng hợp của từng sinh viên.</li>
            <li>
              Bấm “Chi tiết”, dùng “Tính thử / kiểm tra lại nguồn” để chắc chắn
              số liệu còn đúng.
            </li>
            <li>
              Khi đủ phiếu: “Hội đồng xác nhận”, rồi “Khoa chốt và khóa kết
              quả”, cuối cùng “Công bố kết quả” cho sinh viên.
            </li>
          </ol>
        ) : isLecturer ? (
          <ol>
            <li>
              Chọn đợt đồ án để xem kết quả của các hội đồng bạn tham gia.
            </li>
            <li>
              Bấm “Chi tiết” để xem điểm và, nếu được phân quyền, xác nhận kết
              quả với tư cách hội đồng.
            </li>
          </ol>
        ) : (
          <ol>
            <li>Chọn đợt đồ án của bạn.</li>
            <li>
              Kết quả chỉ hiện sau khi Khoa đã công bố. Bấm “Chi tiết” để xem.
            </li>
          </ol>
        )}
      </Guide>
      <FilterPanel
        description="Chọn đợt rồi lọc theo hội đồng, sinh viên hoặc trạng thái."
        badge={list.data ? `${list.data.total} hồ sơ` : undefined}
      >
        <TermSelect
          value={term}
          terms={options.data?.terms}
          onChange={(value) => update("termId", value)}
        />
        <ToolbarField label="Hội đồng">
          <select
            value={params.get("committeeId") ?? ""}
            onChange={(e) => update("committeeId", e.target.value)}
          >
            <option value="">Tất cả trong phạm vi</option>
            {options.data?.committees
              .filter((c) => c.termId === term)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ?? c.name}
                </option>
              ))}
          </select>
        </ToolbarField>
        <ToolbarField label="Tìm sinh viên" grow>
          <input
            value={params.get("search") ?? ""}
            onChange={(e) => update("search", e.target.value)}
          />
        </ToolbarField>
        <ToolbarField label="Trạng thái">
          <select
            value={params.get("state") ?? ""}
            onChange={(e) => update("state", e.target.value)}
          >
            <option value="">Tất cả</option>
            {Object.entries(resultStates).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </ToolbarField>
        <Button
          type="button"
          variant="secondary"
          disabled={list.isFetching || detail.isFetching}
          onClick={() => {
            void options.refetch();
            void list.refetch();
            if (member) void detail.refetch();
          }}
        >
          Tải lại
        </Button>
      </FilterPanel>
      {(options.isLoading || list.isLoading) && (
        <Loading text="Đang tải kết quả…" />
      )}
      {[options.error, list.error, detail.error, mutation.error]
        .filter(Boolean)
        .map((e, i) => (
          <Notice key={i} tone="danger">
            {eligibilityError(e)}
          </Notice>
        ))}
      {!term && !options.isLoading && <Notice>Chọn đợt để xem kết quả.</Notice>}
      {term && !q && <Notice tone="warning">Bộ lọc không hợp lệ.</Notice>}
      {q && list.data && (
        <ListPanel
          title="Danh sách kết quả"
          description="Bấm “Chi tiết” để xem điểm thành phần và các thao tác của từng sinh viên."
          badge={`${list.data.total} hồ sơ`}
        >
          <FinalResultRows
            items={list.data.items}
            selectedId={member}
            select={(v) => {
              const n = new URLSearchParams(params);
              n.set("termStudentId", v.termStudentId);
              setParams(n);
            }}
          />
          <ListPager
            page={q.page}
            limit={q.limit}
            total={list.data.total}
            noun="hồ sơ"
            onChange={(value) => update("page", String(value))}
          />
        </ListPanel>
      )}
      {member && detail.isLoading && <Loading text="Đang tải chi tiết…" />}
      {message?.scope === scope && (
        <Notice tone="success">{message.text}</Notice>
      )}
      {detail.data &&
        detail.data.termId === term &&
        detail.data.termStudentId === member && (
          <Anchored key={member}>
            <FinalResultDetail
              key={scope + detail.data.revision}
              value={detail.data}
              pending={mutation.isPending}
              preview={() =>
                mutation.mutate({ action: "preview", origin: scope })
              }
              command={(action, body) =>
                mutation.mutate({ action, body, origin: scope })
              }
            />
          </Anchored>
        )}
    </DefensePage>
  );
}
