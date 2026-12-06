import { FilterBar } from "../../shared/components/filter-bar";
import { termLabel } from "../../shared/data/term-selection";
import { useRecordTerm } from "../../shared/hooks/use-record-term";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CheckCheck,
  History,
  RotateCcw,
  Play,
  Save,
  Users,
} from 'lucide-react';
import { WorkflowHeading } from '../review-groups/workflow-heading';
import {
  Chip,
  DetailBack,
  DetailHero,
  DetailSection,
  EmptyNote,
  TechDetails,
  Timeline,
  formatDateTime,
} from '../review-groups/workflow-detail';
import {
  FilterChips,
  PROPOSAL_STATUS_CHIPS,
  ProposalStatusBadge,
  ReviewPhaseCard,
  WorkflowEmptyView,
  WorkflowSteps,
  emptyReason,
} from '../review-groups/workflow-ui';
import React, { useEffect, useRef, useState } from 'react';
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AssignReviewSchema, ReviewCommentSchema } from '@doan/shared';
import type {
  AssignReview,
  ProposalReviewView,
  ReviewCandidate,
  ReviewDecisionInput,
  ReviewQuery,
} from '@doan/shared';
import { proposalReviewApi as api, ReviewProposalDetail } from './api';
import {
  DecisionForm,
  ProposalContent,
  ReviewEvidence,
  ReviewState,
  reviewStatusLabel,
} from './components';
import { getErrorMessage } from '../../shared/api/error-message';
import { Button, Notice } from '../../shared/components/kit';
import { useWorkspace } from '../../shared/hooks/use-workspace';
import { canAccessRoute, routeManifest } from '../../app/router/route-manifest';
import { AUTH_API } from '../../shared/api/api-session';
import {
  preferredWorkflowTerm,
  useWorkflowTerms,
} from '../../shared/hooks/use-workflow-terms';
import { useDebouncedValue } from '../../shared/hooks/use-debounced-value';
import { keepPreviousInScope } from '../../shared/data/keep-previous';
const message = (e: unknown) =>
  e ? getErrorMessage(e, 'Không thể xử lý đề cương. Hãy thử lại.') : undefined;
function useRequestKey() {
  const saved = useRef<{ payload: string; key: string }>();
  return (payload: unknown) => {
    const signature = JSON.stringify(payload);
    if (saved.current?.payload !== signature)
      saved.current = { payload: signature, key: crypto.randomUUID() };
    return saved.current.key;
  };
}
const date = (v: string) =>
  new Date(v).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export function ProposalReviewQueuePage() {
  const { user } = useWorkspace();
  const groupsRoute = routeManifest.find(
    (route) => route.path === '/topic/review-groups',
  )!;
  const [params, setParams] = useSearchParams(),
    termId = params.get('termId') ?? '';
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(params.get('search') ?? ''),
    [departmentId, setDepartment] = useState(''),
    [status, setStatus] = useState(''),
    [unassigned, setUnassigned] = useState(false);
  const terms = useWorkflowTerms();
  const requestedSearch = params.get('search');
  useEffect(() => {
    if (requestedSearch !== null) {
      setSearch(requestedSearch);
      setPage(1);
    }
  }, [requestedSearch]);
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
  const options = useQuery({
    queryKey: ['proposal-review-options', termId],
    queryFn: () => api.options(termId),
    enabled: !!termId,
  });
  const querySearch = useDebouncedValue(search);
  const q: ReviewQuery = {
    page,
    limit: 20,
    search: querySearch,
    departmentId: departmentId || undefined,
    status: (status || undefined) as ReviewQuery['status'],
    unassigned: unassigned ? 'true' : undefined,
  };
  const list = useQuery({
    queryKey: ['proposal-queue', termId, q],
    queryFn: () => api.list(termId, q),
    enabled: !!termId,
    placeholderData: keepPreviousInScope('proposal-queue', termId),
  });
  const filtersActive = !!(search || departmentId || status || unassigned);
  const clearFilters = () => {
    setSearch('');
    setDepartment('');
    setStatus('');
    setUnassigned(false);
    setPage(1);
  };
  // Đã có danh sách đợt nhưng ô chọn đợt chưa kịp ghi vào địa chỉ: vẫn coi là đang tải, tránh chớp khung "chưa có đợt".
  const waitingForTerm =
    !termId && (terms.isLoading || !!terms.data?.length);
  const isStudent = user.roles.includes('STUDENT');
  return (
    <div className="wf-page">
      <WorkflowHeading
        path="/topic/reviews"
        actions={
          canAccessRoute(groupsRoute, user, AUTH_API) ? (
            <Link
              className="btn btn-secondary"
              to={`/topic/review-groups?termId=${encodeURIComponent(termId)}`}
            >
              {user.roles.includes('FACULTY')
                ? 'Quản lý nhóm duyệt'
                : 'Nhóm duyệt của tôi'}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : isStudent ? (
            <Link
              className="btn btn-secondary"
              to={`/topic/proposal?termId=${encodeURIComponent(termId)}`}
            >
              Đề cương của tôi
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ) : undefined
        }
      />
      <WorkflowSteps current="reviews" termId={termId} />
      {termId && options.data && (
        <ReviewPhaseCard phase={options.data.phase} termId={termId} />
      )}
      <section className="rg-panel mb-5">
        <div className="rg-panel-heading">
          <div>
            <h2>{isStudent ? 'Hồ sơ của bạn' : 'Danh sách hồ sơ'}</h2>
            <p>
              {isStudent
                ? 'Kết quả và nhận xét xét duyệt đề cương của bạn.'
                : 'Lọc nhanh theo trạng thái hoặc tìm theo tên đề tài, sinh viên, mã SV.'}
            </p>
          </div>
          {list.data && (
            <span className="rg-panel-badge">{list.data.total} hồ sơ</span>
          )}
        </div>
        <FilterChips
          label="Lọc nhanh theo trạng thái"
          options={PROPOSAL_STATUS_CHIPS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
          toggle={
            options.data?.canAssign
              ? {
                  label: 'Chỉ hồ sơ chưa có vòng đang hoạt động',
                  pressed: unassigned,
                  onChange: (value) => {
                    setUnassigned(value);
                    setPage(1);
                  },
                }
              : undefined
          }
        />
        <FilterBar>
          <label>
            Đợt đồ án
            <select
              aria-label="Đợt xét duyệt"
              className="mt-2 w-full rounded border p-2"
              value={termId}
              onChange={(e) => {
                setParams({ termId: e.target.value });
                setPage(1);
                setDepartment('');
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
          <label>
            Bộ môn
            <select
              aria-label="Bộ môn xét duyệt"
              className="mt-2 w-full rounded border p-2"
              value={departmentId}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Trong phạm vi được cấp</option>
              {options.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Trạng thái
            <select
              aria-label="Trạng thái đề cương"
              className="mt-2 w-full rounded border p-2"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả trạng thái</option>
              {[
                'SUBMITTED',
                'UNDER_REVIEW',
                'REVISION_REQUESTED',
                'APPROVED',
              ].map((s) => (
                <option key={s} value={s}>
                  {reviewStatusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <input
            aria-label="Tìm đề cương"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tên đề tài, sinh viên, mã SV…"
          />
        </FilterBar>
      </section>
      <ReviewState
        loading={
          waitingForTerm || terms.isLoading || (!!termId && list.isLoading)
        }
        error={message(terms.error || options.error || list.error)}
        empty={!termId || !list.data?.data.length}
        emptyView={
          <WorkflowEmptyView
            page="reviews"
            reason={emptyReason(termId, filtersActive)}
            termId={termId}
            onClearFilters={clearFilters}
          />
        }
      >
        <section className="rg-panel">
          <div className="rg-table-scroll">
            <table className="w-full text-left responsive-table">
              <thead>
                <tr>
                  <th className="p-4">Đề cương / sinh viên</th>
                  <th className="p-4">Bộ môn</th>
                  <th className="p-4">Phiên bản</th>
                  <th className="p-4">Trạng thái / nhóm</th>
                  <th className="p-4">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {list.data?.data.map((p) => (
                  <tr className="border-t" key={p.id}>
                    <td className="p-4" data-label="Đề cương / sinh viên">
                      <div>
                        <strong className="block min-w-[180px]">
                          {p.title}
                        </strong>
                        <span className="mt-1 block text-slate-500">
                          {p.studentName} · {p.studentCode}
                        </span>
                      </div>
                    </td>
                    <td className="p-4" data-label="Bộ môn">
                      <div>
                        {p.departmentName ?? 'Chưa xác định bộ môn'}
                        <small className="block text-slate-500">
                          {p.researchAreaName}
                        </small>
                      </div>
                    </td>
                    <td className="p-4" data-label="Phiên bản">
                      {p.versionNumber ? (
                        <span className="wf-version">v{p.versionNumber}</span>
                      ) : (
                        'Chưa sẵn sàng'
                      )}
                    </td>
                    <td className="p-4" data-label="Trạng thái / nhóm">
                      <div>
                        <ProposalStatusBadge status={p.status} />
                        <small className="mt-1 block text-slate-500">
                          {p.groupName ?? 'Chưa phân nhóm'}
                        </small>
                      </div>
                    </td>
                    <td className="p-4" data-label="Thao tác">
                      <div className="flex flex-col items-start gap-2">
                        {p.canAssign && (
                          <Link
                            className="rg-table-action"
                            to={`/topic/review-assignments/${p.id}`}
                          >
                            Hồ sơ / phân công
                          </Link>
                        )}
                        {p.activeReviewId && (
                          <Link
                            className="text-blue-700"
                            to={`/topic/reviews/${p.activeReviewId}`}
                          >
                            Xem vòng được phân
                          </Link>
                        )}
                        {p.readiness.length > 0 && (
                          <span className="text-xs text-amber-700">
                            Chưa đủ dữ liệu để xét duyệt
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </ReviewState>
      {list.data && list.data.total > 0 && (
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <span>
            {list.data.total} hồ sơ · Trang {page}/{list.data.totalPages}
          </span>
          <div className="flex gap-3">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="btn btn-secondary rounded border px-3 py-2 disabled:opacity-40 action-with-icon"
            >
              <ChevronLeft size={16} aria-hidden="true" />
              Trước
            </button>
            <button
              disabled={page >= list.data.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="btn btn-secondary rounded border px-3 py-2 disabled:opacity-40 action-with-icon"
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
/** Lý do hồ sơ chưa đủ dữ liệu để xét duyệt, viết lại bằng lời dễ hiểu (mã lấy từ máy chủ). */
const READINESS_TEXT: Record<string, string> = {
  OWNERSHIP_NOT_READY:
    'Chưa xác định được sinh viên thực hiện đề tài trong đợt này.',
  ROUTING_NOT_CONFIGURED:
    'Hướng nghiên cứu của đề tài chưa gắn với bộ môn nên chưa xác định được nhóm duyệt phù hợp.',
  SUBMITTED_VERSION_NOT_READY: 'Chưa có phiên bản đề cương đã nộp hợp lệ.',
};
function AssignmentForm({
  proposal,
  candidates,
  activeReview,
  busy,
  onSubmit,
}: {
  proposal: ReviewProposalDetail;
  candidates: ReviewCandidate[];
  activeReview?: ProposalReviewView;
  busy: boolean;
  onSubmit: (v: AssignReview) => void;
}) {
  const [snapshot] = useState({
    proposalRevision: proposal.revision,
    versionId: proposal.submittedVersionId,
    reviewId: activeReview?.id,
    reviewRevision: activeReview?.revision,
  });
  const [groupId, setGroup] = useState(''),
    [reason, setReason] = useState(''),
    [error, setError] = useState('');
  const reassign = !!snapshot.reviewId;
  const hasEligible = candidates.some((c) => c.eligibleReviewerCount > 0);
  const selected = candidates.find((c) => c.id === groupId);
  const missing = !hasEligible
    ? 'Chưa có nhóm đủ điều kiện nên chưa thể phân công.'
    : !groupId
      ? 'Chọn một nhóm ở trên để tiếp tục.'
      : reassign && !reason.trim()
        ? 'Nhập lý do phân lại để tiếp tục.'
        : '';
  return (
    <form
      className="wd-card wd-assign"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = AssignReviewSchema.safeParse({
          groupId,
          proposalVersionId: snapshot.versionId,
          expectedProposalRevision: snapshot.proposalRevision,
          ...(snapshot.reviewId
            ? {
                replacesReviewId: snapshot.reviewId,
                expectedReviewRevision: snapshot.reviewRevision,
                reason,
              }
            : {}),
        });
        if (!parsed.success) {
          setError(parsed.error.issues.map((i) => i.message).join('; '));
          return;
        }
        setError('');
        onSubmit(parsed.data);
      }}
    >
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <Users size={18} />
        </span>
        <div className="wd-card-title">
          <h2>{reassign ? 'Phân lại nhóm duyệt' : 'Chọn nhóm duyệt'}</h2>
          <p>Khoa xác nhận phân công — v{proposal.versionNumber}</p>
        </div>
      </header>
      <div className="wd-card-body">
        {reassign && (
          <Notice tone="info">
            Đề cương đang được{' '}
            {activeReview ? (
              <strong>{activeReview.groupName}</strong>
            ) : (
              'một nhóm'
            )}{' '}
            xét{activeReview ? ` (vòng ${activeReview.roundNumber})` : ''}. Chọn
            nhóm khác để phân lại: vòng cũ được giữ lịch sử và thay bằng một
            vòng mới.
          </Notice>
        )}
        <p className="wd-help">
          Danh sách cùng đợt và bộ môn theo hướng đề tài. Khớp chuyên môn là
          thông tin tham khảo; không tự chọn nhóm hoặc áp dụng trọng số.
        </p>
        {candidates.length ? (
          <div
            className={`wd-choices ${candidates.length > 6 ? 'is-long' : ''}`}
            role="radiogroup"
            aria-label="Nhóm nhận đề cương"
          >
            {candidates.map((g) => {
              const eligible = g.eligibleReviewerCount > 0;
              const checked = g.id === groupId;
              return (
                <label
                  key={g.id}
                  className={`wd-choice ${checked ? 'is-selected' : ''} ${eligible ? '' : 'is-disabled'}`}
                >
                  <input
                    type="radio"
                    name="review-group"
                    value={g.id}
                    checked={checked}
                    disabled={busy || !eligible}
                    onChange={() => setGroup(g.id)}
                  />
                  <span className="wd-choice-dot" aria-hidden="true" />
                  <span className="wd-choice-body">
                    <strong>{g.name}</strong>
                    <span className="wd-choice-stats">
                      <span
                        className={`wd-choice-stat ${eligible ? 'is-good' : 'is-bad'}`}
                      >
                        <b>{g.eligibleReviewerCount}</b>
                        <span>người hợp lệ</span>
                      </span>
                      <span
                        className="wd-choice-stat"
                        title="Số giảng viên có chuyên môn khớp hướng đề tài (chỉ để tham khảo)"
                      >
                        <b>{g.specialtyMatchCount}</b>
                        <span>khớp hướng</span>
                      </span>
                      <span
                        className="wd-choice-stat"
                        title="Số vòng duyệt nhóm này đang xử lý"
                      >
                        <b>{g.activeReviewCount}</b>
                        <span>vòng đang xét</span>
                      </span>
                    </span>
                    {!eligible && (
                      <small>
                        Chưa chọn được: nhóm chưa đủ giảng viên hợp lệ trong
                        đợt này.
                      </small>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <Notice tone="warning">
            Chưa có nhóm phù hợp. Tạo nhóm duyệt đề cương hoặc kiểm tra phạm vi
            phụ trách của nhóm.{' '}
            <Link className="wf-inline-link" to="/topic/review-groups">
              Mở danh sách nhóm duyệt
            </Link>
          </Notice>
        )}
        {reassign && (
          <label className="wd-field">
            <span className="wd-label">Lý do phân lại</span>
            <textarea
              aria-label="Lý do phân lại"
              required
              maxLength={2000}
              rows={3}
              placeholder="Nêu ngắn gọn vì sao cần đổi nhóm duyệt"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded border p-2"
              disabled={busy}
            />
          </label>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
      <div className="wd-actionbar">
        <p className="wd-hint" aria-live="polite">
          {missing ||
            (selected ? (
              <>
                Sẽ giao đề cương cho <strong>{selected.name}</strong>.
              </>
            ) : null)}
        </p>
        <Button type="submit" disabled={busy || !!missing} loading={busy}>
          <CheckCheck size={16} aria-hidden="true" />
          {busy
            ? 'Đang xác nhận…'
            : reassign
              ? 'Xác nhận phân lại'
              : 'Xác nhận phân công'}
        </Button>
      </div>
    </form>
  );
}
export function ProposalReviewAssignmentPage() {
  const { proposalId = '' } = useParams(),
    navigate = useNavigate(),
    client = useQueryClient(),
    key = useRequestKey();
  const proposal = useQuery({
    queryKey: ['review-proposal', proposalId],
    queryFn: () => api.proposal(proposalId),
  });
  useRecordTerm(proposal.data?.termId);
  const candidates = useQuery({
    queryKey: ['review-candidates', proposalId],
    queryFn: () => api.candidates(proposalId),
    enabled:
      !!proposal.data?.canAssign &&
      ['SUBMITTED', 'UNDER_REVIEW'].includes(proposal.data.status),
  });
  const history = useQuery({
    queryKey: ['review-history', proposalId],
    queryFn: () => api.history(proposalId),
  });
  const mutation = useMutation({
    mutationFn: (input: AssignReview) =>
      api.assign(proposalId, input, key(input)),
    onSuccess: async (r) => {
      await client.invalidateQueries({ queryKey: ['proposal-queue'] });
      navigate(`/topic/reviews/${r.id}?saved=assigned`);
    },
  });
  const activeReview = history.data?.find(
    (r) => r.id === proposal.data?.activeReviewId,
  );
  const p = proposal.data;
  const canOffer = !!p?.canAssign && ['SUBMITTED', 'UNDER_REVIEW'].includes(p.status);
  return (
    <div className="wf-page wd-page">
      <DetailBack
        to={
          p
            ? `/topic/reviews?termId=${encodeURIComponent(p.termId)}`
            : '/topic/reviews'
        }
      >
        Danh sách đề cương
      </DetailBack>
      {!p && (
        <DetailHero
          eyebrow="Đề cương & xét duyệt"
          title="Phân công xét duyệt"
        />
      )}
      <ReviewState
        loading={proposal.isLoading || history.isLoading}
        error={message(proposal.error || history.error)}
      >
        {p && (
          <>
            <DetailHero
              eyebrow="Phân công xét duyệt"
              title={p.title}
              person={{ name: p.studentName, code: p.studentCode }}
              badges={
                <>
                  <ProposalStatusBadge status={p.status} />
                  <span className="wf-version" title="Phiên bản đã nộp">
                    v{p.version.versionNumber}
                  </span>
                </>
              }
              facts={[
                { label: 'Bộ môn', value: p.departmentName ?? 'Chưa xác định' },
                {
                  label: 'Hướng nghiên cứu',
                  value: p.researchAreaName ?? 'Chưa xác định',
                },
                {
                  label: 'Nhóm đang phụ trách',
                  value: p.groupName ?? 'Chưa phân nhóm',
                },
                {
                  label: 'Nộp lúc',
                  value: formatDateTime(p.version.submittedAt),
                },
              ]}
            />
            <WorkflowSteps current="reviews" termId={p.termId} />
            <div className="wd-layout wd-layout-aside-first">
              <div className="wd-main">
                {p.readiness.length > 0 && (
                  <Notice tone="warning">
                    <strong>Cần kiểm tra trước khi phân công:</strong>
                    <ul className="wd-bullets">
                      {p.readiness.map((code) => (
                        <li key={code}>
                          {READINESS_TEXT[code] ??
                            'Dữ liệu của hồ sơ cần được kiểm tra lại.'}
                        </li>
                      ))}
                    </ul>
                  </Notice>
                )}
                {mutation.error && (
                  <Notice tone="danger">
                    {message(mutation.error)}{' '}
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => window.location.reload()}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      Tải lại hồ sơ
                    </Button>
                  </Notice>
                )}
                <ProposalContent
                  content={p.version.content}
                  title="Nội dung đề cương đã nộp"
                  description={`Phiên bản v${p.version.versionNumber} · nộp lúc ${formatDateTime(p.version.submittedAt)}`}
                />
                <ReviewHistory reviews={history.data ?? []} />
                <TechDetails
                  description="Dùng khi cần đối chiếu hoặc báo lỗi với quản trị viên."
                  items={[
                    { label: 'Mã phiên bản đã nộp', value: p.version.id },
                    {
                      label: 'Mã đối chiếu nội dung (hash)',
                      value: p.version.contentHash,
                    },
                  ]}
                />
              </div>
              <aside className="wd-aside" aria-label="Phân công nhóm duyệt">
                {canOffer ? (
                  <ReviewState
                    loading={candidates.isLoading}
                    loadingText="Đang tải danh sách nhóm duyệt…"
                    error={message(candidates.error)}
                  >
                    {candidates.data && (
                      <AssignmentForm
                        key={proposalId}
                        proposal={p}
                        candidates={candidates.data}
                        activeReview={activeReview}
                        busy={mutation.isPending}
                        onSubmit={(input) => mutation.mutate(input)}
                      />
                    )}
                  </ReviewState>
                ) : (
                  <DetailSection
                    icon={<Users size={18} />}
                    title="Phân công nhóm duyệt"
                    description="Chưa có thao tác phân công cho hồ sơ này."
                  >
                    <Notice tone="info">
                      {!p.canAssign
                        ? 'Bạn chỉ có quyền xem hồ sơ này. Việc phân công do Giáo vụ Khoa phụ trách bộ môn thực hiện.'
                        : `Đề cương đang ở trạng thái “${reviewStatusLabel(p.status)}” nên chưa thể phân công. Chỉ phân công được khi đề cương ở trạng thái “Chờ duyệt” hoặc “Đang duyệt”.`}
                    </Notice>
                    {p.activeReviewId && (
                      <Link
                        className="btn btn-secondary"
                        to={`/topic/reviews/${p.activeReviewId}`}
                      >
                        Xem vòng đang được phân
                        <ArrowRight size={16} aria-hidden="true" />
                      </Link>
                    )}
                  </DetailSection>
                )}
              </aside>
            </div>
          </>
        )}
      </ReviewState>
    </div>
  );
}
export function ReviewHistory({ reviews }: { reviews: ProposalReviewView[] }) {
  return (
    <DetailSection
      icon={<History size={18} />}
      title="Lịch sử các vòng xét duyệt"
      description="Mỗi lần phân công hoặc phân lại tạo một vòng mới; vòng cũ vẫn được giữ lại. Chỉ hiện các vòng bạn có quyền xem."
      aside={<Chip tone="info">{reviews.length} vòng</Chip>}
    >
      {!reviews.length ? (
        <EmptyNote>
          Chưa có vòng duyệt nào. Sau khi Khoa phân công nhóm, vòng đầu tiên sẽ
          hiện ở đây.
        </EmptyNote>
      ) : (
        <Timeline
          label="Các vòng xét duyệt"
          items={reviews.map((r) => ({
            key: r.id,
            tone: r.supersededByReviewId
              ? 'idle'
              : r.decision
                ? 'done'
                : 'active',
            title: (
              <Link to={`/topic/reviews/${r.id}`}>
                Vòng {r.roundNumber} · {r.groupName}
              </Link>
            ),
            chips: (
              <>
                <Chip>v{r.versionNumber}</Chip>
                <Chip tone={r.decision ? 'success' : 'warn'}>
                  {r.decision
                    ? reviewStatusLabel(r.decision.decision)
                    : 'Chưa có kết luận'}
                </Chip>
                {r.supersededByReviewId && <Chip>Đã thay thế</Chip>}
              </>
            ),
            meta: (
              <>
                {reviewStatusLabel(r.state)}
                {r.assignedAt ? ` · Phân lúc ${date(r.assignedAt)}` : ''}
                {r.assignedByUserId && (
                  <span className="wd-id" title="Mã người phân công">
                    {' '}
                    · Mã người phân công: {r.assignedByUserId}
                  </span>
                )}
              </>
            ),
          }))}
        />
      )}
    </DetailSection>
  );
}
export function ProposalReviewDetailPage() {
  const { id = '' } = useParams();
  return <ProposalReviewDetail key={id} id={id} />;
}
function ProposalReviewDetail({ id }: { id: string }) {
  const [params, setParams] = useSearchParams(),
    client = useQueryClient(),
    key = useRequestKey();
  const review = useQuery({
    queryKey: ['proposal-review', id],
    queryFn: () => api.detail(id),
  });
  useRecordTerm(review.data?.termId);
  const history = useQuery({
    queryKey: ['review-history', review.data?.proposalId],
    queryFn: () => api.history(review.data!.proposalId),
    enabled: !!review.data,
  });
  const [text, setText] = useState(''),
    [feedback, setFeedback] = useState(''),
    [commentError, setCommentError] = useState('');
  const commentRevision = useRef<number>();
  const clearFeedback = () => {
    setFeedback('');
    if (params.has('saved'))
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.delete('saved');
          return next;
        },
        { replace: true },
      );
  };
  const mutation = useMutation({
    onMutate: () => {
      clearFeedback();
      setCommentError('');
    },
    mutationFn: ({
      kind,
      input,
    }: {
      kind: 'start' | 'comment' | 'decision';
      input: unknown;
    }) => {
      const requestKey = key({ kind, input });
      return kind === 'start'
        ? api.start(id, input as Parameters<typeof api.start>[1], requestKey)
        : kind === 'comment'
          ? api.comment(
              id,
              input as Parameters<typeof api.comment>[1],
              requestKey,
            )
          : api.decision(id, input as ReviewDecisionInput, requestKey);
    },
    onSuccess: async (_, v) => {
      setFeedback(
        v.kind === 'decision'
          ? 'Đã lưu kết luận chung.'
          : v.kind === 'start'
            ? 'Đã bắt đầu vòng duyệt.'
            : 'Đã lưu nhận xét.',
      );
      if (v.kind === 'comment') {
        setText('');
        commentRevision.current = undefined;
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['proposal-review', id] }),
        client.invalidateQueries({ queryKey: ['review-history'] }),
        client.invalidateQueries({ queryKey: ['proposal-queue'] }),
      ]);
    },
  });
  const r = review.data;
  return (
    <>
      <Link
        to="/topic/reviews"
        className="mb-4 inline-block text-sm text-blue-700"
      >
        ← Inbox / danh sách đề cương
      </Link>
      <ReviewState loading={review.isLoading} error={message(review.error)}>
        {r && (
          <div className="space-y-5">
            <div>
              <h1>{r.title}</h1>
              <p className="mt-2 text-sm text-slate-500">
                {r.studentName} · {r.studentCode} · {r.groupName}
              </p>
            </div>
            <div className="rounded-lg border bg-white p-5">
              <strong>
                Đang xem phiên bản v{r.versionNumber} · Vòng {r.roundNumber}
              </strong>
              <p className="mt-2 text-sm">
                {reviewStatusLabel(r.state)} · Đề cương:{' '}
                {reviewStatusLabel(r.proposalStatus)}
              </p>
              <p className="mt-2 break-all text-xs text-slate-500">
                Version ID: {r.versionId}
                <br />
                Hash: {r.version.contentHash ?? 'Chưa có hash'}
                <br />
                Nộp lúc:{' '}
                {r.version.submittedAt
                  ? date(r.version.submittedAt)
                  : 'Chưa có dữ liệu'}
              </p>
              {r.supersededByReviewId && (
                <p className="mt-3 text-amber-700">
                  Vòng đã được thay thế; không thể ghi kết luận tại đây.
                </p>
              )}
            </div>
            {(feedback || params.get('saved')) && (
              <p
                role="status"
                className="rounded border border-emerald-200 bg-emerald-50 p-4 text-emerald-800"
              >
                {feedback || 'Đã xác nhận phân công nhóm duyệt.'}
              </p>
            )}
            {mutation.error && (
              <p
                role="alert"
                className="rounded border border-red-200 bg-red-50 p-4"
              >
                {message(mutation.error)}{' '}
                <button
                  className="btn btn-secondary underline action-with-icon"
                  onClick={() => window.location.reload()}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải lại phiên bản và vòng
                </button>
              </p>
            )}
            {r.allowedActions.includes('assign') && (
              <Link
                className="inline-block text-sm text-blue-700"
                to={`/topic/review-assignments/${r.proposalId}`}
              >
                Khoa điều chỉnh phân công →
              </Link>
            )}
            {r.allowedActions.includes('start') && (
              <button
                className="btn btn-primary rounded bg-blue-600 px-4 py-2 text-white action-with-icon"
                disabled={mutation.isPending}
                onClick={() =>
                  mutation.mutate({
                    kind: 'start',
                    input: {
                      expectedProposalRevision: r.proposalRevision,
                      expectedReviewRevision: r.revision,
                    },
                  })
                }
              >
                <Play size={16} aria-hidden="true" />
                Bắt đầu duyệt phiên bản {r.versionNumber}
              </button>
            )}
            <ProposalContent content={r.version.content} />
            <ReviewEvidence review={r} />
            {r.allowedActions.includes('comment') && (
              <form
                className="rg-panel space-y-4 p-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  clearFeedback();
                  const parsed = ReviewCommentSchema.safeParse({
                    expectedReviewRevision:
                      commentRevision.current ?? r.revision,
                    versionId: r.versionId,
                    text,
                  });
                  if (!parsed.success) {
                    setCommentError(
                      text.trim()
                        ? 'Nhận xét không hợp lệ. Hãy tải lại vòng duyệt và thử lại.'
                        : 'Nội dung nhận xét không được để trống hoặc chỉ gồm khoảng trắng.',
                    );
                    return;
                  }
                  setCommentError('');
                  mutation.mutate({ kind: 'comment', input: parsed.data });
                }}
              >
                <h2 className="font-semibold">Thêm nhận xét thành viên</h2>
                <textarea
                  aria-label="Nội dung nhận xét"
                  aria-invalid={!!commentError}
                  aria-describedby={
                    commentError ? 'review-comment-error' : undefined
                  }
                  required
                  maxLength={10000}
                  rows={4}
                  className="w-full rounded border p-3"
                  value={text}
                  disabled={mutation.isPending}
                  onChange={(e) => {
                    commentRevision.current ??= r.revision;
                    clearFeedback();
                    setCommentError('');
                    mutation.reset();
                    setText(e.target.value);
                  }}
                />
                {commentError && (
                  <p
                    id="review-comment-error"
                    role="alert"
                    className="text-red-700"
                  >
                    {commentError}
                  </p>
                )}
                <button
                  className="btn btn-primary rounded bg-blue-600 px-4 py-2 text-sm text-white action-with-icon"
                  disabled={mutation.isPending}
                >
                  <Save size={16} aria-hidden="true" />
                  Lưu nhận xét
                </button>
              </form>
            )}
            {r.allowedActions.includes('decide') && (
              <DecisionForm
                key={id}
                review={r}
                busy={mutation.isPending}
                onSubmit={(input) =>
                  mutation.mutate({ kind: 'decision', input })
                }
              />
            )}
            <ReviewState
              loading={history.isLoading}
              error={message(history.error)}
            >
              {history.data && <ReviewHistory reviews={history.data} />}
            </ReviewState>
          </div>
        )}
      </ReviewState>
    </>
  );
}
