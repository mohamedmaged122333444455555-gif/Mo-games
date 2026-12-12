import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileArchive,
  ImagePlus,
  Upload,
  X,
} from 'lucide-react';
import { GAME_CATEGORIES, GAME_LIMITS } from '../types/game.ts';
import type {
  DeviceCompatibility,
  GameCategory,
  GameOrientation,
  GameRecord,
  GameStatus,
  Language,
} from '../types/game.ts';
import type { PreviewResponse } from '../lib/apiClient.ts';
import { createAdminGame, previewZipPackage } from '../lib/apiClient.ts';
import { normalizeImageToSquare1x1 } from '../lib/imageCropper.ts';
import { formatBytes, UI_COPY } from '../lib/i18n.ts';

interface AdminAddGameFormProps {
  lang: Language;
  onGameCreated: (game: GameRecord) => void;
}

export function AdminAddGameForm({ lang, onGameCreated }: AdminAddGameFormProps) {
  const t = UI_COPY[lang];

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GameCategory>('action');
  const [status, setStatus] = useState<GameStatus>('published');
  const [orientation, setOrientation] = useState<GameOrientation>('responsive');
  const [deviceCompatibility, setDeviceCompatibility] =
    useState<DeviceCompatibility>('both');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);

  const [zipPreview, setZipPreview] = useState<PreviewResponse | null>(null);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [coverCropDims, setCoverCropDims] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setCoverFile(null);
      setCoverPreviewUrl(null);
      setCoverCropDims(null);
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
      setCoverFile(normalized.file);
      setCoverPreviewUrl(normalized.previewUrl);
      setCoverCropDims(
        `${normalized.originalWidth}×${normalized.originalHeight} → ${normalized.outputSize}×${normalized.outputSize} (1:1)`
      );
    } catch {
      setError(
        lang === 'ar'
          ? 'تعذّر قراءة الصورة. يرجى اختيار ملف صورة صالح.'
          : 'Could not read image file. Please choose a valid image.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleZipChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setZipPreview(null);
    const file = e.target.files?.[0] || null;
    if (!file) {
      setZipFile(null);
      return;
    }
    if (file.size > GAME_LIMITS.MAX_ZIP_SIZE_BYTES) {
      setError(
        lang === 'ar'
          ? 'حجم ملف اللعبة يتجاوز الحد الأقصى (50 ميجابايت).'
          : 'Game file exceeds the 50 MB size limit.'
      );
      e.target.value = '';
      return;
    }
    setZipFile(file);
    e.target.value = '';
  };

  const handlePreviewZip = async () => {
    if (!zipFile) {
      setError(
        lang === 'ar'
          ? 'اختر ملف اللعبة بصيغة ZIP أو HTML5 أولًا للمعاينة.'
          : 'Please select a ZIP or HTML5 file first to preview.'
      );
      return;
    }

    setError(null);
    setPreviewLoading(true);
    try {
      const preview = await previewZipPackage(zipFile);
      setZipPreview(preview);
      setPreviewModalOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!title.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال اسم اللعبة.' : 'Game title is required.');
      return;
    }
    if (!coverFile) {
      setError(lang === 'ar' ? 'يرجى اختيار صورة غلاف للعبة.' : 'Cover image is required.');
      return;
    }
    if (!zipFile && !zipPreview) {
      setError(
        lang === 'ar'
          ? 'يرجى اختيار ملف اللعبة بصيغة ZIP.'
          : 'HTML5 game ZIP archive is required.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('status', status);
      formData.append('orientation', orientation);
      formData.append('deviceCompatibility', deviceCompatibility);
      formData.append('coverImage', coverFile);

      if (zipPreview) {
        formData.append('previewId', zipPreview.previewId);
        formData.append('entryHtmlPath', zipPreview.entryHtmlPath);
        formData.append('zipFileName', zipPreview.zipFileName);
        formData.append('zipSizeBytes', String(zipPreview.zipSizeBytes));
        formData.append('fileCount', String(zipPreview.fileCount));
      } else if (zipFile) {
        formData.append('gameZip', zipFile);
      }

      const created = await createAdminGame(formData);
      onGameCreated(created);
      setTitle('');
      setDescription('');
      setCategory('action');
      setStatus('published');
      setOrientation('responsive');
      setDeviceCompatibility('both');
      setCoverFile(null);
      setCoverPreviewUrl(null);
      setCoverCropDims(null);
      setZipFile(null);
      setZipPreview(null);
      setSuccessMsg(
        lang === 'ar'
          ? `تم نشر اللعبة "${created.title}" بنجاح وظهرت في الموقع.`
          : `Game "${created.title}" published successfully.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish game');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#111722] border border-white/8 p-5 sm:p-7">
      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Metadata fields */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <label
                htmlFor="add-game-title"
                className="block text-sm font-semibold text-slate-200"
              >
                {t.gameNameLabel}
              </label>
              <input
                id="add-game-title"
                type="text"
                maxLength={GAME_LIMITS.MAX_TITLE_LENGTH}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.gameNamePlaceholder}
                required
                className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="add-game-category"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.gameCategoryLabel}
                </label>
                <select
                  id="add-game-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GameCategory)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  {GAME_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {lang === 'ar' ? cat.labelAr : cat.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="add-game-status"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.initialStatusLabel}
                </label>
                <select
                  id="add-game-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as GameStatus)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  <option value="published">{t.statusPublished}</option>
                  <option value="hidden">{t.statusHidden}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="add-game-orientation"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.orientationLabel}
                </label>
                <select
                  id="add-game-orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as GameOrientation)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  <option value="responsive">{t.orientationResponsive}</option>
                  <option value="landscape">{t.orientationLandscape}</option>
                  <option value="portrait">{t.orientationPortrait}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="add-game-device"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.deviceCompatLabel}
                </label>
                <select
                  id="add-game-device"
                  value={deviceCompatibility}
                  onChange={(e) =>
                    setDeviceCompatibility(e.target.value as DeviceCompatibility)
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  <option value="both">{t.deviceCompatBoth}</option>
                  <option value="mobile">{t.deviceCompatMobile}</option>
                  <option value="desktop">{t.deviceCompatDesktop}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="add-game-description"
                className="block text-sm font-semibold text-slate-200"
              >
                {t.gameDescLabel}
              </label>
              <textarea
                id="add-game-description"
                rows={4}
                maxLength={GAME_LIMITS.MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.gameDescPlaceholder}
                className="w-full p-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 resize-y"
              />
            </div>
          </div>

          {/* File uploads */}
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <label
                htmlFor="add-game-cover"
                className="block text-sm font-semibold text-slate-200"
              >
                {t.coverUploadLabel}
              </label>
              <label
                htmlFor="add-game-cover"
                className="block rounded-xl border border-dashed border-white/15 hover:border-amber-500/50 bg-[#090C12] p-4 transition-colors cursor-pointer"
              >
                <input
                  id="add-game-cover"
                  type="file"
                  accept="image/*"
                  onChange={handleCoverChange}
                  className="sr-only"
                />
                {coverPreviewUrl ? (
                  <div className="flex items-center gap-3">
                    <div className="w-16 aspect-square rounded-lg border border-amber-500/40 overflow-hidden shrink-0">
                      <img
                        src={coverPreviewUrl}
                        alt={title || 'Cover 1:1 preview'}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 text-xs space-y-1">
                      <p className="font-semibold text-slate-100 truncate">
                        {coverFile?.name}
                      </p>
                      <p className="text-slate-400 tabular-nums">
                        {coverCropDims || '1:1'} · {coverFile ? formatBytes(coverFile.size, lang) : ''}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-slate-400">
                    <ImagePlus className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="text-xs sm:text-sm">{t.coverUploadHint}</span>
                  </div>
                )}
              </label>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="add-game-zip"
                className="block text-sm font-semibold text-slate-200"
              >
                {t.zipUploadLabel}
              </label>
              <label
                htmlFor="add-game-zip"
                className="block rounded-xl border border-dashed border-white/15 hover:border-amber-500/50 bg-[#090C12] p-4 transition-colors cursor-pointer"
              >
                <input
                  id="add-game-zip"
                  type="file"
                  accept=".zip,.html,.htm,application/zip,application/x-zip-compressed,text/html"
                  onChange={handleZipChange}
                  className="sr-only"
                />
                <div className="flex items-start gap-3">
                  <FileArchive
                    className="w-5 h-5 text-amber-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs sm:text-sm font-medium text-slate-200 truncate">
                      {zipFile ? zipFile.name : t.zipUploadHint}
                    </p>
                    {zipFile && (
                      <p className="text-xs text-slate-400 tabular-nums">
                        {formatBytes(zipFile.size, lang)}
                      </p>
                    )}
                  </div>
                </div>
              </label>

              {zipPreview && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between gap-2">
                  <span>
                    {t.zipVerifiedPrefix}{' '}
                    <strong className="tabular-nums">
                      {zipPreview.fileCount} {t.filesUnit}
                    </strong>{' '}
                    ({zipPreview.entryHtmlPath})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewModalOpen(true)}
                    className="underline font-semibold text-emerald-300 cursor-pointer whitespace-nowrap"
                  >
                    {t.previewBtn}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-white/8">
          <button
            type="button"
            onClick={handlePreviewZip}
            disabled={previewLoading || submitting || !zipFile}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] disabled:opacity-50 border border-white/10 text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>{previewLoading ? t.previewingBtn : t.previewBeforePublishBtn}</span>
          </button>

          <button
            type="submit"
            disabled={submitting || previewLoading}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitting ? t.publishingBtn : t.publishGameBtn}</span>
          </button>
        </div>
      </form>

      {/* Pre-Publish Preview Modal */}
      {previewModalOpen && zipPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.previewModalTitle}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-5xl w-full rounded-2xl bg-[#111722] border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-100">
                  {t.previewModalTitle}
                </h3>
                <p className="text-xs text-slate-400">
                  {zipPreview.zipFileName} · {zipPreview.entryHtmlPath}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModalOpen(false)}
                aria-label={t.closePreview}
                className="p-2 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black w-full h-[65vh] min-h-[420px]">
              <iframe
                title={t.previewModalTitle}
                src={zipPreview.previewUrl}
                sandbox="allow-scripts allow-pointer-lock allow-forms"
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
