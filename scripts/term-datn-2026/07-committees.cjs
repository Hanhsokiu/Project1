"use strict";
// Bước 7 (UC19–20 / ACT07): Khoa lập 3 hội đồng (Chủ tịch, Thư ký, 2 Ủy viên; 12 GV chia rời vì 3 phòng song song),
// phân SV ELIGIBLE vào HĐ (cùng bộ môn; GVHD không ngồi HĐ của SV), chốt; phân GVPB (1/SV, cùng hướng, không phải GVHD), chốt.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { defenseRuntime } = require("./runtime.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b6 = c0.read("step-06.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    const L = Object.fromEntries(c0.read("facts.json").lecturers.map((l) => [l.lecturerCode, l]));
    const eligible = b6.results.filter((r) => r.decision === "ELIGIBLE");
    const committees = await c.once("committees-batch", { committees: 3, students: eligible.length }, async (tx, db) => {
      const Session = c0.dist("defense/committees/committee.repository.js", "CommitteeSession"), s = defenseRuntime(db, termId, { committees: new Session(tx) }).committees;
      let w = await s.workspace(uid, termId); assert.deepEqual(w.blockers, []); assert.equal(w.committees.length, 0, "Đợt đã có hội đồng ngoài runner");
      const results = [];
      for (const hd of ["HD1", "HD2", "HD3"]) {
        const students = sc.students.filter((x) => x.committee === hd && !x.stopAtB6), code = `DATN26-${hd.replace("HD", "HĐ")}`;
        const members = sc.committees[hd].map((m, i) => ({ lecturerId: L[m].id, role: i === 0 ? "CHAIR" : i === 1 ? "SECRETARY" : "MEMBER" }));
        assert.ok(students.every((x) => !sc.committees[hd].includes(x.advisorCode)), "Xung đột GVHD–HĐ " + hd);
        w = await s.workspace(uid, termId);
        const created = await s.save(uid, null, shared.CommitteeSaveSchema.parse({ termId, expectedRevision: 0, rosterHash: w.rosterHash, reason: `${c0.TAG} Lập hội đồng ${code}.`, code, name: `Hội đồng ${hd.replace("HD", "")} — Đồ án tốt nghiệp 2026`, departmentId: students[0].departmentId, members }), "datn26-cm-create-" + hd);
        w = await s.workspace(uid, termId); const cm = w.committees.find((r) => r.id === created.id);
        await s.assign(uid, shared.CommitteeAssignSchema.parse({ termId, rosterHash: w.rosterHash, reason: `${c0.TAG} Phân SV cùng bộ môn; GVHD không ngồi HĐ của SV.`, committees: [{ committeeId: created.id, expectedRevision: cm.revision }],
          placements: students.map((x) => { const r = w.candidates.find((k) => k.studentCode === x.studentCode); assert.ok(r?.eligibility, "SV không là ứng viên: " + x.studentCode); return { termStudentId: r.termStudentId, committeeId: created.id, expectedAssignmentRevision: r.assignmentRevision, eligibilityRevision: r.eligibility.revision, evidenceHash: r.eligibility.evidenceHash, advisorHash: r.advisorHash }; }) }), "datn26-cm-assign-" + hd);
        w = await s.workspace(uid, termId); const before = w.committees.find((r) => r.id === created.id);
        await s.finalize(uid, created.id, shared.CommitteeFinalizeSchema.parse({ termId, expectedRevision: before.revision, rosterHash: w.rosterHash, reason: `${c0.TAG} Chốt hội đồng ${code}.` }), "datn26-cm-final-" + hd);
        const { committee: v } = await s.detail(uid, created.id, termId); assert.equal(v.state, "FINALIZED"); assert.deepEqual(v.issues, []);
        results.push({ hd, id: created.id, code, members: members.map((m) => ({ ...m, code: Object.keys(L).find((k) => L[k].id === m.lecturerId) })), students: students.map((x) => x.studentCode) });
      }
      return results;
    }, { timeout: 900000 });
    const reviewers = await c.once("reviewers-batch", { students: eligible.length }, async (tx, db) => {
      const Session = c0.dist("defense/reviewers/reviewer.repository.js", "ReviewerSession"), s = defenseRuntime(db, termId, { reviewers: new Session(tx) }).reviewers;
      const p = await s.propose(uid, termId, eligible.map((r) => r.termStudentId).join(",")); assert.equal(p.status, "FEASIBLE", "Phân GVPB: " + (p.reasons || []).join(","));
      await s.assign(uid, shared.ReviewerAssignSchema.parse({ termId, rosterHash: p.rosterHash, reason: `${c0.TAG} Phân phản biện cùng hướng, không phải GVHD hiện tại/trước đây, trong giới hạn tải.`, placements: p.placements }), "datn26-rv-assign");
      const w = await s.workspace(uid, termId), members = eligible.map((r) => { const v = w.students.find((x) => x.id === r.termStudentId); assert.ok(v?.binding); return v.binding; });
      await s.finalize(uid, shared.ReviewerFinalizeSchema.parse({ termId, rosterHash: w.rosterHash, reason: `${c0.TAG} Chốt phân công phản biện.`, members }), "datn26-rv-final");
      const done = await s.workspace(uid, termId), out = [];
      for (const r of eligible) { const v = done.students.find((x) => x.id === r.termStudentId); assert.equal(v.state, "FINALIZED"); const l = await tx.lecturer.findUnique({ where: { id: v.reviewerIds[0] }, select: { userId: true, lecturerCode: true } }); out.push({ studentCode: r.studentCode, termStudentId: r.termStudentId, committeeId: v.committeeId, reviewerId: v.reviewerIds[0], reviewerCode: l.lecturerCode, reviewerUserId: l.userId }); }
      return out;
    }, { timeout: 900000 });
    for (const r of reviewers) { const s = sc.students.find((x) => x.studentCode === r.studentCode); assert.notEqual(r.reviewerCode, s.advisorCode, "GVPB trùng GVHD"); }
    const out = { step: 7, termId, committees, reviewers, verifiedAt: new Date().toISOString() };
    c0.save("step-07.json", out); console.log(JSON.stringify({ step: 7, committees: committees.map((x) => ({ code: x.code, students: x.students.length })), reviewers: reviewers.length }));
  } finally { await c.db.$disconnect(); }
});
