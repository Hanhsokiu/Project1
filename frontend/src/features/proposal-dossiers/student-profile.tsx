import { CheckCheck, GraduationCap } from "lucide-react";
import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { DossierStudentProfileSchema } from "@doan/shared";
import type { DossierStudentProfileInput, DossierView } from "@doan/shared";
import { dossierApi } from "./api";
import { getErrorMessage } from "../../shared/api/error-message";
import { Button, Notice } from "../../shared/components/kit";
import { DetailSection } from "../review-groups/workflow-detail";

export function DossierStudentProfile({
  dossier,
  onResult,
}: {
  dossier: DossierView;
  onResult: (value: DossierView) => void;
}) {
  const profile = dossier.studentProfile;
  const [className, setClassName] = useState(
      profile?.className ?? profile?.suggestedClassName ?? "",
    ),
    [majorName, setMajorName] = useState(
      profile?.majorName ?? profile?.suggestedMajorName ?? "",
    ),
    [confirmed, setConfirmed] = useState(false),
    [validation, setValidation] = useState(""),
    [success, setSuccess] = useState("");
  useEffect(() => {
    setClassName(profile?.className ?? profile?.suggestedClassName ?? "");
    setMajorName(profile?.majorName ?? profile?.suggestedMajorName ?? "");
    setConfirmed(false);
    setValidation("");
  }, [
    dossier.proposalId,
    profile?.revision,
    profile?.className,
    profile?.majorName,
    profile?.suggestedClassName,
    profile?.suggestedMajorName,
  ]);
  const mutation = useMutation({
    mutationFn: (input: DossierStudentProfileInput) =>
      dossierApi.updateStudentProfile(dossier.proposalId, input),
    onSuccess: (value) => {
      setConfirmed(false);
      setSuccess(
        "Đã xác nhận lớp/ngành phục vụ bản in. Kiểm tra nội dung xem trước và chốt phiên bản đã được duyệt khi đủ điều kiện.",
      );
      onResult(value);
    },
  });
  if (!profile) return null;
  const missing = dossier.readiness.includes("STUDENT_PROFILE_NOT_READY");
  const error =
    validation ||
    (mutation.error
      ? getErrorMessage(
          mutation.error,
          "Không thể xác nhận lớp/ngành. Hãy tải lại trạng thái hồ sơ và thử lại.",
        )
      : "");
  return (
    <DetailSection
      title="Lớp/ngành phục vụ bản in"
      description={
        !profile.canManage
          ? "Thông tin do Khoa xác nhận để in trên đề cương."
          : missing
            ? "Bước bắt buộc: cần xác nhận trước khi chốt hồ sơ."
            : "Đã xác nhận. Chỉ sửa nếu thông tin chưa đúng."
      }
      icon={<GraduationCap size={20} />}
      tone={missing ? "warn" : "default"}
      label="Lớp/ngành phục vụ bản in"
    >
      {profile.canManage ? (
        <form
          className="wd-form"
          onSubmit={(event) => {
            event.preventDefault();
            setSuccess("");
            if (!confirmed) {
              setValidation(
                "Hãy xác nhận đã đối chiếu đúng lớp và ngành đào tạo.",
              );
              return;
            }
            const parsed = DossierStudentProfileSchema.safeParse({
              className,
              majorName,
              expectedRevision: profile.revision,
            });
            if (!parsed.success) {
              setValidation(
                parsed.error.issues.map((item) => item.message).join("; "),
              );
              return;
            }
            setValidation("");
            mutation.mutate(parsed.data);
          }}
        >
          <p className="wd-help">
            Khoa đối chiếu lớp và ngành đào tạo chính thức của sinh viên trước
            khi xác nhận. Thông tin này dùng cho bản in đề cương.
          </p>
          <div className="wd-form-grid">
            <label className="wd-field">
              <span className="wd-field-label">Lớp</span>
              <input
                aria-label="Lớp phục vụ bản in"
                className="w-full rounded border p-2"
                value={className}
                required
                maxLength={100}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setClassName(event.target.value);
                  setConfirmed(false);
                  setSuccess("");
                }}
              />
            </label>
            <label className="wd-field">
              <span className="wd-field-label">Ngành đào tạo</span>
              <input
                aria-label="Ngành đào tạo phục vụ bản in"
                className="w-full rounded border p-2"
                value={majorName}
                required
                maxLength={200}
                disabled={mutation.isPending}
                onChange={(event) => {
                  setMajorName(event.target.value);
                  setConfirmed(false);
                  setSuccess("");
                }}
              />
            </label>
          </div>
          {((!profile.className && profile.suggestedClassName) ||
            (!profile.majorName && profile.suggestedMajorName)) && (
            <p className="wd-help">
              Lớp/ngành được gợi ý từ hồ sơ sinh viên; cần đối chiếu trước khi
              xác nhận.
            </p>
          )}
          <label className={`wd-confirm${confirmed ? " is-checked" : ""}`}>
            <input
              type="checkbox"
              checked={confirmed}
              disabled={mutation.isPending}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              Tôi đã đối chiếu và xác nhận đúng lớp, ngành đào tạo của sinh
              viên.
            </span>
          </label>
          <Button
            type="submit"
            className="action-with-icon"
            disabled={
              mutation.isPending ||
              !confirmed ||
              !className.trim() ||
              !majorName.trim()
            }
          >
            <CheckCheck size={16} aria-hidden="true" />
            {mutation.isPending
              ? "Đang xác nhận…"
              : "Xác nhận lớp/ngành cho bản in"}
          </Button>
        </form>
      ) : (
        <div className="wd-readlines">
          <p>Lớp: {profile.className || "Chưa được xác nhận"}</p>
          <p>Ngành đào tạo: {profile.majorName || "Chưa được xác nhận"}</p>
          {missing && (
            <p role="status" className="wd-wait">
              Đang chờ Khoa xác nhận lớp/ngành phục vụ bản in trước khi chốt hồ
              sơ.
            </p>
          )}
        </div>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {success && <Notice tone="success">{success}</Notice>}
    </DetailSection>
  );
}
