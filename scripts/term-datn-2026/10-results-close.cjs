"use strict";
// Bước 10 (UC24–25 / ACT10): Chủ tịch + Thư ký xác nhận (2 người khác nhau), Khoa chốt và công bố kết quả từng SV;
// xuất 15 biểu mẫu (tải về, đối chiếu SHA-256, UNSIGNED); chuyển đợt COMPLETED rồi khóa đợt.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const c0 = require("./context.cjs"), { termService } = require("./phase.cjs"), { defenseRuntime } = require("./runtime.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b7 = c0.read("step-07.json"), b9a = c0.read("step-09a.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const retriable = (e) => e?.code === "P2034" || e?.code === "P2028" || ["40001", "57014", "40P01"].includes(e?.meta?.code) || (typeof e?.getResponse === "function" && e.getResponse()?.error?.code === "REVISION_CONFLICT");
    const withRetry = async (label, fn) => { for (let attempt = 1; ; attempt++) { try { return await fn(); } catch (e) { if (!retriable(e) || attempt >= 4) throw e; console.log(`${c0.nowVN()} lỗi tạm ở ${label}, thử lại lần ${attempt + 1}`); await sleep(3000 * attempt); } } };
    // Chạy dần: SV nào đủ phiếu của mọi thành viên HĐ (marker committee-grade:*) thì xác nhận → chốt → công bố ngay.
    // Mọi lệnh dùng chung ccLock toàn đợt nên chỉ một tiến trình này ghi kết quả; chờ phiếu bằng cách đọc marker (không khóa).
    const memberUser = {};
    for (const cm of b7.committees) for (const m of cm.members) memberUser[m.lecturerId] = (await c.db.lecturer.findUnique({ where: { id: m.lecturerId }, select: { userId: true } })).userId;
    const gradesOf = async (row) => {
      const cm = b7.committees.find((x) => x.id === row.committeeId), out = [];
      for (const m of cm.members) { const mk = await c.db.auditLog.findUnique({ where: { id: c0.markerId(`committee-grade:${row.studentCode}:${m.code}`) } }); if (!mk) return null; out.push({ lecturerId: m.lecturerId, code: m.code, userId: memberUser[m.lecturerId], role: m.role, ...mk.newValue.result }); }
      return out;
    };
    // Nhường khóa cho bước 9b: chỉ ghi khi 9b không còn phiếu tồn của các lượt đã bắt đầu (tránh chờ khóa chung → timeout).
    const b8 = c0.read("step-08.json"), perStudent = new Map(b9a.results.map((r) => [r.termStudentId, b7.committees.find((x) => x.id === r.committeeId).members.length]));
    const startedSheets = () => { let n = 0; for (const ss of b8.sessions) for (const sl of ss.slots) if (Date.parse(sl.startAt) <= Date.now()) n += perStudent.get(sl.termStudentId) ?? 0; return n; };
    const gradeMarkers = () => c.db.auditLog.count({ where: { action: "DATN_2026_OPERATION", newValue: { path: ["key"], string_starts_with: "committee-grade:" } } });
    const PARTIAL = process.env.DATN_PUBLISH_AVAILABLE === "1"; const yieldToGrading = async () => { if (!c.apply || PARTIAL) return; while ((await gradeMarkers()) < startedSheets()) await sleep(10000); };
    const results = [], waiting = [...b9a.results];
    while (waiting.length) {
      let picked = null, grades = null;
      for (const row of waiting) { grades = await gradesOf(row); if (grades) { picked = row; break; } }
      if (!picked && PARTIAL) { c0.save("step-10-partial.json", { step: "10-partial", published: results, notPublishedStudentCodes: waiting.map((w) => w.studentCode), at: new Date().toISOString() }); console.log(`${c0.nowVN()} Đã công bố ${results.length} SV; chưa công bố ${waiting.length} SV do thiếu phiếu chấm. Không xuất biểu mẫu, không đóng/khóa đợt.`); return; }
      if (!picked) { if (!c.apply) { console.log("(dry-run) chưa có SV nào đủ phiếu"); return; } await sleep(20000); continue; }
      waiting.splice(waiting.indexOf(picked), 1);
      const row = { ...picked, committeeGrades: grades };
      const cmd = (action, actor, key) => withRetry(`${action}:${row.studentCode}`, async () => { await yieldToGrading(); return c.once(`final-result-${key}:${row.studentCode}`, { action }, async (tx, db) => {
        const f = defenseRuntime(db, termId).finalResults, v = await f.detail(uid, row.termStudentId, termId); assert.ok(v.calculation, "Nguồn điểm chưa đủ: " + JSON.stringify(v.blockers));
        return f.command(actor, row.termStudentId, shared.FinalResultCommandSchema.parse({ termId, expectedRevision: v.revision, policyHash: v.policyHash, evidenceHash: v.evidenceHash,
          reason: `${c0.TAG} ${action === "confirm" ? "Xác nhận" : action === "finalize" ? "Chốt" : "Công bố"} kết quả theo công thức UC24; điểm tổng hợp, không phải điểm học vụ thật.` }), `datn26-fr-${key}-${row.studentCode}`, action);
      }, { actorId: actor, timeout: 300000 }); });
      for (const role of ["CHAIR", "SECRETARY"]) await cmd("confirm", row.committeeGrades.find((g) => g.role === role).userId, role);
      await cmd("finalize", uid, "finalize"); await cmd("publish", uid, "publish");
      const v = await withRetry("detail", () => defenseRuntime(c.db, termId).finalResults.detail(uid, row.termStudentId, termId)); assert.equal(v.state, "PUBLISHED");
      results.push({ studentCode: row.studentCode, termStudentId: row.termStudentId, committeeId: row.committeeId, calculation: v.savedCalculation, revision: v.revision });
      console.log(`${c0.nowVN()} Kết quả đã công bố: ${results.length}/${b9a.results.length} ${row.studentCode} → ${v.savedCalculation.finalScore}`);
      if (!c.apply) { console.log("(dry-run) dừng sau SV đầu tiên"); return; }
    }
    const below = results.filter((r) => Number(r.calculation.finalScore) < 5).map((r) => r.studentCode);
    assert.deepEqual(below, sc.students.filter((x) => x.belowThreshold).map((x) => x.studentCode), "SV dưới ngưỡng không đúng kịch bản");
    c0.save("step-10-results.json", { termId, published: results.length, below, results, verifiedAt: new Date().toISOString() });
    const templates = c0.read("policy-approval.private.json").policies.UC25_POLICY.templates, dir = path.join(c0.outDir, "exports"); fs.mkdirSync(dir, { recursive: true });
    const sample = results.find((r) => Number(r.calculation.finalScore) >= 5), exportsOut = [];
    for (const t of templates) {
      const isCommittee = ["XLSX_COMMITTEES", "PDF_COMMITTEE"].includes(t.code), request = shared.ReportPreviewSchema.parse({ filters: { termId, ...(isCommittee ? { committeeId: sample.committeeId } : { termStudentId: sample.termStudentId }) }, templateCode: t.code, templateVersion: t.version, mode: "OFFICIAL" });
      const meta = await c.once("report-export:" + t.code, { templateCode: t.code }, async (tx, db) => { const r = defenseRuntime(db, termId).reports, p = await r.preview(uid, request); assert.ok(p.canExport, "Vướng xuất biểu mẫu: " + p.blockers.join(","));
        return r.export(uid, shared.ReportExportSchema.parse({ ...request, expectedSnapshotHash: p.snapshotHash }), "datn26-export-" + t.code); }, { timeout: 600000 });
      const d = await defenseRuntime(c.db, termId).reports.download(uid, meta.id, "datn26-download-" + t.code), hash = crypto.createHash("sha256").update(d.bytes).digest("hex");
      assert.equal(hash, meta.fileHash); assert.equal(meta.signatureStatus, "UNSIGNED"); assert.equal(meta.status, "GENERATED");
      fs.writeFileSync(path.join(dir, d.filename), d.bytes); exportsOut.push({ templateCode: t.code, exportId: meta.id, filename: d.filename, sha256: hash, sizeBytes: d.bytes.length });
      console.log(`Biểu mẫu: ${exportsOut.length}/${templates.length} ${t.code}`);
    }
    await c.once("term-completed", {}, async (tx, db) => termService(db).transition(termId, "COMPLETED", uid));
    await c.once("term-locked", {}, async (tx, db) => termService(db).lock(termId, true, uid));
    const term = await c.db.thesisTerm.findUnique({ where: { id: termId }, select: { status: true, isLocked: true } }); assert.equal(term.status, "COMPLETED"); assert.equal(term.isLocked, true);
    const out = { step: 10, termId, published: results.length, below, exports: exportsOut, term, verifiedAt: new Date().toISOString() };
    c0.save("step-10.json", out); console.log(JSON.stringify({ ...out, exports: exportsOut.length }));
  } finally { await c.db.$disconnect(); }
});
