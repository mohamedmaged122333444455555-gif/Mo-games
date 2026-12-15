export const USERNAME_LIMITS = {
  MIN_LENGTH: 3,
  MAX_LENGTH: 24,
  MAX_DISPLAY_NAME_LENGTH: 80,
  MAX_EMAIL_LENGTH: 160,
  MIN_PASSWORD_LENGTH: 6,
  MAX_PASSWORD_LENGTH: 128,
} as const;

export const RESERVED_USERNAME_KEYS = new Set<string>([
  'admin',
  'administrator',
  'root',
  'system',
  'support',
  'moderator',
  'mod',
  'staff',
  'mogames',
  'mo_games',
  'mo-games',
  'official',
]);

export type UsernameValidationReason =
  | 'empty'
  | 'too_short'
  | 'too_long'
  | 'invalid_chars'
  | 'reserved';

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  key: string;
  skeleton: string;
  reason?: UsernameValidationReason;
}

export interface UsernameCollisionCheck {
  available: boolean;
  conflictType?: 'exact' | 'similar';
}

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^@+/, '');
}

export function toUsernameKey(raw: string): string {
  return normalizeUsername(raw).toLowerCase();
}

/**
 * Computes a separator-insensitive skeleton so lookalike variants such as
 * "ahmed_1", "ahmed-1", "ahmed.1", and "ahmed1" are treated as colliding/similar.
 */
export function toUsernameSkeleton(raw: string): string {
  return toUsernameKey(raw).replace(/[._\-]+/g, '');
}

export function validateUsername(raw: string): UsernameValidationResult {
  const normalized = normalizeUsername(raw);
  const key = normalized.toLowerCase();
  const skeleton = key.replace(/[._\-]+/g, '');

  if (!normalized) {
    return { valid: false, normalized, key, skeleton, reason: 'empty' };
  }
  if (normalized.length < USERNAME_LIMITS.MIN_LENGTH) {
    return { valid: false, normalized, key, skeleton, reason: 'too_short' };
  }
  if (normalized.length > USERNAME_LIMITS.MAX_LENGTH) {
    return { valid: false, normalized, key, skeleton, reason: 'too_long' };
  }
  if (
    !/^[a-zA-Z0-9._\-]+$/.test(normalized) ||
    normalized.startsWith('.') ||
    normalized.endsWith('.') ||
    normalized.includes('..') ||
    !skeleton
  ) {
    return { valid: false, normalized, key, skeleton, reason: 'invalid_chars' };
  }
  if (RESERVED_USERNAME_KEYS.has(key) || RESERVED_USERNAME_KEYS.has(skeleton)) {
    return { valid: false, normalized, key, skeleton, reason: 'reserved' };
  }
  return { valid: true, normalized, key, skeleton };
}

export function checkUsernameCollision(
  candidate: string,
  existingUsers: ReadonlyArray<{ id: string; username?: string }>,
  excludeUserId?: string
): UsernameCollisionCheck {
  const candidateKey = toUsernameKey(candidate);
  const candidateSkeleton = toUsernameSkeleton(candidate);
  if (!candidateKey) {
    return { available: false, conflictType: 'exact' };
  }

  for (const user of existingUsers) {
    if (excludeUserId && user.id === excludeUserId) continue;
    const existingRaw = typeof user.username === 'string' ? user.username : '';
    if (!existingRaw.trim()) continue;

    const existingKey = toUsernameKey(existingRaw);
    if (existingKey === candidateKey) {
      return { available: false, conflictType: 'exact' };
    }

    const existingSkeleton = toUsernameSkeleton(existingRaw);
    if (candidateSkeleton && existingSkeleton && existingSkeleton === candidateSkeleton) {
      return { available: false, conflictType: 'similar' };
    }
  }

  return { available: true };
}

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const normalized = normalizeEmail(raw);
  if (!normalized || normalized.length > USERNAME_LIMITS.MAX_EMAIL_LENGTH) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function isOwnerAdminEmail(
  email: string | null | undefined,
  ownerEmail: string
): boolean {
  const normalizedEmail = normalizeEmail(email || '');
  const normalizedOwner = normalizeEmail(ownerEmail);
  return Boolean(normalizedEmail && normalizedOwner && normalizedEmail === normalizedOwner);
}
