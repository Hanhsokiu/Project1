"use strict";
// Đọc CHỈ ĐỌC các dữ kiện cần để soạn policy và kịch bản DATN_2026:
// nội dung 9 policy NGUON80 (khuôn), hướng của 12 GV đã chọn, ánh xạ hướng → bộ môn,
// phòng, tài khoản admin/khoa. Không đọc mật khẩu/hash/token. Ghi .cache/term-datn-2026/facts.json
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "../..");
const { environment, targetInfo } = require(path.join(root, "scripts/source-dataset/preflight.cjs"));
const outDir = path.join(root, ".cache/term-datn-2026");
const NGUON80_ID = "57e978c3-8870-4755-a20c-bd898304543a";

async function main() {
  const target = targetInfo(environment());
  const { PrismaClient } = require(path.join(root, "backend/node_modules/@prisma/client"));
  const db = new PrismaClient({ datasources: { db: { url: target.url } }, log: [] });
  const selection = JSON.parse(fs.readFileSync(path.join(outDir, "selection.json"), "utf8"));
  try {
    const facts = await db.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      const policies = await tx.termParameter.findMany({ where: { termId: NGUON80_ID, key: { in: Array.from({ length: 9 }, (_, i) => `UC${i + 17}_POLICY`) } }, select: { key: true, value: true } });
      const lecturers = await tx.lecturer.findMany({
        where: { id: { in: selection.lecturers.map((l) => l.lecturerId) } },
        select: { id: true, userId: true, lecturerCode: true, fullName: true, departmentId: true, academicDegree: true, academicRank: true, isActive: true,
          department: { select: { code: true } }, researchAreas: { select: { researchAreaId: true, researchArea: { select: { name: true } } } } },
      });
      const areas = await tx.researchArea.findMany({ select: { id: true, name: true, pr2bResearchAreaWorkflowResearchAreaId: { select: { departmentId: true } } } });
      const students = await tx.student.findMany({
        where: { id: { in: selection.students.map((s) => s.studentId) } },
        select: { id: true, userId: true, studentCode: true, fullName: true, className: true, gpa: true, academicEligible: true, trainingSystemId: true,
          user: { select: { username: true, status: true, mustChangePassword: true, email: true, phone: true } } },
      });
      const accounts = await tx.userAccount.findMany({ where: { username: { in: ["admin", "khoa.demo10", "khoa.nguon80"] } }, select: { id: true, username: true, status: true } });
      const rooms = await tx.room.findMany({ select: { id: true, code: true, name: true, capacity: true } });
      const nguon80 = await tx.thesisTerm.findUnique({ where: { id: NGUON80_ID }, select: { quotaPolicy: true, phases: { select: { code: true, phaseName: true, startDate: true, endDate: true } } } });
      const titleConfig = await tx.titleConfig.findMany().catch(() => []);
      return { observedAt: new Date().toISOString(), policies: Object.fromEntries(policies.map((p) => [p.key, JSON.parse(p.value)])), lecturers, areas, students, accounts, rooms, nguon80, titleConfig };
    }, { timeout: 60000 });
    fs.writeFileSync(path.join(outDir, "facts.json"), JSON.stringify(facts, null, 2) + "\n", { mode: 0o600 });
    console.log(JSON.stringify({ policies: Object.keys(facts.policies).length, lecturers: facts.lecturers.length, students: facts.students.length, areas: facts.areas.length, rooms: facts.rooms.length, accounts: facts.accounts.map((a) => a.username) }));
  } finally { await db.$disconnect(); }
}
main().catch((e) => { console.error("Facts read failed; credentials suppressed. Code=" + (e.code || e.message)); process.exitCode = 1; });
