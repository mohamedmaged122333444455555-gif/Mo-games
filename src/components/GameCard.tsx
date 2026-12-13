import { Eye, Play, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { CategoryDefinition, GameRecord, Language } from '../types/game.ts';
import { getCategoryLabel, UI_COPY } from '../lib/i18n.ts';
import { GameCover } from './GameCover.tsx';

interface GameCardProps {
  game: GameRecord;
  lang: Language;
  categories?: readonly CategoryDefinition[];
  isLiked?: boolean;
  isDisliked?: boolean;
  onPlay: (gameId: string) => void;
  onToggleLike?: (gameId: string) => void;
  onToggleDislike?: (gameId: string) => void;
}

export function GameCard({
  game,
  lang,
  categories,
  isLiked = false,
  isDisliked = false,
  onPlay,
  onToggleLike,
  onToggleDislike,
}: GameCardProps) {
  const t = UI_COPY[lang];
  const categoryLabel = getCategoryLabel(game.category, lang, categories);

  return (
    <article
      data-testid={`game-card-${game.id}`}
      className="group rounded-md bg-[#111722] border border-white/8 hover:border-amber-500/45 overflow-hidden transition-colors flex flex-col"
    >
      {/* Clickable Cover Image + Title opens the game directly */}
      <button
        type="button"
        data-testid={`open-game-${game.id}`}
        onClick={() => onPlay(game.id)}
        aria-label={`${t.playNow}: ${game.title}`}
        className="text-start flex flex-col w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
      >
        <div className="relative w-full aspect-square bg-[#0B0F17] overflow-hidden">
          <GameCover
            src={game.coverUrl}
            alt={game.title}
            className="group-hover:scale-[1.04] transition-transform duration-200"
          />
          <div
            className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center pointer-events-none"
            aria-hidden="true"
          >
            <span className="w-7 h-7 rounded-full bg-amber-500/90 text-slate-950 flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition-all shadow-md">
              <Play className="w-3.5 h-3.5 fill-current" />
            </span>
          </div>
          <div
            className="absolute inset-x-0 bottom-0 h-4 bg-gradient-to-t from-[#111722]/90 to-transparent pointer-events-none"
            aria-hidden="true"
          />
        </div>

        <div className="px-1.5 pt-1 pb-0.5 space-y-0.5 min-w-0 w-full">
          <h3 className="text-[10px] sm:text-[11px] font-bold text-slate-100 group-hover:text-amber-300 truncate leading-tight">
            {game.title}
          </h3>
          <p className="text-[9px] text-slate-400 truncate leading-tight">
            {categoryLabel}
          </p>
          {game.description?.trim() && (
            <p
              data-testid={`card-game-description-${game.id}`}
              className="text-[9px] text-slate-400/90 truncate leading-tight"
              title={game.description}
            >
              {game.description}
            </p>
          )}
        </div>
      </button>

      {/* Compact Stats & Reactions Row: Views Icon + Like (ThumbsUp) + Dislike (ThumbsDown) */}
      <div className="px-1.5 pb-1.5 pt-0.5 flex items-center justify-between gap-1 mt-auto">
        <span
          className="inline-flex items-center gap-0.5 text-[9px] text-slate-400 tabular-nums shrink-0"
          title={`${game.playsCount || 0} ${t.viewsLabel}`}
        >
          <Eye className="w-2.5 h-2.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span>{game.playsCount || 0}</span>
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleLike && (
            <button
              type="button"
              data-testid={`like-btn-${game.id}`}
              aria-pressed={isLiked}
              aria-label={`${isLiked ? t.likedBtn : t.likeBtn}: ${game.title}`}
              title={isLiked ? t.likedBtn : t.likeBtn}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLike(game.id);
              }}
              className={`h-5 min-w-[22px] px-1 rounded border inline-flex items-center justify-center gap-0.5 text-[9px] font-bold tabular-nums transition-colors cursor-pointer shrink-0 ${
                isLiked
                  ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/30'
                  : 'bg-[#171F2E] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
              }`}
            >
              <ThumbsUp
                className={`w-2.5 h-2.5 shrink-0 ${isLiked ? 'text-emerald-300' : ''}`}
                aria-hidden="true"
              />
              <span>{game.likesCount || 0}</span>
            </button>
          )}

          {onToggleDislike && (
            <button
              type="button"
              data-testid={`dislike-btn-${game.id}`}
              aria-pressed={isDisliked}
              aria-label={`${isDisliked ? t.dislikedBtn : t.dislikeBtn}: ${game.title}`}
              title={isDisliked ? t.dislikedBtn : t.dislikeBtn}
              onClick={(e) => {
                e.stopPropagation();
                onToggleDislike(game.id);
              }}
              className={`h-5 min-w-[22px] px-1 rounded border inline-flex items-center justify-center gap-0.5 text-[9px] font-bold tabular-nums transition-colors cursor-pointer shrink-0 ${
                isDisliked
                  ? 'bg-orange-500/20 border-orange-500/45 text-orange-300 hover:bg-orange-500/30'
                  : 'bg-[#171F2E] border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/25'
              }`}
            >
              <ThumbsDown
                className={`w-2.5 h-2.5 shrink-0 ${isDisliked ? 'text-orange-300' : ''}`}
                aria-hidden="true"
              />
              <span>{game.dislikesCount || 0}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
