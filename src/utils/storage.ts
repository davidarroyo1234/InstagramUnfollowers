import { Timings } from '../model/timings';
import {
  DAILY_UNFOLLOW_STORAGE_KEY,
  DEFAULT_DAILY_UNFOLLOW_LIMIT,
  DEFAULT_TIME_BETWEEN_SEARCH_CYCLES,
  DEFAULT_TIME_BETWEEN_UNFOLLOWS,
  DEFAULT_TIME_TO_WAIT_AFTER_FIVE_SEARCH_CYCLES,
  DEFAULT_TIME_TO_WAIT_AFTER_FIVE_UNFOLLOWS,
  FOLLOWERS_HISTORY_STORAGE_KEY_PREFIX,
  FOLLOWERS_SNAPSHOT_STORAGE_KEY_PREFIX,
  MAX_HISTORY_EVENTS,
  SCAN_FOLLOWERS_STORAGE_KEY,
  TIMINGS_STORAGE_KEY,
} from '../constants/constants';
import { FollowersSnapshot, HistoryEvent, SnapshotUser } from '../model/audience';
import { UserNode } from '../model/user';

export const DEFAULT_TIMINGS: Timings = {
  timeBetweenSearchCycles: DEFAULT_TIME_BETWEEN_SEARCH_CYCLES,
  timeToWaitAfterFiveSearchCycles: DEFAULT_TIME_TO_WAIT_AFTER_FIVE_SEARCH_CYCLES,
  timeBetweenUnfollows: DEFAULT_TIME_BETWEEN_UNFOLLOWS,
  timeToWaitAfterFiveUnfollows: DEFAULT_TIME_TO_WAIT_AFTER_FIVE_UNFOLLOWS,
  dailyUnfollowLimit: DEFAULT_DAILY_UNFOLLOW_LIMIT,
};

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch (e) {
    console.error(`Could not read ${key} from localStorage`, e);
    return fallback;
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Could not write ${key} to localStorage`, e);
  }
}

/* ---------- Timings ---------- */

export function loadTimings(): Timings {
  return { ...DEFAULT_TIMINGS, ...readJSON<Partial<Timings>>(TIMINGS_STORAGE_KEY, {}) };
}

export function saveTimings(timings: Timings): void {
  writeJSON(TIMINGS_STORAGE_KEY, timings);
}

/* ---------- Daily unfollow counter (rolling 24h window) ---------- */

const DAY_MS = 24 * 60 * 60 * 1000;

function loadUnfollowTimestamps(): number[] {
  const now = Date.now();
  return readJSON<number[]>(DAILY_UNFOLLOW_STORAGE_KEY, []).filter(t => now - t < DAY_MS);
}

/** Number of unfollows done in the last 24 hours. */
export function getUnfollowsInLast24h(): number {
  return loadUnfollowTimestamps().length;
}

export function registerUnfollow(): void {
  const timestamps = loadUnfollowTimestamps();
  timestamps.push(Date.now());
  writeJSON(DAILY_UNFOLLOW_STORAGE_KEY, timestamps);
}

/* ---------- Followers scan preference ---------- */

export function loadScanFollowers(): boolean {
  return readJSON<boolean>(SCAN_FOLLOWERS_STORAGE_KEY, true);
}

export function saveScanFollowers(value: boolean): void {
  writeJSON(SCAN_FOLLOWERS_STORAGE_KEY, value);
}

/* ---------- Followers snapshots & history (per account) ---------- */

export function toSnapshotUser(user: UserNode | SnapshotUser): SnapshotUser {
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    profile_pic_url: user.profile_pic_url,
    is_private: user.is_private,
    is_verified: user.is_verified,
  };
}

export function loadFollowersSnapshot(accountId: string): FollowersSnapshot | null {
  return readJSON<FollowersSnapshot | null>(FOLLOWERS_SNAPSHOT_STORAGE_KEY_PREFIX + accountId, null);
}

export function saveFollowersSnapshot(accountId: string, users: readonly UserNode[]): FollowersSnapshot {
  const snapshot: FollowersSnapshot = {
    takenAt: new Date().toISOString(),
    users: users.map(toSnapshotUser),
  };
  writeJSON(FOLLOWERS_SNAPSHOT_STORAGE_KEY_PREFIX + accountId, snapshot);
  return snapshot;
}

export function loadHistory(accountId: string): readonly HistoryEvent[] {
  return readJSON<HistoryEvent[]>(FOLLOWERS_HISTORY_STORAGE_KEY_PREFIX + accountId, []);
}

export function appendHistory(accountId: string, events: readonly HistoryEvent[]): readonly HistoryEvent[] {
  const history = [...events, ...loadHistory(accountId)].slice(0, MAX_HISTORY_EVENTS);
  writeJSON(FOLLOWERS_HISTORY_STORAGE_KEY_PREFIX + accountId, history);
  return history;
}
