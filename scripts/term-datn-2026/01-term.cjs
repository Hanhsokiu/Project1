"use strict";
// Bước 1 (UC07–08 / ACT01): Khoa khoa.demo10 tạo đợt DATN_2026, lập kế hoạch giai đoạn theo đồng hồ thật,
// lưu danh sách 24 SV + 12 GV (quota), mở đăng ký. Người tạo đợt tự có ACADEMIC_TERM_GRANT.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const vn = (s) => new Date(s.replace(" ", "T") + ":00+07:00").toISOString();
// Lịch rút gọn ngày 06/12/2026 (giờ Việt Nam) – gap-matrix mục 10. Các mốc sau sẽ được
// điều chỉnh đúng luồng (savePhases + lý do) khi từng bước xong sớm hơn.
const PLAN = [
  ["REGISTRATION", "Đăng ký nguyện vọng", "2026-12-06 00:30", "2026-12-06 09:00"],
  ["ASSIGNMENT", "Phân công GVHD", "2026-12-06 09:00", "2026-12-06 11:00"],
  ["PROPOSAL", "Đề tài và đề cương", "2026-12-06 11:00", "2026-12-06 14:00"],
  ["PROPOSAL_REVIEW", "Xét duyệt đề cương", "2026-12-06 11:00", "2026-12-06 14:00"],
  ["WEEKLY", "Hướng dẫn và báo cáo tuần", "2026-12-06 14:00", "2026-12-06 16:30"],
  ["FINAL", "Nộp đồ án final", "2026-12-06 16:30", "2026-12-06 18:00"],
  ["DEFENSE", "Tổ chức bảo vệ", "2026-12-06 18:00", "2026-12-07 07:00"],
];
const QUOTA = { DOCTOR: 4, MASTER: 3 };
function termService(db) {
  const Repo = c0.dist("term/repository/term.repository.js", "TermRepository"), V = c0.dist("term/validator/term-transition.validator.js", "TermTransitionValidator"),
    Audit = c0.dist("common/audit/audit.service.js", "AuditService"), S = c0.dist("term/service/term-lifecycle.service.js", "TermLifecycleService");
  return new S(new Repo(db), new V(), new Audit(db));
}
c0.run(async () => {
  const c = await c0.context();
  try {
    const sel = c0.read("selection.json"), uid = c.faculty.userId;
    const term = await c.once("term-create", { code: c0.TERM_CODE, name: c0.TERM_NAME }, async (tx, db) => {
      assert.equal(await tx.thesisTerm.findUnique({ where: { code: c0.TERM_CODE } }), null, "Mã DATN_2026 đã tồn tại – dừng, không ghi đè");
      const created = await termService(db).create({ code: c0.TERM_CODE, name: c0.TERM_NAME, semesterId: sel.semesterId, trainingSystemId: sel.trainingSystemId,
        startDate: vn("2026-12-05 00:00"), endDate: vn("2027-01-31 23:00"), registrationStart: vn("2026-12-06 00:30"), registrationEnd: vn("2026-12-06 09:00") }, uid);
      assert.equal(created.code, c0.TERM_CODE); assert.equal(created.name, c0.TERM_NAME);
      return { id: created.id, code: created.code, name: created.name };
    });
    await c.once("term-plan-v1", { origin: "USER_APPROVED_SAME_DAY_CALENDAR" }, async (tx, db) => {
      const t = await tx.thesisTerm.findUnique({ where: { id: term.id }, include: { phases: true } });
      const phases = PLAN.map(([code, name, s, e]) => ({ ...(t.phases.find((p) => p.code === code) ? { id: t.phases.find((p) => p.code === code).id } : {}), code, name, start: vn(s), end: vn(e), locked: false }));
      await termService(db).savePhases(term.id, phases, uid, `${c0.TAG} Lịch rút gọn trong ngày 06/12/2026 người dùng đã duyệt; phiên bảo vệ 20:00–22:00.`);
      return { phases: phases.map((p) => ({ code: p.code, start: p.start, end: p.end })) };
    });
    const roster = await c.once("roster-v1", { students: sel.students.length, lecturers: sel.lecturers.length }, async (tx, db) => {
      const lecturers = await tx.lecturer.findMany({ where: { id: { in: sel.lecturers.map((l) => l.lecturerId) } }, select: { id: true, academicDegree: true, isActive: true } });
      assert.equal(lecturers.length, 12); assert.ok(lecturers.every((l) => l.isActive && QUOTA[l.academicDegree]));
      const members = lecturers.map((l) => ({ lecturerId: l.id, quota: QUOTA[l.academicDegree] }));
      await termService(db).saveRoster(term.id, { studentIds: sel.students.map((s) => s.studentId), lecturers: members }, uid);
      return { students: sel.students.length, lecturers: members };
    });
    await c.once("registration-open", { targetStatus: "OPEN_REGISTRATION" }, async (tx, db) => {
      const r = await termService(db).transition(term.id, "OPEN_REGISTRATION", uid);
      return { status: r.status };
    });
    const v = await c.db.thesisTerm.findUnique({ where: { id: term.id }, include: { phases: true, _count: { select: { termStudents: true, termLecturers: true } }, pr2bAcademicTermGrantTermId: true } });
    assert.equal(v.status, "OPEN_REGISTRATION"); assert.equal(v._count.termStudents, 24); assert.equal(v._count.termLecturers, 12);
    assert.ok(v.pr2bAcademicTermGrantTermId.some((g) => g.userId === uid && g.allDepartments), "Người tạo đợt phải có grant toàn bộ môn");
    const report = { step: 1, termId: term.id, code: v.code, name: v.name, status: v.status, isLocked: v.isLocked, students: 24, lecturers: 12, quotas: roster.lecturers,
      phases: v.phases.map((p) => ({ code: p.code, start: p.startDate, end: p.endDate })).sort((a, b) => a.start - b.start), grant: "CREATOR_ALL_DEPARTMENTS", verifiedAt: new Date().toISOString() };
    c0.save("step-01.json", report); console.log(JSON.stringify({ ...report, phases: undefined, quotas: undefined }));
  } finally { await c.db.$disconnect(); }
});
