import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ReviewerGradeQuerySchema } from "@doan/shared";
import type { ReviewerGradeCommand } from "@doan/shared";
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
import {
  reviewerGradeApi as api,
  reviewerGradeKeys as keys,
  saveReviewerPdf,
} from "./api";
import {
  gradeLabels,
  ReviewerGradeEditor,
  ReviewerGradeRows,
} from "./components";
import { useDebouncedValue } from "../../../shared/hooks/use-debounced-value";
import { keepPreviousForTerm } from "../../../shared/data/keep-previous";
const TITLE = "Nhận xét và chấm điểm phản biện";
const DESCRIPTION =
  "Phiếu riêng của giảng viên phản biện; nguồn phân công và PDF được kiểm tra lại khi lưu.";
export function ReviewerGradePage() {
  return AUTH_API ? (
    <ReviewerGradeContent />
  ) : (
    <DefensePage
      step="reviewer-grading"
      title={TITLE}
      description={DESCRIPTION}
    >
      <Notice>
        Chấm phản biện cần API và tài khoản giảng viên của hệ thống nhóm.
      </Notice>
    </DefensePage>
  );
}
function ReviewerGradeContent() {
  const u = useApiSession(),
    { isFaculty } = useDefenseRole(),
    client = useQueryClient(),
    [params, setParams] = useSearchParams(),
    actor = u?.id ?? "",
    term = params.get("termId") ?? "",
    member = params.get("termStudentId") ?? "",
    reviewer = params.get("reviewerId") ?? "";
  const allowed =
    !!u &&
    u.roles.some((r) => r === "LECTURER" || r === "FACULTY") &&
    !!u.permissions?.includes("defense-reviewer-grade:read");
  const scope = JSON.stringify([actor, term, member, reviewer]),
    live = useRef(scope);
  live.current = scope;
  const [notice, setNotice] = useState<{ scope: string; text: string } | null>(
      null,
    ),
    keyMap = useRef(new Map<string, string>());
  const querySearch = useDebouncedValue(params.get("search") ?? "");
  const parsed = ReviewerGradeQuerySchema.safeParse({
      termId: term,
      search: querySearch,
      state: params.get("state") || undefined,
      page: params.get("page") ?? 1,
      limit: 20,
    }),
    q = parsed.success ? parsed.data : null;
  const terms = useQuery({
    queryKey: keys.terms(actor),
    queryFn: api.terms,
    enabled: allowed,
  });
  useEffect(() => {
    if (!term && terms.data?.length)
      setParams(
        { termId: preferredWorkflowTerm(terms.data)!.id },
        { replace: true },
      );
  }, [term, terms.data, setParams]);
  const list = useQuery({
    queryKey: q ? keys.list(actor, q) : ["reviewer-grade-invalid", actor, term],
    queryFn: () => api.list(q!),
    enabled: allowed && !!q,
    placeholderData: keepPreviousForTerm("reviewer-grade-list", actor, term),
  });
  const detail = useQuery({
    queryKey: keys.detail(actor, term, member, reviewer),
    queryFn: () => api.detail(member, term, reviewer || undefined),
    enabled: allowed && !!q && !!member,
  });
  const mutation = useMutation({
    mutationFn: async ({
      action,
      body,
      origin,
    }: {
      action: "save" | "finalize";
      body: ReviewerGradeCommand;
      origin: string;
    }) => {
      if (
        origin !== live.current ||
        !detail.data ||
        detail.data.termStudentId !== member ||
        detail.data.termId !== term
      )
        throw Error("Tài khoản hoặc hồ sơ đã đổi; tải lại.");
      const identity = JSON.stringify([origin, action, body]);
      if (!keyMap.current.has(identity))
        keyMap.current.set(identity, crypto.randomUUID());
      return api.command(member, action, body, keyMap.current.get(identity)!);
    },
    onSuccess: async (_, v) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["reviewer-grade-list", actor] }),
        client.invalidateQueries({
          queryKey: ["reviewer-grade-detail", actor],
        }),
      ]);
      if (v.origin === live.current)
        setNotice({
          scope: v.origin,
          text: "Đã lưu phiếu phản biện trên hệ thống.",
        });
    },
  });
  const resetMutation = mutation.reset;
  useEffect(() => {
    setNotice(null);
    resetMutation();
  }, [scope, resetMutation]);
  const update = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    value ? next.set(name, value) : next.delete(name);
    if (name !== "page") next.delete("page");
    next.delete("termStudentId");
    next.delete("reviewerId");
    setParams(next);
  };
  if (!allowed)
    return (
      <DefensePage
        step="reviewer-grading"
        title={TITLE}
        description={DESCRIPTION}
      >
        <Notice tone="warning">
          Không có quyền xem/chấm phản biện. Sinh viên chưa được công bố điểm
          hoặc nhận xét.
        </Notice>
      </DefensePage>
    );
  const view =
    detail.data?.termId === term &&
    detail.data.termStudentId === member &&
    (!reviewer || detail.data.reviewerId === reviewer)
      ? detail.data
      : null;
  return (
    <DefensePage
      step="reviewer-grading"
      title={TITLE}
      description={DESCRIPTION}
      termId={term}
    >
      <Guide>
        {isFaculty ? (
          <ol>
            <li>Chọn đợt đồ án để xem các phiếu phản biện.</li>
            <li>
              Cột “Phiếu” cho biết giảng viên đã chấm chưa. Bấm “Xem phiếu phản
              biện” để xem chi tiết.
            </li>
          </ol>
        ) : (
          <ol>
            <li>
              Chọn đợt đồ án để hiện các sinh viên bạn được phân phản biện.
            </li>
            <li>
              Bấm “Xem phiếu phản biện”, tải và đọc PDF báo cáo của sinh viên.
            </li>
            <li>
              Nhập điểm theo từng tiêu chí và viết nhận xét, rồi “Lưu nháp” hoặc
              “Chốt phiếu phản biện”.
            </li>
          </ol>
        )}
      </Guide>
      <FilterPanel
        description="Chọn đợt rồi lọc theo sinh viên, đề tài hoặc trạng thái phiếu."
        badge={list.data ? `${list.data.total} hồ sơ` : undefined}
      >
        <TermSelect
          value={term}
          terms={terms.data}
          onChange={(value) => update("termId", value)}
        />
        <ToolbarField label="Tìm sinh viên / đề tài" grow>
          <input
            value={params.get("search") ?? ""}
            maxLength={200}
            onChange={(e) => update("search", e.target.value)}
          />
        </ToolbarField>
        <ToolbarField label="Trạng thái phiếu">
          <select
            value={params.get("state") ?? ""}
            onChange={(e) => update("state", e.target.value)}
          >
            <option value="">Tất cả</option>
            {["NONE", "DRAFT", "FINALIZED", "STALE", "LEGACY_UNVERIFIED"].map(
              (s) => (
                <option key={s} value={s}>
                  {gradeLabels[s]}
                </option>
              ),
            )}
          </select>
        </ToolbarField>
        <Button
          variant="secondary"
          onClick={() => {
            void terms.refetch();
            void list.refetch();
            if (member) void detail.refetch();
          }}
        >
          Tải lại dữ liệu
        </Button>
      </FilterPanel>
      {terms.isLoading && <Loading text="Đang tải đợt…" />}
      {terms.error && (
        <Notice tone="danger">{eligibilityError(terms.error)}</Notice>
      )}
      {term && !q && <Notice tone="warning">Bộ lọc không hợp lệ.</Notice>}
      {q && list.isLoading && <Loading text="Đang tải hồ sơ phản biện…" />}
      {list.error && (
        <Notice tone="danger">{eligibilityError(list.error)}</Notice>
      )}
      {list.data && (
        <ListPanel
          title="Danh sách hồ sơ phản biện"
          description="Bấm “Xem phiếu phản biện” để mở phiếu của từng sinh viên."
          badge={`${list.data.total} hồ sơ`}
        >
          {!!list.data.blockers?.length && (
            <Notice tone="warning">
              {list.data.blockers.map((b) => gradeLabels[b] ?? b).join("; ")}
            </Notice>
          )}
          <ReviewerGradeRows
            items={list.data.items}
            selectedKey={member ? `${member}:${reviewer}` : undefined}
            select={(v) => {
              const n = new URLSearchParams(params);
              n.set("termStudentId", v.termStudentId);
              n.set("reviewerId", v.reviewerId);
              setParams(n);
            }}
          />
          <ListPager
            page={list.data.page}
            limit={list.data.limit}
            total={list.data.total}
            noun="hồ sơ"
            onChange={(value) => update("page", String(value))}
          />
        </ListPanel>
      )}
      {member && detail.isLoading && (
        <Loading text="Đang tải phiếu phản biện…" />
      )}
      {detail.error && (
        <Notice tone="danger">{eligibilityError(detail.error)}</Notice>
      )}
      {view && (
        <Anchored key={`${view.termStudentId}:${view.reviewerId}`}>
          <ReviewerGradeEditor
            key={JSON.stringify([
              scope,
              view.revision,
              view.assignment,
              view.report,
              view.policyHash,
              view.rubricHash,
              view.schedule,
              view.blockers,
            ])}
            view={view}
            pending={mutation.isPending}
            submit={(action, body) => {
              setNotice(null);
              mutation.mutate({ action, body, origin: scope });
            }}
            download={async () => {
              if (!view.report) throw Error("Chưa có PDF");
              const blob = await api.download(member, term, view.report.id);
              if (live.current !== scope)
                throw Error("Hồ sơ đã đổi; tải lại PDF.");
              await saveReviewerPdf(blob);
            }}
          />
        </Anchored>
      )}
      {mutation.variables?.origin === scope && mutation.error && (
        <Notice tone="danger">{eligibilityError(mutation.error)}</Notice>
      )}
      {notice?.scope === scope && <Notice tone="success">{notice.text}</Notice>}
    </DefensePage>
  );
}
