"use strict";
// Bước 5a (UC14–16 / ACT05): mở giai đoạn hướng dẫn; Khoa lập 3 kỳ báo cáo ngắn theo đồng hồ thật;
// GVHD lập kế hoạch hướng dẫn, ghi buổi hướng dẫn, tạo nhiệm vụ tuần; SV ghi tiến độ, lưu nháp, nộp REPORT PDF + SOURCE ZIP;
// GVHD nhận xét PASS / REVISION_REQUIRED (SV nộp lại) / FAIL (GVHD mở lại có lý do, SV nộp lại); kỳ 2 có SV nộp muộn.
// Chạy lại an toàn (once); script tự chờ tới giờ mở kỳ / quá hạn nộp.
const assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { advance } = require("./phase.cjs"), { guidanceRuntime: rt } = require("./runtime.cjs"), { sourceZip, reportPdf } = require("./assets.cjs");
const sleepUntil = async (t, label) => { const ms = Date.parse(t) - Date.now(); if (ms > 0) { console.log(`Chờ ${label} tới ${new Date(Date.parse(t) + 7 * 3600000).toISOString().slice(11, 19)} (VN)`); await new Promise((r) => setTimeout(r, ms + 1500)); } };
const PERIOD_MIN = 30, DUE_MIN = 22;
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), b4 = c0.read("step-04.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    await advance(c, termId, "WEEKLY", "Toàn bộ 24 đề cương đã duyệt, hồ sơ đã chốt và nhận bản giấy; mở giai đoạn hướng dẫn và báo cáo tuần.");
    // Lịch 3 kỳ (tính một lần, lưu trong marker nên chạy lại giữ nguyên mốc).
    const calendar = await c.once("weekly-calendar", { periodMin: PERIOD_MIN, dueMin: DUE_MIN }, async (tx) => {
      const ph = await tx.termPhase.findFirst({ where: { termId, code: "WEEKLY" } }), t0 = Math.max(Date.now(), +ph.startDate) + 60000;
      const periods = [1, 2, 3].map((n) => { const s = t0 + (n - 1) * PERIOD_MIN * 60000; return { ordinal: n, startsAt: new Date(s).toISOString(), reportDueAt: new Date(s + DUE_MIN * 60000).toISOString(), endsAt: new Date(s + PERIOD_MIN * 60000).toISOString(), allowLate: n === 2 }; });
      assert.ok(Date.parse(periods[2].endsAt) < +ph.endDate, "Kỳ báo cáo phải nằm trong giai đoạn hướng dẫn");
      return { periods };
    });
    const periodIds = {};
    for (const p of calendar.periods) {
      const v = await c.once("weekly-period:" + p.ordinal, { ...p }, async (tx, db) => {
        const s = rt(db).weekly, created = await s.command(uid, termId, shared.WeeklyPlanCreateSchema.parse({ ordinal: p.ordinal, label: `Kỳ ${p.ordinal} — báo cáo tiến độ`, description: `${c0.TAG} Kỳ báo cáo rút gọn theo lịch trong ngày đã duyệt.`, startsAt: p.startsAt, endsAt: p.endsAt, reportDueAt: p.reportDueAt,
          expectedDeliverables: "Báo cáo tiến độ PDF và gói mã nguồn ZIP (tổng hợp).", allowLate: p.allowLate }), "datn26-week-create-" + p.ordinal);
        return s.command(uid, termId, shared.WeeklyPlanStateSchema.parse({ expectedRevision: created.revision, state: "OPEN", reason: `${c0.TAG} Mở kỳ báo cáo.` }), "datn26-week-open-" + p.ordinal, created.id, true);
      });
      periodIds[p.ordinal] = v.id;
    }
    const rowOf = (s) => b4.results.find((r) => r.studentCode === s.studentCode);
    // Kế hoạch hướng dẫn + buổi hướng dẫn (FR-24)
    for (const s of sc.students) {
      const r = rowOf(s);
      await c.once("guidance-plan:" + s.studentCode, {}, async (tx, db) => rt(db).guidance.createPlan(s.advisorUserId, r.proposalId, shared.GuidancePlanCreateSchema.parse({ finalizationId: r.finalizationId, expectedDossierRevision: r.dossierRevision, description: `${c0.TAG} Kế hoạch: khảo sát, thiết kế, triển khai, kiểm thử, hoàn thiện báo cáo.` }), "datn26-plan-" + s.studentCode), { actorId: s.advisorUserId });
      await c.once("guidance-meeting:" + s.studentCode, {}, async (tx, db) => { const g = rt(db), p = await g.guidance.planByProposal(s.advisorUserId, r.proposalId); return g.progress.meetingCommand(s.advisorUserId, p.id, shared.GuidanceMeetingCreateSchema.parse({ expectedPlanRevision: p.revision, occurredAt: new Date().toISOString(), mode: "ONLINE", location: "Buổi hướng dẫn trực tuyến (mô phỏng)", discussion: `${c0.TAG} Trao đổi phạm vi đề tài, dữ liệu đầu vào và kế hoạch kiểm thử.`, conclusion: `${c0.TAG} Hoàn thiện báo cáo kỳ 1 và bổ sung minh chứng kiểm thử.` }), "datn26-meeting-" + s.studentCode); }, { actorId: s.advisorUserId });
    }
    const report = (s, n, extra = "") => shared.WeeklyReportSubmitSchema.parse({ assignedWork: `${c0.TAG} Công việc kỳ ${n}: phân tích, thiết kế và triển khai phần tiếp theo.`, completedWork: `Hoàn thành các hạng mục kỳ ${n}${extra}.`, results: "Báo cáo PDF và gói ZIP minh họa.", unfinishedWork: "", unfinishedReason: "", difficulties: "Cần rà soát mức đầy đủ của yêu cầu.", solutions: "Đối chiếu từng luồng với tiêu chí nghiệm thu.", nextWork: "Tiếp tục triển khai và kiểm thử.", notes: "Không phải báo cáo thật của sinh viên." });
    async function submitRound(s, n, taskId, attempt) {
      const tag = `${s.studentCode}:${n}:${attempt}`, key = tag.replace(/:/g, "-");
      await c.once("weekly-draft:" + tag, {}, async (tx, db) => { const x = rt(db).submissions, ctx = await x.context(s.userId, taskId); return x.saveDraft(s.userId, taskId, shared.WeeklyReportDraftSchema.parse({ expectedDraftRevision: ctx.draftRevision || 0, report: report(s, n), content: `${c0.TAG} Nháp kỳ ${n}, lần ${attempt}.` }), "datn26-draft-" + key); }, { actorId: s.userId });
      const uploads = [];
      for (const kind of ["REPORT", "SOURCE"]) {
        const bytes = kind === "REPORT" ? await reportPdf(s.studentCode, `k${n}-l${attempt}`, rowOf(s).title) : sourceZip(s.studentCode, `k${n}-l${attempt}`), ext = kind === "REPORT" ? "pdf" : "zip";
        uploads.push(await c.once(`upload-${kind}:` + tag, {}, async (tx, db) => rt(db).submissions.stage(s.userId, taskId, kind, { originalname: `datn26-${s.studentCode}-k${n}-l${attempt}.${ext}`, mimetype: kind === "REPORT" ? "application/pdf" : "application/zip", size: bytes.length, buffer: bytes }, `datn26-up-${kind}-${key}`), { actorId: s.userId }));
      }
      return c.once("weekly-submit:" + tag, {}, async (tx, db) => { const x = rt(db).submissions, ctx = await x.context(s.userId, taskId); return x.submit(s.userId, taskId, shared.TaskSubmissionCreateSchema.parse({ expectedTaskRevision: ctx.taskRevision, uploadIds: uploads.map((u) => u.id), report: report(s, n, attempt > 1 ? " (bản nộp lại theo nhận xét)" : ""), content: `${c0.TAG} Nộp kỳ ${n}, lần ${attempt}.`, ...(attempt > 1 ? { changeExplanation: `${c0.TAG} Bổ sung kết quả và minh chứng kiểm thử theo nhận xét của GVHD ở lần nộp trước.` } : {}) }), "datn26-submit-" + key); }, { actorId: s.userId });
    }
    const decide = (s, n, attempt, submissionId, decision, comment, revisionDueAt) => c.once(`progress-review:${s.studentCode}:${n}:${attempt}`, { decision }, async (tx, db) => {
      const p = rt(db).progress, ctx = await p.context(s.advisorUserId, submissionId);
      return p.record(s.advisorUserId, submissionId, shared.ProgressReviewCreateSchema.parse({ expectedTaskRevision: ctx.taskRevision, expectedSubmissionRevision: ctx.submission.revision, decision, comment, ...(revisionDueAt ? { revisionDueAt } : {}) }), `datn26-review-${s.studentCode}-${n}-${attempt}`);
    }, { actorId: s.advisorUserId });
    const stats = { PASS: 0, REVISION_REQUIRED: 0, FAIL: 0, late: 0, resubmitted: 0, reopened: 0 };
    for (const p of calendar.periods) {
      await sleepUntil(p.startsAt, `mở kỳ ${p.ordinal}`);
      const tasks = {};
      for (const s of sc.students) {
        tasks[s.studentCode] = await c.once(`weekly-task:${s.studentCode}:${p.ordinal}`, {}, async (tx, db) => {
          const ts = await tx.termStudent.findUnique({ where: { termId_studentId: { termId, studentId: s.studentId } } }), o = await tx.weeklyReportObligation.findUnique({ where: { periodId_termStudentId: { periodId: periodIds[p.ordinal], termStudentId: ts.id } } }); assert.ok(o, "Thiếu nghĩa vụ báo cáo tuần");
          const g = rt(db).guidance, plan = await g.planByProposal(s.advisorUserId, rowOf(s).proposalId);
          return g.ensureWeekly(s.advisorUserId, o.id, shared.WeeklyTaskEnsureSchema.parse({ expectedObligationRevision: o.revision, expectedPlanRevision: plan.revision }), `datn26-wtask-${s.studentCode}-${p.ordinal}`);
        }, { actorId: s.advisorUserId });
      }
      for (const s of sc.students) {
        const taskId = tasks[s.studentCode].id, plan = s.weekly[p.ordinal - 1];
        if (p.ordinal === 1) await c.once("task-progress:" + s.studentCode, {}, async (tx, db) => { const g = rt(db).guidance, t = await g.detailTask(s.userId, taskId); return g.progressTask(s.userId, t.id, shared.GuidanceTaskProgressSchema.parse({ expectedRevision: t.revision, note: `${c0.TAG} Đã khảo sát yêu cầu và phác thảo mô hình dữ liệu.` }), "datn26-progress-" + s.studentCode); }, { actorId: s.userId });
        if (plan.late) continue; // nộp sau hạn, xử lý ở dưới
        const sub = await submitRound(s, p.ordinal, taskId, 1);
        await handle(s, p, taskId, plan, sub);
      }
      const late = sc.students.filter((s) => s.weekly[p.ordinal - 1].late);
      if (late.length) {
        await sleepUntil(new Date(Date.parse(p.reportDueAt) + 60000).toISOString(), `quá hạn nộp kỳ ${p.ordinal} (SV nộp muộn)`);
        for (const s of late) { const sub = await submitRound(s, p.ordinal, tasks[s.studentCode].id, 1); stats.late++; await handle(s, p, tasks[s.studentCode].id, s.weekly[p.ordinal - 1], sub); }
      }
    }
    async function handle(s, p, taskId, plan, sub) {
      const n = p.ordinal, due = new Date(Date.now() + 20 * 60000).toISOString();
      if (plan.decision === "PASS") { await decide(s, n, 1, sub.id, "PASS", `${c0.TAG} Báo cáo kỳ ${n} đạt yêu cầu.`); stats.PASS++; return; }
      if (plan.decision === "REVISION_REQUIRED") {
        await decide(s, n, 1, sub.id, "REVISION_REQUIRED", `${c0.TAG} Cần bổ sung minh chứng kiểm thử cho kỳ ${n}.`, due); stats.REVISION_REQUIRED++;
      } else {
        await decide(s, n, 1, sub.id, "FAIL", `${c0.TAG} Báo cáo kỳ ${n} chưa đạt: thiếu kết quả triển khai.`); stats.FAIL++;
        await c.once(`weekly-reopen:${s.studentCode}:${n}`, {}, async (tx, db) => { const g = rt(db), t = await g.guidance.detailTask(s.advisorUserId, taskId); return g.progress.reopen(s.advisorUserId, sub.id, shared.WeeklyReopenSchema.parse({ expectedTaskRevision: t.revision, reason: `${c0.TAG} Cho phép nộp lại một lần sau khi trao đổi bổ sung kết quả.`, revisionDueAt: due }), `datn26-reopen-${s.studentCode}-${n}`); }, { actorId: s.advisorUserId });
        stats.reopened++;
      }
      const again = await submitRound(s, n, taskId, 2); stats.resubmitted++;
      await decide(s, n, 2, again.id, "PASS", `${c0.TAG} Bản nộp lại kỳ ${n} đã đạt.`); stats.PASS++;
    }
    const meetings = await c.db.guidanceMeeting.count({ where: { plan: { proposal: { termId } } } }).catch(() => null);
    const out = { step: "5a", termId, periods: calendar.periods, periodIds, decisions: stats, meetings, verifiedAt: new Date().toISOString() };
    c0.save("step-05a.json", out); console.log(JSON.stringify(out));
  } finally { await c.db.$disconnect(); }
});
