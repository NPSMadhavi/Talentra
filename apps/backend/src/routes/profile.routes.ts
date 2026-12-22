import { Router } from "express";
import * as c from "../controllers/profile.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";
import { resumeUpload } from "../middlewares/upload.middleware.js";

/** Candidate details for this company. */
export const profileRoutes = Router({ mergeParams: true });
profileRoutes.use(requireUser);

profileRoutes.get("/", c.getProfile);
profileRoutes.put("/", c.saveProfile);
profileRoutes.post("/resume", resumeUpload.single("file"), c.uploadProfileResume);
profileRoutes.delete("/resume", c.removeProfileResume);
profileRoutes.get("/location", c.reverseGeocode);
