import { FilterBar } from "../../shared/components/filter-bar";
import { termLabel } from "../../shared/data/term-selection";
import { useRecordTerm } from "../../shared/hooks/use-record-term";
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FilePenLine,
  GitBranch,
  History,
  MessageSquareText,
  RotateCcw,
  Save,
  Send,
} from 'lucide-react';
import { WorkflowHeading } from '../review-groups/workflow-heading';
import {
  FilterChips,
  PROPOSAL_STATUS_CHIPS,
  ProposalList,
  ProposalStatusBadge,
  WorkflowEmptyView,
  WorkflowSteps,
  emptyReason,
  reviewPhaseState,
} from '../review-groups/workflow-ui';
import {
  Chip,
  DetailBack,
  DetailHero,
  DetailSection,
  EmptyNote,
  NextStep,
  TechDetails,
  Timeline,
  formatDateTime,
} from '../review-groups/workflow-detail';
import type { TimelineItem } from '../review-groups/workflow-detail';
import { Button, Notice } from '../../shared/components/kit';
import { useWorkspace } from '../../shared/hooks/use-workspace';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ProposalContentSchema,
  ProposalVersionSaveSchema,
  SubmittedProposalContentSchema,
  emptyProposalContent,
} from '@doan/shared';
import type {
  ProposalContent,
  ProposalEditorContext,
  ProposalVersionSave,
  ProposalVersionSubmit,
  ProposalVersionView,
  ReviewQuery,
  RevisionResponse,
} from '@doan/shared';
import { proposalReviewApi } from '../proposal-reviews/api';
import {
  ProposalContent as ProposalContentView,
  ReviewState,
} from '../proposal-reviews/components';
import { proposalVersionApi as api } from './api';
import {
  ProposalFields,
  RevisionFeedback,
  VersionChanges,
  fieldLabel,
} from './components';
import { ProposalLifecycleActions } from './lifecycle-actions';
import { getErrorMessage } from '../../shared/api/error-message';
import {
  preferredWorkflowTerm,
  useWorkflowTerms,
} from '../../shared/hooks/use-workflow-terms';
import { useDebouncedValue } from '../../shared/hooks/use-debounced-value';
import { keepPreviousInScope } from '../../shared/data/keep-previous';
const errorText = (e: unknown) =>
  e ? getErrorMessage(e, 'Không thể tải/lưu đề cương.') : undefined;
const readinessText: Record<string, string> = {
  INPUT_NOT_READY: 'Thiếu dữ liệu đầu vào đã xác nhận từ bước trước',
  TERM_003: 'Đợt hoặc giai đoạn chỉnh sửa chưa mở, đã khóa hoặc hết hạn',
  DOSSIER_LOCKED: 'Hồ sơ đã chốt/khóa hoặc cần đối soát',
  STATE_TRANSITION_INVALID: 'Trạng thái hiện tại chỉ cho phép xem',
  ACTIVE_REVIEW_EXISTS: 'Còn vòng duyệt đang hoạt động',
  TOPIC_NOT_AGREED: 'GVHD cần xác nhận lại đề tài theo phân công hiện hành',
};
function useRequestKey() {
  const last = useRef<{ payload: string; key: string }>();
  return (v: unknown) => {
    const payload = JSON.stringify(v);
    if (last.current?.payload !== payload)
      last.current = { payload, key: crypto.randomUUID() };
    return last.current.key;
  };
}
export function ProposalEditorListPage() {
  const { user } = useWorkspace();
  const isStudent = user.roles.includes('STUDENT');
  const [params, setParams] = useSearchParams(),
    termId = params.get('termId') ?? '';
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(params.get('search') ?? ''),
    [status, setStatus] = useState('');
  const terms = useWorkflowTerms();
  useEffect(() => {
    if (!termId && terms.data?.[0] && !terms.isFetching)
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('termId', preferredWorkflowTerm(terms.data)!.id);
          return next;
        },
        { replace: true },
      );
  }, [termId, terms.data, terms.isFetching, setParams]);
  const requestedSearch = params.get('search');
  useEffect(() => {
    if (requestedSearch !== null) {
      setSearch(requestedSearch);
      setPage(1);
    }
  }, [requestedSearch]);
  const querySearch = useDebouncedValue(search);
  const list = useQuery({
    queryKey: ['proposal-editor-list', termId, page, querySearch, status],
    queryFn: () =>
      proposalReviewApi.list(termId, {
        page,
        limit: 20,
        search: querySearch,
        status: (status || undefined) as ReviewQuery['status'],
      }),
    enabled: !!termId,
    placeholderData: keepPreviousInScope('proposal-editor-list', termId),
  });
  const filtersActive = !!(search || status);
  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setPage(1);
  };
  // Đã có danh sách đợt nhưng ô chọn đợt chưa kịp ghi vào địa chỉ: vẫn coi là đang tải, tránh chớp khung "chưa có đợt".
  const waitingForTerm = !termId && (terms.isLoading || !!terms.data?.length);
  return (
    <div className="wf-page">
      <WorkflowHeading path="/topic/proposal" />
      <WorkflowSteps current="proposal" termId={termId} />
      <section className="rg-panel mb-5">
        <div className="rg-panel-heading">
          <div>
            <h2>{isStudent ? 'Đề cương của bạn' : 'Danh sách đề cương'}</h2>
            <p>
              {isStudent
                ? 'Mở đề cương để soạn, nộp và xem lịch sử các phiên bản.'
                : 'Chọn một đề cương để xem nội dung và lịch sử các phiên bản.'}
            </p>
          </div>
          {list.data && (
            <span className="rg-panel-badge">{list.data.total} đề cương</span>
          )}
        </div>
        {!isStudent && (
          <FilterChips
            label="Lọc nhanh theo trạng thái"
            options={PROPOSAL_STATUS_CHIPS}
            value={status}
            onChange={(value) => {
              setStatus(value);
              setPage(1);
            }}
          />
        )}
        <FilterBar>
          <label className="text-sm">
            Đợt đồ án
            <select
              aria-label="Đợt đề cương"
              className="mt-2 w-full rounded border p-2"
              value={termId}
              onChange={(e) => {
                setParams({ termId: e.target.value });
                setPage(1);
              }}
            >
              <option value="">Chọn đợt</option>
              {terms.data?.map((t) => (
                <option key={t.id} value={t.id}>
                  {termLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <input
            aria-label="Tìm hồ sơ chỉnh sửa"
            placeholder="Tên đề tài, sinh viên, mã SV…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </FilterBar>
      </section>
      <ReviewState
        loading={
          waitingForTerm || terms.isLoading || (!!termId && list.isLoading)
        }
        error={errorText(terms.error || list.error)}
        empty={!termId || !list.data?.data.length}
        emptyView={
          <WorkflowEmptyView
            page="proposal"
            reason={emptyReason(termId, filtersActive)}
            termId={termId}
            onClearFilters={clearFilters}
          />
        }
      >
        <ProposalList
          items={list.data?.data ?? []}
          to={(id) => `/topic/proposal/${id}`}
          actionLabel="Mở đề cương & lịch sử"
        />
      </ReviewState>
      {list.data && list.data.total > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p>
            {list.data.total} hồ sơ · Trang {page}/{list.data.totalPages}
          </p>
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
/** Cuộn một khối vào tầm nhìn; tôn trọng chế độ "giảm chuyển động" của người dùng. */
function bringIntoView(
  el: Element | null | undefined,
  block: ScrollLogicalPosition,
) {
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el?.scrollIntoView?.({ block, behavior: calm ? 'auto' : 'smooth' });
}
function stateLabel(state: ProposalVersionView['state']) {
  return state === 'DRAFT'
    ? 'Bản nháp'
    : state === 'SEALED'
      ? 'Đã gửi duyệt'
      : 'Legacy chưa đối soát';
}
/** Một dòng mô tả giai đoạn chỉnh sửa đề cương của đợt (giờ Việt Nam). */
function editWindow(phase: ProposalEditorContext['phase']) {
  if (!phase) return 'Chưa thiết lập giai đoạn';
  const state = reviewPhaseState(phase);
  if (state.label === 'Đang mở')
    return `Đang mở · đến ${formatDateTime(phase.endsAt)}`;
  if (state.label === 'Chưa đến ngày mở')
    return `Chưa mở · từ ${formatDateTime(phase.startsAt)}`;
  return `${state.label} · ${formatDateTime(phase.endsAt)}`;
}
/** Lời nhắc "việc cần làm tiếp theo", phụ thuộc trạng thái đề cương và quyền thao tác. */
function EditorGuide({
  context,
  isStudent,
  historical = false,
}: {
  context: ProposalEditorContext;
  isStudent: boolean;
  /** Đang xem một phiên bản cũ: chỉ giữ lời nhắc về hồ sơ đã duyệt. */
  historical?: boolean;
}) {
  const canSave = context.allowedActions.includes('save');
  const canWithdraw = !!context.lifecycle?.allowedActions.includes('withdraw');
  if (context.status === 'APPROVED')
    return (
      <NextStep
        tone="success"
        icon={<CheckCheck size={20} />}
        title="Đề cương đã được duyệt"
      >
        Phiên bản này chỉ để xem. Khoa chốt hồ sơ chính thức trước khi sinh
        viên tải PDF để in, xin chữ ký và nộp Khoa.{' '}
        <Link to={`/topic/dossier/${context.proposalId}`}>
          Mở hồ sơ & bản in
        </Link>
      </NextStep>
    );
  if (historical) return null;
  if (canSave && context.status === 'REVISION_REQUESTED')
    return (
      <NextStep
        tone="warn"
        icon={<MessageSquareText size={20} />}
        title="Đề cương cần chỉnh sửa theo góp ý"
      >
        Đọc góp ý ở khung bên dưới, sửa nội dung và ghi phản hồi cho từng góp
        ý. Sau đó bấm “Lưu nháp mới”, rồi “Gửi duyệt lại”.
      </NextStep>
    );
  if (canSave)
    return (
      <NextStep
        icon={<FilePenLine size={20} />}
        title={
          context.submittedVersionId
            ? 'Bạn đang chỉnh sửa bản nháp'
            : 'Bạn đang soạn đề cương'
        }
      >
        {context.submittedVersionId
          ? 'Sửa nội dung rồi bấm “Lưu nháp mới”. Khi sẵn sàng, bấm “Gửi duyệt lại” để chuyển cho Khoa.'
          : 'Điền các mục bên dưới và bấm “Lưu nháp mới” để giữ lại (có thể lưu nhiều lần). Khi đủ nội dung, bấm “Gửi duyệt” để chuyển cho Khoa.'}
      </NextStep>
    );
  const withdrawHint = canWithdraw
    ? ' Nếu cần sửa, hãy bấm “Rút về nháp” ở khung bên dưới.'
    : '';
  if (context.status === 'SUBMITTED')
    return (
      <NextStep
        icon={<Clock size={20} />}
        title="Đề cương đã gửi, đang chờ Khoa phân nhóm duyệt"
      >
        {isStudent
          ? `Bạn chưa thể sửa nội dung lúc này.${withdrawHint}`
          : 'Đây là bản sinh viên đã nộp, chỉ để xem. Bạn có thể xem toàn bộ nội dung và các phiên bản đã lưu.'}
      </NextStep>
    );
  if (context.status === 'UNDER_REVIEW')
    return (
      <NextStep
        icon={<Clock size={20} />}
        title="Đề cương đang được nhóm duyệt xem xét"
      >
        {isStudent
          ? `Bạn sẽ nhận được kết luận khi nhóm duyệt hoàn tất.${withdrawHint}`
          : 'Bạn có thể xem nội dung và các phiên bản đã lưu của đề cương.'}
      </NextStep>
    );
  if (context.status === 'REVISION_REQUESTED')
    return (
      <NextStep
        tone="warn"
        icon={<MessageSquareText size={20} />}
        title={
          isStudent
            ? 'Đề cương cần chỉnh sửa theo góp ý'
            : 'Đang chờ sinh viên chỉnh sửa'
        }
      >
        {isStudent
          ? 'Hiện bạn chưa sửa được (lý do nếu có nằm trong thông báo màu vàng). Góp ý của giảng viên ở khung bên dưới.'
          : 'Sinh viên sẽ sửa theo góp ý rồi gửi duyệt lại. Bạn có thể xem góp ý và các phiên bản đã lưu.'}
      </NextStep>
    );
  return (
    <NextStep icon={<Eye size={20} />} title="Chế độ chỉ xem">
      {isStudent
        ? 'Hiện chưa có thao tác chỉnh sửa nào khả dụng cho đề cương này.'
        : 'Nội dung do sinh viên soạn và chỉnh sửa. Bạn có thể xem toàn bộ nội dung và lịch sử các phiên bản.'}
    </NextStep>
  );
}
function Editor({ context }: { context: ProposalEditorContext }) {
  const client = useQueryClient(),
    key = useRequestKey();
  const [initial] = useState(() =>
    context.status === 'REVISION_REQUESTED'
      ? context.submittedVersion
      : (context.workingVersion ?? context.submittedVersion),
  );
  const parsed = initial
    ? ProposalContentSchema.safeParse(initial.content)
    : { success: true as const, data: emptyProposalContent };
  const [content, setContent] = useState<ProposalContent>(
    parsed.success
      ? structuredClone(parsed.data)
      : structuredClone(emptyProposalContent),
  );
  const [responses, setResponses] = useState<RevisionResponse[]>(
      initial?.responses ?? [],
    ),
    [summary, setSummary] = useState(''),
    [revision, setRevision] = useState(context.revision),
    [baseId, setBaseId] = useState(initial?.id),
    [baseNumber, setBaseNumber] = useState(initial?.versionNumber),
    [currentId, setCurrentId] = useState(context.workingVersionId),
    [dirty, setDirty] = useState(false),
    [feedback, setFeedback] = useState(''),
    [validation, setValidation] = useState('');
  const allowed = context.allowedActions.includes('save') && parsed.success;
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({
        queryKey: ['proposal-editing-context', context.proposalId],
      }),
      client.invalidateQueries({
        queryKey: ['proposal-version-history', context.proposalId],
      }),
      client.invalidateQueries({ queryKey: ['proposal-editor-list'] }),
      client.invalidateQueries({ queryKey: ['proposal-queue'] }),
      client.invalidateQueries({
        queryKey: ['review-proposal', context.proposalId],
      }),
    ]);
  };
  const save = useMutation({
    mutationFn: (input: ProposalVersionSave) =>
      api.save(context.proposalId, input, key({ kind: 'save', input })),
    onSuccess: async (result) => {
      setRevision(result.proposalRevision);
      setBaseId(result.id);
      setBaseNumber(result.versionNumber);
      setResponses(result.responses);
      setCurrentId(result.id);
      setDirty(false);
      setSummary('');
      setFeedback(
        `Đã lưu bản nháp v${result.versionNumber}. Bản này chưa được gửi duyệt.`,
      );
      await refresh();
    },
  });
  const submit = useMutation({
    mutationFn: (input: ProposalVersionSubmit) =>
      api.submit(context.proposalId, input, key({ kind: 'submit', input })),
    onSuccess: async (result) => {
      setRevision(result.proposalRevision);
      setDirty(false);
      setFeedback(
        `Đã gửi duyệt phiên bản v${result.versionNumber}. Nội dung bản này đã được khóa; đang chờ Khoa phân nhóm duyệt.`,
      );
      await refresh();
    },
  });
  const busy = save.isPending || submit.isPending;
  function saveDraft() {
    const result = ProposalVersionSaveSchema.safeParse({
      expectedRevision: revision,
      basedOnVersionId: baseId,
      content,
      changeSummary: summary || undefined,
      responses,
    });
    if (!result.success) {
      setValidation(result.error.issues.map((i) => i.message).join('\n'));
      return;
    }
    setValidation('');
    save.mutate(result.data);
  }
  function send() {
    if (dirty || !currentId) {
      setValidation('Hãy lưu nháp trước khi gửi bản đang chỉnh sửa.');
      return;
    }
    const parsed = SubmittedProposalContentSchema.safeParse(content);
    if (!parsed.success) {
      setValidation(
        parsed.error.issues
          .map((i) => `${fieldLabel(i.path as (string | number)[])}: ${i.message}`)
          .join('\n'),
      );
      return;
    }
    setValidation('');
    submit.mutate({ expectedRevision: revision, versionId: currentId });
  }
  const canSubmit = context.allowedActions.includes('submit'),
    showActions = allowed || canSubmit,
    submitReady = canSubmit && !dirty && !!currentId,
    submitLabel = context.submittedVersionId ? 'Gửi duyệt lại' : 'Gửi duyệt',
    errorMessage = validation || errorText(save.error || submit.error) || '',
    errorLines = errorMessage ? errorMessage.split('\n') : [],
    shownFeedback = dirty ? '' : feedback;
  const hint = dirty
    ? `Bạn có thay đổi chưa lưu. Bấm “Lưu nháp mới” để giữ lại nội dung${canSubmit ? ` trước khi ${submitLabel.toLocaleLowerCase('vi-VN')}` : ''}.`
    : !currentId
      ? `Chưa có bản nháp nào. Bấm “Lưu nháp mới” để lưu bản đầu tiên${canSubmit ? ', sau đó mới gửi duyệt được' : ''}.`
      : canSubmit
        ? `Bản nháp đã được lưu. Kiểm tra lại nội dung rồi bấm “${submitLabel}” để chuyển cho Khoa.`
        : 'Bản nháp đã được lưu. Mỗi lần lưu tạo một phiên bản mới trong lịch sử.';
  // Lỗi hoặc kết quả gửi duyệt hiện ở đầu khung; đưa nó vào tầm nhìn vì nút bấm nằm ở cuối trang.
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (errorMessage || submit.isSuccess)
      bringIntoView(noticeRef.current, 'nearest');
  }, [errorMessage, submit.isSuccess]);
  return (
    <div
      className="wd-editor"
      data-refresh-draft
      data-refresh-unsaved={dirty ? 'true' : undefined}
    >
      <div className="wd-notices" ref={noticeRef}>
        {shownFeedback && <Notice tone="success">{shownFeedback}</Notice>}
        {errorMessage && (
          <Notice tone="danger">
            {errorLines.length > 1 ? (
              <>
                <strong>Cần chỉnh lại các mục sau:</strong>
                <ul className="wd-bullets">
                  {errorLines.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </>
            ) : (
              errorMessage
            )}
            {!validation && (
              <div className="wd-notice-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => window.location.reload()}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải lại từ server
                </Button>
              </div>
            )}
          </Notice>
        )}
        {!parsed.success && (
          <Notice tone="warning">
            Nội dung legacy chưa đúng ProposalContentV1. Chỉ xem bản gốc bên
            dưới; cần đối soát trước khi chuyển mẫu, không tự điền thay.
          </Notice>
        )}
      </div>
      <RevisionFeedback
        feedback={context.feedback}
        responses={responses}
        disabled={busy}
        readOnly={!allowed}
        attention={context.status === 'REVISION_REQUESTED'}
        onChange={(values) => {
          setResponses(values);
          setDirty(true);
        }}
      />
      <section className="wd-card" aria-label="Bản làm việc hiện hành">
        <header className="wd-card-head">
          <span className="wd-card-icon" aria-hidden="true">
            <FilePenLine size={20} />
          </span>
          <div className="wd-card-title">
            <h2>{allowed ? 'Bản làm việc hiện hành' : 'Nội dung đề cương hiện tại'}</h2>
            <p>
              {allowed
                ? `${baseNumber ? `Dựa trên v${baseNumber}` : 'Bản đầu tiên'} · Mỗi lần lưu tạo một bản mới`
                : baseNumber
                  ? `Phiên bản v${baseNumber}`
                  : 'Chưa có phiên bản nào'}
            </p>
          </div>
          {dirty && (
            <div className="wd-card-aside">
              <Chip tone="warn">Có thay đổi chưa lưu</Chip>
            </div>
          )}
        </header>
        <div className="wd-card-body">
          {allowed ? (
            <>
              <ProposalFields
                content={content}
                disabled={busy}
                onChange={(value) => {
                  setContent(value);
                  setDirty(true);
                }}
              />
              <label className="wd-field">
                <span className="wd-label">Tóm tắt thay đổi (tùy chọn)</span>
                <span className="wd-field-hint">
                  Ghi ngắn bạn đã sửa gì để giảng viên dễ theo dõi, ví dụ: “Bổ
                  sung mục tiêu 2, sửa kế hoạch tuần 3”.
                </span>
                <textarea
                  aria-label="Tóm tắt thay đổi"
                  rows={2}
                  maxLength={2000}
                  className="w-full rounded border p-2"
                  disabled={busy}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
            </>
          ) : (
            <>
              {initial ? (
                <ProposalContentView content={initial.content} plain />
              ) : (
                <EmptyNote>Chưa có nội dung đề cương nào được lưu.</EmptyNote>
              )}
              <p className="wd-help">
                Chỉ đọc theo quyền/trạng thái hiện tại. Không sửa trực tiếp bản
                đã gửi hoặc đã chốt.
              </p>
            </>
          )}
        </div>
        {showActions && (
          <div className="wd-actionbar">
            <p className="wd-hint" aria-live="polite">
              {hint}
            </p>
            <div className="wd-actions">
              {allowed && (
                <Button
                  type="button"
                  variant={submitReady ? 'secondary' : 'primary'}
                  disabled={busy}
                  loading={save.isPending}
                  onClick={saveDraft}
                >
                  <Save size={16} aria-hidden="true" />
                  {save.isPending ? 'Đang lưu…' : 'Lưu nháp mới'}
                </Button>
              )}
              {canSubmit && (
                <Button
                  type="button"
                  variant={submitReady ? 'primary' : 'secondary'}
                  disabled={busy || dirty || !currentId}
                  loading={submit.isPending}
                  onClick={send}
                >
                  <Send size={16} aria-hidden="true" />
                  {submit.isPending ? 'Đang gửi…' : submitLabel}
                </Button>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
/** Lịch sử phiên bản: tải theo trang, nhớ các bản đã thấy để chọn so sánh. */
function useVersionHistory(proposalId: string) {
  const [page, setPage] = useState(1),
    [known, setKnown] = useState<ProposalVersionView[]>([]);
  const history = useQuery({
    queryKey: ['proposal-version-history', proposalId, page],
    queryFn: () => api.list(proposalId, page),
  });
  useEffect(() => {
    if (history.data)
      setKnown((old) => {
        const map = new Map(old.map((v) => [v.id, v]));
        for (const v of history.data!.data) map.set(v.id, v);
        return [...map.values()].sort(
          (a, b) => b.versionNumber - a.versionNumber,
        );
      });
  }, [history.data]);
  return { page, setPage, known, history };
}
type VersionHistoryState = ReturnType<typeof useVersionHistory>;
function VersionTimeline({
  proposalId,
  context,
  viewingId,
  versions,
  onCompare,
}: {
  proposalId: string;
  context: ProposalEditorContext;
  viewingId?: string;
  versions: VersionHistoryState;
  onCompare: (fromId: string, toId: string) => void;
}) {
  const { history, page, setPage, known } = versions;
  const items: TimelineItem[] = (history.data?.data ?? []).map((v) => {
    const link = `/topic/proposal/${proposalId}/versions/${v.id}`,
      previous = known[known.findIndex((k) => k.id === v.id) + 1];
    return {
      key: v.id,
      tone:
        v.id === viewingId || v.id === context.workingVersionId
          ? 'active'
          : v.state === 'SEALED'
            ? 'done'
            : v.state === null
              ? 'warn'
              : 'idle',
      title: (
        <Link to={link} aria-label={`Xem phiên bản v${v.versionNumber}`}>
          Phiên bản v{v.versionNumber}
        </Link>
      ),
      chips: (
        <>
          <Chip
            tone={
              v.state === 'SEALED'
                ? 'success'
                : v.state === null
                  ? 'warn'
                  : 'neutral'
            }
          >
            {stateLabel(v.state)}
          </Chip>
          {v.id === context.submittedVersionId && (
            <Chip tone="info">Bản đã nộp</Chip>
          )}
          {v.id === context.workingVersionId && (
            <Chip tone="info">Bản đang soạn</Chip>
          )}
          {v.id === viewingId && <Chip tone="success">Đang xem</Chip>}
        </>
      ),
      meta: `${v.authorName ?? 'Chưa có tác giả legacy'} · Lưu ${formatDateTime(v.createdAt)}${v.submittedAt ? ` · Gửi duyệt ${formatDateTime(v.submittedAt)}` : ''}`,
      body: v.changeSummary ? <>Tóm tắt: {v.changeSummary}</> : undefined,
      actions: (
        <>
          {v.id !== viewingId && (
            <Link className="wd-tl-action" to={link}>
              Xem nội dung
            </Link>
          )}
          {previous && (
            <button
              type="button"
              className="wd-tl-action"
              onClick={() => onCompare(previous.id, v.id)}
            >
              So sánh với bản trước
            </button>
          )}
        </>
      ),
    };
  });
  return (
    <DetailSection
      title="Lịch sử phiên bản"
      description="Mỗi lần lưu nháp hoặc gửi duyệt tạo một phiên bản mới; bản cũ luôn được giữ lại."
      icon={<History size={20} />}
      aside={
        history.data ? <Chip tone="info">{history.data.total} bản</Chip> : null
      }
    >
      <ReviewState
        loading={history.isLoading}
        loadingText="Đang tải lịch sử phiên bản…"
        error={errorText(history.error)}
        empty={!history.data?.data.length}
        emptyView={
          <EmptyNote>
            Chưa có phiên bản nào. Bản đầu tiên sẽ xuất hiện sau khi “Lưu nháp
            mới”.
          </EmptyNote>
        }
      >
        <Timeline items={items} label="Các phiên bản của đề cương" />
        {history.data && history.data.totalPages > 1 && (
          <div className="wd-pager">
            <span>
              Trang {page}/{history.data.totalPages}
            </span>
            <div>
              <Button
                type="button"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Trước
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={page >= history.data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight size={16} aria-hidden="true" />
                Sau
              </Button>
            </div>
          </div>
        )}
      </ReviewState>
    </DetailSection>
  );
}
function VersionCompare({
  proposalId,
  known,
  from,
  to,
  setFrom,
  setTo,
}: {
  proposalId: string;
  known: ProposalVersionView[];
  from: string;
  to: string;
  setFrom: (id: string) => void;
  setTo: (id: string) => void;
}) {
  const compare = useQuery({
    queryKey: ['proposal-version-compare', proposalId, from, to],
    queryFn: () => api.compare(proposalId, from, to),
    enabled: !!from && !!to,
  });
  return (
    <div className="wd-main wd-anchor" id="so-sanh-phien-ban">
      <DetailSection
        title="So sánh hai phiên bản"
        description="Chọn hai phiên bản để xem nội dung nào đã thay đổi giữa chúng."
        icon={<GitBranch size={20} />}
      >
        <div className="wd-compare">
          {(
            [
              ['Bản trước', from, setFrom],
              ['Bản sau', to, setTo],
            ] as const
          ).map(([label, value, set]) => (
            <label className="wd-field" key={label}>
              <span className="wd-label">{label}</span>
              <select
                aria-label={label}
                className="w-full rounded border p-2"
                value={value}
                onChange={(e) => set(e.target.value)}
              >
                <option value="">Chọn phiên bản</option>
                {known.map((v) => (
                  <option key={v.id} value={v.id}>
                    v{v.versionNumber} · {stateLabel(v.state)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {!(from && to) && (
          <p className="wd-help">
            Chọn cả hai phiên bản ở trên, hoặc bấm “So sánh với bản trước” ở một
            dòng trong lịch sử phiên bản.
          </p>
        )}
      </DetailSection>
      {from && to && (
        <ReviewState
          loading={compare.isLoading}
          loadingText="Đang so sánh hai phiên bản…"
          error={errorText(compare.error)}
        >
          {compare.data && <VersionChanges changes={compare.data.changes} />}
        </ReviewState>
      )}
    </div>
  );
}
export function ProposalEditorPage() {
  const { proposalId = '', versionId } = useParams();
  return (
    <ProposalEditorPageContent
      key={proposalId}
      proposalId={proposalId}
      versionId={versionId}
    />
  );
}
function ProposalEditorPageContent({
  proposalId,
  versionId,
}: {
  proposalId: string;
  versionId?: string;
}) {
  const { user } = useWorkspace();
  const isStudent = user.roles.includes('STUDENT');
  const [editorEpoch, setEditorEpoch] = useState(0),
    [from, setFrom] = useState(''),
    [to, setTo] = useState('');
  const context = useQuery({
    queryKey: ['proposal-editing-context', proposalId],
    queryFn: () => api.context(proposalId),
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  useRecordTerm(context.data?.termId);
  const historical = useQuery({
    queryKey: ['proposal-version', proposalId, versionId],
    queryFn: () => api.detail(proposalId, versionId!),
    enabled: !!versionId,
  });
  const versions = useVersionHistory(proposalId);
  const ctx = context.data;
  const compareVersions = (fromId: string, toId: string) => {
    setFrom(fromId);
    setTo(toId);
    window.requestAnimationFrame(() =>
      bringIntoView(document.getElementById('so-sanh-phien-ban'), 'start'),
    );
  };
  return (
    <div className="wf-page wd-page">
      <DetailBack to={ctx ? `/topic/proposal?termId=${ctx.termId}` : '/topic/proposal'}>
        Danh sách đề cương
      </DetailBack>
      {!ctx && (
        <DetailHero
          eyebrow="Đề cương & xét duyệt"
          title="Đề cương và lịch sử phiên bản"
        />
      )}
      <ReviewState
        loading={
          context.isLoading ||
          (!context.isFetchedAfterMount && context.isFetching)
        }
        error={errorText(context.error)}
      >
        {ctx && (
          <>
            <DetailHero
              eyebrow={
                isStudent ? 'Đề cương của tôi' : 'Đề cương và lịch sử phiên bản'
              }
              title={ctx.title}
              person={{ name: ctx.studentName }}
              badges={
                <>
                  <ProposalStatusBadge status={ctx.status} />
                  {ctx.submittedVersion && (
                    <span className="wf-version" title="Phiên bản đã nộp">
                      v{ctx.submittedVersion.versionNumber}
                    </span>
                  )}
                </>
              }
              facts={[
                {
                  label: 'Bản đã nộp',
                  value: ctx.submittedVersion
                    ? `v${ctx.submittedVersion.versionNumber} · ${formatDateTime(ctx.submittedVersion.submittedAt, 'chưa rõ thời điểm nộp')}`
                    : 'Chưa nộp',
                },
                {
                  label: 'Bản đang soạn',
                  value: ctx.workingVersion
                    ? `v${ctx.workingVersion.versionNumber} · lưu ${formatDateTime(ctx.workingVersion.createdAt)}`
                    : 'Chưa có bản nháp',
                },
                {
                  label: 'Giai đoạn chỉnh sửa',
                  value: editWindow(ctx.phase),
                },
              ]}
            />
            <WorkflowSteps current="proposal" termId={ctx.termId} />
            <div className="wd-layout wd-layout-flow">
              <div className="wd-main">
                <EditorGuide
                  context={ctx}
                  isStudent={isStudent}
                  historical={!!versionId}
                />
                {ctx.readiness.length > 0 && (
                  <Notice tone="warning">
                    <strong>Hiện chưa thể chỉnh sửa đề cương.</strong>
                    <ul className="wd-bullets">
                      {ctx.readiness.map((code) => (
                        <li key={code}>
                          {readinessText[code] ??
                            'Dữ liệu cần được kiểm tra lại'}
                        </li>
                      ))}
                    </ul>
                    <p className="wd-help">
                      Hãy kiểm tra lại trạng thái đề cương, giai đoạn của đợt và
                      các bước trước đó; hệ thống không tự tạo xác nhận thay
                      người dùng.
                    </p>
                  </Notice>
                )}
                {versionId ? (
                  <ReviewState
                    loading={historical.isLoading}
                    loadingText="Đang tải phiên bản…"
                    error={errorText(historical.error)}
                  >
                    {historical.data && (
                      <>
                        <NextStep
                          icon={<History size={20} />}
                          title={`Bạn đang xem phiên bản cũ v${historical.data.versionNumber} (chỉ đọc)`}
                        >
                          Bản được lưu lúc{' '}
                          {formatDateTime(historical.data.createdAt)}
                          {' bởi '}
                          {historical.data.authorName ??
                            'tác giả legacy chưa xác định'}
                          ; không thể sửa trực tiếp.{' '}
                          <Link to={`/topic/proposal/${proposalId}`}>
                            Trở lại bản làm việc
                          </Link>
                        </NextStep>
                        <ProposalContentView
                          content={historical.data.content}
                          title={`Nội dung phiên bản v${historical.data.versionNumber}`}
                          description={`${historical.data.authorName ?? 'Tác giả legacy chưa xác định'} · ${formatDateTime(historical.data.createdAt)}`}
                        />
                        <RevisionFeedback
                          feedback={ctx.feedback.filter(
                            (f) =>
                              f.sourceVersionId === historical.data!.id ||
                              historical.data!.responses.some(
                                (r) =>
                                  r.targetId === f.targetId &&
                                  r.targetType === f.targetType,
                              ),
                          )}
                          responses={historical.data.responses}
                          disabled
                          readOnly
                          onChange={() => {}}
                        />
                        <TechDetails
                          description="Dùng khi cần đối chiếu nội dung phiên bản này."
                          items={[
                            {
                              label: 'Mã băm nội dung (hash)',
                              value:
                                historical.data.contentHash ??
                                'Chưa có metadata',
                            },
                            {
                              label: 'Mã phiên bản',
                              value: historical.data.id,
                            },
                          ]}
                        />
                      </>
                    )}
                  </ReviewState>
                ) : (
                  <>
                    <ProposalLifecycleActions
                      context={ctx}
                      onTransition={() => setEditorEpoch((value) => value + 1)}
                    />
                    <Editor key={`${proposalId}:${editorEpoch}`} context={ctx} />
                  </>
                )}
              </div>
              <aside className="wd-aside" aria-label="Lịch sử phiên bản">
                <VersionTimeline
                  proposalId={proposalId}
                  context={ctx}
                  viewingId={versionId}
                  versions={versions}
                  onCompare={compareVersions}
                />
                <TechDetails
                  description="Dùng khi cần đối chiếu hoặc báo lỗi với quản trị viên."
                  items={[
                    { label: 'Mã hồ sơ đề cương', value: proposalId },
                    { label: 'Mã đề tài', value: ctx.topicId },
                  ]}
                />
              </aside>
            </div>
            <VersionCompare
              proposalId={proposalId}
              known={versions.known}
              from={from}
              to={to}
              setFrom={setFrom}
              setTo={setTo}
            />
          </>
        )}
      </ReviewState>
    </div>
  );
}
