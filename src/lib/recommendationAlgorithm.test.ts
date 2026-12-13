import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameRecord } from '../types/game.ts';
import {
  computeCategoryAffinity,
  computeDeviceSuitabilityMultiplier,
  computeTrendingScore,
  detectDeviceTarget,
  getCrossPromoGames,
  rankGamesWithAlgorithm,
} from './recommendationAlgorithm.ts';

const nowMs = Date.parse('2026-12-12T12:00:00.000Z');

const games: GameRecord[] = [
  {
    id: 'g_action',
    title: 'Action Strike',
    description: 'Fast arcade combat',
    category: 'action',
    coverUrl: '/a.png',
    entryUrl: '/a/index.html',
    zipFileName: 'a.zip',
    zipSizeBytes: 1000,
    fileCount: 3,
    status: 'published',
    orientation: 'landscape',
    deviceCompatibility: 'desktop',
    sortOrder: 0,
    playsCount: 10,
    likesCount: 1,
    ownerUid: 'admin',
    createdAt: '2026-12-10T12:00:00.000Z',
    updatedAt: '2026-12-10T12:00:00.000Z',
  },
  {
    id: 'g_puzzle',
    title: 'Brain Cube',
    description: 'Logic puzzle game',
    category: 'puzzle',
    coverUrl: '/p.png',
    entryUrl: '/p/index.html',
    zipFileName: 'p.zip',
    zipSizeBytes: 1200,
    fileCount: 4,
    status: 'published',
    orientation: 'portrait',
    deviceCompatibility: 'mobile',
    sortOrder: 1,
    playsCount: 40,
    likesCount: 12,
    ownerUid: 'admin',
    createdAt: '2026-12-11T12:00:00.000Z',
    updatedAt: '2026-12-11T12:00:00.000Z',
  },
  {
    id: 'g_puzzle_new',
    title: 'Pattern Solver',
    description: 'Fresh puzzle challenge',
    category: 'puzzle',
    coverUrl: '/pn.png',
    entryUrl: '/pn/index.html',
    zipFileName: 'pn.zip',
    zipSizeBytes: 1200,
    fileCount: 4,
    status: 'published',
    orientation: 'responsive',
    deviceCompatibility: 'both',
    sortOrder: 2,
    playsCount: 15,
    likesCount: 6,
    ownerUid: 'admin',
    createdAt: '2026-12-12T11:00:00.000Z',
    updatedAt: '2026-12-12T11:00:00.000Z',
  },
  {
    id: 'g_hidden',
    title: 'Hidden Draft',
    description: 'Not published',
    category: 'racing',
    coverUrl: '/h.png',
    entryUrl: '/h/index.html',
    zipFileName: 'h.zip',
    zipSizeBytes: 500,
    fileCount: 2,
    status: 'hidden',
    orientation: 'responsive',
    deviceCompatibility: 'both',
    sortOrder: 3,
    playsCount: 500,
    likesCount: 100,
    ownerUid: 'admin',
    createdAt: '2026-12-12T11:30:00.000Z',
    updatedAt: '2026-12-12T11:30:00.000Z',
  },
];

test('computeTrendingScore rewards higher engagement and recency', () => {
  const s1 = computeTrendingScore(games[0], nowMs);
  const s2 = computeTrendingScore(games[1], nowMs);
  assert.ok(s2 > s1);
});

test('computeCategoryAffinity accumulates weights from likes and recent plays', () => {
  const affinity = computeCategoryAffinity(games, {
    likedIds: ['g_puzzle'],
    recentPlays: [
      {
        gameId: 'g_puzzle',
        title: 'Brain Cube',
        category: 'puzzle',
        coverUrl: '/p.png',
        playCount: 2,
        lastPlayedAt: '2026-12-12T10:00:00.000Z',
      },
    ],
  });
  assert.equal(affinity.get('puzzle'), 6);
  assert.equal(affinity.get('action'), undefined);
});

test('detectDeviceTarget and device suitability prioritize matching orientation and device', () => {
  assert.equal(detectDeviceTarget(390, true), 'mobile');
  assert.equal(detectDeviceTarget(1440, false), 'desktop');

  const mobileBoostForMobileGame = computeDeviceSuitabilityMultiplier(games[1], 'mobile');
  const mobileBoostForDesktopGame = computeDeviceSuitabilityMultiplier(games[0], 'mobile');
  assert.ok(mobileBoostForMobileGame > mobileBoostForDesktopGame);

  const desktopBoostForDesktopGame = computeDeviceSuitabilityMultiplier(games[0], 'desktop');
  const desktopBoostForMobileGame = computeDeviceSuitabilityMultiplier(games[1], 'desktop');
  assert.ok(desktopBoostForDesktopGame > desktopBoostForMobileGame);
});

test('rankGamesWithAlgorithm supports smart, most_liked, popular, and recent modes', () => {
  const mostLiked = rankGamesWithAlgorithm(games, 'most_liked', {}, nowMs);
  assert.deepEqual(
    mostLiked.map((g) => g.id),
    ['g_puzzle', 'g_puzzle_new', 'g_action']
  );

  const recent = rankGamesWithAlgorithm(games, 'recent', {}, nowMs);
  assert.deepEqual(
    recent.map((g) => g.id),
    ['g_puzzle_new', 'g_puzzle', 'g_action']
  );

  const smartMobile = rankGamesWithAlgorithm(
    games,
    'smart',
    { likedIds: ['g_puzzle'], deviceTarget: 'mobile' },
    nowMs
  );
  assert.equal(smartMobile.length, 3);
  assert.ok(smartMobile.every((g) => g.status === 'published'));
  assert.equal(smartMobile[smartMobile.length - 1].id, 'g_action');
});

test('getCrossPromoGames excludes current game and hidden games', () => {
  const promos = getCrossPromoGames(games, 'g_puzzle', { deviceTarget: 'desktop' }, 4, nowMs);
  assert.equal(promos.length, 2);
  assert.ok(promos.every((g) => g.id !== 'g_puzzle' && g.id !== 'g_hidden'));
});

test('dislikes lower recommendation ranking both personally and globally', () => {
  const likedAndClean: GameRecord = {
    ...games[2],
    id: 'g_clean',
    playsCount: 20,
    likesCount: 5,
    dislikesCount: 0,
    totalPlayDurationSec: 600,
    playSessionsCount: 4,
    maxPlayDurationSec: 240,
  };
  const heavilyDisliked: GameRecord = {
    ...games[2],
    id: 'g_bad',
    playsCount: 50,
    likesCount: 5,
    dislikesCount: 20,
  };

  const globalRanked = rankGamesWithAlgorithm([heavilyDisliked, likedAndClean], 'smart', {}, nowMs);
  assert.equal(globalRanked[0].id, 'g_clean');

  const personalRanked = rankGamesWithAlgorithm(
    [games[1], games[2]],
    'smart',
    { dislikedIds: [games[1].id], deviceTarget: 'mobile' },
    nowMs
  );
  assert.equal(personalRanked[0].id, games[2].id);
});

test('higher CTR and positive interaction raise recommendation score', () => {
  const highCtrGame: GameRecord = {
    ...games[2],
    id: 'g_high_ctr',
    impressionsCount: 40,
    playsCount: 30, // 75% CTR
    likesCount: 15,
    dislikesCount: 0,
    playSessionsCount: 10,
    totalPlayDurationSec: 1200,
    maxPlayDurationSec: 300,
  };
  const lowCtrGame: GameRecord = {
    ...games[2],
    id: 'g_low_ctr',
    impressionsCount: 500,
    playsCount: 30, // 6% CTR
    likesCount: 2,
    dislikesCount: 1,
    playSessionsCount: 2,
    totalPlayDurationSec: 100,
    maxPlayDurationSec: 60,
  };

  const ranked = rankGamesWithAlgorithm([lowCtrGame, highCtrGame], 'smart', {}, nowMs);
  assert.equal(ranked[0].id, 'g_high_ctr');
});


