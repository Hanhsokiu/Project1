"use strict";
// Bước 5b (UC17 / ACT05): mở giai đoạn FINAL; SV nộp PDF đồ án cuối (kiểm checksum); GVHD nhập điểm hướng dẫn + nhận xét,
// đồng ý cho bảo vệ; 1 SV (kịch bản INELIGIBLE) GVHD KHÔNG đồng ý, có lý do.
const assert = require("node:assert/strict"), crypto = require("node:crypto");
const c0 = require("./context.cjs"), { advance } = require("./phase.cjs"), { defenseRuntime } = require("./runtime.cjs"), { reportPdf } = require("./assets.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b4 = c0.read("step-04.json"), w = c0.read("step-05a.json"), shared = c0.req("@doan/shared");
    assert.ok(Date.now() > Date.parse(w.periods[2].endsAt), "Kỳ báo cáo cuối chưa kết thúc");
    await advance(c, termId, "FINAL", "Ba kỳ báo cáo tuần đã kết thúc và được nhận xét; mở giai đoạn nộp đồ án cuối.");
    const rt = (db) => defenseRuntime(db, termId);
    const results = [];
    for (const s of sc.students) {
      const r = b4.results.find((x) => x.studentCode === s.studentCode), bytes = await reportPdf(s.studentCode, "final", r.title);
      await c.once("final-upload:" + s.studentCode, {}, async (tx, db) => { const f = rt(db).final, v = await f.detail(s.userId, r.proposalId); return f.upload(s.userId, r.proposalId, v.revision, { originalname: `datn26-bao-cao-cuoi-${s.studentCode}.pdf`, mimetype: "application/pdf", size: bytes.length, buffer: bytes }, "datn26-final-pdf-" + s.studentCode); }, { actorId: s.userId });
      await c.once("advisor-summary:" + s.studentCode, { score: s.advisorScore }, async (tx, db) => { const f = rt(db).final, v = await f.detail(s.advisorUserId, r.proposalId); return f.summarize(s.advisorUserId, r.proposalId, shared.AdvisorSummarySchema.parse({ expectedRevision: v.revision, reportVersionId: v.versions[0].id, score: Number(s.advisorScore), criterionScores: {}, comment: `${c0.TAG} Nhận xét và điểm hướng dẫn sinh cho kịch bản; không phải đánh giá thật.` }), "datn26-summary-" + s.studentCode); }, { actorId: s.advisorUserId });
      const reject = s.stopAtB6 === "INELIGIBLE";
      await c.once("advisor-confirm:" + s.studentCode, { status: reject ? "REJECTED" : "CONFIRMED" }, async (tx, db) => { const f = rt(db).final, v = await f.detail(s.advisorUserId, r.proposalId); return f.confirm(s.advisorUserId, r.proposalId, shared.AdvisorConfirmationSchema.parse({ expectedRevision: v.revision, reportVersionId: v.versions[0].id, status: reject ? "REJECTED" : "CONFIRMED",
        reason: reject ? `${c0.TAG} GVHD không đồng ý cho bảo vệ: sản phẩm chưa hoàn thiện các chức năng chính (kịch bản minh họa).` : `${c0.TAG} GVHD đồng ý cho bảo vệ (mô phỏng).` }), "datn26-confirm-" + s.studentCode); }, { actorId: s.advisorUserId });
      const f = rt(c.db).final, v = await f.detail(s.userId, r.proposalId), version = v.versions[0], file = await f.download(s.userId, r.proposalId, version.id);
      assert.equal(crypto.createHash("sha256").update(file.bytes).digest("hex"), version.checksum);
      results.push({ studentCode: s.studentCode, versionId: version.id, checksum: version.checksum, advisorScore: s.advisorScore, advisorDecision: reject ? "REJECTED" : "CONFIRMED" });
    }
    const out = { step: "5b", termId, uploaded: results.length, confirmed: results.filter((x) => x.advisorDecision === "CONFIRMED").length, rejected: results.filter((x) => x.advisorDecision === "REJECTED").map((x) => x.studentCode), results, verifiedAt: new Date().toISOString() };
    c0.save("step-05b.json", out); console.log(JSON.stringify({ ...out, results: undefined }));
  } finally { await c.db.$disconnect(); }
});
