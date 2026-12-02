import { UserNode } from './user';

/** Minimal user data kept in localStorage snapshots. */
export interface SnapshotUser {
  readonly id: string;
  readonly username: string;
  readonly full_name: string;
  readonly profile_pic_url: string;
  readonly is_private: boolean;
  readonly is_verified: boolean;
}

export interface FollowersSnapshot {
  readonly takenAt: string;
  readonly users: readonly SnapshotUser[];
}

export interface HistoryEvent {
  readonly type: 'lost' | 'gained';
  readonly detectedAt: string;
  readonly user: SnapshotUser;
}

export interface AudienceData {
  /** null while followers have not been scanned (or scan disabled). */
  readonly followers: readonly UserNode[] | null;
  readonly followersPercentage: number;
  readonly followersScanStatus: 'disabled' | 'pending' | 'scanning' | 'done' | 'error';
  /** Followers you don't follow back. */
  readonly fans: readonly UserNode[];
  /** Accounts that stopped following you since the previous snapshot. */
  readonly lost: readonly UserNode[];
  /** Accounts that started following you since the previous snapshot. */
  readonly gained: readonly UserNode[];
  readonly previousSnapshotAt: string | null;
  readonly history: readonly HistoryEvent[];
}

export const EMPTY_AUDIENCE: AudienceData = {
  followers: null,
  followersPercentage: 0,
  followersScanStatus: 'pending',
  fans: [],
  lost: [],
  gained: [],
  previousSnapshotAt: null,
  history: [],
};
