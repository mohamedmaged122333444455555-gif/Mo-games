import test from 'node:test';
import assert from 'node:assert/strict';
import type { CategoryDefinition, GameAdRecord, GameRecord } from '../types/game.ts';
import {
  GAME_CATEGORIES,
  isSafeActionUrl,
  isSafeExternalGameUrl,
  isValidCategoryId,
  slugifyCategoryId,
  validateGameMetadata,
} from '../types/game.ts';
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

test('computeAdminStats totals published, hidden, plays, impressions, CTR, interactions, likes, dislikes, durations, reports, and categories accurately', () => {
  const enriched = sampleGames.map((g, idx) =>
    idx === 1
      ? {
          ...g,
          impressionsCount: 240,
          dislikesCount: 4,
          totalPlayDurationSec: 600,
          playSessionsCount: 3,
          maxPlayDurationSec: 320,
          reportsCount: 1,
        }
      : { ...g, impressionsCount: 180, dislikesCount: 1 }
  );
  const stats = computeAdminStats(enriched, [
    {
      id: 'rep_1',
      gameId: 'g2',
      gameTitle: 'Logic Grid',
      reason: 'controls_broken',
      details: 'Arrow keys stuck',
      deviceTarget: 'desktop',
      status: 'open',
      createdAt: '2026-12-08T10:00:00.000Z',
    },
    {
      id: 'rep_2',
      gameId: 'g1',
      gameTitle: 'Desert Drift',
      reason: 'lag_performance',
      details: 'Fixed',
      deviceTarget: 'mobile',
      status: 'resolved',
      createdAt: '2026-12-07T10:00:00.000Z',
    },
  ]);
  assert.equal(stats.totalGames, 4);
  assert.equal(stats.totalPlays, 210);
  assert.equal(stats.totalImpressions, 780);
  assert.equal(stats.overallCtrPercent, 26.9);
  assert.equal(stats.totalLikes, 25);
  assert.equal(stats.totalDislikes, 7);
  assert.equal(stats.totalInteractions, 35);
  assert.equal(stats.overallInteractionRatePercent, 16.7);
  assert.equal(stats.publishedCount, 3);
  assert.equal(stats.hiddenCount, 1);
  assert.equal(stats.totalStorageBytes, 8200);
  assert.equal(stats.avgPlaysPerGame, 52.5);
  assert.equal(stats.avgPlayDurationSec, 200);
  assert.equal(stats.longestPlayDurationSec, 320);
  assert.equal(stats.openReportsCount, 1);
  assert.equal(stats.totalReportsCount, 2);
  assert.equal(stats.topGames[0].id, 'g2');
  assert.equal(stats.categoryStats.length, 3);

  const g2Analytics = stats.gameAnalytics.find((item) => item.game.id === 'g2');
  assert.ok(g2Analytics);
  assert.equal(g2Analytics.ctrPercent, 50);
  assert.equal(g2Analytics.openReportsCount, 1);
  assert.equal(g2Analytics.resolvedReportsCount, 0);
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

test('isSafeExternalGameUrl validates http/https website game URLs and rejects unsafe schemes', () => {
  assert.equal(isSafeExternalGameUrl('https://play.example.com/arcade'), true);
  assert.equal(isSafeExternalGameUrl('http://localhost:3000/test-game.html'), true);
  assert.equal(isSafeExternalGameUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalGameUrl('data:text/html,<h1>Hi</h1>'), false);
  assert.equal(isSafeExternalGameUrl('/sandbox/games/local/index.html'), false);
  assert.equal(isSafeExternalGameUrl(''), false);
});

test('custom category IDs, slugs, validation, and admin stats work end-to-end', () => {
  assert.equal(isValidCategoryId('horror'), true);
  assert.equal(isValidCategoryId('survival_2d'), true);
  assert.equal(isValidCategoryId('Invalid Cat!'), false);

  assert.equal(slugifyCategoryId('Horror Games'), 'horror_games');
  const arabicSlug = slugifyCategoryId('رعب وبقاء');
  assert.equal(isValidCategoryId(arabicSlug), true);

  const customCats: CategoryDefinition[] = [
    ...GAME_CATEGORIES,
    { id: 'horror', labelAr: 'رعب', labelEn: 'Horror', isCustom: true },
  ];

  const ok = validateGameMetadata({
    title: 'Haunted Mansion Web',
    description: '',
    category: 'horror',
    validCategoryIds: customCats.map((c) => c.id),
  });
  assert.equal(ok.valid, true);

  const bad = validateGameMetadata({
    title: 'Haunted Mansion Web',
    description: '',
    category: 'unknown_list',
    validCategoryIds: customCats.map((c) => c.id),
  });
  assert.equal(bad.valid, false);
  assert.equal(bad.errorCode, 'INVALID_CATEGORY');

  const urlGame: GameRecord = {
    ...sampleGames[0],
    id: 'g_url_1',
    title: 'Web Horror',
    category: 'horror',
    sourceType: 'url',
    entryUrl: 'https://horror.example.com',
    zipFileName: 'external-url',
    zipSizeBytes: 0,
    fileCount: 0,
    playsCount: 10,
  };
  const stats = computeAdminStats([urlGame, ...sampleGames], [], customCats);
  const horrorStat = stats.categoryStats.find((c) => c.category === 'horror');
  assert.ok(horrorStat);
  assert.equal(horrorStat.count, 1);
  assert.equal(horrorStat.plays, 10);
});

