import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import AdmZip from 'adm-zip';
import dotenv from 'dotenv';
import {
  getApp as getFirebaseAdminApp,
  getApps as getFirebaseAdminApps,
  initializeApp as initializeFirebaseAdminApp,
} from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import {
  GAME_CATEGORIES,
  GAME_LIMITS,
  VALID_CATEGORY_IDS,
  VALID_REPORT_REASONS,
  isSafeActionUrl,
  isSafeExternalGameUrl,
  isValidCategoryId,
  isValidResourceId,
  normalizeDeviceCompatibility,
  normalizeGameOrientation,
  slugifyCategoryId,
  validateGameMetadata,
} from './src/types/game.ts';
import type {
  AdPlacement,
  AuthProviderType,
  CategoryDefinition,
  DeveloperDefinition,
  GameAdRecord,
  GameCategory,
  GameRecord,
  GameReportReason,
  GameReportRecord,
  GameReportStatus,
  GameSourceType,
  GameStatus,
  PublicUserProfile,
  SiteSettings,
  UserRole,
} from './src/types/game.ts';
import {
  USERNAME_LIMITS,
  checkUsernameCollision,
  isOwnerAdminEmail,
  isValidEmail,
  normalizeEmail,
  toUsernameKey,
  toUsernameSkeleton,
  validateUsername,
} from './src/lib/accountLogic.ts';
import { bumpGameVersion } from './src/lib/catalogLogic.ts';
import {
  injectSandboxStorageShim,
  inspectZipEntries,
  isLikelyZipBuffer,
  isStandaloneHtmlFilename,
  resolveConfinedTargetPath,
  shouldIgnoreZipEntry,
} from './src/lib/zipSecurity.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Directories for persisted storage
const STORAGE_ROOT = path.resolve(__dirname, 'storage');
const COVERS_DIR = path.resolve(STORAGE_ROOT, 'covers');
const ADS_DIR = path.resolve(STORAGE_ROOT, 'ads');
const GAMES_DIR = path.resolve(STORAGE_ROOT, 'games');
const PREVIEWS_DIR = path.resolve(STORAGE_ROOT, 'previews');
const CATALOG_FILE = path.resolve(STORAGE_ROOT, 'games.json');
const CATEGORIES_FILE = path.resolve(STORAGE_ROOT, 'categories.json');
const DEVELOPERS_FILE = path.resolve(STORAGE_ROOT, 'developers.json');
const ADS_FILE = path.resolve(STORAGE_ROOT, 'ads.json');
const REPORTS_FILE = path.resolve(STORAGE_ROOT, 'reports.json');
const SETTINGS_FILE = path.resolve(STORAGE_ROOT, 'settings.json');
const ADMIN_AUTH_FILE = path.resolve(STORAGE_ROOT, 'admin-auth.json');
const USERS_FILE = path.resolve(STORAGE_ROOT, 'users.json');

const OWNER_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mmmmmoooooolll39@gmail.com')
  .trim()
  .toLowerCase();

for (const dir of [STORAGE_ROOT, COVERS_DIR, ADS_DIR, GAMES_DIR, PREVIEWS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

function getFirebaseAdminAuthVerifier() {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(cfgPath, 'utf8');
  const cfg = JSON.parse(raw) as { projectId?: string };
  if (!cfg.projectId || cfg.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is not configured.');
  }
  const fbApp = getFirebaseAdminApps().length
    ? getFirebaseAdminApp()
    : initializeFirebaseAdminApp({ projectId: cfg.projectId });
  return getFirebaseAdminAuth(fbApp);
}

// Ephemeral in-memory HMAC secret when not explicitly set
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const PREVIEW_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
const revokedTokens = new Set<string>();

interface AdminCredentialStore {
  salt: string;
  hash: string;
  createdAt: string;
}

interface StoredUserAccount {
  id: string;
  uid?: string;
  username: string;
  usernameLower: string;
  usernameSkeleton: string;
  email: string;
  emailLower: string;
  displayName: string;
  photoUrl: string;
  role: UserRole;
  provider: AuthProviderType;
  emailVerified: boolean;
  passwordSalt?: string;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
}

interface SessionPayload {
  sub: string;
  role: UserRole;
  method: 'password' | 'account' | 'google';
  userId?: string;
  exp: number;
  jti: string;
}

function signToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySignedToken<T extends { exp?: number; jti?: string }>(token: string): T | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBufA = Buffer.from(providedSig, 'utf8');
  const sigBufB = Buffer.from(expectedSig, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
    if (decoded.exp && Date.now() > decoded.exp) {
      return null;
    }
    if (decoded.jti && revokedTokens.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function createAdminSession(sub: string) {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload: SessionPayload = {
    sub,
    role: 'admin',
    method: 'password',
    exp,
    jti: crypto.randomUUID(),
  };
  return {
    token: signToken(payload),
    expiresAt: new Date(exp).toISOString(),
    method: 'password' as const,
  };
}

function createUserSession(account: StoredUserAccount) {
  const exp = Date.now() + SESSION_TTL_MS;
  const method: 'account' | 'google' = account.provider === 'google' ? 'google' : 'account';
  const payload: SessionPayload = {
    sub: account.id,
    role: account.role,
    method,
    userId: account.id,
    exp,
    jti: crypto.randomUUID(),
  };
  return {
    token: signToken(payload),
    expiresAt: new Date(exp).toISOString(),
    method,
    user: serializePublicUser(account),
  };
}

function readUsers(): StoredUserAccount[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUserAccount[]) : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUserAccount[]): void {
  const tmpFile = `${USERS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmpFile, USERS_FILE);
}

function serializePublicUser(user: StoredUserAccount): PublicUserProfile {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    photoUrl: user.photoUrl,
    role: user.role,
    provider: user.provider,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt,
  };
}

function readAdminCreds(): AdminCredentialStore | null {
  try {
    if (!fs.existsSync(ADMIN_AUTH_FILE)) return null;
    const raw = fs.readFileSync(ADMIN_AUTH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as AdminCredentialStore;
    if (parsed?.salt && parsed?.hash) return parsed;
    return null;
  } catch {
    return null;
  }
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString('hex');
}

function verifyEnvOrStoredPassword(password: string): boolean {
  const envPass = process.env.ADMIN_PASSWORD;
  if (envPass && envPass.trim().length > 0) {
    const a = Buffer.from(password, 'utf8');
    const b = Buffer.from(envPass, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const stored = readAdminCreds();
  if (!stored) return false;
  const computed = Buffer.from(hashPassword(password, stored.salt), 'hex');
  const expected = Buffer.from(stored.hash, 'hex');
  return computed.length === expected.length && crypto.timingSafeEqual(computed, expected);
}

// Atomic JSON file read/write for catalog & custom categories
function readCustomCategories(): CategoryDefinition[] {
  try {
    if (!fs.existsSync(CATEGORIES_FILE)) return [];
    const raw = fs.readFileSync(CATEGORIES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>(VALID_CATEGORY_IDS);
    const out: CategoryDefinition[] = [];
    for (const item of parsed as Partial<CategoryDefinition>[]) {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      const labelAr = typeof item?.labelAr === 'string' ? item.labelAr.trim() : '';
      const labelEn = typeof item?.labelEn === 'string' ? item.labelEn.trim() : labelAr;
      if (!isValidCategoryId(id) || seen.has(id) || !labelAr) continue;
      seen.add(id);
      out.push({
        id,
        labelAr: labelAr.slice(0, GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH),
        labelEn: (labelEn || labelAr).slice(0, GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH),
        isCustom: true,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function writeCustomCategories(categories: CategoryDefinition[]): void {
  const tmpFile = `${CATEGORIES_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(categories, null, 2), 'utf8');
  fs.renameSync(tmpFile, CATEGORIES_FILE);
}

function readAllCategories(): CategoryDefinition[] {
  return [...GAME_CATEGORIES, ...readCustomCategories()];
}

function readCustomDevelopers(): DeveloperDefinition[] {
  try {
    if (!fs.existsSync(DEVELOPERS_FILE)) return [];
    const raw = fs.readFileSync(DEVELOPERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: DeveloperDefinition[] = [];
    for (const item of parsed as Partial<DeveloperDefinition>[]) {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!isValidCategoryId(id) || !name) continue;
      const lower = name.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push({
        id,
        name: name.slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH),
        isCustom: true,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function writeCustomDevelopers(developers: DeveloperDefinition[]): void {
  const tmpFile = `${DEVELOPERS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(developers, null, 2), 'utf8');
  fs.renameSync(tmpFile, DEVELOPERS_FILE);
}

function readAllDevelopers(): DeveloperDefinition[] {
  const settings = readSiteSettings();
  const defaultName = (
    settings.developerName ||
    DEFAULT_SITE_SETTINGS.developerName ||
    'محمد ماجد محمد فهمي'
  ).trim();
  const list: DeveloperDefinition[] = [
    {
      id: 'default',
      name: defaultName,
      isCustom: false,
    },
  ];
  const seen = new Set<string>([defaultName.toLowerCase()]);

  for (const dev of readCustomDevelopers()) {
    const key = dev.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push(dev);
    }
  }

  for (const game of readCatalog()) {
    const devName = typeof game.developerName === 'string' ? game.developerName.trim() : '';
    if (!devName) continue;
    const key = devName.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      list.push({
        id: slugifyCategoryId(devName, 'dev'),
        name: devName,
        isCustom: false,
      });
    }
  }

  return list;
}

function readCatalog(): GameRecord[] {
  try {
    if (!fs.existsSync(CATALOG_FILE)) return [];
    const raw = fs.readFileSync(CATALOG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as GameRecord[]).map((g, idx) => ({
      ...g,
      developerName:
        typeof g.developerName === 'string'
          ? g.developerName.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH)
          : '',
      version:
        typeof g.version === 'string'
          ? g.version.trim().slice(0, GAME_LIMITS.MAX_VERSION_LENGTH)
          : '',
      releaseNotes:
        typeof g.releaseNotes === 'string'
          ? g.releaseNotes.trim().slice(0, GAME_LIMITS.MAX_RELEASE_NOTES_LENGTH)
          : '',
      sourceType:
        g.sourceType === 'url' || /^https?:\/\//i.test(String(g.entryUrl || ''))
          ? 'url'
          : 'zip',
      sortOrder: Number.isFinite(Number(g.sortOrder)) ? Number(g.sortOrder) : idx,
      orientation: normalizeGameOrientation(g.orientation),
      deviceCompatibility: normalizeDeviceCompatibility(g.deviceCompatibility),
      playsCount: Math.max(0, Number(g.playsCount) || 0),
      likesCount: Math.max(0, Number(g.likesCount) || 0),
      dislikesCount: Math.max(0, Number(g.dislikesCount) || 0),
      impressionsCount: Math.max(0, Math.round(Number(g.impressionsCount) || 0)),
      totalPlayDurationSec: Math.max(0, Math.round(Number(g.totalPlayDurationSec) || 0)),
      playSessionsCount: Math.max(0, Math.round(Number(g.playSessionsCount) || 0)),
      maxPlayDurationSec: Math.max(0, Math.round(Number(g.maxPlayDurationSec) || 0)),
      reportsCount: Math.max(0, Math.round(Number(g.reportsCount) || 0)),
    }));
  } catch {
    return [];
  }
}

function writeCatalog(games: GameRecord[]): void {
  const tmpFile = `${CATALOG_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(games, null, 2), 'utf8');
  fs.renameSync(tmpFile, CATALOG_FILE);
}

function readReports(): GameReportRecord[] {
  try {
    if (!fs.existsSync(REPORTS_FILE)) return [];
    const raw = fs.readFileSync(REPORTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as GameReportRecord[]).map((r) => ({
      ...r,
      reason: VALID_REPORT_REASONS.includes(r.reason) ? r.reason : 'other',
      details: typeof r.details === 'string' ? r.details : '',
      deviceTarget: r.deviceTarget === 'mobile' ? 'mobile' : 'desktop',
      status: r.status === 'resolved' ? 'resolved' : 'open',
    }));
  } catch {
    return [];
  }
}

function writeReports(reports: GameReportRecord[]): void {
  const tmpFile = `${REPORTS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(reports, null, 2), 'utf8');
  fs.renameSync(tmpFile, REPORTS_FILE);
}

const DEFAULT_SITE_SETTINGS: SiteSettings = {
  telegramUrl: 'https://t.me/gamesmohamed1',
  supportUrl: '',
  supportNote: '',
  telegramClicks: 0,
  developerName: 'محمد ماجد محمد فهمي',
  developerBio: 'مطور ألعاب ويب HTML5 ومؤسس منصة MO GAMES للألعاب السريعة على الجوال والكمبيوتر.',
};

function readSiteSettings(): SiteSettings {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return { ...DEFAULT_SITE_SETTINGS };
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    return {
      telegramUrl:
        typeof parsed.telegramUrl === 'string' && parsed.telegramUrl.trim()
          ? parsed.telegramUrl.trim()
          : DEFAULT_SITE_SETTINGS.telegramUrl,
      supportUrl: typeof parsed.supportUrl === 'string' ? parsed.supportUrl.trim() : '',
      supportNote: typeof parsed.supportNote === 'string' ? parsed.supportNote.trim() : '',
      telegramClicks: Math.max(0, Number(parsed.telegramClicks) || 0),
      developerName:
        typeof parsed.developerName === 'string' && parsed.developerName.trim()
          ? parsed.developerName.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH)
          : DEFAULT_SITE_SETTINGS.developerName,
      developerBio:
        typeof parsed.developerBio === 'string'
          ? parsed.developerBio.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_BIO_LENGTH)
          : DEFAULT_SITE_SETTINGS.developerBio,
    };
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

function writeSiteSettings(settings: SiteSettings): void {
  const tmpFile = `${SETTINGS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(settings, null, 2), 'utf8');
  fs.renameSync(tmpFile, SETTINGS_FILE);
}

function readAds(): GameAdRecord[] {
  try {
    if (!fs.existsSync(ADS_FILE)) return [];
    const raw = fs.readFileSync(ADS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as GameAdRecord[]).map((ad) => ({
      ...ad,
      placement: ad.placement === 'player_banner' ? 'player_banner' : 'player_overlay',
      active: Boolean(ad.active),
      impressions: Math.max(0, Number(ad.impressions) || 0),
      clicks: Math.max(0, Number(ad.clicks) || 0),
    }));
  } catch {
    return [];
  }
}

function writeAds(ads: GameAdRecord[]): void {
  const tmpFile = `${ADS_FILE}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(ads, null, 2), 'utf8');
  fs.renameSync(tmpFile, ADS_FILE);
}

function makeResourceId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function detectImageExtension(file: Express.Multer.File): string | null {
  const buf = file.buffer;
  if (!buf || buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return '.png';
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // GIF: 47 49 46 38
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return '.gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return '.webp';
  }
  // BMP: 42 4D
  if (buf[0] === 0x42 && buf[1] === 0x4d) {
    return '.bmp';
  }
  // ICO: 00 00 01 00
  if (buf[0] === 0x00 && buf[1] === 0x00 && buf[2] === 0x01 && buf[3] === 0x00) {
    return '.ico';
  }
  // AVIF / HEIC ISO BMFF: ....ftyp
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    const brand = buf.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand.startsWith('avi')) return '.avif';
    if (brand.startsWith('hei') || brand.startsWith('mif')) return '.heic';
  }

  return null;
}

function extractValidatedZip(
  zipBuffer: Buffer,
  targetDir: string
): {
  entryHtmlPath: string;
  fileCount: number;
  totalUncompressedBytes: number;
} {
  let zip: AdmZip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    throw new Error('INVALID_ZIP_ARCHIVE');
  }

  const rawEntries = zip.getEntries();
  const descriptors = rawEntries.map((entry) => ({
    entryName: entry.entryName,
    isDirectory: entry.isDirectory,
    uncompressedSize: entry.header.size,
  }));

  const inspection = inspectZipEntries(descriptors);
  if (!inspection.valid || !inspection.entryHtmlPath) {
    const err = new Error(inspection.errorAr || inspection.error || 'Invalid ZIP archive');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const stripPrefix = inspection.stripPrefix || '';
  for (const entry of rawEntries) {
    if (shouldIgnoreZipEntry(entry.entryName) || entry.isDirectory) {
      continue;
    }

    let relPath = entry.entryName.replace(/\\/g, '/');
    if (stripPrefix && relPath.startsWith(stripPrefix)) {
      relPath = relPath.slice(stripPrefix.length);
    }
    if (!relPath) continue;

    const destPath = resolveConfinedTargetPath(targetDir, relPath);
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, entry.getData());
  }

  return {
    entryHtmlPath: inspection.entryHtmlPath,
    fileCount: inspection.fileCount,
    totalUncompressedBytes: inspection.totalUncompressedBytes,
  };
}

function extractOrSaveGamePackage(
  file: Express.Multer.File,
  targetDir: string
): {
  entryHtmlPath: string;
  fileCount: number;
  totalUncompressedBytes: number;
} {
  if (isLikelyZipBuffer(file.buffer)) {
    return extractValidatedZip(file.buffer, targetDir);
  }
  if (isStandaloneHtmlFilename(file.originalname) && file.buffer.length > 0) {
    const text = file.buffer.toString('utf8').trim();
    if (!text) {
      throw new Error('INVALID_ZIP_ARCHIVE');
    }
    fs.mkdirSync(targetDir, { recursive: true });
    const indexDest = resolveConfinedTargetPath(targetDir, 'index.html');
    fs.writeFileSync(indexDest, file.buffer);
    return {
      entryHtmlPath: 'index.html',
      fileCount: 1,
      totalUncompressedBytes: file.buffer.length,
    };
  }
  throw new Error('INVALID_ZIP_ARCHIVE');
}

function serveSandboxedStatic(targetRoot: string, req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  // Inject safe storage fallback when serving HTML entry files to opaque-origin sandboxed iframes
  try {
    const cleanRel = decodeURIComponent((req.path || '/').replace(/^\/+/, '')) || 'index.html';
    const candidate = resolveConfinedTargetPath(targetRoot, cleanRel);
    let htmlFile: string | null = null;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile() && /\.(html|htm)$/i.test(candidate)) {
      htmlFile = candidate;
    } else if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      const idx = resolveConfinedTargetPath(candidate, 'index.html');
      if (fs.existsSync(idx) && fs.statSync(idx).isFile()) {
        htmlFile = idx;
      }
    }
    if (htmlFile) {
      const html = fs.readFileSync(htmlFile, 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(injectSandboxStorageShim(html));
      return;
    }
  } catch {
    // Fall back cleanly to express.static
  }

  express.static(targetRoot, { index: 'index.html' })(req, res, next);
}

function cleanupOldPreviews(): void {
  try {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    const entries = fs.readdirSync(PREVIEWS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const fullPath = resolveConfinedTargetPath(PREVIEWS_DIR, entry.name);
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs < cutoff) {
        fs.rmSync(fullPath, { recursive: true, force: true });
      }
    }
  } catch {
    // Non-fatal cleanup
  }
}

interface AuthenticatedRequest extends Request {
  adminSub?: string;
}

function resolveUserSession(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  return verifySignedToken<SessionPayload>(token);
}

function resolveAdminSession(req: Request): SessionPayload | null {
  const payload = resolveUserSession(req);
  if (!payload) return null;
  if (payload.role !== 'admin' && payload.method !== 'password') {
    return null;
  }
  return payload;
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const session = await resolveAdminSession(req);
  if (!session) {
    res.status(401).json({
      error: 'Admin authentication required.',
      errorAr: 'يجب تسجيل الدخول كمسؤول لإجراء هذه العملية.',
    });
    return;
  }
  req.adminSub = session.sub;
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: GAME_LIMITS.MAX_ZIP_SIZE_BYTES,
    files: 2,
  },
});

function handleUploadMiddleware(
  fields: multer.Field[]
): (req: Request, res: Response, next: NextFunction) => void {
  const middleware = upload.fields(fields);
  return (req: Request, res: Response, next: NextFunction) => {
    middleware(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'Uploaded file exceeds the 50 MB size limit.',
            errorAr: 'حجم الملف المرفوع يتجاوز الحد الأقصى المسموح به (50 ميجابايت).',
          });
          return;
        }
        res.status(400).json({
          error: err.message,
          errorAr: 'حدث خطأ أثناء استقبال الملفات المرفوعة.',
        });
        return;
      }
      res.status(400).json({
        error: 'Upload failed.',
        errorAr: 'فشل رفع الملف.',
      });
    });
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Serve uploaded game cover images safely
  app.use('/storage/covers', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    next();
  }, express.static(COVERS_DIR));

  // Serve uploaded game ad images safely
  app.use('/storage/ads', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    next();
  }, express.static(ADS_DIR));

  // Sandboxed static serving for temporary previews
  app.use('/sandbox/previews/:previewId', (req, res, next) => {
    const { previewId } = req.params;
    if (!isValidResourceId(previewId)) {
      res.status(400).send('Invalid preview identifier');
      return;
    }
    const targetRoot = resolveConfinedTargetPath(PREVIEWS_DIR, previewId);
    if (!fs.existsSync(targetRoot)) {
      res.status(404).send('Preview expired or not found');
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    serveSandboxedStatic(targetRoot, req, res, next);
  });

  // Sandboxed static serving for published games (or hidden games with signed preview token)
  app.use('/sandbox/games/:gameId', (req, res, next) => {
    const { gameId } = req.params;
    if (!isValidResourceId(gameId)) {
      res.status(400).send('Invalid game identifier');
      return;
    }

    const catalog = readCatalog();
    const game = catalog.find((g) => g.id === gameId);
    if (!game) {
      res.status(404).send('Game not found');
      return;
    }

    if (game.status !== 'published') {
      const tokenParam = typeof req.query.previewToken === 'string' ? req.query.previewToken : '';
      const verified = verifySignedToken<{ gameId: string; exp: number }>(tokenParam);
      if (!verified || verified.gameId !== gameId) {
        res.status(403).send('This game is currently hidden.');
        return;
      }
    }

    const targetRoot = resolveConfinedTargetPath(GAMES_DIR, gameId);
    if (!fs.existsSync(targetRoot)) {
      res.status(404).send('Game package missing');
      return;
    }

    serveSandboxedStatic(targetRoot, req, res, next);
  });

  // --- Unified User Auth Endpoints (Username + Email/Password + Google + Merged Admin) ---
  app.get('/api/auth/check-username', (req, res) => {
    const raw = typeof req.query.username === 'string' ? req.query.username : '';
    const check = validateUsername(raw);
    if (!check.valid) {
      res.json({
        valid: false,
        available: false,
        reason: check.reason,
        normalized: check.normalized,
      });
      return;
    }

    const session = resolveUserSession(req);
    const collision = checkUsernameCollision(
      check.normalized,
      readUsers(),
      session?.userId
    );

    res.json({
      valid: true,
      available: collision.available,
      conflictType: collision.conflictType,
      normalized: check.normalized,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawDisplayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';

    const usernameCheck = validateUsername(rawUsername);
    if (!usernameCheck.valid) {
      const msgMap: Record<string, { en: string; ar: string }> = {
        empty: { en: 'Username is required.', ar: 'يرجى إدخال اسم المستخدم.' },
        too_short: {
          en: 'Username must be at least 3 characters.',
          ar: 'يجب أن يكون اسم المستخدم 3 أحرف على الأقل.',
        },
        too_long: {
          en: 'Username must be at most 24 characters.',
          ar: 'الحد الأقصى لاسم المستخدم 24 حرفًا.',
        },
        invalid_chars: {
          en: 'Username may only contain English letters, numbers, ., _ and -.',
          ar: 'اسم المستخدم يقبل أحرفًا إنجليزية وأرقامًا و (.) و (_) و (-) فقط.',
        },
        reserved: {
          en: 'This username is reserved.',
          ar: 'اسم المستخدم هذا محجوز ولا يمكن استخدامه.',
        },
      };
      const m = msgMap[usernameCheck.reason || 'invalid_chars'];
      res.status(400).json({ error: m.en, errorAr: m.ar });
      return;
    }

    if (!isValidEmail(rawEmail)) {
      res.status(400).json({
        error: 'Please enter a valid email address.',
        errorAr: 'يرجى إدخال بريد إلكتروني صحيح.',
      });
      return;
    }

    if (
      rawPassword.length < USERNAME_LIMITS.MIN_PASSWORD_LENGTH ||
      rawPassword.length > USERNAME_LIMITS.MAX_PASSWORD_LENGTH
    ) {
      res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
        errorAr: 'يجب أن تتكون كلمة المرور من 6 إلى 128 حرفًا.',
      });
      return;
    }

    const emailLower = normalizeEmail(rawEmail);
    if (isOwnerAdminEmail(emailLower, OWNER_ADMIN_EMAIL)) {
      res.status(403).json({
        error: 'Owner email must sign in via Google Sign-In.',
        errorAr: 'بريد مالك المنصة محمي؛ يرجى تسجيل الدخول بحساب جوجل.',
      });
      return;
    }

    const users = readUsers();
    const collision = checkUsernameCollision(usernameCheck.normalized, users);
    if (!collision.available) {
      res.status(409).json({
        error:
          collision.conflictType === 'similar'
            ? 'This username is too similar to an existing username.'
            : 'This username is already taken.',
        errorAr:
          collision.conflictType === 'similar'
            ? 'اسم المستخدم هذا مشابه لحساب موجود بالفعل، اختر اسمًا مختلفًا.'
            : 'اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر.',
      });
      return;
    }

    if (users.some((u) => u.emailLower === emailLower)) {
      res.status(409).json({
        error: 'An account with this email already exists.',
        errorAr: 'يوجد حساب مسجل بهذا البريد الإلكتروني بالفعل.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(rawPassword, salt);
    const now = new Date().toISOString();
    const newUser: StoredUserAccount = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      username: usernameCheck.normalized,
      usernameLower: usernameCheck.key,
      usernameSkeleton: usernameCheck.skeleton,
      email: emailLower,
      emailLower,
      displayName: (rawDisplayName || usernameCheck.normalized).slice(
        0,
        USERNAME_LIMITS.MAX_DISPLAY_NAME_LENGTH
      ),
      photoUrl: '',
      role: 'user',
      provider: 'password',
      emailVerified: false,
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: now,
      updatedAt: now,
    };

    users.push(newUser);
    writeUsers(users);
    res.status(201).json(createUserSession(newUser));
  });

  app.post('/api/auth/login', (req, res) => {
    const rawIdentifier =
      typeof req.body?.identifier === 'string'
        ? req.body.identifier.trim()
        : typeof req.body?.email === 'string'
          ? req.body.email.trim()
          : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawIdentifier || !password) {
      res.status(400).json({
        error: 'Username/email and password are required.',
        errorAr: 'يرجى إدخال اسم المستخدم أو البريد الإلكتروني وكلمة المرور.',
      });
      return;
    }

    const idLower = rawIdentifier.toLowerCase();
    const usernameKey = toUsernameKey(rawIdentifier);
    const users = readUsers();
    const user = users.find(
      (u) => u.emailLower === idLower || (u.usernameLower && u.usernameLower === usernameKey)
    );

    if (!user || !user.passwordSalt || !user.passwordHash) {
      res.status(401).json({
        error: 'Invalid credentials.',
        errorAr: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
      });
      return;
    }

    const computed = Buffer.from(hashPassword(password, user.passwordSalt), 'hex');
    const expected = Buffer.from(user.passwordHash, 'hex');
    if (computed.length !== expected.length || !crypto.timingSafeEqual(computed, expected)) {
      res.status(401).json({
        error: 'Invalid credentials.',
        errorAr: 'اسم المستخدم أو كلمة المرور غير صحيحة.',
      });
      return;
    }

    res.json(createUserSession(user));
  });

  app.post('/api/auth/google', async (req, res) => {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const requestedUsername =
      typeof req.body?.username === 'string' ? req.body.username.trim() : '';

    if (!idToken) {
      res.status(400).json({
        error: 'Google ID token is required.',
        errorAr: 'رمز التحقق من جوجل مطلوب.',
      });
      return;
    }

    try {
      const decoded = await getFirebaseAdminAuthVerifier().verifyIdToken(idToken);
      const email = normalizeEmail(decoded.email || '');
      const emailVerified = Boolean(decoded.email_verified);
      if (!email || !emailVerified) {
        res.status(401).json({
          error: 'Verified Google email is required.',
          errorAr: 'يجب استخدام حساب جوجل ببريد إلكتروني موثّق.',
        });
        return;
      }

      const users = readUsers();
      const idx = users.findIndex(
        (u) => (u.uid && u.uid === decoded.uid) || u.emailLower === email
      );
      const isOwnerAdmin = isOwnerAdminEmail(email, OWNER_ADMIN_EMAIL) && emailVerified;
      const now = new Date().toISOString();

      let account: StoredUserAccount;
      if (idx !== -1) {
        const existingUser = users[idx];
        account = {
          ...existingUser,
          uid: decoded.uid,
          email,
          emailLower: email,
          displayName: (
            (typeof decoded.name === 'string' && decoded.name.trim()) ||
            existingUser.displayName ||
            email.split('@')[0]
          ).slice(0, USERNAME_LIMITS.MAX_DISPLAY_NAME_LENGTH),
          photoUrl:
            typeof decoded.picture === 'string'
              ? decoded.picture.slice(0, 1000)
              : existingUser.photoUrl,
          emailVerified: true,
          role: isOwnerAdmin ? 'admin' : existingUser.role,
          updatedAt: now,
        };
        users[idx] = account;
      } else {
        account = {
          id: `usr_${crypto.randomBytes(8).toString('hex')}`,
          uid: decoded.uid,
          username: '',
          usernameLower: '',
          usernameSkeleton: '',
          email,
          emailLower: email,
          displayName: (
            (typeof decoded.name === 'string' && decoded.name.trim()) ||
            email.split('@')[0]
          ).slice(0, USERNAME_LIMITS.MAX_DISPLAY_NAME_LENGTH),
          photoUrl: typeof decoded.picture === 'string' ? decoded.picture.slice(0, 1000) : '',
          role: isOwnerAdmin ? 'admin' : 'user',
          provider: 'google',
          emailVerified: true,
          createdAt: now,
          updatedAt: now,
        };
        users.push(account);
      }

      if (!account.username && requestedUsername) {
        const check = validateUsername(requestedUsername);
        if (!check.valid) {
          res.status(400).json({
            error: 'Invalid username format.',
            errorAr: 'صيغة اسم المستخدم غير صالحة.',
          });
          return;
        }
        const collision = checkUsernameCollision(check.normalized, users, account.id);
        if (!collision.available) {
          res.status(409).json({
            error: 'Username is already taken or too similar.',
            errorAr: 'اسم المستخدم هذا محجوز أو مشابه لحساب آخر.',
          });
          return;
        }
        account.username = check.normalized;
        account.usernameLower = check.key;
        account.usernameSkeleton = check.skeleton;
      }

      writeUsers(users);
      const session = createUserSession(account);
      res.json({
        ...session,
        needsUsername: false,
      });
    } catch {
      res.status(401).json({
        error: 'Failed to verify Google sign-in.',
        errorAr: 'تعذر التحقق من حساب جوجل، يرجى المحاولة مجددًا.',
      });
    }
  });

  app.post('/api/auth/username', (req, res) => {
    const session = resolveUserSession(req);
    if (!session?.userId) {
      res.status(401).json({
        error: 'Authentication required.',
        errorAr: 'يرجى تسجيل الدخول أولاً.',
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username : '';
    const check = validateUsername(rawUsername);
    if (!check.valid) {
      res.status(400).json({
        error: 'Username must be 3-24 English letters, numbers, ., _ or -.',
        errorAr: 'يجب أن يكون اسم المستخدم من 3 إلى 24 حرفًا إنجليزيًا أو أرقام أو . أو _ أو -.',
      });
      return;
    }

    const users = readUsers();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) {
      res.status(404).json({
        error: 'Account not found.',
        errorAr: 'الحساب غير موجود.',
      });
      return;
    }

    const collision = checkUsernameCollision(check.normalized, users, session.userId);
    if (!collision.available) {
      res.status(409).json({
        error:
          collision.conflictType === 'similar'
            ? 'This username is too similar to an existing account.'
            : 'This username is already taken.',
        errorAr:
          collision.conflictType === 'similar'
            ? 'اسم المستخدم هذا مشابه لحساب آخر، اختر اسمًا مختلفًا.'
            : 'اسم المستخدم هذا مستخدم بالفعل، اختر اسمًا آخر.',
      });
      return;
    }

    users[idx] = {
      ...users[idx],
      username: check.normalized,
      usernameLower: check.key,
      usernameSkeleton: check.skeleton,
      updatedAt: new Date().toISOString(),
    };
    writeUsers(users);
    res.json(createUserSession(users[idx]));
  });

  app.post('/api/auth/merge-admin', (req, res) => {
    const session = resolveUserSession(req);
    if (!session?.userId) {
      res.status(401).json({
        error: 'Please sign in to your account first.',
        errorAr: 'يرجى تسجيل الدخول إلى حسابك أولاً.',
      });
      return;
    }

    const adminPassword =
      typeof req.body?.adminPassword === 'string' ? req.body.adminPassword : '';
    if (!adminPassword || !verifyEnvOrStoredPassword(adminPassword)) {
      res.status(401).json({
        error: 'Incorrect admin password.',
        errorAr: 'كلمة مرور الإدارة غير صحيحة.',
      });
      return;
    }

    const users = readUsers();
    const idx = users.findIndex((u) => u.id === session.userId);
    if (idx === -1) {
      res.status(404).json({
        error: 'Account not found.',
        errorAr: 'الحساب غير موجود.',
      });
      return;
    }

    users[idx] = {
      ...users[idx],
      role: 'admin',
      updatedAt: new Date().toISOString(),
    };
    writeUsers(users);
    res.json(createUserSession(users[idx]));
  });

  app.get('/api/auth/me', (req, res) => {
    const session = resolveUserSession(req);
    if (!session) {
      res.json({ user: null, isAdmin: false });
      return;
    }
    if (session.userId) {
      const user = readUsers().find((u) => u.id === session.userId);
      if (user) {
        res.json({
          user: serializePublicUser(user),
          isAdmin: user.role === 'admin',
        });
        return;
      }
    }
    res.json({
      user: null,
      isAdmin: session.role === 'admin' || session.method === 'password',
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      const verified = verifySignedToken<SessionPayload>(token);
      if (verified?.jti) {
        revokedTokens.add(verified.jti);
      }
    }
    res.json({ ok: true });
  });

  // --- Admin Auth Endpoints (Merged User/Google Admin + Direct Admin Password) ---
  app.get('/api/admin/auth/status', (req, res) => {
    const envPassSet = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
    const stored = readAdminCreds();
    const mode = envPassSet ? 'env' : stored ? 'claimed' : 'unconfigured';
    const session = resolveAdminSession(req);
    res.json({
      configured: mode !== 'unconfigured',
      mode,
      authenticated: Boolean(session),
      authMethod: session ? session.method : null,
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const envPassSet = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
    if (envPassSet || readAdminCreds()) {
      res.status(409).json({
        error: 'Admin password is already configured.',
        errorAr: 'كلمة مرور الإدارة مُعدة بالفعل.',
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        error: 'Password must be between 6 and 128 characters.',
        errorAr: 'يجب أن تكون كلمة المرور بين 6 و 128 حرفًا.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const record: AdminCredentialStore = {
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    const tmp = `${ADMIN_AUTH_FILE}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(record, null, 2), 'utf8');
    fs.renameSync(tmp, ADMIN_AUTH_FILE);

    const session = createAdminSession('local-admin');
    res.status(201).json(session);
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({
        error: 'Password is required.',
        errorAr: 'يرجى إدخال كلمة المرور.',
      });
      return;
    }

    if (!verifyEnvOrStoredPassword(password)) {
      res.status(401).json({
        error: 'Incorrect admin password.',
        errorAr: 'كلمة المرور غير صحيحة.',
      });
      return;
    }

    res.json(createAdminSession('local-admin'));
  });

  app.post('/api/admin/auth/logout', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      const verified = verifySignedToken<SessionPayload>(token);
      if (verified?.jti) {
        revokedTokens.add(verified.jti);
      }
    }
    res.json({ ok: true });
  });

  // --- Public Catalog Endpoints ---
  app.get('/api/categories', (_req, res) => {
    res.json({ categories: readAllCategories() });
  });

  app.get('/api/games', (_req, res) => {
    const games = readCatalog()
      .filter((g) => g.status === 'published')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    res.json({ games });
  });

  app.get('/api/games/:id', async (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id', errorAr: 'معرف اللعبة غير صالح.' });
      return;
    }
    const game = readCatalog().find((g) => g.id === id);
    if (!game) {
      res.status(404).json({ error: 'Game not found', errorAr: 'اللعبة غير موجودة.' });
      return;
    }
    if (game.status !== 'published') {
      const session = await resolveAdminSession(req);
      if (!session) {
        res.status(404).json({ error: 'Game not found', errorAr: 'اللعبة غير متاحة.' });
        return;
      }
    }
    res.json({ game });
  });

  app.post('/api/games/:id/play', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id' });
      return;
    }
    const games = readCatalog();
    const idx = games.findIndex((g) => g.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    if (games[idx].status !== 'published') {
      res.json({ playsCount: games[idx].playsCount || 0 });
      return;
    }
    games[idx] = {
      ...games[idx],
      playsCount: (games[idx].playsCount || 0) + 1,
    };
    writeCatalog(games);
    res.json({ playsCount: games[idx].playsCount });
  });

  app.post('/api/games/impressions', (req, res) => {
    const rawIds = req.body?.gameIds;
    if (!Array.isArray(rawIds)) {
      res.status(400).json({ error: 'gameIds array is required' });
      return;
    }
    const cleanIds = Array.from(
      new Set(
        rawIds
          .filter((x): x is string => typeof x === 'string' && isValidResourceId(x))
          .slice(0, 60)
      )
    );
    if (cleanIds.length === 0) {
      res.json({ updated: 0 });
      return;
    }

    const idSet = new Set(cleanIds);
    const games = readCatalog();
    let updated = 0;
    const nextGames = games.map((g) => {
      if (g.status === 'published' && idSet.has(g.id)) {
        updated += 1;
        return {
          ...g,
          impressionsCount: Math.max(0, Number(g.impressionsCount) || 0) + 1,
        };
      }
      return g;
    });
    if (updated > 0) {
      writeCatalog(nextGames);
    }
    res.json({ updated });
  });

  app.post('/api/games/:id/like', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id' });
      return;
    }
    const action = req.body?.action === 'unlike' ? 'unlike' : 'like';
    const removeDislike = Boolean(req.body?.removeDislike);
    const games = readCatalog();
    const idx = games.findIndex((g) => g.id === id);
    if (idx === -1 || games[idx].status !== 'published') {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    const currentLikes = Math.max(0, Number(games[idx].likesCount) || 0);
    const currentDislikes = Math.max(0, Number(games[idx].dislikesCount) || 0);
    const nextLikes = action === 'unlike' ? Math.max(0, currentLikes - 1) : currentLikes + 1;
    const nextDislikes =
      action === 'like' && removeDislike
        ? Math.max(0, currentDislikes - 1)
        : currentDislikes;
    games[idx] = {
      ...games[idx],
      likesCount: nextLikes,
      dislikesCount: nextDislikes,
    };
    writeCatalog(games);
    res.json({ likesCount: nextLikes, dislikesCount: nextDislikes });
  });

  app.post('/api/games/:id/dislike', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id' });
      return;
    }
    const action = req.body?.action === 'undislike' ? 'undislike' : 'dislike';
    const removeLike = Boolean(req.body?.removeLike);
    const games = readCatalog();
    const idx = games.findIndex((g) => g.id === id);
    if (idx === -1 || games[idx].status !== 'published') {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    const currentLikes = Math.max(0, Number(games[idx].likesCount) || 0);
    const currentDislikes = Math.max(0, Number(games[idx].dislikesCount) || 0);
    const nextDislikes =
      action === 'undislike' ? Math.max(0, currentDislikes - 1) : currentDislikes + 1;
    const nextLikes =
      action === 'dislike' && removeLike ? Math.max(0, currentLikes - 1) : currentLikes;
    games[idx] = {
      ...games[idx],
      likesCount: nextLikes,
      dislikesCount: nextDislikes,
    };
    writeCatalog(games);
    res.json({ likesCount: nextLikes, dislikesCount: nextDislikes });
  });

  app.post('/api/games/:id/session', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id' });
      return;
    }
    const rawDuration = Number(req.body?.durationSec);
    if (!Number.isFinite(rawDuration) || rawDuration < 1) {
      res.status(400).json({ error: 'Invalid durationSec' });
      return;
    }
    const cleanDuration = Math.min(43_200, Math.max(1, Math.round(rawDuration)));

    const games = readCatalog();
    const idx = games.findIndex((g) => g.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Game not found' });
      return;
    }
    if (games[idx].status !== 'published') {
      res.json({
        totalPlayDurationSec: games[idx].totalPlayDurationSec || 0,
        playSessionsCount: games[idx].playSessionsCount || 0,
        maxPlayDurationSec: games[idx].maxPlayDurationSec || 0,
      });
      return;
    }

    const totalPlayDurationSec =
      Math.max(0, Number(games[idx].totalPlayDurationSec) || 0) + cleanDuration;
    const playSessionsCount = Math.max(0, Number(games[idx].playSessionsCount) || 0) + 1;
    const maxPlayDurationSec = Math.max(
      Math.max(0, Number(games[idx].maxPlayDurationSec) || 0),
      cleanDuration
    );

    games[idx] = {
      ...games[idx],
      totalPlayDurationSec,
      playSessionsCount,
      maxPlayDurationSec,
    };
    writeCatalog(games);

    res.json({
      totalPlayDurationSec,
      playSessionsCount,
      maxPlayDurationSec,
    });
  });

  app.post('/api/games/:id/report', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id', errorAr: 'معرف اللعبة غير صالح.' });
      return;
    }
    const reason = String(req.body?.reason || '') as GameReportReason;
    if (!VALID_REPORT_REASONS.includes(reason)) {
      res.status(400).json({
        error: 'Invalid report reason',
        errorAr: 'يرجى اختيار سبب البلاغ.',
      });
      return;
    }
    const details =
      typeof req.body?.details === 'string'
        ? req.body.details.trim().slice(0, 500)
        : '';
    const deviceTarget = req.body?.deviceTarget === 'mobile' ? 'mobile' : 'desktop';

    const games = readCatalog();
    const idx = games.findIndex((g) => g.id === id);
    if (idx === -1 || games[idx].status !== 'published') {
      res.status(404).json({ error: 'Game not found', errorAr: 'اللعبة غير موجودة.' });
      return;
    }

    const report: GameReportRecord = {
      id: makeResourceId('rep'),
      gameId: games[idx].id,
      gameTitle: games[idx].title,
      reason,
      details,
      deviceTarget,
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    const reports = readReports();
    reports.unshift(report);
    writeReports(reports);

    const nextReportsCount = Math.max(0, Number(games[idx].reportsCount) || 0) + 1;
    games[idx] = {
      ...games[idx],
      reportsCount: nextReportsCount,
    };
    writeCatalog(games);

    res.status(201).json({ report, reportsCount: nextReportsCount });
  });

  // --- Protected Admin Endpoints ---
  app.get('/api/admin/games', requireAdmin, (_req, res) => {
    const games = readCatalog().sort((a, b) => a.sortOrder - b.sortOrder);
    const enriched = games.map((g) => {
      if (g.status === 'hidden') {
        const previewToken = signToken({
          gameId: g.id,
          exp: Date.now() + PREVIEW_TOKEN_TTL_MS,
        });
        return {
          ...g,
          adminPreviewUrl: `${g.entryUrl}?previewToken=${encodeURIComponent(previewToken)}`,
        };
      }
      return g;
    });
    res.json({ games: enriched });
  });

  // Preview ZIP before publishing
  app.post(
    '/api/admin/preview',
    requireAdmin,
    handleUploadMiddleware([{ name: 'gameZip', maxCount: 1 }]),
    (req, res) => {
      cleanupOldPreviews();
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const zipFile = files?.gameZip?.[0];
      if (!zipFile) {
        res.status(400).json({
          error: 'Please select a ZIP file to preview.',
          errorAr: 'يرجى اختيار ملف ZIP للمعاينة.',
        });
        return;
      }

      const previewId = makeResourceId('prev');
      const targetDir = resolveConfinedTargetPath(PREVIEWS_DIR, previewId);

      try {
        const extracted = extractOrSaveGamePackage(zipFile, targetDir);
        const entryUrl = `/sandbox/previews/${previewId}/${extracted.entryHtmlPath}`;
        res.json({
          previewId,
          previewUrl: entryUrl,
          entryHtmlPath: extracted.entryHtmlPath,
          zipFileName: zipFile.originalname,
          zipSizeBytes: zipFile.size,
          fileCount: extracted.fileCount,
        });
      } catch (err) {
        fs.rmSync(targetDir, { recursive: true, force: true });
        const message = err instanceof Error ? err.message : 'Invalid ZIP file';
        res.status(400).json({
          error:
            message === 'INVALID_ZIP_ARCHIVE'
              ? 'Corrupted or invalid game package. Upload a valid .zip or .html file.'
              : message,
          errorAr:
            message === 'INVALID_ZIP_ARCHIVE'
              ? 'ملف اللعبة غير صالح. يرجى رفع أرشيف ZIP يحتوي على index.html أو ملف .html صالح.'
              : message,
        });
      }
    }
  );

  // --- Protected Admin Categories Endpoints ---
  app.post('/api/admin/categories', requireAdmin, (req, res) => {
    const rawAr = typeof req.body?.labelAr === 'string' ? req.body.labelAr.trim() : '';
    const rawEn = typeof req.body?.labelEn === 'string' ? req.body.labelEn.trim() : '';
    const labelAr = rawAr.slice(0, GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH);
    const labelEn = (rawEn || rawAr).slice(0, GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH);

    if (!labelAr) {
      res.status(400).json({
        error: 'Category name is required.',
        errorAr: 'يرجى إدخال اسم القائمة الجديدة.',
      });
      return;
    }

    const allExisting = readAllCategories();
    const duplicateName = allExisting.some(
      (c) =>
        c.labelAr.trim().toLowerCase() === labelAr.toLowerCase() ||
        (rawEn && c.labelEn.trim().toLowerCase() === rawEn.toLowerCase())
    );
    if (duplicateName) {
      res.status(409).json({
        error: 'A category with this name already exists.',
        errorAr: 'توجد قائمة بنفس الاسم بالفعل.',
      });
      return;
    }

    const existingIds = new Set(allExisting.map((c) => c.id));
    let id = slugifyCategoryId(rawEn || labelAr, 'cat');
    if (existingIds.has(id)) {
      id = `${id.slice(0, 36)}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const newCat: CategoryDefinition = {
      id,
      labelAr,
      labelEn,
      isCustom: true,
    };

    const customList = readCustomCategories();
    customList.push(newCat);
    writeCustomCategories(customList);

    res.status(201).json({
      category: newCat,
      categories: readAllCategories(),
    });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidCategoryId(id) || VALID_CATEGORY_IDS.includes(id)) {
      res.status(400).json({
        error: 'Default categories cannot be deleted.',
        errorAr: 'لا يمكن حذف القوائم الأساسية الافتراضية.',
      });
      return;
    }

    const inUse = readCatalog().some((g) => g.category === id);
    if (inUse) {
      res.status(400).json({
        error: 'Cannot delete a category assigned to existing games.',
        errorAr: 'لا يمكن حذف القائمة لأنها مستخدمة في ألعاب حالية. غيّر تصنيف تلك الألعاب أولًا.',
      });
      return;
    }

    const customList = readCustomCategories();
    const nextCustom = customList.filter((c) => c.id !== id);
    if (nextCustom.length === customList.length) {
      res.status(404).json({
        error: 'Category not found.',
        errorAr: 'القائمة غير موجودة.',
      });
      return;
    }

    writeCustomCategories(nextCustom);
    res.json({ ok: true, categories: readAllCategories() });
  });

  // --- Protected Admin Developers List Endpoints ---
  app.get('/api/admin/developers', requireAdmin, (_req, res) => {
    res.json({ developers: readAllDevelopers() });
  });

  app.post('/api/admin/developers', requireAdmin, (req, res) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const name = rawName.slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH);

    if (!name) {
      res.status(400).json({
        error: 'Developer name is required.',
        errorAr: 'يرجى إدخال اسم المطور الجديد.',
      });
      return;
    }

    const allExisting = readAllDevelopers();
    const existingMatch = allExisting.find(
      (d) => d.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (existingMatch) {
      res.status(409).json({
        error: 'This developer is already in the list.',
        errorAr: 'هذا المطور مضاف بالفعل في القائمة.',
      });
      return;
    }

    const existingIds = new Set(allExisting.map((d) => d.id));
    let id = slugifyCategoryId(name, 'dev');
    if (existingIds.has(id) || id === 'default') {
      id = `${id.slice(0, 36)}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const newDev: DeveloperDefinition = {
      id,
      name,
      isCustom: true,
    };

    const customList = readCustomDevelopers();
    customList.push(newDev);
    writeCustomDevelopers(customList);

    res.status(201).json({
      developer: newDev,
      developers: readAllDevelopers(),
    });
  });

  app.delete('/api/admin/developers/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidCategoryId(id) || id === 'default') {
      res.status(400).json({
        error: 'Default developer cannot be deleted.',
        errorAr: 'لا يمكن حذف المطور الافتراضي.',
      });
      return;
    }

    const customList = readCustomDevelopers();
    const target = customList.find((d) => d.id === id);
    if (!target) {
      res.status(404).json({
        error: 'Developer not found.',
        errorAr: 'المطور غير موجود في القائمة المخصصة.',
      });
      return;
    }

    const inUse = readCatalog().some(
      (g) => (g.developerName || '').trim().toLowerCase() === target.name.trim().toLowerCase()
    );
    if (inUse) {
      res.status(400).json({
        error: 'Cannot delete a developer assigned to existing games.',
        errorAr: 'لا يمكن حذف هذا المطور لأنه مرتبط بألعاب حالية.',
      });
      return;
    }

    const nextCustom = customList.filter((d) => d.id !== id);
    writeCustomDevelopers(nextCustom);
    res.json({ ok: true, developers: readAllDevelopers() });
  });

  // Create and publish (or save hidden) a new game (ZIP/HTML5 or External Website URL)
  app.post(
    '/api/admin/games',
    requireAdmin,
    handleUploadMiddleware([
      { name: 'coverImage', maxCount: 1 },
      { name: 'gameZip', maxCount: 1 },
    ]),
    (req: AuthenticatedRequest, res) => {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
      const siteSettings = readSiteSettings();
      const rawDeveloperName =
        typeof req.body?.developerName === 'string'
          ? req.body.developerName.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH)
          : '';
      const developerName =
        rawDeveloperName || siteSettings.developerName || DEFAULT_SITE_SETTINGS.developerName || '';
      const version =
        typeof req.body?.version === 'string' && req.body.version.trim()
          ? req.body.version.trim().slice(0, GAME_LIMITS.MAX_VERSION_LENGTH)
          : '1.0';
      const releaseNotes =
        typeof req.body?.releaseNotes === 'string'
          ? req.body.releaseNotes.trim().slice(0, GAME_LIMITS.MAX_RELEASE_NOTES_LENGTH)
          : '';
      const requestedCreatedAt =
        typeof req.body?.createdAt === 'string' && req.body.createdAt.trim()
          ? new Date(req.body.createdAt.trim())
          : null;
      const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
      const requestedStatus = req.body?.status === 'hidden' ? 'hidden' : 'published';
      const orientation = normalizeGameOrientation(req.body?.orientation);
      const deviceCompatibility = normalizeDeviceCompatibility(
        req.body?.deviceCompatibility
      );
      const sourceType: GameSourceType = req.body?.sourceType === 'url' ? 'url' : 'zip';
      const gameUrl = typeof req.body?.gameUrl === 'string' ? req.body.gameUrl.trim() : '';
      const previewId = typeof req.body?.previewId === 'string' ? req.body.previewId.trim() : '';

      const validCategoryIds = readAllCategories().map((c) => c.id);
      const metaValidation = validateGameMetadata({
        title,
        description,
        category,
        validCategoryIds,
      });
      if (!metaValidation.valid) {
        res.status(400).json({
          error: `Validation failed: ${metaValidation.errorCode}`,
          errorAr: 'يرجى التحقق من اسم اللعبة والوصف والقائمة المحددة.',
        });
        return;
      }

      if (sourceType === 'url' && !isSafeExternalGameUrl(gameUrl)) {
        res.status(400).json({
          error: 'Valid external website URL (https:// or http://) is required.',
          errorAr: 'يرجى إدخال رابط موقع لعبة صالح يبدأ بـ https:// أو http://.',
        });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const coverFile = files?.coverImage?.[0];
      const zipFile = files?.gameZip?.[0];

      if (!coverFile) {
        res.status(400).json({
          error: 'Cover image is required.',
          errorAr: 'يرجى رفع صورة غلاف اللعبة.',
        });
        return;
      }

      if (coverFile.size > GAME_LIMITS.MAX_COVER_SIZE_BYTES) {
        res.status(413).json({
          error: 'Cover image must be 10 MB or smaller.',
          errorAr: 'حجم صورة الغلاف يجب ألا يتجاوز 10 ميجابايت.',
        });
        return;
      }

      const coverExt = detectImageExtension(coverFile);
      if (!coverExt) {
        res.status(400).json({
          error: 'Unsupported cover image format. Use PNG, JPG, WebP, or GIF.',
          errorAr: 'صيغة صورة الغلاف غير مدعومة. استخدم PNG أو JPG أو WebP.',
        });
        return;
      }

      const gameId = makeResourceId('game');
      const coverFilename = `${gameId}${coverExt}`;
      const coverDest = resolveConfinedTargetPath(COVERS_DIR, coverFilename);
      const gameDestDir = resolveConfinedTargetPath(GAMES_DIR, gameId);

      try {
        let entryUrl = '';
        let zipFileName = 'game.zip';
        let zipSizeBytes = 0;
        let fileCount = 1;

        if (sourceType === 'url') {
          entryUrl = gameUrl;
          zipFileName = 'external-url';
          zipSizeBytes = 0;
          fileCount = 0;
        } else {
          let entryHtmlPath = 'index.html';
          if (zipFile) {
            const extracted = extractOrSaveGamePackage(zipFile, gameDestDir);
            entryHtmlPath = extracted.entryHtmlPath;
            zipFileName = zipFile.originalname;
            zipSizeBytes = zipFile.size;
            fileCount = extracted.fileCount;
          } else if (previewId && isValidResourceId(previewId)) {
            const previewDir = resolveConfinedTargetPath(PREVIEWS_DIR, previewId);
            if (!fs.existsSync(previewDir)) {
              res.status(400).json({
                error: 'Preview package expired. Please select the game file again.',
                errorAr: 'انتهت صلاحية المعاينة المؤقتة. يرجى إعادة رفع ملف اللعبة.',
              });
              return;
            }
            fs.cpSync(previewDir, gameDestDir, { recursive: true });
            fs.rmSync(previewDir, { recursive: true, force: true });
            entryHtmlPath =
              typeof req.body?.entryHtmlPath === 'string' && req.body.entryHtmlPath.trim()
                ? req.body.entryHtmlPath.replace(/\\/g, '/').replace(/^\/+/, '')
                : 'index.html';
            zipFileName =
              typeof req.body?.zipFileName === 'string' && req.body.zipFileName
                ? req.body.zipFileName.slice(0, 255)
                : 'game.zip';
            zipSizeBytes = Math.max(0, Number(req.body?.zipSizeBytes) || 0);
            fileCount = Math.max(1, Number(req.body?.fileCount) || 1);
          } else {
            res.status(400).json({
              error: 'HTML5 game ZIP archive or website URL is required.',
              errorAr: 'يرجى رفع ملف اللعبة (ZIP / HTML5) أو إدخال رابط موقع اللعبة.',
            });
            return;
          }

          // Verify entryHtmlPath stays confined inside gameDestDir
          const entryFileOnDisk = resolveConfinedTargetPath(gameDestDir, entryHtmlPath);
          if (!fs.existsSync(entryFileOnDisk)) {
            throw new Error('Entry index.html missing after extraction.');
          }
          entryUrl = `/sandbox/games/${gameId}/${entryHtmlPath}`;
        }

        fs.writeFileSync(coverDest, coverFile.buffer);

        const catalog = readCatalog();
        const maxOrder = catalog.reduce((acc, g) => Math.max(acc, g.sortOrder || 0), 0);
        const now = new Date().toISOString();
        const createdAtIso =
          requestedCreatedAt && !Number.isNaN(requestedCreatedAt.getTime())
            ? requestedCreatedAt.toISOString()
            : now;

        const newGame: GameRecord = {
          id: gameId,
          title,
          description,
          developerName,
          version,
          releaseNotes,
          category: category as GameCategory,
          coverUrl: `/storage/covers/${coverFilename}`,
          entryUrl,
          sourceType,
          zipFileName,
          zipSizeBytes,
          fileCount,
          status: requestedStatus,
          orientation,
          deviceCompatibility,
          sortOrder: catalog.length === 0 ? 0 : maxOrder + 1,
          playsCount: 0,
          likesCount: 0,
          dislikesCount: 0,
          impressionsCount: 0,
          totalPlayDurationSec: 0,
          playSessionsCount: 0,
          maxPlayDurationSec: 0,
          reportsCount: 0,
          ownerUid: req.adminSub || 'local-admin',
          createdAt: createdAtIso,
          updatedAt: now,
        };

        catalog.push(newGame);
        writeCatalog(catalog);

        const responseGame =
          newGame.status === 'hidden' && newGame.sourceType !== 'url'
            ? {
                ...newGame,
                adminPreviewUrl: `${newGame.entryUrl}?previewToken=${encodeURIComponent(
                  signToken({
                    gameId: newGame.id,
                    exp: Date.now() + PREVIEW_TOKEN_TTL_MS,
                  })
                )}`,
              }
            : newGame;

        res.status(201).json({ game: responseGame });
      } catch (err) {
        fs.rmSync(coverDest, { force: true });
        fs.rmSync(gameDestDir, { recursive: true, force: true });
        const message = err instanceof Error ? err.message : 'Failed to publish game';
        res.status(400).json({
          error: message === 'INVALID_ZIP_ARCHIVE' ? 'Corrupted or invalid ZIP file.' : message,
          errorAr:
            message === 'INVALID_ZIP_ARCHIVE'
              ? 'ملف ZIP تالف أو غير صالح.'
              : message,
        });
      }
    }
  );

  // Reorder games
  app.post('/api/admin/games/reorder', requireAdmin, (req, res) => {
    const orderedIds = req.body?.orderedIds;
    if (!Array.isArray(orderedIds) || orderedIds.some((id) => typeof id !== 'string')) {
      res.status(400).json({ error: 'orderedIds array is required.' });
      return;
    }
    const orderMap = new Map<string, number>();
    orderedIds.forEach((id, idx) => orderMap.set(id, idx));

    const now = new Date().toISOString();
    const updated = readCatalog().map((g) => {
      const nextOrder = orderMap.get(g.id);
      if (typeof nextOrder === 'number') {
        return { ...g, sortOrder: nextOrder, updatedAt: now };
      }
      return g;
    });
    writeCatalog(updated);
    res.json({ games: updated.sort((a, b) => a.sortOrder - b.sortOrder) });
  });

  // Update game details, status, cover image, replace ZIP, or switch/update external URL
  app.patch(
    '/api/admin/games/:id',
    requireAdmin,
    handleUploadMiddleware([
      { name: 'coverImage', maxCount: 1 },
      { name: 'gameZip', maxCount: 1 },
    ]),
    (req, res) => {
      const { id } = req.params;
      if (!isValidResourceId(id)) {
        res.status(400).json({ error: 'Invalid game id', errorAr: 'معرف اللعبة غير صالح.' });
        return;
      }

      const catalog = readCatalog();
      const idx = catalog.findIndex((g) => g.id === id);
      if (idx === -1) {
        res.status(404).json({ error: 'Game not found', errorAr: 'اللعبة غير موجودة.' });
        return;
      }

      const existing = catalog[idx];
      const nextTitle =
        typeof req.body?.title === 'string' ? req.body.title.trim() : existing.title;
      const nextDescription =
        typeof req.body?.description === 'string'
          ? req.body.description.trim()
          : existing.description;
      const nextDeveloperName =
        typeof req.body?.developerName === 'string'
          ? req.body.developerName.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH)
          : existing.developerName || '';
      const nextVersion =
        typeof req.body?.version === 'string'
          ? req.body.version.trim().slice(0, GAME_LIMITS.MAX_VERSION_LENGTH)
          : existing.version || '';
      const nextReleaseNotes =
        typeof req.body?.releaseNotes === 'string'
          ? req.body.releaseNotes.trim().slice(0, GAME_LIMITS.MAX_RELEASE_NOTES_LENGTH)
          : existing.releaseNotes || '';
      const parsedCreatedAt =
        typeof req.body?.createdAt === 'string' && req.body.createdAt.trim()
          ? new Date(req.body.createdAt.trim())
          : null;
      const nextCreatedAt =
        parsedCreatedAt && !Number.isNaN(parsedCreatedAt.getTime())
          ? parsedCreatedAt.toISOString()
          : existing.createdAt;
      const nextCategory =
        typeof req.body?.category === 'string'
          ? req.body.category.trim()
          : existing.category;
      const nextStatus: GameStatus =
        req.body?.status === 'hidden' || req.body?.status === 'published'
          ? req.body.status
          : existing.status;
      const nextOrientation =
        typeof req.body?.orientation === 'string'
          ? normalizeGameOrientation(req.body.orientation)
          : normalizeGameOrientation(existing.orientation);
      const nextDeviceCompatibility =
        typeof req.body?.deviceCompatibility === 'string'
          ? normalizeDeviceCompatibility(req.body.deviceCompatibility)
          : normalizeDeviceCompatibility(existing.deviceCompatibility);

      const validCategoryIds = readAllCategories().map((c) => c.id);
      const metaValidation = validateGameMetadata({
        title: nextTitle,
        description: nextDescription,
        category: nextCategory,
        validCategoryIds,
      });
      if (!metaValidation.valid) {
        res.status(400).json({
          error: `Validation failed: ${metaValidation.errorCode}`,
          errorAr: 'يرجى التحقق من صحة البيانات المدخلة.',
        });
        return;
      }

      const requestedSourceType: GameSourceType | undefined =
        req.body?.sourceType === 'url'
          ? 'url'
          : req.body?.sourceType === 'zip'
          ? 'zip'
          : undefined;
      const incomingGameUrl =
        typeof req.body?.gameUrl === 'string' ? req.body.gameUrl.trim() : '';

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const coverFile = files?.coverImage?.[0];
      const zipFile = files?.gameZip?.[0];

      if (requestedSourceType === 'url') {
        const targetUrl = incomingGameUrl || (existing.sourceType === 'url' ? existing.entryUrl : '');
        if (!isSafeExternalGameUrl(targetUrl)) {
          res.status(400).json({
            error: 'Valid external website URL is required.',
            errorAr: 'يرجى إدخال رابط موقع لعبة صالح يبدأ بـ https:// أو http://.',
          });
          return;
        }
      }

      let nextCoverUrl = existing.coverUrl;
      let nextEntryUrl = existing.entryUrl;
      let nextSourceType: GameSourceType = existing.sourceType === 'url' ? 'url' : 'zip';
      let nextZipFileName = existing.zipFileName;
      let nextZipSizeBytes = existing.zipSizeBytes;
      let nextFileCount = existing.fileCount;

      try {
        if (coverFile) {
          if (coverFile.size > GAME_LIMITS.MAX_COVER_SIZE_BYTES) {
            res.status(413).json({
              error: 'Cover image exceeds 10 MB limit.',
              errorAr: 'حجم صورة الغلاف يتجاوز 10 ميجابايت.',
            });
            return;
          }
          const ext = detectImageExtension(coverFile);
          if (!ext) {
            res.status(400).json({
              error: 'Unsupported cover image format.',
              errorAr: 'صيغة صورة الغلاف غير مدعومة.',
            });
            return;
          }
          const newCoverFilename = `${id}_${Date.now().toString(36)}${ext}`;
          const newCoverDest = resolveConfinedTargetPath(COVERS_DIR, newCoverFilename);
          fs.writeFileSync(newCoverDest, coverFile.buffer);

          // Remove previous local cover if it exists inside COVERS_DIR
          if (existing.coverUrl.startsWith('/storage/covers/')) {
            const oldName = existing.coverUrl.slice('/storage/covers/'.length);
            if (oldName) {
              try {
                fs.rmSync(resolveConfinedTargetPath(COVERS_DIR, oldName), { force: true });
              } catch {
                // Ignore cleanup failure
              }
            }
          }
          nextCoverUrl = `/storage/covers/${newCoverFilename}`;
        }

        if (zipFile) {
          const stagingDir = resolveConfinedTargetPath(PREVIEWS_DIR, makeResourceId('stage'));
          try {
            const extracted = extractOrSaveGamePackage(zipFile, stagingDir);
            const gameDestDir = resolveConfinedTargetPath(GAMES_DIR, id);
            fs.rmSync(gameDestDir, { recursive: true, force: true });
            fs.cpSync(stagingDir, gameDestDir, { recursive: true });
            fs.rmSync(stagingDir, { recursive: true, force: true });

            nextEntryUrl = `/sandbox/games/${id}/${extracted.entryHtmlPath}`;
            nextSourceType = 'zip';
            nextZipFileName = zipFile.originalname;
            nextZipSizeBytes = zipFile.size;
            nextFileCount = extracted.fileCount;
          } catch (err) {
            fs.rmSync(stagingDir, { recursive: true, force: true });
            throw err;
          }
        } else if (requestedSourceType === 'url' && incomingGameUrl) {
          const gameDestDir = resolveConfinedTargetPath(GAMES_DIR, id);
          fs.rmSync(gameDestDir, { recursive: true, force: true });
          nextEntryUrl = incomingGameUrl;
          nextSourceType = 'url';
          nextZipFileName = 'external-url';
          nextZipSizeBytes = 0;
          nextFileCount = 0;
        }

        const baselineVersion = (existing.version || '1.0').trim() || '1.0';
        const hasAnyEdit =
          nextTitle !== existing.title ||
          nextDescription !== existing.description ||
          nextDeveloperName !== (existing.developerName || '') ||
          nextReleaseNotes !== (existing.releaseNotes || '') ||
          nextCategory !== existing.category ||
          nextStatus !== existing.status ||
          nextOrientation !== normalizeGameOrientation(existing.orientation) ||
          nextDeviceCompatibility !== normalizeDeviceCompatibility(existing.deviceCompatibility) ||
          nextCreatedAt !== existing.createdAt ||
          Boolean(coverFile) ||
          Boolean(zipFile) ||
          (requestedSourceType === 'url' &&
            (existing.sourceType !== 'url' ||
              (Boolean(incomingGameUrl) && incomingGameUrl !== existing.entryUrl)));

        const resolvedVersion =
          hasAnyEdit && (!nextVersion || nextVersion === baselineVersion)
            ? bumpGameVersion(baselineVersion)
            : nextVersion || baselineVersion;

        const updatedGame: GameRecord = {
          ...existing,
          title: nextTitle,
          description: nextDescription,
          developerName: nextDeveloperName,
          version: resolvedVersion,
          releaseNotes: nextReleaseNotes,
          category: nextCategory as GameCategory,
          coverUrl: nextCoverUrl,
          entryUrl: nextEntryUrl,
          sourceType: nextSourceType,
          zipFileName: nextZipFileName,
          zipSizeBytes: nextZipSizeBytes,
          fileCount: nextFileCount,
          status: nextStatus,
          orientation: nextOrientation,
          deviceCompatibility: nextDeviceCompatibility,
          createdAt: nextCreatedAt,
          updatedAt: new Date().toISOString(),
        };

        catalog[idx] = updatedGame;
        writeCatalog(catalog);
        const responseGame =
          updatedGame.status === 'hidden' && updatedGame.sourceType !== 'url'
            ? {
                ...updatedGame,
                adminPreviewUrl: `${updatedGame.entryUrl}?previewToken=${encodeURIComponent(
                  signToken({
                    gameId: updatedGame.id,
                    exp: Date.now() + PREVIEW_TOKEN_TTL_MS,
                  })
                )}`,
              }
            : updatedGame;
        res.json({ game: responseGame });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Update failed';
        res.status(400).json({
          error: message === 'INVALID_ZIP_ARCHIVE' ? 'Corrupted or invalid ZIP file.' : message,
          errorAr:
            message === 'INVALID_ZIP_ARCHIVE'
              ? 'ملف ZIP تالف أو غير صالح.'
              : message,
        });
      }
    }
  );

  // Delete game & clean up stored assets
  app.delete('/api/admin/games/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid game id', errorAr: 'معرف اللعبة غير صالح.' });
      return;
    }

    const catalog = readCatalog();
    const target = catalog.find((g) => g.id === id);
    if (!target) {
      res.status(404).json({ error: 'Game not found', errorAr: 'اللعبة غير موجودة.' });
      return;
    }

    const nextCatalog = catalog.filter((g) => g.id !== id);
    writeCatalog(nextCatalog);

    // Clean up extracted game folder and cover image
    try {
      fs.rmSync(resolveConfinedTargetPath(GAMES_DIR, id), { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
    if (target.coverUrl.startsWith('/storage/covers/')) {
      const oldName = target.coverUrl.slice('/storage/covers/'.length);
      if (oldName) {
        try {
          fs.rmSync(resolveConfinedTargetPath(COVERS_DIR, oldName), { force: true });
        } catch {
          // Non-fatal
        }
      }
    }

    const remainingReports = readReports().filter((r) => r.gameId !== id);
    writeReports(remainingReports);

    res.json({ ok: true, id });
  });

  // --- Protected Admin Game Issue Reports ---
  app.get('/api/admin/reports', requireAdmin, (_req, res) => {
    const reports = readReports().sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
    res.json({ reports });
  });

  app.patch('/api/admin/reports/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid report id' });
      return;
    }
    const nextStatus: GameReportStatus =
      req.body?.status === 'resolved' ? 'resolved' : 'open';
    const reports = readReports();
    const idx = reports.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    reports[idx] = {
      ...reports[idx],
      status: nextStatus,
      resolvedAt: nextStatus === 'resolved' ? new Date().toISOString() : undefined,
    };
    writeReports(reports);
    res.json({ report: reports[idx] });
  });

  app.delete('/api/admin/reports/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid report id' });
      return;
    }
    const reports = readReports();
    const target = reports.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    writeReports(reports.filter((r) => r.id !== id));

    const games = readCatalog();
    const gameIdx = games.findIndex((g) => g.id === target.gameId);
    if (gameIdx !== -1) {
      games[gameIdx] = {
        ...games[gameIdx],
        reportsCount: Math.max(0, (Number(games[gameIdx].reportsCount) || 0) - 1),
      };
      writeCatalog(games);
    }

    res.json({ ok: true, id });
  });

  // --- Site Settings (Telegram / Support) & Game Ads ---
  app.get('/api/settings', (_req, res) => {
    res.json({ settings: readSiteSettings() });
  });

  app.post('/api/telegram/click', (_req, res) => {
    const settings = readSiteSettings();
    const updated: SiteSettings = {
      ...settings,
      telegramClicks: (settings.telegramClicks || 0) + 1,
    };
    writeSiteSettings(updated);
    res.json({ telegramClicks: updated.telegramClicks });
  });

  app.patch('/api/admin/settings', requireAdmin, (req, res) => {
    const current = readSiteSettings();
    const rawTelegram =
      typeof req.body?.telegramUrl === 'string' ? req.body.telegramUrl.trim() : current.telegramUrl;
    const rawSupportUrl =
      typeof req.body?.supportUrl === 'string' ? req.body.supportUrl.trim() : current.supportUrl;
    const rawSupportNote =
      typeof req.body?.supportNote === 'string'
        ? req.body.supportNote.trim().slice(0, 400)
        : current.supportNote;
    const rawDeveloperName =
      typeof req.body?.developerName === 'string'
        ? req.body.developerName.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH)
        : current.developerName || DEFAULT_SITE_SETTINGS.developerName;
    const rawDeveloperBio =
      typeof req.body?.developerBio === 'string'
        ? req.body.developerBio.trim().slice(0, GAME_LIMITS.MAX_DEVELOPER_BIO_LENGTH)
        : current.developerBio || '';

    if (rawTelegram && !isSafeActionUrl(rawTelegram)) {
      res.status(400).json({
        error: 'Invalid Telegram URL.',
        errorAr: 'رابط تيليجرام غير صالح. استخدم https:// أو tg://',
      });
      return;
    }
    if (rawSupportUrl && !isSafeActionUrl(rawSupportUrl)) {
      res.status(400).json({
        error: 'Invalid Support URL.',
        errorAr: 'رابط الدعم غير صالح. استخدم https:// أو mailto:',
      });
      return;
    }

    const updated: SiteSettings = {
      ...current,
      telegramUrl: rawTelegram || DEFAULT_SITE_SETTINGS.telegramUrl,
      supportUrl: rawSupportUrl,
      supportNote: rawSupportNote,
      developerName: rawDeveloperName || DEFAULT_SITE_SETTINGS.developerName,
      developerBio: rawDeveloperBio,
    };
    writeSiteSettings(updated);
    res.json({ settings: updated });
  });

  app.get('/api/ads', (_req, res) => {
    const ads = readAds().filter((ad) => ad.active);
    res.json({ ads });
  });

  app.post('/api/ads/:id/impression', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid ad id' });
      return;
    }
    const ads = readAds();
    const idx = ads.findIndex((a) => a.id === id);
    if (idx === -1 || !ads[idx].active) {
      res.status(404).json({ error: 'Ad not found' });
      return;
    }
    ads[idx] = { ...ads[idx], impressions: ads[idx].impressions + 1 };
    writeAds(ads);
    res.json({ impressions: ads[idx].impressions });
  });

  app.post('/api/ads/:id/click', (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid ad id' });
      return;
    }
    const ads = readAds();
    const idx = ads.findIndex((a) => a.id === id);
    if (idx === -1 || !ads[idx].active) {
      res.status(404).json({ error: 'Ad not found' });
      return;
    }
    ads[idx] = { ...ads[idx], clicks: ads[idx].clicks + 1 };
    writeAds(ads);
    res.json({ clicks: ads[idx].clicks });
  });

  app.get('/api/admin/ads', requireAdmin, (_req, res) => {
    res.json({ ads: readAds() });
  });

  app.post(
    '/api/admin/ads',
    requireAdmin,
    handleUploadMiddleware([{ name: 'adImage', maxCount: 1 }]),
    (req, res) => {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 300)
          : '';
      const targetUrl =
        typeof req.body?.targetUrl === 'string' ? req.body.targetUrl.trim() : '';
      const placement: AdPlacement =
        req.body?.placement === 'player_banner' ? 'player_banner' : 'player_overlay';
      const active = req.body?.active !== 'false' && req.body?.active !== false;

      if (!title) {
        res.status(400).json({
          error: 'Ad title is required.',
          errorAr: 'يرجى إدخال عنوان الإعلان.',
        });
        return;
      }
      if (!targetUrl || !isSafeActionUrl(targetUrl)) {
        res.status(400).json({
          error: 'Valid target URL or game link is required.',
          errorAr: 'يرجى إدخال رابط لعبة أو رابط ويب صالح للإعلان.',
        });
        return;
      }

      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const adImage = files?.adImage?.[0];
      if (!adImage) {
        res.status(400).json({
          error: 'Ad square image (1:1) is required.',
          errorAr: 'يرجى رفع صورة الإعلان (1:1).',
        });
        return;
      }

      if (adImage.size > GAME_LIMITS.MAX_COVER_SIZE_BYTES) {
        res.status(413).json({
          error: 'Ad image exceeds size limit.',
          errorAr: 'حجم صورة الإعلان يتجاوز الحد الأقصى المسموح.',
        });
        return;
      }

      const ext = detectImageExtension(adImage);
      if (!ext) {
        res.status(400).json({
          error: 'Unsupported ad image format.',
          errorAr: 'صيغة صورة الإعلان غير مدعومة.',
        });
        return;
      }

      const adId = makeResourceId('ad');
      const fileName = `${adId}${ext}`;
      const dest = resolveConfinedTargetPath(ADS_DIR, fileName);
      fs.writeFileSync(dest, adImage.buffer);

      const newAd: GameAdRecord = {
        id: adId,
        title,
        description,
        imageUrl: `/storage/ads/${fileName}`,
        targetUrl,
        placement,
        active,
        impressions: 0,
        clicks: 0,
        createdAt: new Date().toISOString(),
      };

      const ads = readAds();
      ads.unshift(newAd);
      writeAds(ads);
      res.status(201).json({ ad: newAd });
    }
  );

  app.patch('/api/admin/ads/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid ad id' });
      return;
    }
    const ads = readAds();
    const idx = ads.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Ad not found' });
      return;
    }
    const existing = ads[idx];
    const nextActive =
      typeof req.body?.active === 'boolean' ? req.body.active : existing.active;
    const nextPlacement: AdPlacement =
      req.body?.placement === 'player_banner' || req.body?.placement === 'player_overlay'
        ? req.body.placement
        : existing.placement;

    ads[idx] = {
      ...existing,
      active: nextActive,
      placement: nextPlacement,
    };
    writeAds(ads);
    res.json({ ad: ads[idx] });
  });

  app.delete('/api/admin/ads/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    if (!isValidResourceId(id)) {
      res.status(400).json({ error: 'Invalid ad id' });
      return;
    }
    const ads = readAds();
    const target = ads.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Ad not found' });
      return;
    }
    writeAds(ads.filter((a) => a.id !== id));
    if (target.imageUrl.startsWith('/storage/ads/')) {
      const oldName = target.imageUrl.slice('/storage/ads/'.length);
      if (oldName) {
        try {
          fs.rmSync(resolveConfinedTargetPath(ADS_DIR, oldName), { force: true });
        } catch {
          // Non-fatal
        }
      }
    }
    res.json({ ok: true, id });
  });

  // Vite middleware in development, static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // HMR is disabled in AI Studio; serve a WebSocket-free Vite client shim so CSS and
    // module helpers work without attempting unreachable wss://...:24678 connections.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
import "/@vite/env";
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll(\`link[rel="stylesheet"][data-vite-dev-id="\${CSS.escape(id)}"]\`).forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends (globalThis.HTMLElement || class {}) {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API endpoint not found' });
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MO GAMES server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MO GAMES server:', err);
  process.exit(1);
});
