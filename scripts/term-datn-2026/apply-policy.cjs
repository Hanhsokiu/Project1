"use strict";
// Phát hành 9 policy đã được người dùng duyệt cho DATN_2026: tạo 3 phòng + 4 tiêu chí rubric của đợt,
// chạy preparePolicyRelease (preflight của backend) và chỉ INSERT khi INSERT_ONLY (không UPSERT đè).
const assert = require("node:assert/strict");
const c0 = require("./context.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const draft = c0.read("policy-proposal.json"), approved = c0.read("policy-approval.private.json"), { termId } = c0.read("step-01.json");
    const hash = c0.dist("defense/policies/policy-release.js", "policyReleaseHash"), prepare = c0.dist("defense/policies/policy-release.js", "preparePolicyRelease");
    const { contentHash, verification, ...body } = draft; void verification;
    assert.equal(hash(body), contentHash); assert.equal(contentHash, approved.proposalHash); assert.equal(approved.termId, termId); assert.equal(approved.actorId, c.faculty.userId);
    assert.equal(hash({ termId, policies: approved.policies }), approved.contentHash);
    const expected = structuredClone(draft.policies);
    for (const p of Object.values(expected)) Object.assign(p, { status: "APPROVED", approvedBy: approved.actorId, approvedAt: approved.approvedAt });
    for (const t of expected.UC25_POLICY.templates) Object.assign(t, { status: "APPROVED", approval: { by: approved.actorId, at: approved.approvedAt, reference: approved.reference } });
    assert.equal(hash(expected), hash(approved.policies), "Duyệt chỉ được đổi thông tin duyệt");
    await c.once("policy-approval", { origin: approved.origin, confirmationId: approved.confirmationId }, async () => ({ status: "APPROVED", id: approved.confirmationId, actorId: approved.actorId, approvedAt: approved.approvedAt, reference: approved.reference, termId, contentHash: approved.contentHash, purpose: approved.releasePurpose, proposalHash: contentHash, academicDecision: false }));
    const report = await c.once("policy-release", { approvedBundleHash: approved.contentHash }, async (tx) => {
      const term = await tx.thesisTerm.findUnique({ where: { id: termId }, include: { phases: true } }); assert.equal(term.code, c0.TERM_CODE);
      const grant = await tx.academicTermGrant.findUnique({ where: { userId_termId: { userId: c.faculty.userId, termId } }, include: { pr2bGrantDepartmentGrantId: true } });
      const user = await tx.userAccount.findUnique({ where: { id: c.faculty.userId }, include: { userRoles: { include: { role: true } } } });
      const departmentIds = draft.policies.UC21_POLICY.roomAccess[0].departmentIds;
      for (const room of draft.rooms) { assert.equal(await tx.room.findFirst({ where: { OR: [{ id: room.id }, { code: room.code }] } }), null, "Phòng đã tồn tại ngoài lần phát hành này"); await tx.room.create({ data: room }); }
      for (const cr of draft.rubricCatalog) { assert.equal(await tx.rubricCriteria.findUnique({ where: { id: cr.id } }), null, "Tiêu chí đã tồn tại"); await tx.rubricCriteria.create({ data: cr }); }
      const marker = await tx.auditLog.findUnique({ where: { id: c0.markerId("policy-approval") } }); assert.equal(marker?.newValue?.datasetId, c0.DATASET_ID);
      const facts = { term: { id: termId, code: term.code, status: term.status, departmentIds, purpose: approved.releasePurpose, phases: term.phases.map((p) => ({ code: p.code, startAt: p.startDate.toISOString(), endAt: p.endDate.toISOString() })) },
        actor: { id: user.id, active: user.status === "ACTIVE", faculty: user.userRoles.some((r) => r.role.name === "FACULTY"), termGrant: !!grant, departmentIds: grant?.allDepartments ? departmentIds : grant?.pr2bGrantDepartmentGrantId.map((d) => d.departmentId) || [] },
        approval: marker.newValue.result, existing: await tx.termParameter.findMany({ where: { termId }, select: { key: true, value: true } }),
        rubric: (await tx.rubricCriteria.findMany({ where: { termId } })).map((r) => ({ ...r, maxScore: String(r.maxScore), weight: String(r.weight) })),
        rooms: await tx.room.findMany({ where: { id: { in: draft.rooms.map((r) => r.id) } }, select: { id: true, capacity: true } }), isolation: null };
      const plan = prepare(approved.policies, facts); c0.save("policy-release-preflight.json", plan);
      assert.ok(plan.ready, "Phát hành bị chặn: " + plan.blockers.join(", ")); assert.equal(plan.action, "INSERT_ONLY");
      await tx.termParameter.createMany({ data: plan.rows.map((r) => ({ ...r, description: "Người dùng duyệt cấu hình cho đợt DATN_2026 (dữ liệu tổng hợp); không phải quyết định học vụ thật." })) });
      return { termId, contentHash: plan.contentHash, policies: plan.rows.length, rooms: draft.rooms.length, rubricCriteria: draft.rubricCatalog.length, academicDecision: false };
    });
    const rows = await c.db.termParameter.findMany({ where: { termId, key: { in: Object.keys(approved.policies) } } }); assert.equal(rows.length, 9);
    for (const row of rows) assert.equal(hash(JSON.parse(row.value)), hash(approved.policies[row.key]));
    c0.save("policy-release-report.json", { ...report, verifiedAt: new Date().toISOString() }); console.log(JSON.stringify(report));
  } finally { await c.db.$disconnect(); }
});
