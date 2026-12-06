import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type FieldValue,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export interface UserSavePayload {
  uid: string;
  playerName: string;
  email: string;
  authProvider: 'google';
  lang: 'en' | 'es';
  voiceEnabled: boolean;
  wallet: number;
  tickets: number;
  unlockedLevel: number;
  invitedCount: number;
  shareBonusClaimed: boolean;
  lastLeaderboardRank: number;
  dailyAds: { date: string; count: number };
  unlocked: {
    outfit: string[];
    headgear: string[];
    back: string[];
    color: string[];
  };
  equipped: {
    gender: 'male' | 'female';
    outfit: string;
    maleOutfit: string;
    femaleOutfit: string;
    headgear: string;
    back: string;
    color: string;
  };
  upgrades: {
    speed: number;
    jump: number;
    spin: number;
    magnet: number;
    extraHeart: number;
    shield: number;
    crateBonus: number;
  };
  stats: {
    cratesSmashed: number;
    chestsFound: number;
    lifetimeCoins: number;
    tntSurvived: number;
    levelsCleared: number[];
    champion: boolean;
  };
  completedLevels: Record<string, unknown>;
  claimedAchievements: string[];
  claimedPerfectionMilestones: number[];
  claimedRealmRecords: number[];
  redeemedHistory: Array<{
    tierId: string;
    name: string;
    tickets: number;
    email: string;
    ts: number;
  }>;
  createdAt?: FieldValue | unknown;
  updatedAt?: FieldValue | unknown;
}

export interface LeaderboardEntryPayload {
  uid: string;
  playerName: string;
  realmIdx: number;
  level: number;
  perfectStars: number;
  bestTime: number;
  score: number;
  createdAt?: FieldValue | unknown;
  updatedAt?: FieldValue | unknown;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function fetchUserSave(uid: string): Promise<UserSavePayload | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserSavePayload) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserSave(
  uid: string,
  payload: Omit<UserSavePayload, 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}`;
  const cleanName = (payload.playerName || 'Explorer').trim().slice(0, 18) || 'Explorer';
  const sanitizedBase = {
    playerName: cleanName,
    email: (payload.email || '').slice(0, 160),
    authProvider: 'google' as const,
    lang: (payload.lang === 'es' ? 'es' : 'en') as 'en' | 'es',
    voiceEnabled: Boolean(payload.voiceEnabled),
    wallet: Math.min(100000000, Math.max(0, Math.floor(payload.wallet || 0))),
    tickets: Math.min(100000000, Math.max(0, Math.floor(payload.tickets || 0))),
    unlockedLevel: Math.min(99, Math.max(0, Math.floor(payload.unlockedLevel || 0))),
    invitedCount: Math.min(100000, Math.max(0, Math.floor(payload.invitedCount || 0))),
    shareBonusClaimed: Boolean(payload.shareBonusClaimed),
    lastLeaderboardRank: Math.min(100000, Math.max(1, Math.floor(payload.lastLeaderboardRank || 15))),
    dailyAds: {
      date: String(payload.dailyAds?.date || '').slice(0, 16),
      count: Math.min(20, Math.max(0, Math.floor(payload.dailyAds?.count || 0))),
    },
    unlocked: {
      outfit: (payload.unlocked?.outfit || []).slice(0, 64).map((x) => String(x).slice(0, 48)),
      headgear: (payload.unlocked?.headgear || []).slice(0, 32).map((x) => String(x).slice(0, 48)),
      back: (payload.unlocked?.back || []).slice(0, 32).map((x) => String(x).slice(0, 48)),
      color: (payload.unlocked?.color || []).slice(0, 32).map((x) => String(x).slice(0, 24)),
    },
    equipped: {
      gender: (payload.equipped?.gender === 'female' ? 'female' : 'male') as 'male' | 'female',
      outfit: String(payload.equipped?.outfit || 'casual_orig').slice(0, 48),
      maleOutfit: String(payload.equipped?.maleOutfit || 'casual_orig').slice(0, 48),
      femaleOutfit: String(payload.equipped?.femaleOutfit || 'school_orig').slice(0, 48),
      headgear: String(payload.equipped?.headgear || 'none').slice(0, 48),
      back: String(payload.equipped?.back || 'none').slice(0, 48),
      color: String(payload.equipped?.color || '#1dd3b0').slice(0, 24),
    },
    upgrades: {
      speed: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.speed || 1))),
      jump: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.jump || 1))),
      spin: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.spin || 1))),
      magnet: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.magnet || 1))),
      extraHeart: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.extraHeart || 1))),
      shield: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.shield || 1))),
      crateBonus: Math.min(20, Math.max(1, Math.floor(payload.upgrades?.crateBonus || 1))),
    },
    stats: {
      cratesSmashed: Math.min(10000000, Math.max(0, Math.floor(payload.stats?.cratesSmashed || 0))),
      chestsFound: Math.min(10000000, Math.max(0, Math.floor(payload.stats?.chestsFound || 0))),
      lifetimeCoins: Math.min(1000000000, Math.max(0, Math.floor(payload.stats?.lifetimeCoins || 0))),
      tntSurvived: Math.min(10000000, Math.max(0, Math.floor(payload.stats?.tntSurvived || 0))),
      levelsCleared: (payload.stats?.levelsCleared || []).slice(0, 100).map((n) => Math.floor(Number(n) || 0)),
      champion: Boolean(payload.stats?.champion),
    },
    completedLevels: Object.fromEntries(Object.entries(payload.completedLevels || {}).slice(0, 100)),
    claimedAchievements: (payload.claimedAchievements || []).slice(0, 64).map((x) => String(x).slice(0, 64)),
    claimedPerfectionMilestones: (payload.claimedPerfectionMilestones || []).slice(0, 32).map((n) => Math.floor(Number(n) || 0)),
    claimedRealmRecords: (payload.claimedRealmRecords || []).slice(0, 16).map((n) => Math.floor(Number(n) || 0)),
    redeemedHistory: (payload.redeemedHistory || []).slice(-50),
  };

  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...sanitizedBase,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...sanitizedBase,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveLeaderboardEntry(
  uid: string,
  entry: Omit<LeaderboardEntryPayload, 'uid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `leaderboard/${uid}`;
  const cleanEntry = {
    playerName: (entry.playerName || 'Explorer').trim().slice(0, 18) || 'Explorer',
    realmIdx: Math.min(6, Math.max(0, Math.floor(entry.realmIdx || 0))),
    level: Math.min(100, Math.max(1, Math.floor(entry.level || 1))),
    perfectStars: Math.min(100, Math.max(0, Math.floor(entry.perfectStars || 0))),
    bestTime: Math.min(360000, Math.max(0, Number(entry.bestTime || 0))),
    score: Math.min(100000000, Math.max(0, Math.floor(entry.score || 0))),
  };
  try {
    const ref = doc(db, 'leaderboard', uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        ...cleanEntry,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...cleanEntry,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboardTop(): Promise<LeaderboardEntryPayload[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('score', '>=', 0),
      orderBy('score', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LeaderboardEntryPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeLeaderboardTop(
  authReady: boolean,
  user: User | null,
  onEntries: (entries: LeaderboardEntryPayload[]) => void,
): Unsubscribe | undefined {
  if (!authReady || !user) return undefined;
  const path = 'leaderboard';
  const liveQuery = query(
    collection(db, path),
    where('score', '>=', 0),
    orderBy('score', 'desc'),
    limit(25),
  );
  return onSnapshot(
    liveQuery,
    (snapshot) => {
      onEntries(snapshot.docs.map((d) => d.data() as LeaderboardEntryPayload));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function deleteUserCloudData(uid: string): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, userPath);
  }
}
