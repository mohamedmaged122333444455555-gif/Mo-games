import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileArchive,
  FolderPlus,
  ImagePlus,
  Link2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GAME_CATEGORIES,
  GAME_LIMITS,
  isSafeExternalGameUrl,
} from '../types/game.ts';
import type {
  CategoryDefinition,
  DeviceCompatibility,
  GameCategory,
  GameOrientation,
  GameRecord,
  GameSourceType,
  GameStatus,
  Language,
} from '../types/game.ts';
import type { PreviewResponse } from '../lib/apiClient.ts';
import {
  createAdminCategory,
  createAdminGame,
  deleteAdminCategory,
  previewZipPackage,
} from '../lib/apiClient.ts';
import { normalizeImageToSquare1x1 } from '../lib/imageCropper.ts';
import { formatBytes, UI_COPY } from '../lib/i18n.ts';

interface AdminAddGameFormProps {
  lang: Language;
  categories?: readonly CategoryDefinition[];
  onCategoriesChanged?: (nextCategories: CategoryDefinition[]) => void;
  onGameCreated: (game: GameRecord) => void;
}

export function AdminAddGameForm({
  lang,
  categories = GAME_CATEGORIES,
  onCategoriesChanged,
  onGameCreated,
}: AdminAddGameFormProps) {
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

  const [sourceType, setSourceType] = useState<GameSourceType>('zip');
  const [gameUrl, setGameUrl] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);

  const [zipPreview, setZipPreview] = useState<PreviewResponse | null>(null);
  const [urlPreviewActive, setUrlPreviewActive] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [coverCropDims, setCoverCropDims] = useState<string | null>(null);

  // Inline custom category creation state
  const [newCategoryOpen, setNewCategoryOpen] = useState(false);
  const [newCategoryAr, setNewCategoryAr] = useState('');
  const [newCategoryEn, setNewCategoryEn] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);

  const customCategories = categories.filter((c) => c.isCustom);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) URL.revokeObjectURL(coverPreviewUrl);
    };
  }, [coverPreviewUrl]);

  useEffect(() => {
    if (!previewModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewModalOpen]);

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

  const handleCreateCategory = async () => {
    setError(null);
    setSuccessMsg(null);
    const labelAr = newCategoryAr.trim();
    const labelEn = newCategoryEn.trim();
    if (!labelAr) {
      setError(
        lang === 'ar'
          ? 'يرجى كتابة اسم القائمة الجديدة.'
          : 'Please enter the new category name.'
      );
      return;
    }
    setCreatingCategory(true);
    try {
      const result = await createAdminCategory({ labelAr, labelEn });
      onCategoriesChanged?.(result.categories);
      setCategory(result.category.id);
      setNewCategoryAr('');
      setNewCategoryEn('');
      setNewCategoryOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create category'
      );
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    setError(null);
    setDeletingCategoryId(id);
    try {
      const result = await deleteAdminCategory(id);
      onCategoriesChanged?.(result.categories);
      if (category === id) {
        setCategory('action');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to delete category'
      );
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const handlePreview = async () => {
    setError(null);
    if (sourceType === 'url') {
      const trimmedUrl = gameUrl.trim();
      if (!isSafeExternalGameUrl(trimmedUrl)) {
        setError(
          lang === 'ar'
            ? 'يرجى إدخال رابط موقع لعبة صالح يبدأ بـ https:// أو http://'
            : 'Please enter a valid http:// or https:// website URL first.'
        );
        return;
      }
      setUrlPreviewActive(true);
      setPreviewModalOpen(true);
      return;
    }

    if (!zipFile) {
      setError(
        lang === 'ar'
          ? 'اختر ملف اللعبة بصيغة ZIP أو HTML5 أولًا للمعاينة.'
          : 'Please select a ZIP or HTML5 file first to preview.'
      );
      return;
    }

    setPreviewLoading(true);
    try {
      const preview = await previewZipPackage(zipFile);
      setUrlPreviewActive(false);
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

    if (sourceType === 'url') {
      if (!isSafeExternalGameUrl(gameUrl.trim())) {
        setError(
          lang === 'ar'
            ? 'يرجى إدخال رابط موقع لعبة صالح يبدأ بـ https:// أو http://'
            : 'Please enter a valid http:// or https:// game website URL.'
        );
        return;
      }
    } else if (!zipFile && !zipPreview) {
      setError(
        lang === 'ar'
          ? 'يرجى اختيار ملف اللعبة بصيغة ZIP أو HTML5.'
          : 'HTML5 game ZIP or HTML file is required.'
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
      formData.append('sourceType', sourceType);
      formData.append('coverImage', coverFile);

      if (sourceType === 'url') {
        formData.append('gameUrl', gameUrl.trim());
      } else if (zipPreview) {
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
      setStatus('published');
      setOrientation('responsive');
      setDeviceCompatibility('both');
      setCoverFile(null);
      setCoverPreviewUrl(null);
      setCoverCropDims(null);
      setZipFile(null);
      setZipPreview(null);
      setGameUrl('');
      setUrlPreviewActive(false);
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

  const canPreview =
    sourceType === 'url' ? isSafeExternalGameUrl(gameUrl.trim()) : Boolean(zipFile);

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
            data-testid="add-game-success-banner"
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
                dir="auto"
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
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="add-game-category"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.gameCategoryLabel}
                  </label>
                  <button
                    type="button"
                    data-testid="toggle-new-category-btn"
                    onClick={() => setNewCategoryOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-300 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.newCategoryBtn}</span>
                  </button>
                </div>
                <select
                  id="add-game-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as GameCategory)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  {categories.map((cat) => (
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

            {/* Inline New Custom Category Panel */}
            {newCategoryOpen && (
              <div
                data-testid="new-category-panel"
                className="rounded-xl bg-[#090C12] border border-amber-500/30 p-3.5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="new-category-ar"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      {t.newCategoryArLabel}
                    </label>
                    <input
                      id="new-category-ar"
                      type="text"
                      dir="auto"
                      maxLength={GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH}
                      value={newCategoryAr}
                      onChange={(e) => setNewCategoryAr(e.target.value)}
                      placeholder={t.newCategoryArPlaceholder}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#111722] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="new-category-en"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      {t.newCategoryEnLabel}
                    </label>
                    <input
                      id="new-category-en"
                      type="text"
                      dir="ltr"
                      maxLength={GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH}
                      value={newCategoryEn}
                      onChange={(e) => setNewCategoryEn(e.target.value)}
                      placeholder={t.newCategoryEnPlaceholder}
                      className="w-full min-h-[40px] px-3 rounded-lg bg-[#111722] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCategoryOpen(false)}
                    className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="button"
                    data-testid="create-category-submit-btn"
                    disabled={creatingCategory}
                    onClick={() => void handleCreateCategory()}
                    className="px-4 py-1.5 min-h-[36px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    {creatingCategory ? t.addingCategoryBtn : t.addCategorySubmit}
                  </button>
                </div>
              </div>
            )}

            {/* Existing Custom Categories Chips */}
            {customCategories.length > 0 && (
              <div className="rounded-xl bg-[#090C12] border border-white/8 p-3 space-y-2">
                <p className="text-xs font-semibold text-slate-400">
                  {t.customCategoriesTitle} ({customCategories.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {customCategories.map((cat) => (
                    <span
                      key={cat.id}
                      data-testid={`custom-category-chip-${cat.id}`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#171F2E] border border-white/10 text-xs font-semibold text-slate-200"
                    >
                      <span>{lang === 'ar' ? cat.labelAr : cat.labelEn}</span>
                      <button
                        type="button"
                        data-testid={`delete-category-${cat.id}`}
                        disabled={deletingCategoryId === cat.id}
                        onClick={() => void handleDeleteCategory(cat.id)}
                        aria-label={`${t.deleteCategoryBtn}: ${cat.labelAr}`}
                        title={t.deleteCategoryBtn}
                        className="p-0.5 text-rose-400 hover:text-rose-300 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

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
                dir="auto"
                rows={4}
                maxLength={GAME_LIMITS.MAX_DESCRIPTION_LENGTH}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.gameDescPlaceholder}
                className="w-full p-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 resize-y"
              />
            </div>
          </div>

          {/* Cover & Game Source (ZIP or Website URL) */}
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

            {/* Game Source Mode Selector: ZIP / HTML5 vs Website URL */}
            <div className="space-y-2.5">
              <span className="block text-sm font-semibold text-slate-200">
                {t.gameSourceLabel}
              </span>
              <div
                role="tablist"
                aria-label={t.gameSourceLabel}
                className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090C12] border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="source-type-zip"
                  aria-selected={sourceType === 'zip'}
                  onClick={() => {
                    setSourceType('zip');
                    setUrlPreviewActive(false);
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    sourceType === 'zip'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <FileArchive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.gameSourceZip}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="source-type-url"
                  aria-selected={sourceType === 'url'}
                  onClick={() => {
                    setSourceType('url');
                    setZipPreview(null);
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    sourceType === 'url'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.gameSourceUrl}</span>
                </button>
              </div>

              {sourceType === 'url' ? (
                <div className="space-y-2 pt-1">
                  <label
                    htmlFor="add-game-url"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    {t.gameUrlLabel}
                  </label>
                  <input
                    id="add-game-url"
                    data-testid="add-game-url"
                    type="url"
                    dir="ltr"
                    maxLength={GAME_LIMITS.MAX_GAME_URL_LENGTH}
                    value={gameUrl}
                    onChange={(e) => setGameUrl(e.target.value)}
                    placeholder={t.gameUrlPlaceholder}
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {t.gameUrlHint}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <label
                    htmlFor="add-game-zip"
                    className="block text-xs font-semibold text-slate-300"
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
                        onClick={() => {
                          setUrlPreviewActive(false);
                          setPreviewModalOpen(true);
                        }}
                        className="underline font-semibold text-emerald-300 cursor-pointer whitespace-nowrap"
                      >
                        {t.previewBtn}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-white/8">
          <button
            type="button"
            data-testid="preview-before-publish-btn"
            onClick={() => void handlePreview()}
            disabled={previewLoading || submitting || !canPreview}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] disabled:opacity-50 border border-white/10 text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span>{previewLoading ? t.previewingBtn : t.previewBeforePublishBtn}</span>
          </button>

          <button
            type="submit"
            data-testid="publish-game-submit-btn"
            disabled={submitting || previewLoading}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-[44px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{submitting ? t.publishingBtn : t.publishGameBtn}</span>
          </button>
        </div>
      </form>

      {/* Pre-Publish Preview Modal (ZIP or External Website URL) */}
      {previewModalOpen && (urlPreviewActive || zipPreview) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.previewModalTitle}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-5xl w-full rounded-2xl bg-[#111722] border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-100">
                  {t.previewModalTitle}
                </h3>
                <p className="text-xs text-slate-400 truncate">
                  {urlPreviewActive
                    ? gameUrl.trim()
                    : `${zipPreview?.zipFileName} · ${zipPreview?.entryHtmlPath}`}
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
                src={urlPreviewActive ? gameUrl.trim() : zipPreview!.previewUrl}
                sandbox={
                  urlPreviewActive
                    ? 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups'
                    : 'allow-scripts allow-pointer-lock allow-forms'
                }
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
