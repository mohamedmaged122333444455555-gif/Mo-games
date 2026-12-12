import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  injectSandboxStorageShim,
  inspectZipEntries,
  isLikelyZipBuffer,
  isSafeZipEntryPath,
  isStandaloneHtmlFilename,
  resolveConfinedTargetPath,
} from './zipSecurity.ts';

test('blocks directory traversal paths in ZIP entries', () => {
  assert.equal(isSafeZipEntryPath('../evil.html'), false);
  assert.equal(isSafeZipEntryPath('sub/../../evil.js'), false);
  assert.equal(isSafeZipEntryPath('/etc/passwd'), false);
  assert.equal(isSafeZipEntryPath('C:\\Windows\\system32\\cmd.exe'), false);
  assert.equal(isSafeZipEntryPath('assets/sprite.png'), true);

  const result = inspectZipEntries([
    { entryName: 'index.html', isDirectory: false, uncompressedSize: 500 },
    { entryName: '../../outside.txt', isDirectory: false, uncompressedSize: 100 },
  ]);
  assert.equal(result.valid, false);
});

test('requires an index.html file in the archive', () => {
  const result = inspectZipEntries([
    { entryName: 'main.js', isDirectory: false, uncompressedSize: 200 },
    { entryName: 'style.css', isDirectory: false, uncompressedSize: 150 },
  ]);
  assert.equal(result.valid, false);
});

test('resolves single top-level wrapper folder index.html automatically', () => {
  const result = inspectZipEntries([
    { entryName: '__MACOSX/._index.html', isDirectory: false, uncompressedSize: 100 },
    { entryName: 'my-html5-game/', isDirectory: true, uncompressedSize: 0 },
    { entryName: 'my-html5-game/index.html', isDirectory: false, uncompressedSize: 1200 },
    { entryName: 'my-html5-game/js/game.js', isDirectory: false, uncompressedSize: 3400 },
    { entryName: 'my-html5-game/css/style.css', isDirectory: false, uncompressedSize: 800 },
  ]);
  assert.equal(result.valid, true);
  assert.equal(result.stripPrefix, 'my-html5-game/');
  assert.equal(result.entryHtmlPath, 'index.html');
  assert.equal(result.fileCount, 3);
});

test('blocks dangerous executable and server script extensions', () => {
  const result = inspectZipEntries([
    { entryName: 'index.html', isDirectory: false, uncompressedSize: 500 },
    { entryName: 'shell.php', isDirectory: false, uncompressedSize: 250 },
  ]);
  assert.equal(result.valid, false);
});

test('resolveConfinedTargetPath enforces base directory boundary', () => {
  const base = '/tmp/sandbox-games';
  const safe = resolveConfinedTargetPath(base, 'assets/hero.png');
  assert.equal(safe, path.resolve(base, 'assets/hero.png'));
  assert.throws(() => resolveConfinedTargetPath(base, '../escape.txt'));
});

test('detects standalone HTML5 files and ZIP magic bytes safely', () => {
  assert.equal(isStandaloneHtmlFilename('game.html'), true);
  assert.equal(isStandaloneHtmlFilename('INDEX.HTM'), true);
  assert.equal(isStandaloneHtmlFilename('game.zip'), false);
  assert.equal(isLikelyZipBuffer(Buffer.from([0x50, 0x4b, 0x03, 0x04])), true);
  assert.equal(isLikelyZipBuffer(Buffer.from('<!doctype html>')), false);
});

test('injectSandboxStorageShim injects safe fallback once into HTML head', () => {
  const raw = '<!doctype html><html><head><title>Game</title></head><body></body></html>';
  const injected = injectSandboxStorageShim(raw);
  assert.ok(injected.includes('__mo_test'));
  assert.ok(injected.indexOf('__mo_test') < injected.indexOf('<title>'));
  assert.equal(injectSandboxStorageShim(injected), injected);
});

