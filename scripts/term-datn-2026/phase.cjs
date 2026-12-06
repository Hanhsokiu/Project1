"use strict";
// Chuyển giai đoạn theo đồng hồ thật bằng TermLifecycleService.savePhases (quyền term:plan, có lý do, audit SAVE_TERM_PHASES).
// Chỉ rút ngắn giai đoạn đang rời đi và mở giai đoạn đích tại thời điểm hiện tại; các giai đoạn sau giữ mốc đã duyệt
// nếu còn ở tương lai, nếu không thì dời theo.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const ORDER = ["REGISTRATION", "ASSIGNMENT", "PROPOSAL", "WEEKLY", "FINAL", "DEFENSE"];
function termService(db) {
  const Repo = c0.dist("term/repository/term.repository.js", "TermRepository"), V = c0.dist("term/validator/term-transition.validator.js", "TermTransitionValidator"),
    Audit = c0.dist("common/audit/audit.service.js", "AuditService"), S = c0.dist("term/service/term-lifecycle.service.js", "TermLifecycleService");
  return new S(new Repo(db), new V(), new Audit(db));
}
/** overrides: {CODE: {start?, end?}} ISO, áp dụng sau khi mở giai đoạn đích. */
function planFor(term, active, now, overrides = {}) {
  const index = ORDER.indexOf(active); assert.ok(index > 0);
  const boundary = new Date(+now - 1000).toISOString();
  const phases = term.phases.map((p) => ({ id: p.id, code: p.code, name: p.phaseName, start: p.startDate.toISOString(), end: p.endDate.toISOString(), locked: p.isLocked }));
  const get = (code) => phases.find((p) => p.code === code);
  const prev = get(ORDER[index - 1]), cur = get(active);
  assert.ok(Date.parse(prev.start) < Date.parse(boundary), "Giai đoạn trước chưa bắt đầu");
  if (Date.parse(cur.start) > Date.parse(boundary)) { prev.end = boundary; cur.start = boundary; }
  if (active === "PROPOSAL") { const r = get("PROPOSAL_REVIEW"); if (r && Date.parse(r.start) > Date.parse(boundary)) r.start = boundary; }
  // TERM_002: xét duyệt đề cương phải kết thúc trước khi hướng dẫn bắt đầu → đóng xét duyệt cùng mốc (mọi đề cương đã duyệt xong).
  if (active === "WEEKLY") { const r = get("PROPOSAL_REVIEW"); if (r && Date.parse(r.end) > Date.parse(cur.start)) r.end = cur.start; }
  for (const [code, o] of Object.entries(overrides)) Object.assign(get(code), o);
  return phases;
}
async function advance(c, termId, active, reason, overrides = {}, key = "phase:" + active) {
  return c.once(key, { active, reason }, async (tx, db) => {
    const term = await tx.thesisTerm.findUnique({ where: { id: termId }, include: { phases: true } });
    const phases = planFor(term, active, new Date(), overrides);
    await termService(db).savePhases(termId, phases, c.faculty.userId, `${c0.TAG} ${reason}`);
    return { active, phases: phases.map((p) => ({ code: p.code, start: p.start, end: p.end })) };
  });
}
module.exports = { termService, planFor, advance, ORDER };
