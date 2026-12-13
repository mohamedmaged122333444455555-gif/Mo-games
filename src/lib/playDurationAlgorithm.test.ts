import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameRecord } from '../types/game';
import {
  computeGameDurationMetrics,
  computePlatformDurationStats,
  formatDurationCompact,
} from './playDurationAlgorithm';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: 'g1',
    title: 'Sample',
    description: '',
    category: 'action',
    coverUrl: '/c.png',
    entryUrl: '/s/index.html',
    zipFileName: 'g.zip',
    zipSizeBytes: 1000,
    fileCount: 1,
    status: 'published',
    orientation: 'responsive',
    deviceCompatibility: 'both',
    sortOrder: 0,
    playsCount: 10,
    likesCount: 2,
    ownerUid: 'admin',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('computeGameDurationMetrics computes avg, longest, suggested range, and multiplier', () => {
  const empty = computeGameDurationMetrics(makeGame());
  assert.equal(empty.avgPlayDurationSec, 0);
  assert.equal(empty.longestPlayDurationSec, 0);
  assert.equal(empty.tier, 'no_data');
  assert.equal(empty.engagementMultiplier, 1.0);

  const shortBounce = computeGameDurationMetrics(
    makeGame({ totalPlayDurationSec: 40, playSessionsCount: 5, maxPlayDurationSec: 12 })
  );
  assert.equal(shortBounce.avgPlayDurationSec, 8);
  assert.equal(shortBounce.longestPlayDurationSec, 12);
  assert.equal(shortBounce.tier, 'quick');
  assert.ok(shortBounce.engagementMultiplier < 1.0);

  const stickyGame = computeGameDurationMetrics(
    makeGame({ totalPlayDurationSec: 1800, playSessionsCount: 5, maxPlayDurationSec: 720 })
  );
  assert.equal(stickyGame.avgPlayDurationSec, 360);
  assert.equal(stickyGame.longestPlayDurationSec, 720);
  assert.equal(stickyGame.tier, 'long');
  assert.ok(stickyGame.recommendedMinSec >= 200 && stickyGame.recommendedMinSec < stickyGame.recommendedMaxSec);
  assert.ok(stickyGame.engagementMultiplier > 1.25);
});

test('computePlatformDurationStats aggregates weighted average and longest across catalog', () => {
  const g1 = makeGame({
    id: 'g1',
    title: 'Fast',
    totalPlayDurationSec: 120,
    playSessionsCount: 4,
    maxPlayDurationSec: 45,
  });
  const g2 = makeGame({
    id: 'g2',
    title: 'Deep RPG',
    totalPlayDurationSec: 900,
    playSessionsCount: 2,
    maxPlayDurationSec: 600,
  });

  const stats = computePlatformDurationStats([g1, g2]);
  assert.equal(stats.totalPlayDurationSec, 1020);
  assert.equal(stats.totalPlaySessions, 6);
  assert.equal(stats.avgPlayDurationSec, 170);
  assert.equal(stats.longestPlayDurationSec, 600);
  assert.equal(stats.longestGame?.id, 'g2');
  assert.equal(stats.highestAvgGame?.id, 'g2');
  assert.equal(stats.tier, 'medium');
  assert.ok(stats.recommendedMinSec > 0 && stats.recommendedMaxSec > stats.recommendedMinSec);
});

test('formatDurationCompact formats Arabic and English durations cleanly', () => {
  assert.equal(formatDurationCompact(0, 'ar'), '—');
  assert.equal(formatDurationCompact(45, 'ar'), '45 ث');
  assert.equal(formatDurationCompact(185, 'en'), '3m 5s');
  assert.equal(formatDurationCompact(3720, 'en'), '1h 2m');
});
