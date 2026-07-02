/**
 * Response helpers that reproduce Laravel's serialization exactly.
 */

/**
 * Format a Date the way Laravel/Carbon serializes datetimes in JSON:
 * ISO-8601 in UTC with 6 microsecond digits, e.g. `2026-01-11T17:24:31.000000Z`.
 * (JS Date only has millisecond precision, so the last 3 digits are always 0.)
 */
export function laravelDate(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const date = value instanceof Date ? value : new Date(value);
  return date.toISOString().replace(/\.(\d{3})Z$/, '.$1000Z');
}

/** The shared API envelope used by every Laravel API controller. */
export interface ApiEnvelope<T = unknown> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
}

export function envelope<T>(data: T, statusCode = 200, message = 'Success'): ApiEnvelope<T> {
  return { success: true, statusCode, message, data };
}

export function errorEnvelope(statusCode: number, message: string, data: unknown = []): ApiEnvelope {
  return { success: false, statusCode, message, data };
}

/**
 * Serialize a TelegramUser Prisma row exactly like the Eloquent model's
 * default JSON output: snake_case keys, boolean `is_active`, Laravel dates,
 * and NO computed accessors (full_name / display_name).
 */
export function serializeTelegramUser(u: {
  id: number;
  chatId: string;
  firstName: string | null;
  lastName: string | null;
  username: string | null;
  isActive: boolean;
  verifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): Record<string, unknown> {
  return {
    id: u.id,
    chat_id: u.chatId,
    first_name: u.firstName,
    last_name: u.lastName,
    username: u.username,
    is_active: u.isActive,
    verified_at: laravelDate(u.verifiedAt),
    created_at: laravelDate(u.createdAt),
    updated_at: laravelDate(u.updatedAt),
  };
}
