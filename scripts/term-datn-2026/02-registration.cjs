"use strict";
// Bước 2 (UC09 / ACT02): SV đổi mật khẩu mặc định (AuthService.changePassword) + cập nhật email/SĐT tổng hợp,
// chọn 1 hướng + 3 NV khác nhau, lưu nháp, vài SV sửa thứ tự NV rồi nộp. Người thực hiện: chính tài khoản SV.
// Mật khẩu mới chỉ lưu ở .cache/term-datn-2026/student-passwords.private.json.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), assert = require("node:assert/strict");
const c0 = require("./context.cjs");
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json");
    const Audit = c0.dist("common/audit/audit.service.js", "AuditService"), UserRepo = c0.dist("auth/repository/user-account.repository.js", "UserAccountRepository"), Auth = c0.dist("auth/service/auth.service.js", "AuthService");
    const TermRepo = c0.dist("term/repository/term.repository.js", "TermRepository"), Window = c0.dist("term/service/term-window.service.js", "TermWindowService");
    const RegRepo = c0.dist("registration/repository/registration.repository.js", "RegistrationRepository"), Registration = c0.dist("registration/service/registration.service.js", "RegistrationService");
    const { RegistrationWriteSchema } = require(path.join(c0.root, "backend/dist/registration/dto/registration.dto.js"));
    const reg = (db) => new Registration(new RegRepo(db), new TermRepo(db), new Window(new TermRepo(db)));
    const auth = (db) => new Auth(new UserRepo(db), new (c0.req("@nestjs/jwt").JwtService)(), new (c0.req("@nestjs/config").ConfigService)(), new Audit(db));
    const pwFile = path.join(c0.outDir, "student-passwords.private.json");
    const pw = fs.existsSync(pwFile) ? JSON.parse(fs.readFileSync(pwFile, "utf8")) : { note: "Mật khẩu mới của 24 SV đợt DATN_2026; mật khẩu khởi tạo (= mã SV) trong bàn giao NGUON80 không còn hiệu lực với các SV này.", students: [] };
    const L = Object.fromEntries(c0.read("facts.json").lecturers.map((l) => [l.lecturerCode, l.id]));
    const results = [];
    for (const [i, s] of sc.students.entries()) {
      const user = await c.db.userAccount.findUnique({ where: { id: s.userId }, select: { mustChangePassword: true } });
      let entry = pw.students.find((x) => x.username === s.studentCode);
      if (!entry) {
        entry = user.mustChangePassword
          ? { username: s.studentCode, password: crypto.randomBytes(9).toString("base64url") + "!aA1", changedByRunner: true }
          : { username: s.studentCode, password: null, changedByRunner: false, note: "SV đã tự đổi mật khẩu trước đợt này; runner không đổi." };
        pw.students.push(entry);
        if (c.apply) fs.writeFileSync(pwFile, JSON.stringify(pw, null, 2) + "\n", { mode: 0o600 });
      }
      const contact = { name: s.fullName, email: `${s.studentCode}@datn2026.example.invalid`, phone: "09" + String(10000000 + i * 137).padStart(8, "0") };
      await c.once("onboarding:" + s.studentCode, { contactOrigin: "GENERATED_NOT_REAL_CONTACT", passwordChange: entry.changedByRunner ? "AUTH_SERVICE_CHANGE_PASSWORD" : "ALREADY_CHANGED_BY_STUDENT" }, async (tx, db) => {
        if (entry.changedByRunner) await auth(db).changePassword(s.userId, s.studentCode, entry.password);
        await auth(db).updateProfile(s.userId, contact);
        return { userId: s.userId, passwordChanged: entry.changedByRunner, emailDomain: "example.invalid" };
      }, { actorId: s.userId });
      const body = (prefs, note) => RegistrationWriteSchema.parse({ directionId: s.directionId, preferences: prefs.map((code, k) => ({ lecturerId: L[code], preferenceOrder: k + 1 })), note });
      const finalBody = body(s.preferences, `${c0.TAG} Nguyện vọng sinh cho kịch bản kiểm tra; không phải lựa chọn thật của sinh viên.`);
      if (s.reorderBeforeSubmit) {
        const swapped = [s.preferences[1], s.preferences[0], s.preferences[2]];
        await c.once("registration-draft-a:" + s.studentCode, { note: "nháp ban đầu, thứ tự NV khác" }, async (tx, db) => reg(db).save(termId, s.userId, body(swapped, `${c0.TAG} Nháp lần 1.`), false), { actorId: s.userId });
      }
      await c.once("registration-draft:" + s.studentCode, { note: s.reorderBeforeSubmit ? "sửa thứ tự NV trước khi nộp" : "lưu nháp" }, async (tx, db) => reg(db).save(termId, s.userId, finalBody, false), { actorId: s.userId });
      const out = await c.once("registration-submit:" + s.studentCode, {}, async (tx, db) => reg(db).save(termId, s.userId, finalBody, true), { actorId: s.userId });
      results.push({ studentCode: s.studentCode, registrationId: out.id, status: out.status, reordered: s.reorderBeforeSubmit, passwordChanged: entry.changedByRunner });
    }
    const rows = await c.db.registration.findMany({ where: { termId }, include: { preferences: true } });
    assert.equal(rows.length, 24); assert.ok(rows.every((r) => r.status === "SUBMITTED" && r.preferences.length === 3));
    const users = await c.db.userAccount.findMany({ where: { id: { in: sc.students.map((s) => s.userId) } }, select: { mustChangePassword: true, email: true, phone: true } });
    assert.ok(users.every((u) => !u.mustChangePassword && u.email && u.phone));
    const report = { step: 2, termId, submitted: 24, reordered: results.filter((r) => r.reordered).length, passwordChangedByRunner: results.filter((r) => r.passwordChanged).length, alreadyChanged: results.filter((r) => !r.passwordChanged).map((r) => r.studentCode), results, verifiedAt: new Date().toISOString() };
    c0.save("step-02.json", report); console.log(JSON.stringify({ ...report, results: undefined }));
  } finally { await c.db.$disconnect(); }
});
