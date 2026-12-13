import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Heart,
  Phone,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, SiteSettings } from '../types/game.ts';
import { isSafeActionUrl } from '../types/game.ts';
import { recordTelegramClick } from '../lib/apiClient.ts';
import { UI_COPY } from '../lib/i18n.ts';

export type LaunchPopupStage = 'telegram' | 'support' | 'ready';

const DEFAULT_TELEGRAM_URL = 'https://t.me/gamesmohamed1';
const VODAFONE_CASH_NUMBER = '01018470828';
const DEVELOPER_FULL_NAME = 'Mohamed Maged Mohamed Fahmey';
const SUGGESTED_AMOUNTS = [5, 10, 20, 50, 100] as const;

interface StartupLaunchPopupsProps {
  stage: LaunchPopupStage;
  lang: Language;
  gameTitle: string;
  siteSettings?: SiteSettings | null;
  standaloneSupport?: boolean;
  onContinueFromTelegram: () => void;
  onFinishSupport: () => void;
}

export function TelegramLogo({ className = 'w-8 h-8 fill-white' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M21.94 4.66c.29-1.26-.46-1.76-1.29-1.45L2.46 10.22c-1.24.49-1.22 1.19-.22 1.5l4.65 1.45 10.8-6.81c.51-.31.98-.14.59.2L9.53 14.45l-.34 4.94c.5 0 .72-.23 1-.5l2.41-2.34 5.01 3.7c.92.51 1.58.25 1.81-.85L21.94 4.66z" />
    </svg>
  );
}

function VodafoneCashLogo() {
  return (
    <svg viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill="#E60000" />
      <path
        d="M21.5 9.5c-5.8 0-10.5 4.7-10.5 10.5 0 6.1 4.9 10.5 10.7 10.5 4.6 0 8.5-3.4 8.5-7.8 0-3.7-2.8-6.4-6.4-6.4-1.5 0-2.9.5-3.9 1.3.4-2.8 2.2-5 4.9-5.8l-1-2.3c-.7 0-1.5 0-2.3 0z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function StartupLaunchPopups({
  stage,
  lang,
  gameTitle,
  siteSettings,
  standaloneSupport = false,
  onContinueFromTelegram,
  onFinishSupport,
}: StartupLaunchPopupsProps) {
  const t = UI_COPY[lang];
  const [hasClickedTelegramLink, setHasClickedTelegramLink] = useState(false);
  const [countdown, setCountdown] = useState(5);
  const [selectedAmount, setSelectedAmount] = useState<number>(10);
  const [copiedType, setCopiedType] = useState<'number' | 'ussd' | null>(null);

  const telegramHref =
    siteSettings?.telegramUrl && isSafeActionUrl(siteSettings.telegramUrl)
      ? siteSettings.telegramUrl
      : DEFAULT_TELEGRAM_URL;

  const extraSupportHref =
    siteSettings?.supportUrl && isSafeActionUrl(siteSettings.supportUrl)
      ? siteSettings.supportUrl
      : '';

  // Reset state whenever Popup 1 opens for a fresh game launch (counter remains hidden until link clicked)
  useEffect(() => {
    if (stage !== 'telegram') return;
    setHasClickedTelegramLink(false);
    setCountdown(5);
  }, [stage]);

  // Run countdown ONLY after the user clicks the Telegram link
  useEffect(() => {
    if (stage !== 'telegram' || !hasClickedTelegramLink) return;
    setCountdown(5);
    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [stage, hasClickedTelegramLink]);

  useEffect(() => {
    setCopiedType(null);
  }, [stage]);

  useEffect(() => {
    if (!standaloneSupport || stage !== 'support') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFinishSupport();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [standaloneSupport, stage, onFinishSupport]);

  if (stage === 'ready') return null;

  const ussdCode = `*9*7*${VODAFONE_CASH_NUMBER}*${selectedAmount}#`;
  const dialerHref = `tel:${encodeURIComponent(ussdCode)}`;

  const handleCopy = async (text: string, type: 'number' | 'ussd') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      window.setTimeout(() => {
        setCopiedType((current) => (current === type ? null : current));
      }, 2000);
    } catch {
      const input = document.createElement('input');
      input.value = text;
      document.body.appendChild(input);
      input.select();
      try {
        document.execCommand('copy');
        setCopiedType(type);
        window.setTimeout(() => {
          setCopiedType((current) => (current === type ? null : current));
        }, 2000);
      } finally {
        document.body.removeChild(input);
      }
    }
  };

  if (stage === 'telegram') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        data-testid="popup-telegram"
        aria-label={lang === 'ar' ? 'انضم إلى مجتمعنا على تيليجرام' : 'Join our Telegram community'}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="fixed inset-0 z-50 bg-[#05080F]/85 backdrop-blur-md flex items-center justify-center p-4 animate-[fadeIn_200ms_ease-out]"
      >
        <div className="max-w-md w-full rounded-2xl bg-[#0E1522] border border-[#229ED9]/40 shadow-2xl shadow-[#229ED9]/10 overflow-hidden">
          <div className="bg-gradient-to-br from-[#229ED9] to-[#0077B5] px-6 py-6 text-center text-white space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mx-auto shadow-inner">
              <TelegramLogo />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-sky-100/90 truncate">{gameTitle}</p>
              <h2 className="text-xl font-extrabold leading-snug">
                {lang === 'ar'
                  ? 'انضم إلى مجتمعنا على تيليجرام ❤️'
                  : 'Join Our Telegram Community ❤️'}
              </h2>
            </div>
          </div>

          <div className="p-6 space-y-5 text-center">
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed font-medium">
              {lang === 'ar'
                ? 'كن أول من يعرف التحديثات والألعاب الجديدة، وساعدنا في تطوير المنصة!'
                : 'Be the first to get new updates, games, and community announcements!'}
            </p>

            <div className="space-y-3 pt-1">
              <a
                href={telegramHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="telegram-join-btn"
                onClick={() => {
                  setHasClickedTelegramLink(true);
                  void recordTelegramClick();
                }}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#229ED9] hover:bg-[#1B8EC5] active:scale-[0.99] text-white font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-[#229ED9]/20"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{lang === 'ar' ? 'انضم إلى تيليجرام' : 'Join Telegram'}</span>
              </a>

              {!hasClickedTelegramLink ? (
                <p
                  data-testid="telegram-click-prompt"
                  className="text-xs text-sky-300/90 font-medium py-2"
                >
                  {t.telegramClickHint}
                </p>
              ) : (
                <button
                  type="button"
                  data-testid="telegram-continue-btn"
                  disabled={countdown > 0}
                  onClick={onContinueFromTelegram}
                  className={`w-full min-h-[48px] px-5 py-3 rounded-xl font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-all ${
                    countdown > 0
                      ? 'bg-slate-800/80 border border-white/10 text-slate-300 cursor-not-allowed'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-lg shadow-amber-500/20'
                  }`}
                >
                  {countdown > 0 ? (
                    <span data-testid="telegram-countdown" className="tabular-nums">
                      {lang === 'ar'
                        ? `متابعة (${countdown} ثانية)`
                        : `Continue (${countdown}s)`}
                    </span>
                  ) : (
                    <span>{lang === 'ar' ? 'متابعة' : 'Continue'}</span>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="popup-support"
      aria-label={lang === 'ar' ? 'ادعم مطور اللعبة' : 'Support Developer'}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (standaloneSupport && e.target === e.currentTarget) {
          onFinishSupport();
        }
      }}
      className="fixed inset-0 z-50 bg-[#05080F]/85 backdrop-blur-md flex items-center justify-center p-4 animate-[fadeIn_200ms_ease-out]"
    >
      <div className="max-w-lg w-full rounded-2xl bg-[#0E1522] border border-[#E60000]/40 shadow-2xl shadow-[#E60000]/10 overflow-hidden max-h-[94vh] overflow-y-auto relative">
        {standaloneSupport && (
          <button
            type="button"
            onClick={onFinishSupport}
            aria-label={t.cancelBtn}
            className="absolute top-3 end-3 z-10 p-2 rounded-lg bg-black/30 hover:bg-black/50 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="bg-gradient-to-br from-[#E60000] to-[#A80000] px-6 py-5 text-center text-white space-y-2.5">
          <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center mx-auto">
            <VodafoneCashLogo />
          </div>
          <h2 className="text-xl font-extrabold">
            {lang === 'ar' ? 'ادعم مطور المنصة ❤️' : 'Support Developer ❤️'}
          </h2>
          <p className="text-xs sm:text-sm text-rose-100 leading-relaxed whitespace-pre-line">
            {siteSettings?.supportNote
              ? siteSettings.supportNote
              : lang === 'ar'
                ? 'دعمك يساعدنا على تطوير المنصة وإضافة ألعاب ومميزات جديدة.\nشكراً لكل من يدعمنا!'
                : 'Your support helps us build and add more HTML5 games and features.\nThank you!'}
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="rounded-xl bg-[#141C2B] border border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="text-slate-400">
                {lang === 'ar' ? 'المطور:' : 'Developer:'}
              </span>
              <span className="font-bold text-slate-100">{DEVELOPER_FULL_NAME}</span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/8">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#FF4D4D]">Vodafone Cash</p>
                <p
                  dir="ltr"
                  data-testid="vodafone-number"
                  className="text-base sm:text-lg font-mono font-bold text-slate-50 tracking-wide"
                >
                  {VODAFONE_CASH_NUMBER}
                </p>
              </div>
              <button
                type="button"
                data-testid="copy-number-btn"
                onClick={() => void handleCopy(VODAFONE_CASH_NUMBER, 'number')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg bg-[#1C263B] hover:bg-[#24314B] border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer shrink-0"
              >
                {copiedType === 'number' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-300">
                      {lang === 'ar' ? 'تم النسخ' : 'Copied'}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
                    <span>{lang === 'ar' ? 'نسخ الرقم' : 'Copy Number'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs sm:text-sm font-semibold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#FF4D4D] shrink-0" aria-hidden="true" />
              <span>
                {lang === 'ar' ? 'اختر مبلغ الدعم (جنيه مصري):' : 'Select Support Amount (EGP):'}
              </span>
            </p>
            <div className="grid grid-cols-5 gap-2">
              {SUGGESTED_AMOUNTS.map((amt) => {
                const active = selectedAmount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    data-testid={`support-amount-${amt}`}
                    aria-pressed={active}
                    onClick={() => setSelectedAmount(amt)}
                    className={`min-h-[44px] px-2 py-2 rounded-xl text-xs sm:text-sm font-bold tabular-nums transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#E60000] border-[#FF4D4D] text-white shadow-md shadow-[#E60000]/25'
                        : 'bg-[#141C2B] border-white/10 text-slate-300 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <span dir="ltr">{amt} EGP</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl bg-[#090D16] border border-[#E60000]/30 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-400">
                {lang === 'ar' ? 'كود التحويل السريع (USSD):' : 'Generated USSD Code:'}
              </p>
              <p
                dir="ltr"
                data-testid="generated-ussd-code"
                className="text-sm sm:text-base font-mono font-bold text-amber-300 truncate"
              >
                {ussdCode}
              </p>
            </div>
            <button
              type="button"
              data-testid="copy-ussd-btn"
              onClick={() => void handleCopy(ussdCode, 'ussd')}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg bg-[#1C263B] hover:bg-[#24314B] border border-white/10 text-xs font-semibold text-slate-100 cursor-pointer shrink-0"
            >
              {copiedType === 'ussd' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">
                    {lang === 'ar' ? 'تم النسخ' : 'Copied'}
                  </span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'نسخ الكود' : 'Copy USSD Code'}</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={extraSupportHref || dialerHref}
                target={extraSupportHref ? '_blank' : undefined}
                rel={extraSupportHref ? 'noopener noreferrer' : undefined}
                data-testid="support-developer-btn"
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#E60000] hover:bg-[#CC0000] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#E60000]/20"
              >
                <Heart className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
                <span>{lang === 'ar' ? 'ادعم المطور' : 'Support Developer'}</span>
              </a>

              <a
                href={dialerHref}
                data-testid="open-dialer-btn"
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#171F2E] hover:bg-[#1E293B] border border-[#E60000]/40 text-rose-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{lang === 'ar' ? 'فتح لوحة الاتصال' : 'Open Dialer'}</span>
              </a>
            </div>

            <button
              type="button"
              data-testid="support-skip-btn"
              onClick={onFinishSupport}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <SkipForward className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <span>
                {standaloneSupport
                  ? lang === 'ar'
                    ? 'إغلاق'
                    : 'Close'
                  : lang === 'ar'
                    ? 'تخطي ومتابعة التصفح'
                    : 'Skip & Continue'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
