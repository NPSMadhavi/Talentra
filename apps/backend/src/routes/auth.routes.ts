import { Router } from "express";
import * as c from "../controllers/auth.controller.js";
import { noStoreAuthHeaders, requireUser } from "../middlewares/auth.middleware.js";
import {
  candidateLoginLimiter,
  candidateRegisterLimiter,
  emailCodeLimiter,
  passwordLoginLimiter,
  passwordResetLimiter,
} from "../middlewares/rateLimit.middleware.js";

/** Sign-in (OIDC + email codes), session and identity linking. */
export const authRoutes = Router({ mergeParams: true });
authRoutes.use(noStoreAuthHeaders);

authRoutes.get("/providers", c.getProviders);
authRoutes.get("/me", c.getCurrentUser);
authRoutes.patch("/me/timezone", requireUser, c.updateTimezone);
authRoutes.post("/logout", c.logout);
authRoutes.get("/oidc/:provider/start", c.startOidc);
authRoutes.get("/oidc/:provider/callback", c.oidcCallback);
authRoutes.get("/intents/:id", c.getIntent);
authRoutes.post("/intents/:id/confirm", requireUser, c.confirmIntent);
authRoutes.delete("/identities/:provider", requireUser, c.unlinkIdentity);
authRoutes.post("/email/request", emailCodeLimiter, c.requestEmailCode);
authRoutes.post("/email/verify", emailCodeLimiter, c.verifyEmailCode);
authRoutes.post("/password/login", passwordLoginLimiter, c.loginWithPassword);
authRoutes.post("/password/reset/request", passwordResetLimiter, c.requestPasswordReset);
authRoutes.post("/password/reset", passwordResetLimiter, c.resetPassword);
authRoutes.post("/candidate/register/code", candidateRegisterLimiter, emailCodeLimiter, c.requestCandidateRegisterCode);
authRoutes.post("/candidate/register", candidateRegisterLimiter, c.registerCandidate);
authRoutes.post("/candidate/login", candidateLoginLimiter, c.loginCandidate);
authRoutes.post("/candidate/password/forgot", passwordResetLimiter, c.requestCandidatePasswordReset);
authRoutes.post("/candidate/password/reset", passwordResetLimiter, c.resetCandidatePassword);
