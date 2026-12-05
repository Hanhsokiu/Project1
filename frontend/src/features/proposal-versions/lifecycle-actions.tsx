import { RotateCcw, CheckCheck, X, Undo2, Unlock, FileClock } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ProposalWithdrawSchema,
  ProposalReturnToDraftSchema,
  ProposalReopenSchema,
} from '@doan/shared';
import type {
  ProposalEditorContext,
  ProposalLifecycleAction,
  ProposalWithdraw,
  ProposalReturnToDraft,
  ProposalReopen,
} from '@doan/shared';
import { proposalVersionApi as api } from './api';
import { getErrorMessage } from '../../shared/api/error-message';
import { Button, Notice } from '../../shared/components/kit';

const labels: Record<ProposalLifecycleAction, string> = {
  withdraw: 'Rút về nháp',
  'return-to-draft': 'Trả về nháp',
  reopen: 'Mở lại đề cương',
};
const explanations: Record<ProposalLifecycleAction, string> = {
  withdraw:
    'Rút bản đang chờ duyệt để chỉnh sửa. Vòng được giao sẽ dừng; bản đã nộp và lịch sử được giữ lại.',
  'return-to-draft':
    'Trả đề cương đang duyệt cho sinh viên chỉnh sửa. Vòng duyệt hiện tại sẽ dừng và giữ lại các nhận xét.',
  reopen:
    'Mở lại bản đã duyệt để chỉnh sửa. Bản chốt cũ sẽ được đánh dấu đã thay thế; kế hoạch hướng dẫn tạm dừng đến khi chốt lại và GVHD xác nhận tiếp tục.',
};
type Request = {
  action: ProposalLifecycleAction;
  body: ProposalWithdraw | ProposalReturnToDraft | ProposalReopen;
};

export function ProposalLifecycleActions({
  context,
  onTransition,
}: {
  context: ProposalEditorContext;
  onTransition: () => void;
}) {
  const client = useQueryClient(),
    lastKey = useRef<{ payload: string; key: string }>();
  const [action, setAction] = useState<ProposalLifecycleAction | null>(null),
    [reason, setReason] = useState(''),
    [validation, setValidation] = useState(''),
    [success, setSuccess] = useState('');
  const mutation = useMutation({
    mutationFn: ({ action, body }: Request) => {
      const payload = JSON.stringify({ action, body });
      if (lastKey.current?.payload !== payload)
        lastKey.current = { payload, key: crypto.randomUUID() };
      return api.transition(
        context.proposalId,
        action,
        body,
        lastKey.current.key,
      );
    },
    onSuccess: async (_, request) => {
      await Promise.all(
        [
          ['proposal-editing-context', context.proposalId],
          ['proposal-version-history', context.proposalId],
          ['review-proposal', context.proposalId],
          ['review-history', context.proposalId],
          ['proposal-review'],
          ['proposal-editor-list'],
          ['proposal-queue'],
          ['proposal-dossier', context.proposalId],
          ['dossier-list'],
          ['guidance-context', context.proposalId],
          ['guidance-proposals'],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
      onTransition();
      setSuccess(
        request.action === 'withdraw'
          ? 'Đã rút đề cương về nháp. Hãy lưu một bản mới trước khi nộp lại.'
          : request.action === 'return-to-draft'
            ? 'Đã trả đề cương về nháp và dừng vòng duyệt hiện tại.'
            : 'Đã mở lại đề cương. Bản chốt cũ được giữ trong lịch sử; kế hoạch hướng dẫn liên quan đã tạm dừng.',
      );
      setAction(null);
      setReason('');
    },
  });
  const allowed = context.lifecycle?.allowedActions ?? [];
  if (!allowed.length && !success) return null;
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!action || !allowed.includes(action) || !context.submittedVersionId)
      return;
    const common = {
      expectedProposalRevision: context.revision,
      versionId: context.submittedVersionId,
    };
    const review = context.lifecycle?.reviewId
      ? {
          reviewId: context.lifecycle.reviewId,
          expectedReviewRevision: context.lifecycle.reviewRevision,
        }
      : {};
    const parsed =
      action === 'withdraw'
        ? ProposalWithdrawSchema.safeParse({
            ...common,
            ...review,
            reason: reason.trim() || undefined,
          })
        : action === 'return-to-draft'
          ? ProposalReturnToDraftSchema.safeParse({
              ...common,
              ...review,
              reason,
            })
          : ProposalReopenSchema.safeParse({
              ...common,
              expectedDossierRevision:
                context.lifecycle?.dossierRevision ?? undefined,
              reason,
            });
    if (!parsed.success) {
      setValidation(parsed.error.issues.map((i) => i.message).join('; '));
      return;
    }
    setValidation('');
    mutation.mutate({ action, body: parsed.data });
  }
  return (
    <section
      className="wd-card wd-card-warn"
      aria-label="Thao tác trạng thái đề cương"
    >
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <FileClock size={20} />
        </span>
        <div className="wd-card-title">
          <h2>Cần thay đổi trạng thái đề cương?</h2>
          <p>
            Các thao tác này đưa đề cương về trạng thái có thể chỉnh sửa. Lịch
            sử và nhận xét cũ vẫn được giữ lại; hệ thống sẽ hỏi lý do trước khi
            thực hiện.
          </p>
        </div>
      </header>
      <div className="wd-card-body">
        {success && <Notice tone="success">{success}</Notice>}
        {!!allowed.length && (
          <div className="wd-life-actions">
            {allowed.map((value) => (
              <Button
                type="button"
                variant="secondary"
                key={value}
                disabled={mutation.isPending}
                onClick={() => {
                  setAction(value);
                  setReason('');
                  setValidation('');
                  setSuccess('');
                  mutation.reset();
                }}
              >
                {value === 'reopen' ? (
                  <Unlock size={16} aria-hidden="true" />
                ) : (
                  <Undo2 size={16} aria-hidden="true" />
                )}
                {labels[value]}
              </Button>
            ))}
          </div>
        )}
        {action && allowed.includes(action) && (
          <form onSubmit={submit} className="wd-life-form">
            <p className="wd-help">{explanations[action]}</p>
            <label className="wd-field">
              <span className="wd-label">
                Lý do{action === 'withdraw' ? ' (tùy chọn)' : ' (bắt buộc)'}
              </span>
              <textarea
                aria-label="Lý do thay đổi trạng thái"
                className="w-full rounded border p-2"
                rows={3}
                maxLength={2000}
                required={action !== 'withdraw'}
                disabled={mutation.isPending}
                placeholder="Nêu ngắn gọn lý do để các bên liên quan nắm được"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {(validation || mutation.error) && (
              <Notice tone="danger">
                {validation ||
                  getErrorMessage(
                    mutation.error,
                    'Không thể đổi trạng thái đề cương.',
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
            <div className="wd-life-buttons">
              <Button
                type="button"
                variant="secondary"
                disabled={mutation.isPending}
                onClick={() => {
                  setAction(null);
                  mutation.reset();
                }}
              >
                <X size={16} aria-hidden="true" />
                Hủy
              </Button>
              <Button
                type="submit"
                className="wd-btn-amber"
                loading={mutation.isPending}
                disabled={
                  mutation.isPending || (action !== 'withdraw' && !reason.trim())
                }
              >
                <CheckCheck size={16} aria-hidden="true" />
                {mutation.isPending
                  ? 'Đang xử lý…'
                  : `Xác nhận ${labels[action].toLocaleLowerCase('vi-VN')}`}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
