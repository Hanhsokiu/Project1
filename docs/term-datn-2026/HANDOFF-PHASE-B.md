# Bàn giao: tiếp tục đợt DATN_2026 từ Giai đoạn B

Dán file này cùng `PROMPT_tao_dot_moi_10_buoc.md` (ở `D:\TLProject1`) cho Claude Code mở tại `D:\TLProject1\BTL-CLone`.

## Trạng thái hiện tại

- Giai đoạn A đã xong và **người dùng đã trả lời “ĐỒNG Ý”** (00:02 ngày 06/12/2026). Không cần hỏi duyệt lại kế hoạch; chỉ dừng khi gặp điều nằm ngoài các quyết định dưới đây.
- Đọc theo thứ tự: `docs/term-datn-2026/gap-matrix.md` (mục 1–10), `.cache/term-datn-2026/phase-a-check.json`, `.cache/term-datn-2026/selection.json`.
- Kiểm tra chỉ đọc chạy lúc 00:04 ngày 06/12: `DATN_2026` chưa tồn tại; không migration chờ; NGUON80 id `57e978c3-8870-4755-a20c-bd898304543a`, DEFENDING, chưa khóa.
- Chưa có gì được ghi vào Supabase. Chưa chạy `git status` (chạy trước khi làm).

## Quyết định đã chốt

1. **Không migration.** G1/G3/G5 là trạng thái suy ra; G2 (liên kết hồ sơ SV bảo lưu quay lại) ghi “chưa hỗ trợ”.
2. **Không thêm ROLE_PERMISSION** (kể cả `defense-report:history-read`). Không đổi RLS/grant Postgres.
3. Cờ `UC17…UC25_WRITES_ENABLED` bật **trong tiến trình** runner (như `scripts/source-dataset/defense-runtime.cjs`) và trong một bản serve riêng có tùy chọn `--writes` cho đợt mới. **Không ghi vào `backend/.env`.** Lưu ý `scripts/source-dataset/serve.cjs` ép cả 9 cờ về false.
4. Tài khoản Khoa mới `khoa.demo10` tạo qua AccountService bởi `admin`, `mustChangePassword=true`; đợt do tài khoản này tạo để tự có `ACADEMIC_TERM_GRANT`.
5. 24 SV, 12 GV, 3 HĐ theo `selection.json`. Cả 24 SV đổi mật khẩu + cập nhật liên hệ (ngoại lệ checksum ở gap-matrix mục 10).
6. 9 policy theo gap-matrix mục 4; UC24 làm tròn HALF_UP 1 chữ số; khuôn: `scripts/source-dataset/policy-proposal.cjs` → `approve-policy.cjs` → `apply-policy.cjs` (viết bản riêng cho DATN_2026, `.cache/term-datn-2026/`, marker riêng). UC19_POLICY phải cho phép HĐ3 nhận SV của cả hai bộ môn — xác minh giá trị `studentScope` hợp lệ trong code trước khi soạn.
7. **Phiên bảo vệ: 06/12/2026, 20:00–22:00 giờ Việt Nam**, 3 phòng song song, slot 10 + 5 phút (vừa khít 120 phút). Lịch rút gọn trong ngày ở gap-matrix mục 10; B1–B9a phải xong trước 20:00. Không giả đồng hồ/timestamp; nếu trễ thì báo người dùng và dời phiên sang mốc sau bằng `term:plan` có lý do.

## Việc tiếp theo (Giai đoạn B, theo prompt mục 3) – bắt đầu ngay, thời gian rất sát

1. `git status`; backup theo mẫu `scripts/source-dataset/backup.cjs` vào `.cache/term-datn-2026/`, kiểm SHA-256; lưu checksum NGUON80 + dữ liệu dùng chung.
2. Viết `scripts/term-datn-2026/context.cjs` (khuôn `scripts/source-dataset/context.cjs`, datasetId riêng, `--dry-run` mặc định, `--apply --project-ref <ref>` khi ghi).
3. Soạn 9 policy → trình người dùng hash/nội dung chính để ghi nhận phê duyệt (approve) → áp dụng; tạo phòng/rubric cho đợt mới.
4. Chạy Giai đoạn C, rồi D đúng như prompt. Không báo hoàn thành nếu còn bước bị chặn.
