import path from 'node:path';

export interface ZipEntryDescriptor {
  entryName: string;
  isDirectory: boolean;
  uncompressedSize: number;
}

export interface ZipInspectionResult {
  valid: boolean;
  error?: string;
  errorAr?: string;
  entryHtmlPath?: string;
  stripPrefix?: string;
  fileCount: number;
  totalUncompressedBytes: number;
  safeEntries: string[];
}

export const DANGEROUS_EXTENSIONS = new Set([
  '.php',
  '.phtml',
  '.exe',
  '.dll',
  '.bat',
  '.cmd',
  '.sh',
  '.bash',
  '.zsh',
  '.ps1',
  '.msi',
  '.app',
  '.dmg',
  '.deb',
  '.rpm',
  '.py',
  '.rb',
  '.pl',
  '.cgi',
  '.jsp',
  '.asp',
  '.aspx',
  '.htaccess',
  '.env',
]);

export const MAX_ZIP_UNCOMPRESSED_BYTES = 150 * 1024 * 1024; // 150 MB
export const MAX_ZIP_ENTRY_COUNT = 2000;

export function isSafeZipEntryPath(rawPath: string): boolean {
  if (!rawPath || rawPath.includes('\0')) return false;
  const normalized = rawPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;

  const segments = normalized.split('/').filter((s) => s.length > 0);
  if (segments.length === 0) return false;
  for (const seg of segments) {
    if (seg === '.' || seg === '..') return false;
  }
  return true;
}

export function shouldIgnoreZipEntry(rawPath: string): boolean {
  const normalized = rawPath.replace(/\\/g, '/');
  return (
    normalized.startsWith('__MACOSX/') ||
    normalized === '__MACOSX' ||
    normalized.endsWith('/.DS_Store') ||
    normalized === '.DS_Store' ||
    normalized.endsWith('/Thumbs.db') ||
    normalized === 'Thumbs.db'
  );
}

export function inspectZipEntries(entries: ZipEntryDescriptor[]): ZipInspectionResult {
  let fileCount = 0;
  let totalUncompressedBytes = 0;
  const safeEntries: string[] = [];

  for (const entry of entries) {
    if (shouldIgnoreZipEntry(entry.entryName)) {
      continue;
    }

    if (!isSafeZipEntryPath(entry.entryName)) {
      return {
        valid: false,
        error: `Unsafe file path detected in ZIP archive: ${entry.entryName}`,
        errorAr: 'يحتوي ملف ZIP على مسار غير آمن.',
        fileCount,
        totalUncompressedBytes,
        safeEntries: [],
      };
    }

    if (entry.isDirectory) {
      continue;
    }

    fileCount += 1;
    if (fileCount > MAX_ZIP_ENTRY_COUNT) {
      return {
        valid: false,
        error: `ZIP archive exceeds maximum allowed file count (${MAX_ZIP_ENTRY_COUNT}).`,
        errorAr: `يتجاوز ملف ZIP الحد الأقصى لعدد الملفات (${MAX_ZIP_ENTRY_COUNT}).`,
        fileCount,
        totalUncompressedBytes,
        safeEntries: [],
      };
    }

    const size = Math.max(0, Number(entry.uncompressedSize) || 0);
    totalUncompressedBytes += size;
    if (totalUncompressedBytes > MAX_ZIP_UNCOMPRESSED_BYTES) {
      return {
        valid: false,
        error: 'ZIP archive uncompressed size exceeds 150 MB limit.',
        errorAr: 'الحجم المستخرج لملف ZIP يتجاوز الحد المسموح به (150 ميجابايت).',
        fileCount,
        totalUncompressedBytes,
        safeEntries: [],
      };
    }

    const normalized = entry.entryName.replace(/\\/g, '/');
    const ext = path.posix.extname(normalized).toLowerCase();
    const baseName = path.posix.basename(normalized).toLowerCase();

    if (DANGEROUS_EXTENSIONS.has(ext) || baseName === '.htaccess' || baseName === '.env') {
      return {
        valid: false,
        error: `Disallowed executable or server script inside ZIP: ${normalized}`,
        errorAr: `يحتوي ملف ZIP على ملف غير مسموح به لأسباب أمنية (${baseName}).`,
        fileCount,
        totalUncompressedBytes,
        safeEntries: [],
      };
    }

    safeEntries.push(normalized);
  }

  if (safeEntries.length === 0) {
    return {
      valid: false,
      error: 'The uploaded ZIP archive is empty.',
      errorAr: 'ملف ZIP المرفوع فارغ ولا يحتوي على ملفات لعبة.',
      fileCount: 0,
      totalUncompressedBytes: 0,
      safeEntries: [],
    };
  }

  // Locate index.html: prefer root index.html, otherwise check if all files share a single top-level directory with index.html
  const rootIndex = safeEntries.find((e) => e.toLowerCase() === 'index.html');
  if (rootIndex) {
    return {
      valid: true,
      entryHtmlPath: rootIndex,
      stripPrefix: '',
      fileCount,
      totalUncompressedBytes,
      safeEntries,
    };
  }

  // Check for single top-level folder wrapping the game (e.g., "my-game/index.html")
  const topFolders = new Set(
    safeEntries
      .map((e) => {
        const idx = e.indexOf('/');
        return idx > 0 ? e.slice(0, idx) : '';
      })
      .filter(Boolean)
  );

  if (topFolders.size === 1) {
    const prefix = Array.from(topFolders)[0];
    const nestedIndex = safeEntries.find(
      (e) => e.toLowerCase() === `${prefix.toLowerCase()}/index.html`
    );
    if (nestedIndex) {
      return {
        valid: true,
        entryHtmlPath: nestedIndex.slice(prefix.length + 1),
        stripPrefix: `${prefix}/`,
        fileCount,
        totalUncompressedBytes,
        safeEntries,
      };
    }
  }

  // Fallback: look for any index.html at shallowest depth
  const allIndexes = safeEntries
    .filter((e) => path.posix.basename(e).toLowerCase() === 'index.html')
    .sort((a, b) => a.split('/').length - b.split('/').length);

  if (allIndexes.length > 0) {
    return {
      valid: true,
      entryHtmlPath: allIndexes[0],
      stripPrefix: '',
      fileCount,
      totalUncompressedBytes,
      safeEntries,
    };
  }

  return {
    valid: false,
    error: 'ZIP archive must contain an index.html entry file.',
    errorAr: 'يجب أن يحتوي ملف ZIP على ملف index.html الرئيسي للعبة.',
    fileCount,
    totalUncompressedBytes,
    safeEntries: [],
  };
}

export function resolveConfinedTargetPath(baseDir: string, relativePath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Path traversal attempt blocked: ${relativePath}`);
  }
  return resolvedTarget;
}

export function isStandaloneHtmlFilename(filename: string): boolean {
  const lower = (filename || '').trim().toLowerCase();
  return lower.endsWith('.html') || lower.endsWith('.htm');
}

export function isLikelyZipBuffer(buf: Buffer): boolean {
  if (!buf || buf.length < 4) return false;
  // ZIP local file header or empty archive signature: PK\x03\x04 / PK\x05\x06 / PK\x01\x02
  return buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x01);
}

const SANDBOX_STORAGE_SHIM = `<script>(function(){function mkStore(){var d=Object.create(null);return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null;},setItem:function(k,v){d[String(k)]=String(v);},removeItem:function(k){delete d[String(k)];},clear:function(){d=Object.create(null);},key:function(i){var keys=Object.keys(d);return i>=0&&i<keys.length?keys[i]:null;},get length(){return Object.keys(d).length;}};}try{var t=window.localStorage;t.getItem('__mo_test');}catch(_){try{Object.defineProperty(window,'localStorage',{value:mkStore(),configurable:true});}catch(__){}}try{var s=window.sessionStorage;s.getItem('__mo_test');}catch(_){try{Object.defineProperty(window,'sessionStorage',{value:mkStore(),configurable:true});}catch(__){}}})();</script>`;

/**
 * Injects an in-memory localStorage/sessionStorage fallback ONLY when running inside
 * an opaque-origin sandboxed iframe where native Storage throws SecurityError.
 */
export function injectSandboxStorageShim(html: string): string {
  if (!html || html.includes('__mo_test')) return html;
  const headMatch = html.match(/<head(\s[^>]*)?>/i);
  if (headMatch && headMatch.index !== undefined) {
    const insertAt = headMatch.index + headMatch[0].length;
    return html.slice(0, insertAt) + SANDBOX_STORAGE_SHIM + html.slice(insertAt);
  }
  const htmlMatch = html.match(/<html(\s[^>]*)?>/i);
  if (htmlMatch && htmlMatch.index !== undefined) {
    const insertAt = htmlMatch.index + htmlMatch[0].length;
    return html.slice(0, insertAt) + SANDBOX_STORAGE_SHIM + html.slice(insertAt);
  }
  return SANDBOX_STORAGE_SHIM + html;
}

