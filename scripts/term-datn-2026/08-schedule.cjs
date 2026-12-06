"use strict";
// Bước 8 (UC21 / ACT08): mở giai đoạn DEFENSE sớm (savePhases có lý do: các bước xét/hội đồng/phản biện đã xong),
// chuyển đợt DEFENDING, đề xuất lịch bằng bộ xếp lịch thật, kiểm tra 3 phòng song song 20:00–22:00 ngày 06/12,
// chốt và công bố. Giữ giao thức của ScheduleRepository: ReadCommitted + khóa tư vấn toàn cục (2117,21).
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { advance, termService } = require("./phase.cjs"), { defenseRuntime } = require("./runtime.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), b7 = c0.read("step-07.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    await advance(c, termId, "DEFENSE", "Đã chốt xét điều kiện, hội đồng và phản biện; mở giai đoạn bảo vệ sớm để chấm phản biện trước phiên 20:00 (kế hoạch người dùng duyệt).");
    await c.once("term-defending", {}, async (tx, db) => {
      const term = await tx.thesisTerm.findUnique({ where: { id: termId }, include: { phases: true } }), p = term.phases.find((x) => x.code === "DEFENSE"), now = new Date();
      assert.ok(now >= p.startDate && now < p.endDate, "Chưa ở trong giai đoạn DEFENSE");
      if (term.status !== "DEFENDING") await termService(db).transition(termId, "DEFENDING", uid);
      return { status: "DEFENDING" };
    });
    const sessions = await c.once("schedules-batch", { committees: b7.committees.length }, async (tx, db) => {
      await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(2117,21)");
      const Session = c0.dist("defense/scheduling/schedule.repository.js", "ScheduleSession"), s = defenseRuntime(db, termId, { schedule: new Session(tx) }).schedule;
      const w = await s.workspace(uid, termId); assert.deepEqual(w.blockers, []); assert.equal(w.schedules.length, 0, "Đợt đã có lịch ngoài runner");
      const p = await s.propose(uid, termId, b7.committees.map((x) => x.id).join(",")); assert.equal(p.status, "FEASIBLE", "Xếp lịch: " + (p.reasons || []).join(","));
      // Bộ xếp lịch tham lam có thể tách lượt cuối của HĐ sang phòng khác. Khoa chọn phòng thủ công: mỗi HĐ một phòng riêng,
      // bắt đầu 20:00, toàn bộ SV của HĐ; giữ nguyên dữ liệu ràng buộc (binding) của đề xuất. saveBatch kiểm lại bằng engine thật.
      const rooms = c0.read("policy-approval.private.json").policies.UC21_POLICY.roomAccess.map((r) => r.roomId);
      const bodies = b7.committees.map((cm, i) => {
        const parts = p.sessions.filter((x) => x.committeeId === cm.id); assert.ok(parts.length, "Đề xuất thiếu HĐ " + cm.code);
        const ids = parts.flatMap((x) => x.termStudentIds); assert.equal(ids.length, cm.students.length, "Số SV của " + cm.code);
        return { ...parts[0], roomId: rooms[i], date: "2026-12-06", period: "AFTERNOON", startTime: "20:00", termStudentIds: ids, reason: `${c0.TAG} ${cm.code}: phòng riêng, 20:00–22:00, khung giờ người dùng đã duyệt.` };
      });
      assert.equal(new Set(bodies.map((x) => x.roomId)).size, 3, "Cần 3 phòng khác nhau");
      const created = await s.saveBatch(uid, shared.ScheduleBatchSchema.parse({ termId, rosterHash: w.rosterHash, reason: `${c0.TAG} Lịch bảo vệ 06/12/2026 20:00–22:00, 3 phòng song song.`,
        sessions: bodies.map((body) => ({ id: null, body })) }), "datn26-schedules-create");
      const ids = created.sessions.map((r) => r.id);
      for (const action of ["finalize", "publish"]) { const f = await s.workspace(uid, termId);
        await s.transition(uid, shared.ScheduleCommandSchema.parse({ termId, rosterHash: f.rosterHash, reason: `${c0.TAG} ${action === "finalize" ? "Chốt" : "Công bố"} lịch bảo vệ.`, members: ids.map((id) => { const v = f.schedules.find((r) => r.id === id); assert.ok(v); return { id, expectedRevision: v.revision, evidenceHash: v.evidenceHash }; }) }), "datn26-schedules-" + action, action); }
      const f = await s.workspace(uid, termId);
      return ids.map((id) => { const v = f.schedules.find((r) => r.id === id); assert.ok(v.downstream?.publishedAt); assert.deepEqual(v.issues, []); return v.downstream; });
    }, { timeout: 900000, isolationLevel: "ReadCommitted" });
    const students = sessions.reduce((n, x) => n + x.slots.length, 0);
    assert.equal(students, b7.reviewers.length);
    const out = { step: 8, termId, sessions, students, verifiedAt: new Date().toISOString() };
    c0.save("step-08.json", out);
    console.log(JSON.stringify({ step: 8, students, sessions: sessions.map((x) => ({ committeeId: x.committeeId, roomId: x.roomId, startAt: x.startAt, endAt: x.endAt, slots: x.slots.length })) }));
  } finally { await c.db.$disconnect(); }
});
