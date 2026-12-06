"use strict";
// Bước 9a (UC22 / ACT09): mỗi GVPB (đúng tài khoản được phân) chấm phiếu phản biện: điểm + nhận xét + ưu/nhược + ≥2 câu hỏi,
// lưu nháp rồi chốt. Phải xong trước phiên hội đồng 20:00. SV kịch bản "dưới ngưỡng" nhận điểm phản biện thấp.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { defenseRuntime } = require("./runtime.cjs");
const reviewerScore = (code, low) => low ? "3.5" : (6.5 + (Number(code.slice(-3)) % 25) / 10).toFixed(1);
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b7 = c0.read("step-07.json"), b8 = c0.read("step-08.json"), shared = c0.req("@doan/shared");
    const first = Math.min(...b8.sessions.map((x) => Date.parse(x.startAt)));
    const results = [];
    for (const row of b7.reviewers) {
      const s = sc.students.find((x) => x.studentCode === row.studentCode), score = reviewerScore(row.studentCode, s.belowThreshold);
      await c.once("reviewer-grade:" + row.studentCode, { studentCode: row.studentCode, score }, async (tx, db) => {
        assert.ok(Date.now() < first, "Đã quá giờ bắt đầu phiên bảo vệ; dừng bước 9a để báo cáo.");
        const g = defenseRuntime(db, termId).reviewerGrades;
        for (const action of ["save", "finalize"]) {
          const v = await g.detail(row.reviewerUserId, row.termStudentId, termId); assert.ok(v.assignment && v.report, "Thiếu phân công/báo cáo");
          const body = shared.ReviewerGradeCommandSchema.parse({ termId, expectedRevision: v.revision, assignmentId: v.assignment.assignmentId, assignmentRevision: v.assignment.revision, assignmentEvidenceHash: v.assignment.evidenceHash,
            reportVersionId: v.report.id, reportChecksum: v.report.checksum, policyHash: v.policyHash, rubricHash: v.rubricHash, scheduleHash: v.schedule?.hash || null, totalScore: score, criterionScores: {},
            comment: `${c0.TAG} Phiếu phản biện sinh cho kịch bản; không phải đánh giá thật.`,
            strengths: s.belowThreshold ? `${c0.TAG} Đặt vấn đề rõ ràng.` : `${c0.TAG} Trình bày rõ yêu cầu, giải pháp và luồng nghiệp vụ chính.`,
            weaknesses: s.belowThreshold ? `${c0.TAG} Kết quả thực nghiệm thiếu, nhiều chức năng chưa hoàn thiện, minh chứng kiểm thử yếu.` : `${c0.TAG} Cần bổ sung kiểm thử tình huống biên.`,
            questions: "1. Tiêu chí kiểm thử được chọn như thế nào?\n2. Hệ thống xử lý các tình huống lỗi ra sao?" });
          await g.command(row.reviewerUserId, row.termStudentId, body, `datn26-rg-${action}-${row.studentCode}`, action);
        }
        const v = await g.detail(row.reviewerUserId, row.termStudentId, termId); assert.equal(v.state, "FINALIZED");
        return { revision: v.revision, score: v.score.totalScore };
      }, { actorId: row.reviewerUserId, timeout: 300000 });
      const v = await defenseRuntime(c.db, termId).reviewerGrades.detail(row.reviewerUserId, row.termStudentId, termId); assert.equal(v.state, "FINALIZED");
      results.push({ ...row, reviewerScore: v.score.totalScore, revision: v.revision });
      console.log(`Phản biện đã chốt: ${results.length}/${b7.reviewers.length}`);
    }
    const out = { step: "9a", termId, finalized: results.length, results, verifiedAt: new Date().toISOString() };
    c0.save("step-09a.json", out); console.log(JSON.stringify({ step: "9a", finalized: results.length }));
  } finally { await c.db.$disconnect(); }
});
