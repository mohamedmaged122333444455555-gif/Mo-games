import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  Gamepad2,
  Heart,
  LogIn,
  LogOut,
  Play,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { GAME_CATEGORIES } from '../types/game.ts';
import type {
  CategoryDefinition,
  GameRecord,
  Language,
  PublicUserProfile,
  SiteSettings,
} from '../types/game.ts';
import { isSafeActionUrl } from '../types/game.ts';
import { filterPublicGames, resolveGameDeveloperName } from '../lib/catalogLogic.ts';
import { recordTelegramClick } from '../lib/apiClient.ts';
import { formatPlayCount, getCategoryLabel, UI_COPY } from '../lib/i18n.ts';
import { GameCover } from './GameCover.tsx';
import { TelegramLogo } from './StartupLaunchPopups.tsx';

interface HeaderProps {
  lang: Language;
  siteSettings?: SiteSettings | null;
  accountUser?: PublicUserProfile | null;
  games?: readonly GameRecord[];
  categories?: readonly CategoryDefinition[];
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  onNavigate: (path: string) => void;
  onJumpSection: (sectionId: string) => void;
  onOpenSupport: () => void;
  onOpenAuthModal?: (mode?: 'login' | 'register' | 'choose_username') => void;
  onLogout?: () => void;
  showInstallButton?: boolean;
  onOpenInstallModal?: () => void;
}

const DEFAULT_TELEGRAM_URL = 'https://t.me/gamesmohamed1';

export function Header({
  lang,
  siteSettings,
  accountUser,
  games = [],
  categories = GAME_CATEGORIES,
  searchQuery,
  onSearchQueryChange,
  onNavigate,
  onJumpSection,
  onOpenSupport,
  onOpenAuthModal,
  onLogout,
  showInstallButton = false,
  onOpenInstallModal,
}: HeaderProps) {
  const t = UI_COPY[lang];
  const [searchOpen, setSearchOpen] = useState(false);
  const [internalQuery, setInternalQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeQuery = searchQuery !== undefined ? searchQuery : internalQuery;
  const setActiveQuery = (val: string) => {
    if (onSearchQueryChange) {
      onSearchQueryChange(val);
    } else {
      setInternalQuery(val);
    }
  };

  useEffect(() => {
    if (!searchOpen) return;
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen]);

  const matchedGames = useMemo(() => {
    const q = activeQuery.trim();
    if (!q) return [];
    return filterPublicGames(games, { query: q }).slice(0, 6);
  }, [games, activeQuery]);

  const fallbackDev =
    siteSettings?.developerName || (lang === 'ar' ? 'محمد ماجد محمد فهمي' : 'Mohamed Maged');

  const telegramHref =
    siteSettings?.telegramUrl && isSafeActionUrl(siteSettings.telegramUrl)
      ? siteSettings.telegramUrl
      : DEFAULT_TELEGRAM_URL;

  return (
    <header className="sticky top-0 z-40 bg-[#090C12]/90 backdrop-blur-md border-b border-white/8">
      <div className="max-w-7xl mx-auto h-16 px-2.5 sm:px-6 lg:px-8 flex items-center justify-between gap-1.5 sm:gap-4">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-1.5 sm:gap-2 text-sm sm:text-lg font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md px-0.5 sm:px-1"
        >
          <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 shrink-0" aria-hidden="true" />
          <span>{t.brand}</span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'}
          className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium text-slate-300"
        >
          <button
            type="button"
            onClick={() => onJumpSection('top')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('suggested')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            {t.navSuggested}
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('recent')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            {t.navRecent}
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('popular')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            {t.navPopular}
          </button>
          <button
            type="button"
            onClick={() => onJumpSection('categories')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
          >
            {t.navCategories}
          </button>
        </nav>

        {/* Zone 3: Search + Account + Telegram + Support controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            data-testid="header-search-btn"
            aria-label={t.headerSearchOpenBtn}
            aria-expanded={searchOpen}
            title={t.headerSearchOpenBtn}
            onClick={() => setSearchOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] min-w-[36px] sm:min-w-[38px] rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              searchOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-[#111722] hover:bg-[#171F2E] border-white/10 text-slate-200'
            }`}
          >
            <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">{t.headerSearchOpenBtn}</span>
          </button>

          {showInstallButton && onOpenInstallModal && (
            <button
              type="button"
              data-testid="header-install-btn"
              aria-label={t.pwaInstallBtn}
              title={t.pwaInstallBtn}
              onClick={onOpenInstallModal}
              className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] min-w-[36px] sm:min-w-[38px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-amber-500/35 text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">{t.pwaInstallBtn}</span>
            </button>
          )}

          {accountUser ? (
            <div className="flex items-center gap-1 sm:gap-1.5">
              {accountUser.role === 'admin' && (
                <button
                  type="button"
                  data-testid="header-admin-btn"
                  onClick={() => onNavigate('/admin')}
                  className="inline-flex items-center gap-1 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.authOpenAdminBtn}</span>
                </button>
              )}
              <button
                type="button"
                data-testid="header-user-chip"
                onClick={() => {
                  if (!accountUser.username && accountUser.provider !== 'google') {
                    onOpenAuthModal?.('choose_username');
                  }
                }}
                title={
                  accountUser.username
                    ? `@${accountUser.username}`
                    : accountUser.displayName || accountUser.email
                }
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] max-w-[74px] sm:max-w-[130px] rounded-lg bg-[#111722] border border-white/10 text-xs font-semibold text-slate-100 truncate cursor-pointer"
              >
                {accountUser.photoUrl ? (
                  <img
                    src={accountUser.photoUrl}
                    alt={accountUser.displayName || accountUser.username}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 sm:w-5 sm:h-5 rounded-full shrink-0 object-cover"
                  />
                ) : (
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate" dir={accountUser.username ? 'ltr' : 'auto'}>
                  {accountUser.username
                    ? `@${accountUser.username}`
                    : accountUser.displayName || accountUser.email}
                </span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  data-testid="header-logout-btn"
                  aria-label={t.logoutBtn}
                  title={t.logoutBtn}
                  onClick={onLogout}
                  className="inline-flex items-center justify-center min-h-[36px] sm:min-h-[38px] min-w-[34px] sm:min-w-[38px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-slate-300 hover:text-rose-300 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          ) : (
            onOpenAuthModal && (
              <button
                type="button"
                data-testid="header-auth-btn"
                onClick={() => onOpenAuthModal('login')}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] sm:min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t.authSignInBtn}</span>
              </button>
            )
          )}

          <a
            href={telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="header-telegram-btn"
            aria-label={t.navTelegram}
            title={t.navTelegram}
            onClick={() => {
              void recordTelegramClick();
            }}
            className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] min-w-[34px] sm:min-w-[38px] rounded-lg bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/40 text-[#5CC2F2] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <TelegramLogo className="w-4 h-4 fill-current shrink-0" />
            <span className="hidden xl:inline">{t.navTelegram}</span>
          </a>

          <button
            type="button"
            data-testid="header-support-btn"
            aria-label={t.navSupport}
            title={t.navSupport}
            onClick={onOpenSupport}
            className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 min-h-[36px] sm:min-h-[38px] min-w-[34px] sm:min-w-[38px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Heart className="w-4 h-4 fill-rose-400 text-rose-400 shrink-0" aria-hidden="true" />
            <span className="hidden xl:inline">{t.navSupport}</span>
          </button>
        </div>
      </div>

      {/* Expandable Site-Wide Search Bar */}
      {searchOpen && (
        <div
          data-testid="header-search-bar"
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
                  ref={searchInputRef}
                  type="text"
                  inputMode="search"
                  dir="auto"
                  data-testid="header-search-input"
                  value={activeQuery}
                  onChange={(e) => setActiveQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && activeQuery.trim()) {
                      onJumpSection('categories');
                      setSearchOpen(false);
                    }
                  }}
                  placeholder={t.headerSearchPlaceholder}
                  aria-label={t.headerSearchOpenBtn}
                  className={`w-full min-h-[42px] rounded-lg bg-[#111722] border border-amber-500/35 focus:border-amber-500 focus:outline-none text-sm text-slate-100 placeholder:text-slate-500 ${
                    lang === 'ar' ? 'pr-10 pl-10' : 'pl-10 pr-10'
                  }`}
                />
                {activeQuery && (
                  <button
                    type="button"
                    data-testid="header-search-clear-btn"
                    onClick={() => setActiveQuery('')}
                    aria-label={t.clearSearch}
                    className={`absolute top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-100 cursor-pointer ${
                      lang === 'ar' ? 'left-2' : 'right-2'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {activeQuery.trim() && (
                <button
                  type="button"
                  data-testid="header-search-view-all-btn"
                  onClick={() => {
                    onJumpSection('categories');
                    setSearchOpen(false);
                  }}
                  className="px-3 py-2 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.headerSearchViewAll}
                </button>
              )}

              <button
                type="button"
                data-testid="header-search-close-btn"
                onClick={() => setSearchOpen(false)}
                aria-label={t.closePreview}
                className="p-2 min-h-[42px] min-w-[42px] rounded-lg bg-[#111722] hover:bg-[#171F2E] border border-white/10 text-slate-300 cursor-pointer shrink-0 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeQuery.trim() && (
              <div
                data-testid="header-search-results"
                className="rounded-xl bg-[#111722] border border-white/10 divide-y divide-white/8 max-h-[300px] overflow-y-auto"
              >
                {matchedGames.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-slate-400 text-center">
                    {t.headerSearchNoResults}
                  </p>
                ) : (
                  matchedGames.map((g) => (
                    <button
                      key={`hsearch-${g.id}`}
                      type="button"
                      data-testid={`header-search-result-${g.id}`}
                      onClick={() => {
                        setSearchOpen(false);
                        onNavigate(`/play/${g.id}`);
                      }}
                      className="w-full text-start px-3 py-2.5 hover:bg-[#171F2E] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <div className="w-10 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                        <GameCover src={g.coverUrl} alt={g.title} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                          {g.title}
                        </p>
                        <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 truncate">
                          <span>{getCategoryLabel(g.category, lang, categories)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">
                            {resolveGameDeveloperName(g, fallbackDev)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Eye className="w-3 h-3" aria-hidden="true" />
                            <span>{formatPlayCount(g.playsCount, lang)}</span>
                          </span>
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-[11px] font-bold shrink-0">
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
  );
}

