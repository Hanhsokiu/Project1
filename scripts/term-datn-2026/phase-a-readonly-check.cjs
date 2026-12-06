"use strict";
// Giai đoạn A – kiểm tra CHỈ ĐỌC trên Supabase cho đợt DATN_2026.
// - Mở một transaction READ ONLY, không ghi bất kỳ bảng nào.
// - Không in/không lưu chuỗi kết nối, mật khẩu, hash mật khẩu, token hay nội dung policy.
// - Kết quả đầy đủ ghi vào .cache/term-datn-2026/phase-a-check.json (thư mục .cache không commit);
//   màn hình chỉ in bản tóm tắt.
// Chạy từ thư mục gốc repo:  node scripts/term-datn-2026/phase-a-readonly-check.cjs
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../..");
const { environment, targetInfo } = require(path.join(root, "scripts/source-dataset/preflight.cjs"));

const NEW_CODE = "DATN_2026";
const OLD_SIMILAR_CODE = "DATN-2026";
const NGUON80_ID = "57e978c3-8870-4755-a20c-bd898304543a";
const outDir = path.join(root, ".cache/term-datn-2026");

async function section(name, report, fn) {
  try { report[name] = await fn(); }
  catch (e) { report[name] = { error: e.code || e.errorCode || e.name || "CHECK_FAILED" }; }
}

async function main() {
  const env = environment(), target = targetInfo(env);
  const { PrismaClient } = require(path.join(root, "backend/node_modules/@prisma/client"));
  const db = new PrismaClient({ datasources: { db: { url: target.url } }, log: [] });
  const controller = JSON.parse(fs.readFileSync(
    path.join(root, "backend/prisma/deployment/integration-rbac/CONTROLLER-PERMISSIONS.json"), "utf8"));
  const report = { operation: "READ_ONLY", observedAt: new Date().toISOString(), projectRef: target.projectRef };
  try {
    await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '60000ms'");
      const ro = await tx.$queryRawUnsafe("SELECT current_setting('transaction_read_only') AS ro, current_user AS db_role");
      if (ro[0]?.ro !== "on") throw Object.assign(Error("READ_ONLY_REQUIRED"), { code: "READ_ONLY_REQUIRED" });
      report.dbRole = ro[0].db_role;

      // 0. Mã đợt
      await section("termCodes", report, async () => {
        const terms = await tx.thesisTerm.findMany({ select: { id: true, code: true, name: true, status: true, isLocked: true, trainingSystemId: true, semesterId: true, startDate: true, endDate: true } });
        return {
          newCodeExists: terms.some((t) => t.code === NEW_CODE),
          similarCodeExists: terms.some((t) => t.code === OLD_SIMILAR_CODE),
          nguon80: terms.find((t) => t.id === NGUON80_ID) || null,
          allTerms: terms.map((t) => ({ id: t.id, code: t.code, name: t.name, status: t.status, isLocked: t.isLocked, trainingSystemId: t.trainingSystemId, semesterId: t.semesterId, startDate: t.startDate, endDate: t.endDate })),
        };
      });

      // Migration đã áp dụng
      await section("migrations", report, async () => {
        const rows = await tx.$queryRawUnsafe('SELECT migration_name, finished_at IS NOT NULL AS done, rolled_back_at IS NOT NULL AS rolled FROM public."_prisma_migrations" ORDER BY migration_name');
        const folders = fs.readdirSync(path.join(root, "backend/prisma/migrations")).filter((n) => fs.existsSync(path.join(root, "backend/prisma/migrations", n, "migration.sql")));
        return { applied: rows.filter((r) => r.done && !r.rolled).length, pending: folders.filter((n) => !rows.some((r) => r.migration_name === n && r.done && !r.rolled)) };
      });

      // Policy hiện có của NGUON80 (chỉ trạng thái, không lấy nội dung)
      await section("nguon80Policies", report, async () => {
        const rows = await tx.termParameter.findMany({ where: { termId: NGUON80_ID, key: { in: Array.from({ length: 9 }, (_, i) => `UC${i + 17}_POLICY`) } }, select: { key: true, value: true } });
        return rows.map((p) => { let s; try { s = JSON.parse(p.value)?.status; } catch { s = "UNPARSEABLE"; } return { key: p.key, status: s }; });
      });

      // 4a. RBAC: permission mà endpoint B1–B10 yêu cầu ↔ role đang giữ
      await section("rbac", report, async () => {
        // Bảng kê CONTROLLER-PERMISSIONS.json thiếu review-group/proposal-review/proposal-version (Bước 4),
        // nên quét thêm @RequirePermission('resource','action') trong mọi *.controller.ts.
        const scanned = [];
        const walk = (dir) => { for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
          const p = path.join(dir, n.name);
          if (n.isDirectory()) walk(p);
          else if (n.name.endsWith(".controller.ts")) for (const m of fs.readFileSync(p, "utf8").matchAll(/RequirePermission\(\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']\s*\)/g))
            scanned.push({ permission: `${m[1]}:${m[2]}`, phase: "SOURCE:" + path.relative(path.join(root, "backend/src"), p).replace(/\\/g, "/") });
        } };
        walk(path.join(root, "backend/src"));
        controller.entries.push(...scanned);
        const needed = [...new Set(controller.entries.map((e) => e.permission))].sort();
        const links = await tx.rolePermission.findMany({ select: { role: { select: { name: true } }, permission: { select: { resource: true, action: true } } } });
        const byPerm = {};
        for (const l of links) (byPerm[`${l.permission.resource}:${l.permission.action}`] ||= []).push(l.role.name);
        const existingPerms = new Set((await tx.permission.findMany({ select: { resource: true, action: true } })).map((p) => `${p.resource}:${p.action}`));
        const roles = await tx.role.findMany({ select: { name: true, userRoles: { select: { user: { select: { status: true } } } } } });
        return {
          roleAccounts: Object.fromEntries(roles.map((r) => [r.name, { total: r.userRoles.length, active: r.userRoles.filter((u) => u.user.status === "ACTIVE").length }])),
          permissions: needed.map((p) => ({ permission: p, existsInPermissionTable: existingPerms.has(p), roles: (byPerm[p] || []).sort(), phases: [...new Set(controller.entries.filter((e) => e.permission === p).map((e) => e.phase))] })),
          heldByNoBusinessRole: needed.filter((p) => !(byPerm[p] || []).some((r) => r !== "ADMIN")),
        };
      });

      // 4c. Grant đợt/bộ môn hiện có của tài khoản FACULTY
      await section("facultyGrants", report, async () => {
        const fac = await tx.userAccount.findMany({ where: { userRoles: { some: { role: { name: "FACULTY" } } } }, select: { id: true, username: true, status: true } });
        const grants = await tx.academicTermGrant.findMany({ where: { userId: { in: fac.map((f) => f.id) } }, select: { userId: true, termId: true, allDepartments: true } });
        return fac.map((f) => ({ username: f.username, status: f.status, grants: grants.filter((g) => g.userId === f.id).map((g) => ({ termId: g.termId, allDepartments: g.allDepartments })) }));
      });

      // 4d. Supabase RLS / quyền Postgres của role backend (chỉ đọc catalog)
      await section("postgresAccess", report, async () => {
        const rls = await tx.$queryRawUnsafe("SELECT c.relname AS table FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity ORDER BY 1");
        const pol = await tx.$queryRawUnsafe("SELECT tablename, policyname, roles::text AS roles, cmd FROM pg_policies WHERE schemaname='public' ORDER BY 1,2");
        const keyTables = ["THESIS_TERM", "TERM_PARAMETER", "ROLE_PERMISSION", "AUDIT_LOG", "FINAL_RESULT", "DEFENSE_COMMITTEE"];
        const priv = [];
        for (const t of keyTables) {
          const r = await tx.$queryRawUnsafe(`SELECT has_table_privilege(current_user, 'public."${t}"', 'SELECT') AS s, has_table_privilege(current_user, 'public."${t}"', 'INSERT') AS i, has_table_privilege(current_user, 'public."${t}"', 'UPDATE') AS u`);
          priv.push({ table: t, select: r[0].s, insert: r[0].i, update: r[0].u });
        }
        return { rlsEnabledTables: rls.map((r) => r.table), policies: pol, backendRolePrivileges: priv };
      });

      // Ứng viên sinh viên: trong roster NGUON80 + trạng thái ở NGUON80
      await section("studentCandidates", report, async () => {
        const roster = await tx.termStudent.findMany({ where: { termId: NGUON80_ID }, select: { studentId: true } });
        const ids = roster.map((r) => r.studentId);
        const students = await tx.student.findMany({ where: { id: { in: ids } }, select: { id: true, studentCode: true, fullName: true, className: true, gpa: true, academicEligible: true, isActive: true, trainingSystemId: true, phone: true, user: { select: { status: true, mustChangePassword: true, email: true } } } });
        const props = await tx.proposal.findMany({ where: { termId: NGUON80_ID, studentId: { in: ids } }, select: { id: true, studentId: true, status: true } });
        const results = await tx.finalResult.findMany({ where: { proposalId: { in: props.map((p) => p.id) } }, select: { proposalId: true, isPublished: true, state: true } });
        const elig = await tx.defenseEligibility.findMany({ where: { proposalId: { in: props.map((p) => p.id) } }, select: { proposalId: true, status: true } });
        const otherTerms = await tx.termStudent.findMany({ where: { studentId: { in: ids }, NOT: { termId: NGUON80_ID } }, select: { studentId: true, termId: true } });
        return students.map((s) => {
          const p = props.find((x) => x.studentId === s.id), r = p && results.find((x) => x.proposalId === p.id), e = p && elig.find((x) => x.proposalId === p.id);
          return {
            studentId: s.id, studentCode: s.studentCode, fullName: s.fullName, className: s.className,
            hasGpa: s.gpa !== null, academicEligible: s.academicEligible, isActive: s.isActive, accountStatus: s.user?.status,
            mustChangePassword: s.user?.mustChangePassword, hasEmail: !!s.user?.email, hasPhone: !!(s.phone || null), trainingSystemId: s.trainingSystemId,
            nguon80: { proposalStatus: p?.status || null, eligibility: e?.status || null, resultState: r?.state || null, resultPublished: !!r?.isPublished },
            otherTermIds: otherTerms.filter((o) => o.studentId === s.id).map((o) => o.termId),
          };
        });
      });

      // Ứng viên giảng viên
      await section("lecturerCandidates", report, async () => {
        const ls = await tx.lecturer.findMany({ select: { id: true, lecturerCode: true, fullName: true, departmentId: true, titleId: true, academicDegree: true, academicRank: true, isActive: true, maxStudents: true, researchAreas: { select: { researchAreaId: true } }, user: { select: { status: true, mustChangePassword: true } }, department: { select: { code: true, name: true } } } });
        return ls.map((l) => ({ lecturerId: l.id, lecturerCode: l.lecturerCode, fullName: l.fullName, department: l.department?.code || null, hasTitle: !!l.titleId, academicDegree: l.academicDegree, academicRank: l.academicRank, isActive: l.isActive, accountStatus: l.user?.status, mustChangePassword: l.user?.mustChangePassword, researchAreas: l.researchAreas.length, maxStudents: l.maxStudents }));
      });

      // Danh mục cần cho tạo đợt
      await section("catalogs", report, async () => ({
        trainingSystems: await tx.trainingSystem.findMany(),
        semesters: await tx.academicSemester.findMany(),
        departments: (await tx.department.findMany()).map((d) => ({ id: d.id, code: d.code, name: d.name })),
        researchAreas: (await tx.researchArea.findMany()).length,
        titleConfigs: await tx.titleConfig.findMany(),
        rooms: (await tx.room.findMany()).length,
      }));
    }, { timeout: 180000, maxWait: 10000 });
  } finally { await db.$disconnect(); }

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "phase-a-check.json"), JSON.stringify(report, (k, v) => (typeof v === "bigint" ? Number(v) : v), 2) + "\n", { mode: 0o600 });
  const sc = Array.isArray(report.studentCandidates) ? report.studentCandidates : [];
  const lc = Array.isArray(report.lecturerCandidates) ? report.lecturerCandidates : [];
  console.log(JSON.stringify({
    operation: report.operation, projectRef: report.projectRef, dbRole: report.dbRole,
    newCodeExists: report.termCodes?.newCodeExists, similarCodeExists: report.termCodes?.similarCodeExists,
    nguon80Found: !!report.termCodes?.nguon80, pendingMigrations: report.migrations?.pending,
    nguon80Policies: report.nguon80Policies,
    permissionsHeldByNoBusinessRole: report.rbac?.heldByNoBusinessRole, roleAccounts: report.rbac?.roleAccounts,
    rlsEnabledTables: report.postgresAccess?.rlsEnabledTables?.length, pgPolicies: report.postgresAccess?.policies?.length,
    students: { inNguon80: sc.length, withoutPublishedResult: sc.filter((s) => !s.nguon80.resultPublished).length, withGpa: sc.filter((s) => s.hasGpa).length, deferredInNguon80: sc.filter((s) => s.nguon80.eligibility === "DEFERRED").length },
    lecturers: { total: lc.length, activeWithDeptAndArea: lc.filter((l) => l.isActive && l.department && l.researchAreas > 0).length },
    errors: Object.entries(report).filter(([, v]) => v && v.error).map(([k, v]) => `${k}:${v.error}`),
    output: ".cache/term-datn-2026/phase-a-check.json",
  }, null, 2));
}
main().catch((e) => { console.error("Phase A read-only check stopped; credentials suppressed. Code=" + (e.code || e.errorCode || "UNKNOWN")); process.exitCode = 1; });
