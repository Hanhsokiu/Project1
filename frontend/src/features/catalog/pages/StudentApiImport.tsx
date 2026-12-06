import {
  Download,
  FileUp,
  RotateCcw,
  X,
  FileSpreadsheet,
  CheckCircle2,
  CircleAlert,
  Upload,
  CheckCheck,
  ArrowLeft,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Button,
  Card,
  Confirm,
  DataTable,
  Notice,
  PageHeader,
  Stat,
  Badge,
} from "../../../shared/components/kit";
import { useAction } from "../../../shared/hooks/use-demo";
import { useWorkspace } from "../../../shared/hooks/use-workspace";
import { downloadCsv } from "../services/import-file";
import { importApi, type ImportJobDto } from "../services/import-api";
import {
  describePlan,
  lecturerProfileLine,
  planSummary,
  plannedAction,
} from "../services/import-plan";
import {
  ImportRules,
  ImportSourceCard,
  ImportSteps,
} from "../components/ImportSetup";
import {
  ImportChoicePanel,
  ImportRowNotes,
  INITIAL_CHOICES,
  choicesComplete,
  toConfirmOptions,
  type ImportChoices,
} from "../components/ImportReview";

const ACTION_LABELS: Record<string, string> = {
  CREATE: "Tạo mới",
  UPDATE: "Cập nhật",
  SKIP: "Bỏ qua",
  ERROR: "Có lỗi",
};

export default function StudentApiImport({
  kind,
  onKindChange,
}: {
  kind: "student" | "lecturer";
  onKindChange: (kind: "student" | "lecturer") => void;
}) {
  const student = kind === "student";
  const label = student ? "sinh viên" : "giảng viên";
  const { term } = useWorkspace();
  // Mỗi thao tác có trạng thái riêng để lỗi hiện đúng chỗ người dùng vừa bấm.
  const previewAction = useAction();
  const commitAction = useAction();
  const reloadAction = useAction();
  const [searchParams, setSearchParams] = useSearchParams();
  const jobId = searchParams.get("job") || "";
  const [job, setJob] = useState<ImportJobDto | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyRequest, setHistoryRequest] = useState(0);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [commitError, setCommitError] = useState("");
  const [validOnly, setValidOnly] = useState(false);
  const [errorOnly, setErrorOnly] = useState(false);
  const [warnOnly, setWarnOnly] = useState(false);
  const [choices, setChoices] = useState<ImportChoices>(INITIAL_CHOICES);
  const [confirm, setConfirm] = useState(false);
  const busy =
    previewAction.pending || commitAction.pending || reloadAction.pending;
  const completed = job?.status === "DONE" || job?.status === "PARTIAL";
  const options = toConfirmOptions(choices);
  // Tính lại mỗi lần vẽ: tối đa 1000 dòng nên chi phí không đáng kể.
  const plan = job ? planSummary(job.rows, options) : null;
  const hasWarnings = !!job?.rows.some((r) => r.warnings?.length);
  const choicesReady = !job || choicesComplete(job.rows, choices);
  function selectJob(id?: string) {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (id) next.set("job", id);
        else next.delete("job");
        return next;
      },
      { replace: true },
    );
  }
  useEffect(() => {
    let active = true;
    if (!jobId) {
      setJob(null);
      setHistoryError("");
      setHistoryLoading(false);
      return;
    }
    setJob(null);
    setHistoryError("");
    setHistoryLoading(true);
    importApi
      .get(jobId, kind)
      .then((next) => {
        if (!active) return;
        if (student && next.termId !== term.id) {
          setHistoryError(
            "Kết quả import thuộc đợt khác. Hãy chọn đúng đợt hoặc tải tệp mới.",
          );
          return;
        }
        setJob(next);
        if (next.mode) setValidOnly(next.mode === "VALID_ONLY");
      })
      .catch((error: Error) => {
        if (active)
          setHistoryError(error.message || "Không tải được kết quả import.");
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [jobId, term.id, historyRequest, kind, student]);
  // Lựa chọn và lỗi xác nhận thuộc về một bản xem trước cụ thể.
  useEffect(() => {
    setChoices(INITIAL_CHOICES);
    setCommitError("");
  }, [job?.id]);
  async function preview() {
    if (!selectedFile || (student && !term.id)) return;
    setPreviewError("");
    try {
      const next = (await previewAction.run(() =>
        importApi.preview(selectedFile, term.id, kind),
      )) as ImportJobDto;
      setJob(next);
      setHistoryError("");
      selectJob(next.id);
    } catch (error) {
      // useAction đã báo bằng toast; giữ lại lỗi ngay dưới nút để người dùng sửa tệp.
      setPreviewError(
        (error as Error).message || "Không kiểm tra được tệp. Vui lòng thử lại.",
      );
    }
  }
  async function commit() {
    if (!job) return;
    setCommitError("");
    try {
      const next = await commitAction.run(() =>
        importApi.confirm(
          job.id,
          validOnly ? "VALID_ONLY" : "STRICT",
          kind,
          student ? toConfirmOptions(choices) : undefined,
        ),
      );
      setJob(next as ImportJobDto);
    } catch (error) {
      setCommitError(
        (error as Error).message ||
          "Không nhập được dữ liệu. Vui lòng thử lại.",
      );
    } finally {
      setConfirm(false);
    }
  }
  const shownRows = !job
    ? []
    : errorOnly || warnOnly
      ? job.rows.filter(
          (r) =>
            (errorOnly && r.errors.length > 0) ||
            (warnOnly && !!r.warnings?.length),
        )
      : job.rows;
  return (
    <div className="import-page">
      <PageHeader
        title="Import dữ liệu"
        description="Cập nhật danh sách từ tệp Excel hoặc CSV. Kiểm tra dữ liệu trước khi xác nhận nhập."
        actions={
          <Link
            className="btn btn-secondary"
            to={student ? "/catalog/students" : "/catalog/lecturers"}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Danh sách {label}
          </Link>
        }
      />
      <ImportSteps stage={completed ? 3 : job || historyLoading ? 2 : 1} />
      <div className="import-workspace">
        <ImportSourceCard
          kind={kind}
          onKindChange={onKindChange}
          term={term}
          file={selectedFile}
          onFileChange={(file) => {
            setSelectedFile(file);
            setJob(null);
            setHistoryError("");
            setPreviewError("");
            setValidOnly(false);
            setErrorOnly(false);
            setWarnOnly(false);
            selectJob();
          }}
          disabled={busy}
          requireTerm={student}
          onTemplate={(format) => {
            setPreviewError("");
            previewAction
              .run(() => importApi.template(format, kind))
              .catch((error: Error) =>
                setPreviewError(error.message || "Không tải được tệp mẫu."),
              );
          }}
        >
          {student && !term.id && (
            <div className="mt-4">
              <Notice tone="warning">
                Tạo hoặc chọn một đợt trước khi tải và nhập danh sách sinh viên.
              </Notice>
            </div>
          )}
          <div className="import-source-footer">
            <p>
              <CheckCircle2 size={15} aria-hidden="true" />
              Chỉ lưu dữ liệu sau khi bạn xác nhận
            </p>
            <Button
              disabled={!selectedFile || (student && !term.id) || busy}
              onClick={preview}
              loading={previewAction.pending}
            >
              <FileUp size={16} aria-hidden="true" />
              {previewAction.pending ? "Đang xử lý…" : "Kiểm tra tệp"}
            </Button>
          </div>
          {previewError && (
            <div className="mt-4">
              <Notice tone="danger">{previewError}</Notice>
            </div>
          )}
        </ImportSourceCard>
        <ImportRules kind={kind} contactsOptional api />
      </div>
      {historyLoading && (
        <div className="mt-6">
          <Notice>Đang tải kết quả import…</Notice>
        </div>
      )}
      {historyError && (
        <div className="mt-6 space-y-3">
          <Notice tone="danger">{historyError}</Notice>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => setHistoryRequest((value) => value + 1)}
            >
              <RotateCcw size={16} aria-hidden="true" />
              Thử tải lại kết quả
            </Button>
            <Button variant="ghost" onClick={() => selectJob()}>
              <X size={16} aria-hidden="true" />
              Bỏ qua kết quả này
            </Button>
          </div>
        </div>
      )}
      {job && plan && (
        <div className="mt-6">
          <div className="stat-grid">
            <Stat
              label="Tổng dòng"
              value={job.totalRows}
              icon={<FileSpreadsheet size={18} aria-hidden="true" />}
            />
            <Stat
              label="Hợp lệ"
              value={job.validRows}
              icon={<CheckCircle2 size={18} aria-hidden="true" />}
            />
            <Stat
              label="Có lỗi"
              value={job.invalidRows}
              icon={<CircleAlert size={18} aria-hidden="true" />}
            />
            <Stat
              label={completed ? "Đã nhập thành công" : "Sẵn sàng nhập"}
              value={
                completed
                  ? job.successRows
                  : validOnly || !job.invalidRows
                    ? plan.create + plan.update
                    : 0
              }
              icon={
                completed ? (
                  <CheckCircle2 size={18} aria-hidden="true" />
                ) : (
                  <Upload size={18} aria-hidden="true" />
                )
              }
            />
          </div>
          {completed && (
            <div className="mb-5">
              <Notice tone="success">
                Đã nhập {job.successRows} dòng; bỏ qua {job.skippedRows} dòng.
                Tài khoản mới có tên đăng nhập và mật khẩu ban đầu bằng mã{" "}
                {label}. Người dùng đổi mật khẩu ở lần đăng nhập đầu tiên.
              </Notice>
            </div>
          )}
          <Card
            title="Kết quả kiểm tra"
            description={job.fileName}
            action={
              <Badge value={completed ? "COMPLETED" : "PENDING"}>
                {job.status === "DONE"
                  ? "Đã hoàn tất"
                  : job.status === "PARTIAL"
                    ? "Hoàn tất một phần"
                    : "Đã kiểm tra"}
              </Badge>
            }
          >
            <DataTable
              rows={shownRows}
              searchText={(r) =>
                `${r.rowNumber} ${r.values.studentCode || r.values.lecturerCode} ${r.values.fullName} ${r.errors.map((e) => e.message).join(" ")} ${(r.warnings ?? []).map((w) => w.message).join(" ")}`
              }
              filters={
                <>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={errorOnly}
                      onChange={(e) => setErrorOnly(e.target.checked)}
                    />
                    Chỉ dòng có lỗi
                  </label>
                  {hasWarnings && (
                    <label className="checkbox-row">
                      <input
                        type="checkbox"
                        checked={warnOnly}
                        onChange={(e) => setWarnOnly(e.target.checked)}
                      />
                      Chỉ dòng có cảnh báo
                    </label>
                  )}
                  <Button
                    variant="secondary"
                    disabled={!job.invalidRows}
                    onClick={() =>
                      downloadCsv(
                        job.rows
                          .filter((r) => r.errors.length)
                          .map((r) => ({
                            row: r.rowNumber,
                            ...r.values,
                            errors: r.errors.map((e) => e.message).join("; "),
                          })),
                        `loi-import-${kind}.csv`,
                      )
                    }
                  >
                    <Download size={16} aria-hidden="true" />
                    Tải báo cáo lỗi
                  </Button>
                </>
              }
              columns={[
                { key: "row", title: "Dòng", render: (r) => r.rowNumber },
                {
                  key: "student",
                  title: student ? "Sinh viên" : "Giảng viên",
                  render: (r) => (
                    <div>
                      <strong>
                        {r.values.studentCode || r.values.lecturerCode}
                      </strong>
                      <p>{r.values.fullName}</p>
                    </div>
                  ),
                },
                {
                  key: "program",
                  title: student ? "Lớp / hệ / GPA" : "Bộ môn / Chỉ tiêu",
                  render: (r) => {
                    const profile = student ? "" : lecturerProfileLine(r.values);
                    return (
                      <div>
                        {student ? r.values.className : r.values.departmentCode}
                        <p>
                          {student
                            ? `${r.values.trainingSystemCode || "Theo đợt"} · ${r.values.gpa ?? "—"}`
                            : `Chỉ tiêu: ${r.values.maxStudents ?? "—"} · ${r.values.researchAreas?.join("; ") || ""}`}
                        </p>
                        {profile && <p>{profile}</p>}
                      </div>
                    );
                  },
                },
                {
                  key: "action",
                  title: "Thao tác",
                  render: (r) => {
                    const action = completed ? r.action : plannedAction(r, options);
                    return ACTION_LABELS[action] || action;
                  },
                },
                {
                  key: "errors",
                  title: "Kết quả",
                  render: (r) =>
                    r.errors.length ? (
                      <p className="text-wrap text-red-600">
                        {r.errors.map((e) => e.message).join("; ")}
                      </p>
                    ) : (
                      <ImportRowNotes
                        row={r}
                        completed={completed}
                        options={options}
                      />
                    ),
                },
              ]}
            />
            <div className="p-5">
              {student && !completed && (
                <ImportChoicePanel
                  rows={job.rows}
                  choices={choices}
                  onChange={setChoices}
                  disabled={busy}
                />
              )}
              {!completed && (
                <p className="import-plan">
                  <strong>Dự kiến khi xác nhận:</strong> {describePlan(plan)}
                  {validOnly && job.invalidRows > 0
                    ? ` · ${job.invalidRows} dòng lỗi không được nhập`
                    : ""}
                  .
                </p>
              )}
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  disabled={completed || busy}
                  checked={validOnly}
                  onChange={(e) => setValidOnly(e.target.checked)}
                />
                Chỉ nhập dòng hợp lệ, bỏ qua dòng lỗi
              </label>
              <div className="form-actions">
                <Button
                  disabled={
                    completed ||
                    busy ||
                    !job.validRows ||
                    (!validOnly && job.invalidRows > 0) ||
                    !choicesReady
                  }
                  onClick={() => setConfirm(true)}
                  loading={commitAction.pending}
                >
                  <CheckCheck size={16} aria-hidden="true" />
                  Xác nhận nhập
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    reloadAction
                      .run(() => importApi.get(job.id, kind))
                      .then((next) => {
                        setJob(next as ImportJobDto);
                        setCommitError("");
                      })
                      .catch(() => {})
                  }
                  loading={reloadAction.pending}
                >
                  <RotateCcw size={16} aria-hidden="true" />
                  Tải lại kết quả
                </Button>
              </div>
              {commitError && (
                <div className="import-confirm-error">
                  <Notice tone="danger">{commitError}</Notice>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
      {confirm && job && plan && (
        <Confirm
          title={`Xác nhận nhập ${label}?`}
          description={`Dự kiến ${describePlan(plan)}. ${validOnly ? "Các dòng lỗi được bỏ qua." : "Toàn bộ tệp phải hợp lệ."}${commitAction.pending ? " Đang ghi dữ liệu, tệp lớn có thể mất tới vài phút. Vui lòng không đóng trang." : ""}`}
          pending={commitAction.pending}
          onClose={() => {
            // Yêu cầu đang chạy không hủy được, nên không cho đóng giữa chừng.
            if (!commitAction.pending) setConfirm(false);
          }}
          onConfirm={commit}
        />
      )}
    </div>
  );
}
