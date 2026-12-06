"use strict";
// Lập kịch bản cục bộ cho 24 SV (KHÔNG kết nối CSDL): hướng, GVHD mục tiêu, hội đồng, kiểu trúng nguyện vọng,
// nhánh ngoại lệ B4–B9. Kiểm tra trước bằng chính runAssignmentAlgorithm của backend (dist) với GPA thật.
// Ghi .cache/term-datn-2026/scenario.json.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const { runAssignmentAlgorithm } = require(require("node:path").join(c0.root, "backend/dist/registration/engine/assignment-algorithm.js"));

const AREA = { AI: "Dữ liệu và trí tuệ nhân tạo", PTPM: "Phát triển phần mềm và ứng dụng (webApp, MobleApp)", TEST: "Kiểm thử phần mềm", GAME: "Lập trình Game" };
// Hội đồng cố định (3 phòng song song nên 12 GV chia rời nhau), theo selection.json.
const COMMITTEES = {
  HD1: ["gv.bui.ngoc.dung", "gv.cao.thi.luyen", "gv.nguyen.duc.du", "gv.nguyen.hieu.cuong"],
  HD2: ["gv.nguyen.van.long", "gv.hoang.van.thong", "gv.luong.thai.le", "gv.pham.dinh.phong"],
  HD3: ["gv.dinh.cong.tung", "gv.nguyen.thu.huong", "gv.do.van.duc", "gv.pham.xuan.tich"],
};
// Mục tiêu GVHD theo nhóm hội đồng. studentScope=SAME_DEPARTMENT nên mỗi HĐ nhận SV một bộ môn;
// GVHD không ngồi HĐ của SV mình (BR-18).
// HD3 ← SV hướng AI (bộ môn KHMT-TTNT); HD1, HD2 ← SV hướng thuộc KTPM-HTS.
const TARGETS = [
  ...[["gv.bui.ngoc.dung", 3], ["gv.nguyen.duc.du", 1], ["gv.luong.thai.le", 2], ["gv.hoang.van.thong", 1], ["gv.pham.dinh.phong", 1]]
    .flatMap(([l, n]) => Array(n).fill({ committee: "HD3", advisor: l, area: "AI" })),
  ...[["gv.luong.thai.le", "TEST"], ["gv.hoang.van.thong", "PTPM"], ["gv.hoang.van.thong", "PTPM"], ["gv.pham.dinh.phong", "PTPM"], ["gv.pham.dinh.phong", "PTPM"],
    ["gv.nguyen.van.long", "GAME"], ["gv.nguyen.van.long", "PTPM"], ["gv.pham.xuan.tich", "PTPM"]].map(([advisor, area]) => ({ committee: "HD1", advisor, area })),
  ...[["gv.nguyen.duc.du", "PTPM"], ["gv.nguyen.duc.du", "GAME"], ["gv.nguyen.hieu.cuong", "PTPM"], ["gv.nguyen.hieu.cuong", "PTPM"], ["gv.cao.thi.luyen", "TEST"], ["gv.cao.thi.luyen", "TEST"],
    ["gv.dinh.cong.tung", "TEST"], ["gv.do.van.duc", "GAME"]].map(([advisor, area]) => ({ committee: "HD2", advisor, area })),
];
// HD1 trên là HĐ có thành viên KHMT (long, thong, le, phong)? Không – kiểm tra xung đột ở dưới quyết định tên thật.

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

function build() {
  const facts = c0.read("facts.json"), sel = c0.read("selection.json");
  const area = Object.fromEntries(Object.entries(AREA).map(([k, n]) => [k, facts.areas.find((a) => a.name === n)]));
  for (const [k, a] of Object.entries(area)) assert.ok(a, "Thiếu hướng " + k);
  const L = Object.fromEntries(facts.lecturers.map((l) => [l.lecturerCode, l]));
  const has = (code, k) => L[code].researchAreas.some((a) => a.researchAreaId === area[k].id);
  // Đặt tên HĐ đúng thành viên: nhóm mục tiêu "HD1" (SV KTPM, GVHD KHMT/long/tich) phải ngồi ở HĐ
  // không chứa GVHD của họ -> HĐ thành viên KTPM (COMMITTEES.HD1); nhóm "HD2" (GVHD KTPM) -> HĐ thành viên KHMT;
  // nhóm "HD3" (SV AI) -> HĐ hỗn hợp (tung, huong, duc, tich).
  const map = { HD1: "HD1", HD2: "HD2", HD3: "HD3" };
  const remap = { HD1: "HD1", HD2: "HD2", HD3: "HD3" };
  const placement = TARGETS.map((t) => ({ ...t, committee: t.committee === "HD1" ? "HD1" : t.committee }));
  // Kiểm xung đột và hướng.
  for (const t of placement) {
    assert.ok(has(t.advisor, t.area), `${t.advisor} không có hướng ${t.area}`);
  }
  const conflictFree = (t, hd) => !COMMITTEES[hd].includes(t.advisor);
  // Chọn ánh xạ nhóm -> HĐ sao cho không xung đột.
  const groups = ["HD1", "HD2", "HD3"], perms = [["HD1", "HD2", "HD3"], ["HD1", "HD3", "HD2"], ["HD2", "HD1", "HD3"], ["HD2", "HD3", "HD1"], ["HD3", "HD1", "HD2"], ["HD3", "HD2", "HD1"]];
  const perm = perms.find((p) => placement.every((t) => conflictFree(t, p[groups.indexOf(t.committee)])));
  assert.ok(perm, "Không có cách xếp HĐ không xung đột");
  for (const t of placement) t.committee = perm[groups.indexOf(t.committee)];
  void map; void remap;
  // Bộ môn của SV = bộ môn của hướng; mỗi HĐ một bộ môn.
  const deptOf = (k) => area[k].pr2bResearchAreaWorkflowResearchAreaId.departmentId;
  for (const hd of groups) assert.equal(new Set(placement.filter((t) => t.committee === hd).map((t) => deptOf(t.area))).size, 1, hd + " lẫn bộ môn");

  // Gán SV: GPA giảm dần. Nhóm có SV bị dừng ở B6 lấy từ nhóm AI (INELIGIBLE) và một nhóm KTPM (DEFERRED).
  const students = [...facts.students].sort((a, b) => Number(b.gpa) - Number(a.gpa) || a.studentCode.localeCompare(b.studentCode));
  const quota = {}; for (const t of placement) quota[t.advisor] = (quota[t.advisor] || 0) + 1;
  quota["gv.nguyen.thu.huong"] = 1; // 1 chỗ dư để SV trượt cả 3 NV rơi vào GV tải thấp nhất, rồi Khoa điều chỉnh thủ công.
  const capacities = () => facts.lecturers.map((l) => ({ lecturerId: l.id, lecturerCode: l.lecturerCode, quota: quota[l.lecturerCode] || 0, currentCount: 0, active: true, directionIds: l.researchAreas.map((a) => a.researchAreaId) }))
    .sort((a, b) => (a.lecturerCode < b.lecturerCode ? -1 : 1));
  const inDir = (k) => facts.lecturers.filter((l) => has(l.lecturerCode, k)).map((l) => l.lecturerCode);
  const rand = rng(20261206);
  const shuffle = (xs) => xs.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  for (let attempt = 0; attempt < 20000; attempt++) {
    const order = shuffle(placement.map((_, i) => i));
    const rows = students.map((s, i) => ({ student: s, ...placement[order[i]] }));
    // Kiểu trúng: chọn ngẫu nhiên, SV GPA thấp có khả năng NV2/NV3/NONE.
    for (const r of rows) {
      const others = shuffle(inDir(r.area).filter((x) => x !== r.advisor && x !== "gv.nguyen.thu.huong"));
      const fullOnes = others.filter((x) => rows.some((o) => o !== r && o.advisor === x && o.area === r.area && Number(o.student.gpa) >= Number(r.student.gpa)));
      const p = rand();
      r.mode = p < 0.6 ? "NV1" : p < 0.78 ? "NV2" : p < 0.92 ? "NV3" : "NONE";
      if (r.mode === "NV1") r.prefs = [r.advisor, ...others.slice(0, 2)];
      else if (r.mode === "NV2" && fullOnes.length >= 1) r.prefs = [fullOnes[0], r.advisor, ...others.filter((x) => x !== fullOnes[0]).slice(0, 1)];
      else if (r.mode === "NV3" && fullOnes.length >= 2) r.prefs = [fullOnes[0], fullOnes[1], r.advisor];
      else if (r.mode === "NONE" && fullOnes.length >= 3) r.prefs = fullOnes.slice(0, 3);
      else { r.mode = "NV1"; r.prefs = [r.advisor, ...others.slice(0, 2)]; }
      if (r.prefs.length < 3) { r.mode = "INVALID"; }
    }
    if (rows.some((r) => r.mode === "INVALID")) continue;
    const count = (m) => rows.filter((r) => r.mode === m).length;
    if (count("NV2") < 3 || count("NV3") < 2 || count("NONE") !== 1) continue;
    const inputs = rows.map((r, i) => ({ registrationId: "r" + i, studentId: r.student.id, studentCode: r.student.studentCode, gpa: Number(r.student.gpa), submittedAt: "2026-12-06T00:00:00.000Z",
      directionId: area[r.area].id, preferences: r.prefs.map((code, k) => ({ lecturerId: L[code].id, order: k + 1 })) }));
    const out = runAssignmentAlgorithm(inputs, capacities());
    const byId = Object.fromEntries(out.map((o) => [o.registrationId, o]));
    let ok = true, manual = null;
    rows.forEach((r, i) => {
      const o = byId["r" + i], got = facts.lecturers.find((l) => l.id === o.assignedLecturerId)?.lecturerCode;
      const expectPref = { NV1: 1, NV2: 2, NV3: 3, NONE: 4 }[r.mode];
      if (r.mode === "NONE") { if (got === r.advisor) ok = false; else if (got !== "gv.nguyen.thu.huong") ok = false; else manual = r; }
      else if (got !== r.advisor || o.preference !== expectPref) ok = false;
    });
    if (!ok || !manual) continue;
    // Nhánh ngoại lệ: SV dừng ở B6 – 1 SV nhóm AI (GVHD không đồng ý -> INELIGIBLE), 1 SV nhóm KTPM (bảo lưu -> DEFERRED).
    const ineligible = rows.filter((r) => r.area === "AI" && r !== manual).at(-1);
    const deferred = rows.filter((r) => r.area !== "AI" && r !== manual && r.committee !== ineligible.committee).at(-1);
    const plan = rows.map((r, i) => ({
      studentId: r.student.id, userId: r.student.userId, studentCode: r.student.studentCode, fullName: r.student.fullName, className: r.student.className, gpa: Number(r.student.gpa),
      areaKey: r.area, directionId: area[r.area].id, departmentId: deptOf(r.area), advisorCode: r.advisor, advisorId: L[r.advisor].id, advisorUserId: L[r.advisor].userId,
      committee: r.committee, mode: r.mode, preferences: r.prefs, reorderBeforeSubmit: i % 5 === 1, // vài SV sửa thứ tự NV khi còn nháp
      manualAdjust: r === manual,
      stopAtB6: r === ineligible ? "INELIGIBLE" : r === deferred ? "DEFERRED" : null,
    }));
    // B4: đa số đạt ngay; 5 SV yêu cầu sửa 1 vòng; 2 SV 2 vòng.
    const active = plan.filter((p) => !p.stopAtB6);
    plan.forEach((p, i) => { p.proposalRounds = i % 6 === 2 ? 2 : i % 4 === 3 ? 1 : 0; });
    // B5: kết quả nhận xét tuần theo kỳ (3 kỳ); FAIL/REVISION_REQUIRED rồi nộp lại; vài SV nộp muộn.
    plan.forEach((p, i) => {
      p.weekly = [
        { round: 1, decision: i % 7 === 3 ? "REVISION_REQUIRED" : "PASS", late: false },
        { round: 2, decision: i % 9 === 5 ? "FAIL" : "PASS", late: i % 8 === 6 },
        { round: 3, decision: "PASS", late: false },
      ];
      p.advisorScore = (7 + ((Number(p.studentCode.slice(-2)) + i) % 25) / 10).toFixed(1);
    });
    // B9: ít nhất 1 SV dưới ngưỡng đạt 5,0.
    const low = active.filter((p) => !p.manualAdjust).at(Math.floor(active.length / 2));
    low.belowThreshold = true;
    return { builtAt: new Date().toISOString(), attempt, committees: COMMITTEES, quotas: quota, areas: Object.fromEntries(Object.entries(area).map(([k, a]) => [k, { id: a.id, name: a.name, departmentId: deptOf(k) }])), students: plan };
  }
  throw Error("Không tìm được kịch bản nguyện vọng thỏa điều kiện");
}
if (require.main === module) {
  const s = build();
  c0.save("scenario.json", s);
  const n = (f) => s.students.filter(f).length;
  console.log(JSON.stringify({ attempt: s.attempt, NV1: n((x) => x.mode === "NV1"), NV2: n((x) => x.mode === "NV2"), NV3: n((x) => x.mode === "NV3"), NONE: n((x) => x.mode === "NONE"),
    manual: s.students.find((x) => x.manualAdjust).studentCode, stops: s.students.filter((x) => x.stopAtB6).map((x) => x.studentCode + ":" + x.stopAtB6),
    perCommittee: Object.fromEntries(["HD1", "HD2", "HD3"].map((h) => [h, n((x) => x.committee === h && !x.stopAtB6)])), quotas: s.quotas, below: s.students.find((x) => x.belowThreshold).studentCode }));
}
module.exports = { build, COMMITTEES };
