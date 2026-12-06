"use strict";
// Bước 6 (UC18 / ACT06): Khoa xét hồ sơ (xác nhận học vụ thủ công FACULTY_ATTESTATION, chứng cứ tổng hợp),
// quyết định ELIGIBLE / INELIGIBLE (GVHD không đồng ý) / DEFERRED (bảo lưu), rồi chốt.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { defenseRuntime } = require("./runtime.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    const rt = (db) => defenseRuntime(db, termId), results = [];
    for (const s of sc.students) {
      const member = await c.db.termStudent.findUnique({ where: { termId_studentId: { termId, studentId: s.studentId } } }); assert.ok(member);
      const step = (key, fn) => c.once(key + ":" + s.studentCode, { studentCode: s.studentCode }, fn);
      await step("eligibility-review", async (tx, db) => { const e = rt(db).eligibility, v = await e.detail(uid, member.id, termId), term = await tx.thesisTerm.findUnique({ where: { id: termId } });
        return e.reviewDossier(uid, member.id, shared.EligibilityReviewSchema.parse({ termId, expectedRevision: v.revision, evidenceHash: v.evidenceHash, reason: `${c0.TAG} Khoa xét hồ sơ đủ điều kiện bảo vệ; chứng cứ học vụ là dữ liệu tổng hợp.`,
          academic: { source: "DATN2026_ACADEMIC", reference: "Khoa xác nhận thủ công điều kiện học vụ (GPA, tín chỉ) – dữ liệu tổng hợp được người dùng cho phép.", outcome: "PASS", effectiveFrom: new Date().toISOString(), validUntil: term.endDate.toISOString() } }), "datn26-elig-review-" + s.studentCode); });
      const status = s.stopAtB6 || "ELIGIBLE";
      await step("eligibility-decide", async (tx, db) => { const e = rt(db).eligibility, v = await e.detail(uid, member.id, termId);
        if (status === "ELIGIBLE") assert.equal(v.preview, "QUALIFIED", "Vướng điều kiện: " + v.checks.filter((x) => x.state !== "QUALIFIED").map((x) => x.key + ":" + x.state).join(","));
        const reason = status === "ELIGIBLE" ? `${c0.TAG} Đủ điều kiện bảo vệ.` : status === "INELIGIBLE" ? `${c0.TAG} Chưa được duyệt bảo vệ: GVHD không đồng ý (UC17).` : `${c0.TAG} Bảo lưu theo đề nghị của sinh viên (kịch bản minh họa BR-17); chuyển sang đợt sau.`;
        return e.decide(uid, member.id, shared.EligibilityDecisionSchema.parse({ termId, expectedRevision: v.revision, evidenceHash: v.evidenceHash, status, reason }), "datn26-elig-decide-" + s.studentCode); });
      // Backend chỉ cho chốt quyết định ELIGIBLE; INELIGIBLE/DEFERRED dừng ở trạng thái DECIDED (eligibility.service: FACULTY_ELIGIBLE_DECISION_REQUIRED).
      if (status === "ELIGIBLE") await step("eligibility-finalize", async (tx, db) => { const e = rt(db).eligibility, v = await e.detail(uid, member.id, termId);
        return e.finalize(uid, shared.EligibilityFinalizeSchema.parse({ termId, reason: `${c0.TAG} Chốt kết quả xét điều kiện.`, members: [{ termStudentId: member.id, expectedRevision: v.revision, evidenceHash: v.evidenceHash }] }), "datn26-elig-final-" + s.studentCode); });
      const v = await rt(c.db).eligibility.detail(uid, member.id, termId); if (status === "ELIGIBLE") { assert.equal(v.official.state, "FINALIZED"); assert.equal(v.downstream?.decision, status); } else { assert.equal(v.official.state, "DECIDED"); assert.equal(v.official.status, status); }
      results.push({ studentCode: s.studentCode, termStudentId: member.id, decision: status, revision: v.revision, evidenceHash: v.evidenceHash });
    }
    const n = (d) => results.filter((r) => r.decision === d).length;
    const out = { step: 6, termId, eligible: n("ELIGIBLE"), ineligible: n("INELIGIBLE"), deferred: n("DEFERRED"), results, verifiedAt: new Date().toISOString() };
    c0.save("step-06.json", out); console.log(JSON.stringify({ ...out, results: undefined }));
  } finally { await c.db.$disconnect(); }
});
