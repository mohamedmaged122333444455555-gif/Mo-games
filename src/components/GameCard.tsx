import { Heart, Play } from 'lucide-react';
import type { GameRecord, Language } from '../types/game.ts';
import {
  formatLikeCount,
  formatPlayCount,
  getCategoryLabel,
  getDeviceCompatibilityLabel,
  getOrientationLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import { GameCover } from './GameCover.tsx';

interface GameCardProps {
  game: GameRecord;
  lang: Language;
  isLiked?: boolean;
  onPlay: (gameId: string) => void;
  onToggleLike?: (gameId: string) => void;
}

export function GameCard({
  game,
  lang,
  isLiked = false,
  onPlay,
  onToggleLike,
}: GameCardProps) {
  const t = UI_COPY[lang];
  const categoryLabel = getCategoryLabel(game.category, lang);
  const deviceLabel = getDeviceCompatibilityLabel(
    game.deviceCompatibility || 'both',
    lang
  );
  const orientationLabel = getOrientationLabel(
    game.orientation || 'responsive',
    lang
  );
  const playsLabel = formatPlayCount(game.playsCount, lang);
  const likesLabel = formatLikeCount(game.likesCount || 0, lang);

  return (
    <article
      data-testid={`game-card-${game.id}`}
      className="group rounded-xl bg-[#111722] border border-white/8 hover:border-amber-500/40 overflow-hidden transition-colors flex flex-col"
    >
      <div className="relative aspect-square bg-[#0B0F17] overflow-hidden">
        <GameCover
          src={game.coverUrl}
          alt={game.title}
          className="group-hover:scale-[1.03] transition-transform duration-200"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#111722]/90 to-transparent pointer-events-none"
          aria-hidden="true"
        />
      </div>

      <div className="p-4 flex flex-col flex-1 gap-3">
        <div className="space-y-1 flex-1 min-w-0">
          <h3 className="text-base font-bold text-slate-100 truncate">{game.title}</h3>
          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
            <span>{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{orientationLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{deviceLabel}</span>
          </p>
          <p className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 tabular-nums">
            <span>{playsLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{likesLabel}</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPlay(game.id)}
            aria-label={`${t.playNow}: ${game.title}`}
            className="flex-1 min-h-[42px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{t.playNow}</span>
          </button>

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
              className={`min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-lg border inline-flex items-center justify-center gap-1 text-xs font-bold tabular-nums transition-colors cursor-pointer shrink-0 ${
                isLiked
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                  : 'bg-[#171F2E] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
              }`}
            >
              <Heart
                className={`w-4 h-4 shrink-0 ${isLiked ? 'fill-rose-400 text-rose-400' : ''}`}
                aria-hidden="true"
              />
              <span>{game.likesCount || 0}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
