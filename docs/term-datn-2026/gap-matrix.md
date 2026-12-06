# Đợt DATN_2026 – Giai đoạn A: ma trận báo cáo ↔ hệ thống và thiếu hụt

Trạng thái: **bản phân tích từ mã nguồn, chưa ghi gì vào Supabase.** Lập ngày 05/12/2026 (giờ Việt Nam).
Căn cứ: `Project_1_06_Final_01.docx` (mục 1.2.2, 1.3.2 Bảng 1.8–1.17, 1.3.3–1.3.6, Bảng 2.30) và code
trong repo (`backend/src`, `shared/src/contracts`, `backend/prisma/schema.prisma`, `scripts/source-dataset`, `docs/*`).

> Giới hạn của bản này: phiên phân tích chỉ đọc được file, **không có terminal trên máy và không truy cập Supabase**.
> Chưa chạy `git status`. Các mục ghi **[CẦN CSDL]** phải xác minh bằng
> `node scripts/term-datn-2026/phase-a-readonly-check.cjs` (chỉ đọc, ghi kết quả vào `.cache/term-datn-2026/phase-a-check.json`).

## 1. Ma trận 10 bước

Quyền ghi là `resource:action` theo `@RequirePermission` trong controller. Cột “Cửa sổ” theo `docs/implementation/REAL-TIME-OPERATION.md`.

| Bước | Tác nhân (báo cáo) | UC / ACT | FR / BR / AC chính | Lưu ở bảng/cột | Endpoint ghi (quyền) | Cửa sổ / điều kiện | Kết luận |
|---|---|---|---|---|---|---|---|
| 1. Mở đợt, kế hoạch, danh sách | Khoa (FACULTY) | UC07–08 / ACT01 | FR-03..08; BR-01,02 | THESIS_TERM, TERM_PHASE, TERM_PARAMETER, TERM_STUDENT, TERM_LECTURER, `quotaPolicy` | thesis-term (`term:create`, `term:plan`, `term:parameters`, `term:roster`, `term:transition`, `term:lock`, `term:update`) | Đợt trong kỳ; đổi lịch sau DRAFT cần lý do 5–2000 ký tự | Có đủ. Mã `DATN_2026` hợp lệ (regex `^[A-Za-z0-9._-]+$`). Người tạo đợt tự được `ACADEMIC_TERM_GRANT` (allDepartments). |
| 2. Đổi mật khẩu, liên hệ, đăng ký | SV (STUDENT) | UC09 / ACT02 | FR-01, FR-09, FR-10; BR-03,04; AC-01..05 | REGISTRATION, REGISTRATION_PREF | registration (`registration:own`), account đổi mật khẩu | REGISTRATION + OPEN_REGISTRATION; validator chặn mật khẩu mặc định và liên hệ thiếu | Có đủ. |
| 3. Phân công GVHD | Khoa | UC10 / ACT03 | FR-11..14; BR-05..07; AC-06..08 | ASSIGNMENT_PLAN, ADVISOR_ASSIGNMENT, EMAIL_OUTBOX | assignment (`assignment:manage`) | ASSIGNMENT + CLOSED_REGISTRATION | Có đủ. Email thông báo vào outbox (`/notifications/outbox/term/:termId`). |
| 4. Đề tài, đề cương, duyệt, chốt, biên nhận | SV, GVHD, nhóm duyệt (LECTURER), Khoa | UC11–13 / ACT04 | FR-15..19; BR-08..12; AC-09,10 | TOPIC, PROPOSAL, PROPOSAL_VERSION, REVIEW_GROUP, PROPOSAL_REVIEW, THESIS_DOSSIER, DOSSIER_RECEIPT | topic (`topic:write`); review-group (`review-group:manage`); proposal-version (`proposal:edit/submit/reopen/assign`); proposal-review (`proposal:review/comment/assign`); dossier (`proposal:finalize`, `proposal:export`, `dossier:receive`) | PROPOSAL_EDIT / PROPOSAL_REVIEW | Có đủ. Lưu ý: 3 controller này **không có** trong `CONTROLLER-PERMISSIONS.json`; script kiểm tra quét thẳng mã nguồn. |
| 5. Hướng dẫn, báo cáo tuần, PDF cuối, điểm GVHD | GVHD, SV, Khoa theo dõi | UC14–17 / ACT05 | FR-20..26; BR-13..15; AC-11..14 | GUIDANCE_PLAN, TASK, GUIDANCE_PERIOD, WEEKLY_REPORT_OBLIGATION, SUBMISSION, PROGRESS_REVIEW, GUIDANCE_MEETING, FINAL_REPORT, DEFENSE_CONFIRMATION | guidance (`guidance:manage`, `task:manage`, `task:progress`, `task:ensure-weekly`); submission (`submission:create`); progress-review (`task:review`, `guidance:manage`); weekly (`guidance:monitor`); final-defense (`final-report:create`, `defense-confirmation:review/decide`) | GUIDANCE + WEEKLY; UC17: FINAL + IN_PROGRESS + UC17_POLICY + cờ UC17 | Có đủ, trừ **đánh giá giai đoạn** (mục 2, G5). |
| 6. Xét điều kiện bảo vệ | Khoa | UC18 / ACT06 | FR-27, FR-28; BR-15..17; AC-15 | DEFENSE_ELIGIBILITY (`status`, `context`, `revision`) | eligibility (`defense-eligibility:review/decide/finalize`) | Giai đoạn theo UC18_POLICY; cờ UC18 | Có 4 trạng thái lưu; 2 trạng thái báo cáo còn thiếu (G1); bảo lưu quay lại chưa liên kết (G2). |
| 7. Hội đồng, GVPB | Khoa | UC19–20 / ACT07 | FR-29..34; BR-18..20; AC-16,17 | DEFENSE_COMMITTEE, COMMITTEE_MEMBER, DEFENSE_COMMITTEE_ASSIGNMENT, REVIEWER_ASSIGNMENT | committee-workflow (`defense-committee:create/update/assign/finalize`); reviewer (`defense-reviewer:assign/update/finalize`) | UC19/UC20_POLICY; cờ UC19, UC20 | Có đủ. Xung đột GVHD–HĐ kiểm ở service + trigger CSDL. |
| 8. Lịch bảo vệ | Khoa | UC21 / ACT08 | FR-35; BR-19 | DEFENSE_SESSION, ROOM | schedule (`defense-schedule:create/update/finalize/publish`) | UC21_POLICY + DEFENSE; ngày/buổi trong policy | Có đủ. Phòng phải tạo trước (bảng ROOM). |
| 9. Chấm PB, chấm HĐ | GVPB, thành viên HĐ (LECTURER) | UC22–23 / ACT09 | FR-36..38; BR-21; AC-18 | SCORE_ENTRY, SCORE_DETAIL, RUBRIC… | reviewer-grade (`defense-reviewer-grade:save/finalize`); committee-grade (`defense-committee-grade:save-own/finalize-own`) | UC22_POLICY; UC23: DEFENSE + DEFENDING **và trong giờ phiên thật** | Có đủ; ràng buộc giờ phiên quyết định lịch (mục 5). |
| 10. Tổng hợp, công bố, xuất mẫu, đóng đợt | Chủ tịch/Thư ký, Khoa | UC24–25 / ACT10 | FR-39..45; BR-21..24; AC-19..21 | FINAL_RESULT, DEFENSE_MINUTES, EXPORT_JOB, FILE_ASSET; THESIS_TERM.status/isLocked | final-result (`defense-result:confirm/finalize/publish`); report (`defense-report:preview/export/download`); thesis-term (`term:transition`, `term:lock`) | UC24: DEFENSE + DEFENDING; COMPLETED chỉ khi đã công bố kết quả | Có đủ. Đóng đợt = chuyển COMPLETED rồi khóa (`isLocked`). |

## 2. Thiếu hụt và cách xử lý nhỏ nhất

Ký hiệu: (a) đã có, chỉ cần dữ liệu; (b) suy ra ở service/UI, không đổi schema; (c) migration mới + code + test.

| Mã | Câu trong báo cáo | Hiện trạng trong code (đã xác minh) | Đề xuất |
|---|---|---|---|
| G1 | Bảng 1.15 có 6 trạng thái, gồm “Được phản biện nhưng chưa bảo vệ” và “Đủ điều kiện sau bổ sung” | `DefenseEligibilityStatus` = PENDING/ELIGIBLE/INELIGIBLE/DEFERRED; quyết định UC18 chỉ nhận ELIGIBLE/INELIGIBLE/DEFERRED. Quyết định có `revision` và audit nên đổi INELIGIBLE → ELIGIBLE được lưu lịch sử | **(b)**. “Đủ điều kiện sau bổ sung” = ELIGIBLE có lần quyết định trước là INELIGIBLE (đọc từ audit). “Được phản biện nhưng chưa bảo vệ” = đã có phiếu PB chốt nhưng chưa có phiếu HĐ. Minh họa bằng dữ liệu; giao diện **chưa có nhãn riêng**, ghi rõ trong báo cáo. Không mở rộng enum. |
| G2 | Điểm 32: SV bảo lưu quay lại phải liên kết hồ sơ cũ | Không có cột nối TermStudent/Proposal giữa hai đợt. Bảng `DEFERMENT_REQUEST` có trong schema nhưng **không có endpoint nào** ghi/đọc nó (không controller nào trong backend/src; màn `DefermentPage` ở frontend dùng service demo) | Đề xuất **ghi “chưa hỗ trợ”**: bảo lưu chỉ thể hiện bằng quyết định UC18 = DEFERRED. Nếu muốn làm thật thì là (c): thêm cột `previous_term_student_id` nullable + API Khoa liên kết + test; đây là chức năng mới, không chỉ là dữ liệu. Cần bạn chọn. |
| G3 | Bảng 1.8 trạng thái “Sắp mở” | `TermStatus` không có; đợt ở OPEN_REGISTRATION nhưng chưa tới REGISTRATION.start thì chưa đăng ký được | **(b)** trạng thái suy ra. Chụp minh họa trước giờ mở đăng ký. |
| G4 | Bảng 1.13 trạng thái “Quá hạn” | `TaskWorkflowState` không có OVERDUE; `guidance.service` tính `isOverdue` theo deadline và có bộ lọc quá hạn | **(a)/(b)** đã có, chỉ cần một nhiệm vụ quá hạn trong dữ liệu. |
| G5 | Bảng 1.14 / FR-25 đánh giá giai đoạn | Bảng `PHASE_EVALUATION` có trong schema nhưng **không endpoint nào** ghi/đọc. Đánh giá thực tế đi qua `PROGRESS_REVIEW` (PASS/REVISION_REQUIRED/FAIL, nhận xét, người, thời điểm, lịch sử) | **(b)** minh họa bằng nhận xét tiến độ theo từng kỳ tuần; ghi rõ trong báo cáo. Làm API riêng cho PHASE_EVALUATION là (c), không đề xuất. |
| G6 | Bảng 1.10 hệ số ThS 0,75; TS/PGS/GS 1 | Lưu trong `THESIS_TERM.quotaPolicy` (settings.factors theo nhóm học vị/học hàm), Khoa nhập ở màn chỉ tiêu | **(a)**. GV phải có học vị/học hàm, nếu không thì chỉ được quota 0. |
| G7 | BR-22 công thức 40/60, QT 50/50 | Policy UC24 hỗ trợ trọng số; `shared/src/contracts/final-result-calculation.ts` chỉ chấp nhận điểm cuối lưu **1 chữ số thập phân** | **(a)** dùng 1 chữ số, HALF_UP như NGUON80. Báo cáo không quy định số chữ số nên không cần sửa contract. |
| G8 | Biên bản đồng ký, buổi hướng dẫn, biên nhận bản giấy, email, khóa đợt | DEFENSE_MINUTES + mẫu biên bản UC25; `/guidance-plans/:id/meetings`; `/proposals/:id/dossier/receipt` (`dossier:receive`); EMAIL_OUTBOX; `term:transition` COMPLETED + `term:lock` | **(a)** đã có. Chữ ký luôn UNSIGNED. |
| G9 | AC trong báo cáo | `Final_01.docx` hiện đánh số **AC-01 … AC-21** (prompt ghi AC-01..AC-15) | Kiểm chứng ở Giai đoạn D theo AC-01..AC-21. |

**Không đề xuất migration nào** nếu bạn chấp nhận G1, G3, G5 là trạng thái suy ra và G2 là “chưa hỗ trợ”. Chỉ G2 cần migration nếu bạn muốn làm đầy đủ.

## 3. Quyền – ba tầng

1. **RBAC ứng dụng** **[CẦN CSDL]**
   - Đợt NGUON80 đã chạy hết 10 bước, và ngày 19/11 đã thêm 21 liên kết còn thiếu (FINAL-STAGES-REVIEW.md). Dự kiến **không cần thêm liên kết nào**.
   - Nhưng runner NGUON80 gọi service trực tiếp, bỏ qua guard của controller. Vì vậy phải đối chiếu từng permission ở mục 1 với `ROLE_PERMISSION`; script liệt kê permission chưa có role nghiệp vụ nào giữ (`heldByNoBusinessRole`).
   - Ánh xạ tác nhân: Khoa = FACULTY; GVHD, nhóm duyệt, GVPB, thành viên HĐ = LECTURER (service kiểm vai trò theo phân công/hội đồng, không dùng role COMMITTEE); SV = STUDENT; Admin chỉ dùng cho thay đổi RBAC.
2. **Phạm vi đợt/bộ môn** – (a) `term.repository` tự upsert `ACADEMIC_TERM_GRANT` allDepartments cho người tạo đợt. Nếu dùng tài khoản Khoa khác người tạo thì phải cấp grant riêng.
3. **Cờ ghi UC17–UC25**
   - Mặc định `false` (`backend/src/config/environment.ts`).
   - **Phát hiện quan trọng:** `scripts/source-dataset/serve.cjs` (bản UI đang dùng ở 127.0.0.1:5183) **luôn ép cả 9 cờ về `false`**, bất kể `.env`. Đây là lý do các màn UC17–UC21 hiện “Nhóm chưa bật ghi”. Runner NGUON80 bật cờ trong tiến trình riêng (`defense-runtime.cjs`).
   - Đề xuất: **không ghi cờ vào `backend/.env`** (mọi backend khởi động từ `.env` đó sẽ mở ghi). Thay vào đó runner DATN_2026 bật cờ trong tiến trình như NGUON80, và thêm một tùy chọn `--writes` cho bản serve dành riêng cho đợt mới khi cần thao tác/chụp trên UI. Nếu bạn vẫn muốn ghi vào `.env`, cần biết serve.cjs sẽ ghi đè lại thành false.
4. **Supabase RLS / quyền Postgres** **[CẦN CSDL]** – script liệt kê bảng bật RLS, `pg_policies` và quyền SELECT/INSERT/UPDATE của role backend trên các bảng chính. Không đề xuất mở cho `anon`/`authenticated`.

## 4. Chín policy cho DATN_2026 (giá trị chính)

Theo `draft.template.json` và khuôn NGUON80 (`POLICY-PROPOSAL.md`), bản mới (termId/version/hash mới), đánh dấu dữ liệu tổng hợp, quy trình `policy-proposal → approve-policy → apply-policy` (gắn duyệt với SHA-256 nội dung).

| Policy | Giá trị đề xuất |
|---|---|
| UC17 | PDF ≤ 20 MiB; điểm GVHD 0–10, bước 0,1; không thay PDF sau quyết định GVHD |
| UC18 | Điều kiện: mọi nhiệm vụ hiệu lực đạt + Khoa xác nhận học vụ thủ công (FACULTY_ATTESTATION, nguồn tổng hợp) |
| UC19 | 3–5 thành viên, 1 Chủ tịch ≠ 1 Thư ký; GVHD không ngồi HĐ của SV mình; tối đa 8 SV/HĐ; GV ≤ 3 HĐ |
| UC20 | 1 GVPB/SV; không là GVHD hiện tại hoặc trước đây; có thể là thành viên HĐ khác; ≤ 10 bài/GV |
| UC21 | Ngày/buổi theo lịch mục 5; slot 10 phút + 5 phút đệm; ≤ 8 SV/phiên; 3 phòng mô phỏng; sắp Tên + Họ đệm |
| UC22 | Điểm PB 0–10, bước 0,1; có nhận xét, ưu/nhược điểm, ≥ 2 câu hỏi; chốt rồi không sửa |
| UC23 | Rubric 4 tiêu chí 30/30/20/20 (nội dung; thiết kế/triển khai; kiểm thử/kết quả; trình bày/trả lời), 0–10, bước 0,1; chấm trong giờ phiên |
| UC24 | 20% GVHD + 20% GVPB + 60% trung bình HĐ (= BR-22); ngưỡng đạt 5,0; HALF_UP 1 chữ số; Chủ tịch + Thư ký xác nhận (2 người), Khoa chốt (khác người xác nhận) rồi công bố |
| UC25 | 15 mẫu XLSX/PDF hiện có; tên đánh dấu tổng hợp; `UNSIGNED_ONLY`; lưu 365 ngày |

## 5. Lịch thời gian (đồng hồ thật, giờ Việt Nam) – dự kiến

Không có công cụ đổi giờ trên Supabase; mỗi bước làm khi cửa sổ `[start, end)` đang mở; chuyển bước sớm bằng `term:plan` có lý do (audit `SAVE_TERM_PHASES`).

| Ngày (2026) | Việc |
|---|---|
| Ngày 1 | Backup + kiểm chứng; tạo đợt, roster 24 SV/12 GV, quota, hệ số; mở REGISTRATION → SV đăng ký → đóng; ASSIGNMENT → phân công, điều chỉnh, chốt, công bố |
| Ngày 1–2 | PROPOSAL_EDIT/REVIEW: đề cương, 2 nhóm duyệt, yêu cầu sửa 1–2 vòng, duyệt, chốt, biên nhận |
| Ngày 2–3 | GUIDANCE/WEEKLY: ≥ 3 kỳ báo cáo ngắn (độ dài kỳ tối thiểu **cần xác minh** ở validator weekly), có nộp muộn và quá hạn; buổi hướng dẫn |
| Ngày 3 | FINAL: PDF cuối, điểm GVHD, đồng ý/không đồng ý; UC18 xét điều kiện, 1 SV không đủ, 1 SV bảo lưu |
| Ngày 3–4 | UC19–UC21: 3 HĐ, GVPB, lịch; UC22 chấm PB |
| Ngày 4 (khung giờ bạn chọn) | DEFENSE: 3 phiên (~8 SV × 15 phút ≈ 2 giờ/phiên), chấm HĐ trong giờ phiên; UC24 xác nhận/chốt/công bố; UC25 xuất mẫu; COMPLETED + khóa |

Ngày cụ thể và khung giờ chấm HĐ cần bạn chốt, vì chấm hội đồng chỉ ghi được **trong giờ phiên thật**.

## 6. Chọn SV/GV – tiêu chí (danh sách cụ thể sau khi chạy script) [CẦN CSDL]

- **24 SV** từ 80 SV NGUON80, ưu tiên SV **chưa có kết quả công bố**, có GPA, đủ điều kiện học vụ, tài khoản ACTIVE. Schema cho phép cùng SV ở nhiều đợt (`@@unique([termId, studentId])`), và `registration.validator` không chặn SV đang ở đợt khác (đã kiểm). Nếu có SV DEFERRED ở NGUON80 thì chọn 1 SV để minh họa BR-17.
- **12 GV** ACTIVE, có bộ môn, học vị/học hàm và hướng chuyên môn (bỏ 3 GV chưa rõ bộ môn); chia 3 nhóm × 4 sao cho GVHD không ngồi HĐ của SV mình.
- Tài khoản Khoa: tạo `khoa.demo10` (mustChangePassword) hoặc dùng `khoa.nguon80` – **cần bạn chọn**.

## 7. Rủi ro đã biết

- Timeout P2028 ở UC18/UC24/UC25 trên NGUON80 đã sửa ngày 19/11 (timeout-fix.md). Đợt 24 SV nhỏ hơn nhiều nhưng vẫn phải đo.
- Tệp báo cáo tuần/cuối lưu ở ổ đĩa máy chạy backend (KNOWN-ISSUES.md), không lên Supabase Storage.
- Runner NGUON80 (`context.cjs`) gắn cứng với bộ dữ liệu NGUON80 (`dataset.json`, `faculty-report.json`, `.cache/source-dataset`). Runner mới phải có context riêng, marker riêng, không dùng chung tệp `.cache/source-dataset`.

## 8. Duyệt kế hoạch

Người dùng trả lời **“ĐỒNG Ý”** lúc 00:02 ngày 06/12/2026 (giờ Việt Nam) cho bản phân tích trên. Các mục chưa được trả lời riêng áp dụng giá trị mặc định đề xuất:

- G2 (liên kết hồ sơ SV bảo lưu): **ghi “chưa hỗ trợ”**, không thêm migration.
- G1, G3, G5: trạng thái suy ra, không đổi schema. **Không có migration nào.**
- Cờ ghi UC17–UC25: bật trong tiến trình runner/serve riêng của DATN_2026, **không ghi vào `backend/.env`**.
- Tài khoản Khoa: tạo mới `khoa.demo10` qua AccountService, `mustChangePassword=true`.
- Policy: theo bảng mục 4, điểm cuối 1 chữ số thập phân HALF_UP.

Còn **chưa chốt**, phải có trước khi ghi Supabase:
1. Kết quả `phase-a-readonly-check.cjs` (danh sách 24 SV/12 GV cụ thể; liên kết ROLE_PERMISSION thực sự còn thiếu, nếu có – liên kết thêm sẽ được trình lại để duyệt vì ảnh hưởng toàn role).
2. Ngày và khung giờ phiên bảo vệ thật (chấm hội đồng chỉ ghi được trong giờ phiên).

## 9. Kết quả kiểm tra chỉ đọc (06/12/2026 00:04)

Nguồn: `.cache/term-datn-2026/phase-a-check.json` (không commit). Danh sách tên cụ thể ở `.cache/term-datn-2026/selection.json`.

- `DATN_2026` và `DATN-2026` đều **chưa tồn tại**; NGUON80 tồn tại, đang DEFENDING, chưa khóa. **Không có migration chờ.**
- NGUON80 có đủ 9 policy APPROVED (dùng làm khuôn).
- RBAC: permission không có role nghiệp vụ nào giữ: `account:create/lock/read/update` (đúng thiết kế – chỉ ADMIN) và **`defense-report:history-read`** (không role nào giữ, kể cả ADMIN). Mọi permission khác của Bước 1–10 đã có role nghiệp vụ giữ → **không cần thêm liên kết nào cho luồng chính**. `history-read` chỉ cần nếu muốn xem lịch sử xuất biểu mẫu trên UI UC25.
- Role tài khoản: ADMIN 1, FACULTY 3, LECTURER 33, STUDENT 80, COMMITTEE 0 (service dùng LECTURER cho hội đồng).
- Grant: `khoa.nguon80` có 1 grant; `giaovu`, `mau18_giaovu` chưa có.
- Postgres: backend kết nối bằng role `postgres` (bỏ qua RLS); 2 bảng bật RLS, 0 policy → **không cần thay đổi RLS/grant**.
- SV: 80 SV đều có GPA, cùng hệ CQ, chưa ở đợt nào khác; 76 chưa có kết quả công bố; **không SV nào DEFERRED** ở NGUON80 → minh họa bảo lưu bằng một SV của đợt mới (BR-17), không có ca “quay lại”.
- **77/80 tài khoản SV và 33/33 GV vẫn `mustChangePassword=true`.**
- GV: 33 ACTIVE có bộ môn và hướng; 2 GV chưa có học vị (loại vì quota phải = 0); `TITLE_CONFIG` trống (hệ số lấy theo học vị/học hàm trong `quotaPolicy`).
- Danh mục: hệ CQ; kỳ “2026 – 2027 / Học kỳ I” (31/08/2026–31/07/2027) chứa được đợt mới; 13 hướng; 4 phòng sẵn có.

### Chọn SV/GV (đề xuất)

- **24 SV** dừng sớm ở NGUON80: 12 SV chưa có đề cương + 12 SV đề cương DRAFT/UNDER_REVIEW/REVISION_REQUESTED (theo mã SV).
- **12 GV**: 6 bộ môn KTPM-HTS (4 TS, 2 ThS) + 6 bộ môn KHMT-TTNT (1 PGS.TS, 3 TS, 2 ThS) → có cả hệ số 0,75 và 1; 2 nhóm duyệt đề cương theo 2 bộ môn.
- **3 hội đồng × 4**: HĐ1 = 4 GV KTPM-HTS; HĐ2 = 4 GV KHMT-TTNT; HĐ3 = 2 + 2. SV được xếp vào HĐ không có GVHD của mình; UC19_POLICY phải cho phép HĐ3 nhận SV hai bộ môn (giá trị `studentScope` xác minh khi soạn policy).

## 10. Quyết định bổ sung của người dùng (06/12/2026)

- **Bước 2:** cả **24 SV** đổi mật khẩu và cập nhật liên hệ qua luồng đổi mật khẩu thật. Đây là ngoại lệ đã duyệt với tiêu chí “dữ liệu dùng chung không đổi”: khi so checksum, loại trừ các cột `USER_ACCOUNT.password_hash`, `must_change_password`, `failed_login_count`, `last_login_at`, `updated_at`, liên hệ (email/phone) và `LOGIN_SESSION` **chỉ của 24 tài khoản này**. Mật khẩu mới chỉ lưu ở `.cache/term-datn-2026/tai-khoan.private.xlsx`; ghi chú rằng mật khẩu khởi tạo của 24 SV trong file bàn giao NGUON80 không còn hiệu lực.
- **`defense-report:history-read`: không thêm.** Không thay đổi `ROLE_PERMISSION`.
- **Phiên bảo vệ: 06/12/2026, 20:00–22:00 (giờ Việt Nam), 3 phòng song song**, mỗi HĐ 8 SV, slot 10 phút + 5 phút đệm (8 × 15 = 120 phút, vừa khít 22:00, không có khoảng dư). Đã thay mốc 11/12 theo yêu cầu lúc 00:14 ngày 06/12. Yêu cầu dời về 05/12 bị từ chối vì mốc đã qua và phải giả đồng hồ/timestamp. Chấm HĐ chỉ ghi được trong khung này; UC24/UC25 và đóng đợt làm ngay sau 22:00.
- **Lịch rút gọn ngày 06/12** (mọi mốc theo đồng hồ thật; nếu một bước trễ làm không kịp 20:00 thì **dời phiên sang mốc sau** bằng `term:plan` có lý do, không giả giờ):

| Khung giờ 06/12 | Việc |
|---|---|
| Đến ~09:00 | `git status`, backup, checksum, tạo `khoa.demo10`, soạn – duyệt – áp dụng 9 policy, phòng, rubric |
| ~09:00–11:00 | B1 tạo đợt, roster, quota/hệ số; B2 REGISTRATION (24 SV đổi mật khẩu, đăng ký); B3 ASSIGNMENT, điều chỉnh, chốt, công bố |
| ~11:00–14:00 | B4 PROPOSAL_EDIT/REVIEW: 2 nhóm duyệt, yêu cầu sửa 1–2 vòng, duyệt, chốt, biên nhận |
| ~14:00–17:00 | B5 GUIDANCE/WEEKLY: 3 kỳ báo cáo ngắn (~45 phút/kỳ – xác minh độ dài tối thiểu ở validator weekly trước), buổi hướng dẫn, quá hạn/nộp lại; FINAL: PDF cuối, điểm GVHD, đồng ý/không đồng ý |
| ~17:00–19:30 | B6 UC18 xét điều kiện + chốt; B7 UC19 3 HĐ, UC20 GVPB; B8 UC21 lịch, công bố; B9a UC22 chấm phản biện + chốt |
| 20:00–22:00 | B9b UC23: từng thành viên chấm rubric trong giờ phiên (3 phòng song song) |
| 22:00–23:30 | B10 UC24 xác nhận (Chủ tịch + Thư ký), Khoa chốt, công bố; UC25 xuất biểu mẫu + kiểm hash; COMPLETED + khóa đợt |
- **Người thực hiện Giai đoạn B–D:** Claude Code chạy trên máy người dùng, theo `docs/term-datn-2026/HANDOFF-PHASE-B.md`.
