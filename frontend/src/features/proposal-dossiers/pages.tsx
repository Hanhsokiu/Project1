import { termLabel } from "../../shared/data/term-selection";
import { useRecordTerm } from "../../shared/hooks/use-record-term";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  History,
  ListChecks,
  LockKeyhole,
  CheckCheck,
  RotateCcw,
} from "lucide-react";
import { WorkflowHeading } from "../review-groups/workflow-heading";
import {
  FilterChips,
  ProposalList,
  WorkflowEmptyView,
  WorkflowSteps,
  emptyReason,
} from "../review-groups/workflow-ui";
import {
  Chip,
  DetailBack,
  DetailHero,
  DetailSection,
  EmptyNote,
  Timeline,
  formatDateTime,
} from "../review-groups/workflow-detail";
import { Button, Notice } from "../../shared/components/kit";
import { useWorkspace } from "../../shared/hooks/use-workspace";
import { FilterBar } from "../../shared/components/filter-bar";
import React, { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  DOSSIER_TEMPLATE_VERSION,
  DossierFinalizeSchema,
  DossierReceiptSchema,
} from "@doan/shared";
import type { DossierView } from "@doan/shared";
import { dossierApi as api } from "./api";
import { proposalReviewApi } from "../proposal-reviews/api";
import { ReviewState } from "../proposal-reviews/components";
import {
  DossierSnapshotPreview,
  DossierStatus,
  dossierStateLabel,
} from "./components";
import { DossierStudentProfile } from "./student-profile";
import { useApiSession } from "../../shared/hooks/use-api-session";
import { getErrorMessage } from "../../shared/api/error-message";
import {
  preferredWorkflowTerm,
  useWorkflowTerms,
} from "../../shared/hooks/use-workflow-terms";
const issue = (e: unknown) =>
  e ? getErrorMessage(e, "Không thể xử lý hồ sơ. Hãy thử lại.") : undefined;
function savePdf(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const readiness: Record<string, string> = {
  STUDENT_PROFILE_NOT_READY:
    "Chưa có lớp/ngành đã xác nhận phục vụ bản in. Khoa cần xác nhận ở khung “Lớp/ngành phục vụ bản in” trước khi chốt hồ sơ.",
  STATE_TRANSITION_INVALID: "Đề cương chưa ở trạng thái đủ điều kiện chốt.",
  TERM_003: "Giai đoạn chốt/tiếp nhận chưa mở hoặc đã khóa.",
  INPUT_NOT_READY:
    "Thông tin sinh viên, phân công hướng dẫn hoặc đề cương chưa đầy đủ hoặc chưa được xác nhận.",
  APPROVAL_NOT_READY: "Chưa có kết luận duyệt hợp lệ cho phiên bản hiện hành.",
  ROUTING_MISMATCH:
    "Routing đã đổi sau vòng duyệt. Khoa cần đối soát trước khi chốt.",
  DOSSIER_LOCKED: "Hồ sơ đã chốt hoặc cần đối soát.",
  TOPIC_NOT_AGREED: "GVHD cần xác nhận lại đề tài theo phân công hiện hành.",
};
export function DossierListPage() {
  const { user } = useWorkspace();
  const isStudent = user.roles.includes("STUDENT");
  const [params, setParams] = useSearchParams(),
    termId = params.get("termId") ?? "",
    search = params.get("search") ?? "";
  const [page, setPage] = useState(1),
    [onlyApproved, setOnlyApproved] = useState(false);
  const terms = useWorkflowTerms();
  useEffect(() => {
    if (!termId && terms.data?.[0] && !terms.isFetching)
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set("termId", preferredWorkflowTerm(terms.data)!.id);
          return next;
        },
        { replace: true },
      );
  }, [termId, terms.data, terms.isFetching, setParams]);
  useEffect(() => setPage(1), [search]);
  const list = useQuery({
    queryKey: ["dossier-list", termId, page, onlyApproved, search],
    queryFn: () =>
      proposalReviewApi.list(termId, {
        page,
        limit: 20,
        search,
        status: onlyApproved ? "APPROVED" : undefined,
      }),
    enabled: !!termId,
  });
  const filtersActive = !!(search || onlyApproved);
  const clearFilters = () => {
    setOnlyApproved(false);
    setPage(1);
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("search");
      return next;
    });
  };
  // Đã có danh sách đợt nhưng ô chọn đợt chưa kịp ghi vào địa chỉ: vẫn coi là đang tải, tránh chớp khung "chưa có đợt".
  const waitingForTerm = !termId && (terms.isLoading || !!terms.data?.length);
  return (
    <div className="wf-page">
      <WorkflowHeading path="/topic/dossier" />
      <WorkflowSteps current="dossier" termId={termId} />
      <section className="rg-panel mb-5">
        <div className="rg-panel-heading">
          <div>
            <h2>{isStudent ? "Hồ sơ của bạn" : "Danh sách hồ sơ"}</h2>
            <p>
              {isStudent
                ? "Xem hồ sơ chính thức, tải PDF để in, ký và nộp bản giấy cho Khoa."
                : "Mở một hồ sơ để xem bản chính thức, tạo PDF và theo dõi việc chốt."}
            </p>
          </div>
          {list.data && (
            <span className="rg-panel-badge">{list.data.total} hồ sơ</span>
          )}
        </div>
        <FilterChips
          label="Lọc nhanh theo trạng thái đề cương"
          options={[
            { value: "", label: "Tất cả đề cương" },
            { value: "APPROVED", label: "Chỉ đề cương đã được duyệt" },
          ]}
          value={onlyApproved ? "APPROVED" : ""}
          onChange={(value) => {
            setOnlyApproved(value === "APPROVED");
            setPage(1);
          }}
        />
        <FilterBar searchControl={{ value: search, label: "Tìm kiếm đề cương", onSearch: value => setParams(previous => { const next = new URLSearchParams(previous); next.set("search", value); return next; }) }}>
          <label>
            Đợt đồ án
            <select
              aria-label="Đợt hồ sơ"
              value={termId}
              onChange={(e) => {
                setParams({ termId: e.target.value });
                setPage(1);
              }}
              className="ml-3 rounded border p-2"
            >
              <option value="">Chọn đợt</option>
              {terms.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </select>
          </label>
        </FilterBar>
      </section>
      <ReviewState
        loading={
          waitingForTerm || terms.isLoading || (!!termId && list.isLoading)
        }
        error={issue(terms.error || list.error)}
        empty={!termId || !list.data?.data.length}
        emptyView={
          <WorkflowEmptyView
            page="dossier"
            reason={emptyReason(termId, filtersActive)}
            termId={termId}
            onClearFilters={clearFilters}
          />
        }
      >
        <ProposalList
          items={list.data?.data ?? []}
          to={(id) => `/topic/dossier/${id}`}
          actionLabel="Xem hồ sơ chính thức"
        />
      </ReviewState>
      {list.data && list.data.total > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>
            {list.data.total} hồ sơ · Trang {page}/{list.data.totalPages}
          </span>
          <div className="flex gap-4">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn btn-secondary action-with-icon"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              Trước
            </button>
            <button
              disabled={page >= list.data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn btn-secondary action-with-icon"
            >
              <ChevronRight size={16} aria-hidden="true" />
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
function DossierActions({
  d,
  onResult,
}: {
  d: DossierView;
  onResult: (d: DossierView) => void;
}) {
  const [note, setNote] = useState(""),
    [success, setSuccess] = useState("");
  const requestKeys = useRef(new Map<string, string>());
  const key = (action: string, input: unknown) => {
    const signature = action + JSON.stringify(input);
    if (!requestKeys.current.has(signature))
      requestKeys.current.set(signature, crypto.randomUUID());
    return requestKeys.current.get(signature)!;
  };
  const mutation = useMutation({
    mutationFn: async (
      action: "finalize" | "receive" | "download" | "preview",
    ) => {
      if (action === "preview") {
        if (!d.previewVersionId) throw Error("Chưa có phiên bản để xem trước.");
        savePdf(
          await api.preview(d.proposalId, d.previewVersionId),
          "de-cuong-xem-truoc-chua-chot.pdf",
        );
        return "Đã tải bản xem trước có watermark. Bản này không dùng nộp hồ sơ chính thức.";
      }
      if (action === "finalize") {
        const input = DossierFinalizeSchema.parse({
          expectedProposalRevision: d.proposalRevision,
          expectedDossierRevision: d.revision,
          approvedVersionId: d.submittedVersionId,
          templateVersion: DOSSIER_TEMPLATE_VERSION,
        });
        const result = await api.finalize(
          d.proposalId,
          input,
          key(action, input),
        );
        onResult(result);
        return "Đã chốt đúng phiên bản được duyệt. Chưa ghi nhận bản giấy.";
      }
      const f = d.currentFinalization;
      if (!f) throw Error("Hồ sơ chưa chốt.");
      if (action === "receive") {
        const input = DossierReceiptSchema.parse({
          expectedRevision: d.revision,
          finalizationId: f.id,
          note: note || undefined,
        });
        const result = await api.receive(
          d.proposalId,
          input,
          key(action, input),
        );
        onResult(result);
        return "Đã ghi nhận Khoa tiếp nhận bản giấy.";
      }
      if (!f.pdfGeneratedAt) {
        const input = { expectedRevision: d.revision, finalizationId: f.id };
        onResult(await api.generate(d.proposalId, input, key(action, input)));
      }
      savePdf(
        await api.download(d.proposalId, f.id),
        "de-cuong-chinh-thuc.pdf",
      );
      return "Đã tải PDF. Hãy in, xin đủ bốn chữ ký giấy và nộp Khoa. Việc tải không xác nhận đã ký/nộp.";
    },
    onSuccess: setSuccess,
  });
  const canPreview =
      !!d.previewVersionId &&
      !d.readiness.includes("STUDENT_PROFILE_NOT_READY"),
    canFinalize = d.allowedActions.includes("finalize"),
    canDownload = d.allowedActions.includes("download"),
    canReceive = d.allowedActions.includes("receive");
  const previewBlock = (
    <div className="wd-action">
      <strong>Xem thử bản in</strong>
      <p className="wd-help">
        Tải PDF có chữ “xem trước” để kiểm tra; đây không phải bản chính thức
        nên không dùng để nộp.
      </p>
      <Button
        type="button"
        variant="secondary"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate("preview")}
      >
        <Download size={16} aria-hidden="true" />
        Tải PDF xem trước (chưa chốt)
      </Button>
    </div>
  );
  return (
    <DetailSection
      title="Việc có thể làm"
      description="Chỉ hiện các thao tác bạn được phép thực hiện ở bước hiện tại."
      icon={<ListChecks size={20} />}
      label="Thao tác với hồ sơ"
    >
      {!canPreview && !canFinalize && !canDownload && !canReceive && (
        <EmptyNote>
          Hiện chưa có thao tác nào dành cho bạn ở bước này. Xem thanh tiến
          trình và các thông báo để biết việc tiếp theo.
        </EmptyNote>
      )}
      {canPreview && !d.currentFinalization && previewBlock}
      {canFinalize && (
        <div className="wd-action">
          <strong>Chốt hồ sơ</strong>
          <p className="wd-help">
            Chốt phiên bản v{d.submittedVersionNumber}; nội dung in được lưu bất
            biến. Chốt không đồng nghĩa hồ sơ đã ký hoặc đã nộp giấy.
          </p>
          <Button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate("finalize")}
          >
            <LockKeyhole size={16} aria-hidden="true" />
            Chốt đề cương chính thức
          </Button>
        </div>
      )}
      {canDownload && (
        <div className="wd-action">
          <strong>In và ký bản chính thức</strong>
          <p className="wd-help">
            Tải PDF từ bản đã chốt, in ra, xin đủ bốn chữ ký giấy rồi nộp cho
            Khoa.
          </p>
          <Button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate("download")}
          >
            <Download size={16} aria-hidden="true" />
            Tải PDF để in và ký
          </Button>
        </div>
      )}
      {canReceive && (
        <div className="wd-action">
          <strong>Ghi nhận bản giấy</strong>
          <label className="wd-field">
            <span className="wd-field-label">Ghi chú tiếp nhận (tùy chọn)</span>
            <textarea
              aria-label="Ghi chú tiếp nhận"
              maxLength={2000}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="block w-full rounded border p-2"
            />
          </label>
          <p className="wd-help">
            Chỉ xác nhận sau khi Khoa thực tế đã nhận hồ sơ giấy. Không tạo chữ
            ký điện tử.
          </p>
          <Button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate("receive")}
          >
            <CheckCheck size={16} aria-hidden="true" />
            Xác nhận đã nhận bản giấy
          </Button>
        </div>
      )}
      {canPreview && !!d.currentFinalization && previewBlock}
      {mutation.isPending && <Notice tone="info">Đang xử lý hồ sơ…</Notice>}
      {mutation.error && <Notice tone="danger">{issue(mutation.error)}</Notice>}
      {success && !mutation.isPending && !mutation.error && (
        <Notice tone="success">{success}</Notice>
      )}
    </DetailSection>
  );
}
/** Thời điểm theo giờ Việt Nam; dữ liệu sai định dạng hiện "Chưa có dữ liệu" thay vì "Invalid Date". */
const at = (value?: string | null) => formatDateTime(value);
const HISTORY_ACTIONS: Record<string, string> = {
  FINALIZED: "Khoa chốt hồ sơ",
  PDF_GENERATED: "Tạo PDF từ bản đã chốt",
  PHYSICAL_RECEIVED: "Khoa nhận bản giấy",
};
function FinalizationHistory({ d }: { d: DossierView }) {
  const download = useMutation({
    mutationFn: async (id: string) => {
      savePdf(
        await api.download(d.proposalId, id),
        `de-cuong-ban-chot-${id}.pdf`,
      );
    },
  });
  const rows = d.finalizations ?? [];
  return (
    <DetailSection
      title="Các bản chốt chính thức"
      description="Mỗi lần Khoa chốt lại tạo một bản chốt mới; bản cũ được giữ làm chứng cứ."
      icon={<FileCheck2 size={20} />}
      aside={<Chip tone="info">{rows.length} bản</Chip>}
      label="Các bản chốt"
    >
      {rows.map((f) => (
        <article
          key={f.id}
          className={`wd-fin${f.supersededAt ? " is-old" : ""}`}
        >
          <div className="wd-fin-head">
            <h3>
              Bản chốt {f.sequence} · v{f.versionNumber}
            </h3>
            <Chip tone={f.supersededAt ? "neutral" : "success"}>
              {f.supersededAt ? "Đã thay thế" : "Hiện hành"}
            </Chip>
          </div>
          <dl className="wd-fin-facts">
            <div>
              <dt>Chốt lúc</dt>
              <dd>{at(f.finalizedAt)}</dd>
            </div>
            {f.supersededAt && (
              <div>
                <dt>Đã thay thế lúc</dt>
                <dd>{at(f.supersededAt)}</dd>
              </div>
            )}
            <div>
              <dt>Tiếp nhận bản giấy</dt>
              <dd>
                {f.receipt ? at(f.receipt.receivedAt) : "Chưa ghi nhận"}
              </dd>
            </div>
          </dl>
          {f.supersededAt && (
            <p className="wd-help">Đây là chứng cứ của bản chốt cũ.</p>
          )}
          {f.receipt?.note && (
            <p className="wd-fin-note break-words">Ghi chú: {f.receipt.note}</p>
          )}
          {f.snapshot ? (
            <details className="wd-fin-view">
              <summary>Xem nội dung bản chốt {f.sequence}</summary>
              <DossierSnapshotPreview snapshot={f.snapshot} />
            </details>
          ) : (
            <EmptyNote>Bản chốt cần đối soát dữ liệu in.</EmptyNote>
          )}
          {f.canDownload && (
            <Button
              type="button"
              variant="secondary"
              disabled={download.isPending}
              onClick={() => download.mutate(f.id)}
            >
              <Download size={16} aria-hidden="true" />
              Tải PDF bản chốt {f.sequence}
              {f.supersededAt ? " (đã thay thế)" : ""}
            </Button>
          )}
        </article>
      ))}
      {download.error && <Notice tone="danger">{issue(download.error)}</Notice>}
      {download.isSuccess && (
        <Notice tone="success">Đã tải đúng PDF của bản chốt được chọn.</Notice>
      )}
    </DetailSection>
  );
}
const STATE_TONE = {
  DRAFT: "neutral",
  FINALIZED: "info",
  RECEIVED: "success",
  REOPENED: "warn",
} as const;
export function DossierDetailPage() {
  const user = useApiSession();
  const { proposalId = "" } = useParams(),
    client = useQueryClient();
  const query = useQuery({
    queryKey: ["proposal-dossier", proposalId],
    queryFn: () => api.detail(proposalId),
  });
  const d = query.data,
    snapshot = d?.currentFinalization?.snapshot ?? d?.previewSnapshot;
  useRecordTerm(d?.termId);
  const onResult = (value: DossierView) => {
    client.setQueryData(["proposal-dossier", proposalId], value);
    void client.invalidateQueries({ queryKey: ["dossier-list"] });
    void client.invalidateQueries({
      queryKey: ["proposal-editing-context", proposalId],
    });
  };
  const profile = d?.studentProfile;
  // Chỉ hiện lớp/ngành ĐÃ xác nhận (bản in hoặc hồ sơ lớp/ngành của Khoa); giá trị gợi ý chưa được đối chiếu thì không.
  const classMajor = [
    snapshot?.student.className || profile?.className,
    snapshot?.student.majorName || profile?.majorName,
  ]
    .filter(Boolean)
    .join(" · ");
  // Lớp/ngành chưa được xác nhận là việc cần làm đầu tiên của Khoa nên nằm cạnh các thao tác. Vị trí được giữ nguyên
  // trong lúc đang xem hồ sơ này để khung không nhảy chỗ (và mất thông báo "đã xác nhận") ngay sau khi lưu.
  const placement = useRef<{ id: string; first: boolean } | null>(null);
  if (d && placement.current?.id !== proposalId)
    placement.current = {
      id: proposalId,
      first: d.readiness.includes("STUDENT_PROFILE_NOT_READY"),
    };
  const profileFirst =
    placement.current?.id === proposalId && placement.current.first;
  const history = [...(d?.history ?? [])].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || 0,
  );
  return (
    <div className="wf-page wd-page">
      <DetailBack
        to={d?.termId ? `/topic/dossier?termId=${d.termId}` : "/topic/dossier"}
      >
        Danh sách hồ sơ
      </DetailBack>
      {!d && (
        <DetailHero
          eyebrow="Đề cương & xét duyệt"
          title="Hồ sơ đề cương chính thức"
        />
      )}
      <ReviewState
        loading={query.isLoading}
        loadingText="Đang tải hồ sơ…"
        error={issue(query.error)}
      >
        {d && (
          <>
            <DetailHero
              eyebrow="Hồ sơ đề cương chính thức"
              title={d.title}
              person={
                snapshot
                  ? {
                      name: snapshot.student.name,
                      code: snapshot.student.code,
                    }
                  : undefined
              }
              badges={
                <>
                  <Chip tone={d.state ? STATE_TONE[d.state] : "warn"}>
                    {dossierStateLabel(d.state)}
                  </Chip>
                  {d.submittedVersionNumber && (
                    <span className="wf-version" title="Phiên bản được duyệt">
                      v{d.submittedVersionNumber}
                    </span>
                  )}
                </>
              }
              facts={[
                ...(snapshot
                  ? [
                      {
                        label: "Giảng viên hướng dẫn",
                        value: snapshot.advisor.name,
                      },
                    ]
                  : []),
                { label: "Lớp · ngành", value: classMajor || "Chưa xác nhận" },
                ...(snapshot?.termName
                  ? [{ label: "Đợt đồ án", value: snapshot.termName }]
                  : []),
                {
                  label: "Phiên bản được duyệt",
                  value: d.submittedVersionNumber
                    ? `v${d.submittedVersionNumber}`
                    : "Chưa có",
                },
              ]}
            />
            <WorkflowSteps current="dossier" termId={d.termId} />
            <div className="wd-layout wd-layout-dossier">
              <div className="wd-main">
                <DossierStatus
                  dossier={d}
                  action={
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void query.refetch()}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      Tải lại trạng thái hồ sơ
                    </Button>
                  }
                />
                <div className="wd-notices">
                  {!!d.readiness.length && (
                    <Notice tone="warning">
                      <strong>Cần xử lý trước khi chốt hồ sơ:</strong>
                      <ul className="wd-bullets">
                        {d.readiness.map((code) => (
                          <li key={code}>
                            {readiness[code] ??
                              "Hồ sơ cần kiểm tra đầu vào trước khi chốt."}
                          </li>
                        ))}
                      </ul>
                    </Notice>
                  )}
                  {user?.roles.includes("STUDENT") &&
                    !d.studentProfile?.suggestedMajorName &&
                    !d.studentProfile?.majorName && (
                      <Notice tone="info">
                        Hồ sơ cá nhân chưa có ngành học.{" "}
                        <Link
                          className="font-medium text-blue-700 underline"
                          to="/profile"
                        >
                          Cập nhật ngành học trong thông tin cá nhân
                        </Link>
                        , sau đó Khoa đối chiếu và xác nhận bản in.
                      </Notice>
                    )}
                </div>
                {snapshot ? (
                  <DetailSection
                    title={
                      d.currentFinalization
                        ? "Nội dung hồ sơ chính thức"
                        : "Bản xem trước nội dung in"
                    }
                    description={
                      d.currentFinalization
                        ? "Đúng như bản chốt sẽ được in và nộp."
                        : "Bản này chưa chốt; nội dung chính thức được cố định khi Khoa chốt."
                    }
                    icon={<FileText size={20} />}
                    className="wd-card-paper"
                  >
                    <DossierSnapshotPreview snapshot={snapshot} />
                  </DetailSection>
                ) : (
                  <DetailSection
                    title="Nội dung hồ sơ"
                    icon={<FileText size={20} />}
                  >
                    <EmptyNote>
                      {d.readiness.includes("STUDENT_PROFILE_NOT_READY")
                        ? "Chưa thể tạo bản xem trước vì lớp/ngành của sinh viên chưa được Khoa xác nhận. Sau khi xác nhận, nội dung in sẽ hiện tại đây."
                        : d.proposalStatus === "APPROVED"
                          ? "Nội dung in sẽ hiện tại đây sau khi Khoa chốt hồ sơ."
                          : "Chưa có nội dung để xem trước. Khi đề cương được duyệt và Khoa chốt hồ sơ, nội dung in sẽ hiện tại đây."}
                    </EmptyNote>
                  </DetailSection>
                )}
                {!profileFirst && (
                  <DossierStudentProfile dossier={d} onResult={onResult} />
                )}
                {!!d.finalizations?.length && (
                  <FinalizationHistory key={"history-" + proposalId} d={d} />
                )}
                <DetailSection
                  title="Lịch sử hồ sơ"
                  description="Các thao tác chốt, tạo PDF và tiếp nhận bản giấy."
                  icon={<History size={20} />}
                >
                  {history.length ? (
                    <Timeline
                      label="Lịch sử thao tác hồ sơ"
                      items={history.map((h) => ({
                        key: h.id,
                        tone: "done" as const,
                        title: HISTORY_ACTIONS[h.action] ?? h.action,
                        meta: (
                          <>
                            {at(h.createdAt)} ·{" "}
                            <span className="wd-id">
                              Mã người thực hiện: {h.actorId}
                            </span>
                          </>
                        ),
                      }))}
                    />
                  ) : (
                    <EmptyNote>Chưa có thao tác chốt hoặc tiếp nhận.</EmptyNote>
                  )}
                </DetailSection>
              </div>
              <aside
                className="wd-aside"
                aria-label="Thao tác và thông tin Khoa"
              >
                {profileFirst && (
                  <DossierStudentProfile dossier={d} onResult={onResult} />
                )}
                <DossierActions key={proposalId} d={d} onResult={onResult} />
              </aside>
            </div>
          </>
        )}
      </ReviewState>
    </div>
  );
}
