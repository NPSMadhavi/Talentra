import { Prisma } from "@verity/db";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { MulterError } from "multer";
import { HttpError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

export const notFoundHandler: RequestHandler = (_req, _res, next) => next(new HttpError(404, "route_not_found"));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
    return;
  }
  if (err instanceof MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 422;
    res.status(status).json({ error: { code: err.code === "LIMIT_FILE_SIZE" ? "file_too_large" : "upload_invalid" } });
    return;
  }
  if (Prisma?.PrismaClientKnownRequestError && err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({ error: { code: "already_exists" } });
      return;
    }
    if (["P1001", "P1002", "P1003"].includes(err.code)) {
      logger.error({ prismaCode: err.code, path: req.path }, "database service unavailable");
      res.status(503).json({
        error: {
          code: "database_unavailable",
          message: "Authentication or workspace services are temporarily unavailable.",
        },
      });
      return;
    }
    if (["P2021", "P2022"].includes(err.code)) {
      logger.error({ prismaCode: err.code, path: req.path }, "database schema is not synchronized");
      res.status(503).json({
        error: {
          code: "database_schema_unavailable",
          message: "Authentication or workspace services are temporarily unavailable.",
        },
      });
      return;
    }
  }
  if (Prisma?.PrismaClientInitializationError && err instanceof Prisma.PrismaClientInitializationError) {
    logger.error({ errorCode: err.errorCode, path: req.path }, "database initialization error");
    res.status(503).json({
      error: {
        code: "database_unavailable",
        message: "Authentication or workspace services are temporarily unavailable.",
      },
    });
    return;
  }
  const pgCode = (err as any)?.code || (err as any)?.cause?.code;
  if (pgCode === "42501" || /permission denied/i.test(String(err?.message || ""))) {
    logger.error({ pgCode, path: req.path }, "database permission denied");
    res.status(503).json({
      error: {
        code: "tenant_db_permission_denied",
        message: "Database user lacks required table privileges for this workspace.",
      },
    });
    return;
  }
  if (pgCode === "42P01") {
    logger.error({ pgCode, path: req.path }, "database schema is not synchronized");
    res.status(503).json({
      error: {
        code: "tenant_db_schema_missing",
        message: "Authentication or workspace services are temporarily unavailable.",
      },
    });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ error: { code: "payload_too_large" } });
    return;
  }
  logger.error(
    { errorType: err?.name || "unknown", errorMessage: String(err?.message || ""), path: req.path },
    "unhandled request error",
  );
  res.status(500).json({ error: { code: "internal_error" } });
};
