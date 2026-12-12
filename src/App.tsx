import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import type {
  CatalogSortMode,
  DeviceTarget,
  GameAdRecord,
  GameRecord,
  Language,
  RecentPlayEntry,
  SiteSettings,
} from './types/game.ts';
import {
  fetchPublicAds,
  fetchPublicGames,
  fetchSiteSettings,
  toggleGameLike,
} from './lib/apiClient.ts';
import { auth, googleProvider } from './lib/firebase.ts';
import { detectDeviceTarget } from './lib/recommendationAlgorithm.ts';
import {
  fetchPlayerProgress,
  fetchPublishedGamesFromFirestore,
  syncLikeToFirestore,
  syncPlayerProfile,
  syncRecentPlayToFirestore,
} from './lib/firestoreSync.ts';
import { UI_COPY } from './lib/i18n.ts';
import { Header } from './components/Header.tsx';
import { StorefrontHome } from './components/StorefrontHome.tsx';
import { GamePlayerPage } from './components/GamePlayerPage.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { StartupLaunchPopups } from './components/StartupLaunchPopups.tsx';

type RouteState =
  | { view: 'home' }
  | { view: 'play'; gameId: string }
  | { view: 'admin' };

const GUEST_LIKES_KEY = 'mo_games_guest_likes';
const GUEST_RECENT_KEY = 'mo_games_guest_recent';

function parseRoute(pathname: string): RouteState {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return { view: 'admin' };
  }
  const playMatch = pathname.match(/^\/play\/([a-zA-Z0-9_\-]+)$/);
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
  const [siteSettings, setSiteSettings] = useState<SiteSettings | null>(null);
  const [ads, setAds] = useState<GameAdRecord[]>([]);
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Player Google Auth & Progress state
  const [playerUser, setPlayerUser] = useState<User | null>(null);
  const [playerSyncBusy, setPlayerSyncBusy] = useState(false);
  const [playerAuthError, setPlayerAuthError] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set(readGuestLikes()));
  const [recentPlays, setRecentPlays] = useState<RecentPlayEntry[]>(() => readGuestRecent());
  const [sortMode, setSortMode] = useState<CatalogSortMode>('smart');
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

  // Listen to browser navigation
  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Track Player Google Auth & sync progress with Firestore
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user || !user.emailVerified) {
        setPlayerUser(null);
        return;
      }
      setPlayerUser(user);
      setPlayerAuthError(null);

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
          await syncPlayerProfile(user, totalPlays, lastPlayedId).catch(() => undefined);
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
        }, 80);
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
      await signInWithPopup(auth, googleProvider);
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
      await signOut(auth);
      setPlayerUser(null);
    } finally {
      setPlayerSyncBusy(false);
    }
  }, []);

  const handleToggleLike = useCallback(
    (gameId: string) => {
      const currentlyLiked = likedIds.has(gameId);
      const nextLiked = !currentlyLiked;
      const action = nextLiked ? 'like' : 'unlike';

      const nextSet = new Set(likedIds);
      if (nextLiked) {
        nextSet.add(gameId);
      } else {
        nextSet.delete(gameId);
      }
      setLikedIds(nextSet);
      writeGuestLikes(nextSet);

      setGames((prev) =>
        prev.map((g) =>
          g.id === gameId
            ? {
                ...g,
                likesCount: Math.max(0, (g.likesCount || 0) + (nextLiked ? 1 : -1)),
              }
            : g
        )
      );

      toggleGameLike(gameId, action)
        .then((serverLikesCount) => {
          setGames((prev) =>
            prev.map((g) =>
              g.id === gameId ? { ...g, likesCount: serverLikesCount } : g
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
    [likedIds, playerUser]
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

  const t = UI_COPY[lang];

  if (route.view === 'admin') {
    return (
      <AdminDashboard
        lang={lang}
        onToggleLang={toggleLang}
        onBackHome={() => navigate('/')}
        onCatalogUpdated={() => void loadGames()}
      />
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
          ads={ads}
          siteSettings={siteSettings}
          likedIds={likedIds}
          recentPlays={recentPlays}
          deviceTarget={deviceTarget}
          lang={lang}
          onToggleLang={toggleLang}
          onBackHome={() => navigate('/')}
          onNavigateGame={(id) => navigate(`/play/${id}`)}
          onToggleLike={handleToggleLike}
          onPlayRecorded={handlePlayRecorded}
          onOpenSupport={() => setSupportModalOpen(true)}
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
      </>
    );
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#090C12] text-slate-100 flex flex-col">
      <Header
        lang={lang}
        siteSettings={siteSettings}
        onNavigate={navigate}
        onJumpSection={handleJumpSection}
        onOpenSupport={() => setSupportModalOpen(true)}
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

      <div className="flex-1">
        <StorefrontHome
          games={games}
          loading={loading}
          error={error}
          lang={lang}
          deviceTarget={deviceTarget}
          playerUser={playerUser}
          playerSyncBusy={playerSyncBusy}
          playerAuthError={playerAuthError}
          likedIds={likedIds}
          recentPlays={recentPlays}
          sortMode={sortMode}
          onChangeSortMode={setSortMode}
          onToggleLike={handleToggleLike}
          onPlayerGoogleSignIn={() => void handlePlayerGoogleSignIn()}
          onPlayerSignOut={() => void handlePlayerSignOut()}
          onToggleLang={toggleLang}
          onPlayGame={(id) => navigate(`/play/${id}`)}
          onNavigateAdmin={() => navigate('/admin')}
        />
      </div>

      <footer className="border-t border-white/8 bg-[#090C12]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>{t.footerCopy}</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={toggleLang}
              className="hover:text-slate-100 transition-colors cursor-pointer"
            >
              {lang === 'ar' ? 'English' : 'العربية'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="hover:text-slate-100 transition-colors cursor-pointer"
            >
              {t.navAdmin}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
