import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ExternalLink,
  Eye,
  Flag,
  Globe,
  Heart,
  Loader2,
  Maximize2,
  Megaphone,
  Minimize2,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SkipForward,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Timer,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CategoryDefinition,
  DeviceTarget,
  GameAdRecord,
  GameRecord,
  GameReportReason,
  Language,
  RecentPlayEntry,
  SiteSettings,
} from '../types/game.ts';
import {
  GAME_CATEGORIES,
  VALID_REPORT_REASONS,
  isSafeActionUrl,
  isSafeExternalGameUrl,
} from '../types/game.ts';
import {
  fetchPublicGameById,
  recordAdClick,
  recordAdImpression,
  recordGamePlay,
  recordGameSession,
  recordTelegramClick,
  submitGameReport,
} from '../lib/apiClient.ts';
import {
  buildDeveloperLists,
  filterDeveloperGames,
  filterPublicGames,
  resolveGameDeveloperName,
  selectActiveAds,
} from '../lib/catalogLogic.ts';
import {
  DEVELOPER_NAME_AR,
  DEVELOPER_NAME_EN,
  formatDislikeCount,
  formatLikeCount,
  formatPlayCount,
  formatShortDate,
  getCategoryLabel,
  getDeviceCompatibilityLabel,
  getOrientationLabel,
  getReportReasonLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import {
  computeGameDurationMetrics,
  formatDurationCompact,
  formatDurationRangeLabel,
  getDurationTierLabel,
} from '../lib/playDurationAlgorithm.ts';
import { getCrossPromoGames } from '../lib/recommendationAlgorithm.ts';
import type { SiteInfoTab } from '../lib/siteInfoContent.ts';
import { GameCover } from './GameCover.tsx';
import { GameCard } from './GameCard.tsx';
import { TelegramLogo } from './StartupLaunchPopups.tsx';

interface GamePlayerPageProps {
  gameId: string;
  initialGame?: GameRecord;
  allGames: readonly GameRecord[];
  categories?: readonly CategoryDefinition[];
  ads?: readonly GameAdRecord[];
  siteSettings?: SiteSettings | null;
  likedIds: ReadonlySet<string>;
  dislikedIds: ReadonlySet<string>;
  recentPlays: readonly RecentPlayEntry[];
  deviceTarget: DeviceTarget;
  lang: Language;
  onToggleLang: () => void;
  onBackHome: () => void;
  onNavigateGame: (gameId: string) => void;
  onToggleLike: (gameId: string) => void;
  onToggleDislike: (gameId: string) => void;
  onPlayRecorded: (game: GameRecord, playsCount: number) => void;
  onSessionRecorded?: (
    gameId: string,
    stats: {
      totalPlayDurationSec: number;
      playSessionsCount: number;
      maxPlayDurationSec: number;
    }
  ) => void;
  onOpenSupport?: () => void;
  onOpenSiteInfo?: (tab: SiteInfoTab) => void;
}

const DEFAULT_TELEGRAM_URL = 'https://t.me/gamesmohamed1';

export function GamePlayerPage({
  gameId,
  initialGame,
  allGames,
  categories = GAME_CATEGORIES,
  ads = [],
  siteSettings,
  likedIds,
  dislikedIds,
  recentPlays,
  deviceTarget,
  lang,
  onToggleLang,
  onBackHome,
  onNavigateGame,
  onToggleLike,
  onToggleDislike,
  onPlayRecorded,
  onSessionRecorded,
  onOpenSupport,
  onOpenSiteInfo,
}: GamePlayerPageProps) {
  const t = UI_COPY[lang];
  const [game, setGame] = useState<GameRecord | null>(initialGame || null);
  const [loading, setLoading] = useState(!initialGame);
  const [error, setError] = useState<string | null>(null);
  const [restartCounter, setRestartCounter] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [overlayAdDismissed, setOverlayAdDismissed] = useState(false);
  const [overlaySkipSeconds, setOverlaySkipSeconds] = useState(0);
  const [overlayAdSeed, setOverlayAdSeed] = useState(0);

  // Report modal state
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<GameReportReason>('not_loading');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [developerModalName, setDeveloperModalName] = useState<string | null>(null);
  const [developerModalSearch, setDeveloperModalSearch] = useState('');
  const [playerSearchOpen, setPlayerSearchOpen] = useState(false);
  const [playerSearchQuery, setPlayerSearchQuery] = useState('');
  const playerSearchInputRef = useRef<HTMLInputElement | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const recordedPlayForIdRef = useRef<string | null>(null);
  const recordedImpressionIdsRef = useRef<Set<string>>(new Set());
  const onPlayRecordedRef = useRef(onPlayRecorded);
  onPlayRecordedRef.current = onPlayRecorded;
  const onSessionRecordedRef = useRef(onSessionRecorded);
  onSessionRecordedRef.current = onSessionRecorded;
  const activeStartMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef<number>(0);
  const currentGameIdRef = useRef<string>(gameId);
  currentGameIdRef.current = gameId;
  const initialGameRef = useRef(initialGame);
  initialGameRef.current = initialGame;
  const notFoundMsgRef = useRef(t.playerNotFound);
  notFoundMsgRef.current = t.playerNotFound;

  const telegramHref =
    siteSettings?.telegramUrl && isSafeActionUrl(siteSettings.telegramUrl)
      ? siteSettings.telegramUrl
      : DEFAULT_TELEGRAM_URL;

  useEffect(() => {
    let active = true;
    const cached = initialGameRef.current;
    setGame(cached || null);
    setLoading(!cached);
    setError(null);
    setRestartCounter(0);
    setIframeLoaded(false);
    setPromoDismissed(false);
    setPromoIndex(0);
    setOverlayAdDismissed(false);
    setOverlaySkipSeconds(3);
    setOverlayAdSeed((s) => s + 1);
    setDeveloperModalName(null);

    fetchPublicGameById(gameId)
      .then((loaded) => {
        if (!active) return;
        setGame(loaded);
        setLoading(false);
        if (recordedPlayForIdRef.current !== gameId) {
          recordedPlayForIdRef.current = gameId;
          recordGamePlay(gameId)
            .then((nextPlays) => {
              if (!active) return;
              const updatedGame = { ...loaded, playsCount: nextPlays };
              setGame((prev) => (prev ? { ...prev, playsCount: nextPlays } : updatedGame));
              onPlayRecordedRef.current(updatedGame, nextPlays);
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : notFoundMsgRef.current);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [gameId]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsNativeFullscreen(fsActive);
      setIsExpanded(fsActive);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (developerModalName) {
          setDeveloperModalName(null);
        } else if (reportModalOpen && !reportSubmitting) {
          setReportModalOpen(false);
        } else if (isExpanded && !isNativeFullscreen) {
          setIsExpanded(false);
        }
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isExpanded, isNativeFullscreen, reportModalOpen, reportSubmitting, developerModalName]);

  // Active play-session duration tracker (tracks visible time once iframe is loaded)
  useEffect(() => {
    if (!iframeLoaded || !game || loading || error) return;

    accumulatedMsRef.current = 0;
    activeStartMsRef.current =
      document.visibilityState === 'visible' ? Date.now() : null;

    const flushDuration = () => {
      if (activeStartMsRef.current !== null) {
        accumulatedMsRef.current += Math.max(0, Date.now() - activeStartMsRef.current);
        activeStartMsRef.current = null;
      }
      const elapsedSec = Math.floor(accumulatedMsRef.current / 1000);
      accumulatedMsRef.current = 0;
      if (elapsedSec < 1) return;

      const targetId = game.id;
      void recordGameSession(targetId, elapsedSec)
        .then((stats) => {
          onSessionRecordedRef.current?.(targetId, stats);
          if (currentGameIdRef.current === targetId) {
            setGame((prev) =>
              prev && prev.id === targetId
                ? {
                    ...prev,
                    totalPlayDurationSec: stats.totalPlayDurationSec,
                    playSessionsCount: stats.playSessionsCount,
                    maxPlayDurationSec: stats.maxPlayDurationSec,
                  }
                : prev
            );
          }
        })
        .catch(() => undefined);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (activeStartMsRef.current !== null) {
          accumulatedMsRef.current += Math.max(0, Date.now() - activeStartMsRef.current);
          activeStartMsRef.current = null;
        }
      } else if (activeStartMsRef.current === null) {
        activeStartMsRef.current = Date.now();
      }
    };

    const onPageHide = () => {
      flushDuration();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      flushDuration();
    };
  }, [iframeLoaded, game?.id, loading, error, restartCounter]);

  const promoGames = useMemo(
    () =>
      getCrossPromoGames(
        allGames,
        gameId,
        {
          likedIds,
          dislikedIds,
          recentPlays,
          deviceTarget,
        },
        8
      ),
    [allGames, gameId, likedIds, dislikedIds, recentPlays, deviceTarget]
  );

  const overlayAds = useMemo(() => selectActiveAds(ads, 'player_overlay'), [ads]);
  const bannerAds = useMemo(() => selectActiveAds(ads, 'player_banner'), [ads]);

  const activeOverlayAd =
    overlayAds.length > 0 ? overlayAds[overlayAdSeed % overlayAds.length] : null;
  const activeBannerAd =
    bannerAds.length > 0 ? bannerAds[promoIndex % bannerAds.length] : null;

  // Countdown for skipping an in-game overlay ad once the game stage becomes active
  useEffect(() => {
    if (!game || loading || error || !activeOverlayAd || overlayAdDismissed) return;
    setOverlaySkipSeconds(3);
    const timer = window.setInterval(() => {
      setOverlaySkipSeconds((s) => {
        if (s <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [game, loading, error, activeOverlayAd?.id, overlayAdDismissed, gameId]);

  // Track real ad impressions
  useEffect(() => {
    if (!game || loading || error) return;
    if (activeOverlayAd && !overlayAdDismissed && !recordedImpressionIdsRef.current.has(activeOverlayAd.id)) {
      recordedImpressionIdsRef.current.add(activeOverlayAd.id);
      void recordAdImpression(activeOverlayAd.id);
    }
    if (activeBannerAd && !promoDismissed && !recordedImpressionIdsRef.current.has(activeBannerAd.id)) {
      recordedImpressionIdsRef.current.add(activeBannerAd.id);
      void recordAdImpression(activeBannerAd.id);
    }
  }, [game, loading, error, activeOverlayAd, activeBannerAd, overlayAdDismissed, promoDismissed]);

  // Safety fallback if a third-party/heavy game iframe never fires onLoad
  useEffect(() => {
    if (!game || loading || error || iframeLoaded) return;
    const fallback = window.setTimeout(() => {
      setIframeLoaded(true);
    }, 12000);
    return () => window.clearTimeout(fallback);
  }, [game, loading, error, iframeLoaded, gameId, restartCounter]);

  useEffect(() => {
    if (promoGames.length <= 1) return;
    const timer = window.setInterval(() => {
      setPromoIndex((idx) => (idx + 1) % promoGames.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [promoGames.length]);

  const currentPromo =
    promoGames.length > 0 ? promoGames[promoIndex % promoGames.length] : null;

  const liveLikesCount = useMemo(() => {
    const fromAll = allGames.find((g) => g.id === gameId);
    if (fromAll) return fromAll.likesCount || 0;
    return game?.likesCount || 0;
  }, [allGames, game?.likesCount, gameId]);

  const liveDislikesCount = useMemo(() => {
    const fromAll = allGames.find((g) => g.id === gameId);
    if (fromAll) return fromAll.dislikesCount || 0;
    return game?.dislikesCount || 0;
  }, [allGames, game?.dislikesCount, gameId]);

  const durationMetrics = useMemo(() => {
    const fromAll = allGames.find((g) => g.id === gameId);
    const source = fromAll || game;
    return source ? computeGameDurationMetrics(source) : null;
  }, [allGames, game, gameId]);

  const fallbackDeveloperName =
    siteSettings?.developerName?.trim() ||
    (lang === 'ar' ? DEVELOPER_NAME_AR : DEVELOPER_NAME_EN);

  const selectedDeveloperGames = useMemo(() => {
    if (!developerModalName) return [];
    const lists = buildDeveloperLists(allGames, {
      defaultDeveloperName: fallbackDeveloperName,
    });
    const targetLower = developerModalName.trim().toLowerCase();
    const match = lists.find(
      (d) => d.developerName.trim().toLowerCase() === targetLower
    );
    if (match) return match.games;
    return game ? [game] : [];
  }, [allGames, developerModalName, fallbackDeveloperName, game]);

  const categoryLabelsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, lang === 'ar' ? c.labelAr : c.labelEn);
    }
    return map;
  }, [categories, lang]);

  const filteredDeveloperModalGames = useMemo(
    () =>
      filterDeveloperGames(
        selectedDeveloperGames,
        developerModalSearch,
        categoryLabelsMap
      ),
    [selectedDeveloperGames, developerModalSearch, categoryLabelsMap]
  );

  const playerMatchedGames = useMemo(() => {
    const q = playerSearchQuery.trim();
    if (!q) return [];
    return filterPublicGames(allGames, { query: q }).slice(0, 6);
  }, [allGames, playerSearchQuery]);

  useEffect(() => {
    setDeveloperModalSearch('');
  }, [developerModalName]);

  useEffect(() => {
    if (!playerSearchOpen) return;
    const timer = window.setTimeout(() => {
      playerSearchInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [playerSearchOpen]);

  const isLiked = likedIds.has(gameId);
  const isDisliked = dislikedIds.has(gameId);

  const openReportModal = () => {
    setReportReason('not_loading');
    setReportDetails('');
    setReportSuccess(false);
    setReportError(null);
    setReportModalOpen(true);
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!game || reportSubmitting) return;
    setReportError(null);
    setReportSubmitting(true);
    try {
      const result = await submitGameReport(game.id, {
        reason: reportReason,
        details: reportDetails.trim(),
        deviceTarget,
      });
      setGame((prev) =>
        prev ? { ...prev, reportsCount: result.reportsCount } : prev
      );
      setReportSuccess(true);
      setReportDetails('');
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Failed to submit issue report'
      );
    } finally {
      setReportSubmitting(false);
    }
  };

  const getInternalAdRoute = (targetUrl: string): string | null => {
    if (!isSafeActionUrl(targetUrl)) return null;
    const internalPlay = targetUrl.match(/^\/play\/([a-zA-Z0-9_\-]+)\/?$/);
    if (internalPlay) return `play:${internalPlay[1]}`;
    if (targetUrl === '/') return 'home';
    return null;
  };

  const handleInternalAdNavigate = (ad: GameAdRecord) => {
    void recordAdClick(ad.id);
    const target = getInternalAdRoute(ad.targetUrl);
    if (!target) return;
    if (target === 'home') {
      onBackHome();
    } else if (target.startsWith('play:')) {
      onNavigateGame(target.slice('play:'.length));
    }
  };

  const handleFullscreenToggle = async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        setIsExpanded((prev) => !prev);
      }
    } catch {
      setIsExpanded((prev) => !prev);
    }
  };

  const handleRestart = () => {
    setIframeLoaded(false);
    setRestartCounter((c) => c + 1);
  };

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;
  const isCssExpanded = isExpanded && !isNativeFullscreen;

  const stageContainerClass = (() => {
    if (isCssExpanded) {
      return 'fixed inset-0 z-50 rounded-none bg-black border border-white/10 overflow-hidden';
    }
    const orientation = game?.orientation || 'responsive';
    if (orientation === 'portrait') {
      return 'rounded-2xl w-full max-w-[430px] aspect-[9/16] max-h-[78vh] mx-auto bg-black border border-white/10 overflow-hidden relative';
    }
    if (orientation === 'landscape') {
      return 'rounded-2xl w-full aspect-[16/9] max-h-[75vh] min-h-[320px] bg-black border border-white/10 overflow-hidden relative';
    }
    return 'rounded-2xl w-full h-[58vh] sm:h-[68vh] min-h-[360px] bg-black border border-white/10 overflow-hidden relative';
  })();

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#090C12] text-slate-100 flex flex-col">
      {/* Player Top Bar */}
      <header className="sticky top-0 z-40 bg-[#090C12]/95 backdrop-blur-md border-b border-white/8">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs sm:text-sm font-semibold text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BackIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.playerBackHome}</span>
            </button>

            {game && (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 hidden sm:block">
                  <GameCover src={game.coverUrl} alt={game.title} />
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm sm:text-base font-bold text-slate-50 truncate">
                    {game.title}
                  </h1>
                  <p className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span>{getCategoryLabel(game.category, lang, categories)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {getOrientationLabel(game.orientation || 'responsive', lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>{formatPlayCount(game.playsCount, lang)}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-emerald-300">
                      <ThumbsUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{formatLikeCount(liveLikesCount, lang)}</span>
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="player-header-search-btn"
              aria-label={t.headerSearchOpenBtn}
              aria-expanded={playerSearchOpen}
              title={t.headerSearchOpenBtn}
              onClick={() => setPlayerSearchOpen((prev) => !prev)}
              className={`inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-2.5 rounded-lg border transition-colors cursor-pointer ${
                playerSearchOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#111722] hover:bg-[#171F2E] border-white/10 text-slate-200'
              }`}
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="player-header-telegram-btn"
              aria-label={t.navTelegram}
              title={t.navTelegram}
              onClick={() => {
                void recordTelegramClick();
              }}
              className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-2.5 rounded-lg bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/40 text-[#5CC2F2] transition-colors"
            >
              <TelegramLogo className="w-4 h-4 fill-current shrink-0" />
            </a>

            {onOpenSupport && (
              <button
                type="button"
                data-testid="player-header-support-btn"
                aria-label={t.navSupport}
                title={t.navSupport}
                onClick={onOpenSupport}
                className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 transition-colors cursor-pointer"
              >
                <Heart className="w-4 h-4 fill-rose-400 text-rose-400 shrink-0" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.switchLangLabel}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>{t.switchLang}</span>
            </button>

            {game && (
              <>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs sm:text-sm font-semibold text-slate-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.playerRestart}</span>
                </button>

                <button
                  type="button"
                  onClick={handleFullscreenToggle}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isExpanded ? (
                    <Minimize2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {isExpanded ? t.playerExitFullscreen : t.playerFullscreen}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>

        {playerSearchOpen && (
          <div
            data-testid="player-site-search-bar"
            className="border-t border-white/8 bg-[#0B0F17]/98 px-3 sm:px-6 lg:px-8 py-3"
          >
            <div className="max-w-3xl mx-auto space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className={`w-4 h-4 text-amber-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                      lang === 'ar' ? 'right-3.5' : 'left-3.5'
                    }`}
                    aria-hidden="true"
                  />
                  <input
                    ref={playerSearchInputRef}
                    type="text"
                    inputMode="search"
                    dir="auto"
                    data-testid="player-site-search-input"
                    value={playerSearchQuery}
                    onChange={(e) => setPlayerSearchQuery(e.target.value)}
                    placeholder={t.headerSearchPlaceholder}
                    aria-label={t.headerSearchOpenBtn}
                    className={`w-full min-h-[42px] rounded-lg bg-[#111722] border border-amber-500/35 focus:border-amber-500 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500 ${
                      lang === 'ar' ? 'pr-10 pl-10' : 'pl-10 pr-10'
                    }`}
                  />
                  {playerSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setPlayerSearchQuery('')}
                      aria-label={t.clearSearch}
                      className={`absolute top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer ${
                        lang === 'ar' ? 'left-2' : 'right-2'
                      }`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPlayerSearchOpen(false)}
                  aria-label={t.closePreview}
                  className="p-2 min-h-[42px] min-w-[42px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-slate-300 cursor-pointer shrink-0 inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {playerSearchQuery.trim() && (
                <div
                  data-testid="player-site-search-results"
                  className="rounded-xl bg-[#111722] border border-white/10 divide-y divide-white/8 max-h-[280px] overflow-y-auto"
                >
                  {playerMatchedGames.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-slate-400 text-center">
                      {t.headerSearchNoResults}
                    </p>
                  ) : (
                    playerMatchedGames.map((item) => (
                      <button
                        key={`psearch-${item.id}`}
                        type="button"
                        onClick={() => {
                          setPlayerSearchOpen(false);
                          setPlayerSearchQuery('');
                          onNavigateGame(item.id);
                        }}
                        className="w-full text-start px-3 py-2.5 hover:bg-[#171F2E] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-10 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                          <GameCover src={item.coverUrl} alt={item.title} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {getCategoryLabel(item.category, lang, categories)} ·{' '}
                            {resolveGameDeveloperName(item, fallbackDeveloperName)}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-slate-950 text-[11px] font-bold shrink-0">
                          <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                          <span>{t.playNow}</span>
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Player Viewport + Side Suggested Games Column */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        {loading ? (
          <div className="w-full h-[65vh] rounded-2xl bg-[#111722] border border-white/8 flex items-center justify-center text-sm text-slate-400">
            {t.playerLoading}
          </div>
        ) : error || !game ? (
          <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center max-w-lg mx-auto space-y-4">
            <p className="text-base font-semibold text-slate-200">
              {error || t.playerNotFound}
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="px-5 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
            >
              {t.playerBackHome}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Primary Game Stage + In-Game Ads + Metadata */}
              <div className="lg:col-span-9 min-w-0 space-y-5">
                <div ref={stageRef} className={stageContainerClass}>
                  {isCssExpanded && (
                    <button
                      type="button"
                      onClick={() => setIsExpanded(false)}
                      className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Minimize2 className="w-4 h-4" />
                      <span>{t.playerExitFullscreen}</span>
                    </button>
                  )}

                  {(() => {
                    const isUrlGame =
                      game.sourceType === 'url' || isSafeExternalGameUrl(game.entryUrl);
                    const sameOriginPortal =
                      isUrlGame &&
                      typeof window !== 'undefined' &&
                      game.entryUrl.startsWith(window.location.origin);
                    const sandboxAttrs =
                      isUrlGame && !sameOriginPortal
                        ? 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups'
                        : 'allow-scripts allow-pointer-lock allow-forms';
                    return (
                      <iframe
                        key={`${game.id}-${restartCounter}`}
                        data-testid="game-player-iframe"
                        title={game.title}
                        src={game.entryUrl}
                        onLoad={() => setIframeLoaded(true)}
                        onError={() => setIframeLoaded(true)}
                        sandbox={sandboxAttrs}
                        allow="fullscreen; gamepad"
                        className="w-full h-full border-0 bg-black"
                      />
                    );
                  })()}

                      {/* Game Loading Screen until iframe finishes loading */}
                      {!iframeLoaded && (
                        <div
                          data-testid="game-loading-screen"
                          className="absolute inset-0 z-20 bg-[#090C12]/95 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center gap-3.5"
                        >
                          <div className="w-16 sm:w-20 aspect-square rounded-xl overflow-hidden border-2 border-amber-500/50 shadow-xl shadow-amber-500/10 bg-[#111722]">
                            <GameCover src={game.coverUrl} alt={game.title} />
                          </div>
                          <div className="space-y-1 max-w-xs">
                            <h3 className="text-sm sm:text-base font-extrabold text-slate-50 truncate">
                              {game.title}
                            </h3>
                            <p className="text-xs sm:text-sm font-semibold text-amber-400 flex items-center justify-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                              <span>{t.playerLoadingGameTitle}</span>
                            </p>
                            <p className="text-xs text-slate-400">
                              {t.playerLoadingGameSubtitle}
                            </p>
                          </div>
                          <div className="w-48 h-1.5 rounded-full bg-[#171F2E] overflow-hidden border border-white/10">
                            <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-amber-500 via-amber-300 to-amber-500 animate-pulse" />
                          </div>
                        </div>
                      )}

                      {/* In-Game Overlay Ad Inside the Game Viewport */}
                      {iframeLoaded && activeOverlayAd && !overlayAdDismissed && (
                        <div
                          data-testid="in-game-overlay-ad"
                          className="absolute inset-0 z-10 bg-[#05080F]/80 backdrop-blur-sm flex items-center justify-center p-4"
                        >
                          <div className="max-w-sm w-full rounded-2xl bg-[#111722] border border-amber-500/40 shadow-2xl p-5 space-y-4 text-center">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-400">
                              <span className="inline-flex items-center gap-1">
                                <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{t.inGameAdBadge}</span>
                              </span>
                              <button
                                type="button"
                                data-testid="skip-in-game-ad-btn"
                                disabled={overlaySkipSeconds > 0}
                                onClick={() => setOverlayAdDismissed(true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-60 text-slate-100 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed tabular-nums"
                              >
                                <SkipForward className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  {overlaySkipSeconds > 0
                                    ? `${t.inGameAdWait} ${overlaySkipSeconds}s`
                                    : t.inGameAdSkip}
                                </span>
                              </button>
                            </div>

                            <div className="w-24 mx-auto aspect-square rounded-xl overflow-hidden border border-white/15 bg-[#090C12]">
                              <GameCover
                                src={activeOverlayAd.imageUrl}
                                alt={activeOverlayAd.title}
                              />
                            </div>

                            <div className="space-y-1">
                              <h3 className="text-base font-bold text-slate-50">
                                {activeOverlayAd.title}
                              </h3>
                              {activeOverlayAd.description && (
                                <p className="text-xs text-slate-300 line-clamp-2">
                                  {activeOverlayAd.description}
                                </p>
                              )}
                            </div>

                            {getInternalAdRoute(activeOverlayAd.targetUrl) ? (
                              <button
                                type="button"
                                data-testid="open-in-game-ad-btn"
                                onClick={() => handleInternalAdNavigate(activeOverlayAd)}
                                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                              >
                                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>{t.inGameAdVisit}</span>
                              </button>
                            ) : isSafeActionUrl(activeOverlayAd.targetUrl) ? (
                              <a
                                href={activeOverlayAd.targetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid="open-in-game-ad-btn"
                                onClick={() => void recordAdClick(activeOverlayAd.id)}
                                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2"
                              >
                                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>{t.inGameAdVisit}</span>
                              </a>
                            ) : null}
                          </div>
                        </div>
                      )}
                </div>

                {/* Admin Custom Banner Ad OR In-Portal Cross-Game Ad Spotlight */}
                {activeBannerAd && !promoDismissed ? (
                  <aside
                    data-testid="in-game-banner-ad"
                    aria-label={t.inGameAdBadge}
                    className="rounded-xl bg-gradient-to-r from-[#172030] via-[#111722] to-[#1A2436] border border-amber-500/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                        <GameCover src={activeBannerAd.imageUrl} alt={activeBannerAd.title} />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-semibold text-amber-400 flex items-center gap-1.5">
                          <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{t.inGameAdBadge}</span>
                        </p>
                        <h3 className="text-sm sm:text-base font-bold text-slate-50 truncate">
                          {activeBannerAd.title}
                        </h3>
                        {activeBannerAd.description && (
                          <p className="text-xs text-slate-400 truncate">
                            {activeBannerAd.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      {getInternalAdRoute(activeBannerAd.targetUrl) ? (
                        <button
                          type="button"
                          onClick={() => handleInternalAdNavigate(activeBannerAd)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                          <span>{t.inGameAdVisit}</span>
                        </button>
                      ) : isSafeActionUrl(activeBannerAd.targetUrl) ? (
                        <a
                          href={activeBannerAd.targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void recordAdClick(activeBannerAd.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                          <span>{t.inGameAdVisit}</span>
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setPromoDismissed(true)}
                        aria-label={t.promoAdDismiss}
                        title={t.promoAdDismiss}
                        className="p-2 min-h-[40px] min-w-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-400 hover:text-slate-100 inline-flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </aside>
                ) : (
                  currentPromo &&
                  !promoDismissed && (
                    <aside
                      data-testid="cross-game-promo-banner"
                      aria-label={t.promoAdTag}
                      className="rounded-xl bg-gradient-to-r from-[#151D2B] via-[#111722] to-[#192232] border border-amber-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                          <GameCover src={currentPromo.coverUrl} alt={currentPromo.title} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-[11px] font-semibold text-amber-400 flex items-center gap-1.5">
                            <Megaphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{t.promoAdTag}</span>
                          </p>
                          <h3 className="text-sm sm:text-base font-bold text-slate-50 truncate">
                            {currentPromo.title}
                          </h3>
                          <p className="text-xs text-slate-400 flex items-center gap-1.5">
                            <span>{getCategoryLabel(currentPromo.category, lang, categories)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatPlayCount(currentPromo.playsCount, lang)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <button
                          type="button"
                          data-testid={`promo-play-btn-${currentPromo.id}`}
                          onClick={() => onNavigateGame(currentPromo.id)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                        >
                          <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                          <span>{t.promoAdPlayNow}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromoDismissed(true)}
                          aria-label={t.promoAdDismiss}
                          title={t.promoAdDismiss}
                          className="p-2 min-h-[40px] min-w-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-400 hover:text-slate-100 inline-flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </aside>
                  )
                )}

                {/* Game Metadata, Description, Like/Dislike Actions, Duration Stats & Issue Report */}
                <section className="rounded-xl bg-[#111722] border border-white/8 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-[240px] flex-1">
                    <div className="w-14 aspect-square rounded-xl overflow-hidden border border-white/10 shrink-0">
                      <GameCover src={game.coverUrl} alt={game.title} />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <h2 className="text-base sm:text-lg font-bold text-slate-100">{game.title}</h2>
                      <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2">
                        <span>{getCategoryLabel(game.category, lang, categories)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getOrientationLabel(game.orientation || 'responsive', lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {getDeviceCompatibilityLabel(
                            game.deviceCompatibility || 'both',
                            lang
                          )}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-slate-300 tabular-nums">
                          <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                          <span>{formatPlayCount(game.playsCount, lang)}</span>
                        </span>
                      </p>

                      {game.description?.trim() && (
                        <p
                          data-testid="player-game-description"
                          className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line break-words max-w-3xl pt-0.5"
                        >
                          {game.description}
                        </p>
                      )}

                      {(() => {
                        const resolvedDeveloper = resolveGameDeveloperName(
                          game,
                          fallbackDeveloperName
                        );
                        return (
                          <div
                            data-testid="player-developer-release-info"
                            className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300"
                          >
                            <button
                              type="button"
                              data-testid="player-developer-btn"
                              onClick={() => setDeveloperModalName(resolvedDeveloper)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#090C12] hover:bg-[#171F2E] border border-amber-500/35 text-amber-300 font-semibold cursor-pointer transition-colors"
                            >
                              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {t.developerNameLabel}: {resolvedDeveloper}
                              </span>
                            </button>
                            <span
                              data-testid="player-game-created-at"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090C12] border border-white/10 tabular-nums"
                            >
                              <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                              <span>
                                {t.createdAtLabel}: {formatShortDate(game.createdAt, lang)}
                              </span>
                            </span>
                            <span
                              data-testid="player-game-updated-at"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090C12] border border-emerald-500/25 text-emerald-300 tabular-nums"
                            >
                              <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {t.lastUpdatedAtLabel}:{' '}
                                {formatShortDate(game.updatedAt || game.createdAt, lang)}
                              </span>
                            </span>
                            {game.version && (
                              <span className="inline-flex items-center px-2 py-1 rounded-md bg-[#090C12] border border-white/10 font-mono text-slate-200">
                                {t.versionLabel}: v{game.version}
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      {game.releaseNotes && (
                        <p
                          data-testid="player-release-notes"
                          className="text-xs text-amber-200/85 pt-0.5"
                        >
                          {t.releaseNotesLabel}: {game.releaseNotes}
                        </p>
                      )}

                      {durationMetrics && durationMetrics.playSessionsCount > 0 && (
                        <div
                          data-testid="player-duration-metrics"
                          className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-300"
                        >
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090C12] border border-white/10 tabular-nums">
                            <Timer className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                            <span>
                              {t.kpiAvgPlayDuration}:{' '}
                              <strong className="text-slate-100">
                                {formatDurationCompact(durationMetrics.avgPlayDurationSec, lang)}
                              </strong>
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090C12] border border-white/10 tabular-nums">
                            <span>
                              {t.kpiLongestPlayDuration}:{' '}
                              <strong className="text-slate-100">
                                {formatDurationCompact(durationMetrics.longestPlayDurationSec, lang)}
                              </strong>
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090C12] border border-amber-500/25 text-amber-300 tabular-nums">
                            <span>
                              {t.kpiSuggestedPlayRange}:{' '}
                              <strong>
                                {formatDurationRangeLabel(
                                  durationMetrics.recommendedMinSec,
                                  durationMetrics.recommendedMaxSec,
                                  lang
                                )}
                              </strong>{' '}
                              ({getDurationTierLabel(durationMetrics.tier, lang)})
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={`player-like-btn-${game.id}`}
                      aria-pressed={isLiked}
                      onClick={() => onToggleLike(game.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                        isLiked
                          ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/30'
                          : 'bg-[#171F2E] border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <ThumbsUp
                        className={`w-4 h-4 shrink-0 ${isLiked ? 'text-emerald-300' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isLiked ? t.likedBtn : t.likeBtn}</span>
                      <span>({liveLikesCount})</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`player-dislike-btn-${game.id}`}
                      aria-pressed={isDisliked}
                      aria-label={formatDislikeCount(liveDislikesCount, lang)}
                      onClick={() => onToggleDislike(game.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                        isDisliked
                          ? 'bg-orange-500/20 border-orange-500/45 text-orange-300 hover:bg-orange-500/30'
                          : 'bg-[#171F2E] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <ThumbsDown
                        className={`w-4 h-4 shrink-0 ${isDisliked ? 'text-orange-400' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isDisliked ? t.dislikedBtn : t.dislikeBtn}</span>
                      <span>({liveDislikesCount})</span>
                    </button>

                    <button
                      type="button"
                      data-testid="player-report-btn"
                      onClick={openReportModal}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 hover:border-amber-500/40 text-xs sm:text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
                    >
                      <Flag className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>{t.reportIssueBtn}</span>
                    </button>

                    {isSafeExternalGameUrl(game.entryUrl) && (
                      <a
                        href={game.entryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="player-open-external-btn"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-sky-500/30 text-xs sm:text-sm font-semibold text-sky-300 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t.openExternalSite}</span>
                      </a>
                    )}
                  </div>
                </section>
              </div>

              {/* Side Suggested Games List inside Player (Compact 2x Smaller) */}
              <aside
                data-testid="player-sidebar-suggested"
                className="lg:col-span-3 rounded-lg bg-[#111722] border border-white/8 p-2 space-y-1.5 lg:sticky lg:top-20"
              >
                <div className="flex items-center justify-between border-b border-white/8 pb-1">
                  <h2 className="text-xs font-bold text-slate-100 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.suggestedTitle}</span>
                  </h2>
                  <span className="text-[10px] text-slate-400 tabular-nums">
                    {promoGames.length}
                  </span>
                </div>

                {promoGames.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">
                    {t.noGamesTitle}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
                    {promoGames.slice(0, 8).map((item) => (
                      <button
                        key={`side-sug-${item.id}`}
                        type="button"
                        data-testid={`sidebar-suggested-${item.id}`}
                        onClick={() => onNavigateGame(item.id)}
                        className="group w-full text-start rounded bg-[#0B0F17] hover:bg-[#171F2E] border border-white/8 hover:border-amber-500/40 p-1 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <div className="w-6 aspect-square rounded overflow-hidden border border-white/10 shrink-0">
                          <GameCover src={item.coverUrl} alt={item.title} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-bold text-slate-100 group-hover:text-amber-300 truncate leading-tight">
                            {item.title}
                          </p>
                          <p className="text-[9px] text-slate-400 truncate tabular-nums leading-tight flex items-center gap-1">
                            <span>{getCategoryLabel(item.category, lang, categories)}</span>
                            <span aria-hidden="true">·</span>
                            <Eye className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            <span>{item.playsCount || 0}</span>
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </aside>
            </div>

            {/* Bottom Suggested Games Grid (2x Smaller) */}
            {promoGames.length > 0 && (
              <section
                data-testid="player-recommendations-section"
                className="space-y-2 pt-1"
              >
                <div className="flex items-center justify-between border-b border-white/8 pb-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.promoMoreGamesTitle}</span>
                  </h2>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                  {promoGames.slice(0, 12).map((promo) => (
                    <GameCard
                      key={`promo-card-${promo.id}`}
                      game={promo}
                      lang={lang}
                      categories={categories}
                      isLiked={likedIds.has(promo.id)}
                      isDisliked={dislikedIds.has(promo.id)}
                      onPlay={onNavigateGame}
                      onToggleLike={onToggleLike}
                      onToggleDislike={onToggleDislike}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* Report Game Issue Modal */}
      {reportModalOpen && game && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.reportModalTitle}
          data-testid="report-game-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget && !reportSubmitting) {
              setReportModalOpen(false);
            }
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-2xl bg-[#111722] border border-white/10 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Flag className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-bold text-slate-100 truncate">
                  {t.reportModalTitle}
                </h3>
              </div>
              <button
                type="button"
                disabled={reportSubmitting}
                onClick={() => setReportModalOpen(false)}
                aria-label={t.cancelBtn}
                className="p-2 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-semibold text-amber-300 truncate">{game.title}</p>

            {reportSuccess ? (
              <div className="space-y-4">
                <div
                  data-testid="report-success-banner"
                  className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-3 text-sm text-emerald-200"
                >
                  {t.reportSuccessMsg}
                </div>
                <button
                  type="button"
                  onClick={() => setReportModalOpen(false)}
                  className="w-full min-h-[42px] px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  {lang === 'ar' ? 'إغلاق' : 'Close'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleReportSubmit} className="space-y-4">
                {reportError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-500/15 border border-rose-500/35 px-4 py-2.5 text-xs text-rose-200"
                  >
                    {reportError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="report-reason-select"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.reportReasonLabel}
                  </label>
                  <select
                    id="report-reason-select"
                    data-testid="report-reason-select"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value as GameReportReason)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  >
                    {VALID_REPORT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {getReportReasonLabel(reason, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="report-details-input"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.reportDetailsLabel}
                  </label>
                  <textarea
                    id="report-details-input"
                    data-testid="report-details-input"
                    rows={3}
                    maxLength={500}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder={t.reportDetailsPlaceholder}
                    className="w-full p-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    disabled={reportSubmitting}
                    onClick={() => setReportModalOpen(false)}
                    className="px-4 py-2 min-h-[42px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-sm font-semibold text-slate-200 cursor-pointer"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    data-testid="report-submit-btn"
                    disabled={reportSubmitting}
                    className="px-5 py-2 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    {reportSubmitting ? t.reportSubmittingBtn : t.reportSubmitBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Developer Games List Modal (Triggered inside GamePlayerPage when clicking Developer Name) */}
      {developerModalName && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${t.developerGamesModalTitle}: ${developerModalName}`}
          data-testid="developer-games-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDeveloperModalName(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-2xl w-full rounded-2xl bg-[#111722] border border-amber-500/30 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3
                    data-testid="developer-modal-title"
                    className="text-sm sm:text-base font-extrabold text-slate-50 leading-snug break-words"
                  >
                    {t.developerGamesModalTitle}: {developerModalName}
                  </h3>
                  <p className="text-xs text-amber-300 font-semibold tabular-nums">
                    {selectedDeveloperGames.length} {t.developerTotalGamesLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-testid="close-developer-modal-btn"
                onClick={() => setDeveloperModalName(null)}
                aria-label={t.closePreview}
                className="p-2 min-h-[38px] min-w-[38px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-300 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-white/8 bg-[#0D121B]">
              <div className="relative">
                <Search
                  className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                    lang === 'ar' ? 'right-3' : 'left-3'
                  }`}
                  aria-hidden="true"
                />
                <input
                  type="text"
                  inputMode="search"
                  dir="auto"
                  data-testid="developer-modal-search"
                  value={developerModalSearch}
                  onChange={(e) => setDeveloperModalSearch(e.target.value)}
                  placeholder={t.searchDeveloperGamesPlaceholder}
                  aria-label={t.searchDeveloperGamesPlaceholder}
                  className={`w-full min-h-[40px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 ${
                    lang === 'ar' ? 'pr-9 pl-9' : 'pl-9 pr-9'
                  }`}
                />
                {developerModalSearch && (
                  <button
                    type="button"
                    onClick={() => setDeveloperModalSearch('')}
                    aria-label={t.clearSearch}
                    className={`absolute top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100 cursor-pointer ${
                      lang === 'ar' ? 'left-2' : 'right-2'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
              {filteredDeveloperModalGames.length === 0 ? (
                <p className="py-6 text-center text-xs sm:text-sm text-slate-400">
                  {t.noMatchingDeveloperGames}
                </p>
              ) : (
                filteredDeveloperModalGames.map((devGame) => {
                const isCurrent = devGame.id === game?.id;
                return (
                  <button
                    key={`dev-modal-${devGame.id}`}
                    type="button"
                    data-testid={`developer-modal-game-${devGame.id}`}
                    onClick={() => {
                      setDeveloperModalName(null);
                      if (!isCurrent) {
                        onNavigateGame(devGame.id);
                      }
                    }}
                    className={`w-full text-start rounded-xl p-3 border flex items-center gap-3 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-amber-500/10 border-amber-500/45'
                        : 'bg-[#090C12] hover:bg-[#171F2E] border-white/10 hover:border-amber-500/40'
                    }`}
                  >
                    <div className="w-14 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#111722]">
                      <GameCover src={devGame.coverUrl} alt={devGame.title} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-100 truncate">
                          {devGame.title}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {devGame.version && (
                            <span className="px-1.5 py-0.5 rounded bg-[#111722] border border-white/10 text-[10px] font-mono text-amber-300">
                              v{devGame.version}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[11px] font-bold">
                            <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                            <span>{t.playNow}</span>
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {getCategoryLabel(devGame.category, lang, categories)}
                        {devGame.description?.trim() ? ` · ${devGame.description}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />
                          <span>{formatPlayCount(devGame.playsCount, lang)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {t.createdAtLabel}: {formatShortDate(devGame.createdAt, lang)}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>
                            {t.lastUpdatedAtLabel}:{' '}
                            {formatShortDate(devGame.updatedAt || devGame.createdAt, lang)}
                          </span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
              )}
            </div>
          </div>
        </div>
      )}

      {!isExpanded && (
        <footer
          data-testid="player-site-footer"
          className="mt-10 border-t border-white/8 bg-[#090C12]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
            <p>{t.footerCopy}</p>
            {onOpenSiteInfo && (
              <nav
                aria-label={lang === 'ar' ? 'معلومات وسياسات الموقع' : 'Site policies and info'}
                className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 font-semibold text-slate-300"
              >
                <button
                  type="button"
                  onClick={() => onOpenSiteInfo('about')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  {t.footerAboutLink}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSiteInfo('faq')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  {t.footerFaqLink}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSiteInfo('safety')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  {t.footerSafetyLink}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSiteInfo('privacy')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  {t.footerPrivacyLink}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSiteInfo('copyright')}
                  className="hover:text-amber-300 transition-colors py-1 cursor-pointer"
                >
                  {t.footerCopyrightLink}
                </button>
              </nav>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}
