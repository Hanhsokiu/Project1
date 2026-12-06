"use strict";
// Ghi nhận (cục bộ) lời đồng ý rõ ràng của người dùng cho ĐÚNG bản policy đã xem (theo contentHash).
// Không ghi CSDL, không bật cờ. Người duyệt ghi trong policy là tài khoản Khoa của đợt (khoa.demo10).
//   node scripts/term-datn-2026/approve-policy.cjs --proposal-hash <hash> --confirmation-id <id> --confirmed-text "<câu trả lời>"
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { validateDraft } = require("./policy-proposal.cjs");
const arg = (n) => process.argv[process.argv.indexOf(n) + 1];
try {
  assert.ok(process.argv.includes("--proposal-hash") && process.argv.includes("--confirmation-id"));
  const proposal = c0.read("policy-proposal.json"), hash = c0.dist("defense/policies/policy-release.js", "policyReleaseHash");
  const { contentHash, verification, ...body } = proposal; void verification;
  assert.equal(hash(body), contentHash); assert.equal(arg("--proposal-hash"), contentHash, "Mã băm không khớp bản đã trình"); validateDraft(body);
  const file = path.join(c0.outDir, "policy-approval.private.json");
  if (fs.existsSync(file)) { const old = c0.read("policy-approval.private.json"); assert.equal(old.proposalHash, contentHash); console.log("Bản duyệt đã có, giữ nguyên."); process.exit(0); }
  const faculty = c0.read("faculty-report.json"), at = new Date().toISOString();
  const reference = "Người dùng đồng ý 9 policy và lịch bảo vệ 06/12/2026 20:00–22:00 cho đợt DATN_2026 (dữ liệu tổng hợp); docs/term-datn-2026/gap-matrix.md mục 4, 10. Không phải quyết định học vụ thật.";
  const policies = structuredClone(body.policies);
  for (const p of Object.values(policies)) Object.assign(p, { status: "APPROVED", approvedBy: faculty.userId, approvedAt: at });
  for (const t of policies.UC25_POLICY.templates) Object.assign(t, { status: "APPROVED", approval: { by: faculty.userId, at, reference } });
  const parsed = c0.dist("defense/policies/policy-release.js", "PolicySetSchema").parse(policies); assert.equal(hash(parsed), hash(policies));
  const record = { proposalHash: contentHash, confirmationId: arg("--confirmation-id"), confirmedText: process.argv.includes("--confirmed-text") ? arg("--confirmed-text") : "ĐỒNG Ý", origin: "EXPLICIT_USER_APPROVAL_FOR_SYNTHETIC_DATA",
    recordedAt: at, academicDecision: false, releasePurpose: "OFFICIAL", termId: body.termId, actorId: faculty.userId, approvedAt: at, reference, contentHash: hash({ termId: body.termId, policies }), policies };
  c0.save("policy-approval.private.json", record);
  console.log(JSON.stringify({ operation: "LOCAL_APPROVAL_RECORD", proposalHash: contentHash, approvedBundleHash: record.contentHash, recordedAt: at, databaseWrites: 0 }));
} catch (e) { console.error("Approve failed: " + String(e.message).split("\n")[0]); process.exitCode = 1; }
