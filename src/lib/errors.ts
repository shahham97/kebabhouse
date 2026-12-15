import { ZodError } from 'zod';
import crypto from 'crypto';

export type DomainErrorCode =
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'UNAUTHORIZED'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'RATE_LIMITED';

export class DomainError extends Error {
  constructor(
    public code: DomainErrorCode,
    message: string,
    public fieldErrors?: Record<string, string[]>,
    public meta?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'DomainError';
  }
}

export class NotFoundError extends DomainError {
  constructor(msg = 'We could not locate the requested item.') {
    super('NOT_FOUND', msg);
  }
}

export class ForbiddenError extends DomainError {
  constructor(msg = 'You do not have access to perform this action.') {
    super('FORBIDDEN', msg);
  }
}

export class UnauthorizedError extends DomainError {
  constructor(msg = 'Please sign in to continue.') {
    super('UNAUTHORIZED', msg);
  }
}

export class ConflictError extends DomainError {
  constructor(msg = 'This request could not be completed because the state has changed. Please refresh and try again.') {
    super('CONFLICT', msg);
  }
}

export class ValidationError extends DomainError {
  constructor(msg = 'Please review your details and try again.', fieldErrors?: Record<string, string[]>) {
    super('VALIDATION', msg, fieldErrors);
  }
}

export class RateLimitedError extends DomainError {
  constructor(
    msg = 'Please pause for a moment before trying again.',
    meta?: Record<string, unknown>
  ) {
    super('RATE_LIMITED', msg, undefined, meta);
  }
}

export type ActionError = {
  code: string;
  message: string;
  requestId: string;
  fieldErrors?: Record<string, string[]>;
  meta?: Record<string, unknown>;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

const FALLBACK_BY_CODE: Record<DomainErrorCode | 'INTERNAL', string> = {
  NOT_FOUND: 'We could not find what you were looking for. Please check your details and try again.',
  FORBIDDEN: 'This action is currently unavailable for your access level.',
  UNAUTHORIZED: 'Please sign in with valid credentials to continue.',
  CONFLICT: 'This item was recently updated. Please refresh the page and try again.',
  VALIDATION: 'Please review the information you entered and try again.',
  RATE_LIMITED: 'Too many requests right now. Please wait a brief moment and try again.',
  INTERNAL: 'We encountered an unexpected issue. Please try again shortly.',
};

/**
 * Patterns that indicate internal system details, environment variables, raw enums,
 * exact equations, exact amounts/integers, or technical stack disclosures that must
 * NEVER be exposed to customers, staff, or administrators in any UI or API error.
 */
const SENSITIVE_OR_RAW_PATTERNS: RegExp[] = [
  // Environment variable names & UPPER_SNAKE_CASE internal enums/constants
  /\b[A-Z]{2,}_[A-Z0-9_]{2,}\b/,
  // Internal framework, DB, payment gateway, or protocol jargon
  /\b(prisma|p20\d{2}|sql|mysql|tidb|zod|json|paymentintent|webhook|stripe-signature|idempotency|tokenhash|metadata|stack|exception|undefined|null|nan|econnrefused|enotfound|etimedout|env|secret|api[_\s-]?key|client[_\s-]?id|publishable)\b/i,
  // Equations, comparison operators, or raw code syntax
  /(>=|<=|===|!==|!=|=>|\{\{|\}\}|`)/,
  // Exact currency figures, percentages, or numeric thresholds/integers
  /(\$[0-9]|€[0-9]|£[0-9]|\b\d+(\.\d+)?\s*(cents?|aud|usd|%|px|kb|mb|bytes?|characters?|chars?|digits?|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|attempts?|strikes?|items?|guests?)\b)/i,
  // Any standalone integer/decimal number inside an error message
  /\b\d+(\.\d+)?\b/,
  // Raw Zod type mismatch phrasing
  /\b(expected\s+\w+,\s*received|invalid\s+enum|invalid\s+type|invalid\s+literal|required\s+at)\b/i,
];

/**
 * Ensures every error message returned to the UI, popups, notifications, or API callers
 * is sophisticated, human-friendly, and free of internal variables, exact numbers/amounts,
 * equations, environment variable names, or raw technical details.
 */
export function sanitizeErrorMessage(
  rawMessage: string | null | undefined,
  code: DomainErrorCode | 'INTERNAL' = 'INTERNAL'
): string {
  const fallback = FALLBACK_BY_CODE[code] ?? FALLBACK_BY_CODE.INTERNAL;
  const trimmed = (rawMessage ?? '').trim();
  if (!trimmed || trimmed.length > 220) {
    return fallback;
  }

  for (const pattern of SENSITIVE_OR_RAW_PATTERNS) {
    if (pattern.test(trimmed)) {
      return fallback;
    }
  }

  return trimmed;
}

export function toActionError(err: unknown): { ok: false; error: ActionError } {
  const requestId = crypto.randomBytes(6).toString('hex');

  if (err instanceof DomainError) {
    const sanitizedFieldErrors = err.fieldErrors
      ? Object.fromEntries(
          Object.entries(err.fieldErrors).map(([k, msgs]) => [
            k,
            msgs.map((m) => sanitizeErrorMessage(m, 'VALIDATION')),
          ])
        )
      : undefined;

    return {
      ok: false,
      error: {
        code: err.code,
        message: sanitizeErrorMessage(err.message, err.code),
        requestId,
        ...(sanitizedFieldErrors ? { fieldErrors: sanitizedFieldErrors } : {}),
        ...(err.meta ? { meta: err.meta } : {}),
      },
    };
  }

  if (err instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of err.issues) {
      const path = issue.path.join('.') || '_form';
      fieldErrors[path] = fieldErrors[path] ?? [];
      fieldErrors[path].push(sanitizeErrorMessage(issue.message, 'VALIDATION'));
    }
    return {
      ok: false,
      error: {
        code: 'VALIDATION',
        message: sanitizeErrorMessage(err.issues[0]?.message, 'VALIDATION'),
        requestId,
        fieldErrors,
      },
    };
  }

  console.error(`[ActionError:${requestId}]`, err);
  return {
    ok: false,
    error: {
      code: 'INTERNAL',
      message: FALLBACK_BY_CODE.INTERNAL,
      requestId,
    },
  };
}
