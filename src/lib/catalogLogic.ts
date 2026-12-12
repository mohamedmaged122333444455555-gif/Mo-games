import type { GameAdRecord, GameCategory, GameRecord } from '../types/game.ts';
import { GAME_CATEGORIES } from '../types/game.ts';

export interface CategoryBreakdownStat {
  category: GameCategory;
  count: number;
  plays: number;
  likes: number;
  sharePercent: number;
}

export interface AdminDashboardStats {
  totalGames: number;
  totalPlays: number;
  totalLikes: number;
  publishedCount: number;
  hiddenCount: number;
  totalStorageBytes: number;
  avgPlaysPerGame: number;
  likeRatePercent: number;
  categoryStats: CategoryBreakdownStat[];
  topGames: GameRecord[];
}

export function computeAdminStats(games: readonly GameRecord[]): AdminDashboardStats {
  let totalPlays = 0;
  let totalLikes = 0;
  let publishedCount = 0;
  let hiddenCount = 0;
  let totalStorageBytes = 0;

  const byCategory = new Map<GameCategory, { count: number; plays: number; likes: number }>();
  for (const cat of GAME_CATEGORIES) {
    byCategory.set(cat.id, { count: 0, plays: 0, likes: 0 });
  }

  for (const game of games) {
    const plays = Math.max(0, Number(game.playsCount) || 0);
    const likes = Math.max(0, Number(game.likesCount) || 0);
    const size = Math.max(0, Number(game.zipSizeBytes) || 0);

    totalPlays += plays;
    totalLikes += likes;
    totalStorageBytes += size;

    if (game.status === 'published') {
      publishedCount += 1;
    } else {
      hiddenCount += 1;
    }

    const catStats = byCategory.get(game.category);
    if (catStats) {
      catStats.count += 1;
      catStats.plays += plays;
      catStats.likes += likes;
    }
  }

  const totalGames = games.length;
  const avgPlaysPerGame = totalGames > 0 ? Math.round((totalPlays / totalGames) * 10) / 10 : 0;
  const likeRatePercent =
    totalPlays > 0 ? Math.min(100, Math.round((totalLikes / totalPlays) * 1000) / 10) : 0;

  const categoryStats: CategoryBreakdownStat[] = GAME_CATEGORIES.map((cat) => {
    const entry = byCategory.get(cat.id) || { count: 0, plays: 0, likes: 0 };
    return {
      category: cat.id,
      count: entry.count,
      plays: entry.plays,
      likes: entry.likes,
      sharePercent: totalGames > 0 ? Math.round((entry.count / totalGames) * 100) : 0,
    };
  }).filter((item) => item.count > 0);

  const topGames = games
    .slice()
    .sort((a, b) => {
      if (b.playsCount !== a.playsCount) return b.playsCount - a.playsCount;
      return (b.likesCount || 0) - (a.likesCount || 0);
    })
    .slice(0, 5);

  return {
    totalGames,
    totalPlays,
    totalLikes,
    publishedCount,
    hiddenCount,
    totalStorageBytes,
    avgPlaysPerGame,
    likeRatePercent,
    categoryStats,
    topGames,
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
        game.description.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getRecentlyAddedGames(games: readonly GameRecord[], limit = 6): GameRecord[] {
  return games
    .filter((g) => g.status === 'published')
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

export function getMostPlayedGames(games: readonly GameRecord[], limit = 6): GameRecord[] {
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
  limit = 6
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
      const aScore = a.playsCount + (a.likesCount || 0) * 2;
      const bScore = b.playsCount + (b.likesCount || 0) * 2;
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
