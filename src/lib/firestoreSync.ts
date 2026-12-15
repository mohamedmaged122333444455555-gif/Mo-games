import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  normalizeDeviceCompatibility,
  normalizeGameOrientation,
} from '../types/game.ts';
import type { GameRecord, RecentPlayEntry } from '../types/game.ts';

export interface PlayerCloudProgress {
  likedIds: string[];
  recentPlays: RecentPlayEntry[];
  totalPlays: number;
  lastPlayedGameId: string;
}

export async function fetchPublishedGamesFromFirestore(): Promise<GameRecord[]> {
  const path = 'games';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title || ''),
        description: String(data.description || ''),
        developerName: typeof data.developerName === 'string' ? data.developerName : '',
        version: typeof data.version === 'string' ? data.version : '',
        releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes : '',
        category: data.category,
        coverUrl: String(data.coverUrl || ''),
        entryUrl: String(data.entryUrl || ''),
        zipFileName: String(data.zipFileName || 'game.zip'),
        zipSizeBytes: Number(data.zipSizeBytes) || 0,
        fileCount: Number(data.fileCount) || 1,
        status: data.status === 'hidden' ? 'hidden' : 'published',
        orientation: normalizeGameOrientation(data.orientation),
        deviceCompatibility: normalizeDeviceCompatibility(data.deviceCompatibility),
        sortOrder: Number(data.sortOrder) || 0,
        playsCount: Number(data.playsCount) || 0,
        likesCount: Number(data.likesCount) || 0,
        dislikesCount: Number(data.dislikesCount) || 0,
        impressionsCount: Number(data.impressionsCount) || 0,
        totalPlayDurationSec: Number(data.totalPlayDurationSec) || 0,
        playSessionsCount: Number(data.playSessionsCount) || 0,
        maxPlayDurationSec: Number(data.maxPlayDurationSec) || 0,
        reportsCount: Number(data.reportsCount) || 0,
        ownerUid: String(data.ownerUid || ''),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
        updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : new Date().toISOString(),
      } as GameRecord;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPlayerProgress(uid: string): Promise<PlayerCloudProgress> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== uid) {
    return { likedIds: [], recentPlays: [], totalPlays: 0, lastPlayedGameId: '' };
  }

  let totalPlays = 0;
  let lastPlayedGameId = '';
  const profilePath = `users/${uid}`;
  try {
    const profileSnap = await getDoc(doc(db, 'users', uid));
    if (profileSnap.exists()) {
      const data = profileSnap.data();
      totalPlays = Math.max(0, Math.floor(Number(data.totalPlays) || 0));
      lastPlayedGameId = String(data.lastPlayedGameId || '');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  const recentPath = `users/${uid}/recentPlays`;
  let recentPlays: RecentPlayEntry[] = [];
  try {
    const recentQ = query(
      collection(db, 'users', uid, 'recentPlays'),
      orderBy('lastPlayedAt', 'desc'),
      limit(20)
    );
    const recentSnap = await getDocs(recentQ);
    recentPlays = recentSnap.docs.map((d) => {
      const data = d.data();
      return {
        gameId: String(data.gameId || d.id),
        title: String(data.title || ''),
        category: data.category,
        coverUrl: String(data.coverUrl || ''),
        playCount: Math.max(1, Math.floor(Number(data.playCount) || 1)),
        lastPlayedAt: data.lastPlayedAt?.toDate
          ? data.lastPlayedAt.toDate().toISOString()
          : new Date().toISOString(),
      } as RecentPlayEntry;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, recentPath);
  }

  const likesPath = `users/${uid}/likedGames`;
  let likedIds: string[] = [];
  try {
    const likesQ = query(collection(db, 'users', uid, 'likedGames'), limit(200));
    const likesSnap = await getDocs(likesQ);
    likedIds = likesSnap.docs.map((d) => String(d.data().gameId || d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, likesPath);
  }

  return {
    likedIds,
    recentPlays,
    totalPlays,
    lastPlayedGameId,
  };
}

export async function checkFirestoreUsernameAvailable(
  usernameKey: string
): Promise<boolean> {
  if (!usernameKey) return false;
  const path = `usernames/${usernameKey}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', usernameKey));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function reserveUsernameInFirestore(
  user: User,
  username: string,
  usernameLower: string,
  usernameSkeleton: string
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `usernames/${usernameLower}`;
  try {
    const existing = await getDoc(doc(db, 'usernames', usernameLower));
    if (existing.exists()) {
      if (existing.data().uid === user.uid) return;
      throw new Error('USERNAME_TAKEN');
    }
    await setDoc(doc(db, 'usernames', usernameLower), {
      username,
      usernameLower,
      usernameSkeleton,
      uid: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncPlayerProfile(
  user: User,
  totalPlays: number,
  lastPlayedGameId: string,
  username?: string
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  const displayName = (user.displayName || user.email || 'Player').trim().slice(0, 120) || 'Player';
  const photoUrl = (user.photoURL || '').slice(0, 1000);
  const safeTotalPlays = Math.max(0, Math.floor(Number(totalPlays) || 0));
  const safeLastId = (lastPlayedGameId || '').slice(0, 128);
  const safeUsername = typeof username === 'string' ? username.trim().slice(0, 24) : '';

  try {
    const payload: Record<string, unknown> = {
      displayName,
      photoUrl,
      totalPlays: safeTotalPlays,
      lastPlayedGameId: safeLastId,
      updatedAt: serverTimestamp(),
    };
    if (safeUsername) {
      payload.username = safeUsername;
    }
    await setDoc(doc(db, 'users', user.uid), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncRecentPlayToFirestore(
  uid: string,
  entry: RecentPlayEntry
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== uid) return;

  const path = `users/${uid}/recentPlays/${entry.gameId}`;
  const safeTitle = (entry.title || 'Game').trim().slice(0, 120) || 'Game';
  const safeCoverUrl = (entry.coverUrl || '/placeholder').trim().slice(0, 1000) || '/placeholder';
  const safePlayCount = Math.max(1, Math.floor(Number(entry.playCount) || 1));

  try {
    await setDoc(doc(db, 'users', uid, 'recentPlays', entry.gameId), {
      gameId: entry.gameId,
      title: safeTitle,
      category: entry.category,
      coverUrl: safeCoverUrl,
      playCount: safePlayCount,
      lastPlayedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncLikeToFirestore(
  uid: string,
  gameId: string,
  liked: boolean
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || user.uid !== uid) return;

  const path = `users/${uid}/likedGames/${gameId}`;
  try {
    if (liked) {
      await setDoc(doc(db, 'users', uid, 'likedGames', gameId), {
        gameId,
        likedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'users', uid, 'likedGames', gameId));
    }
  } catch (error) {
    handleFirestoreError(error, liked ? OperationType.CREATE : OperationType.DELETE, path);
  }
}
