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
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      res.status(409).json({ error: { code: "already_exists" } });
      return;
    }
    if (err.code === "P1001" || err.code === "P1003" || err.code === "P2021" || err.code === "P2010") {
      logger.error({ err, prismaCode: err.code, path: req.path }, "tenant database unavailable or schema missing");
      res.status(503).json({
        error: {
          code: err.code === "P2021" ? "tenant_db_schema_missing" : "tenant_db_unavailable",
          message: "Workspace database is unavailable or needs schema initialization.",
        },
      });
      return;
    }
  }
  if (err instanceof Prisma.PrismaClientInitializationError) {
    logger.error({ err, errorCode: err.errorCode, path: req.path }, "database initialization error");
    res.status(503).json({
      error: {
        code: "tenant_db_unavailable",
        prismaCode: err.errorCode || undefined,
        message: "Unable to connect to workspace database.",
      },
    });
    return;
  }
  const pgCode = (err as any)?.code || (err as any)?.cause?.code;
  if (pgCode === "42501" || /permission denied/i.test(String(err?.message || ""))) {
    logger.error({ err, pgCode, path: req.path }, "database permission denied");
    res.status(503).json({
      error: {
        code: "tenant_db_permission_denied",
        message: "Database user lacks required table privileges for this workspace.",
      },
    });
    return;
  }
  if (pgCode === "42P01") {
    logger.error({ err, pgCode, path: req.path }, "database relation missing");
    res.status(503).json({
      error: {
        code: "tenant_db_schema_missing",
        message: "Workspace database tables are missing or out of date.",
      },
    });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ error: { code: "payload_too_large" } });
    return;
  }
  logger.error({ err, path: req.path }, "unhandled error");
  res.status(500).json({ error: { code: "internal_error" } });
};
