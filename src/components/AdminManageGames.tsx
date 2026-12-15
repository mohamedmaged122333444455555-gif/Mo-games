import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  FileArchive,
  FolderPlus,
  Link2,
  Pencil,
  Search,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  GAME_CATEGORIES,
  GAME_LIMITS,
  isSafeExternalGameUrl,
} from '../types/game.ts';
import type {
  CategoryDefinition,
  DeveloperDefinition,
  DeviceCompatibility,
  GameCategory,
  GameOrientation,
  GameSourceType,
  Language,
} from '../types/game.ts';
import type { AdminGameRecord, UploadProgressInfo } from '../lib/apiClient.ts';
import {
  createAdminCategory,
  createAdminDeveloper,
  deleteAdminGame,
  reorderAdminGames,
  updateAdminGame,
} from '../lib/apiClient.ts';
import { normalizeImageToSquare1x1 } from '../lib/imageCropper.ts';
import {
  bumpGameVersion,
  computeCtrPercent,
  filterDevelopersList,
  reorderGameIds,
  resolveGameDeveloperName,
} from '../lib/catalogLogic.ts';
import {
  DEVELOPER_NAME_AR,
  DEVELOPER_NAME_EN,
  formatBytes,
  formatShortDate,
  getCategoryLabel,
  getDeviceCompatibilityLabel,
  getOrientationLabel,
  UI_COPY,
} from '../lib/i18n.ts';
import {
  computeGameDurationMetrics,
  formatDurationCompact,
} from '../lib/playDurationAlgorithm.ts';
import { GameCover } from './GameCover.tsx';

interface AdminManageGamesProps {
  games: AdminGameRecord[];
  categories?: readonly CategoryDefinition[];
  developers?: readonly DeveloperDefinition[];
  defaultDeveloperName?: string;
  lang: Language;
  onCategoriesChanged?: (nextCategories: CategoryDefinition[]) => void;
  onDevelopersChanged?: (nextDevelopers: DeveloperDefinition[]) => void;
  onGamesChanged: (nextGames: AdminGameRecord[]) => void;
}

export function AdminManageGames({
  games,
  categories = GAME_CATEGORIES,
  developers = [],
  defaultDeveloperName,
  lang,
  onCategoriesChanged,
  onDevelopersChanged,
  onGamesChanged,
}: AdminManageGamesProps) {
  const fallbackDev =
    defaultDeveloperName?.trim() ||
    (lang === 'ar' ? DEVELOPER_NAME_AR : DEVELOPER_NAME_EN);
  const t = UI_COPY[lang];
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [editingGame, setEditingGame] = useState<AdminGameRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editDeveloperName, setEditDeveloperName] = useState('');
  const [editVersion, setEditVersion] = useState('');
  const [editReleaseNotes, setEditReleaseNotes] = useState('');
  const [editCreatedAt, setEditCreatedAt] = useState('');
  const [editCategory, setEditCategory] = useState<GameCategory>('action');
  const [editOrientation, setEditOrientation] = useState<GameOrientation>('responsive');
  const [editDeviceCompat, setEditDeviceCompat] = useState<DeviceCompatibility>('both');
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [editCoverPreviewUrl, setEditCoverPreviewUrl] = useState<string | null>(null);
  const [editSourceType, setEditSourceType] = useState<GameSourceType>('zip');
  const [editGameUrl, setEditGameUrl] = useState('');
  const [editZipFile, setEditZipFile] = useState<File | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editProgress, setEditProgress] = useState<UploadProgressInfo | null>(null);
  const [manualVersionTouched, setManualVersionTouched] = useState(false);
  const [editBaseline, setEditBaseline] = useState<{
    title: string;
    description: string;
    developerName: string;
    version: string;
    releaseNotes: string;
    createdAt: string;
    category: GameCategory;
    orientation: GameOrientation;
    deviceCompat: DeviceCompatibility;
    sourceType: GameSourceType;
    gameUrl: string;
  } | null>(null);

  // Quick create category inside Edit Modal
  const [editNewCatOpen, setEditNewCatOpen] = useState(false);
  const [editNewCatAr, setEditNewCatAr] = useState('');
  const [creatingCat, setCreatingCat] = useState(false);

  // Quick create developer & search inside Edit Modal
  const [editNewDevOpen, setEditNewDevOpen] = useState(false);
  const [editNewDevName, setEditNewDevName] = useState('');
  const [creatingDev, setCreatingDev] = useState(false);
  const [editDeveloperSearch, setEditDeveloperSearch] = useState('');

  const editDeveloperOptions = useMemo(() => {
    const out: DeveloperDefinition[] = [];
    const seen = new Set<string>();
    const addOption = (opt: DeveloperDefinition) => {
      const trimmed = opt.name.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ ...opt, name: trimmed });
    };
    addOption({ id: 'default', name: fallbackDev, isCustom: false });
    for (const d of developers) addOption(d);
    if (editDeveloperName.trim()) {
      addOption({ id: 'selected', name: editDeveloperName.trim(), isCustom: false });
    }
    return out;
  }, [developers, fallbackDev, editDeveloperName]);

  const filteredEditDeveloperOptions = useMemo(() => {
    const base = editDeveloperOptions.filter((d) => d.id !== 'selected');
    return filterDevelopersList(base, editDeveloperSearch);
  }, [editDeveloperOptions, editDeveloperSearch]);

  const [previewGame, setPreviewGame] = useState<AdminGameRecord | null>(null);
  const [confirmDeleteGame, setConfirmDeleteGame] = useState<AdminGameRecord | null>(
    null
  );

  useEffect(() => {
    return () => {
      if (editCoverPreviewUrl) URL.revokeObjectURL(editCoverPreviewUrl);
    };
  }, [editCoverPreviewUrl]);

  useEffect(() => {
    if (!editingGame && !previewGame && !confirmDeleteGame) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDeleteGame) setConfirmDeleteGame(null);
      else if (previewGame) setPreviewGame(null);
      else if (editingGame) setEditingGame(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingGame, previewGame, confirmDeleteGame]);

  const hasEditDataChanged = useMemo(() => {
    if (!editBaseline) return false;
    return (
      editTitle.trim() !== editBaseline.title ||
      editDescription.trim() !== editBaseline.description ||
      (editDeveloperName.trim() || fallbackDev) !== editBaseline.developerName ||
      editReleaseNotes.trim() !== editBaseline.releaseNotes ||
      editCreatedAt.trim() !== editBaseline.createdAt ||
      editCategory !== editBaseline.category ||
      editOrientation !== editBaseline.orientation ||
      editDeviceCompat !== editBaseline.deviceCompat ||
      editSourceType !== editBaseline.sourceType ||
      (editSourceType === 'url' && editGameUrl.trim() !== editBaseline.gameUrl) ||
      Boolean(editCoverFile) ||
      Boolean(editZipFile)
    );
  }, [
    editBaseline,
    editTitle,
    editDescription,
    editDeveloperName,
    fallbackDev,
    editReleaseNotes,
    editCreatedAt,
    editCategory,
    editOrientation,
    editDeviceCompat,
    editSourceType,
    editGameUrl,
    editCoverFile,
    editZipFile,
  ]);

  useEffect(() => {
    if (!editingGame || !editBaseline || manualVersionTouched) return;
    const expectedVersion = hasEditDataChanged
      ? bumpGameVersion(editBaseline.version)
      : editBaseline.version;
    setEditVersion((prev) => (prev === expectedVersion ? prev : expectedVersion));
  }, [editingGame, editBaseline, manualVersionTouched, hasEditDataChanged]);

  const openEditModal = (game: AdminGameRecord) => {
    setError(null);
    setEditDeveloperSearch('');
    const isUrl =
      game.sourceType === 'url' || isSafeExternalGameUrl(game.entryUrl);
    const initialDev = resolveGameDeveloperName(game, fallbackDev);
    const initialVersion = (game.version || '1.0').trim() || '1.0';
    const initialCreatedAt =
      game.createdAt && !Number.isNaN(Date.parse(game.createdAt))
        ? new Date(game.createdAt).toISOString().slice(0, 10)
        : '';
    const initialOrientation = game.orientation || 'responsive';
    const initialDeviceCompat = game.deviceCompatibility || 'both';
    const initialSourceType: GameSourceType = isUrl ? 'url' : 'zip';
    const initialGameUrl = isUrl ? game.entryUrl : '';

    setEditingGame(game);
    setEditTitle(game.title);
    setEditDescription(game.description);
    setEditDeveloperName(initialDev);
    setEditVersion(initialVersion);
    setEditReleaseNotes(game.releaseNotes || '');
    setEditCreatedAt(initialCreatedAt);
    setEditCategory(game.category);
    setEditOrientation(initialOrientation);
    setEditDeviceCompat(initialDeviceCompat);
    setEditCoverFile(null);
    setEditCoverPreviewUrl(null);
    setEditSourceType(initialSourceType);
    setEditGameUrl(initialGameUrl);
    setEditZipFile(null);
    setEditProgress(null);
    setManualVersionTouched(false);
    setEditBaseline({
      title: game.title.trim(),
      description: game.description.trim(),
      developerName: initialDev.trim() || fallbackDev,
      version: initialVersion,
      releaseNotes: (game.releaseNotes || '').trim(),
      createdAt: initialCreatedAt,
      category: game.category,
      orientation: initialOrientation,
      deviceCompat: initialDeviceCompat,
      sourceType: initialSourceType,
      gameUrl: initialGameUrl.trim(),
    });
    setEditNewCatOpen(false);
    setEditNewCatAr('');
    setEditNewDevOpen(false);
    setEditNewDevName('');
  };

  const handleEditCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setEditCoverFile(null);
      setEditCoverPreviewUrl(null);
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
      setEditCoverFile(normalized.file);
      setEditCoverPreviewUrl(normalized.previewUrl);
    } catch {
      setError(
        lang === 'ar'
          ? 'تعذّر قراءة الصورة الجديدة. يرجى اختيار ملف صورة صالح.'
          : 'Could not read image file.'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleEditZipChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setEditZipFile(null);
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
    setEditZipFile(file);
    e.target.value = '';
  };

  const handleQuickCreateCategory = async () => {
    const labelAr = editNewCatAr.trim();
    if (!labelAr) return;
    setError(null);
    setCreatingCat(true);
    try {
      const res = await createAdminCategory({ labelAr });
      onCategoriesChanged?.(res.categories);
      setEditCategory(res.category.id);
      setEditNewCatAr('');
      setEditNewCatOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setCreatingCat(false);
    }
  };

  const handleQuickCreateDeveloper = async () => {
    const name = editNewDevName.trim();
    if (!name) return;
    setError(null);
    setCreatingDev(true);
    try {
      const res = await createAdminDeveloper({ name });
      onDevelopersChanged?.(res.developers);
      setEditDeveloperName(res.developer.name);
      setEditNewDevName('');
      setEditNewDevOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create developer');
    } finally {
      setCreatingDev(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGame) return;
    setError(null);

    if (editSourceType === 'url' && !isSafeExternalGameUrl(editGameUrl.trim())) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال رابط موقع لعبة صالح يبدأ بـ https:// أو http://'
          : 'Please enter a valid http:// or https:// website URL.'
      );
      return;
    }

    setSavingEdit(true);
    const estimatedBytes =
      (editCoverFile?.size || 0) + (editSourceType !== 'url' && editZipFile ? editZipFile.size : 0);
    setEditProgress({
      percent: 8,
      loadedBytes: 0,
      totalBytes: estimatedBytes,
      stage: 'uploading',
    });

    try {
      const formData = new FormData();
      formData.append('title', editTitle.trim());
      formData.append('description', editDescription.trim());
      formData.append('developerName', editDeveloperName.trim() || fallbackDev);
      formData.append('version', editVersion.trim() || '1.0');
      formData.append('releaseNotes', editReleaseNotes.trim());
      if (editCreatedAt.trim() && (!editBaseline || editCreatedAt.trim() !== editBaseline.createdAt)) {
        formData.append('createdAt', new Date(`${editCreatedAt.trim()}T12:00:00.000Z`).toISOString());
      }
      formData.append('category', editCategory);
      formData.append('orientation', editOrientation);
      formData.append('deviceCompatibility', editDeviceCompat);
      formData.append('sourceType', editSourceType);
      if (editCoverFile) formData.append('coverImage', editCoverFile);
      if (editSourceType === 'url') {
        formData.append('gameUrl', editGameUrl.trim());
      } else if (editZipFile) {
        formData.append('gameZip', editZipFile);
      }

      const updated = await updateAdminGame(editingGame.id, formData, setEditProgress);
      onGamesChanged(
        games.map((g) => (g.id === updated.id ? { ...g, ...updated } : g))
      );
      setEditingGame(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update game');
    } finally {
      setSavingEdit(false);
      setEditProgress(null);
    }
  };

  const handleToggleVisibility = async (game: AdminGameRecord) => {
    setError(null);
    setBusyId(game.id);
    const nextStatus = game.status === 'published' ? 'hidden' : 'published';
    try {
      const formData = new FormData();
      formData.append('status', nextStatus);
      const updated = await updateAdminGame(game.id, formData);
      onGamesChanged(
        games.map((g) => (g.id === game.id ? { ...g, ...updated } : g))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleReorder = async (gameId: string, direction: 'up' | 'down') => {
    setError(null);
    const orderedIds = reorderGameIds(
      games.map((g) => g.id),
      gameId,
      direction
    );
    setBusyId(gameId);
    try {
      const nextGames = await reorderAdminGames(orderedIds);
      onGamesChanged(nextGames);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDeleteGame) return;
    const targetId = confirmDeleteGame.id;
    setError(null);
    setBusyId(targetId);
    try {
      await deleteAdminGame(targetId);
      onGamesChanged(games.filter((g) => g.id !== targetId));
      setConfirmDeleteGame(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusyId(null);
    }
  };

  if (games.length === 0) {
    return (
      <div className="rounded-2xl bg-[#111722] border border-white/8 p-8 text-center text-sm text-slate-400">
        {t.manageEmpty}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-[#111722] border border-white/8 divide-y divide-white/8 overflow-hidden">
        {games.map((game, index) => {
          const isBusy = busyId === game.id;
          const isHidden = game.status === 'hidden';
          const isUrlGame =
            game.sourceType === 'url' || isSafeExternalGameUrl(game.entryUrl);
          const duration = computeGameDurationMetrics(game);
          const impressions = Math.max(0, Number(game.impressionsCount) || 0);
          const ctrPercent = computeCtrPercent(game.playsCount, impressions);
          const interactions =
            (game.likesCount || 0) + (game.dislikesCount || 0) + duration.playSessionsCount;
          return (
            <div
              key={game.id}
              data-testid={`admin-game-row-${game.id}`}
              className="p-2.5 sm:p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 hover:bg-white/[0.02] transition-colors"
            >
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="w-10 aspect-square rounded-md overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                  <GameCover src={game.coverUrl} alt={game.title} />
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                      {game.title}
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                        isHidden ? 'text-slate-400' : 'text-emerald-400'
                      }`}
                    >
                      {isHidden ? (
                        <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <CheckCircle2
                          className="w-3 h-3 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isHidden ? t.statusHidden : t.statusPublished}
                      </span>
                    </span>
                    {isUrlGame && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-[10px] font-bold text-sky-300">
                        <Link2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                        <span>{t.websiteGameBadge}</span>
                      </span>
                    )}
                    {(game.reportsCount || 0) > 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300 tabular-nums">
                        {t.problemsLabel}: {game.reportsCount}
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span>{getCategoryLabel(game.category, lang, categories)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getOrientationLabel(game.orientation || 'responsive', lang)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {getDeviceCompatibilityLabel(
                        game.deviceCompatibility || 'both',
                        lang
                      )}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-sky-300">
                      {t.kpiTotalImpressions}: {impressions}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-0.5 text-amber-300">
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      {game.playsCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-cyan-300">
                      {t.kpiCtr}: {ctrPercent}%
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-emerald-300">
                      {t.kpiTotalInteractions}: {interactions}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-0.5 text-emerald-300">
                      <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                      {game.likesCount || 0}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-0.5 text-orange-300/90">
                      <ThumbsDown className="w-3 h-3" aria-hidden="true" />
                      {game.dislikesCount || 0}
                    </span>
                    {duration.playSessionsCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-amber-300/90">
                          {t.kpiAvgPlayDuration}:{' '}
                          {formatDurationCompact(duration.avgPlayDurationSec, lang)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {isUrlGame ? t.websiteGameBadge : formatBytes(game.zipSizeBytes, lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-300 font-semibold">
                      {resolveGameDeveloperName(game, fallbackDev)}
                      {game.version ? ` (v${game.version})` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.createdAtLabel}: {formatShortDate(game.createdAt, lang)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-300">
                      {t.lastUpdatedAtLabel}:{' '}
                      {formatShortDate(game.updatedAt || game.createdAt, lang)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={isBusy || index === 0}
                  onClick={() => handleReorder(game.id, 'up')}
                  aria-label={`${t.moveUpBtn}: ${game.title}`}
                  title={t.moveUpBtn}
                  className="p-1.5 min-h-[34px] min-w-[34px] rounded-md bg-[#171F2E] hover:bg-[#1E293B] disabled:opacity-40 border border-white/8 text-slate-200 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isBusy || index === games.length - 1}
                  onClick={() => handleReorder(game.id, 'down')}
                  aria-label={`${t.moveDownBtn}: ${game.title}`}
                  title={t.moveDownBtn}
                  className="p-1.5 min-h-[34px] min-w-[34px] rounded-md bg-[#171F2E] hover:bg-[#1E293B] disabled:opacity-40 border border-white/8 text-slate-200 inline-flex items-center justify-center cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setPreviewGame(game)}
                  aria-label={`${t.previewBtn}: ${game.title}`}
                  className="px-2.5 py-1 min-h-[34px] rounded-md bg-[#171F2E] hover:bg-[#1E293B] border border-white/8 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.previewBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openEditModal(game)}
                  aria-label={`${t.editBtn}: ${game.title}`}
                  className="px-2.5 py-1 min-h-[34px] rounded-md bg-[#171F2E] hover:bg-[#1E293B] border border-white/8 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.editBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleToggleVisibility(game)}
                  aria-label={`${isHidden ? t.showBtn : t.hideBtn}: ${game.title}`}
                  className="px-2.5 py-1 min-h-[34px] rounded-md bg-[#171F2E] hover:bg-[#1E293B] border border-white/8 text-xs font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {isHidden ? (
                    <Eye className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  )}
                  <span>{isHidden ? t.showBtn : t.hideBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmDeleteGame(game)}
                  aria-label={`${t.deleteBtn}: ${game.title}`}
                  className="px-2.5 py-1 min-h-[34px] rounded-md bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.deleteBtn}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Modal */}
      {editingGame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.editModalTitle}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-lg w-full rounded-2xl bg-[#111722] border border-white/10 p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <h3 className="text-lg font-bold text-slate-100">{t.editModalTitle}</h3>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                aria-label={t.cancelBtn}
                className="p-2 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-game-title"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.gameNameLabel}
                </label>
                <input
                  id="edit-game-title"
                  type="text"
                  dir="auto"
                  required
                  maxLength={GAME_LIMITS.MAX_TITLE_LENGTH}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="edit-game-category"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.gameCategoryLabel}
                  </label>
                  <button
                    type="button"
                    onClick={() => setEditNewCatOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-300 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.newCategoryBtn}</span>
                  </button>
                </div>
                <select
                  id="edit-game-category"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as GameCategory)}
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {lang === 'ar' ? cat.labelAr : cat.labelEn}
                    </option>
                  ))}
                </select>
                {editNewCatOpen && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      dir="auto"
                      maxLength={GAME_LIMITS.MAX_CATEGORY_LABEL_LENGTH}
                      value={editNewCatAr}
                      onChange={(e) => setEditNewCatAr(e.target.value)}
                      placeholder={t.newCategoryArPlaceholder}
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#090C12] border border-amber-500/30 text-xs text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={creatingCat}
                      onClick={() => void handleQuickCreateCategory()}
                      className="px-3 py-1.5 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      {creatingCat ? t.addingCategoryBtn : t.addCategorySubmit}
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-game-orientation"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.orientationLabel}
                  </label>
                  <select
                    id="edit-game-orientation"
                    value={editOrientation}
                    onChange={(e) => setEditOrientation(e.target.value as GameOrientation)}
                    className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  >
                    <option value="responsive">{t.orientationResponsive}</option>
                    <option value="landscape">{t.orientationLandscape}</option>
                    <option value="portrait">{t.orientationPortrait}</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-game-device"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.deviceCompatLabel}
                  </label>
                  <select
                    id="edit-game-device"
                    value={editDeviceCompat}
                    onChange={(e) =>
                      setEditDeviceCompat(e.target.value as DeviceCompatibility)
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
                  htmlFor="edit-game-description"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.gameDescLabel}
                </label>
                <textarea
                  id="edit-game-description"
                  dir="auto"
                  rows={3}
                  maxLength={GAME_LIMITS.MAX_DESCRIPTION_LENGTH}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder={t.gameDescPlaceholder}
                  className="w-full p-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="edit-game-developer"
                      className="block text-sm font-semibold text-slate-200"
                    >
                      {t.developerListLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => setEditNewDevOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-xs font-bold text-amber-300 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{t.newDeveloperBtn}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <Search
                      className={`w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        lang === 'ar' ? 'right-3' : 'left-3'
                      }`}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      inputMode="search"
                      dir="auto"
                      data-testid="edit-game-developer-search"
                      value={editDeveloperSearch}
                      onChange={(e) => setEditDeveloperSearch(e.target.value)}
                      placeholder={t.searchDevelopersPlaceholder}
                      aria-label={t.searchDevelopersPlaceholder}
                      className={`w-full min-h-[36px] rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-xs text-slate-100 placeholder:text-slate-500 ${
                        lang === 'ar' ? 'pr-8 pl-8' : 'pl-8 pr-8'
                      }`}
                    />
                    {editDeveloperSearch && (
                      <button
                        type="button"
                        onClick={() => setEditDeveloperSearch('')}
                        aria-label={t.clearSearch}
                        className={`absolute top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-100 cursor-pointer ${
                          lang === 'ar' ? 'left-2' : 'right-2'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <select
                    id="edit-game-developer"
                    data-testid="edit-game-developer"
                    value={
                      filteredEditDeveloperOptions.some((dev) => dev.name === editDeveloperName)
                        ? editDeveloperName
                        : '__custom__'
                    }
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        setEditDeveloperName(e.target.value);
                      }
                    }}
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  >
                    {!filteredEditDeveloperOptions.some((dev) => dev.name === editDeveloperName) && (
                      <option value="__custom__" disabled>
                        {filteredEditDeveloperOptions.length === 0
                          ? t.noMatchingDevelopers
                          : editDeveloperName.trim() || t.developerCustomOption}
                      </option>
                    )}
                    {filteredEditDeveloperOptions.map((dev) => (
                      <option key={dev.id} value={dev.name}>
                        {dev.name}
                      </option>
                    ))}
                  </select>
                  <div className="space-y-1 pt-0.5">
                    <label
                      htmlFor="edit-game-developer-input"
                      className="block text-xs font-medium text-slate-400"
                    >
                      {t.developerInputLabel}
                    </label>
                    <input
                      id="edit-game-developer-input"
                      data-testid="edit-game-developer-input"
                      type="text"
                      dir="auto"
                      list="edit-game-developer-suggestions"
                      maxLength={GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH}
                      value={editDeveloperName}
                      onChange={(e) => setEditDeveloperName(e.target.value)}
                      placeholder={t.developerInputPlaceholder}
                      className="w-full min-h-[40px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                    />
                    <datalist id="edit-game-developer-suggestions">
                      {editDeveloperOptions.map((dev) => (
                        <option key={`edit-sug-${dev.id}`} value={dev.name} />
                      ))}
                    </datalist>
                  </div>
                  {editNewDevOpen && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        dir="auto"
                        maxLength={GAME_LIMITS.MAX_DEVELOPER_NAME_LENGTH}
                        value={editNewDevName}
                        onChange={(e) => setEditNewDevName(e.target.value)}
                        placeholder={t.newDeveloperNamePlaceholder}
                        className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#090C12] border border-amber-500/30 text-xs text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={creatingDev}
                        onClick={() => void handleQuickCreateDeveloper()}
                        className="px-3 py-1.5 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                      >
                        {creatingDev ? t.addingDeveloperBtn : t.addDeveloperSubmit}
                      </button>
                    </div>
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="edit-game-version"
                      className="block text-sm font-semibold text-slate-200"
                    >
                      {t.versionLabel}
                    </label>
                    {hasEditDataChanged && !manualVersionTouched && editBaseline && (
                      <span
                        data-testid="edit-version-autobump-badge"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300"
                      >
                        <span>{t.versionAutoBumpedBadge}</span>
                        <span dir="ltr" className="font-mono">
                          ({editBaseline.version} → {editVersion})
                        </span>
                      </span>
                    )}
                  </div>
                  <input
                    id="edit-game-version"
                    data-testid="edit-game-version"
                    type="text"
                    dir="ltr"
                    maxLength={GAME_LIMITS.MAX_VERSION_LENGTH}
                    value={editVersion}
                    onChange={(e) => {
                      setManualVersionTouched(true);
                      setEditVersion(e.target.value);
                    }}
                    placeholder="1.1"
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100 font-mono"
                  />
                  <p className="text-[11px] text-slate-400">{t.versionManualHint}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-game-release-notes"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.releaseNotesLabel}
                  </label>
                  <input
                    id="edit-game-release-notes"
                    data-testid="edit-game-release-notes"
                    type="text"
                    dir="auto"
                    maxLength={GAME_LIMITS.MAX_RELEASE_NOTES_LENGTH}
                    value={editReleaseNotes}
                    onChange={(e) => setEditReleaseNotes(e.target.value)}
                    placeholder={t.releaseNotesPlaceholder}
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="edit-game-created-at"
                    className="block text-sm font-semibold text-slate-200"
                  >
                    {t.createdDateOptionalLabel}
                  </label>
                  <input
                    id="edit-game-created-at"
                    type="date"
                    dir="ltr"
                    value={editCreatedAt}
                    onChange={(e) => setEditCreatedAt(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="edit-game-cover"
                  className="block text-sm font-semibold text-slate-200"
                >
                  {t.replaceCoverOptional}
                </label>
                <div className="flex items-center gap-3">
                  <div className="w-12 aspect-square rounded-lg overflow-hidden border border-white/10 shrink-0 bg-[#090C12]">
                    <GameCover
                      src={editCoverPreviewUrl || editingGame.coverUrl}
                      alt={editTitle}
                    />
                  </div>
                  <input
                    id="edit-game-cover"
                    type="file"
                    accept="image/*"
                    onChange={handleEditCoverChange}
                    className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#171F2E] file:text-slate-100 file:font-semibold hover:file:bg-[#1E293B]"
                  />
                </div>
              </div>

              {/* Game Source Mode in Edit Modal */}
              <div className="space-y-2">
                <span className="block text-sm font-semibold text-slate-200">
                  {t.gameSourceLabel}
                </span>
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090C12] border border-white/10">
                  <button
                    type="button"
                    data-testid="edit-source-type-zip"
                    onClick={() => setEditSourceType('zip')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
                      editSourceType === 'zip'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <FileArchive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.gameSourceZip}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="edit-source-type-url"
                    onClick={() => setEditSourceType('url')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
                      editSourceType === 'url'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{t.gameSourceUrl}</span>
                  </button>
                </div>

                {editSourceType === 'url' ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-game-url"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      {t.gameUrlLabel}
                    </label>
                    <input
                      id="edit-game-url"
                      data-testid="edit-game-url"
                      type="url"
                      dir="ltr"
                      maxLength={GAME_LIMITS.MAX_GAME_URL_LENGTH}
                      value={editGameUrl}
                      onChange={(e) => setEditGameUrl(e.target.value)}
                      placeholder={t.gameUrlPlaceholder}
                      className="w-full min-h-[42px] px-3.5 rounded-lg bg-[#090C12] border border-white/10 focus:border-amber-500 focus:outline-none text-sm text-slate-100"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="edit-game-zip"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      {t.replaceZipOptional}
                    </label>
                    <input
                      id="edit-game-zip"
                      type="file"
                      accept=".zip,.html,.htm,application/zip,application/x-zip-compressed,text/html"
                      onChange={handleEditZipChange}
                      className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-[#171F2E] file:text-slate-100 file:font-semibold hover:file:bg-[#1E293B]"
                    />
                    {editZipFile && (
                      <p className="text-xs text-amber-300 truncate">
                        {editZipFile.name} · {formatBytes(editZipFile.size, lang)}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {savingEdit && editProgress && (
                <div
                  data-testid="edit-upload-progress"
                  className="rounded-xl bg-[#090C12] border border-amber-500/35 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-3 text-xs font-semibold">
                    <span className="text-amber-300">
                      {editProgress.stage === 'processing'
                        ? t.uploadProcessingLabel
                        : t.uploadProgressLabel}
                    </span>
                    <span className="tabular-nums text-slate-100 font-bold inline-flex items-center gap-1.5">
                      <span dir="ltr">{editProgress.percent}%</span>
                      {editProgress.totalBytes > 0 && editProgress.stage === 'uploading' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatBytes(editProgress.loadedBytes, lang)} /{' '}
                            {formatBytes(editProgress.totalBytes, lang)}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={editProgress.percent}
                    aria-label={t.uploadProgressLabel}
                    className="w-full h-2 rounded-full bg-white/10 overflow-hidden"
                  >
                    <div
                      className="h-full bg-amber-400 transition-all duration-150 ease-out rounded-full"
                      style={{ width: `${editProgress.percent}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingGame(null)}
                  className="px-4 py-2 min-h-[42px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-sm font-semibold text-slate-200 cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 min-h-[42px] rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  {savingEdit ? t.savingBtn : t.saveChangesBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Existing Game Modal */}
      {previewGame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewGame.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewGame(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-5xl w-full rounded-2xl bg-[#111722] border border-white/10 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-3.5 border-b border-white/8 flex items-center justify-between gap-4">
              <h3 className="text-base font-bold text-slate-100 truncate">
                {previewGame.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewGame(null)}
                aria-label={t.closePreview}
                className="p-2 rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black w-full h-[65vh] min-h-[420px]">
              {(() => {
                const src = previewGame.adminPreviewUrl || previewGame.entryUrl;
                const isUrl =
                  previewGame.sourceType === 'url' || isSafeExternalGameUrl(src);
                return (
                  <iframe
                    title={previewGame.title}
                    src={src}
                    sandbox={
                      isUrl
                        ? 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-popups'
                        : 'allow-scripts allow-pointer-lock allow-forms'
                    }
                    className="w-full h-full border-0"
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {confirmDeleteGame && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.confirmDeleteTitle}
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDeleteGame(null);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-2xl bg-[#111722] border border-white/10 p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-100">
              {t.confirmDeleteTitle}
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              {t.confirmDeleteDesc}{' '}
              <strong className="text-slate-100">{confirmDeleteGame.title}</strong>
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteGame(null)}
                className="px-4 py-2 min-h-[42px] rounded-lg bg-[#171F2E] hover:bg-[#1E293B] text-sm font-semibold text-slate-200 cursor-pointer"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                disabled={busyId === confirmDeleteGame.id}
                onClick={handleDeleteConfirmed}
                className="px-4 py-2 min-h-[42px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm cursor-pointer"
              >
                {t.confirmDeleteBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
