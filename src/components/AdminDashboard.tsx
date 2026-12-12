import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Gamepad2,
  Globe,
  HardDrive,
  Heart,
  LogOut,
  Megaphone,
  PlusCircle,
  Settings2,
  TrendingUp,
} from 'lucide-react';
import type { GameRecord, Language } from '../types/game.ts';
import type { AdminAuthStatus, AdminGameRecord } from '../lib/apiClient.ts';
import {
  fetchAdminAuthStatus,
  fetchAdminGames,
  logoutAdmin,
  setOnAdminUnauthorized,
} from '../lib/apiClient.ts';
import { computeAdminStats } from '../lib/catalogLogic.ts';
import {
  formatBytes,
  formatLikeCount,
  formatPlayCount,
  getCategoryLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import { AdminAuthGate } from './AdminAuthGate.tsx';
import { AdminAddGameForm } from './AdminAddGameForm.tsx';
import { AdminManageGames } from './AdminManageGames.tsx';
import { AdminAdsAndLinks } from './AdminAdsAndLinks.tsx';
import { GameCover } from './GameCover.tsx';

interface AdminDashboardProps {
  lang: Language;
  onToggleLang: () => void;
  onBackHome: () => void;
  onCatalogUpdated: () => void;
}

export function AdminDashboard({
  lang,
  onToggleLang,
  onBackHome,
  onCatalogUpdated,
}: AdminDashboardProps) {
  const t = UI_COPY[lang];
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [games, setGames] = useState<AdminGameRecord[]>([]);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'manage' | 'add' | 'analytics' | 'ads'>('manage');

  const loadStatusAndGames = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        setGamesLoading(true);
        const list = await fetchAdminGames();
        setGames(list);
      }
    } catch {
      // Keep status null or unauthenticated
    } finally {
      setAuthLoading(false);
      setGamesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatusAndGames();
    setOnAdminUnauthorized(() => {
      setGames([]);
      void loadStatusAndGames();
    });
    return () => setOnAdminUnauthorized(null);
  }, [loadStatusAndGames]);

  const stats = useMemo(() => computeAdminStats(games), [games]);

  const handleLogout = async () => {
    await logoutAdmin();
    setGames([]);
    await loadStatusAndGames();
  };

  if (authLoading || !authStatus) {
    return (
      <div className="min-h-screen bg-[#090C12] text-slate-300 flex items-center justify-center p-6 text-sm">
        {t.loading}
      </div>
    );
  }

  if (!authStatus.authenticated) {
    return (
      <AdminAuthGate
        lang={lang}
        authStatus={authStatus}
        onToggleLang={onToggleLang}
        onBackHome={onBackHome}
        onAuthenticated={() => void loadStatusAndGames()}
      />
    );
  }

  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#090C12] text-slate-100 flex flex-col">
      {/* Admin Top Bar */}
      <header className="sticky top-0 z-40 h-16 bg-[#090C12]/95 backdrop-blur-md border-b border-white/8">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BackIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.playerBackHome}</span>
            </button>
            <span className="hidden sm:inline-flex items-center gap-2 text-sm font-bold text-slate-200 truncate">
              <Gamepad2 className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{t.adminDashboardTitle}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.switchLangLabel}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>{t.switchLang}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-xs sm:text-sm font-semibold text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{t.logoutBtn}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-50">
            {t.adminDashboardTitle}
          </h1>
          <p className="text-sm text-slate-400">{t.adminDashboardSubtitle}</p>
        </div>

        {/* Core KPI Grid */}
        <section
          aria-label="Statistics"
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4"
        >
          <div className="rounded-xl bg-[#111722] border border-white/8 p-5 space-y-1.5">
            <p className="text-xs font-medium text-slate-400">{t.kpiTotalGames}</p>
            <p
              data-testid="kpi-total-games"
              className="text-2xl sm:text-3xl font-extrabold text-slate-50 tabular-nums font-mono"
            >
              {stats.totalGames}
            </p>
          </div>
          <div className="rounded-xl bg-[#111722] border border-white/8 p-5 space-y-1.5">
            <p className="text-xs font-medium text-slate-400">{t.kpiTotalPlays}</p>
            <p
              data-testid="kpi-total-plays"
              className="text-2xl sm:text-3xl font-extrabold text-amber-400 tabular-nums font-mono"
            >
              {stats.totalPlays}
            </p>
          </div>
          <div className="rounded-xl bg-[#111722] border border-white/8 p-5 space-y-1.5">
            <p className="text-xs font-medium text-slate-400">{t.kpiTotalLikes}</p>
            <p
              data-testid="kpi-total-likes"
              className="text-2xl sm:text-3xl font-extrabold text-rose-400 tabular-nums font-mono"
            >
              {stats.totalLikes}
            </p>
          </div>
          <div className="rounded-xl bg-[#111722] border border-white/8 p-5 space-y-1.5">
            <p className="text-xs font-medium text-slate-400">{t.kpiPublished}</p>
            <p
              data-testid="kpi-published-games"
              className="text-2xl sm:text-3xl font-extrabold text-emerald-400 tabular-nums font-mono"
            >
              {stats.publishedCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#111722] border border-white/8 p-5 space-y-1.5 col-span-2 md:col-span-1">
            <p className="text-xs font-medium text-slate-400">{t.kpiHidden}</p>
            <p
              data-testid="kpi-hidden-games"
              className="text-2xl sm:text-3xl font-extrabold text-slate-300 tabular-nums font-mono"
            >
              {stats.hiddenCount}
            </p>
          </div>
        </section>

        {/* Segmented Tabs */}
        <div
          role="tablist"
          className="flex items-center gap-2 border-b border-white/8 pb-3 max-w-full overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            data-testid="admin-tab-manage"
            aria-selected={activeTab === 'manage'}
            onClick={() => setActiveTab('manage')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'manage'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
            }`}
          >
            <Settings2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t.tabManageGames} ({games.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-add"
            aria-selected={activeTab === 'add'}
            onClick={() => setActiveTab('add')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'add'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
            }`}
          >
            <PlusCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.tabAddGame}</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-analytics"
            aria-selected={activeTab === 'analytics'}
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.tabAnalytics}</span>
          </button>

          <button
            type="button"
            role="tab"
            data-testid="admin-tab-ads"
            aria-selected={activeTab === 'ads'}
            onClick={() => setActiveTab('ads')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'ads'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.tabAdsSettings}</span>
          </button>
        </div>

        {/* Tab View */}
        {activeTab === 'add' ? (
          <AdminAddGameForm
            lang={lang}
            onGameCreated={(created: GameRecord) => {
              setGames((prev) => [...prev, created]);
              onCatalogUpdated();
            }}
          />
        ) : activeTab === 'ads' ? (
          <AdminAdsAndLinks lang={lang} games={games} onUpdated={onCatalogUpdated} />
        ) : activeTab === 'analytics' ? (
          <section data-testid="admin-analytics-view" className="space-y-6">
            {/* Deep Metrics Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-[#111722] border border-white/8 p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">{t.kpiStorageUsed}</p>
                  <p
                    data-testid="kpi-storage-used"
                    className="text-xl sm:text-2xl font-extrabold text-slate-50 tabular-nums font-mono"
                  >
                    {formatBytes(stats.totalStorageBytes, lang)}
                  </p>
                </div>
                <HardDrive className="w-6 h-6 text-amber-400 shrink-0" aria-hidden="true" />
              </div>

              <div className="rounded-xl bg-[#111722] border border-white/8 p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">{t.kpiAvgPlays}</p>
                  <p
                    data-testid="kpi-avg-plays"
                    className="text-xl sm:text-2xl font-extrabold text-slate-50 tabular-nums font-mono"
                  >
                    {stats.avgPlaysPerGame}
                  </p>
                </div>
                <TrendingUp className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
              </div>

              <div className="rounded-xl bg-[#111722] border border-white/8 p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">{t.kpiLikeRate}</p>
                  <p
                    data-testid="kpi-like-rate"
                    className="text-xl sm:text-2xl font-extrabold text-rose-400 tabular-nums font-mono"
                  >
                    {stats.likeRatePercent}%
                  </p>
                </div>
                <Heart className="w-6 h-6 text-rose-400 shrink-0" aria-hidden="true" />
              </div>
            </div>

            {games.length === 0 ? (
              <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
                {t.analyticsNoData}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Category Breakdown */}
                <div className="lg:col-span-6 rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-100">
                    {t.analyticsCategoryTitle}
                  </h2>
                  <div className="space-y-3.5">
                    {stats.categoryStats.map((cat) => (
                      <div key={cat.category} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs sm:text-sm">
                          <span className="font-semibold text-slate-200">
                            {getCategoryLabel(cat.category, lang)}
                          </span>
                          <span className="text-slate-400 tabular-nums">
                            {cat.count} · {formatPlayCount(cat.plays, lang)} ·{' '}
                            {formatLikeCount(cat.likes, lang)} ({cat.sharePercent}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#090C12] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${cat.sharePercent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Performing Games Leaderboard */}
                <div className="lg:col-span-6 rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4">
                  <h2 className="text-base sm:text-lg font-bold text-slate-100">
                    {t.analyticsTopGamesTitle}
                  </h2>
                  <div className="divide-y divide-white/8">
                    {stats.topGames.map((topGame, idx) => (
                      <div
                        key={`top-${topGame.id}`}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 text-xs font-mono font-bold text-amber-400 shrink-0 tabular-nums">
                            #{idx + 1}
                          </span>
                          <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                            <GameCover src={topGame.coverUrl} alt={topGame.title} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-100 truncate">
                              {topGame.title}
                            </p>
                            <p className="text-xs text-slate-400">
                              {getCategoryLabel(topGame.category, lang)} ·{' '}
                              {formatBytes(topGame.zipSizeBytes, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="text-end text-xs tabular-nums shrink-0 space-y-0.5">
                          <p className="font-semibold text-amber-300">
                            {formatPlayCount(topGame.playsCount, lang)}
                          </p>
                          <p className="text-rose-300">
                            {formatLikeCount(topGame.likesCount || 0, lang)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        ) : gamesLoading ? (
          <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
            {t.loading}
          </div>
        ) : (
          <AdminManageGames
            games={games}
            lang={lang}
            onGamesChanged={(nextGames) => {
              setGames(nextGames);
              onCatalogUpdated();
            }}
          />
        )}
      </main>
    </div>
  );
}
