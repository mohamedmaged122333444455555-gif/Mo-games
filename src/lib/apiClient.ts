import type {
  CategoryDefinition,
  DeveloperDefinition,
  DeviceTarget,
  GameAdRecord,
  GameRecord,
  GameReportReason,
  GameReportRecord,
  GameReportStatus,
  PublicUserProfile,
  SiteSettings,
} from '../types/game.ts';

// In-memory admin token (never stored in localStorage/sessionStorage)
let adminBearerToken: string | null = null;
let onAdminUnauthorizedCallback: (() => void) | null = null;

export function setAdminToken(token: string | null): void {
  adminBearerToken = token;
}

export function getAdminToken(): string | null {
  return adminBearerToken;
}

export function setOnAdminUnauthorized(cb: (() => void) | null): void {
  onAdminUnauthorizedCallback = cb;
}

function adminHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (adminBearerToken) {
    headers['Authorization'] = `Bearer ${adminBearerToken}`;
  }
  return headers;
}

export interface AdminAuthStatus {
  configured: boolean;
  mode: 'env' | 'claimed' | 'unconfigured';
  authenticated: boolean;
  authMethod: 'password' | 'account' | 'google' | null;
}

export interface AuthSessionResponse {
  token: string;
  expiresAt: string;
  method: 'account' | 'google';
  user: PublicUserProfile;
  needsUsername?: boolean;
}

export interface UsernameCheckResponse {
  valid: boolean;
  available: boolean;
  conflictType?: 'exact' | 'similar';
  reason?: string;
  normalized: string;
}

export interface PreviewResponse {
  previewId: string;
  previewUrl: string;
  entryHtmlPath: string;
  zipFileName: string;
  zipSizeBytes: number;
  fileCount: number;
}

export interface AdminGameRecord extends GameRecord {
  adminPreviewUrl?: string;
}

export interface UploadProgressInfo {
  percent: number;
  loadedBytes: number;
  totalBytes: number;
  stage: 'uploading' | 'processing';
}

async function parseJsonOrThrow<T>(res: Response, notifyOn401 = false): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && notifyOn401 && adminBearerToken) {
      setAdminToken(null);
      onAdminUnauthorizedCallback?.();
    }
    const msg = data.errorAr || data.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

function uploadFormDataWithProgress<T>(
  url: string,
  method: 'POST' | 'PATCH',
  formData: FormData,
  onProgress?: (info: UploadProgressInfo) => void,
  notifyOn401 = true
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    if (adminBearerToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${adminBearerToken}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (!onProgress) return;
      const totalBytes = evt.lengthComputable && evt.total > 0 ? evt.total : 0;
      const loadedBytes = evt.loaded || 0;
      const percent =
        totalBytes > 0
          ? Math.min(95, Math.max(8, Math.round((loadedBytes / totalBytes) * 95)))
          : 55;
      onProgress({
        percent,
        loadedBytes,
        totalBytes,
        stage: 'uploading',
      });
    };

    xhr.upload.onload = () => {
      onProgress?.({
        percent: 100,
        loadedBytes: 0,
        totalBytes: 0,
        stage: 'processing',
      });
    };

    xhr.onerror = () => {
      reject(new Error('Network error during upload'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload aborted'));
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = xhr.responseText ? (JSON.parse(xhr.responseText) as Record<string, unknown>) : {};
      } catch {
        data = {};
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        if (xhr.status === 401 && notifyOn401 && adminBearerToken) {
          setAdminToken(null);
          onAdminUnauthorizedCallback?.();
        }
        const msg =
          (typeof data.errorAr === 'string' && data.errorAr) ||
          (typeof data.error === 'string' && data.error) ||
          `Request failed (${xhr.status})`;
        reject(new Error(msg));
        return;
      }
      resolve(data as T);
    };

    xhr.send(formData);
  });
}

export async function fetchPublicGames(): Promise<GameRecord[]> {
  const res = await fetch('/api/games');
  const data = await parseJsonOrThrow<{ games: GameRecord[] }>(res);
  return data.games;
}

export async function fetchPublicCategories(): Promise<CategoryDefinition[]> {
  const res = await fetch('/api/categories');
  const data = await parseJsonOrThrow<{ categories: CategoryDefinition[] }>(res);
  return data.categories;
}

export async function fetchPublicGameById(id: string): Promise<GameRecord> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}`, {
    headers: adminHeaders(),
  });
  const data = await parseJsonOrThrow<{ game: GameRecord }>(res);
  return data.game;
}

export async function recordGamePlay(id: string): Promise<number> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}/play`, {
    method: 'POST',
  });
  const data = await parseJsonOrThrow<{ playsCount: number }>(res);
  return data.playsCount;
}

export async function recordGameImpressions(gameIds: string[]): Promise<void> {
  if (gameIds.length === 0) return;
  await fetch('/api/games/impressions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gameIds: gameIds.slice(0, 60) }),
    keepalive: true,
  }).catch(() => undefined);
}

export async function toggleGameLike(
  id: string,
  action: 'like' | 'unlike',
  removeDislike = false
): Promise<{ likesCount: number; dislikesCount: number }> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}/like`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, removeDislike }),
  });
  return parseJsonOrThrow<{ likesCount: number; dislikesCount: number }>(res);
}

export async function toggleGameDislike(
  id: string,
  action: 'dislike' | 'undislike',
  removeLike = false
): Promise<{ likesCount: number; dislikesCount: number }> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}/dislike`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, removeLike }),
  });
  return parseJsonOrThrow<{ likesCount: number; dislikesCount: number }>(res);
}

export async function recordGameSession(
  id: string,
  durationSec: number
): Promise<{
  totalPlayDurationSec: number;
  playSessionsCount: number;
  maxPlayDurationSec: number;
}> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ durationSec: Math.max(1, Math.round(durationSec)) }),
    keepalive: true,
  });
  return parseJsonOrThrow<{
    totalPlayDurationSec: number;
    playSessionsCount: number;
    maxPlayDurationSec: number;
  }>(res);
}

export async function submitGameReport(
  id: string,
  payload: {
    reason: GameReportReason;
    details: string;
    deviceTarget: DeviceTarget;
  }
): Promise<{ report: GameReportRecord; reportsCount: number }> {
  const res = await fetch(`/api/games/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{ report: GameReportRecord; reportsCount: number }>(res);
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const res = await fetch('/api/settings');
  const data = await parseJsonOrThrow<{ settings: SiteSettings }>(res);
  return data.settings;
}

export async function recordTelegramClick(): Promise<number> {
  const res = await fetch('/api/telegram/click', { method: 'POST' });
  const data = await parseJsonOrThrow<{ telegramClicks: number }>(res);
  return data.telegramClicks;
}

export async function updateAdminSiteSettings(
  payload: Partial<
    Pick<
      SiteSettings,
      'telegramUrl' | 'supportUrl' | 'supportNote' | 'developerName' | 'developerBio'
    >
  >
): Promise<SiteSettings> {
  const res = await fetch('/api/admin/settings', {
    method: 'PATCH',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ settings: SiteSettings }>(res, true);
  return data.settings;
}

export async function fetchPublicAds(): Promise<GameAdRecord[]> {
  const res = await fetch('/api/ads');
  const data = await parseJsonOrThrow<{ ads: GameAdRecord[] }>(res);
  return data.ads;
}

export async function recordAdImpression(adId: string): Promise<void> {
  await fetch(`/api/ads/${encodeURIComponent(adId)}/impression`, {
    method: 'POST',
  }).catch(() => undefined);
}

export async function recordAdClick(adId: string): Promise<void> {
  await fetch(`/api/ads/${encodeURIComponent(adId)}/click`, {
    method: 'POST',
  }).catch(() => undefined);
}

export async function fetchAdminAds(): Promise<GameAdRecord[]> {
  const res = await fetch('/api/admin/ads', {
    headers: adminHeaders(),
  });
  const data = await parseJsonOrThrow<{ ads: GameAdRecord[] }>(res, true);
  return data.ads;
}

export async function createAdminAd(formData: FormData): Promise<GameAdRecord> {
  const res = await fetch('/api/admin/ads', {
    method: 'POST',
    headers: adminHeaders(),
    body: formData,
  });
  const data = await parseJsonOrThrow<{ ad: GameAdRecord }>(res, true);
  return data.ad;
}

export async function updateAdminAd(
  id: string,
  payload: Partial<Pick<GameAdRecord, 'active' | 'placement'>>
): Promise<GameAdRecord> {
  const res = await fetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<{ ad: GameAdRecord }>(res, true);
  return data.ad;
}

export async function deleteAdminAd(id: string): Promise<void> {
  const res = await fetch(`/api/admin/ads/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res, true);
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await fetch('/api/admin/auth/status', {
    headers: adminHeaders(),
  });
  return parseJsonOrThrow<AdminAuthStatus>(res);
}

export async function setupAdminPassword(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonOrThrow<{ token: string }>(res);
  setAdminToken(data.token);
  return data;
}

export async function loginAdminWithPassword(password: string): Promise<{ token: string }> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJsonOrThrow<{ token: string }>(res);
  setAdminToken(data.token);
  return data;
}

export async function checkUsernameAvailability(
  username: string
): Promise<UsernameCheckResponse> {
  const res = await fetch(
    `/api/auth/check-username?username=${encodeURIComponent(username)}`,
    { headers: adminHeaders() }
  );
  return parseJsonOrThrow<UsernameCheckResponse>(res);
}

export async function registerAccount(payload: {
  username: string;
  email: string;
  password: string;
  displayName?: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthSessionResponse>(res);
  setAdminToken(data.token);
  return data;
}

export async function loginWithAccount(payload: {
  identifier: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthSessionResponse>(res);
  setAdminToken(data.token);
  return data;
}

export async function exchangeGoogleIdToken(payload: {
  idToken: string;
  username?: string;
}): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await parseJsonOrThrow<AuthSessionResponse>(res);
  setAdminToken(data.token);
  return data;
}

export async function updateAccountUsername(
  username: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/username', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ username }),
  });
  const data = await parseJsonOrThrow<AuthSessionResponse>(res);
  setAdminToken(data.token);
  return data;
}

export async function mergeAccountWithAdminPassword(
  adminPassword: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/merge-admin', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ adminPassword }),
  });
  const data = await parseJsonOrThrow<AuthSessionResponse>(res);
  setAdminToken(data.token);
  return data;
}

export async function fetchCurrentAccount(): Promise<{
  user: PublicUserProfile | null;
  isAdmin: boolean;
}> {
  const res = await fetch('/api/auth/me', { headers: adminHeaders() });
  return parseJsonOrThrow<{ user: PublicUserProfile | null; isAdmin: boolean }>(res);
}

export async function logoutAdmin(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    headers: adminHeaders(),
  }).catch(() => undefined);
  setAdminToken(null);
}

export async function fetchAdminGames(): Promise<AdminGameRecord[]> {
  const res = await fetch('/api/admin/games', {
    headers: adminHeaders(),
  });
  const data = await parseJsonOrThrow<{ games: AdminGameRecord[] }>(res, true);
  return data.games;
}

export async function previewZipPackage(zipFile: File): Promise<PreviewResponse> {
  const form = new FormData();
  form.append('gameZip', zipFile);
  const res = await fetch('/api/admin/preview', {
    method: 'POST',
    headers: adminHeaders(),
    body: form,
  });
  return parseJsonOrThrow<PreviewResponse>(res, true);
}

export async function createAdminGame(
  formData: FormData,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<GameRecord> {
  if (onProgress) {
    const data = await uploadFormDataWithProgress<{ game: GameRecord }>(
      '/api/admin/games',
      'POST',
      formData,
      onProgress,
      true
    );
    return data.game;
  }
  const res = await fetch('/api/admin/games', {
    method: 'POST',
    headers: adminHeaders(),
    body: formData,
  });
  const data = await parseJsonOrThrow<{ game: GameRecord }>(res, true);
  return data.game;
}

export async function updateAdminGame(
  id: string,
  formData: FormData,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<GameRecord> {
  if (onProgress) {
    const data = await uploadFormDataWithProgress<{ game: GameRecord }>(
      `/api/admin/games/${encodeURIComponent(id)}`,
      'PATCH',
      formData,
      onProgress,
      true
    );
    return data.game;
  }
  const res = await fetch(`/api/admin/games/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: formData,
  });
  const data = await parseJsonOrThrow<{ game: GameRecord }>(res, true);
  return data.game;
}

export async function reorderAdminGames(orderedIds: string[]): Promise<AdminGameRecord[]> {
  const res = await fetch('/api/admin/games/reorder', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ orderedIds }),
  });
  const data = await parseJsonOrThrow<{ games: AdminGameRecord[] }>(res, true);
  return data.games;
}

export async function deleteAdminGame(id: string): Promise<void> {
  const res = await fetch(`/api/admin/games/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res, true);
}

export async function createAdminCategory(payload: {
  labelAr: string;
  labelEn?: string;
}): Promise<{ category: CategoryDefinition; categories: CategoryDefinition[] }> {
  const res = await fetch('/api/admin/categories', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{
    category: CategoryDefinition;
    categories: CategoryDefinition[];
  }>(res, true);
}

export async function deleteAdminCategory(
  id: string
): Promise<{ ok: boolean; categories: CategoryDefinition[] }> {
  const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseJsonOrThrow<{ ok: boolean; categories: CategoryDefinition[] }>(res, true);
}

export async function fetchAdminDevelopers(): Promise<DeveloperDefinition[]> {
  const res = await fetch('/api/admin/developers', {
    headers: adminHeaders(),
  });
  const data = await parseJsonOrThrow<{ developers: DeveloperDefinition[] }>(res, true);
  return data.developers;
}

export async function createAdminDeveloper(payload: {
  name: string;
}): Promise<{ developer: DeveloperDefinition; developers: DeveloperDefinition[] }> {
  const res = await fetch('/api/admin/developers', {
    method: 'POST',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<{
    developer: DeveloperDefinition;
    developers: DeveloperDefinition[];
  }>(res, true);
}

export async function deleteAdminDeveloper(
  id: string
): Promise<{ ok: boolean; developers: DeveloperDefinition[] }> {
  const res = await fetch(`/api/admin/developers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  return parseJsonOrThrow<{ ok: boolean; developers: DeveloperDefinition[] }>(res, true);
}

export async function fetchAdminReports(): Promise<GameReportRecord[]> {
  const res = await fetch('/api/admin/reports', {
    headers: adminHeaders(),
  });
  const data = await parseJsonOrThrow<{ reports: GameReportRecord[] }>(res, true);
  return data.reports;
}

export async function updateAdminReportStatus(
  id: string,
  status: GameReportStatus
): Promise<GameReportRecord> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: adminHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ status }),
  });
  const data = await parseJsonOrThrow<{ report: GameReportRecord }>(res, true);
  return data.report;
}

export async function deleteAdminReport(id: string): Promise<void> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: adminHeaders(),
  });
  await parseJsonOrThrow<{ ok: boolean }>(res, true);
}
