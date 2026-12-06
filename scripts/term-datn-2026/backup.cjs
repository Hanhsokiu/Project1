"use strict";
// Sao lưu CHỈ ĐỌC toàn bộ dữ liệu schema public cho đợt DATN_2026.
// Máy không có pg_dump, nên dùng Prisma client của backend: một giao dịch
// REPEATABLE READ READ ONLY chụp mọi bảng public (kể cả _prisma_migrations) ra
// JSON nén gzip, kèm SHA-256 từng tệp và mã băm từng dòng (theo khóa chính) để
// so sánh trước/sau ở Giai đoạn D. Không in chuỗi kết nối hay bí mật.
//   node scripts/term-datn-2026/backup.cjs
const fs = require("node:fs"), path = require("node:path"), zlib = require("node:zlib"), crypto = require("node:crypto");
const root = path.resolve(__dirname, "../..");
const { environment, targetInfo } = require(path.join(root, "scripts/source-dataset/preflight.cjs"));
const outDir = path.join(root, ".cache/term-datn-2026");
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

async function snapshot(label = "backup") {
  const env = environment(), target = targetInfo(env);
  const { PrismaClient } = require(path.join(root, "backend/node_modules/@prisma/client"));
  const db = new PrismaClient({ datasources: { db: { url: target.url } }, log: [] });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(outDir, "backups", `${label}-${stamp}`);
  fs.mkdirSync(dir, { recursive: true });
  const tables = {}, rowHashes = {};
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '600000ms'");
      const ro = await tx.$queryRawUnsafe("SELECT current_setting('transaction_read_only') AS ro");
      if (ro[0]?.ro !== "on") throw Error("READ_ONLY_REQUIRED");
      const names = (await tx.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).map((t) => t.tablename);
      for (const name of names) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw Error("UNEXPECTED_TABLE_NAME");
        const pk = await tx.$queryRawUnsafe(
          `SELECT a.attname AS col FROM pg_index i JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=ANY(i.indkey)
           WHERE i.indrelid='public."${name}"'::regclass AND i.indisprimary ORDER BY a.attnum`);
        const rows = await tx.$queryRawUnsafe(`SELECT row_to_json(t)::text AS j FROM public."${name}" t`);
        const keyCols = pk.map((p) => p.col);
        const hashes = {};
        const json = rows.map((r) => r.j).sort();
        for (const text of json) {
          const row = JSON.parse(text);
          const key = keyCols.length ? keyCols.map((c) => String(row[c])).join("|") : "row:" + sha(text);
          hashes[key] = sha(text);
        }
        const body = zlib.gzipSync(Buffer.from("[" + json.join(",\n") + "]", "utf8"));
        const file = path.join(dir, `${name}.json.gz`);
        fs.writeFileSync(file, body, { mode: 0o600 });
        tables[name] = { rows: json.length, primaryKey: keyCols, file: path.basename(file), sha256: sha(body), bytes: body.length };
        rowHashes[name] = hashes;
      }
    }, { timeout: 900000, maxWait: 20000 });
  } finally { await db.$disconnect(); }
  for (const name of ["USER_ACCOUNT", "STUDENT", "LECTURER", "THESIS_TERM", "_prisma_migrations"])
    if (!tables[name]) throw Error("BACKUP_MISSING_TABLE");
  // Đọc lại từng tệp để xác nhận SHA-256 và giải nén được.
  for (const [name, t] of Object.entries(tables)) {
    const body = fs.readFileSync(path.join(dir, t.file));
    if (sha(body) !== t.sha256 || JSON.parse(zlib.gunzipSync(body).toString("utf8")).length !== t.rows) throw Error("BACKUP_VERIFY_FAILED:" + name);
  }
  const hashFile = path.join(dir, "row-hashes.json.gz");
  fs.writeFileSync(hashFile, zlib.gzipSync(JSON.stringify(rowHashes)), { mode: 0o600 });
  const manifest = {
    projectRef: target.projectRef, createdAt: new Date().toISOString(), label,
    method: "PRISMA_READ_ONLY_REPEATABLE_READ_JSON (pg_dump not available on this machine)",
    scope: "public schema data incl. _prisma_migrations; schema = repository migrations; no storage bytes/auth schema",
    dir: path.relative(root, dir).replaceAll("\\", "/"), tables, rowHashes: { file: "row-hashes.json.gz", sha256: sha(fs.readFileSync(hashFile)) },
    totalRows: Object.values(tables).reduce((a, t) => a + t.rows, 0),
    filesVerified: true, restoreActuallyTested: false, containsPasswordHashes: true, commitAllowed: false, supabaseWrites: 0,
  };
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  return { dir, manifest, rowHashes };
}

async function main() {
  const label = process.argv.includes("--after") ? "after" : "backup";
  const { manifest } = await snapshot(label);
  if (label === "backup") fs.writeFileSync(path.join(outDir, "backup-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", { mode: 0o600 });
  console.log(JSON.stringify({ label, projectRef: manifest.projectRef, dir: manifest.dir, tables: Object.keys(manifest.tables).length, totalRows: manifest.totalRows, filesVerified: true, supabaseWrites: 0 }));
}
module.exports = { snapshot, sha };
if (require.main === module) main().catch((e) => { console.error("Backup failed; credentials suppressed. Code=" + (e.code || e.message)); process.exitCode = 1; });
