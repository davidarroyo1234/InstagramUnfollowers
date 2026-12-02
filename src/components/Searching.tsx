import React from "react";
import { getCurrentPageUnfollowers, getMaxPage, getDisplayedUsers, isWithoutProfilePicture } from "../utils/utils";
import { State } from "../model/state";
import { UserNode } from "../model/user";
import { WHITELISTED_RESULTS_STORAGE_KEY } from "../constants/constants";
import { exportHistoryToCSV } from "../utils/utils";
import { isAudienceTab, ScanningTab } from "../model/scanning-tab";


export interface SearchingProps {
  state: State;
  setState: (state: State) => void;
  scanningPaused: boolean;
  pauseScan: () => void;
  handleScanFilter: (e: React.ChangeEvent<HTMLInputElement>) => void;
  toggleUser: (checked: boolean, user: UserNode) => void;
  UserCheckIcon: React.FC;
  UserUncheckIcon: React.FC;
}

export const Searching = ({
  state,
  setState,
  scanningPaused,
  pauseScan,
  handleScanFilter,
  toggleUser,
  UserCheckIcon,
  UserUncheckIcon,
}: SearchingProps) => {
  if (state.status !== "scanning") {
    return null;
  }

  const usersForDisplay = getDisplayedUsers(state);
  let currentLetter = "";
  const audienceTab = isAudienceTab(state.currentTab);
  const { audience } = state;

  const switchTab = (tab: ScanningTab) => {
    if (state.currentTab === tab) {
      return;
    }
    setState({ ...state, currentTab: tab, page: 1, selectedResults: [] });
  };

  const onKeywordsChange = (keywords: string, keywordMode = state.filter.keywordMode) => {
    setState({
      ...state,
      page: 1,
      // Avoid keeping selected users that are no longer visible.
      selectedResults: [],
      filter: { ...state.filter, keywords, keywordMode },
    });
  };

  const followersStatusText = (() => {
    switch (audience.followersScanStatus) {
      case "disabled":
        return "Followers scan is off (enable it in Settings).";
      case "pending":
        return "Followers scan starts after the following scan.";
      case "scanning":
        return `Scanning followers... ${audience.followersPercentage}%`;
      case "error":
        return "Followers scan failed. Try again later.";
      case "done":
        return audience.previousSnapshotAt === null
          ? "First snapshot saved. Next scan will show who unfollowed you."
          : `Compared with scan of ${new Date(audience.previousSnapshotAt).toLocaleString()}.`;
      default:
        return "";
    }
  })();

  const onNewLetter = (firstLetter: string) => {
    currentLetter = firstLetter;
    return <div className="alphabet-character">{currentLetter}</div>;
  };

  return (
    <section className="flex">
      <aside className="app-sidebar">
        <menu className="flex column m-clear p-clear">
          <p>Filter</p>
          {!audienceTab && (<>
          <label className="badge m-small">
            <input
              type="checkbox"
              name="showNonFollowers"
              checked={state.filter.showNonFollowers}
              onChange={handleScanFilter}
            />
            &nbsp;Non-Followers
          </label>
          <label className="badge m-small">
            <input
              type="checkbox"
              name="showFollowers"
              checked={state.filter.showFollowers}
              onChange={handleScanFilter}
            />
            &nbsp;Followers
          </label>
          </>)}
          <label className="badge m-small">
            <input
              type="checkbox"
              name="showVerified"
              checked={state.filter.showVerified}
              onChange={handleScanFilter}
            />
            &nbsp;Verified
          </label>
          <label className="badge m-small">
            <input
              type="checkbox"
              name="showPrivate"
              checked={state.filter.showPrivate}
              onChange={handleScanFilter}
            />
            &nbsp;Private
          </label>
          <label className="badge m-small">
            <input
              type="checkbox"
              name="showWithOutProfilePicture"
              checked={state.filter.showWithOutProfilePicture}
              onChange={handleScanFilter}
            />
            &nbsp;Without Profile Picture
          </label>
          <hr className="sidebar-divider" />
          <p>Keywords</p>
          <input
            type="text"
            className="keyword-input"
            placeholder="dj, records, techno"
            value={state.filter.keywords}
            onChange={e => onKeywordsChange(e.currentTarget.value)}
          />
          <div className="flex gap-small">
            <label className="badge m-small">
              <input
                type="radio"
                name="keywordMode"
                checked={state.filter.keywordMode === 'include'}
                onChange={() => onKeywordsChange(state.filter.keywords, 'include')}
              />
              &nbsp;Show
            </label>
            <label className="badge m-small">
              <input
                type="radio"
                name="keywordMode"
                checked={state.filter.keywordMode === 'exclude'}
                onChange={() => onKeywordsChange(state.filter.keywords, 'exclude')}
              />
              &nbsp;Hide
            </label>
          </div>
          <hr className="sidebar-divider" />
          {audienceTab ? (
            <div className="audience-panel">
              <p>Audience</p>
              <p className="fs-small">{followersStatusText}</p>
              {audience.followers !== null && <p>Followers: {audience.followers.length}</p>}
              <button
                className="button-secondary"
                disabled={audience.history.length === 0}
                onClick={() => exportHistoryToCSV(audience.history)}
              >
                Export history CSV ({audience.history.length})
              </button>
            </div>
          ) : (<>
          <p>Smart Select</p>
          <div className="flex column gap-small">
            <button
              className="button-secondary"
              onClick={() => {
                const verifiedUsers = usersForDisplay.filter(u => u.is_verified);
                const currentIds = new Set(state.selectedResults.map(u => u.id));
                const toAdd = verifiedUsers.filter(u => !currentIds.has(u.id));
                setState({ ...state, selectedResults: [...state.selectedResults, ...toAdd] });
              }}
            >
              Select Verified
            </button>
            <button
              className="button-secondary"
              onClick={() => {
                const privateUsers = usersForDisplay.filter(u => u.is_private);
                const currentIds = new Set(state.selectedResults.map(u => u.id));
                const toAdd = privateUsers.filter(u => !currentIds.has(u.id));
                setState({ ...state, selectedResults: [...state.selectedResults, ...toAdd] });
              }}
            >
              Select Private
            </button>
            <button
              className="button-secondary"
              onClick={() => {
                const noPicUsers = usersForDisplay.filter(u => isWithoutProfilePicture(u));
                const currentIds = new Set(state.selectedResults.map(u => u.id));
                const toAdd = noPicUsers.filter(u => !currentIds.has(u.id));
                setState({ ...state, selectedResults: [...state.selectedResults, ...toAdd] });
              }}
            >
              Select No Profile Pic
            </button>
            <button
              className="button-secondary danger-text"
              onClick={() => setState({ ...state, selectedResults: [] })}
            >
              Clear Selection
            </button>
          </div>
          </>)}
        </menu>
        <div className="sidebar-stats">
          <p>Displayed: {usersForDisplay.length}</p>
          <p>Total: {state.results.length}</p>
          <p className="whitelist-counter">
            <span className="whitelist-badge">★</span> Whitelisted: {state.whitelistedResults.length}
          </p>
        </div>
        <button
          className="button-secondary"
          onClick={() => {
            const next = state.filter.sortOrder === 'alphabetical'
              ? 'chronological_desc' as const
              : state.filter.sortOrder === 'chronological_desc'
                ? 'chronological_asc' as const
                : 'alphabetical' as const;
            setState({ ...state, page: 1, filter: { ...state.filter, sortOrder: next } });
          }}
        >
          {state.filter.sortOrder === 'alphabetical' && 'Sort: A-Z'}
          {state.filter.sortOrder === 'chronological_desc' && 'Sort: Newest First'}
          {state.filter.sortOrder === 'chronological_asc' && 'Sort: Oldest First'}
        </button>
        {/* Scan controls */}
        {state.percentage < 100 && (
          <div className="controls">
            <button
              className="button-control button-pause"
              onClick={pauseScan}
            >
              {scanningPaused ? "Resume" : "Pause"}
            </button>
          </div>
        )}
        <div className="sidebar-pagination">
          <p>Pages</p>
          <div className="pagination-controls">
            <a
              onClick={() => {
                if (state.page - 1 > 0) {
                  setState({
                    ...state,
                    page: state.page - 1,
                  });
                }
              }}
              className="p-medium"
            >
              ❮
            </a>
            <span>
              {state.page}&nbsp;/&nbsp;{getMaxPage(usersForDisplay)}
            </span>
            <a
              onClick={() => {
                if (state.page < getMaxPage(usersForDisplay)) {
                  setState({
                    ...state,
                    page: state.page + 1,
                  });
                }
              }}
              className="p-medium"
            >
              ❯
            </a>
          </div>
        </div>
        {!audienceTab && <button
          className="unfollow"
          onClick={() => {
            if (!confirm("Are you sure?")) {
              return;
            }
            //TODO TEMP until types are properly fixed
            // @ts-ignore
            setState(prevState => {
              if (prevState.status !== "scanning") {
                return prevState;
              }
              if (prevState.selectedResults.length === 0) {
                alert("Must select at least a single user to unfollow");
                return prevState;
              }
              const newState: State = {
                ...prevState,
                status: "unfollowing",
                percentage: 0,
                results: prevState.results,
                whitelistedResults: prevState.whitelistedResults,
                unfollowLog: [],
                filter: {
                  showSucceeded: true,
                  showFailed: true,
                },
              };
              return newState;
            });
          }}
        >
          UNFOLLOW ({state.selectedResults.length})
        </button>}
      </aside>
      <article className="results-container">
        <nav className="tabs-container">
          <div
            className={`tab ${state.currentTab === "non_whitelisted" ? "tab-active" : ""}`}
            onClick={() => switchTab("non_whitelisted")}
          >
            Non-Whitelisted
          </div>
          <div
            className={`tab ${state.currentTab === "whitelisted" ? "tab-active" : ""}`}
            onClick={() => switchTab("whitelisted")}
          >
            Whitelisted
          </div>
          <div
            className={`tab ${state.currentTab === "fans" ? "tab-active" : ""}`}
            title="Follow you, you don't follow them"
            onClick={() => switchTab("fans")}
          >
            Fans ({audience.fans.length})
          </div>
          <div
            className={`tab ${state.currentTab === "lost" ? "tab-active" : ""}`}
            title="Stopped following you since your previous scan"
            onClick={() => switchTab("lost")}
          >
            Unfollowed you ({audience.lost.length})
          </div>
          <div
            className={`tab ${state.currentTab === "gained" ? "tab-active" : ""}`}
            title="Started following you since your previous scan"
            onClick={() => switchTab("gained")}
          >
            New ({audience.gained.length})
          </div>
        </nav>
        {(() => {
          const positionMap = new Map(state.results.map((u, i) => [u.id, i + 1]));
          return getCurrentPageUnfollowers(usersForDisplay, state.page, state.filter.sortOrder).map(user => {
          const firstLetter = user.username.substring(0, 1).toUpperCase();
          return (
            <>
              {state.filter.sortOrder === 'alphabetical' && firstLetter !== currentLetter && onNewLetter(firstLetter)}
              <label className="result-item">
                <div className="flex grow align-center">
                  <div
                    className="avatar-container"
                    onClick={(e: React.MouseEvent<HTMLDivElement>) => {
                      // Prevent selecting result when trying to add to whitelist.
                      e.preventDefault();
                      e.stopPropagation();
                      if (isAudienceTab(state.currentTab)) {
                        return;
                      }
                      let whitelistedResults: readonly UserNode[] = [];
                      switch (state.currentTab) {
                        case "non_whitelisted":
                          whitelistedResults = [...state.whitelistedResults, user];
                          break;

                        case "whitelisted":
                          whitelistedResults = state.whitelistedResults.filter(
                            result => result.id !== user.id,
                          );
                          break;

                        default:
                          return;
                      }
                      localStorage.setItem(
                        WHITELISTED_RESULTS_STORAGE_KEY,
                        JSON.stringify(whitelistedResults),
                      );
                      setState({ ...state, whitelistedResults });
                    }}
                  >
                    <img
                      className="avatar"
                      alt={user.username}
                      src={user.profile_pic_url}
                    />
                    <div className="avatar-preview">
                      <img src={user.profile_pic_url.replace("s150x150/", "s320x320/")} alt={user.username} />
                    </div>
                    {!audienceTab && <span className="avatar-icon-overlay-container">
                      {state.currentTab === "non_whitelisted" ? (
                        <UserCheckIcon />
                      ) : (
                        <UserUncheckIcon />
                      )}
                    </span>}
                  </div>
                  <div className="flex column m-medium">
                    <a
                      className="fs-xlarge"
                      target="_blank"
                      href={`/${user.username}`}
                      rel="noreferrer"
                    >
                      {user.username}
                    </a>
                    <span className="fs-medium">{user.full_name}</span>
                    {!audienceTab && <span className="follow-position">#{positionMap.get(user.id)} / {state.results.length}</span>}
                  </div>
                  {user.is_verified && <div className="verified-badge">✔</div>}
                  {user.is_private && (
                    <div className="flex justify-center w-100">
                      <span className="private-indicator">Private</span>
                    </div>
                  )}
                </div>
                {audienceTab ? (
                  <span className="audience-badge">
                    {state.currentTab === "lost"
                      ? (user.followed_by_viewer ? "You still follow them" : "Gone")
                      : (user.followed_by_viewer ? "Mutual" : "Not followed back")}
                  </span>
                ) : (
                  <input
                    className="account-checkbox"
                    type="checkbox"
                    checked={state.selectedResults.indexOf(user) !== -1}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => toggleUser(e.currentTarget.checked, user)}
                  />
                )}
              </label>
            </>
          );
        });
        })()}
      </article>
    </section>
  );
};
