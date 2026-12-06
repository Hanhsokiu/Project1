"use strict";
// Bước 3 (UC10 / ACT03): Khoa đóng đăng ký, mở giai đoạn phân công, duyệt quota (hệ số ThS 0,75; TS/PGS/GS 1),
// chạy phương án tự động (vòng NV theo GPA, trượt cả 3 -> tải thấp nhất), điều chỉnh thủ công 1 SV có lý do,
// công bố (email vào EMAIL_OUTBOX) và chốt.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { termService, advance } = require("./phase.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), uid = c.faculty.userId;
    const facts = c0.read("facts.json"), L = Object.fromEntries(facts.lecturers.map((l) => [l.id, l.lecturerCode]));
    await c.once("registration-close", { targetStatus: "CLOSED_REGISTRATION" }, async (tx, db) => ({ status: (await termService(db).transition(termId, "CLOSED_REGISTRATION", uid)).status }));
    await advance(c, termId, "ASSIGNMENT", "24/24 SV đã nộp đăng ký; đóng đăng ký sớm và mở phân công theo lịch rút gọn trong ngày.");
    const Repo = c0.dist("term/repository/term.repository.js", "TermRepository"), Audit = c0.dist("common/audit/audit.service.js", "AuditService"), Quota = c0.dist("term/service/quota.service.js", "QuotaService");
    const quota = await c.once("quota-approved", { factors: { MASTER: 0.75, DOCTOR: 1, ASSOCIATE_PROFESSOR: 1, PROFESSOR: 1 } }, async (tx, db) => {
      const t = await tx.thesisTerm.findUnique({ where: { id: termId }, include: { termLecturers: { include: { lecturer: true } } } }), s = new Quota(new Repo(db), new Audit(db));
      const preview = await s.preview(termId, { revision: t.quotaPolicy?.revision || 0, settings: { basis: "SUBMITTED", defaultLimit: 4, factors: { MASTER: 0.75, DOCTOR: 1, ASSOCIATE_PROFESSOR: 1, PROFESSOR: 1 } },
        limits: t.termLecturers.map((m) => ({ lecturerId: m.lecturerId, maxQuota: m.quota })) }, uid);
      const approved = await s.approve(termId, { revision: preview.revision, members: preview.members.map((m) => ({ lecturerId: m.lecturerId, quota: sc.quotas[L[m.lecturerId]] || 0,
        reason: `${c0.TAG} Chỉ tiêu theo nhu cầu nguyện vọng đã nộp và hệ số học vị (ThS 0,75; TS/PGS/GS 1).` })) }, uid);
      return { revision: approved.revision, status: approved.status, members: approved.members?.map((m) => ({ code: L[m.lecturerId], quota: m.quota, coefficient: m.coefficient, suggestedQuota: m.suggestedQuota })) };
    });
    const AR = c0.dist("registration/repository/assignment.repository.js", "AssignmentRepository"), AS = c0.dist("registration/service/assignment-plan.service.js", "AssignmentPlanService"), Window = c0.dist("term/service/term-window.service.js", "TermWindowService");
    const svc = (db) => new AS(new AR(db), new Window(new Repo(db)));
    const draft = await c.once("assignment-draft", {}, async (tx, db) => {
      const s = svc(db), cur = await s.view(termId, uid, true), options = { mode: "all", confirmed: true, revision: cur.plan?.revision || 0 };
      const p = await s.preview(termId, options);
      const regs = await tx.registration.findMany({ where: { termId }, select: { id: true, student: { select: { studentCode: true } } } });
      const code = Object.fromEntries(regs.map((r) => [r.id, r.student.studentCode]));
      const got = p.results.map((r) => ({ studentCode: code[r.registrationId], advisor: L[r.assignedLecturerId], preference: r.preference, reason: r.reason }));
      for (const s0 of sc.students) {
        const g = got.find((x) => x.studentCode === s0.studentCode);
        if (s0.manualAdjust) assert.equal(g.advisor, "gv.nguyen.thu.huong", "SV trượt cả 3 phải về GV tải thấp nhất");
        else { assert.equal(g.advisor, s0.advisorCode, "Kết quả khác kịch bản: " + s0.studentCode); assert.equal(g.preference, { NV1: 1, NV2: 2, NV3: 3 }[s0.mode]); }
      }
      const saved = await s.save(termId, { ...options, inputHash: p.inputHash }, uid);
      return { revision: saved.plan.revision, results: got };
    });
    const manual = sc.students.find((s) => s.manualAdjust);
    await c.once("assignment-manual:" + manual.studentCode, { from: "gv.nguyen.thu.huong", to: manual.advisorCode }, async (tx, db) => {
      const s = svc(db), v = await s.view(termId, uid, true);
      const r = await s.adjust(termId, { studentId: manual.studentId, lecturerId: manual.advisorId, revision: v.plan.revision,
        reason: `${c0.TAG} SV trượt cả 3 NV được hệ thống xếp GV tải thấp nhất; Khoa điều chỉnh về GV cùng hướng còn chỉ tiêu để cân đối hội đồng bảo vệ (GVHD không ngồi HĐ của SV).` }, uid);
      return { revision: r.plan.revision };
    });
    await c.once("assignment-publish", {}, async (tx, db) => { const s = svc(db), v = await s.view(termId, uid, true); return { plan: (await s.publish(termId, v.plan.revision, uid)).plan }; });
    await c.once("assignment-finalize", {}, async (tx, db) => { const s = svc(db), v = await s.view(termId, uid, true); return { plan: (await s.finalize(termId, v.plan.revision, uid)).plan }; });
    const v = await svc(c.db).view(termId, uid, true);
    assert.equal(v.plan.status, "FINALIZED"); assert.equal(v.assignments.length, 24); assert.equal(v.violations.length, 0);
    for (const s0 of sc.students) assert.equal(v.assignments.find((a) => a.studentId === s0.studentId)?.lecturerId, s0.advisorId, "Phân công cuối khác kịch bản: " + s0.studentCode);
    const outbox = await c.db.emailOutbox.count({ where: { createdAt: { gte: new Date(Date.now() - 6 * 3600000) }, OR: [{ subject: { contains: "phân công", mode: "insensitive" } }, { templateKey: { contains: "ASSIGN" } }] } }).catch(() => null);
    const term = await c.db.thesisTerm.findUnique({ where: { id: termId }, select: { status: true } });
    const report = { step: 3, termId, termStatus: term.status, plan: { status: v.plan.status, revision: v.plan.revision }, quota, assigned: v.assignments.length, violations: v.violations,
      byPreference: draft.results.reduce((m, r) => ((m[r.reason] = (m[r.reason] || 0) + 1), m), {}), manualAdjustment: manual.studentCode, emailOutboxRecent: outbox, verifiedAt: new Date().toISOString() };
    c0.save("step-03.json", report); console.log(JSON.stringify({ ...report, quota: undefined }));
  } finally { await c.db.$disconnect(); }
});
