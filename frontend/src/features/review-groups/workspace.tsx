import { Outlet } from "react-router-dom";
import { RotateCcw } from "lucide-react";
import WorkspaceLayout from "../../app/layouts/WorkspaceLayout";
import { Button, Notice } from "../../shared/components/kit";
import "./workspace.css";
import { useWorkflowShellData } from "./shell-data";
import { termScopeHints } from "./term-scope-hints";

type Mode = {
  reviewMode?: boolean;
  versionMode?: boolean;
  dossierMode?: boolean;
  guidanceMode?: boolean;
};

export function ReviewGroupLayout(props: Mode) {
  const shell = useWorkflowShellData(
    props.guidanceMode
      ? "guidance"
      : !props.reviewMode &&
          !props.versionMode &&
          !props.dossierMode &&
          !props.guidanceMode,
  );
  return (
    <WorkspaceLayout
      data={shell?.data}
      selectionReady={shell?.selectionReady}
      termStatus={shell?.status}
    >
      {shell?.error && (
        <div className="mb-5 grid gap-3">
          <Notice tone="danger">
            Không tải được danh sách đợt trong phạm vi tài khoản.
          </Notice>
          <Button
            variant="secondary"
            className="justify-self-start"
            loading={!shell.selectionReady}
            onClick={shell.retry}
          >
            <RotateCcw size={16} aria-hidden="true" />
            Thử lại
          </Button>
        </div>
      )}
      {shell?.status === "empty" && (
        <div className="mb-5">
          <Notice tone="info">
            <strong>Chưa có đợt đồ án nào trong phạm vi tài khoản của bạn.</strong>{" "}
            Ở nhóm chức năng này chỉ hiện những đợt bạn có quyền thao tác, nên
            danh sách có thể ít hơn ở các trang khác.{" "}
            {termScopeHints(shell.roles, !!props.guidanceMode).join(" ")}
            {!shell.roles.includes("FACULTY") &&
              " Hãy liên hệ Giáo vụ Khoa hoặc quản trị viên để được bổ sung."}
          </Notice>
        </div>
      )}
      <div className="workflow-content">
        <Outlet />
      </div>
    </WorkspaceLayout>
  );
}
