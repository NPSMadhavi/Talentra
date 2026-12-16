
import { Router } from "express";
import * as c from "../controllers/tenant.controller.js";
import * as wf from "../controllers/workflow.controller.js";
import * as lc from "../controllers/lifecycle.controller.js";
import { documentUpload } from "../middlewares/upload.middleware.js";

/** Public company branding and open jobs. */
export const tenantRoutes = Router({ mergeParams: true });

tenantRoutes.get("/", c.getTenant);
tenantRoutes.get("/jobs", c.listJobs);
tenantRoutes.get("/jobs/:ref", c.getJob);
tenantRoutes.get("/jobs-draft", c.getJobDraft);
tenantRoutes.post("/jobs-draft", c.saveJobDraft);
tenantRoutes.post("/jobs-publish", c.publishJobDirect);

tenantRoutes.post("/notifications/send-email", c.sendNotificationEmail);
tenantRoutes.post("/ai-generate-assessment-round", c.aiGenerateAssessmentRound);
tenantRoutes.post("/ai-evaluate-assignment", c.aiEvaluateAssignment);
tenantRoutes.post("/ai-evaluate-resume", c.aiEvaluateResume);

// Shared cross-browser Admin & Candidate state sync
tenantRoutes.get("/admin-state", c.getSharedAdminState);
tenantRoutes.put("/admin-state", c.saveSharedAdminState);

// Proctoring telemetry management
tenantRoutes.post("/proctoring/telemetry", c.recordProctoringTelemetry);
tenantRoutes.get("/proctoring/telemetry/:candidateId?", c.getProctoringTelemetry);
tenantRoutes.post("/proctoring/object-detect", c.detectProctoringObjects);

// Interview Slots Management
tenantRoutes.get("/interview-slots", c.getInterviewSlots);
tenantRoutes.post("/interview-slots", c.saveInterviewSlots);
tenantRoutes.post("/interview-slots/reschedule", c.rescheduleInterviewSlot);
tenantRoutes.post("/interview-slots/cancel", c.cancelInterviewSlot);
tenantRoutes.post("/interview-slots/complete", c.completeInterviewSlot);
tenantRoutes.post("/interview-room-token", c.createInterviewRoomToken);

// End-to-End 3-Round Recruitment Workflow API
tenantRoutes.get("/workflow/applications", wf.getWorkflowApplications);
tenantRoutes.get("/workflow/emails", wf.getWorkflowEmailLogs);
tenantRoutes.post("/workflow/applications/:appId/screening/submit", wf.submitScreeningAuto);
tenantRoutes.post("/workflow/applications/:appId/round1/book-slot", wf.bookRound1Slot);
tenantRoutes.post("/workflow/applications/:appId/round1/configure", wf.configureRound1);
tenantRoutes.get("/workflow/applications/:appId/round1", wf.getRound1State);
tenantRoutes.post("/workflow/applications/:appId/round1/submit", wf.submitRound1);
tenantRoutes.post("/workflow/applications/:appId/round1/hold", wf.holdRound1Assessment);
tenantRoutes.post("/workflow/applications/:appId/round1/resume", wf.resumeRound1Assessment);
tenantRoutes.post("/workflow/applications/:appId/round1/terminate", wf.terminateRound1Application);
tenantRoutes.post("/workflow/applications/:appId/round1/review", wf.reviewRound1);
tenantRoutes.post("/workflow/applications/:appId/round2/generate", wf.generateRound2Project);
tenantRoutes.put("/workflow/applications/:appId/round2/task", wf.updateAndApproveRound2Task);
tenantRoutes.post("/workflow/applications/:appId/round2/schedule", wf.scheduleRound2);
tenantRoutes.get("/workflow/applications/:appId/round2", wf.getRound2State);
tenantRoutes.post("/workflow/applications/:appId/round2/start", wf.startRound2);
tenantRoutes.post("/workflow/applications/:appId/round2/run-sandbox", wf.runRound2Sandbox);
tenantRoutes.post("/workflow/applications/:appId/round2/submit", wf.submitRound2);
tenantRoutes.post("/workflow/applications/:appId/round2/decision", wf.decideRound2);
tenantRoutes.post("/workflow/applications/:appId/round3/schedule", wf.scheduleRound3);
tenantRoutes.post("/workflow/applications/:appId/round3/attendance", wf.recordRound3Attendance);
tenantRoutes.post("/workflow/applications/:appId/round3/feedback", wf.saveRound3Feedback);
tenantRoutes.post("/workflow/applications/:appId/round3/decision", wf.decideRound3);

// AI Offer Letter, Dynamic Documents, Onboarding Negotiation & HR Payroll Lifecycle API
tenantRoutes.get("/lifecycle/state", lc.getLifecycleState);
tenantRoutes.post("/lifecycle/offer-template", documentUpload.single("file"), lc.uploadOfferTemplate);
tenantRoutes.post("/lifecycle/offers/generate", lc.generateOfferForCandidate);
tenantRoutes.get("/lifecycle/offers/:offerId/pdf", lc.downloadOfferPdf);
tenantRoutes.post("/lifecycle/offers/:offerId/approve-send", lc.approveAndSendOffer);
tenantRoutes.post("/lifecycle/offers/:offerId/candidate-respond", lc.candidateRespondOffer);
tenantRoutes.get("/lifecycle/document-configs", lc.getDocumentConfigs);
tenantRoutes.put("/lifecycle/document-configs", lc.saveDocumentConfigs);
tenantRoutes.post("/lifecycle/documents/upload", documentUpload.single("file"), lc.uploadCandidateDocument);
tenantRoutes.post("/lifecycle/documents/:taskId/verify", lc.verifyCandidateDocument);
tenantRoutes.post("/lifecycle/onboarding/:appId/propose-date", lc.proposeJoiningDate);
tenantRoutes.post("/lifecycle/onboarding/:appId/candidate-date-action", lc.candidateJoiningDateAction);
tenantRoutes.post("/lifecycle/onboarding/:appId/hr-date-decision", lc.hrJoiningDateDecision);
tenantRoutes.put("/lifecycle/payroll/:payrollId/employee", lc.updatePayrollEmployee);
tenantRoutes.post("/lifecycle/payroll/:appId/ai-autofill", lc.triggerAiPayrollAutofill);

// Tenant API Key Management & Job Publish Sync
tenantRoutes.get("/api-keys", c.listTenantApiKeys);
tenantRoutes.post("/api-keys", c.createTenantApiKey);
tenantRoutes.delete("/api-keys/:id/revoke", c.revokeTenantApiKey);
tenantRoutes.patch("/api-keys/:id/origins", c.updateTenantApiKeyOrigins);
tenantRoutes.post("/jobs/:id/publish-toggle", c.toggleJobExternalPublish);

// AI-First Screening Questions & Policy (Talentra Score)
tenantRoutes.get("/jobs/:jobId/screening-questions", c.getJobScreeningQuestions);
tenantRoutes.put("/jobs/:jobId/screening-questions", c.saveJobScreeningQuestions);
tenantRoutes.post("/jobs/:jobId/screening-questions/regenerate", c.regenerateJobScreeningQuestions);
tenantRoutes.post("/jobs/:jobId/screening-questions/:questionId/revert", c.revertJobScreeningQuestion);
tenantRoutes.get("/jobs/:jobId/mcq-bank", c.getJobMcqBankHandler);
tenantRoutes.get("/jobs/:jobId/mcq-bank/draw", c.drawJobMcqBankHandler);
tenantRoutes.post("/jobs/:jobId/mcq-bank/generate", c.generateJobMcqBankHandler);
tenantRoutes.put("/jobs/:jobId/mcq-bank/curate", c.curateJobMcqBankHandler);
tenantRoutes.post("/workflow/applications/:appId/screening/override-score", wf.overrideScreeningScore);
