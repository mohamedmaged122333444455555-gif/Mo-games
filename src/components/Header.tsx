import { Gamepad2, Heart } from 'lucide-react';
import type { Language, SiteSettings } from '../types/game.ts';
import { isSafeActionUrl } from '../types/game.ts';
import { recordTelegramClick } from '../lib/apiClient.ts';
import { UI_COPY } from '../lib/i18n.ts';
import { TelegramLogo } from './StartupLaunchPopups.tsx';

interface HeaderProps {
  lang: Language;
  siteSettings?: SiteSettings | null;
  onNavigate: (path: string) => void;
  onJumpSection: (sectionId: string) => void;
  onOpenSupport: () => void;
}

const DEFAULT_TELEGRAM_URL = 'https://t.me/gamesmohamed1';

export function Header({
  lang,
  siteSettings,
  onNavigate,
  onJumpSection,
  onOpenSupport,
}: HeaderProps) {
  const t = UI_COPY[lang];
  const telegramHref =
    siteSettings?.telegramUrl && isSafeActionUrl(siteSettings.telegramUrl)
      ? siteSettings.telegramUrl
      : DEFAULT_TELEGRAM_URL;

  return (
    <header className="sticky top-0 z-40 h-16 bg-[#090C12]/90 backdrop-blur-md border-b border-white/8">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-6">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="inline-flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md px-1"
        >
          <Gamepad2 className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
          <span>{t.brand}</span>
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label={lang === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'}
          className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-300"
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

        {/* Zone 3: Top Telegram + Support icons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] min-w-[40px] rounded-lg bg-[#229ED9]/15 hover:bg-[#229ED9]/25 border border-[#229ED9]/40 text-[#5CC2F2] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <TelegramLogo className="w-4 h-4 fill-current shrink-0" />
            <span className="hidden lg:inline">{t.navTelegram}</span>
          </a>

          <button
            type="button"
            data-testid="header-support-btn"
            aria-label={t.navSupport}
            title={t.navSupport}
            onClick={onOpenSupport}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[40px] min-w-[40px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Heart className="w-4 h-4 fill-rose-400 text-rose-400 shrink-0" aria-hidden="true" />
            <span className="hidden lg:inline">{t.navSupport}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
