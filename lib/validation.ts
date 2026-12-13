import type { CreatePasteInput } from "./types";

export const MAX_CONTENT_LENGTH = 100_000;
export const MAX_TITLE_LENGTH = 200;
export const MAX_VIEWS_LIMIT = 1_000_000;
export const MAX_EXPIRY_MINUTES = 60 * 24 * 365; // 1 year

export class ValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function firstDefined(body: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    if (body[key] !== undefined && body[key] !== null && body[key] !== "") {
      return body[key];
    }
  }
  return undefined;
}

function toPositiveInt(value: unknown, field: string, max: number): number {
  const num = typeof value === "string" ? Number(value) : value;
  if (typeof num !== "number" || !Number.isInteger(num) || num < 1) {
    throw new ValidationError(`${field} must be a positive whole number.`);
  }
  if (num > max) {
    throw new ValidationError(`${field} must be at most ${max}.`);
  }
  return num;
}

/**
 * Validate and normalise a create-paste request. A few field aliases are
 * accepted (text/body, ttlMinutes, viewLimit...) so API clients are not
 * forced into one naming convention.
 */
export function parseCreateInput(
  body: Record<string, unknown>,
  now = new Date(),
): CreatePasteInput {
  const rawContent = firstDefined(body, ["content", "text", "body"]);
  if (typeof rawContent !== "string" || rawContent.trim().length === 0) {
    throw new ValidationError("Content is required and cannot be empty.");
  }
  if (rawContent.length > MAX_CONTENT_LENGTH) {
    throw new ValidationError(
      `Content is too large. Maximum is ${MAX_CONTENT_LENGTH} characters.`,
      413,
    );
  }

  const rawTitle = firstDefined(body, ["title", "name"]);
  let title: string | null = null;
  if (rawTitle !== undefined) {
    if (typeof rawTitle !== "string") {
      throw new ValidationError("Title must be text.");
    }
    title = rawTitle.trim().slice(0, MAX_TITLE_LENGTH) || null;
  }

  // Expiry by time: either a relative TTL in minutes or an absolute time.
  let expiresAt: Date | null = null;
  const ttl = firstDefined(body, [
    "expiresInMinutes",
    "expiryMinutes",
    "expiresAfterMinutes",
    "ttlMinutes",
    "ttl",
  ]);
  const absolute = firstDefined(body, ["expiresAt", "expiryTime"]);
  if (ttl !== undefined) {
    const minutes = toPositiveInt(ttl, "Expiry", MAX_EXPIRY_MINUTES);
    expiresAt = new Date(now.getTime() + minutes * 60_000);
  } else if (absolute !== undefined) {
    const parsed = new Date(String(absolute));
    if (Number.isNaN(parsed.getTime()) || parsed <= now) {
      throw new ValidationError("expiresAt must be a future date and time.");
    }
    expiresAt = parsed;
  }

  // Expiry by views.
  let maxViews: number | null = null;
  const rawMaxViews = firstDefined(body, [
    "maxViews",
    "viewLimit",
    "maxViewCount",
    "burnAfterViews",
  ]);
  if (rawMaxViews !== undefined) {
    maxViews = toPositiveInt(rawMaxViews, "Maximum views", MAX_VIEWS_LIMIT);
  }

  return { title, content: rawContent, expiresAt, maxViews };
}
