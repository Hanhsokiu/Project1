import { AlertTriangle } from "lucide-react";
import { Badge } from "../../../shared/components/kit";
import type {
  ImportConfirmOptions,
  ImportRowDto,
} from "../services/import-api";
import {
  plannedAction,
  rowsWithWarning,
  warningLabel,
} from "../services/import-plan";
import "./import-page.css";

/** `otherTerm` để trống nghĩa là Khoa chưa chọn; bắt buộc chọn khi có sinh viên ở đợt khác. */
export interface ImportChoices {
  inTerm: ImportConfirmOptions["inTerm"];
  otherTerm: ImportConfirmOptions["otherTerm"] | "";
}
export const INITIAL_CHOICES: ImportChoices = { inTerm: "SKIP", otherTerm: "" };

/** Đã đủ lựa chọn để xác nhận hay chưa. */
export function choicesComplete(rows: ImportRowDto[], choices: ImportChoices) {
  return (
    !rowsWithWarning(rows, "IN_OTHER_TERM").length || choices.otherTerm !== ""
  );
}
export function toConfirmOptions(choices: ImportChoices): ImportConfirmOptions {
  return { inTerm: choices.inTerm, otherTerm: choices.otherTerm || "INCLUDE" };
}

function Option({
  name,
  checked,
  onChange,
  title,
  detail,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label className={`import-choice-option${checked ? " selected" : ""}`}>
      <input type="radio" name={name} checked={checked} onChange={onChange} />
      <span>
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
    </label>
  );
}

/**
 * UC04: sinh viên trong tệp đã có sẵn trong hệ thống. Khoa tự quyết định bỏ qua
 * hay cập nhật, và có chấp nhận sinh viên đang thuộc đợt khác hay không.
 */
export function ImportChoicePanel({
  rows,
  choices,
  onChange,
  disabled = false,
}: {
  rows: ImportRowDto[];
  choices: ImportChoices;
  onChange: (next: ImportChoices) => void;
  disabled?: boolean;
}) {
  const inTerm = rowsWithWarning(rows, "ALREADY_IN_TERM");
  const otherTerm = rowsWithWarning(rows, "IN_OTHER_TERM");
  if (!inTerm.length && !otherTerm.length) return null;
  const changed = inTerm.filter((row) => row.changes?.length).length;
  return (
    <section className="import-choices" aria-labelledby="import-choices-title">
      <div>
        <h3 id="import-choices-title">Sinh viên đã có trong hệ thống</h3>
        <p>
          Một số dòng trùng với sinh viên đã tồn tại. Chọn cách xử lý trước khi
          xác nhận. Mật khẩu hiện có luôn được giữ nguyên.
        </p>
      </div>
      {inTerm.length > 0 && (
        <fieldset className="import-choice" disabled={disabled}>
          <legend>{inTerm.length} sinh viên đã có trong đợt này</legend>
          <Option
            name="import-in-term"
            checked={choices.inTerm === "SKIP"}
            onChange={() => onChange({ ...choices, inTerm: "SKIP" })}
            title="Bỏ qua"
            detail="Giữ nguyên hồ sơ hiện có (khuyến nghị)."
          />
          <Option
            name="import-in-term"
            checked={choices.inTerm === "UPDATE"}
            onChange={() => onChange({ ...choices, inTerm: "UPDATE" })}
            title="Cập nhật thông tin theo tệp"
            detail={
              changed
                ? `${changed} sinh viên có thông tin khác hồ sơ; xem cột Kết quả để biết sẽ đổi gì.`
                : "Không có sinh viên nào có thông tin khác hồ sơ hiện có."
            }
          />
        </fieldset>
      )}
      {otherTerm.length > 0 && (
        <fieldset className="import-choice" disabled={disabled}>
          <legend>
            {otherTerm.length} sinh viên đang thuộc đợt khác còn hiệu lực
          </legend>
          <Option
            name="import-other-term"
            checked={choices.otherTerm === "INCLUDE"}
            onChange={() => onChange({ ...choices, otherTerm: "INCLUDE" })}
            title="Thêm vào đợt này"
            detail="Sinh viên sẽ thuộc cả hai đợt và hồ sơ được cập nhật theo tệp."
          />
          <Option
            name="import-other-term"
            checked={choices.otherTerm === "SKIP"}
            onChange={() => onChange({ ...choices, otherTerm: "SKIP" })}
            title="Bỏ qua các sinh viên này"
            detail="Không thêm vào đợt này, hồ sơ giữ nguyên."
          />
          {choices.otherTerm === "" && (
            <p className="import-choice-hint" role="status">
              <AlertTriangle size={15} aria-hidden="true" />
              Chọn một cách xử lý để có thể xác nhận nhập.
            </p>
          )}
        </fieldset>
      )}
    </section>
  );
}

/**
 * Ô "Kết quả" của một dòng không có lỗi: trạng thái, cảnh báo và (nếu dòng được
 * cập nhật) những thông tin sẽ bị thay đổi.
 */
export function ImportRowNotes({
  row,
  completed,
  options,
}: {
  row: ImportRowDto;
  completed: boolean;
  options: ImportConfirmOptions;
}) {
  const status =
    row.status === "IMPORTED"
      ? "Đã nhập"
      : row.status === "SKIPPED"
        ? "Đã bỏ qua"
        : "Hợp lệ";
  // Sau khi xác nhận, hành động đã được máy chủ chốt và lưu cùng dòng.
  const action = completed ? row.action : plannedAction(row, options);
  const updating = action === "UPDATE";
  return (
    <div className="import-row-notes">
      <Badge value="PASS">{status}</Badge>
      {row.warnings?.map((warning) => (
        <span className="import-chip" key={warning.code} title={warning.message}>
          {warningLabel(warning)}
        </span>
      ))}
      {updating && !!row.changes?.length && (
        <ul
          className="import-changes"
          aria-label={
            completed ? "Thông tin đã cập nhật" : "Thông tin sẽ được cập nhật"
          }
        >
          {row.changes.map((change) => (
            <li key={change.field}>
              <b>{change.label}</b>: {change.from} → {change.to}
            </li>
          ))}
        </ul>
      )}
      {updating && row.changes && !row.changes.length && (
        <small className="import-note">
          Hồ sơ đã khớp với tệp, chỉ thêm vào đợt này.
        </small>
      )}
    </div>
  );
}
