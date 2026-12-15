import type {
  CategoryDefinition,
  DeveloperDefinition,
  GameAdRecord,
  GameCategory,
  GameRecord,
  GameReportRecord,
} from '../types/game.ts';
import { GAME_CATEGORIES } from '../types/game.ts';
import {
  computeGameDurationMetrics,
  computePlatformDurationStats,
  type GameDurationMetrics,
  type PlayDurationTier,
} from './playDurationAlgorithm.ts';
import {
  computeCtrMultiplier,
  computeInteractionMultiplier,
  computeQualityPenaltyMultiplier,
} from './recommendationAlgorithm.ts';

export interface CategoryBreakdownStat {
  category: GameCategory;
  count: number;
  plays: number;
  likes: number;
  dislikes: number;
  impressions: number;
  sharePercent: number;
}

export interface GamePerformanceSummary {
  game: GameRecord;
  impressionsCount: number;
  playsCount: number;
  ctrPercent: number;
  likesCount: number;
  dislikesCount: number;
  interactionsCount: number;
  interactionRatePercent: number;
  openReportsCount: number;
  resolvedReportsCount: number;
  totalReportsCount: number;
  durationMetrics: GameDurationMetrics;
  algorithmMultiplier: number;
}

export interface AdminDashboardStats {
  totalGames: number;
  totalPlays: number;
  totalImpressions: number;
  overallCtrPercent: number;
  totalLikes: number;
  totalDislikes: number;
  totalInteractions: number;
  overallInteractionRatePercent: number;
  publishedCount: number;
  hiddenCount: number;
  totalStorageBytes: number;
  avgPlaysPerGame: number;
  likeRatePercent: number;
  dislikeRatePercent: number;
  totalPlayDurationSec: number;
  totalPlaySessions: number;
  avgPlayDurationSec: number;
  longestPlayDurationSec: number;
  recommendedMinSec: number;
  recommendedMaxSec: number;
  durationTier: PlayDurationTier;
  openReportsCount: number;
  totalReportsCount: number;
  categoryStats: CategoryBreakdownStat[];
  topGames: GameRecord[];
  gameAnalytics: GamePerformanceSummary[];
}

export function computeCtrPercent(playsCount: number, impressionsCount: number): number {
  const plays = Math.max(0, Number(playsCount) || 0);
  const impressions = Math.max(0, Number(impressionsCount) || 0);
  if (impressions <= 0) return 0;
  return Math.min(100, Math.round((plays / impressions) * 1000) / 10);
}

export function computePerGameAnalytics(
  games: readonly GameRecord[],
  reports: readonly GameReportRecord[] = []
): GamePerformanceSummary[] {
  const reportCounts = new Map<string, { open: number; resolved: number; total: number }>();
  for (const r of reports) {
    const entry = reportCounts.get(r.gameId) || { open: 0, resolved: 0, total: 0 };
    entry.total += 1;
    if (r.status === 'resolved') entry.resolved += 1;
    else entry.open += 1;
    reportCounts.set(r.gameId, entry);
  }

  return games.map((game) => {
    const playsCount = Math.max(0, Number(game.playsCount) || 0);
    const impressionsCount = Math.max(0, Number(game.impressionsCount) || 0);
    const likesCount = Math.max(0, Number(game.likesCount) || 0);
    const dislikesCount = Math.max(0, Number(game.dislikesCount) || 0);
    const durationMetrics = computeGameDurationMetrics(game);
    const interactionsCount = likesCount + dislikesCount + durationMetrics.playSessionsCount;
    const interactionRatePercent =
      playsCount > 0
        ? Math.min(100, Math.round((interactionsCount / playsCount) * 1000) / 10)
        : 0;
    const ctrPercent = computeCtrPercent(playsCount, impressionsCount);

    const rCounts = reportCounts.get(game.id) || {
      open: Math.max(0, Number(game.reportsCount) || 0),
      resolved: 0,
      total: Math.max(0, Number(game.reportsCount) || 0),
    };

    const qualityMult = computeQualityPenaltyMultiplier(game);
    const ctrMult = computeCtrMultiplier(game);
    const interactionMult = computeInteractionMultiplier(game);
    const algorithmMultiplier =
      Math.round(
        durationMetrics.engagementMultiplier * qualityMult * ctrMult * interactionMult * 100
      ) / 100;

    return {
      game,
      impressionsCount,
      playsCount,
      ctrPercent,
      likesCount,
      dislikesCount,
      interactionsCount,
      interactionRatePercent,
      openReportsCount: rCounts.open,
      resolvedReportsCount: rCounts.resolved,
      totalReportsCount: rCounts.total,
      durationMetrics,
      algorithmMultiplier,
    };
  });
}

export function computeAdminStats(
  games: readonly GameRecord[],
  reports: readonly GameReportRecord[] = [],
  categories: readonly CategoryDefinition[] = GAME_CATEGORIES
): AdminDashboardStats {
  let totalPlays = 0;
  let totalImpressions = 0;
  let totalLikes = 0;
  let totalDislikes = 0;
  let publishedCount = 0;
  let hiddenCount = 0;
  let totalStorageBytes = 0;

  const categoryIds: string[] = [];
  const byCategory = new Map<
    GameCategory,
    { count: number; plays: number; likes: number; dislikes: number; impressions: number }
  >();
  for (const cat of categories) {
    if (!byCategory.has(cat.id)) {
      categoryIds.push(cat.id);
      byCategory.set(cat.id, { count: 0, plays: 0, likes: 0, dislikes: 0, impressions: 0 });
    }
  }

  for (const game of games) {
    const plays = Math.max(0, Number(game.playsCount) || 0);
    const impressions = Math.max(0, Number(game.impressionsCount) || 0);
    const likes = Math.max(0, Number(game.likesCount) || 0);
    const dislikes = Math.max(0, Number(game.dislikesCount) || 0);
    const size = Math.max(0, Number(game.zipSizeBytes) || 0);

    totalPlays += plays;
    totalImpressions += impressions;
    totalLikes += likes;
    totalDislikes += dislikes;
    totalStorageBytes += size;

    if (game.status === 'published') {
      publishedCount += 1;
    } else {
      hiddenCount += 1;
    }

    let catStats = byCategory.get(game.category);
    if (!catStats && game.category) {
      catStats = { count: 0, plays: 0, likes: 0, dislikes: 0, impressions: 0 };
      categoryIds.push(game.category);
      byCategory.set(game.category, catStats);
    }
    if (catStats) {
      catStats.count += 1;
      catStats.plays += plays;
      catStats.likes += likes;
      catStats.dislikes += dislikes;
      catStats.impressions += impressions;
    }
  }

  const totalGames = games.length;
  const avgPlaysPerGame = totalGames > 0 ? Math.round((totalPlays / totalGames) * 10) / 10 : 0;
  const likeRatePercent =
    totalPlays > 0 ? Math.min(100, Math.round((totalLikes / totalPlays) * 1000) / 10) : 0;
  const dislikeRatePercent =
    totalPlays > 0 ? Math.min(100, Math.round((totalDislikes / totalPlays) * 1000) / 10) : 0;

  const durationStats = computePlatformDurationStats(games);
  const overallCtrPercent = computeCtrPercent(totalPlays, totalImpressions);
  const totalInteractions = totalLikes + totalDislikes + durationStats.totalPlaySessions;
  const overallInteractionRatePercent =
    totalPlays > 0
      ? Math.min(100, Math.round((totalInteractions / totalPlays) * 1000) / 10)
      : 0;

  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const totalReportsCount = reports.length;

  const categoryStats: CategoryBreakdownStat[] = categoryIds
    .map((catId) => {
      const entry = byCategory.get(catId) || {
        count: 0,
        plays: 0,
        likes: 0,
        dislikes: 0,
        impressions: 0,
      };
      return {
        category: catId,
        count: entry.count,
        plays: entry.plays,
        likes: entry.likes,
        dislikes: entry.dislikes,
        impressions: entry.impressions,
        sharePercent: totalGames > 0 ? Math.round((entry.count / totalGames) * 100) : 0,
      };
    })
    .filter((item) => item.count > 0);

  const topGames = games
    .slice()
    .sort((a, b) => {
      if (b.playsCount !== a.playsCount) return b.playsCount - a.playsCount;
      return (b.likesCount || 0) - (a.likesCount || 0);
    })
    .slice(0, 5);

  const gameAnalytics = computePerGameAnalytics(games, reports);

  return {
    totalGames,
    totalPlays,
    totalImpressions,
    overallCtrPercent,
    totalLikes,
    totalDislikes,
    totalInteractions,
    overallInteractionRatePercent,
    publishedCount,
    hiddenCount,
    totalStorageBytes,
    avgPlaysPerGame,
    likeRatePercent,
    dislikeRatePercent,
    totalPlayDurationSec: durationStats.totalPlayDurationSec,
    totalPlaySessions: durationStats.totalPlaySessions,
    avgPlayDurationSec: durationStats.avgPlayDurationSec,
    longestPlayDurationSec: durationStats.longestPlayDurationSec,
    recommendedMinSec: durationStats.recommendedMinSec,
    recommendedMaxSec: durationStats.recommendedMaxSec,
    durationTier: durationStats.tier,
    openReportsCount,
    totalReportsCount,
    categoryStats,
    topGames,
    gameAnalytics,
  };
}

export function filterPublicGames(
  games: readonly GameRecord[],
  options: {
    query?: string;
    category?: GameCategory | 'all';
  }
): GameRecord[] {
  const q = (options.query || '').trim().toLowerCase();
  const category = options.category || 'all';

  return games
    .filter((game) => game.status === 'published')
    .filter((game) => (category === 'all' ? true : game.category === category))
    .filter((game) => {
      if (!q) return true;
      return (
        game.title.toLowerCase().includes(q) ||
        game.description.toLowerCase().includes(q) ||
        (game.developerName || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function filterDevelopersList(
  developers: readonly DeveloperDefinition[],
  query: string
): DeveloperDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...developers];
  return developers.filter((dev) => dev.name.toLowerCase().includes(q));
}

export function filterDeveloperGames(
  games: readonly GameRecord[],
  query: string,
  categoryLabels?: ReadonlyMap<string, string>
): GameRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...games];
  return games.filter((game) => {
    const categoryLabel = (categoryLabels?.get(game.category) || game.category).toLowerCase();
    return (
      game.title.toLowerCase().includes(q) ||
      (game.description || '').toLowerCase().includes(q) ||
      categoryLabel.includes(q)
    );
  });
}

export function bumpGameVersion(currentVersion?: string): string {
  const raw = (currentVersion || '').trim();
  if (!raw) return '1.1';

  const dottedMatch = raw.match(/^(.*?)(\d+)\.(\d+)$/);
  if (dottedMatch) {
    const [, prefix, major, minor] = dottedMatch;
    const nextMinor = Number(minor) + 1;
    return `${prefix}${major}.${nextMinor}`;
  }

  const singleIntMatch = raw.match(/^([vV]?)(\d+)$/);
  if (singleIntMatch) {
    const [, prefix, major] = singleIntMatch;
    return `${prefix}${major}.1`;
  }

  const trailingDigitsMatch = raw.match(/^(.*?)(\d+)([^\d]*)$/);
  if (trailingDigitsMatch) {
    const [, prefix, num, suffix] = trailingDigitsMatch;
    return `${prefix}${Number(num) + 1}${suffix}`;
  }

  return `${raw}.1`;
}

export function getRecentlyAddedGames(games: readonly GameRecord[], limit = 12): GameRecord[] {
  return games
    .filter((g) => g.status === 'published')
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

export function getMostPlayedGames(games: readonly GameRecord[], limit = 12): GameRecord[] {
  return games
    .filter((g) => g.status === 'published')
    .slice()
    .sort((a, b) => {
      if (b.playsCount !== a.playsCount) {
        return b.playsCount - a.playsCount;
      }
      return a.sortOrder - b.sortOrder;
    })
    .slice(0, limit);
}

export function getSuggestedGames(
  games: readonly GameRecord[],
  excludeGameId?: string,
  preferredCategory?: GameCategory,
  limit = 12
): GameRecord[] {
  const candidates = games.filter(
    (g) => g.status === 'published' && g.id !== excludeGameId
  );
  return candidates
    .slice()
    .sort((a, b) => {
      const aSameCat = preferredCategory && a.category === preferredCategory ? 1 : 0;
      const bSameCat = preferredCategory && b.category === preferredCategory ? 1 : 0;
      if (bSameCat !== aSameCat) return bSameCat - aSameCat;
      const aScore = a.playsCount + (a.likesCount || 0) * 2 - (a.dislikesCount || 0) * 3;
      const bScore = b.playsCount + (b.likesCount || 0) * 2 - (b.dislikesCount || 0) * 3;
      if (bScore !== aScore) return bScore - aScore;
      return a.sortOrder - b.sortOrder;
    })
    .slice(0, limit);
}

export function selectActiveAds(
  ads: readonly GameAdRecord[],
  placement?: GameAdRecord['placement']
): GameAdRecord[] {
  return ads.filter((ad) => ad.active && (!placement || ad.placement === placement));
}

export function reorderGameIds(
  orderedIds: readonly string[],
  targetId: string,
  direction: 'up' | 'down'
): string[] {
  const index = orderedIds.indexOf(targetId);
  if (index === -1) return [...orderedIds];

  const swapIndex = direction === 'up' ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= orderedIds.length) {
    return [...orderedIds];
  }

  const next = [...orderedIds];
  const temp = next[index];
  next[index] = next[swapIndex];
  next[swapIndex] = temp;
  return next;
}

export interface DeveloperListSummary {
  developerName: string;
  gamesCount: number;
  publishedCount: number;
  hiddenCount: number;
  totalPlays: number;
  totalLikes: number;
  firstCreatedAt: string;
  latestUpdatedAt: string;
  games: GameRecord[];
}

export function resolveGameDeveloperName(
  game: Pick<GameRecord, 'developerName'>,
  fallbackDeveloperName = 'محمد ماجد محمد فهمي'
): string {
  const own = typeof game.developerName === 'string' ? game.developerName.trim() : '';
  if (own) return own;
  const fallback = fallbackDeveloperName.trim();
  return fallback || 'محمد ماجد محمد فهمي';
}

export function buildDeveloperLists(
  games: readonly GameRecord[],
  options?: {
    defaultDeveloperName?: string;
    includeHidden?: boolean;
  }
): DeveloperListSummary[] {
  const includeHidden = Boolean(options?.includeHidden);
  const defaultDev =
    typeof options?.defaultDeveloperName === 'string' && options.defaultDeveloperName.trim()
      ? options.defaultDeveloperName.trim()
      : 'محمد ماجد محمد فهمي';

  const groups = new Map<string, GameRecord[]>();
  for (const game of games) {
    if (!includeHidden && game.status !== 'published') continue;
    const devName = resolveGameDeveloperName(game, defaultDev);
    const list = groups.get(devName) || [];
    list.push(game);
    groups.set(devName, list);
  }

  const summaries: DeveloperListSummary[] = [];
  for (const [developerName, devGames] of groups.entries()) {
    const sortedGames = devGames.slice().sort((a, b) => {
      const bUpdated = Date.parse(b.updatedAt || b.createdAt) || 0;
      const aUpdated = Date.parse(a.updatedAt || a.createdAt) || 0;
      if (bUpdated !== aUpdated) return bUpdated - aUpdated;
      return (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0);
    });

    let publishedCount = 0;
    let hiddenCount = 0;
    let totalPlays = 0;
    let totalLikes = 0;
    let earliestMs = Number.POSITIVE_INFINITY;
    let firstCreatedAt = sortedGames[0]?.createdAt || '';
    let latestMs = Number.NEGATIVE_INFINITY;
    let latestUpdatedAt = sortedGames[0]?.updatedAt || sortedGames[0]?.createdAt || '';

    for (const g of sortedGames) {
      if (g.status === 'published') publishedCount += 1;
      else hiddenCount += 1;
      totalPlays += Math.max(0, Number(g.playsCount) || 0);
      totalLikes += Math.max(0, Number(g.likesCount) || 0);

      const createdMs = Date.parse(g.createdAt);
      if (Number.isFinite(createdMs) && createdMs < earliestMs) {
        earliestMs = createdMs;
        firstCreatedAt = g.createdAt;
      }

      const updatedIso = g.updatedAt || g.createdAt;
      const updatedMs = Date.parse(updatedIso);
      if (Number.isFinite(updatedMs) && updatedMs > latestMs) {
        latestMs = updatedMs;
        latestUpdatedAt = updatedIso;
      }
    }

    summaries.push({
      developerName,
      gamesCount: sortedGames.length,
      publishedCount,
      hiddenCount,
      totalPlays,
      totalLikes,
      firstCreatedAt,
      latestUpdatedAt,
      games: sortedGames,
    });
  }

  return summaries.sort((a, b) => {
    if (b.gamesCount !== a.gamesCount) return b.gamesCount - a.gamesCount;
    const bLatest = Date.parse(b.latestUpdatedAt) || 0;
    const aLatest = Date.parse(a.latestUpdatedAt) || 0;
    if (bLatest !== aLatest) return bLatest - aLatest;
    return a.developerName.localeCompare(b.developerName);
  });
}

