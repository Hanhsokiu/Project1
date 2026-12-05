import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { emptyProposalContent } from '@doan/shared';
import type { ProposalFeedback } from '@doan/shared';
import {
  ProposalFields,
  RevisionFeedback,
  VersionChanges,
  changeLabel,
  fieldLabel,
  localDateTime,
  fromLocalDateTime,
} from './components';
describe('Step 6 editor UI', () => {
  it('renders the content template and disabled fields for a read-only version', () => {
    const html = renderToStaticMarkup(
      <ProposalFields
        content={emptyProposalContent}
        disabled
        onChange={() => {}}
      />,
    );
    expect(html).toContain('<fieldset disabled');
    for (const label of [
      'Mục tiêu',
      'Phạm vi',
      'Nội dung chính',
      'Kết quả dự kiến',
      'Thêm mốc kế hoạch',
    ])
      expect(html).toContain(label);
  });
  it('keeps original feedback separate from a snapshot response and escapes HTML', () => {
    const html = renderToStaticMarkup(
      <RevisionFeedback
        feedback={[
          {
            targetType: 'DECISION',
            targetId: 'd',
            reviewId: 'r',
            sourceVersionId: 'v1',
            versionNumber: 1,
            roundNumber: 1,
            authorUserId: 'gv',
            authorName: 'GV A',
            text: '<script>old</script>',
            createdAt: '2026-01-01Z',
          },
        ]}
        responses={[
          { targetType: 'DECISION', targetId: 'd', text: 'Đã sửa trong v2' },
        ]}
        disabled
        onChange={() => {}}
      />,
    );
    expect(html).toContain('v1');
    expect(html).toContain('Đã sửa trong v2');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
  });
  it('renders actual changed field values and an empty comparison', () => {
    expect(renderToStaticMarkup(<VersionChanges changes={[]} />)).toContain(
      'Không có khác biệt',
    );
    const html = renderToStaticMarkup(
      <VersionChanges
        changes={[
          {
            path: '/content/scope',
            before: 'Cũ',
            after: 'Mới',
            beforeExists: true,
            afterExists: true,
          },
        ]}
      />,
    );
    expect(html).toContain('Cũ');
    expect(html).toContain('Mới');
    expect(html).toContain('/content/scope');
  });
  it('round-trips Vietnam local date/time without silently using machine timezone', () => {
    const value = '2026-10-22T15:30';
    expect(localDateTime(fromLocalDateTime(value))).toBe(value);
    expect(localDateTime('2026-10-22T08:30:00Z')).toBe(value);
    expect(fromLocalDateTime('')).toBe('');
  });
});

const feedbackRow = (over: Partial<ProposalFeedback> = {}): ProposalFeedback => ({
  targetType: 'DECISION',
  targetId: 'd1',
  reviewId: 'r1',
  sourceVersionId: 'v1',
  versionNumber: 1,
  roundNumber: 1,
  authorUserId: 'gv',
  authorName: 'TS. Trần Văn Hùng',
  text: 'Cần nêu rõ phạm vi.',
  createdAt: '2026-01-01T00:00:00Z',
  ...over,
});
const count = (text: string, part: string) => text.split(part).length - 1;

describe('Step 6 plain-language field names', () => {
  it('names content fields and milestones the way the template does', () => {
    expect(fieldLabel(['objectives'])).toBe('Mục tiêu');
    expect(fieldLabel(['startsAt'])).toBe('Bắt đầu thực hiện');
    expect(fieldLabel(['schedule'])).toBe('Kế hoạch thực hiện');
    expect(fieldLabel(['schedule', 2])).toBe('Mốc 3');
    expect(fieldLabel(['schedule', 0, 'label'])).toBe('Mốc 1 · Tên mốc');
    expect(fieldLabel(['schedule', 1, 'deliverables'])).toBe('Mốc 2 · Sản phẩm');
    expect(fieldLabel([])).toBe('Nội dung đề cương');
  });

  it('keeps an unknown field recognisable instead of hiding it', () => {
    expect(fieldLabel(['legacyNote'])).toBe('legacyNote');
    expect(fieldLabel(['schedule', 0, 'room'])).toBe('Mốc 1 · room');
  });

  it('turns JSON-pointer comparison paths into readable names', () => {
    expect(changeLabel('/content/scope')).toBe('Phạm vi');
    expect(changeLabel('/content/schedule/3')).toBe('Mốc 4');
    expect(changeLabel('/content/schedule/0/startsAt')).toBe('Mốc 1 · Bắt đầu mốc');
    expect(changeLabel('/content')).toBe('Nội dung đề cương');
    expect(changeLabel('/responses/abc')).toBe('Phản hồi góp ý');
    expect(changeLabel('/something/else')).toBe('/something/else');
  });
});

describe('Step 6 editor guidance', () => {
  it('numbers the sections and explains each one for a first-time student', () => {
    const html = renderToStaticMarkup(
      <ProposalFields content={emptyProposalContent} disabled={false} onChange={() => {}} />,
    );
    expect(html).toContain('Đề tài nhằm giải quyết vấn đề gì?');
    expect(html).toContain('Ngôn ngữ, khung phần mềm, cơ sở dữ liệu');
    expect(html).toContain('Chưa thêm mốc. Cần có kế hoạch hợp lệ trước khi gửi duyệt.');
    expect(html).toContain('<fieldset class="wd-fields">');
    expect(html).not.toContain('<fieldset disabled');
    expect(count(html, 'class="wd-doc-no"')).toBe(6);
  });

  it('shows one editable block per milestone with its own labels', () => {
    const html = renderToStaticMarkup(
      <ProposalFields
        content={{
          ...emptyProposalContent,
          schedule: [
            { label: 'Khảo sát', startsAt: '', endsAt: '', deliverables: 'Tài liệu' },
            { label: 'Thiết kế', startsAt: '', endsAt: '', deliverables: '' },
          ],
        }}
        disabled={false}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('Mốc 1');
    expect(html).toContain('Mốc 2');
    expect(html).toContain('aria-label="Tên mốc 2"');
    expect(html).toContain('Bỏ mốc 2');
    expect(html).not.toContain('Chưa thêm mốc');
  });

  it('stops offering new milestones at the limit', () => {
    const row = { label: 'm', startsAt: '', endsAt: '', deliverables: '' };
    const html = renderToStaticMarkup(
      <ProposalFields
        content={{ ...emptyProposalContent, schedule: Array.from({ length: 100 }, () => row) }}
        disabled={false}
        onChange={() => {}}
      />,
    );
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(<svg[\s\S]*?<\/svg>)?Thêm mốc kế hoạch/);
  });
});

describe('Step 6 revision feedback modes', () => {
  it('renders nothing when there is no feedback, unless the empty frame is asked for', () => {
    const none = <RevisionFeedback feedback={[]} responses={[]} disabled={false} onChange={() => {}} />;
    expect(renderToStaticMarkup(none)).toBe('');
    const html = renderToStaticMarkup(
      <RevisionFeedback feedback={[]} responses={[]} disabled={false} onChange={() => {}} showEmpty />,
    );
    expect(html).toContain('Chưa có góp ý được lưu.');
    expect(html).not.toContain('góp ý</span>');
  });

  it('lets the student answer each comment and highlights a revision request', () => {
    const html = renderToStaticMarkup(
      <RevisionFeedback
        feedback={[feedbackRow()]}
        responses={[{ targetType: 'DECISION', targetId: 'd1', text: 'Đã bổ sung phạm vi.' }]}
        disabled={false}
        onChange={() => {}}
        attention
      />,
    );
    expect(html).toContain('wd-card-warn');
    expect(html).toContain('1 góp ý');
    expect(html).toContain('Yêu cầu sửa chung');
    expect(html).toContain('TS. Trần Văn Hùng');
    expect(html).toContain('aria-label="Phản hồi DECISION d1"');
    expect(html).toContain('Đã bổ sung phạm vi.');
    expect(html).toContain('Ghi cách bạn đã sửa');
  });

  it('shows the comment and the reply as plain text, with no inputs, when read-only', () => {
    const html = renderToStaticMarkup(
      <RevisionFeedback
        feedback={[feedbackRow(), feedbackRow({ targetType: 'COMMENT', targetId: 'm1', text: 'Thiếu tài liệu.' })]}
        responses={[{ targetType: 'DECISION', targetId: 'd1', text: 'Đã sửa.' }]}
        disabled
        onChange={() => {}}
        readOnly
      />,
    );
    expect(html).not.toContain('<textarea');
    expect(html).toContain('Phản hồi đã gửi');
    expect(html).toContain('Đã sửa.');
    expect(html).toContain('Chưa có phản hồi cho góp ý này.');
    expect(html).toContain('Nhận xét thành viên');
    expect(html).toContain('2 góp ý');
    expect(html).toContain('wd-card-default');
  });

  it('labels comments from before review rounds existed', () => {
    const html = renderToStaticMarkup(
      <RevisionFeedback
        feedback={[feedbackRow({ roundNumber: null })]}
        responses={[]}
        disabled
        onChange={() => {}}
        readOnly
      />,
    );
    expect(html).toContain('Vòng legacy');
  });
});

describe('Step 6 comparison details', () => {
  const change = (over: object) => ({
    path: '/content/scope',
    before: 'Cũ',
    after: 'Mới',
    beforeExists: true,
    afterExists: true,
    ...over,
  });

  it('names the changed field and keeps the technical path for reference', () => {
    const html = renderToStaticMarkup(
      <VersionChanges changes={[change({}), change({ path: '/content/schedule/3' })]} />,
    );
    expect(html).toContain('<strong>Phạm vi</strong><code>/content/scope</code>');
    expect(html).toContain('<strong>Mốc 4</strong>');
    expect(html).toContain('2 thay đổi');
    expect(html).toContain('Bản trước');
    expect(html).toContain('Bản sau');
  });

  it('says when a value was added, removed or emptied', () => {
    const added = renderToStaticMarkup(
      <VersionChanges changes={[change({ beforeExists: false, before: null })]} />,
    );
    expect(added).toContain('(chưa có)');
    const removed = renderToStaticMarkup(
      <VersionChanges changes={[change({ afterExists: false, after: null })]} />,
    );
    expect(removed).toContain('(đã bỏ)');
    const emptied = renderToStaticMarkup(<VersionChanges changes={[change({ after: '' })]} />);
    expect(emptied).toContain('(để trống)');
  });

  it('shows dates in Vietnam time and structured values as text', () => {
    const date = renderToStaticMarkup(
      <VersionChanges
        changes={[
          change({
            path: '/content/startsAt',
            before: '2026-10-05T08:00:00+07:00',
            after: '2026-10-06T09:30:00+07:00',
          }),
        ]}
      />,
    );
    expect(date).toContain('08:00 05/10/2026');
    expect(date).toContain('09:30 06/10/2026');
    const object = renderToStaticMarkup(
      <VersionChanges
        changes={[change({ path: '/content/schedule/3', beforeExists: false, after: { label: 'Kiểm thử' } })]}
      />,
    );
    expect(object).toContain('&quot;label&quot;');
    expect(object).toContain('Kiểm thử');
  });
});
