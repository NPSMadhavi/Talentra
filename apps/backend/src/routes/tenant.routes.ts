import { Router } from "express";
import * as c from "../controllers/tenant.controller.js";
import * as wf from "../controllers/workflow.controller.js";
import * as lc from "../controllers/lifecycle.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";
import { requireApplicationAccess, requireStaff } from "../middlewares/tenant.middleware.js";
import { documentUpload } from "../middlewares/upload.middleware.js";

/**
 * Tenant-scoped routes. Three access levels:
 *  - public:     company branding and open jobs
 *  - candidate:  signed-in user, and (for :appId routes) only the owner of that application or staff
 *  - staff:      active hiring-team member of this tenant
 */
export const tenantRoutes = Router({ mergeParams: true });

const staff = [requireUser, requireStaff()];
const owner = [requireUser, requireApplicationAccess];

// ---------- Public ----------
tenantRoutes.get("/", c.getTenant);
tenantRoutes.get("/jobs", c.listJobs);
tenantRoutes.get("/jobs/:ref", c.getJob);

// ---------- Candidate (signed in; ownership enforced) ----------
tenantRoutes.post("/proctoring/telemetry", requireUser, c.recordProctoringTelemetry);
tenantRoutes.post("/proctoring/object-detect", requireUser, c.detectProctoringObjects);
tenantRoutes.get("/interview-slots", requireUser, c.getInterviewSlots);
tenantRoutes.post("/interview-room-token", ...staff, c.createInterviewRoomToken);

tenantRoutes.post("/workflow/applications/:appId/screening/submit", ...owner, wf.submitScreeningAuto);
tenantRoutes.post("/workflow/applications/:appId/round1/book-slot", ...owner, wf.bookRound1Slot);
tenantRoutes.get("/workflow/applications/:appId/round1", ...owner, wf.getRound1State);
tenantRoutes.post("/workflow/applications/:appId/round1/submit", ...owner, wf.submitRound1);
tenantRoutes.post("/workflow/applications/:appId/round1/hold", ...owner, wf.holdRound1Assessment);
tenantRoutes.get("/workflow/applications/:appId/round2", ...owner, wf.getRound2State);
tenantRoutes.post("/workflow/applications/:appId/round2/start", ...owner, wf.startRound2);
tenantRoutes.post("/workflow/applications/:appId/round2/question-answer", ...owner, wf.saveRound2QuestionAnswer);
tenantRoutes.post("/workflow/applications/:appId/round2/run-sandbox", ...owner, wf.runRound2Sandbox);
tenantRoutes.post("/workflow/applications/:appId/round2/submit", ...owner, wf.submitRound2);
tenantRoutes.post("/workflow/applications/:appId/round3/attendance", ...owner, wf.recordRound3Attendance);

tenantRoutes.get("/lifecycle/onboarding/:appId", ...owner, lc.getCandidateOnboardingState);
tenantRoutes.post("/lifecycle/onboarding/:appId/candidate-date-action", ...owner, lc.candidateJoiningDateAction);
tenantRoutes.get("/lifecycle/offers/:offerId/pdf", requireUser, lc.downloadOfferPdf);
tenantRoutes.get("/lifecycle/document-configs", requireUser, lc.getDocumentConfigs);
tenantRoutes.post("/lifecycle/documents/upload", requireUser, documentUpload.single("file"), lc.uploadCandidateDocument);

// ---------- Staff only ----------
tenantRoutes.get("/jobs-draft", ...staff, c.getJobDraft);
tenantRoutes.post("/jobs-draft", ...staff, c.saveJobDraft);
tenantRoutes.post("/jobs-publish", ...staff, c.publishJobDirect);

tenantRoutes.post("/notifications/send-email", ...staff, c.sendNotificationEmail);
tenantRoutes.post("/ai-generate-assessment-round", ...staff, c.aiGenerateAssessmentRound);
tenantRoutes.post("/ai-evaluate-assignment", ...staff, c.aiEvaluateAssignment);
tenantRoutes.post("/ai-evaluate-resume", ...staff, c.aiEvaluateResume);

tenantRoutes.get("/admin-state", ...staff, c.getSharedAdminState);
tenantRoutes.put("/admin-state", ...staff, c.saveSharedAdminState);

tenantRoutes.get("/proctoring/telemetry/:applicationId", ...staff, c.getProctoringTelemetry);

tenantRoutes.post("/interview-slots", ...staff, c.saveInterviewSlots);
tenantRoutes.post("/interview-slots/reschedule", ...staff, c.rescheduleInterviewSlot);
tenantRoutes.post("/interview-slots/cancel", ...staff, c.cancelInterviewSlot);
tenantRoutes.post("/interview-slots/complete", ...staff, c.completeInterviewSlot);

tenantRoutes.get("/workflow/applications", ...staff, wf.getWorkflowApplications);
tenantRoutes.get("/workflow/emails", ...staff, wf.getWorkflowEmailLogs);
tenantRoutes.post("/workflow/applications/:appId/round1/configure", ...staff, wf.configureRound1);
tenantRoutes.post("/workflow/applications/:appId/round1/resume", ...staff, wf.resumeRound1Assessment);
tenantRoutes.post("/workflow/applications/:appId/round1/terminate", ...staff, wf.terminateRound1Application);
tenantRoutes.post("/workflow/applications/:appId/round1/review", ...staff, wf.reviewRound1);
tenantRoutes.post("/workflow/applications/:appId/round2/generate", ...staff, wf.generateRound2Project);
tenantRoutes.put("/workflow/applications/:appId/round2/task", ...staff, wf.updateAndApproveRound2Task);
tenantRoutes.post("/workflow/applications/:appId/round2/schedule", ...staff, wf.scheduleRound2);
tenantRoutes.post("/workflow/applications/:appId/round2/decision", ...staff, wf.decideRound2);
tenantRoutes.post("/workflow/applications/:appId/round3/schedule", ...staff, wf.scheduleRound3);
tenantRoutes.post("/workflow/applications/:appId/round3/feedback", ...staff, wf.saveRound3Feedback);
tenantRoutes.post("/workflow/applications/:appId/round3/decision", ...staff, wf.decideRound3);
tenantRoutes.post("/workflow/applications/:appId/screening/override-score", ...staff, wf.overrideScreeningScore);

tenantRoutes.get("/lifecycle/state", ...staff, lc.getLifecycleState);
tenantRoutes.post("/lifecycle/offer-template", ...staff, documentUpload.single("file"), lc.uploadOfferTemplate);
tenantRoutes.put("/lifecycle/offer-signature", ...staff, lc.saveOfferSignature);
tenantRoutes.post("/lifecycle/offers/generate", ...staff, lc.generateOfferForCandidate);
tenantRoutes.post("/lifecycle/offers/:offerId/approve-send", ...staff, lc.approveAndSendOffer);
tenantRoutes.put("/lifecycle/offers/:offerId/letter", ...staff, lc.updateOfferLetterText);
tenantRoutes.get("/lifecycle/pipeline", ...staff, lc.getOfferPipeline);
tenantRoutes.post("/lifecycle/onboarding/:appId/confirm-joined", ...staff, lc.confirmJoined);
tenantRoutes.put("/lifecycle/document-configs", ...staff, lc.saveDocumentConfigs);
tenantRoutes.post("/lifecycle/documents/:taskId/verify", ...staff, lc.verifyCandidateDocument);
tenantRoutes.post("/lifecycle/onboarding/:appId/propose-date", ...staff, lc.proposeJoiningDate);
tenantRoutes.post("/lifecycle/onboarding/:appId/hr-date-decision", ...staff, lc.hrJoiningDateDecision);
tenantRoutes.put("/lifecycle/payroll/:payrollId/employee", ...staff, lc.updatePayrollEmployee);
tenantRoutes.post("/lifecycle/payroll/:appId/ai-autofill", ...staff, lc.triggerAiPayrollAutofill);

tenantRoutes.get("/api-keys", ...staff, c.listTenantApiKeys);
tenantRoutes.post("/api-keys", ...staff, c.createTenantApiKey);
tenantRoutes.delete("/api-keys/:id/revoke", ...staff, c.revokeTenantApiKey);
tenantRoutes.patch("/api-keys/:id/origins", ...staff, c.updateTenantApiKeyOrigins);
tenantRoutes.post("/jobs/:id/publish-toggle", ...staff, c.toggleJobExternalPublish);

// Screening questions and MCQ banks carry expected answers: staff only.
tenantRoutes.get("/jobs/:jobId/screening-questions", ...staff, c.getJobScreeningQuestions);
tenantRoutes.put("/jobs/:jobId/screening-questions", ...staff, c.saveJobScreeningQuestions);
tenantRoutes.post("/jobs/:jobId/screening-questions/regenerate", ...staff, c.regenerateJobScreeningQuestions);
tenantRoutes.post("/jobs/:jobId/screening-questions/:questionId/revert", ...staff, c.revertJobScreeningQuestion);
tenantRoutes.get("/jobs/:jobId/mcq-bank", ...staff, c.getJobMcqBankHandler);
tenantRoutes.get("/jobs/:jobId/mcq-bank/draw", ...staff, c.drawJobMcqBankHandler);
tenantRoutes.post("/jobs/:jobId/mcq-bank/generate", ...staff, c.generateJobMcqBankHandler);
tenantRoutes.put("/jobs/:jobId/mcq-bank/curate", ...staff, c.curateJobMcqBankHandler);
