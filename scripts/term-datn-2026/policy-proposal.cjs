"use strict";
// Soạn 9 policy UC17–UC25 cho DATN_2026 (KHÔNG ghi CSDL). Khuôn: bản NGUON80 đã APPROVED đọc ở facts.json,
// thay bằng giá trị riêng của đợt mới (gap-matrix mục 4 + mục 10). Kiểm hợp đồng bằng PolicySetSchema (chỉ được
// thiếu thông tin duyệt). Ghi .cache/term-datn-2026/policy-proposal.json kèm contentHash để người dùng duyệt.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const VERSION = "DATN_2026-SYNTHETIC-v1";
const REFERENCE = "Cấu hình cho đợt DATN_2026 (dữ liệu tổng hợp) theo kế hoạch người dùng đã duyệt ngày 06/12/2026; không phải quyết định học vụ hoặc điểm thật.";
const DATE = "2026-12-06";
function build(termId, phases, departmentIds) {
  const facts = c0.read("facts.json"), base = structuredClone(facts.policies), shared = c0.req("@doan/shared");
  const phase = (code) => phases.find((p) => p.code === code);
  const defense = phase("DEFENSE"); assert.ok(defense);
  const dStart = new Date(defense.start).toISOString(), dEnd = new Date(defense.end).toISOString();
  const meta = { version: VERSION, status: "DRAFT", approvedBy: null, approvedAt: null }, ref = { ...meta, reference: REFERENCE };
  const r2 = { mode: "HALF_UP", decimalPlaces: 2 }, r1 = { mode: "HALF_UP", decimalPlaces: 1 };
  const rooms = [1, 2, 3].map((i) => ({ id: c0.markerId("room:" + i), code: `DATN26-P${i}`, name: `Phòng bảo vệ DATN 2026 — ${i} (mô phỏng)`, capacity: 40, location: "Phòng mô phỏng cho dữ liệu tổng hợp; không xác nhận địa điểm thật" }));
  const criteria = [["Nội dung và phân tích", "0.30"], ["Thiết kế và triển khai", "0.30"], ["Kiểm thử và kết quả", "0.20"], ["Trình bày và trả lời câu hỏi", "0.20"]]
    .map(([name, weight], i) => ({ id: c0.markerId("rubric:" + i), name, description: "Tiêu chí chấm hội đồng của đợt DATN_2026 (dữ liệu tổng hợp).", minScore: "0", maxScore: "10", step: "0.1", weight, required: true }));
  const templates = base.UC25_POLICY.templates.map((t) => ({ ...t, version: VERSION, name: t.name.replace(/^\[[^\]]*\]\s*/, "[TỔNG HỢP DATN 2026] "), owner: "Khoa — đợt Đồ án tốt nghiệp 2026 (tổng hợp)",
    status: "DRAFT", approval: null, effectiveFrom: dStart, effectiveUntil: dEnd, institution: { school: "ĐỢT DATN_2026 — DỮ LIỆU TỔNG HỢP", faculty: "Khoa quản lý đợt Đồ án tốt nghiệp 2026" } }));
  const policies = {
    UC17_POLICY: { ...meta, scoreStep: 0.1, maxPdfBytes: 20 * 1024 * 1024, replacementAfterDecision: "BLOCK", rubric: null },
    UC18_POLICY: { ...meta, phaseCode: "FINAL", progressRule: "ALL_ACTIVE_TASKS_PASSED", academicSources: [{ key: "DATN2026_ACADEMIC", label: "Điều kiện học vụ tổng hợp — Khoa xác nhận thủ công", mode: "FACULTY_ATTESTATION" }] },
    UC19_POLICY: { ...ref, phaseCode: "FINAL", chairCount: 1, secretaryCount: 1, distinctOfficers: true, allowEmptyFinalization: false, memberScope: "TERM_ROSTER", studentScope: "SAME_DEPARTMENT", allowedTitleIds: null, maxCommitteesPerLecturer: 3, maxStudentsPerCommittee: 8, maxStudentsPerLecturer: 24 },
    UC20_POLICY: { ...ref, phaseCode: "FINAL", reviewersPerStudent: 1, maxReviewsPerLecturer: 10, maxTotalStudentDuties: 40, totalLoadRule: "ADVISOR_PLUS_COMMITTEE_PLUS_REVIEW", departmentRule: "CROSS_DEPARTMENT", allowedTitleIds: null, expertiseRule: "REQUIRED_AREA_MATCH", committeeMembership: "ALLOW", formerAdvisorRule: "FORBID" },
    // Hệ thống chỉ có hai buổi MORNING/AFTERNOON. Phiên thật 20:00–22:00 khai ở AFTERNOON; MORNING để 5 phút
    // (ngắn hơn một lượt 10 phút) nên không xếp được lượt nào.
    UC21_POLICY: { ...ref, phaseCode: "DEFENSE", timezone: "Asia/Ho_Chi_Minh", allowedDates: [DATE], periods: { MORNING: { start: "19:40", end: "19:45", breaks: [] }, AFTERNOON: { start: "20:00", end: "22:00", breaks: [] } },
      durationMin: 10, bufferMin: 5, sessionBufferMin: 15, startStepMin: 5, maxStudentsPerSession: 8, minRoomCapacity: 30, roomAccess: rooms.map((r) => ({ roomId: r.id, departmentIds })),
      reviewerAttendance: "NOT_REQUIRED", nameRule: "LAST_TOKEN_MIDDLE_THEN_FAMILY", compoundFamilyNames: [], manualOrderAllowed: false, studentVisibility: true, lecturerVisibility: true, advisorCanView: true,
      publishNotBefore: new Date(DATE + "T00:00:00+07:00").toISOString(), crossTermConflicts: "ALL_TERMS", legacyRule: "BLOCK_SHARED_RESOURCES_UNTIL_RECONCILED" },
    UC22_POLICY: { ...ref, phaseCode: "DEFENSE", scoreStep: "0.1", draftAllowed: true, requiredFeedback: ["comment", "strengths", "weaknesses", "questions"], minimumQuestions: 2, sourceChange: "BLOCK", afterFinalize: "IMMUTABLE", studentRelease: "WITHHELD", schedule: { required: true, requirePublished: true, window: null }, rubric: null },
    UC23_POLICY: { ...ref, effectiveFrom: dStart, effectiveUntil: dEnd, effectiveScope: "GRADING_WINDOW", phaseCode: "DEFENSE", gradingRoles: ["CHAIR", "SECRETARY", "MEMBER"], draftAllowed: true, commentRequired: true, sourceChange: "BLOCK", afterFinalize: "IMMUTABLE", studentRelease: "WITHHELD",
      schedule: { required: true, requirePublished: true, anchor: "SESSION" }, defenseEvidence: "NOT_REQUIRED", rubric: { version: VERSION, calculation: "WEIGHTED_NORMALIZED_10", missingOptional: "BLOCK", rounding: r2, totalStep: "0.01", criteria } },
    UC24_POLICY: { ...ref, formula: "WEIGHTED_SUM", advisorSource: "UC17_OFFICIAL_SUMMARY", components: [{ source: "ADVISOR_UC17", weight: "0.20" }, { source: "REVIEWER", weight: "0.20" }, { source: "COMMITTEE", weight: "0.60" }],
      reviewerAggregate: { mode: "MEAN", rounding: r2 }, committeeAggregate: { mode: "MEAN", rounding: r2 }, finalRounding: r1, finalStep: "0.1", storageDecimalPlaces: 1, passRule: { minimumFinal: "5", minimumComponents: [] }, classifications: [],
      confirmation: { scope: "STUDENT", rule: "ONE_PER_ROLE", roles: ["CHAIR", "SECRETARY"], distinctActors: true, reasonRequired: true }, separation: { finalizerNotConfirmer: true, publisherNotFinalizer: false },
      finalizeWindow: { phaseCode: "DEFENSE", notBefore: dStart, before: dEnd }, publication: { phaseCode: "DEFENSE", notBefore: dStart, before: dEnd, studentFinal: true, studentComponents: true }, sourceChange: "BLOCK", afterFinalize: "IMMUTABLE", sourceLock: "PRESERVE_PRODUCER_LOCKS" },
    UC25_POLICY: { ...ref, memberResults: "EXPLICIT_RESULT_PERMISSION", statisticsRelease: "PUBLISHED_ONLY", incompleteDraft: true, retentionDays: 365, distribution: [], templates, signature: "UNSIGNED_ONLY" },
  };
  // Giữ đúng khóa con như bản NGUON80 đã được runtime chấp nhận.
  for (const k of Object.keys(policies)) {
    const extra = Object.keys(policies[k]).filter((x) => !(x in base[k])), missing = Object.keys(base[k]).filter((x) => !(x in policies[k]));
    assert.deepEqual([extra, missing], [[], []], "Khác cấu trúc policy NGUON80 ở " + k);
  }
  void shared;
  return { kind: "DATN_2026_POLICY_PROPOSAL", termId, purpose: "SYNTHETIC_WORKFLOW_ON_SHARED_DATABASE", approval: null, defenseSession: `${DATE} 20:00–22:00 (Asia/Ho_Chi_Minh)`,
    rooms, rubricCatalog: criteria.map(({ id, name, description, maxScore, weight }) => ({ id, termId, name, description, maxScore, weight })), policies };
}
function validateDraft(draft) {
  const PolicySetSchema = c0.dist("defense/policies/policy-release.js", "PolicySetSchema");
  const result = PolicySetSchema.safeParse(draft.policies);
  assert.equal(result.success, false, "Bản nháp chưa duyệt không được qua hợp đồng runtime");
  const errors = result.error.issues.filter((i) => !(["status", "approvedBy", "approvedAt"].includes(i.path[1]) || (i.path[0] === "UC25_POLICY" && i.message === "Template approval/format missing")));
  assert.deepEqual(errors.map((i) => ({ path: i.path, message: i.message })), []);
  return { runtimeAccepted: false, contentContractValid: true, approvalMissing: true };
}
async function main() {
  const { target } = c0.mode(), db = c0.prisma(target);
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json");
    const term = await db.thesisTerm.findUnique({ where: { id: termId }, include: { phases: true } });
    const phases = term.phases.map((p) => ({ code: p.code, start: p.startDate, end: p.endDate }));
    const departmentIds = [...new Set(Object.values(sc.areas).map((a) => a.departmentId))].sort();
    const proposal = build(termId, phases, departmentIds);
    const verification = validateDraft(proposal), hash = c0.dist("defense/policies/policy-release.js", "policyReleaseHash")(proposal);
    c0.save("policy-proposal.json", { ...proposal, contentHash: hash, verification });
    console.log(JSON.stringify({ operation: "LOCAL_PREPARATION_ONLY", termId, contentHash: hash, policies: 9, rooms: 3, criteria: 4, templates: proposal.policies.UC25_POLICY.templates.length, ...verification }));
  } finally { await db.$disconnect(); }
}
module.exports = { build, validateDraft, VERSION, REFERENCE };
if (require.main === module) main().catch((e) => { console.error("Policy proposal failed: " + (e.code || "") + " " + String(e.message).split("\n")[0]); process.exitCode = 1; });
