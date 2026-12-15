import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Flag,
  Gamepad2,
  Globe,
  HardDrive,
  LogOut,
  Megaphone,
  PlusCircle,
  RotateCcw,
  Settings2,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { GAME_CATEGORIES } from '../types/game.ts';
import type {
  CategoryDefinition,
  DeveloperDefinition,
  GameRecord,
  GameReportRecord,
  Language,
  PublicUserProfile,
  SiteSettings,
} from '../types/game.ts';
import type { AdminAuthStatus, AdminGameRecord } from '../lib/apiClient.ts';
import {
  deleteAdminReport,
  fetchAdminAuthStatus,
  fetchAdminDevelopers,
  fetchAdminGames,
  fetchAdminReports,
  fetchSiteSettings,
  logoutAdmin,
  setOnAdminUnauthorized,
  updateAdminReportStatus,
} from '../lib/apiClient.ts';
import { computeAdminStats, computeCtrPercent } from '../lib/catalogLogic.ts';
import {
  computeGameDurationMetrics,
  formatDurationCompact,
  formatDurationRangeLabel,
  getDurationTierLabel,
} from '../lib/playDurationAlgorithm.ts';
import {
  formatBytes,
  formatDislikeCount,
  formatLikeCount,
  formatPlayCount,
  formatShortDate,
  getCategoryLabel,
  getReportReasonLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import { AdminAuthGate } from './AdminAuthGate.tsx';
import { AdminAddGameForm } from './AdminAddGameForm.tsx';
import { AdminManageGames } from './AdminManageGames.tsx';
import { AdminAdsAndLinks } from './AdminAdsAndLinks.tsx';
import { GameCover } from './GameCover.tsx';

interface AdminDashboardProps {
  lang: Language;
  categories?: CategoryDefinition[];
  accountUser?: PublicUserProfile | null;
  googleBusy?: boolean;
  onGoogleSignIn?: () => Promise<void>;
  onAccountAuthenticated?: (user: PublicUserProfile) => void;
  onLogoutAccount?: () => Promise<void>;
  onCategoriesChanged?: (nextCategories: CategoryDefinition[]) => void;
  onToggleLang: () => void;
  onBackHome: () => void;
  onCatalogUpdated: () => void;
}

export function AdminDashboard({
  lang,
  categories = [...GAME_CATEGORIES],
  accountUser,
  googleBusy = false,
  onGoogleSignIn,
  onAccountAuthenticated,
  onLogoutAccount,
  onCategoriesChanged,
  onToggleLang,
  onBackHome,
  onCatalogUpdated,
}: AdminDashboardProps) {
  const t = UI_COPY[lang];
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [games, setGames] = useState<AdminGameRecord[]>([]);
  const [developers, setDevelopers] = useState<DeveloperDefinition[]>([]);
  const [reports, setReports] = useState<GameReportRecord[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [gamesLoading, setGamesLoading] = useState(false);
  const [reportBusyId, setReportBusyId] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'manage' | 'add' | 'analytics' | 'reports' | 'ads'
  >('manage');

  const loadStatusAndGames = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthStatus(status);
      if (status.authenticated) {
        setGamesLoading(true);
        const [gameList, reportList, settingsObj, devList] = await Promise.all([
          fetchAdminGames(),
          fetchAdminReports().catch(() => [] as GameReportRecord[]),
          fetchSiteSettings().catch(() => null),
          fetchAdminDevelopers().catch(() => [] as DeveloperDefinition[]),
        ]);
        setGames(gameList);
        setReports(reportList);
        setDevelopers(devList);
        if (settingsObj) setSiteSettings(settingsObj);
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
  }, [loadStatusAndGames, accountUser?.id, accountUser?.role]);

  useEffect(() => {
    setOnAdminUnauthorized(() => {
      setGames([]);
      setReports([]);
      void loadStatusAndGames();
    });
    return () => setOnAdminUnauthorized(null);
  }, [loadStatusAndGames]);

  const stats = useMemo(
    () => computeAdminStats(games, reports, categories),
    [games, reports, categories]
  );

  const handleLogout = async () => {
    if (onLogoutAccount) {
      await onLogoutAccount();
    } else {
      await logoutAdmin();
    }
    setGames([]);
    setReports([]);
    await loadStatusAndGames();
  };

  const handleToggleReportStatus = async (report: GameReportRecord) => {
    setReportError(null);
    setReportBusyId(report.id);
    const nextStatus = report.status === 'open' ? 'resolved' : 'open';
    try {
      const updated = await updateAdminReportStatus(report.id, nextStatus);
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Report update failed');
    } finally {
      setReportBusyId(null);
    }
  };

  const handleDeleteReport = async (report: GameReportRecord) => {
    setReportError(null);
    setReportBusyId(report.id);
    try {
      await deleteAdminReport(report.id);
      setReports((prev) => prev.filter((r) => r.id !== report.id));
      setGames((prev) =>
        prev.map((g) =>
          g.id === report.gameId
            ? { ...g, reportsCount: Math.max(0, (g.reportsCount || 0) - 1) }
            : g
        )
      );
      onCatalogUpdated();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Report delete failed');
    } finally {
      setReportBusyId(null);
    }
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
        accountUser={accountUser}
        googleBusy={googleBusy}
        onToggleLang={onToggleLang}
        onBackHome={onBackHome}
        onGoogleSignIn={onGoogleSignIn}
        onAccountAuthenticated={onAccountAuthenticated}
        onLogoutAccount={onLogoutAccount}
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
            {accountUser && (
              <span
                data-testid="admin-signed-in-account"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111722] border border-amber-500/30 text-xs font-semibold text-amber-300"
              >
                <span dir="ltr">
                  {accountUser.username ? `@${accountUser.username}` : accountUser.email}
                </span>
              </span>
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-50">
            {t.adminDashboardTitle}
          </h1>
          <p className="text-sm text-slate-400">{t.adminDashboardSubtitle}</p>
        </div>

        {/* Core KPI Grid */}
        <section aria-label="Statistics" className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiTotalGames}</p>
              <p
                data-testid="kpi-total-games"
                className="text-2xl font-extrabold text-slate-50 tabular-nums font-mono"
              >
                {stats.totalGames}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiTotalImpressions}</p>
              <p
                data-testid="kpi-total-impressions"
                className="text-2xl font-extrabold text-sky-400 tabular-nums font-mono"
              >
                {stats.totalImpressions}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span>{t.kpiTotalPlays}</span>
              </p>
              <p
                data-testid="kpi-total-plays"
                className="text-2xl font-extrabold text-amber-400 tabular-nums font-mono"
              >
                {stats.totalPlays}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiCtr}</p>
              <p
                data-testid="kpi-overall-ctr"
                className="text-2xl font-extrabold text-cyan-400 tabular-nums font-mono"
              >
                {stats.overallCtrPercent}%
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1 col-span-2 sm:col-span-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiInteractionRate}</p>
              <div className="flex items-baseline justify-between gap-2">
                <p
                  data-testid="kpi-interaction-rate"
                  className="text-2xl font-extrabold text-emerald-400 tabular-nums font-mono"
                >
                  {stats.overallInteractionRatePercent}%
                </p>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {stats.totalInteractions} {t.kpiTotalInteractions}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <ThumbsUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{t.kpiTotalLikes}</span>
              </p>
              <p
                data-testid="kpi-total-likes"
                className="text-2xl font-extrabold text-emerald-400 tabular-nums font-mono"
              >
                {stats.totalLikes}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
                <ThumbsDown className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
                <span>{t.kpiTotalDislikes}</span>
              </p>
              <p
                data-testid="kpi-total-dislikes"
                className="text-2xl font-extrabold text-orange-400 tabular-nums font-mono"
              >
                {stats.totalDislikes}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiPublished}</p>
              <p
                data-testid="kpi-published-games"
                className="text-2xl font-extrabold text-emerald-400 tabular-nums font-mono"
              >
                {stats.publishedCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiHidden}</p>
              <p
                data-testid="kpi-hidden-games"
                className="text-2xl font-extrabold text-slate-300 tabular-nums font-mono"
              >
                {stats.hiddenCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 space-y-1 col-span-2 sm:col-span-1">
              <p className="text-xs font-medium text-slate-400">{t.kpiOpenReports}</p>
              <div className="flex items-baseline justify-between gap-2">
                <p
                  data-testid="kpi-open-reports"
                  className="text-2xl font-extrabold text-amber-300 tabular-nums font-mono"
                >
                  {stats.openReportsCount}
                </p>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  / {stats.totalReportsCount}
                </span>
              </div>
            </div>
          </div>

          {/* Play-Duration Algorithm KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-400">{t.kpiAvgPlayDuration}</p>
                <p
                  data-testid="kpi-avg-play-duration"
                  className="text-xl font-extrabold text-slate-50 tabular-nums"
                >
                  {formatDurationCompact(stats.avgPlayDurationSec, lang)}
                </p>
              </div>
              <Timer className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-400">
                  {t.kpiLongestPlayDuration}
                </p>
                <p
                  data-testid="kpi-longest-play-duration"
                  className="text-xl font-extrabold text-emerald-400 tabular-nums"
                >
                  {formatDurationCompact(stats.longestPlayDurationSec, lang)}
                </p>
              </div>
              <Clock className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl bg-[#111722] border border-amber-500/25 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-400">
                  {t.kpiSuggestedPlayRange}
                </p>
                <p
                  data-testid="kpi-suggested-play-range"
                  className="text-base sm:text-lg font-extrabold text-amber-300 tabular-nums truncate"
                >
                  {formatDurationRangeLabel(
                    stats.recommendedMinSec,
                    stats.recommendedMaxSec,
                    lang
                  )}
                </p>
                <p className="text-[11px] text-slate-400">
                  {getDurationTierLabel(stats.durationTier, lang)}
                </p>
              </div>
              <TrendingUp className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="rounded-xl bg-[#111722] border border-white/8 p-4 flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-medium text-slate-400">{t.kpiTotalSessions}</p>
                <p
                  data-testid="kpi-total-sessions"
                  className="text-xl font-extrabold text-slate-50 tabular-nums font-mono"
                >
                  {stats.totalPlaySessions}
                </p>
              </div>
              <Gamepad2 className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
            </div>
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
            data-testid="admin-tab-reports"
            aria-selected={activeTab === 'reports'}
            onClick={() => setActiveTab('reports')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-[#111722] text-slate-300 hover:text-white border border-white/8'
            }`}
          >
            <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {t.tabReports} ({reports.length})
            </span>
            {stats.openReportsCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums ${
                  activeTab === 'reports'
                    ? 'bg-slate-950/20 text-slate-950'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                }`}
              >
                {stats.openReportsCount}
              </span>
            )}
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
            categories={categories}
            developers={developers}
            defaultDeveloperName={siteSettings?.developerName}
            onCategoriesChanged={(nextCategories) => {
              onCategoriesChanged?.(nextCategories);
            }}
            onDevelopersChanged={(nextDevelopers) => {
              setDevelopers(nextDevelopers);
            }}
            onGameCreated={(created: GameRecord) => {
              setGames((prev) => [...prev, created]);
              void fetchAdminDevelopers().then(setDevelopers).catch(() => {});
              onCatalogUpdated();
            }}
          />
        ) : activeTab === 'ads' ? (
          <AdminAdsAndLinks lang={lang} games={games} onUpdated={onCatalogUpdated} />
        ) : activeTab === 'reports' ? (
          <section data-testid="admin-reports-view" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-bold text-slate-100">
                {t.reportsTitle}
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {t.kpiOpenReports}: {stats.openReportsCount} / {stats.totalReportsCount}
              </span>
            </div>

            {reportError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
              >
                {reportError}
              </div>
            )}

            {reports.length === 0 ? (
              <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
                {t.reportsEmpty}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#111722] border border-white/8 divide-y divide-white/8 overflow-hidden">
                {reports.map((report) => {
                  const isBusy = reportBusyId === report.id;
                  const isOpen = report.status === 'open';
                  return (
                    <div
                      key={report.id}
                      data-testid={`admin-report-row-${report.id}`}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-100 truncate">
                            {report.gameTitle}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                              isOpen
                                ? 'bg-amber-500/15 border border-amber-500/40 text-amber-300'
                                : 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                            }`}
                          >
                            {isOpen ? t.reportStatusOpen : t.reportStatusResolved}
                          </span>
                        </div>

                        <p className="text-xs font-semibold text-rose-300">
                          {getReportReasonLabel(report.reason, lang)}
                        </p>

                        {report.details && (
                          <p className="text-xs text-slate-300 whitespace-pre-line break-words">
                            {report.details}
                          </p>
                        )}

                        <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                          <span>
                            {report.deviceTarget === 'mobile'
                              ? t.deviceMobile
                              : t.deviceDesktop}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShortDate(report.createdAt, lang)}</span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          data-testid={`report-toggle-btn-${report.id}`}
                          disabled={isBusy}
                          onClick={() => void handleToggleReportStatus(report)}
                          className={`px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                            isOpen
                              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'
                              : 'bg-[#171F2E] hover:bg-[#1E293B] border-white/10 text-slate-200'
                          }`}
                        >
                          {isOpen ? (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isOpen ? t.reportMarkResolved : t.reportReopen}
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid={`report-delete-btn-${report.id}`}
                          disabled={isBusy}
                          onClick={() => void handleDeleteReport(report)}
                          className="px-3 py-1.5 min-h-[36px] rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.reportDelete}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === 'analytics' ? (
          <section data-testid="admin-analytics-view" className="space-y-6">
            {/* Deep Metrics Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                    className="text-xl sm:text-2xl font-extrabold text-emerald-400 tabular-nums font-mono"
                  >
                    {stats.likeRatePercent}%
                  </p>
                </div>
                <ThumbsUp className="w-6 h-6 text-emerald-400 shrink-0" aria-hidden="true" />
              </div>

              <div className="rounded-xl bg-[#111722] border border-white/8 p-5 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs text-slate-400">{t.kpiTotalDislikes}</p>
                  <p
                    data-testid="kpi-dislike-rate"
                    className="text-xl sm:text-2xl font-extrabold text-orange-400 tabular-nums font-mono"
                  >
                    {stats.dislikeRatePercent}%
                  </p>
                </div>
                <ThumbsDown className="w-6 h-6 text-orange-400 shrink-0" aria-hidden="true" />
              </div>
            </div>

            {games.length === 0 ? (
              <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
                {t.analyticsNoData}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Category Breakdown */}
                  <div className="lg:col-span-6 rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4">
                    <h2 className="text-base sm:text-lg font-bold text-slate-100">
                      {t.analyticsCategoryTitle}
                    </h2>
                    <div className="space-y-3.5">
                      {stats.categoryStats.map((cat) => (
                        <div key={cat.category} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
                            <span className="font-semibold text-slate-200">
                              {getCategoryLabel(cat.category, lang, categories)}
                            </span>
                            <span className="text-slate-400 tabular-nums truncate">
                              {cat.count} · {formatPlayCount(cat.plays, lang)} ·{' '}
                              {formatLikeCount(cat.likes, lang)} ·{' '}
                              {formatDislikeCount(cat.dislikes, lang)} ({cat.sharePercent}%)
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
                      {stats.topGames.map((topGame, idx) => {
                        const dm = computeGameDurationMetrics(topGame);
                        const ctr = computeCtrPercent(
                          topGame.playsCount,
                          topGame.impressionsCount || 0
                        );
                        return (
                          <div
                            key={`top-${topGame.id}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-6 text-xs font-mono font-bold text-amber-400 shrink-0 tabular-nums">
                                #{idx + 1}
                              </span>
                              <div className="w-10 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                                <GameCover src={topGame.coverUrl} alt={topGame.title} />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-100 truncate">
                                  {topGame.title}
                                </p>
                                <p className="text-xs text-slate-400 truncate">
                                  {getCategoryLabel(topGame.category, lang, categories)} ·{' '}
                                  {formatDurationCompact(dm.avgPlayDurationSec, lang)} ·{' '}
                                  {t.kpiCtr}: {ctr}%
                                </p>
                              </div>
                            </div>

                            <div className="text-end text-xs tabular-nums shrink-0 space-y-0.5">
                              <p className="font-semibold text-amber-300 inline-flex items-center justify-end gap-1">
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{topGame.playsCount}</span>
                                <span className="text-slate-500">
                                  / {topGame.impressionsCount || 0}
                                </span>
                              </p>
                              <p className="text-slate-300 flex items-center justify-end gap-2">
                                <span className="text-emerald-300 inline-flex items-center gap-0.5">
                                  <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                  {topGame.likesCount || 0}
                                </span>
                                <span className="text-orange-300 inline-flex items-center gap-0.5">
                                  <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                                  {topGame.dislikesCount || 0}
                                </span>
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Full Per-Game Stats: Impressions, Views, CTR, Engagement, Issues & Recommendation Algorithm */}
                <div
                  data-testid="analytics-duration-table"
                  className="rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4 overflow-x-auto"
                >
                  <h2 className="text-base sm:text-lg font-bold text-slate-100">
                    {t.analyticsDurationTitle}
                  </h2>

                  <table className="w-full text-start border-collapse min-w-[1040px]">
                    <thead>
                      <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                        <th className="py-2.5 px-2 text-start">{t.gameNameLabel}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiTotalImpressions}</th>
                        <th className="py-2.5 px-2 text-start">{t.viewsLabel}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiCtr}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiTotalInteractions}</th>
                        <th className="py-2.5 px-2 text-start">
                          {t.likeBtn} / {t.dislikeBtn}
                        </th>
                        <th className="py-2.5 px-2 text-start">{t.problemsLabel}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiTotalSessions}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiAvgPlayDuration}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiLongestPlayDuration}</th>
                        <th className="py-2.5 px-2 text-start">{t.kpiSuggestedPlayRange}</th>
                        <th className="py-2.5 px-2 text-start">{t.sortLabel}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-xs">
                      {stats.gameAnalytics.map((row) => {
                        const g = row.game;
                        const dm = row.durationMetrics;
                        return (
                          <tr
                            key={`alg-${g.id}`}
                            data-testid={`analytics-game-row-${g.id}`}
                            className="hover:bg-white/[0.02]"
                          >
                            <td className="py-3 px-2">
                              <div className="flex items-center gap-2.5 min-w-0 max-w-[200px]">
                                <div className="w-8 aspect-square rounded overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                                  <GameCover src={g.coverUrl} alt={g.title} />
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-100 truncate">{g.title}</p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {getCategoryLabel(g.category, lang, categories)}
                                    {g.status === 'hidden' ? ` · ${t.statusHidden}` : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-2 tabular-nums font-semibold text-sky-300">
                              {row.impressionsCount}
                            </td>
                            <td className="py-3 px-2 tabular-nums font-semibold text-amber-300">
                              <span className="inline-flex items-center gap-1">
                                <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                                <span>{row.playsCount}</span>
                              </span>
                            </td>
                            <td className="py-3 px-2 tabular-nums font-semibold text-cyan-300">
                              {row.ctrPercent}%
                            </td>
                            <td className="py-3 px-2 tabular-nums">
                              <span className="font-semibold text-emerald-300 block">
                                {row.interactionsCount}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {row.interactionRatePercent}%
                              </span>
                            </td>
                            <td className="py-3 px-2 tabular-nums">
                              <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                                <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                                {row.likesCount}
                              </span>{' '}
                              /{' '}
                              <span className="inline-flex items-center gap-1 text-orange-300 font-semibold">
                                <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                                {row.dislikesCount}
                              </span>
                            </td>
                            <td className="py-3 px-2 tabular-nums">
                              <span
                                className={`font-semibold ${
                                  row.openReportsCount > 0 ? 'text-rose-300' : 'text-slate-300'
                                }`}
                              >
                                {row.totalReportsCount}
                              </span>
                              {row.openReportsCount > 0 && (
                                <span className="block text-[10px] text-rose-400">
                                  {row.openReportsCount} {t.reportStatusOpen}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-2 tabular-nums text-slate-200">
                              {dm.playSessionsCount}
                            </td>
                            <td className="py-3 px-2 tabular-nums font-semibold text-slate-100">
                              {formatDurationCompact(dm.avgPlayDurationSec, lang)}
                            </td>
                            <td className="py-3 px-2 tabular-nums font-semibold text-emerald-300">
                              {formatDurationCompact(dm.longestPlayDurationSec, lang)}
                            </td>
                            <td className="py-3 px-2 tabular-nums">
                              <span className="block font-semibold text-amber-300">
                                {formatDurationRangeLabel(
                                  dm.recommendedMinSec,
                                  dm.recommendedMaxSec,
                                  lang
                                )}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {getDurationTierLabel(dm.tier, lang)}
                              </span>
                            </td>
                            <td className="py-3 px-2 tabular-nums">
                              <span
                                dir="ltr"
                                className={`inline-flex items-center px-2 py-0.5 rounded font-mono font-bold ${
                                  row.algorithmMultiplier >= 1
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-orange-500/15 text-orange-300'
                                }`}
                              >
                                ×{row.algorithmMultiplier.toFixed(2)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        ) : gamesLoading ? (
          <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
            {t.loading}
          </div>
        ) : (
          <AdminManageGames
            games={games}
            categories={categories}
            developers={developers}
            defaultDeveloperName={siteSettings?.developerName}
            lang={lang}
            onCategoriesChanged={(nextCategories) => {
              onCategoriesChanged?.(nextCategories);
            }}
            onDevelopersChanged={(nextDevelopers) => {
              setDevelopers(nextDevelopers);
            }}
            onGamesChanged={(nextGames) => {
              setGames(nextGames);
              const existingIds = new Set(nextGames.map((g) => g.id));
              setReports((prev) => prev.filter((r) => existingIds.has(r.gameId)));
              void fetchAdminDevelopers().then(setDevelopers).catch(() => {});
              onCatalogUpdated();
            }}
          />
        )}
      </main>
    </div>
  );
}
