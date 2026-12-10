/** Stable machine-readable error codes returned as { error: { code, message, details? } }. */
export const ERROR_CODES = {
  VALIDATION: 400, BAD_JSON: 400, UNAUTHENTICATED: 401, INVALID_CREDENTIALS: 401, FORBIDDEN: 403, CSRF: 403,
  NOT_FOUND: 404, EMAIL_TAKEN: 409, CONFLICT: 409, RATE_LIMITED: 429, PAYMENTS_NOT_CONFIGURED: 503, INTERNAL: 500,
} as const;
export type ErrorCode = keyof typeof ERROR_CODES;
export interface ApiErrorBody { error: { code: ErrorCode | string; message: string; details?: unknown } }
