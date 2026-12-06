"use strict";
// Chụp ảnh giao diện đợt DATN_2026 cho Chương 4 của báo cáo (chỉ XEM trang, không ghi dữ liệu nghiệp vụ).
// Mặc định tự đăng nhập (người dùng đã cho phép ngày 06/12/2026; tắt bằng --no-auto-login). Script tự lấy thông tin đăng nhập từ các tệp
//                *.private.json trong .cache/ của dự án; KHÔNG in, KHÔNG ghi, KHÔNG gửi đi đâu ngoài
//                form đăng nhập của ứng dụng chạy tại 127.0.0.1. Tối đa 2 lần thử mỗi tài khoản (ngưỡng khóa là 5).
//                Tài khoản bắt buộc đổi mật khẩu lần đầu: KHÔNG tự đổi, chỉ ghi nhận rồi bỏ qua.
// --manual     : cho phép người dùng tự đăng nhập trong cửa sổ trình duyệt khi tự đăng nhập không được.
// Kết quả: .cache/term-datn-2026/report-ui/ (PNG khung nhìn, PNG toàn trang, văn bản trang, capture-report.json).
const path = require("node:path"), fs = require("node:fs");
const root = path.resolve(__dirname, "../..");
const BASE = process.env.UI_BASE || "http://127.0.0.1:5183";
const dataDir = path.join(root, ".cache/term-datn-2026");
const out = path.join(dataDir, "report-ui");
fs.mkdirSync(out, { recursive: true });
const AUTO = !process.argv.includes("--no-auto-login"), MANUAL = process.argv.includes("--manual") || !AUTO;
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));

const TERM = read("step-03.json").termId;
const proposalOf = Object.fromEntries(read("step-04.json").results.map((r) => [r.studentCode, r.proposalId]));
const advisorOf = Object.fromEntries(read("scenario.json").students.map((s) => [s.studentCode, s.advisorCode]));
const published = read("step-10-partial.json").published.map((p) => p.studentCode);
const pairs = published.map((c) => ({ student: c, advisor: advisorOf[c], proposal: proposalOf[c] }))
  .sort((a, b) => (b.student === "211202084") - (a.student === "211202084"));
const q = (extra = {}) => "?" + new URLSearchParams({ termId: TERM, ...extra });

// ---------- thông tin đăng nhập (không bao giờ in ra) ----------
function privateFiles(dir, depth = 0, acc = []) {
  if (depth > 3 || !fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && !["backups", "node_modules", "postgres-portable", "pg17-download"].includes(e.name)) privateFiles(p, depth + 1, acc);
    else if (e.isFile() && e.name.endsWith(".private.json") && fs.statSync(p).size < 5e6) acc.push(p);
  }
  return acc;
}
function* walk(o) { if (o && typeof o === "object") { if (!Array.isArray(o)) yield o; for (const v of Object.values(o)) yield* walk(v); } }
const rank = (k) => /^(currentPassword|newPassword|password|matKhau)$/i.test(k) ? 0 : /workflow/i.test(k) ? 1 : /temp|initial|default/i.test(k) ? 3 : /pass|matkhau/i.test(k) ? 2 : 9;
function candidates(username) {
  const files = privateFiles(path.join(root, ".cache"))
    .sort((a, b) => (b.startsWith(dataDir) - a.startsWith(dataDir)) || (fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs));
  const found = [];
  for (const f of files) {
    let json; try { json = JSON.parse(fs.readFileSync(f, "utf8")); } catch { continue; }
    for (const o of walk(json)) {
      const keyed = o[username];
      if (typeof keyed === "string" && keyed && !found.includes(keyed)) found.push(keyed);
      if (keyed && typeof keyed === "object" && !Array.isArray(keyed)) {
        const pk = Object.entries(keyed).filter(([k, v]) => typeof v === "string" && v && rank(k) < 9).sort((a, b) => rank(a[0]) - rank(b[0]))[0];
        if (pk && !found.includes(pk[1])) found.push(pk[1]);
      }
      if (!Object.values(o).some((v) => v === username)) continue;
      const pw = Object.entries(o).filter(([k, v]) => typeof v === "string" && v && rank(k) < 9).sort((a, b) => rank(a[0]) - rank(b[0]))[0];
      if (pw && !found.includes(pw[1])) found.push(pw[1]);
    }
  }
  return found.slice(0, 2);
}

// ---------- trình duyệt ----------
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .animate-spin, .skeleton'), {}, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
}
async function shoot(page, name, url) {
  await page.goto(BASE + url, { waitUntil: "domcontentloaded" });
  await settle(page);
  await page.screenshot({ path: path.join(out, name + ".png") });
  await page.screenshot({ path: path.join(out, name + ".full.png"), fullPage: true });
  fs.writeFileSync(path.join(out, name + ".txt"), (await page.locator("body").innerText().catch(() => "")) + "\n\nURL: " + page.url());
  console.log("  đã chụp", name);
}
async function tryLogin(page, username, secret) {
  await page.goto(BASE + "/login", { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Tên đăng nhập / Mã định danh *" }).fill(username);
  await page.locator('input[type="password"]').fill(secret);
  await page.getByRole("button", { name: "Đăng nhập hệ thống" }).click();
  const r = await Promise.race([
    page.waitForURL((u) => !new URL(u).pathname.startsWith("/login"), { timeout: 40000 }).then(() => "ok"),
    page.getByText("Sai tên đăng nhập hoặc mật khẩu").waitFor({ timeout: 40000 }).then(() => "wrong"),
    page.getByText(/bị khóa/i).first().waitFor({ timeout: 40000 }).then(() => "locked"),
  ]).catch(() => "timeout");
  if (r === "ok" && /change-password/.test(new URL(page.url()).pathname)) return "must-change-password";
  return r;
}
async function login(page, usernames, who) {
  for (const u of usernames) {
    if (!AUTO) break;
    const list = candidates(u);
    if (!list.length) { console.log(`  ${u}: không tìm thấy thông tin đăng nhập cục bộ`); continue; }
    for (const s of list) {
      const r = await tryLogin(page, u, s);
      console.log(`  ${u}: ${r}`);
      if (r === "ok") { await settle(page); return { username: u, mode: "auto" }; }
      if (r !== "wrong") break; // khóa / bắt đổi mật khẩu / quá giờ: dừng tài khoản này
    }
  }
  if (!MANUAL) return null;
  await page.goto(BASE + "/login");
  console.log(`\n>>> Hãy tự ĐĂNG NHẬP: ${who} trong cửa sổ trình duyệt (chờ tối đa 5 phút)…`);
  try {
    await page.waitForURL((u) => !/\/(login|change-password)/.test(new URL(u).pathname), { timeout: 5 * 60000 });
    await settle(page); return { username: usernames[0], mode: "manual" };
  } catch { return null; }
}
async function logout(page) {
  await page.evaluate(async () => {
    const token = sessionStorage.getItem("utc-api-access");
    if (token) await fetch("/api/auth/logout", { method: "POST", headers: { Authorization: "Bearer " + token } });
    sessionStorage.clear();
  }).catch(() => {});
}

async function main() {
  const only = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7);
  const wanted = only ? only.split(",") : ["login", "admin", "khoa", "gv", "sv"];
  const { chromium } = require(path.join(root, "frontend/node_modules/@playwright/test"));
  // Trình duyệt Chromium của Playwright có thể chưa cài: thử lần lượt Chromium, Google Chrome, Microsoft Edge đã có trên máy.
  let browser, lastErr;
  for (const opt of [{}, { channel: "chrome" }, { channel: "msedge" }]) {
    try { browser = await chromium.launch({ headless: !MANUAL, ...opt }); console.log("Trình duyệt:", opt.channel || "chromium (Playwright)"); break; } catch (e) { lastErr = e; }
  }
  if (!browser) throw lastErr;
  const report = { startedAt: new Date().toISOString(), base: BASE, termId: TERM, roles: {} };
  let pair = pairs[0];
  const newPage = async () => (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh" })).newPage();
  const run = async (key, who, usernames, pages) => {
    if (!wanted.includes(key)) return null;
    console.log(`\n[${key}]`);
    const page = await newPage();
    let session = { username: null, mode: "none" };
    if (usernames) { session = await login(page, usernames, who); if (!session) { report.roles[key] = { loggedIn: false }; console.log("  BỎ QUA vai trò", key); await page.context().close(); return null; } }
    const shots = [];
    for (const [name, url] of pages(session)) { try { await shoot(page, name, url); shots.push(name); } catch (e) { console.log("  LỖI chụp", name, e.name); } }
    report.roles[key] = { loggedIn: !!usernames, username: session.username, mode: session.mode, shots };
    if (usernames) await logout(page);
    await page.context().close();
    return session;
  };
  try {
    await run("login", null, null, () => [["4-01-login", "/login"]]);
    await run("admin", "Quản trị viên (admin)", ["admin"], () => [
      ["4-02-admin-accounts", "/admin/accounts"], ["4-03-admin-roles", "/admin/roles"], ["4-04-admin-audit", "/admin/audit-logs"]]);
    await run("khoa", "Giáo vụ Khoa khoa.demo10", ["khoa.demo10"], () => [
      ["4-00-khoa-term", `/terms/${TERM}` + q()], ["4-05-khoa-phases", `/terms/${TERM}/phases` + q()],
      ["4-06-khoa-parameters", `/terms/${TERM}/parameters` + q()], ["4-07-khoa-assignment", "/registration/assignment" + q()],
      ["4-08-khoa-manual", "/registration/manual" + q()], ["4-09-khoa-eligibility", "/defense/eligibility" + q()],
      ["4-10-khoa-reviewers", "/defense/reviewers" + q()], ["4-11-khoa-committees", "/defense/committees" + q()],
      ["4-12-khoa-schedule", "/defense/schedule" + q()], ["4-13-khoa-results", "/defense/results" + q()],
      ["4-13b-khoa-reports", "/defense/reports" + q()]]);
    const advisors = [...new Set(pairs.map((p) => p.advisor))];
    const gv = await run("gv", "Giảng viên " + pair.advisor, advisors, (s) => {
      pair = pairs.find((p) => p.advisor === s.username) || pair;
      return [["4-14-gv-plan", `/guidance/plan/${pair.proposal}` + q()], ["4-14b-gv-task-new", `/guidance/plan/${pair.proposal}/tasks/new` + q()],
        ["4-15-gv-review", "/guidance/review" + q()], ["4-15b-gv-progress", "/guidance/progress" + q()],
        ["4-16-gv-defense-confirm", "/guidance/defense-confirm" + q({ proposalId: pair.proposal })],
        ["4-16b-gv-committee-grading", "/defense/committee-grading" + q()]];
    });
    const students = [pair.student, ...pairs.map((p) => p.student).filter((c) => c !== pair.student)];
    await run("sv", "Sinh viên " + pair.student, students, (s) => {
      const p = pairs.find((x) => x.student === s.username) || pair;
      return [["4-17-sv-registration", "/registration" + q()], ["4-18-sv-result", "/registration/result" + q()],
        ["4-19-sv-proposal", `/topic/proposal/${p.proposal}` + q()],
        ["4-20-sv-final-report", "/guidance/final-report" + q({ proposalId: p.proposal })],
        ["4-20b-sv-defense-results", "/defense/results" + q()]];
    });
    report.pair = gv ? pair : null;
  } finally {
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(out, "capture-report.json"), JSON.stringify(report, null, 2));
    await browser.close();
  }
  console.log("\nXong. Ảnh và capture-report.json ở:", out);
}
main().catch((e) => { console.error("capture-report-ui dừng:", e.name, String(e.message).split("\n")[0]); process.exitCode = 1; });
