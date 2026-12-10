import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { ERROR_CODES, type ErrorCode } from "@stadia/shared";

export class ApiError extends Error {
  constructor(public code: ErrorCode, message: string, public details?: unknown, public status = ERROR_CODES[code]) { super(message); }
}
export const notFound: RequestHandler = (_req, _res, next) => next(new ApiError("NOT_FOUND", "Route not found"));

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: "VALIDATION", message: "Invalid request", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } });
    return;
  }
  if (err instanceof ApiError) { res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } }); return; }
  if (err?.type === "entity.parse.failed") { res.status(400).json({ error: { code: "BAD_JSON", message: "Malformed JSON body" } }); return; }
  req.log?.error({ err }, "unhandled error");
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong" } });
};
