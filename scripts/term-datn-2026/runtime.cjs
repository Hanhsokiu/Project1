"use strict";
// Dựng các service thật của backend (dist) cho runner DATN_2026 – khuôn guidance-runtime.cjs + defense-runtime.cjs.
// Cờ UC17–UC25_WRITES_ENABLED chỉ bật trong tiến trình này, và chỉ khi 9 policy của đợt đã phát hành
// đúng bản người dùng duyệt. Không sửa backend/.env.
const path = require("node:path"), assert = require("node:assert/strict");
const c0 = require("./context.cjs");
const { environment } = require(path.join(c0.root, "scripts/source-dataset/preflight.cjs"));
const make = (file, name, ...args) => new (c0.dist(file + ".js", name))(...args);
function guidanceRuntime(db) {
  const env = environment();
  env.STORAGE_LOCAL_PATH = path.resolve(c0.root, "backend", env.STORAGE_LOCAL_PATH || "./uploads");
  const config = new (c0.req("@nestjs/config").ConfigService)(env);
  config.set("STORAGE_LOCAL_PATH", env.STORAGE_LOCAL_PATH);
  const review = make("topic/proposal-reviews/proposal-review.validator", "ProposalReviewValidator"), gv = make("guidance/tasks/guidance.validator", "GuidanceValidator", review);
  const guidance = make("guidance/tasks/guidance.service", "GuidanceService", make("guidance/tasks/guidance.repository", "GuidanceRepository", db), gv, review);
  const storage = make("common/storage/file-storage.service", "FileStorageService", config);
  const submissions = make("guidance/submissions/submission.service", "SubmissionService", make("guidance/submissions/submission.repository", "SubmissionRepository", db), guidance, gv, review, make("guidance/submissions/submission.validator", "SubmissionValidator"), storage, config);
  const weekly = make("guidance/weekly/weekly.service", "WeeklyService", make("guidance/weekly/weekly.repository", "WeeklyRepository", db), gv, review, submissions);
  const progress = make("guidance/reviews/progress-review.service", "ProgressReviewService", make("guidance/reviews/progress-review.repository", "ProgressRepository", db), guidance, gv, review, make("guidance/reviews/progress-review.validator", "ProgressReviewValidator"), submissions);
  return { guidance, weekly, submissions, progress, storage, config, review, gv };
}
function defenseRuntime(db, termId, bound = {}) {
  const release = c0.read("policy-release-report.json"), approval = c0.read("policy-approval.private.json");
  assert.equal(termId, release.termId); assert.equal(release.contentHash, approval.contentHash); assert.equal(release.policies, 9);
  const base = guidanceRuntime(db), { config, storage, review, gv } = base;
  for (let uc = 17; uc <= 25; uc++) config.set(`UC${uc}_WRITES_ENABLED`, "true");
  const bind = (repo, session) => { if (session) { repo.read = (fn) => fn(session); repo.write = (fn) => fn(session); } return repo; };
  const fv = make("guidance/final-defense/final-defense.validator", "FinalDefenseValidator");
  const final = make("guidance/final-defense/final-defense.service", "FinalDefenseService", make("guidance/final-defense/final-defense.repository", "FinalDefenseRepository", db), review, fv, make("guidance/submissions/submission.validator", "SubmissionValidator"), storage, config, gv);
  const eligibility = make("defense/eligibility/eligibility.service", "EligibilityService", make("defense/eligibility/eligibility.repository", "EligibilityRepository", db), review, gv, fv, make("defense/eligibility/eligibility.validator", "EligibilityValidator"), storage, config);
  const keys = make("defense/committees/committee.validator", "CommitteeValidator");
  const committees = make("defense/committees/committee-workflow.service", "CommitteeWorkflowService", bind(make("defense/committees/committee.repository", "CommitteeRepository", db), bound.committees), eligibility, review, gv, keys, config);
  const reviewers = make("defense/reviewers/reviewer.service", "ReviewerService", bind(make("defense/reviewers/reviewer.repository", "ReviewerRepository", db), bound.reviewers), committees, review, gv, make("defense/reviewers/reviewer.validator", "ReviewerValidator"), keys, config);
  const schedule = make("defense/scheduling/schedule.service", "ScheduleService", bind(make("defense/scheduling/schedule.repository", "ScheduleRepository", db), bound.schedule), committees, reviewers, review, gv, make("defense/scheduling/schedule.validator", "ScheduleValidator"), keys, config);
  const reviewerGrades = make("defense/reviewer-grading/reviewer-grade.service", "ReviewerGradeService", bind(make("defense/reviewer-grading/reviewer-grade.repository", "ReviewerGradeRepository", db), bound.reviewerGrades), reviewers, schedule, review, gv, make("defense/reviewer-grading/reviewer-grade.validator", "ReviewerGradeValidator"), storage, config);
  const cgv = () => make("defense/committee-grading/committee-grade.validator", "CommitteeGradeValidator");
  const committeeGrades = make("defense/committee-grading/committee-grade.service", "CommitteeGradeService", bind(make("defense/committee-grading/committee-grade.repository", "CommitteeGradeRepository", db), bound.committeeGrades), committees, schedule, reviewers, review, gv, cgv(), storage, config);
  const advisorGrades = make("defense/final-results/advisor-grade.reader", "AdvisorGradeReader", review, gv, fv, storage);
  const sources = make("defense/final-results/final-result.sources", "FinalResultSources", committees, reviewers, reviewerGrades, committeeGrades, cgv(), schedule, advisorGrades);
  const finalResults = make("defense/final-results/final-result.service", "FinalResultService", bind(make("defense/final-results/final-result.repository", "FinalResultRepository", db), bound.finalResults), sources, review, gv, config);
  const reader = make("report/defense-reporting/report.reader", "ReportReader", committees, reviewers, reviewerGrades, committeeGrades, cgv(), finalResults, advisorGrades, eligibility, schedule, review, gv, make("topic/proposal-dossiers/dossier.validator", "DossierValidator", review), config);
  const reports = make("report/defense-reporting/report.service", "ReportService", bind(make("report/defense-reporting/report.repository", "ReportRepository", db), bound.reports), reader, make("report/defense-reporting/report-templates", "ReportTemplates"), make("report/defense-reporting/report-renderer", "ReportRenderer", make("topic/proposal-dossiers/dossier-pdf.service", "DossierPdfService")), config);
  return { ...base, final, eligibility, committees, reviewers, schedule, reviewerGrades, committeeGrades, advisorGrades, finalResults, reports };
}
module.exports = { guidanceRuntime, defenseRuntime };
