import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ImagePlus,
  Link2,
  Megaphone,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AdPlacement,
  GameAdRecord,
  GameRecord,
  Language,
  SiteSettings,
} from '../types/game.ts';
import {
  createAdminAd,
  deleteAdminAd,
  fetchAdminAds,
  fetchSiteSettings,
  updateAdminAd,
  updateAdminSiteSettings,
} from '../lib/apiClient.ts';
import { normalizeImageToSquare1x1 } from '../lib/imageCropper.ts';
import { formatBytes } from '../lib/i18n.ts';
import { GameCover } from './GameCover.tsx';

interface AdminAdsAndLinksProps {
  lang: Language;
  games: readonly GameRecord[];
  onUpdated: () => void;
}

export function AdminAdsAndLinks({
  lang,
  games,
  onUpdated,
}: AdminAdsAndLinksProps) {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [telegramUrl, setTelegramUrl] = useState('https://t.me/gamesmohamed1');
  const [supportUrl, setSupportUrl] = useState('');
  const [supportNote, setSupportNote] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  const [ads, setAds] = useState<GameAdRecord[]>([]);
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adTargetUrl, setAdTargetUrl] = useState('');
  const [adPlacement, setAdPlacement] = useState<AdPlacement>('player_overlay');
  const [adImageFile, setAdImageFile] = useState<File | null>(null);
  const [adImagePreview, setAdImagePreview] = useState<string | null>(null);
  const [creatingAd, setCreatingAd] = useState(false);
  const [busyAdId, setBusyAdId] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchSiteSettings(), fetchAdminAds()])
      .then(([loadedSettings, loadedAds]) => {
        setSettings(loadedSettings);
        setTelegramUrl(loadedSettings.telegramUrl || 'https://t.me/gamesmohamed1');
        setSupportUrl(loadedSettings.supportUrl || '');
        setSupportNote(loadedSettings.supportNote || '');
        setAds(loadedAds);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load settings');
      });
  }, []);

  useEffect(() => {
    return () => {
      if (adImagePreview) URL.revokeObjectURL(adImagePreview);
    };
  }, [adImagePreview]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    setSavingSettings(true);
    try {
      const updated = await updateAdminSiteSettings({
        telegramUrl: telegramUrl.trim(),
        supportUrl: supportUrl.trim(),
        supportNote: supportNote.trim(),
      });
      setSettings(updated);
      setStatusMsg(
        lang === 'ar'
          ? 'تم حفظ روابط تيليجرام والدعم بنجاح.'
          : 'Telegram and support links saved.'
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAdImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setAdImageFile(null);
      setAdImagePreview(null);
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError(
        lang === 'ar'
          ? 'حجم الصورة الأصلي كبير جدًا (الحد الأقصى 20 ميجابايت).'
          : 'Source image exceeds 20 MB limit.'
      );
      e.target.value = '';
      return;
    }
    try {
      const normalized = await normalizeImageToSquare1x1(file, 640);
      setAdImageFile(normalized.file);
      setAdImagePreview(normalized.previewUrl);
    } catch {
      setError(
        lang === 'ar'
          ? 'تعذّر قراءة صورة الإعلان. اختر صورة صالحة.'
          : 'Could not read ad image.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    if (!adTitle.trim() || !adTargetUrl.trim() || !adImageFile) {
      setError(
        lang === 'ar'
          ? 'أدخل عنوان الإعلان والرابط وارفع صورة 1:1.'
          : 'Ad title, target URL, and 1:1 image are required.'
      );
      return;
    }
    setCreatingAd(true);
    try {
      const formData = new FormData();
      formData.append('title', adTitle.trim());
      formData.append('description', adDesc.trim());
      formData.append('targetUrl', adTargetUrl.trim());
      formData.append('placement', adPlacement);
      formData.append('active', 'true');
      formData.append('adImage', adImageFile);

      const created = await createAdminAd(formData);
      setAds((prev) => [created, ...prev]);
      setAdTitle('');
      setAdDesc('');
      setAdTargetUrl('');
      setAdImageFile(null);
      setAdImagePreview(null);
      setStatusMsg(
        lang === 'ar' ? 'تمت إضافة الإعلان وتفعيله داخل الألعاب.' : 'In-game ad created.'
      );
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create ad');
    } finally {
      setCreatingAd(false);
    }
  };

  const handleToggleAd = async (ad: GameAdRecord) => {
    setError(null);
    setBusyAdId(ad.id);
    try {
      const updated = await updateAdminAd(ad.id, { active: !ad.active });
      setAds((prev) => prev.map((a) => (a.id === ad.id ? updated : a)));
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ad');
    } finally {
      setBusyAdId(null);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    setError(null);
    setBusyAdId(adId);
    try {
      await deleteAdminAd(adId);
      setAds((prev) => prev.filter((a) => a.id !== adId));
      onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete ad');
    } finally {
      setBusyAdId(null);
    }
  };

  return (
    <div data-testid="admin-ads-settings-view" className="space-y-6">
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Telegram & Support Links Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
            <Link2 className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'ar'
                ? 'إعدادات تيليجرام والدعم في أعلى الموقع'
                : 'Top Header Telegram & Support Settings'}
            </span>
          </h2>
          {settings && (
            <span className="text-xs text-sky-300 tabular-nums">
              {lang === 'ar'
                ? `نقرات تيليجرام: ${settings.telegramClicks}`
                : `Telegram clicks: ${settings.telegramClicks}`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-telegram-url"
              className="block text-sm font-semibold text-slate-200"
            >
              {lang === 'ar' ? 'رابط قناة/مجموعة تيليجرام' : 'Telegram Channel / Group URL'}
            </label>
            <input
              id="settings-telegram-url"
              type="url"
              dir="ltr"
              value={telegramUrl}
              onChange={(e) => setTelegramUrl(e.target.value)}
              placeholder="https://t.me/..."
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="settings-support-url"
              className="block text-sm font-semibold text-slate-200"
            >
              {lang === 'ar'
                ? 'رابط دعم إضافي (اختياري)'
                : 'External Support Link (Optional)'}
            </label>
            <input
              id="settings-support-url"
              type="url"
              dir="ltr"
              value={supportUrl}
              onChange={(e) => setSupportUrl(e.target.value)}
              placeholder="https://..."
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="settings-support-note"
            className="block text-sm font-semibold text-slate-200"
          >
            {lang === 'ar' ? 'رسالة نافذة الدعم (اختياري)' : 'Support Modal Message (Optional)'}
          </label>
          <input
            id="settings-support-note"
            type="text"
            maxLength={400}
            value={supportNote}
            onChange={(e) => setSupportNote(e.target.value)}
            placeholder={
              lang === 'ar'
                ? 'مثال: دعمك يساعدنا في إضافة ألعاب جديدة يوميًا'
                : 'Optional note shown in the Support modal'
            }
            className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            data-testid="save-settings-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {savingSettings
                ? lang === 'ar'
                  ? 'جارٍ الحفظ...'
                  : 'Saving...'
                : lang === 'ar'
                  ? 'حفظ الروابط'
                  : 'Save Links'}
            </span>
          </button>
        </div>
      </form>

      {/* Create In-Game Ad Form */}
      <form
        onSubmit={handleCreateAd}
        className="rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-6 space-y-4"
      >
        <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2 border-b border-white/8 pb-3">
          <Megaphone className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
          <span>
            {lang === 'ar'
              ? 'إضافة إعلان ألعاب يظهر داخل اللعب'
              : 'Create In-Game Ad'}
          </span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ad-title-input" className="block text-sm font-semibold text-slate-200">
              {lang === 'ar' ? 'عنوان الإعلان' : 'Ad Title'}
            </label>
            <input
              id="ad-title-input"
              type="text"
              required
              maxLength={120}
              value={adTitle}
              onChange={(e) => setAdTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: جرّب لعبة سباق النجوم الآن' : 'e.g. Play Star Racer'}
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ad-placement-select" className="block text-sm font-semibold text-slate-200">
              {lang === 'ar' ? 'مكان ظهور الإعلان داخل اللعبة' : 'Ad Placement'}
            </label>
            <select
              id="ad-placement-select"
              value={adPlacement}
              onChange={(e) => setAdPlacement(e.target.value as AdPlacement)}
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            >
              <option value="player_overlay">
                {lang === 'ar'
                  ? 'داخل نافذة اللعب (قابل للتخطي)'
                  : 'Inside Game Stage (Skippable Overlay)'}
              </option>
              <option value="player_banner">
                {lang === 'ar'
                  ? 'بانر أسفل شاشة اللعب مباشرة'
                  : 'Banner Below Game Viewport'}
              </option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="ad-target-url" className="block text-sm font-semibold text-slate-200">
              {lang === 'ar' ? 'رابط الوجهة (لعبة أو رابط خارجي)' : 'Target URL or Game Path'}
            </label>
            <input
              id="ad-target-url"
              type="text"
              required
              dir="ltr"
              value={adTargetUrl}
              onChange={(e) => setAdTargetUrl(e.target.value)}
              placeholder="/play/game_xxx or https://..."
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            />
          </div>

          {games.length > 0 && (
            <div className="space-y-1.5">
              <label htmlFor="ad-quick-game" className="block text-sm font-semibold text-slate-200">
                {lang === 'ar' ? 'أو اختر لعبة من الموقع للإعلان لها' : 'Or Pick a Hosted Game'}
              </label>
              <select
                id="ad-quick-game"
                value=""
                onChange={(e) => {
                  const chosen = games.find((g) => g.id === e.target.value);
                  if (chosen) {
                    setAdTargetUrl(`/play/${chosen.id}`);
                    if (!adTitle.trim()) setAdTitle(chosen.title);
                  }
                }}
                className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
              >
                <option value="">
                  {lang === 'ar' ? '-- اختر لعبة لتعبئة الرابط --' : '-- Choose a game --'}
                </option>
                {games.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
          <div className="space-y-1.5">
            <label htmlFor="ad-desc-input" className="block text-sm font-semibold text-slate-200">
              {lang === 'ar' ? 'وصف مختصر (اختياري)' : 'Short Description (Optional)'}
            </label>
            <input
              id="ad-desc-input"
              type="text"
              maxLength={300}
              value={adDesc}
              onChange={(e) => setAdDesc(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ad-image-input" className="block text-sm font-semibold text-slate-200">
              {lang === 'ar' ? 'صورة الإعلان (تُقص تلقائيًا 1:1)' : 'Ad Image (Auto 1:1 Square)'}
            </label>
            <label
              htmlFor="ad-image-input"
              className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 hover:border-amber-500/50 bg-[#090C12] px-4 py-2.5 min-h-[48px] cursor-pointer"
            >
              <input
                id="ad-image-input"
                type="file"
                accept="image/*"
                onChange={handleAdImageChange}
                className="sr-only"
              />
              {adImagePreview ? (
                <>
                  <div className="w-10 aspect-square rounded-lg overflow-hidden border border-amber-500/40 shrink-0">
                    <img src={adImagePreview} alt="Ad 1:1" className="w-full h-full object-cover" />
                  </div>
                  <span className="text-xs text-slate-200 truncate">
                    1:1 · {adImageFile ? formatBytes(adImageFile.size, lang) : ''}
                  </span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="text-xs text-slate-400">
                    {lang === 'ar' ? 'اختر أي صورة للإعلان' : 'Choose any image'}
                  </span>
                </>
              )}
            </label>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creatingAd}
            data-testid="create-ad-btn"
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm cursor-pointer"
          >
            <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {creatingAd
                ? lang === 'ar'
                  ? 'جارٍ الإضافة...'
                  : 'Adding...'
                : lang === 'ar'
                  ? 'إضافة الإعلان'
                  : 'Add In-Game Ad'}
            </span>
          </button>
        </div>
      </form>

      {/* Active & Paused Ads List */}
      <div className="rounded-2xl bg-[#111722] border border-white/8 divide-y divide-white/8 overflow-hidden">
        {ads.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">
            {lang === 'ar'
              ? 'لا توجد إعلانات مضافة بعد. أضف إعلانًا أعلاه ليظهر داخل الألعاب.'
              : 'No in-game ads configured yet.'}
          </p>
        ) : (
          ads.map((ad) => (
            <div
              key={ad.id}
              data-testid={`admin-ad-row-${ad.id}`}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                  <GameCover src={ad.imageUrl} alt={ad.title} />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <h3 className="text-sm font-bold text-slate-100 truncate">{ad.title}</h3>
                  <p className="text-xs text-slate-400 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>
                      {ad.placement === 'player_overlay'
                        ? lang === 'ar'
                          ? 'داخل نافذة اللعب'
                          : 'Overlay'
                        : lang === 'ar'
                          ? 'أسفل الشاشة'
                          : 'Banner'}
                    </span>
                    <span>·</span>
                    <span>
                      {lang === 'ar'
                        ? `${ad.impressions} ظهور · ${ad.clicks} نقرة`
                        : `${ad.impressions} views · ${ad.clicks} clicks`}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busyAdId === ad.id}
                  onClick={() => handleToggleAd(ad)}
                  className="px-3 py-1.5 min-h-[38px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {ad.active ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>{lang === 'ar' ? 'إيقاف' : 'Pause'}</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      <span>{lang === 'ar' ? 'تفعيل' : 'Activate'}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busyAdId === ad.id}
                  onClick={() => handleDeleteAd(ad.id)}
                  className="px-3 py-1.5 min-h-[38px] rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'ar' ? 'حذف' : 'Delete'}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
