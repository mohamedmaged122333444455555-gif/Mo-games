export type GameCategory =
  | 'action'
  | 'adventure'
  | 'puzzle'
  | 'racing'
  | 'sports'
  | 'strategy';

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
  category: GameCategory;
  coverUrl: string;
  entryUrl: string;
  zipFileName: string;
  zipSizeBytes: number;
  fileCount: number;
  status: GameStatus;
  orientation: GameOrientation;
  deviceCompatibility: DeviceCompatibility;
  sortOrder: number;
  playsCount: number;
  likesCount: number;
  ownerUid: string;
  createdAt: string;
  updatedAt: string;
}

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
}

export interface CategoryDefinition {
  id: GameCategory;
  labelAr: string;
  labelEn: string;
}

export const GAME_CATEGORIES: CategoryDefinition[] = [
  { id: 'action', labelAr: 'أكشن', labelEn: 'Action' },
  { id: 'adventure', labelAr: 'مغامرات', labelEn: 'Adventure' },
  { id: 'puzzle', labelAr: 'ذكاء', labelEn: 'Puzzle' },
  { id: 'racing', labelAr: 'سباق', labelEn: 'Racing' },
  { id: 'sports', labelAr: 'رياضة', labelEn: 'Sports' },
  { id: 'strategy', labelAr: 'استراتيجية', labelEn: 'Strategy' },
];

export const VALID_CATEGORY_IDS: readonly GameCategory[] = [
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
  MAX_COVER_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_ZIP_SIZE_BYTES: 50 * 1024 * 1024, // 50 MB
  MAX_UNCOMPRESSED_BYTES: 150 * 1024 * 1024, // 150 MB
  MAX_ZIP_FILES: 2000,
} as const;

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
}): ValidationResult {
  const title = input.title.trim();
  const description = input.description.trim();

  if (!title) {
    return { valid: false, errorCode: 'TITLE_REQUIRED' };
  }
  if (title.length > GAME_LIMITS.MAX_TITLE_LENGTH) {
    return { valid: false, errorCode: 'TITLE_TOO_LONG' };
  }
  if (description.length > GAME_LIMITS.MAX_DESCRIPTION_LENGTH) {
    return { valid: false, errorCode: 'DESCRIPTION_TOO_LONG' };
  }
  if (!VALID_CATEGORY_IDS.includes(input.category as GameCategory)) {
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
