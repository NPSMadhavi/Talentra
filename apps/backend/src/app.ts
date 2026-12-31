import cookieParser from "cookie-parser";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import helmet from "helmet";
import pino from "pino";
import { pinoHttp } from "pino-http";
import { env, isProd } from "./config/env.js";
import { csrfGuard, loadSession } from "./middlewares/auth.middleware.js";
import { attachTenantDbContext } from "./middlewares/tenantDb.middleware.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";
import { apiLimiter } from "./middlewares/rateLimit.middleware.js";
import { apiRouter } from "./routes/index.js";
import { authRoutes } from "./routes/auth.routes.js";
import { labRoutes } from "./routes/lab.routes.js";
import { publicCareersRoutes } from "./routes/publicCareers.routes.js";
import { serveEmbedScript } from "./controllers/publicCareers.controller.js";
import { logger, redactUrlQuery } from "./utils/logger.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  if (isProd) app.set("trust proxy", 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", "https://cdn.jsdelivr.net", "blob:"],
          connectSrc: [
            "'self'",
            "http://127.0.0.1:4899",
            "http://localhost:4899",
            "https://cdn.jsdelivr.net",
            "https://storage.googleapis.com",
            "wss:",
            "ws:",
            "https:",
            "blob:",
            "data:",
          ],
          imgSrc: ["'self'", "data:", "blob:", "https:"],
          mediaSrc: ["'self'", "blob:", "data:"],
          workerSrc: ["'self'", "blob:", "https://cdn.jsdelivr.net"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "data:", "https://fonts.gstatic.com"],
        },
      },
    }),
  );
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url === "/api/health" },
      serializers: {
        req(req) {
          const serialized = pino.stdSerializers.req(req);
          const safeQuery =
            serialized.query && typeof serialized.query === "object"
              ? Object.fromEntries(Object.keys(serialized.query).map((k) => [k, "[REDACTED]"]))
              : undefined;
          return {
            ...serialized,
            url: redactUrlQuery(serialized.url),
            ...(safeQuery ? { query: safeQuery } : {}),
          };
        },
      },
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  // Public External Career Page API & embeddable widget (X-API-Key authenticated, no CSRF cookie)
  app.use("/api/public/v1/careers", publicCareersRoutes);
  app.get("/embed/careers.js", serveEmbedScript);
  app.use("/api", apiLimiter, attachTenantDbContext, loadSession, csrfGuard);

  app.use("/api/proctor-lab", apiLimiter, attachTenantDbContext, loadSession, labRoutes);
  app.use("/api/lab", apiLimiter, attachTenantDbContext, loadSession, labRoutes);
  app.use("/api", apiRouter);
  app.use("/proctor-lab", apiLimiter, attachTenantDbContext, loadSession, labRoutes);
  // Also mount /auth and /health at root for compatibility with external provider redirects
  app.use("/auth", apiLimiter, attachTenantDbContext, loadSession, csrfGuard, authRoutes);
  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api", notFoundHandler);

  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const candidateDistDir = path.resolve(__dirname, "../../candidate-portal/dist");
  const candidateIndex = path.join(candidateDistDir, "index.html");

  if (fs.existsSync(candidateDistDir)) {
    app.use(express.static(candidateDistDir, { index: "index.html" }));
    app.get("*", (req, res, next) => {
      if (
        req.path.startsWith("/api") ||
        req.path.startsWith("/proctor-lab") ||
        req.path.startsWith("/auth") ||
        req.path.startsWith("/assets/")
      ) {
        return next();
      }
      if (!fs.existsSync(candidateIndex)) return next();
      res.sendFile(candidateIndex);
    });
  }

  app.use(errorHandler);

  logger.info({ web: env.WEB_ORIGIN }, "app configured");
  return app;
}
