import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Heart,
  Loader2,
  Maximize2,
  Megaphone,
  Minimize2,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  DeviceTarget,
  GameAdRecord,
  GameRecord,
  Language,
  RecentPlayEntry,
  SiteSettings,
} from '../types/game.ts';
import { isSafeActionUrl } from '../types/game.ts';
import {
  fetchPublicGameById,
  recordAdClick,
  recordAdImpression,
  recordGamePlay,
  recordTelegramClick,
} from '../lib/apiClient.ts';
import { selectActiveAds } from '../lib/catalogLogic.ts';
import {
  formatLikeCount,
  formatPlayCount,
  getCategoryLabel,
  getDeviceCompatibilityLabel,
  getOrientationLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import { getCrossPromoGames } from '../lib/recommendationAlgorithm.ts';
import { GameCover } from './GameCover.tsx';
import { GameCard } from './GameCard.tsx';
import { StartupLaunchPopups, TelegramLogo } from './StartupLaunchPopups.tsx';
import type { LaunchPopupStage } from './StartupLaunchPopups.tsx';

interface GamePlayerPageProps {
  gameId: string;
  initialGame?: GameRecord;
  allGames: readonly GameRecord[];
  ads?: readonly GameAdRecord[];
  siteSettings?: SiteSettings | null;
  likedIds: ReadonlySet<string>;
  recentPlays: readonly RecentPlayEntry[];
  deviceTarget: DeviceTarget;
  lang: Language;
  onToggleLang: () => void;
  onBackHome: () => void;
  onNavigateGame: (gameId: string) => void;
  onToggleLike: (gameId: string) => void;
  onPlayRecorded: (game: GameRecord, playsCount: number) => void;
  onOpenSupport?: () => void;
}

const DEFAULT_TELEGRAM_URL = 'https://t.me/gamesmohamed1';

export function GamePlayerPage({
  gameId,
  initialGame,
  allGames,
  ads = [],
  siteSettings,
  likedIds,
  recentPlays,
  deviceTarget,
  lang,
  onToggleLang,
  onBackHome,
  onNavigateGame,
  onToggleLike,
  onPlayRecorded,
  onOpenSupport,
}: GamePlayerPageProps) {
  const t = UI_COPY[lang];
  const [game, setGame] = useState<GameRecord | null>(initialGame || null);
  const [loading, setLoading] = useState(!initialGame);
  const [error, setError] = useState<string | null>(null);
  const [restartCounter, setRestartCounter] = useState(0);
  const [isExpanded, setIsExpanded] = useState(false);
  const [promoDismissed, setPromoDismissed] = useState(false);
  const [promoIndex, setPromoIndex] = useState(0);
  const [popupStage, setPopupStage] = useState<LaunchPopupStage>('telegram');
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [overlayAdDismissed, setOverlayAdDismissed] = useState(false);
  const [overlaySkipSeconds, setOverlaySkipSeconds] = useState(0);
  const [overlayAdSeed, setOverlayAdSeed] = useState(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const recordedPlayForIdRef = useRef<string | null>(null);
  const recordedImpressionIdsRef = useRef<Set<string>>(new Set());
  const onPlayRecordedRef = useRef(onPlayRecorded);
  onPlayRecordedRef.current = onPlayRecorded;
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
    // Every fresh game launch starts with Popup 1 (Telegram) -> Popup 2 (Support)
    setPopupStage('telegram');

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
      setIsExpanded(Boolean(document.fullscreenElement));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isExpanded && !document.fullscreenElement) {
        setIsExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isExpanded]);

  const promoGames = useMemo(
    () =>
      getCrossPromoGames(
        allGames,
        gameId,
        {
          likedIds,
          recentPlays,
          deviceTarget,
        },
        8
      ),
    [allGames, gameId, likedIds, recentPlays, deviceTarget]
  );

  const overlayAds = useMemo(() => selectActiveAds(ads, 'player_overlay'), [ads]);
  const bannerAds = useMemo(() => selectActiveAds(ads, 'player_banner'), [ads]);

  const activeOverlayAd =
    overlayAds.length > 0 ? overlayAds[overlayAdSeed % overlayAds.length] : null;
  const activeBannerAd =
    bannerAds.length > 0 ? bannerAds[promoIndex % bannerAds.length] : null;

  // Countdown for skipping an in-game overlay ad once the game stage becomes active
  useEffect(() => {
    if (popupStage !== 'ready' || !activeOverlayAd || overlayAdDismissed) return;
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
  }, [popupStage, activeOverlayAd?.id, overlayAdDismissed, gameId]);

  // Track real ad impressions
  useEffect(() => {
    if (popupStage !== 'ready') return;
    if (activeOverlayAd && !overlayAdDismissed && !recordedImpressionIdsRef.current.has(activeOverlayAd.id)) {
      recordedImpressionIdsRef.current.add(activeOverlayAd.id);
      void recordAdImpression(activeOverlayAd.id);
    }
    if (activeBannerAd && !promoDismissed && !recordedImpressionIdsRef.current.has(activeBannerAd.id)) {
      recordedImpressionIdsRef.current.add(activeBannerAd.id);
      void recordAdImpression(activeBannerAd.id);
    }
  }, [popupStage, activeOverlayAd, activeBannerAd, overlayAdDismissed, promoDismissed]);

  // Safety fallback if a third-party/heavy game iframe never fires onLoad
  useEffect(() => {
    if (popupStage !== 'ready' || iframeLoaded) return;
    const fallback = window.setTimeout(() => {
      setIframeLoaded(true);
    }, 12000);
    return () => window.clearTimeout(fallback);
  }, [popupStage, iframeLoaded, gameId, restartCounter]);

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

  const isLiked = likedIds.has(gameId);

  const handleAdActivate = (ad: GameAdRecord) => {
    void recordAdClick(ad.id);
    if (!isSafeActionUrl(ad.targetUrl)) return;
    const internalPlay = ad.targetUrl.match(/^\/play\/([a-zA-Z0-9_\-]+)$/);
    if (internalPlay) {
      onNavigateGame(internalPlay[1]);
    } else if (ad.targetUrl === '/') {
      onBackHome();
    } else {
      window.open(ad.targetUrl, '_blank', 'noopener,noreferrer');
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

  const stageContainerClass = (() => {
    if (isExpanded && !document.fullscreenElement) {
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
      {/* Startup Launch Popups (Popup 1 Telegram -> Popup 2 Support) */}
      {game && !loading && !error && (
        <StartupLaunchPopups
          stage={popupStage}
          lang={lang}
          gameTitle={game.title}
          siteSettings={siteSettings}
          onContinueFromTelegram={() => setPopupStage('support')}
          onFinishSupport={() => setPopupStage('ready')}
        />
      )}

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
                    <span>{getCategoryLabel(game.category, lang)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {getOrientationLabel(game.orientation || 'responsive', lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatPlayCount(game.playsCount, lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {formatLikeCount(liveLikesCount, lang)}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
                  {isExpanded && !document.fullscreenElement && (
                    <button
                      type="button"
                      onClick={() => setIsExpanded(false)}
                      className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950/85 border border-white/15 text-xs font-semibold text-white cursor-pointer"
                    >
                      <Minimize2 className="w-4 h-4" />
                      <span>{t.playerExitFullscreen}</span>
                    </button>
                  )}

                  {popupStage === 'ready' ? (
                    <>
                      <iframe
                        key={`${game.id}-${restartCounter}`}
                        data-testid="game-player-iframe"
                        title={game.title}
                        src={game.entryUrl}
                        onLoad={() => setIframeLoaded(true)}
                        sandbox="allow-scripts allow-pointer-lock allow-forms"
                        allow="fullscreen; gamepad"
                        className="w-full h-full border-0 bg-black"
                      />

                      {/* Game Loading Screen until iframe finishes loading */}
                      {!iframeLoaded && (
                        <div
                          data-testid="game-loading-screen"
                          className="absolute inset-0 z-20 bg-[#090C12]/95 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center gap-5"
                        >
                          <div className="w-24 aspect-square rounded-2xl overflow-hidden border-2 border-amber-500/50 shadow-xl shadow-amber-500/10 bg-[#111722]">
                            <GameCover src={game.coverUrl} alt={game.title} />
                          </div>
                          <div className="space-y-1.5 max-w-xs">
                            <h3 className="text-base sm:text-lg font-extrabold text-slate-50 truncate">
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
                          <div className="w-56 h-2 rounded-full bg-[#171F2E] overflow-hidden border border-white/10">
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

                            <div className="w-28 mx-auto aspect-square rounded-xl overflow-hidden border border-white/15 bg-[#090C12]">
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

                            <button
                              type="button"
                              data-testid="open-in-game-ad-btn"
                              onClick={() => handleAdActivate(activeOverlayAd)}
                              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>{t.inGameAdVisit}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-[#0B0F17] text-sm text-slate-400">
                      {t.playerLoading}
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
                      <div className="w-14 aspect-square rounded-xl overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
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
                      <button
                        type="button"
                        onClick={() => handleAdActivate(activeBannerAd)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                        <span>{t.inGameAdVisit}</span>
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
                            <span>{getCategoryLabel(currentPromo.category, lang)}</span>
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

                {/* Game Metadata, Like Action & Developer Credit */}
                <section className="rounded-xl bg-[#111722] border border-white/8 p-5 flex flex-col md:flex-row md:items-start justify-between gap-5">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-16 aspect-square rounded-xl overflow-hidden border border-white/10 shrink-0">
                      <GameCover src={game.coverUrl} alt={game.title} />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <h2 className="text-lg font-bold text-slate-100">{game.title}</h2>
                      <p className="text-xs text-slate-400">
                        {getOrientationLabel(game.orientation || 'responsive', lang)} ·{' '}
                        {getDeviceCompatibilityLabel(
                          game.deviceCompatibility || 'both',
                          lang
                        )}
                      </p>
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                        {game.description || '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <button
                      type="button"
                      data-testid={`player-like-btn-${game.id}`}
                      aria-pressed={isLiked}
                      onClick={() => onToggleLike(game.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg border text-xs sm:text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                        isLiked
                          ? 'bg-rose-500/15 border-rose-500/40 text-rose-300 hover:bg-rose-500/25'
                          : 'bg-[#171F2E] border-white/10 text-slate-200 hover:border-white/25'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 shrink-0 ${isLiked ? 'fill-rose-400 text-rose-400' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isLiked ? t.likedBtn : t.likeBtn}</span>
                      <span>({liveLikesCount})</span>
                    </button>

                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <UserCheck className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                      <span>{t.developerCredit}</span>
                    </div>
                  </div>
                </section>
              </div>

              {/* Side Suggested Games List inside Player (Poki / CrazyGames Style) */}
              <aside
                data-testid="player-sidebar-suggested"
                className="lg:col-span-3 rounded-2xl bg-[#111722] border border-white/8 p-4 space-y-4 lg:sticky lg:top-20"
              >
                <div className="flex items-center justify-between border-b border-white/8 pb-2.5">
                  <h2 className="text-sm sm:text-base font-bold text-slate-100 flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.suggestedTitle}</span>
                  </h2>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {promoGames.length}
                  </span>
                </div>

                {promoGames.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    {t.noGamesTitle}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-2.5">
                    {promoGames.slice(0, 6).map((item) => (
                      <button
                        key={`side-sug-${item.id}`}
                        type="button"
                        data-testid={`sidebar-suggested-${item.id}`}
                        onClick={() => onNavigateGame(item.id)}
                        className="group w-full text-start rounded-xl bg-[#0B0F17] hover:bg-[#171F2E] border border-white/8 hover:border-amber-500/40 p-2 flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0">
                          <GameCover src={item.coverUrl} alt={item.title} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-xs font-bold text-slate-100 group-hover:text-amber-300 truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            {getCategoryLabel(item.category, lang)}
                          </p>
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {formatPlayCount(item.playsCount, lang)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </aside>
            </div>

            {/* Bottom Suggested Games Grid */}
            {promoGames.length > 0 && (
              <section
                data-testid="player-recommendations-section"
                className="space-y-4 pt-2"
              >
                <div className="flex items-center justify-between border-b border-white/8 pb-3">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.promoMoreGamesTitle}</span>
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {promoGames.slice(0, 4).map((promo) => (
                    <GameCard
                      key={`promo-card-${promo.id}`}
                      game={promo}
                      lang={lang}
                      isLiked={likedIds.has(promo.id)}
                      onPlay={onNavigateGame}
                      onToggleLike={onToggleLike}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
