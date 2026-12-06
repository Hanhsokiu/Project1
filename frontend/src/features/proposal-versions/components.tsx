import { Trash2, Plus, MessageSquareText, GitBranch } from 'lucide-react';
import React from 'react';
import type {
  DataChange,
  ProposalContent,
  ProposalFeedback,
  RevisionResponse,
} from '@doan/shared';
export const localDateTime = (iso: string) =>
  iso ? new Date(Date.parse(iso) + 7 * 3600000).toISOString().slice(0, 16) : '';
export const fromLocalDateTime = (value: string) =>
  value ? `${value}:00+07:00` : '';
const fields = [
  [
    'objectives',
    'Mục tiêu',
    'Đề tài nhằm giải quyết vấn đề gì? Nêu vài mục tiêu cụ thể.',
  ],
  [
    'scope',
    'Phạm vi',
    'Đề tài làm đến đâu, áp dụng cho ai và những gì không thực hiện.',
  ],
  [
    'mainContents',
    'Nội dung chính',
    'Các công việc chính theo từng bước, mỗi ý một dòng.',
  ],
  [
    'tools',
    'Công nghệ / công cụ',
    'Ngôn ngữ, khung phần mềm, cơ sở dữ liệu và công cụ dự định dùng.',
  ],
  [
    'expectedResults',
    'Kết quả dự kiến',
    'Sản phẩm bạn dự kiến nộp: ứng dụng, báo cáo, tài liệu…',
  ],
] as const;
const MILESTONE_LABELS = {
  label: 'Tên mốc',
  startsAt: 'Bắt đầu mốc',
  endsAt: 'Kết thúc mốc',
  deliverables: 'Sản phẩm',
} as const;
export function ProposalFields({
  content,
  disabled,
  onChange,
}: {
  content: ProposalContent;
  disabled: boolean;
  onChange: (v: ProposalContent) => void;
}) {
  return (
    <fieldset disabled={disabled} className="wd-fields">
      <p className="wd-help">
        Mẫu đề cương gồm mục tiêu, phạm vi, nội dung, công nghệ, kết quả và kế
        hoạch. Bạn có thể lưu nháp khi chưa hoàn chỉnh; chỉ cần điền đủ khi gửi
        duyệt. Thời gian hiển thị theo giờ Việt Nam (Asia/Ho_Chi_Minh).
      </p>
      {fields.map(([key, label, hint], index) => (
        <label className="wd-field" key={key}>
          <span className="wd-label has-no">
            <span className="wd-doc-no" aria-hidden="true">
              {index + 1}
            </span>
            {label}
          </span>
          <span className="wd-field-hint">{hint}</span>
          <textarea
            aria-label={label}
            className="w-full rounded border p-3 font-normal"
            rows={key === 'mainContents' ? 5 : 3}
            value={content[key]}
            maxLength={20000}
            onChange={(e) => onChange({ ...content, [key]: e.target.value })}
          />
        </label>
      ))}
      <section className="wd-sched" aria-label="Thời gian và kế hoạch thực hiện">
        <h3 className="wd-label has-no">
          <span className="wd-doc-no" aria-hidden="true">
            {fields.length + 1}
          </span>
          Thời gian và kế hoạch thực hiện
        </h3>
        <div className="wd-range">
          {(
            [
              ['startsAt', 'Bắt đầu thực hiện'],
              ['endsAt', 'Kết thúc thực hiện'],
            ] as const
          ).map(([key, label]) => (
            <label className="wd-field" key={key}>
              <span className="wd-field-label">{label}</span>
              <input
                aria-label={label}
                type="datetime-local"
                className="w-full min-w-0 rounded border p-2"
                value={localDateTime(content[key])}
                onChange={(e) =>
                  onChange({
                    ...content,
                    [key]: fromLocalDateTime(e.target.value),
                  })
                }
              />
            </label>
          ))}
        </div>
        <div className="wd-ms-list">
          <h4>Kế hoạch thực hiện theo mốc</h4>
          {!content.schedule.length && (
            <p className="wd-note">
              Chưa thêm mốc. Cần có kế hoạch hợp lệ trước khi gửi duyệt.
            </p>
          )}
          {content.schedule.map((row, i) => (
            <div key={i} className="wd-ms-edit">
              <div className="wd-ms-head">
                <span className="wd-milestone-no" aria-hidden="true">
                  {i + 1}
                </span>
                <strong>Mốc {i + 1}</strong>
                <button
                  type="button"
                  className="btn btn-secondary wd-remove action-with-icon"
                  onClick={() =>
                    onChange({
                      ...content,
                      schedule: content.schedule.filter((_, n) => n !== i),
                    })
                  }
                >
                  <Trash2 size={16} aria-hidden="true" />
                  Bỏ mốc {i + 1}
                </button>
              </div>
              <div className="wd-ms-grid">
                {(['label', 'startsAt', 'endsAt', 'deliverables'] as const).map(
                  (key) => (
                    <label
                      className={`wd-field${key === 'label' || key === 'deliverables' ? ' is-wide' : ''}`}
                      key={key}
                    >
                      <span className="wd-field-label">
                        {MILESTONE_LABELS[key]}
                      </span>
                      <input
                        aria-label={`${MILESTONE_LABELS[key]} ${i + 1}`}
                        type={
                          key === 'startsAt' || key === 'endsAt'
                            ? 'datetime-local'
                            : 'text'
                        }
                        className="w-full min-w-0 rounded border p-2"
                        value={
                          key === 'startsAt' || key === 'endsAt'
                            ? localDateTime(row[key])
                            : row[key]
                        }
                        maxLength={key === 'label' ? 255 : 20000}
                        onChange={(e) =>
                          onChange({
                            ...content,
                            schedule: content.schedule.map((item, n) =>
                              n === i
                                ? {
                                    ...item,
                                    [key]:
                                      key === 'startsAt' || key === 'endsAt'
                                        ? fromLocalDateTime(e.target.value)
                                        : e.target.value,
                                  }
                                : item,
                            ),
                          })
                        }
                      />
                    </label>
                  ),
                )}
              </div>
            </div>
          ))}
          <button
            type="button"
            className="btn btn-secondary wd-add action-with-icon"
            disabled={content.schedule.length >= 100}
            onClick={() =>
              onChange({
                ...content,
                schedule: [
                  ...content.schedule,
                  { label: '', startsAt: '', endsAt: '', deliverables: '' },
                ],
              })
            }
          >
            <Plus size={16} aria-hidden="true" />
            Thêm mốc kế hoạch
          </button>
        </div>
      </section>
    </fieldset>
  );
}
export function RevisionFeedback({
  feedback,
  responses,
  disabled,
  onChange,
  readOnly = false,
  attention = false,
  showEmpty = false,
}: {
  feedback: ProposalFeedback[];
  responses: RevisionResponse[];
  disabled: boolean;
  onChange: (r: RevisionResponse[]) => void;
  /** Chỉ xem: phản hồi hiện thành chữ thường thay cho ô nhập. */
  readOnly?: boolean;
  /** Làm nổi bật khung (đề cương đang bị yêu cầu chỉnh sửa). */
  attention?: boolean;
  /** Vẫn hiện khung khi chưa có góp ý nào (mặc định ẩn cho gọn). */
  showEmpty?: boolean;
}) {
  if (!feedback.length && !showEmpty) return null;
  return (
    <section
      className={`wd-card ${attention ? 'wd-card-warn' : 'wd-card-default'}`}
      aria-label="Góp ý và phản hồi chỉnh sửa"
    >
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <MessageSquareText size={20} />
        </span>
        <div className="wd-card-title">
          <h2>Góp ý và phản hồi chỉnh sửa</h2>
          <p>
            {readOnly
              ? 'Góp ý gốc được giữ nguyên cùng phản hồi đã gửi kèm phiên bản này.'
              : 'Đọc từng góp ý và ghi cách bạn đã sửa. Phản hồi được lưu cùng bản nháp mới, không thay thế quyết định duyệt.'}
          </p>
        </div>
        {!!feedback.length && (
          <div className="wd-card-aside">
            <span className="wd-chip wd-chip-warn">{feedback.length} góp ý</span>
          </div>
        )}
      </header>
      <div className="wd-card-body">
        {!feedback.length && (
          <p className="wd-note">Chưa có góp ý được lưu.</p>
        )}
        {feedback.map((f) => {
          const text =
            responses.find(
              (r) => r.targetType === f.targetType && r.targetId === f.targetId,
            )?.text ?? '';
          return (
            <article className="wd-fb" key={`${f.targetType}:${f.targetId}`}>
              <div className="wd-fb-head">
                <span className="wd-chip wd-chip-info">
                  v{f.versionNumber}
                </span>
                <span className="wd-chip">
                  Vòng {f.roundNumber ?? 'legacy'}
                </span>
                <strong className="wd-fb-kind">
                  {f.targetType === 'DECISION'
                    ? 'Yêu cầu sửa chung'
                    : 'Nhận xét thành viên'}
                </strong>
              </div>
              <p className="wd-fb-author">
                Góp ý của <strong>{f.authorName}</strong>
              </p>
              <blockquote className="wd-fb-text">{f.text}</blockquote>
              {readOnly ? (
                <div className="wd-fb-reply">
                  <span className="wd-field-label">Phản hồi đã gửi</span>
                  {text ? (
                    <p>{text}</p>
                  ) : (
                    <p className="wd-doc-empty">Chưa có phản hồi cho góp ý này.</p>
                  )}
                </div>
              ) : (
                <label className="wd-field">
                  <span className="wd-field-label">Phản hồi góp ý</span>
                  <textarea
                    aria-label={`Phản hồi ${f.targetType} ${f.targetId}`}
                    rows={3}
                    maxLength={10000}
                    disabled={disabled}
                    placeholder="Ghi cách bạn đã sửa hoặc lý do giữ nguyên nội dung"
                    className="w-full rounded border p-2"
                    value={text}
                    onChange={(e) => {
                      const other = responses.filter(
                        (r) =>
                          !(
                            r.targetType === f.targetType &&
                            r.targetId === f.targetId
                          ),
                      );
                      onChange(
                        e.target.value.trim()
                          ? [
                              ...other,
                              {
                                targetType: f.targetType,
                                targetId: f.targetId,
                                text: e.target.value,
                              },
                            ]
                          : other,
                      );
                    }}
                  />
                </label>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/* ───────── So sánh hai phiên bản ───────── */
const FIELD_LABELS: Record<string, string> = {
  schemaVersion: 'Phiên bản mẫu đề cương',
  objectives: 'Mục tiêu',
  scope: 'Phạm vi',
  mainContents: 'Nội dung chính',
  tools: 'Công nghệ / công cụ',
  expectedResults: 'Kết quả dự kiến',
  startsAt: 'Bắt đầu thực hiện',
  endsAt: 'Kết thúc thực hiện',
  schedule: 'Kế hoạch thực hiện',
};
/** Đường dẫn trường của nội dung đề cương (["schedule", 0, "label"]) → tên dễ hiểu. */
export function fieldLabel(path: ReadonlyArray<string | number>): string {
  const [head, index, leaf] = path;
  if (head === 'schedule' && typeof index === 'number') {
    const milestone = `Mốc ${index + 1}`;
    return leaf
      ? `${milestone} · ${MILESTONE_LABELS[leaf as keyof typeof MILESTONE_LABELS] ?? leaf}`
      : milestone;
  }
  return head === undefined ? 'Nội dung đề cương' : (FIELD_LABELS[String(head)] ?? path.join('.'));
}
/** Đường dẫn kiểu JSON-pointer (/content/scope) → tên trường dễ hiểu. */
export function changeLabel(path: string): string {
  const parts = path
    .split('/')
    .filter(Boolean)
    .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  if (parts[0] === 'content')
    return parts.length > 1
      ? fieldLabel(
          parts.slice(1).map((part) => (/^\d+$/.test(part) ? Number(part) : part)),
        )
      : 'Nội dung đề cương';
  if (parts[0] === 'responses') return 'Phản hồi góp ý';
  return path;
}
const changeTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const display = (path: string, value: unknown) => {
  if (typeof value === 'string') {
    if (
      /\/(startsAt|endsAt)$/.test(path) &&
      value &&
      !Number.isNaN(Date.parse(value))
    )
      return changeTime.format(Date.parse(value));
    return value === '' ? '(để trống)' : value;
  }
  return JSON.stringify(value, null, 2);
};
export function VersionChanges({ changes }: { changes: DataChange[] }) {
  return (
    <section className="wd-card" aria-label="Khác biệt giữa hai phiên bản">
      <header className="wd-card-head">
        <span className="wd-card-icon" aria-hidden="true">
          <GitBranch size={20} />
        </span>
        <div className="wd-card-title">
          <h2>Khác biệt giữa hai phiên bản</h2>
          <p>Phần cũ ở bên trái, phần mới ở bên phải.</p>
        </div>
        {!!changes.length && (
          <div className="wd-card-aside">
            <span className="wd-chip wd-chip-info">
              {changes.length} thay đổi
            </span>
          </div>
        )}
      </header>
      <div className="wd-card-body">
        {!changes.length ? (
          <p className="wd-note">
            Không có khác biệt về nội dung và phản hồi.
          </p>
        ) : (
          <ul className="wd-diff">
            {changes.map((c) => (
              <li key={c.path} className="wd-diff-item">
                <div className="wd-diff-field">
                  <strong>{changeLabel(c.path)}</strong>
                  <code>{c.path}</code>
                </div>
                <div className="wd-diff-cols">
                  <div className="wd-diff-col wd-diff-before">
                    <span>Bản trước</span>
                    <p>{c.beforeExists ? display(c.path, c.before) : '(chưa có)'}</p>
                  </div>
                  <div className="wd-diff-col wd-diff-after">
                    <span>Bản sau</span>
                    <p>{c.afterExists ? display(c.path, c.after) : '(đã bỏ)'}</p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
