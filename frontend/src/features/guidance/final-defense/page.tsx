import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearchParams } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  FileUp,
  GraduationCap,
  History,
  Info,
  ListChecks,
  Upload,
  Users,
} from "lucide-react";
import type {
  AdvisorConfirmation,
  AdvisorSummary,
  FinalDefenseRow,
  FinalDefenseView,
} from "@doan/shared";
import { AUTH_API } from "../../../shared/api/api-session";
import { getErrorMessage } from "../../../shared/api/error-message";
import { useApiSession } from "../../../shared/hooks/use-api-session";
import { preferredWorkflowTerm } from "../../../shared/hooks/use-workflow-terms";
import { WorkflowHeading } from "../../review-groups/workflow-heading";
import {
  Callout,
  GuidanceSteps,
  Metric,
  Metrics,
  Pager,
  Pill,
  ProgressBar,
  Section,
  TermPicker,
  Toolbar,
  formatDateTime,
  type GuidanceStep,
} from "../../review-groups/guidance-ui";
import {
  LinkButton,
  NoTermEmpty,
  PanelHead,
} from "../../review-groups/guidance-views";
import { NextStep, Timeline } from "../../review-groups/workflow-detail";
import { WorkflowEmpty, initials } from "../../review-groups/workflow-ui";
import "../../review-groups/workspace.css";
import { finalDefenseApi as api } from "./api";
import {
  ActionBlockedNotice,
  AdvisorDecisionForm,
  AdvisorSummaryForm,
  FinalTrack,
  finalBlockerLabel,
  finalHistoryLabel,
  finalNextStep,
  finalPerspective,
  finalStatusLabel,
  finalStatusTone,
  formatBytes,
  type FinalPerspective,
} from "./components";

const PAGE_SIZE = 20;
const issue = (e: unknown) => getErrorMessage(e, "Không xử lý được yêu cầu.");

/**
 * Hai đường dẫn dùng chung một trang: GVHD/Khoa mở "Xác nhận bảo vệ", sinh viên mở "Báo cáo cuối kỳ".
 * Trang nằm ngoài khung nhóm nên tự bọc .workflow-content để dùng cùng bộ giao diện.
 */
export function FinalDefensePage() {
  const { pathname } = useLocation();
  const isFinalReport = pathname.startsWith("/guidance/final-report");
  return (
    <div className="workflow-content">
      <div className="wf-page">
        <WorkflowHeading
          path={
            isFinalReport
              ? "/guidance/final-report"
              : "/guidance/defense-confirm"
          }
        />
        {AUTH_API ? (
          <FinalDefenseContent
            step={isFinalReport ? "final-report" : "defense-confirm"}
          />
        ) : (
          <Callout tone="info" icon={<Info size={18} />}>
            Chức năng xác nhận bảo vệ cần kết nối API và đăng nhập vào hệ thống
            của nhóm.
          </Callout>
        )}
      </div>
    </div>
  );
}

function Loading({ text }: { text: string }) {
  return (
    <div role="status" aria-busy="true" className="wf-loading">
      <p>{text}</p>
      <div className="wf-skeleton" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

function LoadError({
  message,
  onRetry,
  retryLabel = "Thử lại",
}: {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}) {
  return (
    <Callout
      tone="danger"
      icon={<AlertTriangle size={18} />}
      title="Không tải được dữ liệu"
    >
      {message}
      <span className="wg-callout-line">
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {retryLabel}
        </button>
      </span>
    </Callout>
  );
}

const stepIcon = {
  upload: <FileUp size={20} />,
  review: <ClipboardCheck size={20} />,
  decide: <GraduationCap size={20} />,
};

function FinalDefenseContent({ step }: { step: GuidanceStep }) {
  const user = useApiSession(),
    client = useQueryClient(),
    [params, setParams] = useSearchParams();
  const termId = params.get("termId") ?? "",
    page = Math.max(1, Number(params.get("page")) || 1);
  const [file, setFile] = useState<File | null>(null),
    [message, setMessage] = useState(""),
    [downloadError, setDownloadError] = useState(""),
    [inputKey, setInputKey] = useState(0);
  const keys = useRef(new Map<string, string>()),
    uploadKey = useRef(""),
    detailRef = useRef<HTMLDivElement>(null),
    noticeRef = useRef<HTMLDivElement>(null);
  const key = (action: string, body: unknown) => {
    const identity = JSON.stringify([
      user?.id,
      termId,
      proposalId,
      action,
      body,
    ]);
    if (!keys.current.has(identity))
      keys.current.set(identity, crypto.randomUUID());
    return keys.current.get(identity)!;
  };
  const terms = useQuery({
    queryKey: ["final-defense-terms", user?.id],
    queryFn: api.terms,
    enabled: !!user,
  });
  useEffect(() => {
    if (!termId && terms.data?.[0]) {
      // Preserve the same selected term preference as B1–B8 without reading DemoDb.
      const preferred = preferredWorkflowTerm(terms.data);
      setParams({ termId: preferred!.id }, { replace: true });
    }
  }, [termId, terms.data, setParams]);
  const list = useQuery({
    queryKey: ["final-defense-list", user?.id, termId, page],
    queryFn: () => api.list(termId, page),
    enabled: !!user && !!termId,
  });
  const requested = params.get("proposalId");
  const proposalId =
    list.data?.items.find((i) => i.proposalId === requested)?.proposalId ??
    list.data?.items[0]?.proposalId ??
    "";
  const detail = useQuery({
    queryKey: ["final-defense-detail", user?.id, proposalId],
    queryFn: () => api.detail(proposalId),
    enabled: !!user && !!proposalId,
  });
  useEffect(() => {
    setFile(null);
    setMessage("");
    setDownloadError("");
    setInputKey((n) => n + 1);
    uploadKey.current = "";
  }, [proposalId]);
  const mutation = useMutation({
    mutationFn: async (command: {
      action: "upload" | "summary" | "decide";
      body?: AdvisorSummary | AdvisorConfirmation;
    }) => {
      if (!detail.data || !proposalId || detail.data.termId !== termId)
        throw new Error("Cần tải lại hồ sơ đúng đợt.");
      if (command.action === "upload") {
        if (!file) throw new Error("Chọn PDF đồ án cuối.");
        return api.upload(
          proposalId,
          detail.data.revision,
          file,
          uploadKey.current,
        );
      }
      if (command.action === "summary")
        return api.summary(
          proposalId,
          command.body as AdvisorSummary,
          key("summary", command.body),
        );
      return api.decide(
        proposalId,
        command.body as AdvisorConfirmation,
        key("decide", command.body),
      );
    },
    onMutate: () => setMessage(""),
    onSuccess: async () => {
      setMessage("Đã lưu trên hệ thống.");
      setFile(null);
      setInputKey((n) => n + 1);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["final-defense-list"] }),
        client.invalidateQueries({ queryKey: ["final-defense-detail"] }),
      ]);
    },
  });
  // Kết quả lưu (thành công hoặc lỗi) hiện ở đầu hồ sơ; kéo vào tầm nhìn vì nút lưu nằm ở cuối trang dài.
  useEffect(() => {
    if (message || mutation.error)
      noticeRef.current?.scrollIntoView?.({
        behavior: "smooth",
        block: "center",
      });
  }, [message, mutation.error]);
  const view = detail.data?.termId === termId ? detail.data : undefined;

  const roles = user?.roles ?? [];
  const showUpload = roles.includes("STUDENT");
  const showAdvisor = roles.includes("LECTURER");
  const perspective = finalPerspective(roles, view);
  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const isStudent = perspective === "student";
  // Sinh viên chỉ có hồ sơ của chính mình nên không cần danh sách để chọn.
  const showList = items.length > 1 || !isStudent;
  const select = (id: string) => {
    mutation.reset();
    setParams({ termId, page: String(page), proposalId: id });
    if (window.matchMedia?.("(max-width: 1100px)").matches)
      requestAnimationFrame(() =>
        detailRef.current?.scrollIntoView?.({
          behavior: "smooth",
          block: "start",
        }),
      );
  };
  const download = async (versionId: string, name: string) => {
    setDownloadError("");
    try {
      const bytes = await api.download(proposalId, versionId),
        url = URL.createObjectURL(bytes),
        link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setDownloadError(issue(e));
    }
  };

  return (
    <>
      <GuidanceSteps current={step} termId={termId} />
      <section className="rg-panel mb-5">
        <PanelHead
          title="Đợt đồ án"
          description={
            isStudent
              ? "Chọn đợt để xem PDF cuối và kết quả của bạn."
              : "Chọn đợt, rồi chọn sinh viên ở danh sách bên dưới."
          }
          badge={list.data && !isStudent ? `${total} hồ sơ` : undefined}
        />
        <Toolbar>
          <TermPicker
            value={termId}
            terms={terms.data}
            disabled={mutation.isPending}
            onChange={(id) => {
              mutation.reset();
              setParams({ termId: id });
            }}
          />
        </Toolbar>
      </section>
      {terms.isLoading && <Loading text="Đang tải đợt đồ án…" />}
      {terms.error && (
        <LoadError
          message={issue(terms.error)}
          onRetry={() => void terms.refetch()}
        />
      )}
      {terms.data?.length === 0 && <NoTermEmpty noun="hồ sơ" />}
      {list.isLoading && termId && <Loading text="Đang tải hồ sơ…" />}
      {list.error && (
        <LoadError
          message={issue(list.error)}
          onRetry={() => void list.refetch()}
        />
      )}
      {list.data?.items.length === 0 && (
        <WorkflowEmpty
          icon={<Users size={30} />}
          title="Chưa có hồ sơ trong phạm vi được cấp quyền"
          description={
            isStudent
              ? "Hồ sơ của bạn chưa xuất hiện trong đợt này. Hãy chọn đợt khác hoặc liên hệ GVHD."
              : "Đợt này chưa có sinh viên nào thuộc phạm vi tài khoản của bạn. Hãy chọn đợt khác."
          }
        />
      )}
      {!!items.length && (
        <div className={`fd-layout${showList ? "" : " is-single"}`}>
          {showList && (
            <aside className="wd-aside fd-aside" aria-label="Chọn sinh viên">
              <StudentList
                items={items}
                selectedId={proposalId}
                total={total}
                page={page}
                disabled={mutation.isPending}
                onSelect={select}
                onPage={(next) => setParams({ termId, page: String(next) })}
              />
            </aside>
          )}
          <div className="wd-main" ref={detailRef}>
            {detail.isLoading && proposalId && (
              <Loading text="Đang tải chi tiết…" />
            )}
            {detail.error && (
              <LoadError
                message={issue(detail.error)}
                onRetry={() => void detail.refetch()}
                retryLabel="Tải lại hồ sơ"
              />
            )}
            {view && (
              <RecordView
                view={view}
                termId={termId}
                perspective={perspective}
                showUpload={showUpload}
                showAdvisor={showAdvisor}
                busy={mutation.isPending}
                file={file}
                inputKey={inputKey}
                downloadError={downloadError}
                noticeRef={noticeRef}
                notice={
                  <>
                    {mutation.error && (
                      <Callout
                        tone="danger"
                        icon={<AlertTriangle size={18} />}
                        title="Chưa lưu được"
                      >
                        {issue(mutation.error)}
                        <span className="wg-callout-line">
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => {
                              mutation.reset();
                              void detail.refetch();
                            }}
                          >
                            Tải lại
                          </button>
                        </span>
                      </Callout>
                    )}
                    {message && (
                      <Callout
                        tone="success"
                        role="status"
                        icon={<CheckCircle2 size={18} />}
                      >
                        {message}
                      </Callout>
                    )}
                  </>
                }
                onPickFile={(next) => {
                  setFile(next);
                  uploadKey.current = crypto.randomUUID();
                  mutation.reset();
                }}
                onUpload={() => mutation.mutate({ action: "upload" })}
                onSummary={(body) =>
                  mutation.mutate({ action: "summary", body })
                }
                onDecide={(body) => mutation.mutate({ action: "decide", body })}
                onDownload={download}
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── Danh sách sinh viên (GVHD, Khoa) ───────── */

function StudentList({
  items,
  selectedId,
  total,
  page,
  disabled,
  onSelect,
  onPage,
}: {
  items: FinalDefenseRow[];
  selectedId: string;
  total: number;
  page: number;
  disabled: boolean;
  onSelect: (proposalId: string) => void;
  onPage: (page: number) => void;
}) {
  return (
    <Section
      icon={<Users size={20} />}
      title="Sinh viên trong đợt"
      description="Bấm vào một sinh viên để xem hồ sơ."
    >
      <ul className="fd-people" aria-label="Danh sách sinh viên">
        {items.map((item) => {
          const selected = item.proposalId === selectedId;
          return (
            <li key={item.proposalId}>
              <button
                type="button"
                className={`fd-person${selected ? " is-selected" : ""}`}
                aria-current={selected ? "true" : undefined}
                disabled={disabled}
                onClick={() => onSelect(item.proposalId)}
              >
                <span className="fd-avatar" aria-hidden="true">
                  {initials(item.studentName)}
                </span>
                <span className="fd-person-main">
                  <span className="fd-person-name">{item.studentName}</span>
                  <span className="fd-person-meta">
                    <span>{item.studentCode}</span>
                    <Pill tone={finalStatusTone(item.status)}>
                      {finalStatusLabel(item.status)}
                    </Pill>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <Pager
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        noun="hồ sơ"
        onChange={onPage}
        prevLabel="Trước"
        nextLabel="Sau"
      />
    </Section>
  );
}

/* ───────── Hồ sơ của một sinh viên ───────── */

function RecordView({
  view,
  termId,
  perspective,
  showUpload,
  showAdvisor,
  busy,
  file,
  inputKey,
  downloadError,
  noticeRef,
  notice,
  onPickFile,
  onUpload,
  onSummary,
  onDecide,
  onDownload,
}: {
  view: FinalDefenseView;
  termId: string;
  perspective: FinalPerspective;
  showUpload: boolean;
  showAdvisor: boolean;
  busy: boolean;
  file: File | null;
  inputKey: number;
  downloadError: string;
  noticeRef: RefObject<HTMLDivElement>;
  notice: ReactNode;
  onPickFile: (file: File | null) => void;
  onUpload: () => void;
  onSummary: (body: AdvisorSummary) => void;
  onDecide: (body: AdvisorConfirmation) => void;
  onDownload: (versionId: string, name: string) => void;
}) {
  const next = finalNextStep(view, perspective);
  const nextIcon =
    (next.icon && stepIcon[next.icon]) ??
    (next.tone === "success" ? (
      <CheckCircle2 size={20} />
    ) : next.tone === "warn" ? (
      <AlertTriangle size={20} />
    ) : (
      <Info size={20} />
    ));
  // Giữ như trước: tài khoản có vai trò Giảng viên thì có biểu mẫu nhận xét và quyết định.
  const advisorView = showAdvisor;
  const progress = <ProgressSection view={view} />;
  const result = <ResultSection view={view} />;
  return (
    <>
      <RecordHeader view={view} termId={termId} />
      <NextStep tone={next.tone} icon={nextIcon} title={next.title}>
        {next.text}
      </NextStep>
      <div ref={noticeRef} className="fd-notices">
        {notice}
      </div>
      {!!view.blockers.length && (
        <Callout
          tone="warn"
          icon={<AlertTriangle size={18} />}
          title="Lưu ý về hồ sơ này:"
        >
          <ul>
            {view.blockers.map((b) => (
              <li key={b}>{finalBlockerLabel(b, view)}</li>
            ))}
          </ul>
        </Callout>
      )}
      <Section
        icon={<ListChecks size={20} />}
        title="Tiến trình hồ sơ"
        description="Từ lúc nộp PDF đến khi GVHD quyết định."
      >
        <FinalTrack view={view} perspective={perspective} />
      </Section>
      <PdfSection
        view={view}
        showUpload={showUpload}
        busy={busy}
        file={file}
        inputKey={inputKey}
        downloadError={downloadError}
        onPickFile={onPickFile}
        onUpload={onUpload}
        onDownload={onDownload}
      />
      {advisorView ? (
        <>
          {progress}
          <Section
            icon={<ClipboardCheck size={20} />}
            title="Nhận xét tổng kết và điểm"
            description="Nhận xét chung và điểm hướng dẫn cho đúng PDF mới nhất."
            aside={
              view.summary?.current ? (
                <Pill tone="success">Đã lưu</Pill>
              ) : view.summary ? (
                <Pill tone="warn">Cần cập nhật</Pill>
              ) : (
                <Pill>Chưa nhận xét</Pill>
              )
            }
          >
            <AdvisorSummaryForm
              key={`${view.proposalId}:${view.revision}`}
              view={view}
              pending={busy}
              hideCodes={view.blockers}
              submit={onSummary}
            />
          </Section>
          <Section
            icon={<GraduationCap size={20} />}
            title="Quyết định của GVHD"
            description="Đồng ý hoặc không đồng ý cho sinh viên bảo vệ."
            aside={
              <Pill tone={finalStatusTone(view.status)}>
                {finalStatusLabel(view.status)}
              </Pill>
            }
          >
            <AdvisorDecisionForm
              key={`${view.proposalId}:${view.revision}`}
              view={view}
              pending={busy}
              hideCodes={view.blockers}
              submit={onDecide}
            />
          </Section>
        </>
      ) : (
        <>
          {result}
          {progress}
        </>
      )}
      {!!view.history.length && <HistorySection view={view} />}
    </>
  );
}

function RecordHeader({
  view,
  termId,
}: {
  view: FinalDefenseView;
  termId: string;
}) {
  return (
    <section className="fd-record" aria-label="Hồ sơ đang xem">
      <span className="fd-avatar is-large" aria-hidden="true">
        {initials(view.studentName)}
      </span>
      <div className="fd-record-main">
        <h2>{view.studentName}</h2>
        <p>
          {view.studentCode} · {view.title}
        </p>
      </div>
      <Pill tone={finalStatusTone(view.status)}>
        {finalStatusLabel(view.status)}
      </Pill>
      <div className="fd-record-links">
        <LinkButton
          to={`/guidance/plan/${encodeURIComponent(view.proposalId)}?termId=${encodeURIComponent(termId)}`}
        >
          Xem kế hoạch và nhiệm vụ
        </LinkButton>
        <LinkButton to={`/guidance/weeks?termId=${encodeURIComponent(termId)}`}>
          Xem báo cáo và đánh giá tuần
        </LinkButton>
      </div>
    </section>
  );
}

/* ───────── PDF đồ án cuối: các phiên bản, tải về, nộp mới ───────── */

function PdfSection({
  view,
  showUpload,
  busy,
  file,
  inputKey,
  downloadError,
  onPickFile,
  onUpload,
  onDownload,
}: {
  view: FinalDefenseView;
  showUpload: boolean;
  busy: boolean;
  file: File | null;
  inputKey: number;
  downloadError: string;
  onPickFile: (file: File | null) => void;
  onUpload: () => void;
  onDownload: (versionId: string, name: string) => void;
}) {
  const writeWindow = view.writeWindow;
  const maxBytes = view.policy?.maxPdfBytes;
  const oversize = !!file && !!maxBytes && file.size > maxBytes;
  const decided = view.status === "CONFIRMED" || view.status === "REJECTED";
  return (
    <Section
      icon={<FileText size={20} />}
      title="PDF đồ án cuối"
      description="Quyển báo cáo đồ án hoàn chỉnh. Mỗi lần nộp tạo một phiên bản mới, các bản cũ vẫn được giữ."
      aside={
        view.versions.length ? (
          <Pill tone="success">{view.versions.length} phiên bản</Pill>
        ) : (
          <Pill tone="warn">Chưa nộp</Pill>
        )
      }
    >
      {writeWindow?.startAt && (
        <p className="fd-window">
          <span>Thời gian nộp:</span>
          <strong>
            {formatDateTime(writeWindow.startAt)} –{" "}
            {writeWindow.endAt
              ? formatDateTime(writeWindow.endAt)
              : "chưa có hạn kết thúc"}
          </strong>
        </p>
      )}
      {!view.versions.length && (
        <Callout tone="info" icon={<Info size={18} />}>
          Chưa có PDF cuối hợp lệ. Báo cáo tuần không thay thế PDF đồ án cuối.
        </Callout>
      )}
      {!!view.versions.length && (
        <div className="wg-versions">
          {view.versions.map((v, index) => (
            <article
              key={v.id}
              className={`wg-version${index === 0 ? " is-current" : ""}`}
            >
              <div className="wg-version-head">
                <h3>Phiên bản {v.sequence}</h3>
                {index === 0 && <Pill tone="info">Bản mới nhất</Pill>}
              </div>
              <div className="wg-version-meta">
                <span>
                  <strong>{v.name}</strong>
                </span>
                <span>{formatBytes(v.sizeBytes)}</span>
                <span>Nộp lúc {formatDateTime(v.submittedAt)}</span>
              </div>
              <div className="wg-version-files">
                <button
                  type="button"
                  className="btn btn-secondary action-with-icon"
                  disabled={!view.permissions.download}
                  onClick={() => onDownload(v.id, v.name)}
                >
                  <Download size={16} aria-hidden="true" />
                  Tải PDF
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {downloadError && (
        <Callout tone="danger" role="alert">
          {downloadError}
        </Callout>
      )}
      {!!view.versions.length && (
        <ActionBlockedNotice
          view={view}
          action="download"
          hideCodes={view.blockers}
        />
      )}
      {showUpload && (
        <form
          className="wg-form fd-upload-form"
          onSubmit={(e) => {
            e.preventDefault();
            onUpload();
          }}
        >
          <div className={`wg-upload${file && !oversize ? " is-ready" : ""}`}>
            <div className="wg-upload-head">
              <span className="wg-upload-icon" aria-hidden="true">
                {file && !oversize ? (
                  <CheckCircle2 size={20} />
                ) : (
                  <FileUp size={20} />
                )}
              </span>
              <div>
                <div className="wg-upload-title">
                  {view.versions.length
                    ? "Nộp phiên bản PDF mới"
                    : "Nộp PDF đồ án cuối"}
                  {file && oversize && <Pill tone="danger">Tệp quá lớn</Pill>}
                  {file && !oversize && (
                    <Pill tone="info">Đã chọn, chưa nộp</Pill>
                  )}
                </div>
                <p className="wg-upload-rule">
                  Chỉ nhận tệp PDF
                  {maxBytes ? `, tối đa ${formatBytes(maxBytes)}` : ""}.
                </p>
              </div>
            </div>
            <input
              key={inputKey}
              aria-label="Chọn PDF cuối"
              type="file"
              accept="application/pdf,.pdf"
              disabled={!view.permissions.upload || busy}
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
            />
            {file && (
              <div className="wg-file">
                <div className="wg-file-top">
                  <span className="wg-file-name">{file.name}</span>
                  <span>{formatBytes(file.size)}</span>
                </div>
                {oversize && (
                  <p role="alert" className="wg-file-err">
                    Tệp lớn hơn mức cho phép ({formatBytes(maxBytes!)}). Hãy nén
                    bớt hoặc chọn tệp khác.
                  </p>
                )}
              </div>
            )}
          </div>
          {decided &&
            view.permissions.upload &&
            view.policy?.replacementAfterDecision === "INVALIDATE" && (
              <Callout
                tone="warn"
                icon={<AlertTriangle size={18} />}
                title="GVHD đã có quyết định cho bản PDF hiện tại"
              >
                Nếu bạn nộp PDF mới, quyết định này sẽ không còn hiệu lực và
                GVHD phải đánh giá lại.
              </Callout>
            )}
          <ActionBlockedNotice
            view={view}
            action="upload"
            pending={busy}
            hideCodes={view.blockers}
          />
          <div className="wg-form-foot">
            <p className="wd-hint">
              {view.permissions.upload && !file
                ? "Chọn PDF trước khi nộp phiên bản mới."
                : "Kiểm tra đúng tệp rồi mới bấm nộp."}
            </p>
            <button
              type="submit"
              className="btn btn-primary action-with-icon"
              disabled={!view.permissions.upload || !file || oversize || busy}
            >
              <Upload size={16} aria-hidden="true" />
              Nộp phiên bản PDF mới
            </button>
          </div>
        </form>
      )}
    </Section>
  );
}

/* ───────── Tiến độ hướng dẫn ───────── */

function ProgressSection({ view }: { view: FinalDefenseView }) {
  const p = view.progress;
  return (
    <Section
      icon={<Activity size={20} />}
      title="Tiến độ và đánh giá hướng dẫn"
      description="Tổng hợp các nhiệm vụ và đánh giá hiện hành trong kế hoạch hướng dẫn."
    >
      {p ? (
        <>
          <div className="wg-bar-line">
            <p>
              <span>
                Hoàn thành <strong>{p.completed}</strong> / {p.activeTasks}{" "}
                nhiệm vụ
              </span>
            </p>
            <ProgressBar
              value={p.completed}
              max={p.activeTasks}
              label="Tỷ lệ nhiệm vụ hoàn thành"
            />
          </div>
          <Metrics label="Tiến độ hướng dẫn" dense>
            <Metric
              label="Quá hạn"
              value={p.overdue}
              tone={p.overdue > 0 ? "danger" : "neutral"}
            />
            <Metric
              label="Chờ nhận xét"
              value={p.pendingReviews}
              tone={p.pendingReviews > 0 ? "info" : "neutral"}
            />
            <Metric label="Đạt" value={p.pass} tone="success" />
            <Metric
              label="Cần sửa"
              value={p.revisionRequired}
              tone={p.revisionRequired > 0 ? "warn" : "neutral"}
            />
            <Metric
              label="Không đạt"
              value={p.fail}
              tone={p.fail > 0 ? "danger" : "neutral"}
            />
          </Metrics>
          {(!p.currentAssignment || p.unknownTasks > 0) && (
            <Callout tone="warn" icon={<AlertTriangle size={18} />}>
              Kế hoạch có dữ liệu cũ hoặc chưa khớp phân công; cần đối chiếu
              UC14–UC16.
            </Callout>
          )}
          {p.completed < p.activeTasks && (
            <Callout tone="warn" icon={<AlertTriangle size={18} />}>
              Còn nhiệm vụ chưa hoàn thành. GVHD cần xem xét trước khi quyết
              định; hệ thống không tự kết luận đủ điều kiện học vụ.
            </Callout>
          )}
        </>
      ) : (
        <Callout tone="info" icon={<Info size={18} />}>
          {view.progressBlocker === "GUIDANCE_READ_PERMISSION_REQUIRED"
            ? "Tài khoản chưa có quyền xem tiến độ hướng dẫn."
            : "Chưa có kế hoạch hướng dẫn được ghi nhận. GVHD cần kiểm tra dữ liệu UC14–UC16 qua các liên kết ở đầu hồ sơ."}
        </Callout>
      )}
    </Section>
  );
}

/* ───────── Kết quả đã lưu của GVHD (sinh viên, Khoa xem) ───────── */

function ResultSection({ view }: { view: FinalDefenseView }) {
  const { summary, decision } = view;
  if (!summary && !decision?.reason) return null;
  const reasonTone =
    view.status === "CONFIRMED"
      ? "success"
      : view.status === "REJECTED"
        ? "danger"
        : "info";
  return (
    <Section
      icon={<GraduationCap size={20} />}
      title="Kết quả từ GVHD"
      description="Nhận xét, điểm và quyết định của GVHD cho hồ sơ này."
      aside={
        <Pill tone={finalStatusTone(view.status)}>
          {finalStatusLabel(view.status)}
        </Pill>
      }
    >
      {summary && (
        <div className="fd-result">
          <p>
            <Pill tone={summary.current ? "success" : "warn"}>
              {summary.current
                ? "Đánh giá cho PDF hiện hành"
                : "Đánh giá cần được cập nhật theo hồ sơ hiện hành"}
            </Pill>
          </p>
          {summary.score !== undefined && (
            <div className="fd-score">
              <span>Điểm GVHD</span>
              <strong>
                {summary.score}
                <small>/10</small>
              </strong>
            </div>
          )}
          {summary.comment !== undefined && (
            <p className="wg-version-note">{summary.comment}</p>
          )}
        </div>
      )}
      {decision?.reason && (
        <Callout
          tone={reasonTone}
          icon={
            reasonTone === "success" ? (
              <CheckCircle2 size={18} />
            ) : reasonTone === "danger" ? (
              <AlertTriangle size={18} />
            ) : (
              <Info size={18} />
            )
          }
          title={
            view.status === "REJECTED"
              ? "Lý do không đồng ý"
              : "Ghi chú quyết định của GVHD"
          }
        >
          <span className="wg-pre">{decision.reason}</span>
        </Callout>
      )}
    </Section>
  );
}

/* ───────── Lịch sử hồ sơ ───────── */

function HistorySection({ view }: { view: FinalDefenseView }) {
  const events = [...view.history].sort(
    (a, b) => Date.parse(b.at) - Date.parse(a.at),
  );
  return (
    <Section
      icon={<History size={20} />}
      title="Lịch sử hồ sơ"
      description="Các lần nộp, nhận xét và quyết định, mới nhất ở trên."
    >
      <Timeline
        label="Lịch sử hồ sơ"
        items={events.map((h) => ({
          key: h.id,
          tone: "done" as const,
          title: finalHistoryLabel(h.action),
          meta: formatDateTime(h.at),
        }))}
      />
    </Section>
  );
}
