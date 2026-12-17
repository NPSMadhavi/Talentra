import { Router } from "express";
import * as c from "../controllers/superAdmin.controller.js";
import { noStoreAuthHeaders } from "../middlewares/auth.middleware.js";

export const superAdminRoutes = Router();
superAdminRoutes.use(noStoreAuthHeaders);

superAdminRoutes.post("/login", c.superAdminLogin);
superAdminRoutes.get("/me", c.superAdminMe);
superAdminRoutes.post("/logout", c.superAdminLogout);

superAdminRoutes.use(c.requireSuperAdmin);
superAdminRoutes.get("/companies", c.listCompanies);
superAdminRoutes.post("/companies", c.createCompany);
superAdminRoutes.patch("/companies/:id", c.updateCompany);
superAdminRoutes.delete("/companies/:id", c.deleteCompany);
superAdminRoutes.patch("/companies/:id/status", c.updateCompanyStatus);
superAdminRoutes.get("/companies/:id/health", c.getCompanyDbHealth);
superAdminRoutes.post("/companies/:id/reset-admin-password", c.resetCompanyAdminPassword);
superAdminRoutes.get("/super-admins", c.listSuperAdmins);
superAdminRoutes.post("/super-admins", c.createSuperAdmin);
superAdminRoutes.patch("/super-admins/:id", c.updateSuperAdmin);
superAdminRoutes.delete("/super-admins/:id", c.deleteSuperAdmin);
superAdminRoutes.patch("/super-admins/:id/status", c.updateSuperAdminStatus);
