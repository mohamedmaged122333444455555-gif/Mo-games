import { useEffect, useState } from 'react';
import {
  ChevronDown,
  Copyright,
  HelpCircle,
  Info,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Language, SiteSettings } from '../types/game.ts';
import {
  SITE_INFO_TABS,
  getSiteInfoCopy,
} from '../lib/siteInfoContent.ts';
import type { SiteInfoTab } from '../lib/siteInfoContent.ts';
import { UI_COPY } from '../lib/i18n.ts';

interface SiteInfoModalProps {
  open: boolean;
  activeTab: SiteInfoTab;
  lang: Language;
  siteSettings?: SiteSettings | null;
  onSelectTab: (tab: SiteInfoTab) => void;
  onClose: () => void;
}

const TAB_ICONS: Record<SiteInfoTab, typeof Info> = {
  about: Info,
  faq: HelpCircle,
  safety: ShieldCheck,
  privacy: Lock,
  copyright: Copyright,
};

export function SiteInfoModal({
  open,
  activeTab,
  lang,
  siteSettings,
  onSelectTab,
  onClose,
}: SiteInfoModalProps) {
  const t = UI_COPY[lang];
  const copy = getSiteInfoCopy(lang, siteSettings?.developerName);
  const [openFaqId, setOpenFaqId] = useState<string>('faq-free');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeBundle =
    activeTab === 'about'
      ? copy.about
      : activeTab === 'safety'
      ? copy.safety
      : activeTab === 'privacy'
      ? copy.privacy
      : activeTab === 'copyright'
      ? copy.copyright
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="site-info-modal"
      aria-label={copy.tabs[activeTab]}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-[#05080F]/85 backdrop-blur-md flex items-center justify-center p-4 animate-[fadeIn_160ms_ease-out]"
    >
      <div className="max-w-2xl w-full rounded-2xl bg-[#111722] border border-white/12 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {(() => {
              const Icon = TAB_ICONS[activeTab];
              return <Icon className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />;
            })()}
            <h2 className="text-base sm:text-lg font-extrabold text-slate-50 truncate">
              {activeTab === 'faq' ? copy.faqTitle : activeBundle?.heading}
            </h2>
          </div>

          <button
            type="button"
            data-testid="site-info-close-btn"
            onClick={onClose}
            aria-label={t.closeInfoModalBtn}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-slate-200 inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          role="tablist"
          aria-label={lang === 'ar' ? 'أقسام معلومات الموقع' : 'Site info sections'}
          className="px-4 sm:px-5 py-2.5 border-b border-white/8 bg-[#0B0F17] flex flex-wrap items-center gap-1.5"
        >
          {SITE_INFO_TABS.map((tab) => {
            const Icon = TAB_ICONS[tab];
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`site-info-tab-${tab}`}
                onClick={() => onSelectTab(tab)}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 min-h-[36px] sm:min-h-[38px] rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-[#111722] hover:bg-[#171F2E] text-slate-300 border border-white/8'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{copy.tabs[tab]}</span>
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {activeTab === 'faq' ? (
            <div data-testid="site-info-faq-panel" className="space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">{copy.faqIntro}</p>
              <div className="divide-y divide-white/8 border-t border-b border-white/8">
                {copy.faqs.map((item) => {
                  const isOpen = openFaqId === item.id;
                  return (
                    <div key={item.id} className="py-1">
                      <button
                        type="button"
                        data-testid={`faq-toggle-${item.id}`}
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenFaqId((prev) => (prev === item.id ? '' : item.id))
                        }
                        className="w-full py-3 min-h-[46px] flex items-center justify-between gap-3 text-start text-sm font-bold text-slate-100 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-amber-400 shrink-0 transition-transform duration-150 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <p className="pb-3.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
                          {item.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            activeBundle && (
              <div data-testid={`site-info-panel-${activeTab}`} className="space-y-5">
                <p className="text-sm text-slate-200 leading-relaxed font-medium">
                  {activeBundle.intro}
                </p>
                <div className="divide-y divide-white/8 border-t border-b border-white/8">
                  {activeBundle.points.map((pt, index) => (
                    <div key={`${activeTab}-${index}`} className="py-3.5 space-y-1">
                      <h3 className="text-sm font-bold text-amber-300">
                        {pt.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {pt.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-white/8 bg-[#0B0F17] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <p className="text-[11px] sm:text-xs text-slate-400 leading-relaxed">
            {t.footerCopy}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 min-h-[40px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-xs font-bold text-slate-100 shrink-0 self-end sm:self-auto cursor-pointer"
          >
            {t.closeInfoModalBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
