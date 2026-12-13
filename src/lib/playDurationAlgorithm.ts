import type { GameRecord, Language } from '../types/game.ts';

export type PlayDurationTier = 'no_data' | 'quick' | 'medium' | 'long' | 'marathon';

export interface GameDurationMetrics {
  totalPlayDurationSec: number;
  playSessionsCount: number;
  avgPlayDurationSec: number;
  longestPlayDurationSec: number;
  recommendedMinSec: number;
  recommendedMaxSec: number;
  tier: PlayDurationTier;
  engagementMultiplier: number;
}

export interface PlatformDurationStats {
  totalPlayDurationSec: number;
  totalPlaySessions: number;
  avgPlayDurationSec: number;
  longestPlayDurationSec: number;
  recommendedMinSec: number;
  recommendedMaxSec: number;
  tier: PlayDurationTier;
  longestGame: GameRecord | null;
  highestAvgGame: GameRecord | null;
}

export function classifyDurationTier(avgSec: number): PlayDurationTier {
  if (!Number.isFinite(avgSec) || avgSec <= 0) return 'no_data';
  if (avgSec < 90) return 'quick';
  if (avgSec < 300) return 'medium';
  if (avgSec < 900) return 'long';
  return 'marathon';
}

export function computeRecommendedRange(
  avgSec: number,
  longestSec: number
): { recommendedMinSec: number; recommendedMaxSec: number; tier: PlayDurationTier } {
  if (!Number.isFinite(avgSec) || avgSec <= 0) {
    return { recommendedMinSec: 0, recommendedMaxSec: 0, tier: 'no_data' };
  }

  const safeAvg = Math.max(1, Math.round(avgSec));
  const safeLongest = Math.max(safeAvg, Math.round(longestSec || 0));
  const anchor = Math.round(safeAvg * 0.7 + Math.min(safeLongest, safeAvg * 3) * 0.3);

  const minFloor = safeAvg < 40 ? 15 : 30;
  const recommendedMinSec = Math.max(minFloor, Math.round(safeAvg * 0.75));
  const rawMax = Math.round(anchor * 1.4);
  const cappedMax = Math.max(recommendedMinSec + 30, Math.min(Math.max(safeLongest, safeAvg * 1.5), rawMax));
  const recommendedMaxSec = Math.max(recommendedMinSec + 15, Math.round(cappedMax));

  return {
    recommendedMinSec,
    recommendedMaxSec,
    tier: classifyDurationTier(safeAvg),
  };
}

export function computeGameDurationMetrics(
  game: Pick<
    GameRecord,
    'totalPlayDurationSec' | 'playSessionsCount' | 'maxPlayDurationSec'
  >
): GameDurationMetrics {
  const totalPlayDurationSec = Math.max(0, Math.round(Number(game.totalPlayDurationSec) || 0));
  const playSessionsCount = Math.max(0, Math.round(Number(game.playSessionsCount) || 0));
  const rawMax = Math.max(0, Math.round(Number(game.maxPlayDurationSec) || 0));

  const avgPlayDurationSec =
    playSessionsCount > 0 ? Math.round(totalPlayDurationSec / playSessionsCount) : 0;
  const longestPlayDurationSec =
    playSessionsCount > 0 || rawMax > 0 ? Math.max(rawMax, avgPlayDurationSec) : 0;

  if (avgPlayDurationSec <= 0 && longestPlayDurationSec <= 0) {
    return {
      totalPlayDurationSec,
      playSessionsCount,
      avgPlayDurationSec: 0,
      longestPlayDurationSec: 0,
      recommendedMinSec: 0,
      recommendedMaxSec: 0,
      tier: 'no_data',
      engagementMultiplier: 1.0,
    };
  }

  const effectiveAvg = avgPlayDurationSec > 0 ? avgPlayDurationSec : longestPlayDurationSec;
  const range = computeRecommendedRange(effectiveAvg, longestPlayDurationSec);

  let engagementMultiplier = 1.0;
  if (effectiveAvg < 15) {
    engagementMultiplier = 0.78;
  } else {
    const rawBoost =
      0.85 +
      Math.log1p(effectiveAvg / 45) * 0.25 +
      Math.log1p(longestPlayDurationSec / 180) * 0.12;
    engagementMultiplier = Math.max(0.75, Math.min(1.65, Math.round(rawBoost * 1000) / 1000));
  }

  return {
    totalPlayDurationSec,
    playSessionsCount,
    avgPlayDurationSec: effectiveAvg,
    longestPlayDurationSec,
    recommendedMinSec: range.recommendedMinSec,
    recommendedMaxSec: range.recommendedMaxSec,
    tier: range.tier,
    engagementMultiplier,
  };
}

export function computePlatformDurationStats(
  games: readonly GameRecord[]
): PlatformDurationStats {
  let totalPlayDurationSec = 0;
  let totalPlaySessions = 0;
  let longestPlayDurationSec = 0;
  let longestGame: GameRecord | null = null;
  let highestAvgSec = 0;
  let highestAvgGame: GameRecord | null = null;

  for (const game of games) {
    const metrics = computeGameDurationMetrics(game);
    totalPlayDurationSec += metrics.totalPlayDurationSec;
    totalPlaySessions += metrics.playSessionsCount;

    if (metrics.longestPlayDurationSec > longestPlayDurationSec) {
      longestPlayDurationSec = metrics.longestPlayDurationSec;
      longestGame = game;
    }

    if (metrics.avgPlayDurationSec > highestAvgSec) {
      highestAvgSec = metrics.avgPlayDurationSec;
      highestAvgGame = game;
    }
  }

  const avgPlayDurationSec =
    totalPlaySessions > 0
      ? Math.round(totalPlayDurationSec / totalPlaySessions)
      : highestAvgSec > 0
        ? highestAvgSec
        : 0;

  const range = computeRecommendedRange(avgPlayDurationSec, longestPlayDurationSec);

  return {
    totalPlayDurationSec,
    totalPlaySessions,
    avgPlayDurationSec,
    longestPlayDurationSec,
    recommendedMinSec: range.recommendedMinSec,
    recommendedMaxSec: range.recommendedMaxSec,
    tier: range.tier,
    longestGame,
    highestAvgGame,
  };
}

export function formatDurationCompact(seconds: number, lang: Language): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s === 0) return '—';
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (lang === 'ar') {
    if (hours > 0) return mins > 0 ? `${hours} س ${mins} د` : `${hours} س`;
    if (mins > 0) return secs > 0 && mins < 10 ? `${mins} د ${secs} ث` : `${mins} د`;
    return `${secs} ث`;
  }

  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  if (mins > 0) return secs > 0 && mins < 10 ? `${mins}m ${secs}s` : `${mins}m`;
  return `${secs}s`;
}

export function formatDurationRangeLabel(
  minSec: number,
  maxSec: number,
  lang: Language
): string {
  if (minSec <= 0 || maxSec <= 0) {
    return lang === 'ar' ? 'بانتظار جلسات لعب' : 'Awaiting sessions';
  }
  return `${formatDurationCompact(minSec, lang)} – ${formatDurationCompact(maxSec, lang)}`;
}

export function getDurationTierLabel(tier: PlayDurationTier, lang: Language): string {
  if (lang === 'ar') {
    if (tier === 'quick') return 'جلسة سريعة';
    if (tier === 'medium') return 'جلسة متوسطة';
    if (tier === 'long') return 'جلسة طويلة';
    if (tier === 'marathon') return 'جلسة عميقة';
    return 'لا توجد بيانات';
  }
  if (tier === 'quick') return 'Quick Session';
  if (tier === 'medium') return 'Medium Session';
  if (tier === 'long') return 'Long Session';
  if (tier === 'marathon') return 'Extended Play';
  return 'No Data';
}
