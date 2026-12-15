import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  Eye,
  Gamepad2,
  Globe,
  LogIn,
  LogOut,
  Monitor,
  Play,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { GAME_CATEGORIES } from '../types/game.ts';
import type {
  CatalogSortMode,
  CategoryDefinition,
  DeviceTarget,
  GameCategory,
  GameRecord,
  Language,
  PublicUserProfile,
  RecentPlayEntry,
  SiteSettings,
} from '../types/game.ts';
import {
  filterPublicGames,
  getMostPlayedGames,
  getRecentlyAddedGames,
} from '../lib/catalogLogic.ts';
import {
  isGameCompatibleWithDevice,
  rankGamesWithAlgorithm,
} from '../lib/recommendationAlgorithm.ts';
import { recordGameImpressions } from '../lib/apiClient.ts';
import { getCategoryLabel, UI_COPY } from '../lib/i18n.ts';
import { GameCard } from './GameCard.tsx';
import { GameCover } from './GameCover.tsx';
import { PWAInstallStorefrontBanner } from './PWAInstallPrompt.tsx';

interface StorefrontHomeProps {
  games: GameRecord[];
  categories?: readonly CategoryDefinition[];
  siteSettings?: SiteSettings | null;
  loading: boolean;
  error: string | null;
  lang: Language;
  deviceTarget: DeviceTarget;
  playerUser: User | null;
  accountUser?: PublicUserProfile | null;
  playerSyncBusy: boolean;
  playerAuthError: string | null;
  likedIds: ReadonlySet<string>;
  dislikedIds: ReadonlySet<string>;
  recentPlays: readonly RecentPlayEntry[];
  sortMode: CatalogSortMode;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  onChangeSortMode: (mode: CatalogSortMode) => void;
  onToggleLike: (gameId: string) => void;
  onToggleDislike: (gameId: string) => void;
  onOpenAuthModal?: (mode?: 'login' | 'register' | 'choose_username') => void;
  onPlayerGoogleSignIn: () => void;
  onPlayerSignOut: () => void;
  onToggleLang: () => void;
  onPlayGame: (gameId: string) => void;
  onNavigateAdmin: () => void;
  showInstallBanner?: boolean;
  isInstallable?: boolean;
  onInstallApp?: () => void;
  onOpenInstallDetails?: () => void;
  onDismissInstallBanner?: () => void;
}

export function StorefrontHome({
  games,
  categories = GAME_CATEGORIES,
  loading,
  error,
  lang,
  deviceTarget,
  playerUser,
  accountUser,
  playerSyncBusy,
  playerAuthError,
  likedIds,
  dislikedIds,
  recentPlays,
  sortMode,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
  onChangeSortMode,
  onToggleLike,
  onToggleDislike,
  onOpenAuthModal,
  onPlayerGoogleSignIn,
  onPlayerSignOut,
  onToggleLang,
  onPlayGame,
  onNavigateAdmin,
  showInstallBanner = false,
  isInstallable = false,
  onInstallApp,
  onOpenInstallDetails,
  onDismissInstallBanner,
}: StorefrontHomeProps) {
  const t = UI_COPY[lang];
  const [internalSearchQuery, setInternalSearchQuery] = useState('');
  const searchQuery =
    controlledSearchQuery !== undefined ? controlledSearchQuery : internalSearchQuery;
  const setSearchQuery = (val: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(val);
    } else {
      setInternalSearchQuery(val);
    }
  };
  const [selectedCategory, setSelectedCategory] = useState<GameCategory | 'all'>('all');
  const [deviceFilter, setDeviceFilter] = useState<'all' | DeviceTarget>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const recordedImpressionsRef = useRef<Set<string>>(new Set());

  const publishedGames = useMemo(
    () => filterPublicGames(games, {}),
    [games]
  );

  // Record real storefront impressions once per game per session
  useEffect(() => {
    if (loading || publishedGames.length === 0) return;
    const unrecordedIds = publishedGames
      .map((g) => g.id)
      .filter((id) => !recordedImpressionsRef.current.has(id));
    if (unrecordedIds.length === 0) return;

    const timer = window.setTimeout(() => {
      const batch = unrecordedIds.slice(0, 60);
      for (const id of batch) {
        recordedImpressionsRef.current.add(id);
      }
      void recordGameImpressions(batch);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [loading, publishedGames]);

  const rankedAllGames = useMemo(
    () =>
      rankGamesWithAlgorithm(publishedGames, sortMode, {
        likedIds,
        dislikedIds,
        recentPlays,
        deviceTarget,
      }),
    [publishedGames, sortMode, likedIds, dislikedIds, recentPlays, deviceTarget]
  );

  const filteredGames = useMemo(() => {
    const matched = filterPublicGames(games, {
      query: searchQuery,
      category: selectedCategory,
    }).filter((g) =>
      deviceFilter === 'all' ? true : isGameCompatibleWithDevice(g, deviceFilter)
    );

    return rankGamesWithAlgorithm(matched, sortMode, {
      likedIds,
      dislikedIds,
      recentPlays,
      deviceTarget: deviceFilter === 'all' ? deviceTarget : deviceFilter,
    });
  }, [
    games,
    searchQuery,
    selectedCategory,
    deviceFilter,
    sortMode,
    likedIds,
    dislikedIds,
    recentPlays,
    deviceTarget,
  ]);

  const recentGames = useMemo(
    () => getRecentlyAddedGames(games, 12),
    [games]
  );

  const popularGames = useMemo(
    () => getMostPlayedGames(games, 12),
    [games]
  );

  const suggestedGames = useMemo(
    () =>
      rankGamesWithAlgorithm(publishedGames, 'smart', {
        likedIds,
        dislikedIds,
        recentPlays,
        deviceTarget,
      }).slice(0, 12),
    [publishedGames, likedIds, dislikedIds, recentPlays, deviceTarget]
  );

  const recentlyPlayedGames = useMemo(() => {
    if (recentPlays.length === 0) return [];
    const byId = new Map(publishedGames.map((g) => [g.id, g]));
    const list: GameRecord[] = [];
    for (const entry of recentPlays) {
      const found = byId.get(entry.gameId);
      if (found) list.push(found);
      if (list.length >= 12) break;
    }
    return list;
  }, [publishedGames, recentPlays]);

  const isFiltering =
    searchQuery.trim().length > 0 ||
    selectedCategory !== 'all' ||
    deviceFilter !== 'all';

  const sortOptions: { id: CatalogSortMode; label: string }[] = [
    { id: 'smart', label: t.sortSmart },
    { id: 'popular', label: t.sortPopular },
    { id: 'most_liked', label: t.sortMostLiked },
    { id: 'recent', label: t.sortRecent },
    { id: 'manual', label: t.sortManual },
  ];

  return (
    <main id="top" className="pb-12 overflow-x-hidden">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-6 min-w-0 flex flex-col justify-between gap-4 py-1">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-sm font-semibold text-amber-400 tabular-nums flex items-center gap-2 flex-wrap">
                <span>
                  {publishedGames.length} {t.availableGamesLabel}
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="text-xs text-slate-400 inline-flex items-center gap-1">
                  {deviceTarget === 'mobile' ? (
                    <Smartphone className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  ) : (
                    <Monitor className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  )}
                  <span>
                    {deviceTarget === 'mobile'
                      ? t.deviceAlgorithmMobileNote
                      : t.deviceAlgorithmDesktopNote}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleLang}
                aria-label={t.switchLangLabel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Globe className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>{t.switchLang}</span>
              </button>
            </div>

            <div className="space-y-4">
              <h1 className="text-[26px] sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-slate-50 leading-[1.22] text-balance">
                {t.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
                {t.heroSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <a
                href="#catalog"
                className="inline-flex items-center justify-center px-6 py-3 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors whitespace-nowrap shrink-0"
              >
                {t.heroExploreBtn}
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#111722] aspect-[16/9] lg:aspect-auto lg:h-full min-h-[160px]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/mo_games_hero_banner_1797108344663.jpg"
                  alt={t.brand}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#161F30] to-[#0B0F17] flex items-center justify-center">
                  <Gamepad2 className="w-16 h-16 text-amber-500/50" aria-hidden="true" />
                </div>
              )}
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#090C12]/70 via-transparent to-transparent pointer-events-none"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Unified Player Account & Cloud Progress Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
        <div
          data-testid="player-cloud-bar"
          className="rounded-xl bg-[#111722] border border-white/8 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          {accountUser || playerUser ? (
            <>
              <div className="flex items-center gap-3 min-w-0">
                {(accountUser?.photoUrl || playerUser?.photoURL) ? (
                  <img
                    src={accountUser?.photoUrl || playerUser?.photoURL || ''}
                    alt={accountUser?.displayName || playerUser?.displayName || 'Player'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full border border-emerald-500/40 shrink-0 object-cover"
                  />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                      {accountUser?.displayName || playerUser?.displayName || accountUser?.email || playerUser?.email}
                    </p>
                    {accountUser?.username ? (
                      <span
                        data-testid="cloud-bar-username"
                        dir="ltr"
                        className="px-2 py-0.5 rounded bg-[#090C12] border border-white/10 text-[11px] font-mono text-amber-300"
                      >
                        @{accountUser.username}
                      </span>
                    ) : (
                      accountUser &&
                      accountUser.provider !== 'google' &&
                      onOpenAuthModal && (
                        <button
                          type="button"
                          data-testid="cloud-bar-pick-username-btn"
                          onClick={() => onOpenAuthModal('choose_username')}
                          className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[11px] font-semibold text-amber-300 cursor-pointer"
                        >
                          {t.authPickUsernamePrompt}
                        </button>
                      )
                    )}
                    {accountUser?.role === 'admin' && (
                      <span
                        data-testid="cloud-bar-admin-badge"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300"
                      >
                        <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{t.authAdminBadge}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.playerSyncActive}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                {accountUser?.role === 'admin' && (
                  <button
                    type="button"
                    data-testid="cloud-bar-admin-btn"
                    onClick={onNavigateAdmin}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.authOpenAdminBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onPlayerSignOut}
                  disabled={playerSyncBusy}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>{t.playerSignOutBtn}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-300 min-w-0">
                <Cloud className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>{t.playerSaveProgressTitle}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                {onOpenAuthModal && (
                  <button
                    type="button"
                    data-testid="open-auth-modal-btn"
                    onClick={() => onOpenAuthModal('login')}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t.authSignInBtn} / {t.authCreateAccountBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="player-google-signin-btn"
                  onClick={onPlayerGoogleSignIn}
                  disabled={playerSyncBusy}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[38px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-amber-500/30 text-xs sm:text-sm font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  <Cloud className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{playerSyncBusy ? t.loading : t.playerSaveProgressBtn}</span>
                </button>
              </div>
            </>
          )}
        </div>
        {playerAuthError && (
          <p role="alert" className="mt-2 text-xs text-rose-300">
            {playerAuthError}
          </p>
        )}
      </section>

      {showInstallBanner && onInstallApp && onOpenInstallDetails && onDismissInstallBanner && (
        <PWAInstallStorefrontBanner
          lang={lang}
          isInstallable={isInstallable}
          onInstallOrOpenGuide={onInstallApp}
          onOpenDetails={onOpenInstallDetails}
          onDismiss={onDismissInstallBanner}
        />
      )}

      {/* Search, Category & Device Compatibility Filter Bar */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center gap-4 min-w-0">
          <div className="relative flex-1 min-w-0 md:max-w-md">
            <Search
              className={`w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                lang === 'ar' ? 'right-3.5' : 'left-3.5'
              }`}
              aria-hidden="true"
            />
            <input
              type="text"
              inputMode="search"
              data-testid="storefront-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchAria}
              className={`w-full min-h-[44px] rounded-lg bg-[#111722] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500 ${
                lang === 'ar' ? 'pr-10 pl-10' : 'pl-10 pr-10'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearch}
                className={`absolute top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer ${
                  lang === 'ar' ? 'left-2' : 'right-2'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div
            role="tablist"
            aria-label={t.navCategories}
            className="flex items-center gap-1.5 max-w-full min-w-0 overflow-x-auto pb-1 md:pb-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
              }`}
            >
              {t.allCategories}
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  data-testid={`category-tab-${cat.id}`}
                  aria-selected={active}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
                  }`}
                >
                  {lang === 'ar' ? cat.labelAr : cat.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Device Filter Strip (Mobile vs Desktop) */}
        <div
          role="tablist"
          aria-label={t.deviceFilterLabel}
          className="flex items-center gap-2 max-w-full overflow-x-auto pb-1"
        >
          <span className="text-xs text-slate-400 shrink-0">{t.deviceFilterLabel}:</span>
          <button
            type="button"
            role="tab"
            data-testid="device-filter-all"
            aria-selected={deviceFilter === 'all'}
            onClick={() => setDeviceFilter('all')}
            className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              deviceFilter === 'all'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-[#111722] text-slate-300 border border-white/8 hover:text-white'
            }`}
          >
            {t.deviceAll}
          </button>
          <button
            type="button"
            role="tab"
            data-testid="device-filter-mobile"
            aria-selected={deviceFilter === 'mobile'}
            onClick={() => setDeviceFilter('mobile')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              deviceFilter === 'mobile'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-[#111722] text-slate-300 border border-white/8 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t.deviceMobile}</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="device-filter-desktop"
            aria-selected={deviceFilter === 'desktop'}
            onClick={() => setDeviceFilter('desktop')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              deviceFilter === 'desktop'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-[#111722] text-slate-300 border border-white/8 hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t.deviceDesktop}</span>
          </button>
        </div>
      </section>

      {/* Catalog Content */}
      <section
        id="catalog"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5"
      >
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
              <div
                key={n}
                className="rounded-md bg-[#111722] border border-white/8 overflow-hidden animate-pulse"
              >
                <div className="aspect-square bg-slate-800/60" />
                <div className="p-1.5 space-y-1">
                  <div className="h-2.5 bg-slate-800 rounded w-3/4" />
                  <div className="h-2 bg-slate-800 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : publishedGames.length === 0 ? (
          <div
            data-testid="empty-catalog-state"
            className="rounded-2xl bg-[#111722] border border-white/8 p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-4"
          >
            <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
              <Gamepad2 className="w-7 h-7" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">{t.noGamesTitle}</h2>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
              {t.noGamesDesc}
            </p>
            {accountUser?.role === 'admin' && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{t.goToAdmin}</span>
                </button>
              </div>
            )}
          </div>
        ) : isFiltering ? (
          filteredGames.length === 0 ? (
            <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center max-w-xl mx-auto space-y-3">
              <h2 className="text-lg font-bold text-slate-100">{t.noSearchResultsTitle}</h2>
              <p className="text-sm text-slate-400">{t.noSearchResultsDesc}</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                  setDeviceFilter('all');
                }}
                className="px-4 py-2 min-h-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-sm font-semibold text-slate-100 cursor-pointer"
              >
                {t.resetFilters}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-1.5">
                <h2 className="text-sm font-bold text-slate-100">{t.catalogTitle}</h2>
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeSortMode(opt.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        sortMode === opt.id
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                {filteredGames.map((game) => (
                  <GameCard
                    key={game.id}
                    game={game}
                    lang={lang}
                    categories={categories}
                    isLiked={likedIds.has(game.id)}
                    isDisliked={dislikedIds.has(game.id)}
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onToggleDislike={onToggleDislike}
                  />
                ))}
              </div>
            </div>
          )
        ) : (
          <>
            {/* Suggested Games List */}
            {suggestedGames.length > 0 && (
              <div id="suggested" data-testid="home-suggested-section" className="space-y-2">
                <div className="flex items-center justify-between border-b border-white/8 pb-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.suggestedTitle}</span>
                  </h2>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {suggestedGames.length}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                  {suggestedGames.map((game) => (
                    <GameCard
                      key={`suggested-${game.id}`}
                      game={game}
                      lang={lang}
                      categories={categories}
                      isLiked={likedIds.has(game.id)}
                      isDisliked={dislikedIds.has(game.id)}
                      onPlay={onPlayGame}
                      onToggleLike={onToggleLike}
                      onToggleDislike={onToggleDislike}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Recently Played Section */}
            {recentlyPlayedGames.length > 0 && (
              <div id="recently-played" data-testid="recently-played-section" className="space-y-2">
                <div className="flex items-center justify-between border-b border-white/8 pb-1">
                  <h2 className="text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span>{t.recentlyPlayedTitle}</span>
                  </h2>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {recentlyPlayedGames.length}
                  </span>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                  {recentlyPlayedGames.map((game) => (
                    <GameCard
                      key={`played-${game.id}`}
                      game={game}
                      lang={lang}
                      categories={categories}
                      isLiked={likedIds.has(game.id)}
                      isDisliked={dislikedIds.has(game.id)}
                      onPlay={onPlayGame}
                      onToggleLike={onToggleLike}
                      onToggleDislike={onToggleDislike}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Algorithmic Smart Library */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/8 pb-1">
                <h2 className="text-xs sm:text-sm font-bold text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>{t.catalogTitle}</span>
                </h2>
                <div
                  role="tablist"
                  aria-label={t.sortLabel}
                  className="flex items-center gap-1 max-w-full min-w-0 overflow-x-auto pb-1 sm:pb-0"
                >
                  {sortOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      data-testid={`sort-mode-${opt.id}`}
                      aria-selected={sortMode === opt.id}
                      onClick={() => onChangeSortMode(opt.id)}
                      className={`px-2 py-1 min-h-[28px] rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        sortMode === opt.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div
                data-testid="smart-catalog-grid"
                className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5"
              >
                {rankedAllGames.map((game) => (
                  <GameCard
                    key={`smart-${game.id}`}
                    game={game}
                    lang={lang}
                    categories={categories}
                    isLiked={likedIds.has(game.id)}
                    isDisliked={dislikedIds.has(game.id)}
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onToggleDislike={onToggleDislike}
                  />
                ))}
              </div>
            </div>

            {/* Recently Added */}
            <div id="recent" className="space-y-2">
              <div className="flex items-center justify-between border-b border-white/8 pb-1">
                <h2 className="text-xs sm:text-sm font-bold text-slate-100">
                  {t.recentlyAddedTitle}
                </h2>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                {recentGames.map((game) => (
                  <GameCard
                    key={`recent-${game.id}`}
                    game={game}
                    lang={lang}
                    categories={categories}
                    isLiked={likedIds.has(game.id)}
                    isDisliked={dislikedIds.has(game.id)}
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onToggleDislike={onToggleDislike}
                  />
                ))}
              </div>
            </div>

            {/* Most Played */}
            <div id="popular" className="space-y-2">
              <div className="flex items-center justify-between border-b border-white/8 pb-1">
                <h2 className="text-xs sm:text-sm font-bold text-slate-100">
                  {t.mostPlayedTitle}
                </h2>
              </div>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 xl:grid-cols-12 gap-1.5">
                {popularGames.map((game) => (
                  <GameCard
                    key={`popular-${game.id}`}
                    game={game}
                    lang={lang}
                    categories={categories}
                    isLiked={likedIds.has(game.id)}
                    isDisliked={dislikedIds.has(game.id)}
                    onPlay={onPlayGame}
                    onToggleLike={onToggleLike}
                    onToggleDislike={onToggleDislike}
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
