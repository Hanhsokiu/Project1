"use strict";
// Bước 4 (UC11–13 / ACT04): SV đề xuất đề tài -> GVHD đồng ý -> SV soạn đề cương (phiên bản) và nộp;
// 2 nhóm duyệt theo bộ môn; một số đề cương "Yêu cầu sửa" 1–2 vòng (phiên bản mới + phản hồi) rồi đạt;
// Khoa chốt hồ sơ, xuất PDF (kiểm checksum) và ghi nhận đã nhận bản giấy.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), assert = require("node:assert/strict");
const c0 = require("./context.cjs"), { termService, advance } = require("./phase.cjs");
const TITLES = {
  AI: ["Hệ thống gợi ý tài liệu học tập dựa trên học máy", "Phân loại phản hồi sinh viên bằng xử lý ngôn ngữ tự nhiên", "Dự báo kết quả học tập từ dữ liệu điểm quá trình",
    "Nhận dạng biển số xe từ ảnh camera bằng học sâu", "Phát hiện gian lận giao dịch bằng mô hình học máy", "Trợ lý hỏi đáp quy chế đào tạo dùng mô hình ngôn ngữ",
    "Phân tích cảm xúc bình luận sản phẩm thương mại điện tử", "Gom cụm khách hàng theo hành vi mua sắm"],
  PTPM: ["Ứng dụng web quản lý phòng thí nghiệm khoa", "Ứng dụng di động đặt lịch khám bệnh", "Hệ thống quản lý ký túc xá trên nền web", "Ứng dụng quản lý chi tiêu cá nhân đa nền tảng",
    "Cổng thông tin việc làm cho sinh viên", "Hệ thống bán hàng trực tuyến cho cửa hàng nhỏ", "Ứng dụng web quản lý câu lạc bộ sinh viên", "Hệ thống quản lý thư viện số", "Ứng dụng di động tra cứu lịch học"],
  TEST: ["Xây dựng bộ kiểm thử tự động cho ứng dụng web bằng Playwright", "Kiểm thử hiệu năng API với k6 và báo cáo kết quả", "Sinh ca kiểm thử từ đặc tả use case", "Kiểm thử bảo mật ứng dụng web theo OWASP"],
  GAME: ["Trò chơi giáo dục rèn luyện kỹ năng lập trình", "Trò chơi nhập vai 2D trên Unity", "Trò chơi giải đố trên thiết bị di động", "Trò chơi mô phỏng quản lý nông trại"],
};
c0.run(async () => {
  const c = await c0.context();
  try {
    const { termId } = c0.read("step-01.json"), sc = c0.read("scenario.json"), uid = c.faculty.userId, shared = c0.req("@doan/shared");
    await c.once("term-in-progress", { targetStatus: "IN_PROGRESS" }, async (tx, db) => {
      const t = await tx.thesisTerm.findUnique({ where: { id: termId }, select: { status: true } });
      if (t.status !== "IN_PROGRESS") await termService(db).transition(termId, "IN_PROGRESS", uid);
      return { status: "IN_PROGRESS", alreadyAdvancedByPublication: t.status === "IN_PROGRESS" };
    });
    await advance(c, termId, "PROPOSAL", "Phân công GVHD đã chốt và công bố; mở giai đoạn đề tài/đề cương và xét duyệt theo lịch rút gọn.");
    const term = await c.db.thesisTerm.findUnique({ where: { id: termId } });
    const AR = c0.dist("registration/repository/assignment.repository.js", "AssignmentRepository"), TR = c0.dist("term/repository/term.repository.js", "TermRepository"), Window = c0.dist("term/service/term-window.service.js", "TermWindowService");
    const TRepo = c0.dist("topic/repository/topic.repository.js", "TopicRepository"), Topic = c0.dist("topic/service/topic.service.js", "TopicService");
    const VR = c0.dist("topic/proposal-versions/proposal-version.repository.js", "ProposalVersionRepository"), VS = c0.dist("topic/proposal-versions/proposal-version.service.js", "ProposalVersionService"), VV = c0.dist("topic/proposal-versions/proposal-version.validator.js", "ProposalVersionValidator"), RV = c0.dist("topic/proposal-reviews/proposal-review.validator.js", "ProposalReviewValidator");
    const GR = c0.dist("topic/review-groups/review-group.repository.js", "ReviewGroupRepository"), GS = c0.dist("topic/review-groups/review-group.service.js", "ReviewGroupService"), GV = c0.dist("topic/review-groups/review-group.validator.js", "ReviewGroupValidator");
    const RR = c0.dist("topic/proposal-reviews/proposal-review.repository.js", "ProposalReviewRepository"), RS = c0.dist("topic/proposal-reviews/proposal-review.service.js", "ProposalReviewService");
    const DRepo = c0.dist("topic/proposal-dossiers/dossier.repository.js", "DossierRepository"), DS = c0.dist("topic/proposal-dossiers/dossier.service.js", "DossierService"), DV = c0.dist("topic/proposal-dossiers/dossier.validator.js", "DossierValidator"), Pdf = c0.dist("topic/proposal-dossiers/dossier-pdf.service.js", "DossierPdfService");
    const topic = (db) => new Topic(new AR(db), new TRepo(db), new Window(new TR(db))), version = (db) => new VS(new VR(db), new VV(new RV()), new RV());
    const review = (db) => new RS(new RR(db), new RV()), dossier = (db) => new DS(new DRepo(db), new DV(new RV()), new RV(), new Pdf());
    const legacySchema = require(path.join(c0.root, "backend/dist/topic/dto/proposal.dto.js")).proposalContent;
    const at = (n) => new Date(Date.parse("2026-12-06T07:00:00.000Z") + n * 86400000 * 15).toISOString();
    const counters = {};
    const rows = [];
    // 4a. Đề tài + đề cương
    for (const s of sc.students) {
      const k = s.areaKey; counters[k] = (counters[k] || 0); const title = TITLES[k][counters[k]++ % TITLES[k].length];
      const content = shared.SubmittedProposalContentSchema.parse({ schemaVersion: 1,
        objectives: `${c0.TAG} Mục tiêu: phân tích yêu cầu, thiết kế, triển khai và kiểm chứng đề tài "${title}".`,
        scope: `${c0.TAG} Phạm vi: các chức năng chính, quản lý dữ liệu, phân quyền và báo cáo. Nội dung sinh tự động để minh họa quy trình, không phải đề cương thật của sinh viên.`,
        mainContents: "Khảo sát bài toán; xác định yêu cầu chức năng và phi chức năng; mô hình hóa dữ liệu; thiết kế giao diện; xây dựng chức năng; kiểm thử và đánh giá.",
        tools: "Ngôn ngữ, khung phát triển và công cụ được chọn khi triển khai; Git quản lý mã nguồn; bộ kiểm thử tự động cho các luồng chính. Nội dung minh họa.",
        expectedResults: "Sản phẩm phần mềm minh họa, tài liệu phân tích thiết kế, bộ kiểm thử và báo cáo tổng kết. Nội dung sinh cho kịch bản kiểm tra.",
        startsAt: at(0), endsAt: at(4), schedule: ["Khảo sát và phân tích", "Thiết kế hệ thống", "Triển khai chức năng", "Kiểm thử và báo cáo"].map((label, i) => ({ label, startsAt: at(i), endsAt: at(i + 1), deliverables: `${c0.TAG} Sản phẩm ${label.toLowerCase()}` })) });
      const legacy = legacySchema.parse({ title, objectives: content.objectives, scope: content.scope, technology: content.tools, expected: content.expectedResults, plan: content.schedule.map((x, i) => ({ week: `Giai đoạn ${i + 1}`, content: x.label })) });
      const step = (key, fn, actorId) => c.once(key + ":" + s.studentCode, { studentCode: s.studentCode }, fn, { actorId });
      const draft = await step("topic-draft", async (tx, db) => topic(db).save(termId, s.studentId, s.userId, { content: legacy, expectedVersion: 0 }, false), s.userId);
      await step("topic-agree", async (tx, db) => topic(db).agree(draft.id, s.advisorUserId, true, draft.versions.at(-1).version), s.advisorUserId);
      await step("topic-handoff", async (tx, db) => topic(db).prepareWorkflow(draft.id, s.userId), s.userId);
      const saved = await step("proposal-version", async (tx, db) => {
        const w = await tx.proposalWorkflow.findUnique({ where: { proposalId: draft.id } });
        return version(db).save(s.userId, draft.id, shared.ProposalVersionSaveSchema.parse({ expectedRevision: w.revision, basedOnVersionId: w.workingVersionId, content, changeSummary: `${c0.TAG} Bản đề cương đầu tiên.`, responses: [] }), "datn26-version-" + s.studentCode);
      }, s.userId);
      await step("proposal-submit", async (tx, db) => version(db).submit(s.userId, draft.id, shared.ProposalVersionSubmitSchema.parse({ expectedRevision: saved.proposalRevision, versionId: saved.id }), "datn26-submit-" + s.studentCode), s.userId);
      rows.push({ ...s, proposalId: draft.id, title });
    }
    // 4b. Nhóm duyệt theo bộ môn (thành viên cùng bộ môn; người duyệt ≠ GVHD)
    const facts = c0.read("facts.json"), L = Object.fromEntries(facts.lecturers.map((l) => [l.lecturerCode, l]));
    const GROUPS = { [sc.areas.AI.departmentId]: ["gv.nguyen.van.long", "gv.do.van.duc", "gv.pham.xuan.tich"], [sc.areas.PTPM.departmentId]: ["gv.nguyen.thu.huong", "gv.bui.ngoc.dung", "gv.dinh.cong.tung"] };
    const groups = {};
    for (const [departmentId, members] of Object.entries(GROUPS)) {
      const code = facts.lecturers.find((l) => l.departmentId === departmentId)?.department.code;
      assert.ok(members.every((m) => L[m].departmentId === departmentId), "Thành viên nhóm duyệt phải cùng bộ môn");
      groups[departmentId] = await c.once("review-group:" + code, { departmentId }, async (tx, db) => new GS(new GR(db), new GV()).mutate(uid, { termId }, "create",
        shared.GroupCreateSchema.parse({ name: `Nhóm duyệt đề cương ${code} — DATN 2026`, departmentId, memberLecturerIds: members.map((m) => L[m].id) }), "datn26-group-" + code, `/terms/${termId}/review-groups`, "POST"));
    }
    // 4c. Duyệt: 0 vòng sửa = đạt ngay; 1–2 vòng "Yêu cầu sửa"
    for (const r of rows) {
      const group = groups[r.departmentId], reviewer = GROUPS[r.departmentId].map((m) => L[m]).find((l) => l.id !== r.advisorId);
      const step = (key, fn, actorId = reviewer.userId) => c.once(key + ":" + r.studentCode, { studentCode: r.studentCode, reviewerUserId: reviewer.userId }, fn, { actorId });
      const assignRound = (n) => step("review-assign-" + n, async (tx, db) => { const w = await tx.proposalWorkflow.findUnique({ where: { proposalId: r.proposalId } }); return review(db).assign(uid, r.proposalId, shared.AssignReviewSchema.parse({ groupId: group.id, proposalVersionId: w.submittedVersionId, expectedProposalRevision: w.revision }), `datn26-assign-${n}-${r.studentCode}`); }, uid);
      const command = (n, kind, rec, extra = {}) => step(`review-${kind}-${n}`, async (tx, db) => {
        const cur = await review(db).detail(reviewer.userId, rec.id), body = { expectedReviewRevision: cur.revision, ...(kind !== "comment" ? { expectedProposalRevision: cur.proposalRevision } : {}), ...(kind !== "start" ? { versionId: cur.versionId } : {}), ...extra };
        const schema = kind === "start" ? shared.ReviewStartSchema : kind === "comment" ? shared.ReviewCommentSchema : shared.ReviewDecisionSchema;
        return review(db).reviewCommand(reviewer.userId, rec.id, kind, schema.parse(body), `datn26-${kind}-${n}-${r.studentCode}`);
      });
      let cur;
      for (let n = 1; n <= r.proposalRounds + 1; n++) {
        cur = await assignRound(n); cur = await command(n, "start", cur);
        if (n <= r.proposalRounds) {
          cur = await command(n, "comment", cur, { text: `${c0.TAG} Vòng ${n}: cần làm rõ tiêu chí đánh giá kết quả và minh chứng kiểm thử trong kế hoạch.` });
          cur = await command(n, "decision", cur, { decision: "REVISION_REQUIRED", comment: `${c0.TAG} Yêu cầu sửa vòng ${n}: bổ sung tiêu chí đánh giá, sản phẩm bàn giao và minh chứng kiểm thử.` });
          const saved = await step("proposal-revision-" + n, async (tx, db) => {
            const w = await tx.proposalWorkflow.findUnique({ where: { proposalId: r.proposalId } }), v = await tx.proposalVersion.findUnique({ where: { id: w.submittedVersionId } });
            const content = { ...v.content, expectedResults: v.content.expectedResults + ` Bản sửa vòng ${n}: bổ sung tiêu chí nghiệm thu và minh chứng kiểm thử cho từng chức năng.` };
            const responses = [...cur.comments.filter((x) => !x.resolvedAt).map((x) => ({ targetType: "COMMENT", targetId: x.id, text: `${c0.TAG} Đã bổ sung theo góp ý vòng ${n}.` })), { targetType: "DECISION", targetId: cur.decision.id, text: `${c0.TAG} Đã cập nhật bản sửa vòng ${n} và gửi lại.` }];
            return version(db).save(r.userId, r.proposalId, shared.ProposalVersionSaveSchema.parse({ expectedRevision: w.revision, basedOnVersionId: v.id, content, changeSummary: `${c0.TAG} Sửa theo góp ý vòng ${n}.`, responses }), `datn26-revision-${n}-${r.studentCode}`);
          }, r.userId);
          await step("proposal-resubmit-" + n, async (tx, db) => version(db).submit(r.userId, r.proposalId, shared.ProposalVersionSubmitSchema.parse({ expectedRevision: saved.proposalRevision, versionId: saved.id }), `datn26-resubmit-${n}-${r.studentCode}`), r.userId);
        } else {
          cur = await command(n, "decision", cur, { decision: "APPROVED", comment: `${c0.TAG} Đề cương đạt yêu cầu${n > 1 ? " sau " + (n - 1) + " vòng sửa" : ""}; phê duyệt mô phỏng, không thay phê duyệt học vụ thật.` });
        }
      }
      assert.equal(cur.proposalStatus, "APPROVED", "Đề cương chưa đạt: " + r.studentCode);
      r.reviewerCode = reviewer.lecturerCode;
    }
    // 4d. Hồ sơ: Khoa chốt, xuất PDF, nhận bản giấy
    fs.mkdirSync(path.join(c0.outDir, "dossier-pdfs"), { recursive: true });
    for (const r of rows) {
      const step = (key, fn) => c.once(key + ":" + r.studentCode, { studentCode: r.studentCode }, fn);
      await step("dossier-profile", async (tx, db) => { const v = await dossier(db).detail(uid, r.proposalId); return dossier(db).saveStudentProfile(uid, r.proposalId, shared.DossierStudentProfileSchema.parse({ className: r.className, majorName: "Công nghệ thông tin", expectedRevision: v.studentProfile.revision })); });
      await step("dossier-finalize", async (tx, db) => { const v = await dossier(db).detail(uid, r.proposalId); return dossier(db).finalize(uid, r.proposalId, shared.DossierFinalizeSchema.parse({ expectedProposalRevision: v.proposalRevision, expectedDossierRevision: v.revision, approvedVersionId: v.submittedVersionId, templateVersion: shared.DOSSIER_TEMPLATE_VERSION }), "datn26-finalize-" + r.studentCode); });
      await step("dossier-pdf", async (tx, db) => { const v = await dossier(db).detail(uid, r.proposalId); return dossier(db).generate(uid, r.proposalId, shared.DossierPdfGenerateSchema.parse({ finalizationId: v.currentFinalization.id, expectedRevision: v.revision }), "datn26-pdf-" + r.studentCode); });
      const rec = await step("dossier-receive", async (tx, db) => { const v = await dossier(db).detail(uid, r.proposalId); return dossier(db).receive(uid, r.proposalId, shared.DossierReceiptSchema.parse({ expectedRevision: v.revision, finalizationId: v.currentFinalization.id, note: `${c0.TAG} Khoa ghi nhận đã nhận bản giấy (mô phỏng, không xác nhận bản giấy thật).` }), "datn26-receive-" + r.studentCode); });
      assert.equal(rec.state, "RECEIVED");
      const d = await dossier(c.db).download(r.userId, r.proposalId, rec.currentFinalization.id), bytes = Buffer.from(d.bytes);
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-"); const sum = crypto.createHash("sha256").update(bytes).digest("hex"); assert.equal(sum, rec.currentFinalization.pdfChecksum);
      fs.writeFileSync(path.join(c0.outDir, "dossier-pdfs", r.studentCode + ".pdf"), bytes);
      Object.assign(r, { dossierRevision: rec.revision, finalizationId: rec.currentFinalization.id, pdfChecksum: sum });
    }
    const versions = await c.db.proposalVersion.count({ where: { proposal: { termId } } });
    const report = { step: 4, termId, topics: rows.length, approved: rows.length, revisionRounds: { zero: rows.filter((r) => !r.proposalRounds).length, one: rows.filter((r) => r.proposalRounds === 1).length, two: rows.filter((r) => r.proposalRounds === 2).length },
      proposalVersions: versions, reviewGroups: Object.values(groups).map((g) => ({ id: g.id, name: g.name, departmentId: g.departmentId })), dossiersReceived: rows.length,
      results: rows.map((r) => ({ studentCode: r.studentCode, proposalId: r.proposalId, title: r.title, reviewer: r.reviewerCode, rounds: r.proposalRounds, dossierRevision: r.dossierRevision, finalizationId: r.finalizationId, pdfChecksum: r.pdfChecksum })), verifiedAt: new Date().toISOString() };
    c0.save("step-04.json", report); console.log(JSON.stringify({ ...report, results: undefined }));
  } finally { await c.db.$disconnect(); }
});
