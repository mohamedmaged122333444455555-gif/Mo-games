export type DefaultGameCategory =
  | 'action'
  | 'adventure'
  | 'puzzle'
  | 'racing'
  | 'sports'
  | 'strategy';

export type GameCategory = string;

export type GameSourceType = 'zip' | 'url';

export type GameStatus = 'published' | 'hidden';

export type GameOrientation = 'responsive' | 'landscape' | 'portrait';

export type DeviceCompatibility = 'both' | 'mobile' | 'desktop';

export type CatalogSortMode =
  | 'smart'
  | 'popular'
  | 'most_liked'
  | 'recent'
  | 'manual';

export type DeviceTarget = 'mobile' | 'desktop';

export type Language = 'ar' | 'en';

export interface GameRecord {
  id: string;
  title: string;
  description: string;
  developerName?: string;
  version?: string;
  releaseNotes?: string;
  category: GameCategory;
  coverUrl: string;
  entryUrl: string;
  sourceType?: GameSourceType;
  zipFileName: string;
  zipSizeBytes: number;
  fileCount: number;
  status: GameStatus;
  orientation: GameOrientation;
  deviceCompatibility: DeviceCompatibility;
  sortOrder: number;
  playsCount: number;
  likesCount: number;
  dislikesCount?: number;
  impressionsCount?: number;
  totalPlayDurationSec?: number;
  playSessionsCount?: number;
  maxPlayDurationSec?: number;
  reportsCount?: number;
  ownerUid: string;
  createdAt: string;
  updatedAt: string;
}

export type GameReportReason =
  | 'not_loading'
  | 'controls_broken'
  | 'lag_performance'
  | 'inappropriate'
  | 'other';

export type GameReportStatus = 'open' | 'resolved';

export interface GameReportRecord {
  id: string;
  gameId: string;
  gameTitle: string;
  reason: GameReportReason;
  details: string;
  deviceTarget: DeviceTarget;
  status: GameReportStatus;
  createdAt: string;
  resolvedAt?: string;
}

export const VALID_REPORT_REASONS: readonly GameReportReason[] = [
  'not_loading',
  'controls_broken',
  'lag_performance',
  'inappropriate',
  'other',
];

export interface RecentPlayEntry {
  gameId: string;
  title: string;
  category: GameCategory;
  coverUrl: string;
  playCount: number;
  lastPlayedAt: string;
}

export type AdPlacement = 'player_overlay' | 'player_banner';

export interface GameAdRecord {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  targetUrl: string;
  placement: AdPlacement;
  active: boolean;
  impressions: number;
  clicks: number;
  createdAt: string;
}

export interface SiteSettings {
  telegramUrl: string;
  supportUrl: string;
  supportNote: string;
  telegramClicks: number;
  developerName?: string;
  developerBio?: string;
}

export interface CategoryDefinition {
  id: GameCategory;
  labelAr: string;
  labelEn: string;
  isCustom?: boolean;
}

export interface DeveloperDefinition {
  id: string;
  name: string;
  isCustom?: boolean;
}

export type UserRole = 'user' | 'admin';

export type AuthProviderType = 'password' | 'google';

export interface PublicUserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string;
  photoUrl: string;
  role: UserRole;
  provider: AuthProviderType;
  emailVerified: boolean;
  createdAt: string;
}

export const GAME_CATEGORIES: CategoryDefinition[] = [
  { id: 'action', labelAr: 'أكشن', labelEn: 'Action' },
  { id: 'adventure', labelAr: 'مغامرات', labelEn: 'Adventure' },
  { id: 'puzzle', labelAr: 'ذكاء', labelEn: 'Puzzle' },
  { id: 'racing', labelAr: 'سباق', labelEn: 'Racing' },
  { id: 'sports', labelAr: 'رياضة', labelEn: 'Sports' },
  { id: 'strategy', labelAr: 'استراتيجية', labelEn: 'Strategy' },
];

export const VALID_CATEGORY_IDS: readonly string[] = [
  'action',
  'adventure',
  'puzzle',
  'racing',
  'sports',
  'strategy',
];

export const VALID_ORIENTATIONS: readonly GameOrientation[] = [
  'responsive',
  'landscape',
  'portrait',
];

export const VALID_DEVICE_COMPATIBILITIES: readonly DeviceCompatibility[] = [
  'both',
  'mobile',
  'desktop',
];

export const GAME_LIMITS = {
  MAX_TITLE_LENGTH: 120,
  MAX_DESCRIPTION_LENGTH: 2000,
  MAX_DEVELOPER_NAME_LENGTH: 80,
  MAX_DEVELOPER_BIO_LENGTH: 500,
  MAX_VERSION_LENGTH: 32,
  MAX_RELEASE_NOTES_LENGTH: 400,
  MAX_CATEGORY_LABEL_LENGTH: 40,
  MAX_GAME_URL_LENGTH: 1000,
  MAX_COVER_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_ZIP_SIZE_BYTES: 50 * 1024 * 1024, // 50 MB
  MAX_UNCOMPRESSED_BYTES: 150 * 1024 * 1024, // 150 MB
  MAX_ZIP_FILES: 2000,
} as const;

export function isValidCategoryId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 48 &&
    /^[a-z0-9_\-]+$/.test(id)
  );
}

export function slugifyCategoryId(rawLabel: string, fallbackPrefix = 'cat'): string {
  const ascii = rawLabel
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  if (ascii.length >= 2) {
    return ascii;
  }
  const suffix = Date.now().toString(36).slice(-6);
  return `${fallbackPrefix}_${suffix}`;
}

export interface ValidationResult {
  valid: boolean;
  errorCode?:
    | 'TITLE_REQUIRED'
    | 'TITLE_TOO_LONG'
    | 'DESCRIPTION_TOO_LONG'
    | 'INVALID_CATEGORY';
}

export function validateGameMetadata(input: {
  title: string;
  description: string;
  category: string;
  validCategoryIds?: readonly string[];
}): ValidationResult {
  const title = input.title.trim();
  const description = input.description.trim();
  const category = input.category.trim();

  if (!title) {
    return { valid: false, errorCode: 'TITLE_REQUIRED' };
  }
  if (title.length > GAME_LIMITS.MAX_TITLE_LENGTH) {
    return { valid: false, errorCode: 'TITLE_TOO_LONG' };
  }
  if (description.length > GAME_LIMITS.MAX_DESCRIPTION_LENGTH) {
    return { valid: false, errorCode: 'DESCRIPTION_TOO_LONG' };
  }
  const allowedCategories = input.validCategoryIds;
  if (allowedCategories && allowedCategories.length > 0) {
    if (!allowedCategories.includes(category)) {
      return { valid: false, errorCode: 'INVALID_CATEGORY' };
    }
  } else if (!isValidCategoryId(category)) {
    return { valid: false, errorCode: 'INVALID_CATEGORY' };
  }
  return { valid: true };
}

export function normalizeGameOrientation(raw: unknown): GameOrientation {
  return VALID_ORIENTATIONS.includes(raw as GameOrientation)
    ? (raw as GameOrientation)
    : 'responsive';
}

export function normalizeDeviceCompatibility(raw: unknown): DeviceCompatibility {
  return VALID_DEVICE_COMPATIBILITIES.includes(raw as DeviceCompatibility)
    ? (raw as DeviceCompatibility)
    : 'both';
}

export function isValidResourceId(id: string): boolean {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    /^[a-zA-Z0-9_\-]+$/.test(id)
  );
}

export function isSafeActionUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/play/') || trimmed === '/') return true;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tg:'
    );
  } catch {
    return false;
  }
}

export function isSafeExternalGameUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > GAME_LIMITS.MAX_GAME_URL_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}
