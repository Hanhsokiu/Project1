"use strict";
// Ngữ cảnh runner đợt DATN_2026 (khuôn scripts/source-dataset/context.cjs, tách riêng hoàn toàn).
// - Mặc định --dry-run: mỗi thao tác chưa làm được thực thi trong giao dịch rồi HOÀN TÁC,
//   sau đó dừng script (vì các bước sau phụ thuộc kết quả đã ghi).
// - Ghi thật chỉ khi có:  --apply --project-ref <ref>  (ref phải khớp backend/.env) và backup < 24 giờ.
// - Mỗi thao tác là once(key): idempotent bằng marker AUDIT_LOG (id suy ra từ datasetId + key).
// - Không in chuỗi kết nối, mật khẩu, token.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, "../..");
const outDir = path.join(root, ".cache/term-datn-2026");
const { environment, targetInfo } = require(path.join(root, "scripts/source-dataset/preflight.cjs"));
const DATASET_ID = "DATN_2026-WORKFLOW-v1";
const TERM_CODE = "DATN_2026", TERM_NAME = "Đồ án tốt nghiệp 2026";
const NGUON80_ID = "57e978c3-8870-4755-a20c-bd898304543a";
const TAG = "[DỮ LIỆU TỔNG HỢP DATN_2026]";
const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const req = (name) => require(path.join(root, "backend/node_modules", name));
const dist = (file, name) => require(path.join(root, "backend/dist", file))[name];
const read = (file) => JSON.parse(fs.readFileSync(path.join(outDir, file), "utf8"));
const exists = (file) => fs.existsSync(path.join(outDir, file));
const save = (file, data) => fs.writeFileSync(path.join(outDir, file), JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
const markerId = (key) => {
  const hex = sha(`${DATASET_ID}:op:${key}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const adapter = (tx) => new Proxy(tx, { get: (obj, key) => key === "$transaction" ? async (cb) => cb(tx) : typeof obj[key] === "function" ? obj[key].bind(obj) : obj[key] });
class DryRunStop extends Error { constructor(key, result) { super("DRY_RUN_STOP:" + key); this.key = key; this.result = result; } }
class Rollback extends Error { constructor(result) { super("ROLLBACK"); this.result = result; } }

function mode() {
  const target = targetInfo(environment());
  const apply = process.argv.includes("--apply");
  if (apply) {
    const i = process.argv.indexOf("--project-ref");
    assert.ok(i >= 0 && process.argv[i + 1] === target.projectRef, "Ghi thật cần --project-ref khớp đúng project trong backend/.env");
  }
  return { target, apply };
}
function verifiedBackup(projectRef) {
  const b = read("backup-manifest.json");
  assert.equal(b.projectRef, projectRef, "Backup khác project");
  assert.ok(Date.now() - Date.parse(b.createdAt) < 86400000, "Backup quá 24 giờ, chạy lại backup.cjs");
  for (const t of Object.values(b.tables)) {
    const file = path.join(root, b.dir, t.file);
    assert.equal(sha(fs.readFileSync(file)), t.sha256, "Tệp backup bị thay đổi: " + t.file);
  }
  return b;
}
function prisma(target) {
  return new (req("@prisma/client").PrismaClient)({ datasources: { db: { url: target.url } }, log: [] });
}

async function context({ requireFaculty = true } = {}) {
  const { target, apply } = mode();
  verifiedBackup(target.projectRef);
  req("reflect-metadata");
  const db = prisma(target);
  let faculty = null;
  if (requireFaculty) {
    faculty = read("faculty-report.json");
    const op = await db.userAccount.findUnique({ where: { id: faculty.userId }, select: { status: true, userRoles: { select: { role: { select: { name: true } } } } } });
    assert.ok(op?.status === "ACTIVE" && op.userRoles.some((r) => r.role.name === "FACULTY"), "Tài khoản Khoa của đợt phải ACTIVE");
  }
  const log = [];
  /** Thao tác idempotent. actorId: người ghi marker (mặc định tài khoản Khoa của đợt). */
  async function once(key, details, operation, options = {}) {
    const timeout = options.timeout ?? 120000, isolationLevel = options.isolationLevel ?? "Serializable";
    const actorId = options.actorId ?? faculty?.userId;
    assert.ok(actorId, "Thiếu người thực hiện cho marker");
    const id = markerId(key);
    const found = await db.auditLog.findUnique({ where: { id } });
    if (found) { assert.equal(found.newValue?.datasetId, DATASET_ID); return found.newValue.result; }
    const started = Date.now();
    try {
      const result = await db.$transaction(async (tx) => {
        const again = await tx.auditLog.findUnique({ where: { id } });
        if (again) return again.newValue.result;
        const value = await operation(tx, adapter(tx));
        const json = value === undefined ? null : JSON.parse(JSON.stringify(value));
        await tx.auditLog.create({ data: { id, userId: actorId, action: "DATN_2026_OPERATION", resource: "term-datn-2026", resourceId: DATASET_ID,
          newValue: { datasetId: DATASET_ID, key, origin: "USER_AUTHORIZED_SYNTHETIC_WORKFLOW", details, result: json } } });
        if (!apply) throw new Rollback(json);
        return json;
      }, { timeout, isolationLevel, maxWait: 15000 });
      log.push({ key, ms: Date.now() - started });
      return result;
    } catch (e) {
      if (e instanceof Rollback) throw new DryRunStop(key, e.result);
      throw e;
    }
  }
  return { db, faculty, target, apply, once, log };
}

async function run(main) {
  try { await main(); }
  catch (e) {
    if (e instanceof DryRunStop) {
      console.log(JSON.stringify({ operation: "DRY_RUN", wouldApply: e.key, rolledBack: true, preview: JSON.stringify(e.result ?? null).slice(0, 600) }));
      return;
    }
    console.error("DATN_2026 runner stopped. Credentials suppressed. Code=" + (e.code || e.errorCode || "CHECK_FAILED") + " Type=" + (e.name || "Error"));
    if (e.code === "ERR_ASSERTION" || !e.code) console.error(String(e.message).split("\n").slice(0, 3).join(" | "));
    if (typeof e.getResponse === "function") console.error(JSON.stringify(e.getResponse()));
    if (e.meta) console.error("meta: " + JSON.stringify({ code: e.meta.code, message: String(e.meta.message || e.meta.cause || "").replace(/postgres(ql)?:\/\/\S+/gi, "[url]").slice(0, 300) }));
    const frame = String(e.stack || "").split("\n").find((l) => l.includes("term-datn-2026"));
    if (frame) console.error(frame.trim());
    process.exitCode = 1;
  }
}
const nowVN = () => new Date(Date.now() + 7 * 3600000).toISOString().replace("T", " ").slice(0, 19) + " (VN)";
module.exports = { root, outDir, DATASET_ID, TERM_CODE, TERM_NAME, NGUON80_ID, TAG, sha, req, dist, read, exists, save, markerId, adapter, mode, verifiedBackup, prisma, context, run, nowVN };
