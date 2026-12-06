"use strict";
// Bước 8a — NGOẠI LỆ ĐƯỢC NGƯỜI DÙNG DUYỆT ("1 nhé", 06/12/2026): sửa đúng một trường UC21_POLICY.sessionBufferMin 15 → 0
// cho đợt DATN_2026. Lý do: kế hoạch đã duyệt là "mỗi lượt 10 phút + 5 phút nghỉ, tổng 120 phút, kết thúc đúng 22:00";
// bản policy runner đề xuất nhầm sessionBufferMin=15 khiến HĐ 8 SV tràn cửa sổ (UNSAT). Backend không có luồng
// "versioned review" để sửa policy đã phát hành (policy-release.ts: EXISTING_POLICY_REQUIRES_SEPARATE_VERSIONED_REVIEW),
// nên đây là UPDATE trực tiếp một dòng TERM_PARAMETER của DATN_2026, có marker audit (hash trước/sau, lý do), lưu bản
// trước/sau trong .cache. Kiểm: SchedulePolicySchema + ScheduleValidator.policy chấp nhận, và bộ xếp lịch thật trả FEASIBLE
// trong cùng giao dịch (dry-run sẽ rollback toàn bộ).
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { defenseRuntime } = require("./runtime.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), b7 = c0.read("step-07.json"), approved = c0.read("policy-approval.private.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    const hash = c0.dist("defense/policies/policy-release.js", "policyReleaseHash"), Validator = c0.dist("defense/scheduling/schedule.validator.js", "ScheduleValidator");
    const result = await c.once("uc21-amend-session-buffer", { field: "sessionBufferMin", from: 15, to: 0, approval: "Người dùng chọn phương án 1 (06/12/2026)" }, async (tx, db) => {
      await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(2117,21)");
      const term = await tx.thesisTerm.findUnique({ where: { id: termId } }); assert.equal(term.code, c0.TERM_CODE);
      const row = await tx.termParameter.findUnique({ where: { termId_key: { termId, key: "UC21_POLICY" } } }); assert.ok(row);
      const before = JSON.parse(row.value); assert.equal(hash(before), hash(approved.policies.UC21_POLICY), "UC21_POLICY đã khác bản duyệt");
      assert.equal(before.sessionBufferMin, 15);
      const after = shared.SchedulePolicySchema.parse({ ...before, sessionBufferMin: 0 });
      assert.deepEqual(Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k])), ["sessionBufferMin"], "Chỉ được đổi sessionBufferMin");
      assert.ok(new Validator().policy(JSON.stringify(after)), "ScheduleValidator từ chối policy mới");
      assert.equal(await tx.defenseSession.count({ where: { committeeId: { in: b7.committees.map((x) => x.id) } } }), 0, "Đã có lịch; không sửa policy");
      await tx.termParameter.update({ where: { id: row.id }, data: { value: JSON.stringify(after) } });
      const Session = c0.dist("defense/scheduling/schedule.repository.js", "ScheduleSession"), s = defenseRuntime(db, termId, { schedule: new Session(tx) }).schedule;
      const p = await s.propose(uid, termId, b7.committees.map((x) => x.id).join(","));
      assert.equal(p.status, "FEASIBLE", "Sau khi sửa vẫn chưa xếp được: " + (p.reasons || []).join(","));
      const shape = JSON.stringify(p.sessions.map((x) => [x.committeeId.slice(0, 4), x.roomId.slice(0, 4), x.date, x.period, x.startTime, x.termStudentIds.length]));
      // Bộ xếp lịch tham lam có thể tách HĐ sang phòng khác ở lượt cuối; bước 8 sẽ chọn phòng thủ công (1 HĐ/1 phòng, 20:00) và saveBatch kiểm lại.
      console.log("Đề xuất của bộ xếp lịch: " + shape);
      return { termParameterId: row.id, beforeHash: hash(before), afterHash: hash(after), changed: { sessionBufferMin: [15, 0] }, proposal: { status: p.status, exploredNodes: p.exploredNodes, sessions: p.sessions.map((x) => ({ committeeId: x.committeeId, roomId: x.roomId, date: x.date, startTime: x.startTime, students: x.termStudentIds.length })) },
        before, after };
    }, { timeout: 300000, isolationLevel: "ReadCommitted" });
    c0.save("policy-amendment-uc21.private.json", { ...result, approvedBy: "user (chat: \"1 nhé\")", recordedAt: new Date().toISOString(), deviation: "Policy sửa ngoài luồng versioned review (backend chưa có); chỉ trường sessionBufferMin." });
    console.log(JSON.stringify({ ...result, before: undefined, after: undefined }));
  } finally { await c.db.$disconnect(); }
});
