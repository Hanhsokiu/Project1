"use strict";
// Chuẩn bị: tạo tài khoản Khoa khoa.demo10 qua AccountService (người thực hiện: admin), mustChangePassword=true.
// Mật khẩu khởi tạo chỉ lưu ở .cache/term-datn-2026/khoa-demo10.private.json (không commit, không in ra).
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const USERNAME = "khoa.demo10";
c0.run(async () => {
  const c = await c0.context({ requireFaculty: false });
  try {
    const admin = await c.db.userAccount.findUnique({ where: { username: "admin" }, include: { userRoles: { include: { role: true } } } });
    assert.ok(admin?.status === "ACTIVE" && admin.userRoles.some((r) => r.role.name === "ADMIN"), "Cần tài khoản admin ACTIVE");
    const existing = await c.db.userAccount.findUnique({ where: { username: USERNAME }, select: { id: true } });
    const credFile = path.join(c0.outDir, "khoa-demo10.private.json");
    let cred = fs.existsSync(credFile) ? JSON.parse(fs.readFileSync(credFile, "utf8")) : null;
    if (!cred) {
      assert.ok(!existing, "Tài khoản khoa.demo10 đã tồn tại nhưng không có tệp mật khẩu của runner; không ghi đè");
      cred = { username: USERNAME, initialPassword: crypto.randomBytes(15).toString("base64url") + "!aA1", mustChangePassword: true };
      if (c.apply) fs.writeFileSync(credFile, JSON.stringify(cred, null, 2) + "\n", { mode: 0o600 });
    }
    const AccountService = c0.dist("auth/service/account.service.js", "AccountService");
    const Repo = c0.dist("auth/repository/user-account.repository.js", "UserAccountRepository");
    const result = await c.once("faculty-account:" + USERNAME, { role: "FACULTY", createdBy: "admin", mustChangePassword: true }, async (tx, db) => {
      assert.equal(await tx.userAccount.findUnique({ where: { username: USERNAME } }), null, "Username đã tồn tại ngoài runner");
      const user = await new AccountService(new Repo(db)).create({ username: USERNAME, name: "Khoa — đợt Đồ án tốt nghiệp 2026 (tổng hợp)", password: cred.initialPassword, roles: ["FACULTY"] }, admin.id);
      return { userId: user.id, username: USERNAME };
    }, { actorId: admin.id, timeout: 120000 });
    const saved = await c.db.userAccount.findUnique({ where: { id: result.userId }, include: { userRoles: { include: { role: true } } } });
    assert.deepEqual(saved.userRoles.map((r) => r.role.name), ["FACULTY"]);
    assert.ok(saved.mustChangePassword && saved.status === "ACTIVE");
    assert.ok(await c0.req("bcryptjs").compare(cred.initialPassword, saved.passwordHash), "Mật khẩu khởi tạo không khớp");
    const report = { operation: "APPLIED", username: USERNAME, userId: saved.id, role: "FACULTY", mustChangePassword: true, createdBy: "admin", verifiedAt: new Date().toISOString() };
    c0.save("faculty-report.json", report);
    console.log(JSON.stringify(report));
  } finally { await c.db.$disconnect(); }
});
