import { useEffect, useState } from 'react';
import {
  Download,
  Gamepad2,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import type { Language } from '../types/game.ts';
import { UI_COPY } from '../lib/i18n.ts';
import { useOnlineStatus } from '../lib/pwaInstall.ts';

const APP_ICON_SRC = '/src/assets/images/mo_games_app_icon_1797338975140.jpg';
const INSTALL_BANNER_SRC =
  '/src/assets/images/mo_games_install_banner_1797338975779.jpg';

interface PWAInstallStorefrontBannerProps {
  lang: Language;
  isInstallable: boolean;
  onInstallOrOpenGuide: () => void;
  onOpenDetails: () => void;
  onDismiss: () => void;
}

export function PWAInstallStorefrontBanner({
  lang,
  isInstallable,
  onInstallOrOpenGuide,
  onOpenDetails,
  onDismiss,
}: PWAInstallStorefrontBannerProps) {
  const t = UI_COPY[lang];
  const [iconFailed, setIconFailed] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);

  return (
    <section
      data-testid="pwa-install-card"
      aria-label={t.pwaInstallCardTitle}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-6"
    >
      <div className="relative rounded-2xl bg-[#111722] border border-white/10 overflow-hidden p-4 sm:p-5">
        <button
          type="button"
          data-testid="pwa-install-dismiss-btn"
          onClick={onDismiss}
          aria-label={t.pwaInstallDismissBtn}
          title={t.pwaInstallDismissBtn}
          className="absolute top-3 end-3 z-10 min-h-[44px] min-w-[44px] rounded-xl bg-[#090C12]/80 hover:bg-[#171F2E] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
          {/* App Icon + Message Content */}
          <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 flex-1 min-w-0 pe-12 lg:pe-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-amber-500/35 bg-[#090C12] shrink-0">
              {!iconFailed ? (
                <img
                  src={APP_ICON_SRC}
                  alt={t.brand}
                  referrerPolicy="no-referrer"
                  onError={() => setIconFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#161F30] to-[#090C12] flex items-center justify-center">
                  <Gamepad2 className="w-8 h-8 text-amber-400" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-50 leading-snug text-balance">
                {t.pwaInstallCardTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                {t.pwaInstallCardDesc}
              </p>
              <p className="text-[11px] sm:text-xs text-amber-300/90 font-medium">
                {t.pwaInstallCardHighlights}
              </p>
            </div>
          </div>

          {/* Editorial App Showcase Thumbnail + Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 lg:pe-12">
            <button
              type="button"
              onClick={onOpenDetails}
              aria-label={t.pwaInstallGuideBtn}
              className="hidden md:block w-36 aspect-video rounded-xl overflow-hidden border border-white/10 bg-[#090C12] shrink-0 cursor-pointer hover:border-amber-400/50 transition-colors"
            >
              {!bannerFailed ? (
                <img
                  src={INSTALL_BANNER_SRC}
                  alt={t.pwaInstallModalTitle}
                  referrerPolicy="no-referrer"
                  onError={() => setBannerFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#161F30] to-[#090C12] flex items-center justify-center">
                  <Smartphone className="w-6 h-6 text-amber-400" aria-hidden="true" />
                </div>
              )}
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="pwa-install-primary-btn"
                onClick={onInstallOrOpenGuide}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isInstallable ? t.pwaInstallNowBtn : t.pwaInstallBtn}
                </span>
              </button>

              <button
                type="button"
                data-testid="pwa-install-details-btn"
                onClick={onOpenDetails}
                className="inline-flex items-center justify-center px-4 py-2.5 min-h-[44px] rounded-xl bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-200 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.pwaInstallGuideBtn}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface PWAInstallDialogProps {
  open: boolean;
  lang: Language;
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onClose: () => void;
}

export function PWAInstallDialog({
  open,
  lang,
  isInstallable,
  isIOS,
  onInstall,
  onClose,
}: PWAInstallDialogProps) {
  const t = UI_COPY[lang];
  const [bannerFailed, setBannerFailed] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleNativeInstall = async () => {
    setInstalling(true);
    try {
      const accepted = await onInstall();
      if (accepted) {
        onClose();
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="pwa-install-dialog"
      aria-label={t.pwaInstallModalTitle}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#05080F]/85 backdrop-blur-md flex items-center justify-center p-4 animate-[fadeIn_160ms_ease-out]"
    >
      <div className="max-w-lg w-full rounded-2xl bg-[#111722] border border-white/12 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto relative">
        <button
          type="button"
          data-testid="pwa-dialog-close-btn"
          onClick={onClose}
          aria-label={t.pwaInstallCloseBtn}
          className="absolute top-3 end-3 z-20 min-h-[44px] min-w-[44px] rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 text-white inline-flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Showcase Banner Image with Scrim */}
        <div className="relative aspect-[16/9] w-full bg-[#090C12] overflow-hidden">
          {!bannerFailed ? (
            <img
              src={INSTALL_BANNER_SRC}
              alt={t.pwaInstallModalTitle}
              referrerPolicy="no-referrer"
              onError={() => setBannerFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#171F2E] to-[#090C12] flex items-center justify-center">
              <Smartphone className="w-14 h-14 text-amber-400/70" aria-hidden="true" />
            </div>
          )}
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#111722] via-[#111722]/35 to-transparent pointer-events-none"
            aria-hidden="true"
          />
          <div className="absolute bottom-3 start-4 end-4 flex items-center gap-3">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl overflow-hidden border border-amber-400/45 bg-[#090C12] shrink-0 shadow-lg">
              {!iconFailed ? (
                <img
                  src={APP_ICON_SRC}
                  alt={t.brand}
                  referrerPolicy="no-referrer"
                  onError={() => setIconFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Gamepad2 className="w-7 h-7 text-amber-400" aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-300">{t.brand}</p>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-50 leading-snug text-balance">
                {t.pwaInstallModalTitle}
              </h2>
            </div>
          </div>
        </div>

        {/* Content & Install Actions */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <p className="text-sm text-slate-200 leading-relaxed">
              {t.pwaInstallModalSubtitle}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t.pwaInstallCardHighlights}
            </p>
          </div>

          {isInstallable ? (
            <button
              type="button"
              data-testid="pwa-dialog-native-install-btn"
              disabled={installing}
              onClick={() => void handleNativeInstall()}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.pwaInstallModalNativeBtn}</span>
            </button>
          ) : isIOS ? (
            <div
              data-testid="pwa-ios-instructions"
              className="rounded-xl bg-[#090C12] border border-white/10 p-4 space-y-2.5"
            >
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <Share className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.pwaInstallModalIosTitle}</span>
              </h3>
              <ol className="space-y-1.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
                <li>{t.pwaInstallModalIosStep1}</li>
                <li>{t.pwaInstallModalIosStep2}</li>
                <li>{t.pwaInstallModalIosStep3}</li>
              </ol>
            </div>
          ) : (
            <div
              data-testid="pwa-browser-instructions"
              className="rounded-xl bg-[#090C12] border border-white/10 p-4 space-y-2.5"
            >
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.pwaInstallModalBrowserTitle}</span>
              </h3>
              <ol className="space-y-1.5 text-xs sm:text-sm text-slate-200 leading-relaxed">
                <li>{t.pwaInstallModalBrowserStep1}</li>
                <li>{t.pwaInstallModalBrowserStep2}</li>
                <li>{t.pwaInstallModalBrowserStep3}</li>
              </ol>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
          >
            {t.pwaInstallCloseBtn}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  const t = UI_COPY[lang];

  if (isOnline) return null;

  return (
    <div
      data-testid="pwa-offline-indicator"
      role="status"
      className="fixed bottom-4 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{t.pwaOfflineBanner}</span>
    </div>
  );
}
