"use strict";
// Bước 9b (UC23 / ACT09): trong phiên thật 20:00–22:00, mỗi thành viên HĐ (đúng tài khoản Chủ tịch/Thư ký/Ủy viên)
// chấm theo 4 tiêu chí rubric và CHỐT phiếu của mình, không sớm hơn lượt bảo vệ của SV (slot.startAt) và luôn trong cửa sổ
// phiên (UC23 anchor SESSION: schedule.startAt ≤ now < schedule.endAt). Không giả đồng hồ.
//
// Thiết kế một tiến trình, ghi tuần tự: mọi lệnh chấm lấy khóa chung toàn đợt (ccLock), nên chạy song song chỉ làm
// các lệnh chờ nhau tới statement timeout 2 phút. Phần ĐỌC (detail) không khóa nên được đọc trước cho các phiếu kế tiếp
// trong lúc phiếu hiện tại đang ghi. Chốt thẳng (expectedRevision 0 → finalize) vì validator chỉ cần đủ tiêu chí + nhận xét.
// Marker/khóa idempotency giữ nguyên dạng cũ nên phiếu đã chốt trước đó được bỏ qua.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { defenseRuntime } = require("./runtime.cjs");
const crit = (code, low, index, i) => low ? (3 + ((index + i) % 5) / 10).toFixed(1) : (6.0 + ((Number(code.slice(-3)) + index * 3 + i * 7) % 35) / 10).toFixed(1);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PREFETCH = 2;
const retriable = (e) => e?.code === "P2034" || e?.code === "P2028" || ["40001", "57014", "40P01"].includes(e?.meta?.code) || (typeof e?.getResponse === "function" && ["REVISION_CONFLICT"].includes(e.getResponse()?.error?.code));
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b7 = c0.read("step-07.json"), b8 = c0.read("step-08.json"), b9 = c0.read("step-09a.json"), shared = c0.req("@doan/shared");
    const lecturerUser = {};
    for (const cm of b7.committees) for (const m of cm.members) lecturerUser[m.lecturerId] = (await c.db.lecturer.findUnique({ where: { id: m.lecturerId }, select: { userId: true } })).userId;
    const tasks = [];
    for (const row of b9.results) {
      const committee = b7.committees.find((x) => x.id === row.committeeId), session = b8.sessions.find((x) => x.committeeId === row.committeeId), slot = session.slots.find((s) => s.termStudentId === row.termStudentId);
      assert.ok(committee && session && slot, "Thiếu HĐ/phiên/lượt của " + row.studentCode);
      committee.members.forEach((m, index) => tasks.push({ row, committee, session, slot, m, index, userId: lecturerUser[m.lecturerId], s: sc.students.find((x) => x.studentCode === row.studentCode), key: `committee-grade:${row.studentCode}:${m.code}` }));
    }
    tasks.sort((a, b) => Date.parse(a.session.endAt) - Date.parse(b.session.endAt) || Date.parse(a.slot.startAt) - Date.parse(b.slot.startAt) || a.committee.hd.localeCompare(b.committee.hd) || a.row.studentCode.localeCompare(b.row.studentCode) || a.index - b.index);
    const done = (t) => c.db.auditLog.findUnique({ where: { id: c0.markerId(t.key) } }).then((x) => x?.newValue?.result ?? null);
    const readDetail = (t) => defenseRuntime(c.db, termId).committeeGrades.detail(t.userId, t.row.termStudentId, termId, t.row.committeeId);
    const results = new Map();
    const pending = [];
    for (const t of tasks) { const r = await done(t); if (r) results.set(t.key, r); else pending.push(t); }
    console.log(`${c0.nowVN()} còn ${pending.length}/${tasks.length} phiếu cần chốt`);
    const fetched = new Map();
    const prefetch = (t) => { if (!fetched.has(t.key)) { const p = readDetail(t); p.catch(() => {}); fetched.set(t.key, p); } };
    const blocked = [];
    for (let i = 0; i < pending.length; i++) {
      const t = pending[i];
      if (c.apply && Date.now() >= Date.parse(t.session.endAt)) { blocked.push(t.key); console.log(`${c0.nowVN()} BỊ CHẶN (phiên ${t.committee.hd} đã kết thúc ${t.session.endAt}, không chấm ngoài cửa sổ): ${t.key}`); continue; }
      const wait = Date.parse(t.slot.startAt) - Date.now();
      if (wait > 0 && !c.apply) console.log(`(dry-run) sẽ chờ ${Math.round(wait / 60000)} phút tới lượt ${t.row.studentCode}`);
      else if (wait > 0) { console.log(`${c0.nowVN()} chờ lượt ${t.row.studentCode} (${t.slot.startAt})`); await sleep(wait); }
      // Không đọc trước song song với giao dịch ghi: trên pooler giao dịch, đọc xen kẽ làm mất giao dịch ghi (đã thấy marker biến mất).
      let result;
      for (let attempt = 1; ; attempt++) {
        try {
          const v = await (fetched.get(t.key) ?? (prefetch(t), fetched.get(t.key)));
          assert.ok(v.report && v.schedule && v.policy, "Thiếu báo cáo/lịch/policy cho phiếu " + t.key);
          result = await c.once(t.key, { studentCode: t.row.studentCode, role: t.m.role }, async (tx, db) => {
            const now = Date.now(); assert.ok(now >= Date.parse(t.session.startAt) && now < Date.parse(t.session.endAt), `Ngoài cửa sổ phiên thật ${t.session.startAt}–${t.session.endAt}`);
            const saved = await defenseRuntime(db, termId).committeeGrades.command(t.userId, t.row.termStudentId, shared.CommitteeGradeCommandSchema.parse({ termId, committeeId: t.row.committeeId, expectedRevision: v.revision, committeeRevision: v.committeeRevision, committeeEvidenceHash: v.committeeEvidenceHash,
              assignmentRevision: v.assignmentRevision, membershipHash: v.membershipHash, reportVersionId: v.report.id, reportChecksum: v.report.checksum, policyHash: v.policyHash, rubricHash: v.rubricHash, scheduleHash: v.schedule.hash,
              criterionScores: v.policy.rubric.criteria.map((k, ci) => ({ criterionId: k.id, score: crit(t.row.studentCode, t.s.belowThreshold, t.index, ci) })),
              comment: `${c0.TAG} Phiếu chấm hội đồng (${t.m.role}) sinh cho kịch bản; không phải đánh giá thật.` }), `datn26-cg-finalize-${t.row.studentCode}-${t.index}`, "finalize");
            assert.equal(saved.state, "FINALIZED"); await tx.$queryRaw`select 1 as ok`; const ck = await tx.idempotencyRecord.count({ where: { key: `datn26-cg-finalize-${t.row.studentCode}-${t.index}` } }); console.log("probe idem rows in tx:", ck, JSON.stringify(saved));
            return { revision: saved.revision, state: saved.state };
          }, { actorId: t.userId, timeout: 300000 });
          break;
        } catch (e) {
          if (!retriable(e) || attempt >= 4) throw e;
          console.log(`${c0.nowVN()} lỗi tạm (${e.code || e.meta?.code || "REVISION_CONFLICT"}) ở ${t.key}, đọc lại và thử lại lần ${attempt + 1}`);
          fetched.delete(t.key); await sleep(3000 * attempt);
        }
      }
      if (!(await done(t))) { const d2 = await readDetail(t); throw new Error("Marker chưa được ghi bền: " + t.key + " result=" + JSON.stringify(result) + " revisionAfter=" + d2.revision + " stateAfter=" + d2.state + " reportCount=" + JSON.stringify(Object.keys(d2))); }
      fetched.delete(t.key); results.set(t.key, result);
      console.log(`${c0.nowVN()} đã chốt ${i + 1}/${pending.length}: ${t.key} (${t.committee.hd})`);
      if (!c.apply) { console.log("(dry-run) dừng sau phiếu đầu tiên"); break; }
    }
    if (!c.apply) return;
    if (blocked.length) { c0.save("step-09b-blocked.json", { step: "9b", blocked, at: new Date().toISOString() }); console.log(`${c0.nowVN()} Còn ${blocked.length} phiếu bị chặn do hết phiên; không ghi step-09b.json.`); return; }
    const out = b9.results.map((row) => {
      const committee = b7.committees.find((x) => x.id === row.committeeId), session = b8.sessions.find((x) => x.committeeId === row.committeeId);
      return { ...row, slot: session.slots.find((s) => s.termStudentId === row.termStudentId), committeeGrades: committee.members.map((m) => ({ lecturerId: m.lecturerId, code: m.code, userId: lecturerUser[m.lecturerId], role: m.role, ...results.get(`committee-grade:${row.studentCode}:${m.code}`) })) };
    });
    assert.ok(out.every((r) => r.committeeGrades.every((g) => g.revision !== undefined)), "Còn phiếu chưa chốt");
    const final = { step: "9b", termId, students: out.length, gradeSheets: out.reduce((n, r) => n + r.committeeGrades.length, 0), results: out, verifiedAt: new Date().toISOString() };
    c0.save("step-09b.json", final); console.log(JSON.stringify({ ...final, results: undefined }));
  } finally { await c.db.$disconnect(); }
});
