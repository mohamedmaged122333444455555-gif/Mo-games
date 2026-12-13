import type {
  CatalogSortMode,
  DeviceTarget,
  GameCategory,
  GameRecord,
  RecentPlayEntry,
} from '../types/game.ts';
import { computeGameDurationMetrics } from './playDurationAlgorithm.ts';

export interface PlayerRankingContext {
  likedIds?: ReadonlySet<string> | readonly string[];
  dislikedIds?: ReadonlySet<string> | readonly string[];
  recentPlays?: readonly RecentPlayEntry[];
  deviceTarget?: DeviceTarget;
}

export function detectDeviceTarget(
  viewportWidth: number,
  hasTouch = false
): DeviceTarget {
  if (viewportWidth < 768) return 'mobile';
  if (hasTouch && viewportWidth <= 1024) return 'mobile';
  return 'desktop';
}

export function isGameCompatibleWithDevice(
  game: Pick<GameRecord, 'deviceCompatibility'>,
  device: DeviceTarget
): boolean {
  const compat = game.deviceCompatibility || 'both';
  return compat === 'both' || compat === device;
}

export function computeDeviceSuitabilityMultiplier(
  game: Pick<GameRecord, 'orientation' | 'deviceCompatibility'>,
  deviceTarget?: DeviceTarget
): number {
  if (!deviceTarget) return 1.0;

  const compat = game.deviceCompatibility || 'both';
  const orientation = game.orientation || 'responsive';

  if (deviceTarget === 'mobile') {
    if (compat === 'desktop') return 0.45;
    let boost = compat === 'mobile' ? 1.45 : 1.15;
    if (orientation === 'portrait') boost *= 1.25;
    else if (orientation === 'responsive') boost *= 1.1;
    return boost;
  }

  // desktop
  if (compat === 'mobile') return 0.55;
  let boost = compat === 'desktop' ? 1.4 : 1.15;
  if (orientation === 'landscape') boost *= 1.25;
  else if (orientation === 'responsive') boost *= 1.1;
  return boost;
}

export function computeQualityPenaltyMultiplier(
  game: Pick<GameRecord, 'likesCount' | 'dislikesCount' | 'reportsCount'>
): number {
  const likes = Math.max(0, Number(game.likesCount) || 0);
  const dislikes = Math.max(0, Number(game.dislikesCount) || 0);
  const reports = Math.max(0, Number(game.reportsCount) || 0);

  const approvalRatio =
    dislikes === 0 ? 1.0 : (likes + 2) / (likes + dislikes * 2.5 + 2);
  const reportFactor = reports === 0 ? 1.0 : 1 / (1 + reports * 0.2);

  return Math.max(0.08, Math.round(approvalRatio * reportFactor * 1000) / 1000);
}

export function computeCtrMultiplier(
  game: Pick<GameRecord, 'playsCount' | 'impressionsCount'>
): number {
  const impressions = Math.max(0, Number(game.impressionsCount) || 0);
  const plays = Math.max(0, Number(game.playsCount) || 0);
  if (impressions < 3) return 1.0;

  const ctr = Math.min(1, plays / impressions);
  const boost = 0.8 + Math.min(0.65, Math.sqrt(ctr) * 0.72);
  return Math.max(0.8, Math.min(1.45, Math.round(boost * 1000) / 1000));
}

export function computeInteractionMultiplier(
  game: Pick<GameRecord, 'playsCount' | 'likesCount' | 'dislikesCount' | 'playSessionsCount'>
): number {
  const plays = Math.max(0, Number(game.playsCount) || 0);
  const likes = Math.max(0, Number(game.likesCount) || 0);
  const dislikes = Math.max(0, Number(game.dislikesCount) || 0);
  const sessions = Math.max(0, Number(game.playSessionsCount) || 0);
  if (plays === 0) return 1.0;

  const positiveInteractions = Math.max(0, likes + sessions * 0.5 - dislikes * 1.25);
  const rate = Math.min(1.5, positiveInteractions / Math.max(1, plays));
  const boost = 0.92 + rate * 0.24;
  return Math.max(0.8, Math.min(1.3, Math.round(boost * 1000) / 1000));
}

export function computeTrendingScore(game: GameRecord, nowMs = Date.now()): number {
  const plays = Math.max(0, Number(game.playsCount) || 0);
  const likes = Math.max(0, Number(game.likesCount) || 0);
  const dislikes = Math.max(0, Number(game.dislikesCount) || 0);
  const createdMs = Date.parse(game.createdAt);
  const ageHours = Number.isNaN(createdMs)
    ? 24
    : Math.max(0, (nowMs - createdMs) / (1000 * 60 * 60));

  const engagement = Math.max(0.25, plays * 1.0 + likes * 3.0 - dislikes * 3.5 + 1.0);
  return engagement / Math.pow(ageHours + 2, 1.25);
}

export function computeCategoryAffinity(
  games: readonly GameRecord[],
  context: PlayerRankingContext
): Map<GameCategory, number> {
  const affinity = new Map<GameCategory, number>();
  const likedSet =
    context.likedIds instanceof Set
      ? context.likedIds
      : new Set(context.likedIds || []);
  const dislikedSet =
    context.dislikedIds instanceof Set
      ? context.dislikedIds
      : new Set(context.dislikedIds || []);

  for (const g of games) {
    if (likedSet.has(g.id)) {
      affinity.set(g.category, (affinity.get(g.category) || 0) + 3);
    }
    if (dislikedSet.has(g.id)) {
      affinity.set(g.category, Math.max(-4, (affinity.get(g.category) || 0) - 2.5));
    }
  }

  for (const recent of context.recentPlays || []) {
    const weight = Math.min(4, Math.max(1, Number(recent.playCount) || 1));
    affinity.set(recent.category, (affinity.get(recent.category) || 0) + weight * 1.5);
  }

  return affinity;
}

export function computePersonalizedScore(
  game: GameRecord,
  affinity: ReadonlyMap<GameCategory, number>,
  likedSet: ReadonlySet<string>,
  nowMs = Date.now(),
  deviceTarget?: DeviceTarget,
  dislikedSet: ReadonlySet<string> = new Set()
): number {
  const baseTrending = computeTrendingScore(game, nowMs);
  const catAffinity = affinity.get(game.category) || 0;
  const categoryBoost =
    catAffinity >= 0
      ? 1 + Math.min(2.5, catAffinity * 0.25)
      : Math.max(0.45, 1 + catAffinity * 0.12);
  const discoveryMultiplier = likedSet.has(game.id) ? 0.95 : 1.08;
  const deviceMultiplier = computeDeviceSuitabilityMultiplier(game, deviceTarget);
  const durationMultiplier = computeGameDurationMetrics(game).engagementMultiplier;
  const qualityMultiplier = computeQualityPenaltyMultiplier(game);
  const ctrMultiplier = computeCtrMultiplier(game);
  const interactionMultiplier = computeInteractionMultiplier(game);
  const personalDislikeMultiplier = dislikedSet.has(game.id) ? 0.05 : 1.0;

  return (
    baseTrending *
    categoryBoost *
    discoveryMultiplier *
    deviceMultiplier *
    durationMultiplier *
    qualityMultiplier *
    ctrMultiplier *
    interactionMultiplier *
    personalDislikeMultiplier
  );
}

export function rankGamesWithAlgorithm(
  games: readonly GameRecord[],
  mode: CatalogSortMode,
  context: PlayerRankingContext = {},
  nowMs = Date.now()
): GameRecord[] {
  const list = games.filter((g) => g.status === 'published');

  if (mode === 'manual') {
    return list.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  }

  if (mode === 'recent') {
    return list
      .slice()
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  if (mode === 'popular') {
    return list.slice().sort((a, b) => {
      if (b.playsCount !== a.playsCount) return b.playsCount - a.playsCount;
      return (b.likesCount || 0) - (a.likesCount || 0);
    });
  }

  if (mode === 'most_liked') {
    return list.slice().sort((a, b) => {
      const aNet = (a.likesCount || 0) - (a.dislikesCount || 0);
      const bNet = (b.likesCount || 0) - (b.dislikesCount || 0);
      if (bNet !== aNet) return bNet - aNet;
      const likesDiff = (b.likesCount || 0) - (a.likesCount || 0);
      if (likesDiff !== 0) return likesDiff;
      return b.playsCount - a.playsCount;
    });
  }

  // 'smart': Personalized affinity + trending + play duration retention + dislike penalty + device match
  const affinity = computeCategoryAffinity(list, context);
  const likedSet =
    context.likedIds instanceof Set
      ? context.likedIds
      : new Set(context.likedIds || []);
  const dislikedSet =
    context.dislikedIds instanceof Set
      ? context.dislikedIds
      : new Set(context.dislikedIds || []);

  return list
    .map((game) => ({
      game,
      score: computePersonalizedScore(
        game,
        affinity,
        likedSet,
        nowMs,
        context.deviceTarget,
        dislikedSet
      ),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.game.sortOrder - b.game.sortOrder;
    })
    .map((entry) => entry.game);
}

export function getCrossPromoGames(
  games: readonly GameRecord[],
  currentGameId: string,
  context: PlayerRankingContext = {},
  limit = 4,
  nowMs = Date.now()
): GameRecord[] {
  const candidates = games.filter(
    (g) => g.status === 'published' && g.id !== currentGameId
  );
  if (candidates.length === 0) return [];

  return rankGamesWithAlgorithm(candidates, 'smart', context, nowMs).slice(0, limit);
}
