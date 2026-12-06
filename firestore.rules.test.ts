/**
 * Phase 0: Dirty Dozen Security Specification Verification Suite
 * Mirrors the exact invariants enforced in firestore.rules and firebase-blueprint.json
 * so every adversarial payload can be verified against the rules contract.
 */

export interface AuthContext {
  uid: string;
  email_verified: boolean;
}

export interface DirtyPayloadCase {
  id: number;
  name: string;
  collection: 'users' | 'leaderboard';
  operation: 'get' | 'list' | 'create' | 'update';
  targetDocId: string;
  auth: AuthContext | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_ID_RE = /^[a-zA-Z0-9_\-]+$/;

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_RE.test(id);
}

export function validateLeaderboardWrite(
  auth: AuthContext | null,
  docId: string,
  data: Record<string, unknown>,
  nowMarker: symbol,
  existing?: Record<string, unknown>,
): boolean {
  if (!auth || !auth.email_verified || auth.uid !== docId || !isValidId(docId)) return false;
  const keys = Object.keys(data);
  const allowed = ['uid', 'playerName', 'realmIdx', 'level', 'perfectStars', 'bestTime', 'score', 'createdAt', 'updatedAt'];
  if (!allowed.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) return false;
  if (data.uid !== auth.uid || data.uid !== docId) return false;
  if (typeof data.playerName !== 'string' || data.playerName.length < 1 || data.playerName.length > 18) return false;
  if (!Number.isInteger(data.realmIdx) || (data.realmIdx as number) < 0 || (data.realmIdx as number) > 6) return false;
  if (!Number.isInteger(data.level) || (data.level as number) < 1 || (data.level as number) > 100) return false;
  if (!Number.isInteger(data.perfectStars) || (data.perfectStars as number) < 0 || (data.perfectStars as number) > 100) return false;
  if (typeof data.bestTime !== 'number' || data.bestTime < 0 || data.bestTime > 360000) return false;
  if (!Number.isInteger(data.score) || (data.score as number) < 0 || (data.score as number) > 100000000) return false;
  if (data.updatedAt !== nowMarker) return false;
  if (!existing) {
    if (data.createdAt !== nowMarker) return false;
  } else {
    if (data.createdAt !== existing.createdAt || data.uid !== existing.uid) return false;
  }
  return true;
}

export const SERVER_TIME = Symbol('request.time');

export const DIRTY_DOZEN_CASES: DirtyPayloadCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on /users',
    collection: 'users',
    operation: 'create',
    targetDocId: 'victim_uid',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { uid: 'victim_uid', playerName: 'Spoofer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow / Ghost Field Injection (isAdmin: true)',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'attacker_uid',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      playerName: 'Hacker',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 100,
      isAdmin: true,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified Email Bypass',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'unverified_uid',
    auth: { uid: 'unverified_uid', email_verified: false },
    payload: {
      uid: 'unverified_uid',
      playerName: 'Unverified',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 100,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'ID Poisoning (>128 chars)',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'a'.repeat(250),
    auth: { uid: 'a'.repeat(250), email_verified: true },
    payload: { uid: 'a'.repeat(250) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'PII Scrape Attempt on /users',
    collection: 'users',
    operation: 'list',
    targetDocId: '*',
    auth: { uid: 'attacker_uid', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthenticated Write',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'anon_1',
    auth: null,
    payload: { uid: 'anon_1', score: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Array Flooding on claimedAchievements',
    collection: 'users',
    operation: 'create',
    targetDocId: 'attacker_uid',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: { uid: 'attacker_uid', claimedAchievements: Array.from({ length: 200 }, (_, i) => `ach_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'String Overflow on playerName (>18 chars)',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'attacker_uid',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'attacker_uid',
      playerName: 'X'.repeat(64),
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 100,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable createdAt Overwrite',
    collection: 'leaderboard',
    operation: 'update',
    targetDocId: 'owner_uid',
    auth: { uid: 'owner_uid', email_verified: true },
    payload: {
      uid: 'owner_uid',
      playerName: 'Owner',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 100,
      createdAt: '1999-01-01T00:00:00Z',
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged Client Timestamp',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'owner_uid',
    auth: { uid: 'owner_uid', email_verified: true },
    payload: {
      uid: 'owner_uid',
      playerName: 'Owner',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 100,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning (Negative Score)',
    collection: 'leaderboard',
    operation: 'create',
    targetDocId: 'owner_uid',
    auth: { uid: 'owner_uid', email_verified: true },
    payload: {
      uid: 'owner_uid',
      playerName: 'Owner',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: -500,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-Owner Leaderboard Overwrite',
    collection: 'leaderboard',
    operation: 'update',
    targetDocId: 'victim_uid',
    auth: { uid: 'attacker_uid', email_verified: true },
    payload: {
      uid: 'victim_uid',
      playerName: 'Victim',
      realmIdx: 0,
      level: 1,
      perfectStars: 0,
      bestTime: 10,
      score: 0,
      createdAt: SERVER_TIME,
      updatedAt: SERVER_TIME,
    },
    expected: 'PERMISSION_DENIED',
  },
];
