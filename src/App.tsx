import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { GAME_CATEGORIES } from './types/game.ts';
import type {
  CatalogSortMode,
  CategoryDefinition,
  DeviceTarget,
  GameAdRecord,
  GameRecord,
  Language,
  PublicUserProfile,
  RecentPlayEntry,
  SiteSettings,
} from './types/game.ts';
import {
  exchangeGoogleIdToken,
  fetchPublicAds,
  fetchPublicCategories,
  fetchPublicGames,
  fetchSiteSettings,
  logoutAdmin,
  toggleGameDislike,
  toggleGameLike,
} from './lib/apiClient.ts';
import { toUsernameKey, toUsernameSkeleton } from './lib/accountLogic.ts';
import { auth, googleProvider } from './lib/firebase.ts';
import { detectDeviceTarget } from './lib/recommendationAlgorithm.ts';
import {
  fetchPlayerProgress,
  fetchPublishedGamesFromFirestore,
  reserveUsernameInFirestore,
  syncLikeToFirestore,
  syncPlayerProfile,
  syncRecentPlayToFirestore,
} from './lib/firestoreSync.ts';
import { UI_COPY } from './lib/i18n.ts';
import { Header } from './components/Header.tsx';
import { StorefrontHome } from './components/StorefrontHome.tsx';
import { GamePlayerPage } from './components/GamePlayerPage.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import type { AuthModalMode } from './components/AuthModal.tsx';
import { StartupLaunchPopups } from './components/StartupLaunchPopups.tsx';
import type { LaunchPopupStage } from './components/StartupLaunchPopups.tsx';
import {
  SITE_ENTRY_POPUP_DELAY_MS,
  getNextSitePopupStage,
  shouldScheduleSiteEntryPopup,
} from './lib/sitePopupLogic.ts';
import {
  canOfferInstallBanner,
  readInstallBannerDismissed,
  usePWAInstall,
  writeInstallBannerDismissed,
} from './lib/pwaInstall.ts';
import { OfflineIndicator, PWAInstallDialog } from './components/PWAInstallPrompt.tsx';
import { SiteInfoModal } from './components/SiteInfoModal.tsx';
import type { SiteInfoTab } from './lib/siteInfoContent.ts';

type RouteState =
  | { view: 'home' }
  | { view: 'play'; gameId: string }
  | { view: 'admin' };

const GUEST_LIKES_KEY = 'mo_games_guest_likes';
const GUEST_DISLIKES_KEY = 'mo_games_guest_dislikes';
const GUEST_RECENT_KEY = 'mo_games_guest_recent';

function parseRoute(pathname: string): RouteState {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return { view: 'admin' };
  }
  const playMatch = pathname.match(/^\/play\/([a-zA-Z0-9_\-]+)\/?$/);
  if (playMatch) {
    return { view: 'play', gameId: playMatch[1] };
  }
  return { view: 'home' };
}

function readGuestLikes(): string[] {
  try {
    const raw = window.localStorage.getItem(GUEST_LIKES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestLikes(ids: Iterable<string>): void {
  try {
    window.localStorage.setItem(GUEST_LIKES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

function readGuestDislikes(): string[] {
  try {
    const raw = window.localStorage.getItem(GUEST_DISLIKES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeGuestDislikes(ids: Iterable<string>): void {
  try {
    window.localStorage.setItem(GUEST_DISLIKES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // Ignore storage quota errors
  }
}

function readGuestRecent(): RecentPlayEntry[] {
  try {
    const raw = window.localStorage.getItem(GUEST_RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentPlayEntry[]) : [];
  } catch {
    return [];
  }
}

function writeGuestRecent(entries: readonly RecentPlayEntry[]): void {
  try {
    window.localStorage.setItem(GUEST_RECENT_KEY, JSON.stringify(entries.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [route, setRoute] = useState<RouteState>(() =>
    parseRoute(window.location.pathname)
  );
  const [games, setGames] = useState<GameRecord[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>(() => [...GAME_CATEGORIES]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [ads, setAds] = useState<GameAdRecord[]>([]);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [sitePopupStage, setSitePopupStage] = useState<LaunchPopupStage>('ready');
  const [sitePopupCompleted, setSitePopupCompleted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Unified Auth & Player Google Cloud Progress state
  const [accountUser, setAccountUser] = useState<PublicUserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');
  const [playerUser, setPlayerUser] = useState<User | null>(null);
  const [playerSyncBusy, setPlayerSyncBusy] = useState(false);
  const [playerAuthError, setPlayerAuthError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(readGuestLikes()));
  const [dislikedIds, setDislikedIds] = useState<Set<string>>(
    () => new Set(readGuestDislikes())
  );
  const [recentPlays, setRecentPlays] = useState<RecentPlayEntry[]>(() => readGuestRecent());
  const [sortMode, setSortMode] = useState<CatalogSortMode>('smart');
  const [searchQuery, setSearchQuery] = useState('');
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [siteInfoOpen, setSiteInfoOpen] = useState(false);
  const [siteInfoTab, setSiteInfoTab] = useState<SiteInfoTab>('about');
  const [installBannerDismissed, setInstallBannerDismissed] = useState<boolean>(() =>
    readInstallBannerDismissed()
  );
  const pwaInstall = usePWAInstall();
  const [deviceTarget, setDeviceTarget] = useState<DeviceTarget>(() =>
    detectDeviceTarget(
      window.innerWidth,
      'ontouchstart' in window || navigator.maxTouchPoints > 0
    )
  );

  useEffect(() => {
    const onResize = () => {
      setDeviceTarget(
        detectDeviceTarget(
          window.innerWidth,
          'ontouchstart' in window || navigator.maxTouchPoints > 0
        )
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync HTML dir and lang attributes
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Show Telegram -> Support popup once 10 seconds after entering the storefront (never interrupt active modals)
  useEffect(() => {
    if (
      authModalOpen ||
      supportModalOpen ||
      !shouldScheduleSiteEntryPopup({
        view: route.view,
        completedThisVisit: sitePopupCompleted,
        stage: sitePopupStage,
        search: window.location.search,
      })
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setSitePopupStage('telegram');
    }, SITE_ENTRY_POPUP_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [authModalOpen, supportModalOpen, route.view, sitePopupCompleted, sitePopupStage]);

  // Listen to browser navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Track Player Google Auth, exchange ID token with server for unified/admin session & sync Firestore progress
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user || !user.emailVerified) {
        setPlayerUser(null);
        return;
      }
      setPlayerUser(user);
      setPlayerAuthError(null);

      let syncedUsername = '';
      user
        .getIdToken()
        .then((idToken) => exchangeGoogleIdToken({ idToken }))
        .then((session) => {
          syncedUsername = session.user.username || '';
          setAccountUser(session.user);
        })
        .catch(() => undefined);

      // Merge local guest likes & recent plays with Firestore cloud progress
      fetchPlayerProgress(user.uid)
        .then(async (cloud) => {
          const guestLikes = readGuestLikes();
          const mergedLikeSet = new Set<string>([...cloud.likedIds, ...guestLikes]);
          setLikedIds(mergedLikeSet);
          writeGuestLikes(mergedLikeSet);

          // Push any guest-only likes up to Firestore
          const cloudLikeSet = new Set(cloud.likedIds);
          for (const id of guestLikes) {
            if (!cloudLikeSet.has(id)) {
              await syncLikeToFirestore(user.uid, id, true).catch(() => undefined);
            }
          }

          const guestRecent = readGuestRecent();
          const recentMap = new Map<string, RecentPlayEntry>();
          for (const item of cloud.recentPlays) {
            recentMap.set(item.gameId, item);
          }
          for (const item of guestRecent) {
            const existing = recentMap.get(item.gameId);
            if (!existing) {
              recentMap.set(item.gameId, item);
              await syncRecentPlayToFirestore(user.uid, item).catch(() => undefined);
            } else if (Date.parse(item.lastPlayedAt) > Date.parse(existing.lastPlayedAt)) {
              const merged = {
                ...item,
                playCount: Math.max(existing.playCount, item.playCount),
              };
              recentMap.set(item.gameId, merged);
              await syncRecentPlayToFirestore(user.uid, merged).catch(() => undefined);
            }
          }

          const mergedRecent = Array.from(recentMap.values())
            .sort((a, b) => Date.parse(b.lastPlayedAt) - Date.parse(a.lastPlayedAt))
            .slice(0, 20);
          setRecentPlays(mergedRecent);
          writeGuestRecent(mergedRecent);

          const totalPlays = mergedRecent.reduce((sum, r) => sum + r.playCount, 0);
          const lastPlayedId = mergedRecent[0]?.gameId || cloud.lastPlayedGameId || '';
          await syncPlayerProfile(user, totalPlays, lastPlayedId, syncedUsername).catch(
            () => undefined
          );
        })
        .catch(() => {
          // Keep local progress if Firestore offline
        });
    });
    return unsubscribe;
  }, []);

  const loadPortalExtras = useCallback(() => {
    fetchSiteSettings()
      .then((s) => setSiteSettings(s))
      .catch(() => undefined);
    fetchPublicAds()
      .then((list) => setAds(list))
      .catch(() => undefined);
    fetchPublicCategories()
      .then((list) => {
        if (list.length > 0) setCategories(list);
      })
      .catch(() => undefined);
  }, []);

  const loadGames = useCallback(async () => {
    setLoading(true);
    setError(null);
    loadPortalExtras();
    try {
      const serverGames = await fetchPublicGames();
      setGames(serverGames);
      setLoading(false);

      // Non-blocking merge with Firestore published catalog
      fetchPublishedGamesFromFirestore()
        .then((cloudGames) => {
          const seen = new Set(serverGames.map((g) => g.id));
          const extra = cloudGames.filter((cg) => !seen.has(cg.id));
          if (extra.length > 0) {
            setGames([...serverGames, ...extra].sort((a, b) => a.sortOrder - b.sortOrder));
          }
        })
        .catch(() => {
          // Server catalog remains authoritative for locally extracted ZIP packages
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load games');
      setLoading(false);
    }
  }, [loadPortalExtras]);

  useEffect(() => {
    void loadGames();
  }, [loadGames]);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpSection = useCallback(
    (sectionId: string) => {
      if (route.view !== 'home') {
        navigate('/');
        setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
        return;
      }
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }
    },
    [navigate, route.view]
  );

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'ar' ? 'en' : 'ar'));
  }, []);

  const handlePlayerGoogleSignIn = useCallback(async () => {
    setPlayerAuthError(null);
    setPlayerSyncBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user?.emailVerified) {
        const idToken = await cred.user.getIdToken();
        const session = await exchangeGoogleIdToken({ idToken });
        setAccountUser(session.user);
        setAuthModalOpen(false);
      }
    } catch (err) {
      setPlayerAuthError(
        err instanceof Error ? err.message : 'Google sign-in failed'
      );
    } finally {
      setPlayerSyncBusy(false);
    }
  }, []);

  const handlePlayerSignOut = useCallback(async () => {
    setPlayerSyncBusy(true);
    try {
      await logoutAdmin();
      await signOut(auth).catch(() => undefined);
      setPlayerUser(null);
      setAccountUser(null);
    } finally {
      setPlayerSyncBusy(false);
    }
  }, []);

  const handleOpenAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const handleAccountAuthenticated = useCallback(
    (user: PublicUserProfile, options?: { needsUsername?: boolean }) => {
      setAccountUser(user);
      if (options?.needsUsername && user.provider !== 'google') {
        setAuthModalMode('choose_username');
        setAuthModalOpen(true);
      } else {
        setAuthModalOpen(false);
      }

      if (user.username && playerUser?.emailVerified) {
        const key = toUsernameKey(user.username);
        const skeleton = toUsernameSkeleton(user.username);
        void reserveUsernameInFirestore(playerUser, user.username, key, skeleton).catch(
          () => undefined
        );
        const totalPlays = recentPlays.reduce((sum, item) => sum + item.playCount, 0);
        const lastPlayedId = recentPlays[0]?.gameId || '';
        void syncPlayerProfile(playerUser, totalPlays, lastPlayedId, user.username).catch(
          () => undefined
        );
      }
    },
    [playerUser, recentPlays]
  );

  const handleToggleLike = useCallback(
    (gameId: string) => {
      const currentlyLiked = likedIds.has(gameId);
      const currentlyDisliked = dislikedIds.has(gameId);
      const nextLiked = !currentlyLiked;
      const action = nextLiked ? 'like' : 'unlike';
      const removeDislike = nextLiked && currentlyDisliked;

      const nextSet = new Set(likedIds);
      if (nextLiked) {
        nextSet.add(gameId);
      } else {
        nextSet.delete(gameId);
      }
      setLikedIds(nextSet);
      writeGuestLikes(nextSet);

      if (removeDislike) {
        const nextDislikes = new Set(dislikedIds);
        nextDislikes.delete(gameId);
        setDislikedIds(nextDislikes);
        writeGuestDislikes(nextDislikes);
      }

      setGames((prev) =>
        prev.map((g) =>
          g.id === gameId
            ? {
                ...g,
                likesCount: Math.max(0, (g.likesCount || 0) + (nextLiked ? 1 : -1)),
                dislikesCount: removeDislike
                  ? Math.max(0, (g.dislikesCount || 0) - 1)
                  : g.dislikesCount || 0,
              }
            : g
        )
      );

      toggleGameLike(gameId, action, removeDislike)
        .then(({ likesCount, dislikesCount }) => {
          setGames((prev) =>
            prev.map((g) =>
              g.id === gameId ? { ...g, likesCount, dislikesCount } : g
            )
          );
        })
        .catch(() => undefined);

      if (playerUser?.emailVerified) {
        void syncLikeToFirestore(playerUser.uid, gameId, nextLiked).catch(
          () => undefined
        );
      }
    },
    [likedIds, dislikedIds, playerUser]
  );

  const handleToggleDislike = useCallback(
    (gameId: string) => {
      const currentlyDisliked = dislikedIds.has(gameId);
      const currentlyLiked = likedIds.has(gameId);
      const nextDisliked = !currentlyDisliked;
      const action = nextDisliked ? 'dislike' : 'undislike';
      const removeLike = nextDisliked && currentlyLiked;

      const nextSet = new Set(dislikedIds);
      if (nextDisliked) {
        nextSet.add(gameId);
      } else {
        nextSet.delete(gameId);
      }
      setDislikedIds(nextSet);
      writeGuestDislikes(nextSet);

      if (removeLike) {
        const nextLikes = new Set(likedIds);
        nextLikes.delete(gameId);
        setLikedIds(nextLikes);
        writeGuestLikes(nextLikes);
        if (playerUser?.emailVerified) {
          void syncLikeToFirestore(playerUser.uid, gameId, false).catch(
            () => undefined
          );
        }
      }

      setGames((prev) =>
        prev.map((g) =>
          g.id === gameId
            ? {
                ...g,
                dislikesCount: Math.max(
                  0,
                  (g.dislikesCount || 0) + (nextDisliked ? 1 : -1)
                ),
                likesCount: removeLike
                  ? Math.max(0, (g.likesCount || 0) - 1)
                  : g.likesCount || 0,
              }
            : g
        )
      );

      toggleGameDislike(gameId, action, removeLike)
        .then(({ likesCount, dislikesCount }) => {
          setGames((prev) =>
            prev.map((g) =>
              g.id === gameId ? { ...g, likesCount, dislikesCount } : g
            )
          );
        })
        .catch(() => undefined);
    },
    [dislikedIds, likedIds, playerUser]
  );

  const handleSessionRecorded = useCallback(
    (
      gameId: string,
      stats: {
        totalPlayDurationSec: number;
        playSessionsCount: number;
        maxPlayDurationSec: number;
      }
    ) => {
      setGames((prev) =>
        prev.map((g) => (g.id === gameId ? { ...g, ...stats } : g))
      );
    },
    []
  );

  const handlePlayRecorded = useCallback(
    (playedGame: GameRecord, playsCount: number) => {
      setGames((prev) =>
        prev.map((g) => (g.id === playedGame.id ? { ...g, playsCount } : g))
      );

      setRecentPlays((prev) => {
        const existing = prev.find((r) => r.gameId === playedGame.id);
        const updatedEntry: RecentPlayEntry = {
          gameId: playedGame.id,
          title: playedGame.title,
          category: playedGame.category,
          coverUrl: playedGame.coverUrl,
          playCount: (existing?.playCount || 0) + 1,
          lastPlayedAt: new Date().toISOString(),
        };
        const nextList = [
          updatedEntry,
          ...prev.filter((r) => r.gameId !== playedGame.id),
        ].slice(0, 20);

        writeGuestRecent(nextList);

        if (playerUser?.emailVerified) {
          void syncRecentPlayToFirestore(playerUser.uid, updatedEntry).catch(
            () => undefined
          );
          const totalPlays = nextList.reduce((sum, item) => sum + item.playCount, 0);
          void syncPlayerProfile(playerUser, totalPlays, playedGame.id).catch(
            () => undefined
          );
        }
        return nextList;
      });
    },
    [playerUser]
  );

  const handleInstallAction = useCallback(async () => {
    if (pwaInstall.isInstallable) {
      const accepted = await pwaInstall.install();
      if (!accepted) {
        setInstallModalOpen(true);
      }
      return;
    }
    setInstallModalOpen(true);
  }, [pwaInstall]);

  const handleDismissInstallBanner = useCallback(() => {
    setInstallBannerDismissed(true);
    writeInstallBannerDismissed(true);
  }, []);

  const showInstallBanner = canOfferInstallBanner({
    isInstalled: pwaInstall.isInstalled,
    dismissed: installBannerDismissed,
  });

  const handleOpenSiteInfo = useCallback((tab: SiteInfoTab) => {
    setSiteInfoTab(tab);
    setSiteInfoOpen(true);
  }, []);

  const t = UI_COPY[lang];

  if (route.view === 'admin') {
    return (
      <>
        <AdminDashboard
          lang={lang}
          categories={categories}
          accountUser={accountUser}
          googleBusy={playerSyncBusy}
          onGoogleSignIn={handlePlayerGoogleSignIn}
          onAccountAuthenticated={(user) => handleAccountAuthenticated(user)}
          onLogoutAccount={handlePlayerSignOut}
          onCategoriesChanged={(nextCategories) => setCategories(nextCategories)}
          onToggleLang={toggleLang}
          onBackHome={() => navigate('/')}
          onCatalogUpdated={() => void loadGames()}
        />
        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          lang={lang}
          googleBusy={playerSyncBusy}
          onClose={() => setAuthModalOpen(false)}
          onGoogleSignIn={handlePlayerGoogleSignIn}
          onAuthenticated={handleAccountAuthenticated}
        />
      </>
    );
  }

  if (route.view === 'play') {
    const initialGame = games.find((g) => g.id === route.gameId);
    return (
      <>
        <GamePlayerPage
          gameId={route.gameId}
          initialGame={initialGame}
          allGames={games}
          categories={categories}
          ads={ads}
          siteSettings={siteSettings}
          likedIds={likedIds}
          dislikedIds={dislikedIds}
          recentPlays={recentPlays}
          deviceTarget={deviceTarget}
          lang={lang}
          onToggleLang={toggleLang}
          onBackHome={() => navigate('/')}
          onNavigateGame={(id) => navigate(`/play/${id}`)}
          onToggleLike={handleToggleLike}
          onToggleDislike={handleToggleDislike}
          onPlayRecorded={handlePlayRecorded}
          onSessionRecorded={handleSessionRecorded}
          onOpenSupport={() => setSupportModalOpen(true)}
          onOpenSiteInfo={handleOpenSiteInfo}
        />
        {supportModalOpen && (
          <StartupLaunchPopups
            stage="support"
            standaloneSupport
            lang={lang}
            gameTitle={t.brand}
            siteSettings={siteSettings}
            onContinueFromTelegram={() => undefined}
            onFinishSupport={() => setSupportModalOpen(false)}
          />
        )}
        <SiteInfoModal
          open={siteInfoOpen}
          activeTab={siteInfoTab}
          lang={lang}
          siteSettings={siteSettings}
          onSelectTab={setSiteInfoTab}
          onClose={() => setSiteInfoOpen(false)}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#090C12] text-slate-100 flex flex-col">
      <Header
        lang={lang}
        siteSettings={siteSettings}
        accountUser={accountUser}
        games={games}
        categories={categories}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onNavigate={navigate}
        onJumpSection={handleJumpSection}
        onOpenSupport={() => setSupportModalOpen(true)}
        onOpenAuthModal={handleOpenAuthModal}
        onLogout={() => void handlePlayerSignOut()}
        showInstallButton={!pwaInstall.isInstalled}
        onOpenInstallModal={() => setInstallModalOpen(true)}
      />

      <PWAInstallDialog
        open={installModalOpen}
        lang={lang}
        isInstallable={pwaInstall.isInstallable}
        isIOS={pwaInstall.isIOS}
        onInstall={pwaInstall.install}
        onClose={() => setInstallModalOpen(false)}
      />

      <OfflineIndicator lang={lang} />

      <SiteInfoModal
        open={siteInfoOpen}
        activeTab={siteInfoTab}
        lang={lang}
        siteSettings={siteSettings}
        onSelectTab={setSiteInfoTab}
        onClose={() => setSiteInfoOpen(false)}
      />

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        lang={lang}
        googleBusy={playerSyncBusy}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={handlePlayerGoogleSignIn}
        onAuthenticated={handleAccountAuthenticated}
      />

      {sitePopupStage !== 'ready' && (
        <StartupLaunchPopups
          stage={sitePopupStage}
          lang={lang}
          gameTitle={t.brand}
          siteSettings={siteSettings}
          onContinueFromTelegram={() =>
            setSitePopupStage((prev) => getNextSitePopupStage(prev))
          }
          onFinishSupport={() => {
            setSitePopupStage('ready');
            setSitePopupCompleted(true);
          }}
        />
      )}

      {supportModalOpen && sitePopupStage === 'ready' && (
        <StartupLaunchPopups
          stage="support"
          standaloneSupport
          lang={lang}
          gameTitle={t.brand}
          siteSettings={siteSettings}
          onContinueFromTelegram={() => undefined}
          onFinishSupport={() => setSupportModalOpen(false)}
        />
      )}

      <div className="flex-1">
        <StorefrontHome
          games={games}
          categories={categories}
          siteSettings={siteSettings}
          loading={loading}
          error={error}
          lang={lang}
          deviceTarget={deviceTarget}
          playerUser={playerUser}
          accountUser={accountUser}
          playerSyncBusy={playerSyncBusy}
          playerAuthError={playerAuthError}
          likedIds={likedIds}
          dislikedIds={dislikedIds}
          recentPlays={recentPlays}
          sortMode={sortMode}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onChangeSortMode={setSortMode}
          onToggleLike={handleToggleLike}
          onToggleDislike={handleToggleDislike}
          onOpenAuthModal={handleOpenAuthModal}
          onPlayerGoogleSignIn={() => void handlePlayerGoogleSignIn()}
          onPlayerSignOut={() => void handlePlayerSignOut()}
          onToggleLang={toggleLang}
          onPlayGame={(id) => navigate(`/play/${id}`)}
          onNavigateAdmin={() => navigate('/admin')}
          showInstallBanner={showInstallBanner}
          isInstallable={pwaInstall.isInstallable}
          onInstallApp={() => void handleInstallAction()}
          onOpenInstallDetails={() => setInstallModalOpen(true)}
          onDismissInstallBanner={handleDismissInstallBanner}
        />
      </div>

      <footer data-testid="site-footer" className="border-t border-white/8 bg-[#090C12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/8">
            <div className="space-y-1 max-w-2xl">
              <p className="text-sm font-bold text-slate-100">{t.brand}</p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {t.heroSubtitle}
              </p>
            </div>
            <nav
              aria-label={lang === 'ar' ? 'معلومات وسياسات الموقع' : 'Site policies and info'}
              className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-300"
            >
              <button
                type="button"
                data-testid="footer-link-about"
                onClick={() => handleOpenSiteInfo('about')}
                className="hover:text-amber-300 transition-colors py-1.5 whitespace-nowrap cursor-pointer"
              >
                {t.footerAboutLink}
              </button>
              <button
                type="button"
                data-testid="footer-link-faq"
                onClick={() => handleOpenSiteInfo('faq')}
                className="hover:text-amber-300 transition-colors py-1.5 whitespace-nowrap cursor-pointer"
              >
                {t.footerFaqLink}
              </button>
              <button
                type="button"
                data-testid="footer-link-safety"
                onClick={() => handleOpenSiteInfo('safety')}
                className="hover:text-amber-300 transition-colors py-1.5 whitespace-nowrap cursor-pointer"
              >
                {t.footerSafetyLink}
              </button>
              <button
                type="button"
                data-testid="footer-link-privacy"
                onClick={() => handleOpenSiteInfo('privacy')}
                className="hover:text-amber-300 transition-colors py-1.5 whitespace-nowrap cursor-pointer"
              >
                {t.footerPrivacyLink}
              </button>
              <button
                type="button"
                data-testid="footer-link-copyright"
                onClick={() => handleOpenSiteInfo('copyright')}
                className="hover:text-amber-300 transition-colors py-1.5 whitespace-nowrap cursor-pointer"
              >
                {t.footerCopyrightLink}
              </button>
            </nav>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p data-testid="footer-copyright">{t.footerCopy}</p>
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={toggleLang}
                className="hover:text-slate-100 transition-colors cursor-pointer"
              >
                {lang === 'ar' ? 'English' : 'العربية'}
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
