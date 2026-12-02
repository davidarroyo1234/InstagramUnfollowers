import { User, UserNode } from "../model/user";
import { UNFOLLOWERS_PER_PAGE, WITHOUT_PROFILE_PICTURE_URL_IDS } from "../constants/constants";
import { ScanningTab } from "../model/scanning-tab";
import { ScanningFilter } from "../model/scanning-filter";
import { UnfollowLogEntry } from "../model/unfollow-log-entry";
import { UnfollowFilter } from "../model/unfollow-filter";
import { isAudienceTab } from "../model/scanning-tab";
import { AudienceData, FollowersSnapshot, HistoryEvent, SnapshotUser } from "../model/audience";
import { MAX_FETCH_RETRIES, RETRY_BASE_DELAY } from "../constants/constants";
import { toSnapshotUser } from "./storage";

export async function copyListToClipboard(nonFollowersList: readonly UserNode[]): Promise<void> {
  const sortedList = [...nonFollowersList].sort((a, b) => (a.username > b.username ? 1 : -1));

  let output = '';
  sortedList.forEach(user => {
    output += user.username + '\n';
  });

  await navigator.clipboard.writeText(output);
  alert('List copied to clipboard!');
}

export function exportToJSON(users: readonly UserNode[]) {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(users, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href",     dataStr);
  downloadAnchorNode.setAttribute("download", "instagram_unfollowers.json");
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
}

function csvCell(value: string | number | boolean): string {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportToCSV(users: readonly UserNode[], fileName = "instagram_unfollowers") {
  const headers = ['username', 'full_name', 'profile_url', 'follows_you', 'you_follow', 'is_verified', 'is_private', 'id'];
  const rows = users.map(user => [
    user.username,
    user.full_name,
    `https://www.instagram.com/${user.username}/`,
    user.follows_viewer,
    user.followed_by_viewer,
    user.is_verified,
    user.is_private,
    user.id,
  ].map(csvCell).join(','));

  // The BOM makes Excel / Google Sheets read accents and emojis correctly.
  const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileName}_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function getMaxPage(nonFollowersList: readonly UserNode[]): number {
  const pageCalc = Math.ceil(nonFollowersList.length / UNFOLLOWERS_PER_PAGE);
  return pageCalc < 1 ? 1 : pageCalc;
}

export function getCurrentPageUnfollowers(nonFollowersList: readonly UserNode[], currentPage: number, sortOrder: 'alphabetical' | 'chronological_desc' | 'chronological_asc' = 'alphabetical'): readonly UserNode[] {
  let list: UserNode[];
  if (sortOrder === 'alphabetical') {
    list = [...nonFollowersList].sort((a, b) => (a.username > b.username ? 1 : -1));
  } else if (sortOrder === 'chronological_asc') {
    list = [...nonFollowersList].reverse();
  } else {
    list = [...nonFollowersList];
  }
  return list.splice(UNFOLLOWERS_PER_PAGE * (currentPage - 1), UNFOLLOWERS_PER_PAGE);
}

export function isWithoutProfilePicture(user: UserNode): boolean {
  return WITHOUT_PROFILE_PICTURE_URL_IDS.some(id => user.profile_pic_url.includes(id));
}

export function parseKeywords(keywords: string): string[] {
  return keywords
    .split(',')
    .map(k => k.trim().toLowerCase())
    .filter(k => k !== '');
}

function matchesAnyKeyword(user: UserNode, keywords: readonly string[]): boolean {
  const haystack = `${user.username} ${user.full_name}`.toLowerCase();
  return keywords.some(k => haystack.includes(k));
}

export function getUsersForDisplay(
  results: readonly UserNode[],
  whitelistedResults: readonly UserNode[],
  currentTab: ScanningTab,
  searchTerm: string,
  filter: ScanningFilter,
  audience: AudienceData,
): readonly UserNode[] {
  const users: UserNode[] = [];
  const audienceTab = isAudienceTab(currentTab);
  const source = audienceTab ? audience[currentTab as "fans" | "lost" | "gained"] : results;
  const whitelistedIds = new Set(whitelistedResults.map(user => user.id));
  const keywords = parseKeywords(filter.keywords);
  for (const result of source) {
    if (!audienceTab) {
      const isWhitelisted = whitelistedIds.has(result.id);
      switch (currentTab) {
        case "non_whitelisted":
          if (isWhitelisted) {
            continue;
          }
          break;
        case "whitelisted":
          if (!isWhitelisted) {
            continue;
          }
          break;
        default:
          break;
      }
      if (!filter.showFollowers && result.follows_viewer) {
        continue;
      }
      if (!filter.showNonFollowers && !result.follows_viewer) {
        continue;
      }
    }
    if (!filter.showPrivate && result.is_private) {
      continue;
    }
    if (!filter.showVerified && result.is_verified) {
      continue;
    }
    if (!filter.showWithOutProfilePicture && isWithoutProfilePicture(result)) {
      continue;
    }
    if (keywords.length > 0) {
      const matches = matchesAnyKeyword(result, keywords);
      if (filter.keywordMode === 'include' && !matches) {
        continue;
      }
      if (filter.keywordMode === 'exclude' && matches) {
        continue;
      }
    }
    const userMatchesSearchTerm =
      result.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      result.full_name.toLowerCase().includes(searchTerm.toLowerCase());
    if (searchTerm !== "" && !userMatchesSearchTerm) {
      continue;
    }
    users.push(result);
  }
  return users;
}

/** Shortcut for the scanning state. */
export function getDisplayedUsers(state: {
  readonly results: readonly UserNode[];
  readonly whitelistedResults: readonly UserNode[];
  readonly currentTab: ScanningTab;
  readonly searchTerm: string;
  readonly filter: ScanningFilter;
  readonly audience: AudienceData;
}): readonly UserNode[] {
  return getUsersForDisplay(
    state.results,
    state.whitelistedResults,
    state.currentTab,
    state.searchTerm,
    state.filter,
    state.audience,
  );
}

export function getUnfollowLogForDisplay(log: readonly UnfollowLogEntry[], searchTerm: string, filter: UnfollowFilter) {
  const entries: UnfollowLogEntry[] = [];
  for (const entry of log) {
    if (!filter.showSucceeded && entry.unfollowedSuccessfully) {
      continue;
    }
    if (!filter.showFailed && !entry.unfollowedSuccessfully) {
      continue;
    }
    const userMatchesSearchTerm = entry.user.username.toLowerCase().includes(searchTerm.toLowerCase());
    if (searchTerm !== "" && !userMatchesSearchTerm) {
      continue;
    }
    entries.push(entry);
  }
  return entries;
}

/**
 * When writing a switch-case with a finite number of cases, use this function in the
 * `default` clause of switch-case statements for exhaustive checking. This will make
 * TS complain until ALL cases are handled. For example, if we have a switch-case
 * in-which we evaluate every possible status of a component's state, if we add this
 * to the default clause and then add a new status to the state type, TS will complain
 * and force us to handle it as well, thus avoiding forgetting it.
 */
export function assertUnreachable(_value: never): never {
  throw new Error('Statement should be unreachable');
}

export function sleep(ms: number): Promise<any> {
  return new Promise(resolve => {
    setTimeout(resolve, ms);
  });
}

export function getCookie(name: string): string | null {
  const value = `; ${document.cookie}`;
  const parts = value.split(`; ${name}=`);
  if (parts.length !== 2) {
    return null;
  }
  return parts.pop()!.split(';').shift()!;
}

export function urlGenerator(nextCode?: string): string {
  const ds_user_id = getCookie('ds_user_id');
  if (nextCode === undefined) {
    // First url
    return `https://www.instagram.com/graphql/query/?query_hash=3dec7e2c57367ef3da3d987d89f9dbc8&variables={"id":"${ds_user_id}","include_reel":"true","fetch_mutual":"false","first":"24"}`;
  }
  return `https://www.instagram.com/graphql/query/?query_hash=3dec7e2c57367ef3da3d987d89f9dbc8&variables={"id":"${ds_user_id}","include_reel":"true","fetch_mutual":"false","first":"24","after":"${nextCode}"}`;
}

export function unfollowUserUrlGenerator(idToUnfollow: string): string {
  return `https://www.instagram.com/web/friendships/${idToUnfollow}/unfollow/`;
}

export function followersUrlGenerator(nextCode?: string): string {
  const ds_user_id = getCookie('ds_user_id');
  const after = nextCode === undefined ? '' : `,"after":"${nextCode}"`;
  return `https://www.instagram.com/graphql/query/?query_hash=c76146de99bb02f6415203be841dd25a&variables={"id":"${ds_user_id}","include_reel":"true","fetch_mutual":"false","first":"24"${after}}`;
}

/**
 * Fetches one page of a followers / following edge. Retries with a growing pause
 * instead of hammering Instagram, and gives up after MAX_FETCH_RETRIES.
 */
export async function fetchEdgePage(
  url: string,
  edge: "edge_follow" | "edge_followed_by",
  onRetry: (attempt: number, waitMs: number) => void,
): Promise<User> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_FETCH_RETRIES; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const json = await response.json();
      const data = json?.data?.user?.[edge] as User | undefined;
      if (data === undefined) {
        throw new Error("Unexpected response from Instagram");
      }
      return data;
    } catch (e) {
      lastError = e;
      console.error(e);
      if (attempt < MAX_FETCH_RETRIES) {
        const waitMs = RETRY_BASE_DELAY * attempt;
        onRetry(attempt, waitMs);
        await sleep(waitMs);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

function snapshotToUserNode(user: SnapshotUser, followingIds: Set<string>, followsViewer: boolean): UserNode {
  return {
    ...user,
    followed_by_viewer: followingIds.has(user.id),
    follows_viewer: followsViewer,
    requested_by_viewer: false,
    reel: null as unknown as UserNode["reel"],
  };
}

/**
 * Compares the fresh followers list with the previous snapshot.
 * `followers` nodes come from the edge_followed_by query.
 */
export function computeAudience(
  following: readonly UserNode[],
  followers: readonly UserNode[],
  previous: FollowersSnapshot | null,
  previousHistory: readonly HistoryEvent[],
): Omit<AudienceData, "followersPercentage" | "followersScanStatus"> & { newEvents: HistoryEvent[] } {
  const followingIds = new Set(following.map(u => u.id));
  const followerIds = new Set(followers.map(u => u.id));

  const fans = followers
    .filter(u => !followingIds.has(u.id))
    .map(u => ({ ...u, follows_viewer: true, followed_by_viewer: false }));

  let lost: UserNode[] = [];
  let gained: UserNode[] = [];
  const newEvents: HistoryEvent[] = [];
  if (previous !== null) {
    const previousIds = new Set(previous.users.map(u => u.id));
    const now = new Date().toISOString();
    lost = previous.users
      .filter(u => !followerIds.has(u.id))
      .map(u => snapshotToUserNode(u, followingIds, false));
    gained = followers
      .filter(u => !previousIds.has(u.id))
      .map(u => ({ ...u, follows_viewer: true, followed_by_viewer: followingIds.has(u.id) }));
    lost.forEach(u => newEvents.push({ type: "lost", detectedAt: now, user: toSnapshotUser(u) }));
    gained.forEach(u => newEvents.push({ type: "gained", detectedAt: now, user: toSnapshotUser(u) }));
  }

  return {
    followers,
    fans,
    lost,
    gained,
    previousSnapshotAt: previous === null ? null : previous.takenAt,
    history: [...newEvents, ...previousHistory],
    newEvents,
  };
}

export function exportHistoryToCSV(history: readonly HistoryEvent[]): void {
  const headers = ['detected_at', 'event', 'username', 'full_name', 'profile_url', 'id'];
  const rows = history.map(e => [
    e.detectedAt,
    e.type === 'lost' ? 'unfollowed_you' : 'followed_you',
    e.user.username,
    e.user.full_name,
    `https://www.instagram.com/${e.user.username}/`,
    e.user.id,
  ].map(csvCell).join(','));
  const csvContent = '\uFEFF' + headers.join(',') + '\n' + rows.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `instagram_followers_history_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
