import test from 'node:test';
import assert from 'node:assert/strict';
import type { GameAdRecord, GameRecord } from '../types/game.ts';
import { isSafeActionUrl } from '../types/game.ts';
import {
  computeAdminStats,
  filterPublicGames,
  getMostPlayedGames,
  getRecentlyAddedGames,
  getSuggestedGames,
  reorderGameIds,
  selectActiveAds,
} from './catalogLogic.ts';

const sampleGames: GameRecord[] = [
  {
    id: 'g1',
    title: 'Desert Drift',
    description: 'Fast desert racing',
    category: 'racing',
    coverUrl: '/c1.png',
    entryUrl: '/g1/index.html',
    zipFileName: 'drift.zip',
    zipSizeBytes: 1000,
    fileCount: 3,
    status: 'published',
    orientation: 'landscape',
    deviceCompatibility: 'both',
    sortOrder: 2,
    playsCount: 45,
    likesCount: 5,
    ownerUid: 'admin1',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  },
  {
    id: 'g2',
    title: 'Logic Grid',
    description: 'Brain puzzle challenge',
    category: 'puzzle',
    coverUrl: '/c2.png',
    entryUrl: '/g2/index.html',
    zipFileName: 'logic.zip',
    zipSizeBytes: 2000,
    fileCount: 5,
    status: 'published',
    orientation: 'portrait',
    deviceCompatibility: 'mobile',
    sortOrder: 1,
    playsCount: 120,
    likesCount: 15,
    ownerUid: 'admin1',
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
  },
  {
    id: 'g3',
    title: 'Hidden Prototype',
    description: 'Internal test build',
    category: 'action',
    coverUrl: '/c3.png',
    entryUrl: '/g3/index.html',
    zipFileName: 'proto.zip',
    zipSizeBytes: 3000,
    fileCount: 4,
    status: 'hidden',
    orientation: 'responsive',
    deviceCompatibility: 'desktop',
    sortOrder: 0,
    playsCount: 15,
    likesCount: 2,
    ownerUid: 'admin1',
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  },
  {
    id: 'g4',
    title: 'Neon Track',
    description: 'Racing sequel',
    category: 'racing',
    coverUrl: '/c4.png',
    entryUrl: '/g4/index.html',
    zipFileName: 'track.zip',
    zipSizeBytes: 2200,
    fileCount: 4,
    status: 'published',
    orientation: 'responsive',
    deviceCompatibility: 'both',
    sortOrder: 3,
    playsCount: 30,
    likesCount: 3,
    ownerUid: 'admin1',
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z',
  },
];

test('computeAdminStats totals published, hidden, plays, likes, storage, and categories accurately', () => {
  const stats = computeAdminStats(sampleGames);
  assert.equal(stats.totalGames, 4);
  assert.equal(stats.totalPlays, 210);
  assert.equal(stats.totalLikes, 25);
  assert.equal(stats.publishedCount, 3);
  assert.equal(stats.hiddenCount, 1);
  assert.equal(stats.totalStorageBytes, 8200);
  assert.equal(stats.avgPlaysPerGame, 52.5);
  assert.equal(stats.topGames[0].id, 'g2');
  assert.equal(stats.categoryStats.length, 3);
});

test('filterPublicGames hides hidden games and filters by query/category', () => {
  const allPublic = filterPublicGames(sampleGames, {});
  assert.deepEqual(
    allPublic.map((g) => g.id),
    ['g2', 'g1', 'g4']
  );

  const puzzleOnly = filterPublicGames(sampleGames, { category: 'puzzle' });
  assert.deepEqual(
    puzzleOnly.map((g) => g.id),
    ['g2']
  );

  const searchResult = filterPublicGames(sampleGames, { query: 'desert' });
  assert.deepEqual(
    searchResult.map((g) => g.id),
    ['g1']
  );
});

test('getRecentlyAddedGames and getMostPlayedGames return correct order', () => {
  assert.deepEqual(
    getRecentlyAddedGames(sampleGames).map((g) => g.id),
    ['g4', 'g2', 'g1']
  );
  assert.deepEqual(
    getMostPlayedGames(sampleGames).map((g) => g.id),
    ['g2', 'g1', 'g4']
  );
});

test('getSuggestedGames excludes current game and prioritizes matching category', () => {
  const suggested = getSuggestedGames(sampleGames, 'g1', 'racing', 4);
  assert.equal(
    suggested.some((g) => g.id === 'g1'),
    false
  );
  assert.equal(
    suggested.some((g) => g.id === 'g3'),
    false
  );
  assert.equal(suggested[0].id, 'g4');
});

test('selectActiveAds filters active ads by placement and validates URLs', () => {
  const ads: GameAdRecord[] = [
    {
      id: 'ad1',
      title: 'Promo 1',
      description: 'Play now',
      imageUrl: '/ad1.png',
      targetUrl: '/play/g1',
      placement: 'player_overlay',
      active: true,
      impressions: 10,
      clicks: 2,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'ad2',
      title: 'Paused',
      description: 'Off',
      imageUrl: '/ad2.png',
      targetUrl: 'https://example.com',
      placement: 'player_overlay',
      active: false,
      impressions: 0,
      clicks: 0,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  assert.deepEqual(
    selectActiveAds(ads, 'player_overlay').map((a) => a.id),
    ['ad1']
  );
  assert.equal(isSafeActionUrl('javascript:alert(1)'), false);
  assert.equal(isSafeActionUrl('https://t.me/mogames'), true);
  assert.equal(isSafeActionUrl('/play/g1'), true);
});

test('reorderGameIds swaps adjacent items safely', () => {
  assert.deepEqual(reorderGameIds(['a', 'b', 'c'], 'b', 'up'), ['b', 'a', 'c']);
  assert.deepEqual(reorderGameIds(['a', 'b', 'c'], 'a', 'up'), ['a', 'b', 'c']);
  assert.deepEqual(reorderGameIds(['a', 'b', 'c'], 'b', 'down'), ['a', 'c', 'b']);
});
