import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as c from "../controllers/publicCareers.controller.js";
import { apiKeyAuth } from "../middlewares/apiKeyAuth.middleware.js";
import { documentUpload } from "../middlewares/upload.middleware.js";

const publicCareerLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

export const publicCareersRoutes = Router();

publicCareersRoutes.use(publicCareerLimiter, apiKeyAuth);
publicCareersRoutes.options("*", (_req, res) => res.status(204).end());
publicCareersRoutes.get("/jobs", c.listPublicJobs);
publicCareersRoutes.get("/jobs/:jobId", c.getPublicJob);
publicCareersRoutes.post("/jobs/:jobId/apply", documentUpload.single("resume"), c.applyPublicJob);
