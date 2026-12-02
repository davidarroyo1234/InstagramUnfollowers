import React, { ChangeEvent, useEffect, useState } from "react";
import { render } from "react-dom";
import "./styles.scss";

import { User, UserNode } from "./model/user";
import { Toast } from "./components/Toast";
import { UserCheckIcon } from "./components/icons/UserCheckIcon";
import { UserUncheckIcon } from "./components/icons/UserUncheckIcon";
import { INSTAGRAM_HOSTNAME } from "./constants/constants";
import {
  assertUnreachable,
  computeAudience,
  fetchEdgePage,
  followersUrlGenerator,
  getCookie,
  getCurrentPageUnfollowers,
  getDisplayedUsers, sleep, unfollowUserUrlGenerator, urlGenerator,
} from "./utils/utils";
import {
  appendHistory,
  getUnfollowsInLast24h,
  loadFollowersSnapshot,
  loadHistory,
  loadScanFollowers,
  loadTimings,
  registerUnfollow,
  saveFollowersSnapshot,
  saveTimings,
} from "./utils/storage";
import { DEFAULT_SCANNING_FILTER } from "./model/scanning-filter";
import { EMPTY_AUDIENCE } from "./model/audience";
import { UnfollowLogEntry } from "./model/unfollow-log-entry";
import { NotSearching } from "./components/NotSearching";
import { State } from "./model/state";
import { Searching } from "./components/Searching";
import { Toolbar } from "./components/Toolbar";
import { Unfollowing } from "./components/Unfollowing";
import { Timings } from "./model/timings";
import { loadWhitelist, saveWhitelist } from "./utils/whitelist-manager";

// pause
let scanningPaused = false;

function pauseScan() {
  scanningPaused = !scanningPaused;
}


function App() {
  const [state, setState] = useState<State>({
    status: "initial",
  });

  const [toast, setToast] = useState<{ readonly show: false } | { readonly show: true; readonly text: string }>({
    show: false,
  });

  // Timings (including the daily unfollow limit) are persisted in localStorage.
  const [timings, setTimingsState] = useState<Timings>(loadTimings());
  const setTimings = (newTimings: Timings) => {
    saveTimings(newTimings);
    setTimingsState(newTimings);
  };


  let isActiveProcess: boolean;
  switch (state.status) {
    case "initial":
      isActiveProcess = false;
      break;
    case "scanning":
      isActiveProcess = state.percentage < 100 || state.audience.followersScanStatus === "scanning";
      break;
    case "unfollowing":
      isActiveProcess = state.percentage < 100;
      break;
    default:
      assertUnreachable(state);
  }

  const onScan = async () => {
    if (state.status !== "initial") {
      return;
    }
    const whitelistedResults = loadWhitelist();
    setState({
      status: "scanning",
      page: 1,
      searchTerm: "",
      currentTab: "non_whitelisted",
      percentage: 0,
      results: [],
      selectedResults: [],
      whitelistedResults,
      filter: DEFAULT_SCANNING_FILTER,
      audience: {
        ...EMPTY_AUDIENCE,
        followersScanStatus: loadScanFollowers() ? "pending" : "disabled",
      },
    });
  };

  const handleScanFilter = (e: ChangeEvent<HTMLInputElement>) => {
    if (state.status !== "scanning") {
      return;
    }
    if (state.selectedResults.length > 0) {
      if (!confirm("Changing filter options will clear selected users")) {
        // Force re-render. Bit of a hack but had an issue where the checkbox state was still
        // changing in the UI even even when not confirming. So updating the state fixes this
        // by synchronizing the checkboxes with the filter statuses in the state.
        setState({ ...state });
        return;
      }
    }
    setState({
      ...state,
      // Make sure to clear selected results when changing filter options. This is to avoid having
      // users selected in the unfollow queue but not visible in the UI, which would be confusing.
      selectedResults: [],
      filter: {
        ...state.filter,
        [e.currentTarget.name]: e.currentTarget.checked,
      },
    });
  };

  const handleUnfollowFilter = (e: ChangeEvent<HTMLInputElement>) => {
    if (state.status !== "unfollowing") {
      return;
    }
    setState({
      ...state,
      filter: {
        ...state.filter,
        [e.currentTarget.name]: e.currentTarget.checked,
      },
    });
  };

  const toggleUser = (newStatus: boolean, user: UserNode) => {
    if (state.status !== "scanning") {
      return;
    }
    if (newStatus) {
      setState({
        ...state,
        selectedResults: [...state.selectedResults, user],
      });
    } else {
      setState({
        ...state,
        selectedResults: state.selectedResults.filter(result => result.id !== user.id),
      });
    }
  };

  const toggleAllUsers = (e: ChangeEvent<HTMLInputElement>) => {
    if (state.status !== "scanning") {
      return;
    }
    if (e.currentTarget.checked) {
      setState({
        ...state,
        selectedResults: getDisplayedUsers(state),
      });
    } else {
      setState({
        ...state,
        selectedResults: [],
      });
    }
  };

  // it will work the same as toggleAllUsers, but it will select everyone on the current page.
  const toggleCurrentePageUsers = (e: ChangeEvent<HTMLInputElement>) => {
    if (state.status !== "scanning") {
      return;
    }
    if (e.currentTarget.checked) {
      setState({
        ...state,
        selectedResults: getCurrentPageUnfollowers(
          getDisplayedUsers(state),
          state.page,
          state.filter.sortOrder,
        ),
      });
    } else {
      setState({
        ...state,
        selectedResults: [],
      });
    }
  };

  const onWhitelistUpdate = (updatedWhitelist: readonly UserNode[]) => {
    saveWhitelist(updatedWhitelist);
    if (state.status === "scanning") {
      setState({
        ...state,
        whitelistedResults: updatedWhitelist,
      });
    }
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      // Prompt user if he tries to leave while in the middle of a process (searching / unfollowing / etc..)
      // This is especially good for avoiding accidental tab closing which would result in a frustrating experience.
      if (!isActiveProcess) {
        return;
      }

      // `e` Might be undefined in older browsers, so silence linter for this one.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      e = e || window.event;

      // `e` Might be undefined in older browsers, so silence linter for this one.
      // For IE and Firefox prior to version 4
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      if (e) {
        e.returnValue = "Changes you made may not be saved.";
      }

      // For Safari
      return "Changes you made may not be saved.";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isActiveProcess, state]);

  useEffect(() => {
    const waitBetweenPages = async (cycle: number): Promise<number> => {
      // Pause scanning if user requested so.
      while (scanningPaused) {
        await sleep(1000);
        console.info("Scan paused");
      }
      await sleep(Math.floor(Math.random() * (timings.timeBetweenSearchCycles - timings.timeBetweenSearchCycles * 0.7)) + timings.timeBetweenSearchCycles);
      let nextCycle = cycle + 1;
      if (nextCycle > 6) {
        nextCycle = 0;
        setToast({ show: true, text: `Sleeping ${timings.timeToWaitAfterFiveSearchCycles / 1000 } seconds to prevent getting temp blocked` });
        await sleep(timings.timeToWaitAfterFiveSearchCycles);
      }
      setToast({ show: false });
      return nextCycle;
    };

    const onRetry = (attempt: number, waitMs: number) => {
      setToast({ show: true, text: `Instagram did not answer (attempt ${attempt}). Waiting ${waitMs / 1000}s before retrying...` });
    };

    const scanFollowers = async (following: readonly UserNode[]) => {
      const accountId = getCookie("ds_user_id") ?? "unknown";
      const followers: UserNode[] = [];
      let url = followersUrlGenerator();
      let hasNext = true;
      let scanned = 0;
      let total = -1;
      let cycle = 0;

      setState(prev => prev.status !== "scanning" ? prev : {
        ...prev,
        audience: { ...prev.audience, followersScanStatus: "scanning", followersPercentage: 0 },
      });

      while (hasNext) {
        let receivedData: User;
        try {
          receivedData = await fetchEdgePage(url, "edge_followed_by", onRetry);
        } catch (e) {
          setState(prev => prev.status !== "scanning" ? prev : {
            ...prev,
            audience: { ...prev.audience, followersScanStatus: "error" },
          });
          setToast({ show: true, text: "Could not scan your followers. Your non-followers list is still valid." });
          return;
        }
        if (total === -1) {
          total = receivedData.count;
        }
        hasNext = receivedData.page_info.has_next_page;
        url = followersUrlGenerator(receivedData.page_info.end_cursor);
        scanned += receivedData.edges.length;
        receivedData.edges.forEach(x => followers.push(x.node));
        const followersPercentage = total > 0 ? Math.min(99, Math.round((scanned / total) * 100)) : 99;
        setState(prev => prev.status !== "scanning" ? prev : {
          ...prev,
          audience: { ...prev.audience, followersPercentage },
        });
        if (hasNext) {
          cycle = await waitBetweenPages(cycle);
        }
      }

      const previousSnapshot = loadFollowersSnapshot(accountId);
      const { newEvents, ...audience } = computeAudience(following, followers, previousSnapshot, loadHistory(accountId));
      saveFollowersSnapshot(accountId, followers);
      const history = newEvents.length > 0 ? appendHistory(accountId, newEvents) : audience.history;
      setState(prev => prev.status !== "scanning" ? prev : {
        ...prev,
        audience: { ...audience, history, followersPercentage: 100, followersScanStatus: "done" },
      });
      setToast({
        show: true,
        text: previousSnapshot === null
          ? `Followers scanned! First snapshot saved, next scan will show who unfollowed you.`
          : `Followers scanned! ${audience.lost.length} unfollowed you and ${audience.gained.length} new followers since last scan.`,
      });
    };

    const scan = async () => {
      if (state.status !== "scanning") {
        return;
      }
      if (state.percentage >= 100) {
        // Returning from unfollow — results already loaded, skip re-scan.
        return;
      }
      const results = [...state.results];
      let scrollCycle = 0;
      let url = urlGenerator();
      let hasNext = true;
      let currentFollowedUsersCount = 0;
      let totalFollowedUsersCount = -1;

      while (hasNext) {
        let receivedData: User;
        try {
          receivedData = await fetchEdgePage(url, "edge_follow", onRetry);
        } catch (e) {
          setToast({ show: true, text: "Instagram stopped answering. Scan stopped to protect your account, try again later." });
          return;
        }

        if (totalFollowedUsersCount === -1) {
          totalFollowedUsersCount = receivedData.count;
        }

        hasNext = receivedData.page_info.has_next_page;
        url = urlGenerator(receivedData.page_info.end_cursor);
        currentFollowedUsersCount += receivedData.edges.length;
        receivedData.edges.forEach(x => results.push(x.node));

        setState(prevState => {
          if (prevState.status !== "scanning") {
            return prevState;
          }
          const newState: State = {
            ...prevState,
            // Fix: Changed from Math.floor to Math.round to ensure progress reaches 100%
            // Math.floor would leave progress at 99% when near completion
            percentage: hasNext
              ? Math.min(99, Math.round((currentFollowedUsersCount / totalFollowedUsersCount) * 100))
              : 100,
            results,
          };
          return newState;
        });

        if (hasNext) {
          scrollCycle = await waitBetweenPages(scrollCycle);
        }
      }
      setToast({ show: true, text: "Scanning completed!" });

      if (state.audience.followersScanStatus === "pending") {
        await sleep(timings.timeToWaitAfterFiveSearchCycles);
        await scanFollowers(results);
      }
    };
    scan();
    // Dependency array not entirely legit, but works this way. TODO: Find a way to fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  useEffect(() => {
    const unfollow = async () => {
      if (state.status !== "unfollowing") {
        return;
      }

      const csrftoken = getCookie("csrftoken");
      if (csrftoken === null) {
        throw new Error("csrftoken cookie is null");
      }

      const addLogEntries = (entries: readonly UnfollowLogEntry[], percentage: number) => {
        setState(prevState => {
          if (prevState.status !== "unfollowing") {
            return prevState;
          }
          return {
            ...prevState,
            percentage,
            unfollowLog: [...prevState.unfollowLog, ...entries],
          };
        });
      };

      const skipRemaining = (fromIndex: number, reason: string) => {
        const remaining = state.selectedResults.slice(fromIndex).map(user => ({
          user,
          unfollowedSuccessfully: false,
          skippedReason: reason,
        }));
        addLogEntries(remaining, 100);
        setToast({ show: true, text: reason });
      };

      let counter = 0;
      for (let i = 0; i < state.selectedResults.length; i++) {
        const user = state.selectedResults[i];

        // Safe mode: rolling 24h limit shared across sessions.
        if (getUnfollowsInLast24h() >= timings.dailyUnfollowLimit) {
          skipRemaining(i, `Daily limit of ${timings.dailyUnfollowLimit} unfollows reached. Remaining users were skipped, continue tomorrow.`);
          return;
        }

        counter += 1;
        // Fix: Changed from Math.floor to Math.round to ensure progress reaches 100%
        // Math.floor would leave progress at 99% when near completion
        const percentage = Math.round((counter / state.selectedResults.length) * 100);
        let status = 0;
        try {
          const response = await fetch(unfollowUserUrlGenerator(user.id), {
            headers: {
              "content-type": "application/x-www-form-urlencoded",
              "x-csrftoken": csrftoken,
            },
            method: "POST",
            mode: "cors",
            credentials: "include",
          });
          status = response.status;
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          registerUnfollow();
          addLogEntries([{ user, unfollowedSuccessfully: true }], percentage);
        } catch (e) {
          console.error(e);
          addLogEntries([{ user, unfollowedSuccessfully: false }], percentage);
          // 400 (feedback_required), 403 and 429 are how Instagram signals an action block.
          // Continuing would only make the block longer, so stop here.
          if (status === 400 || status === 403 || status === 429) {
            skipRemaining(i + 1, `Instagram rejected the unfollow (HTTP ${status}). Possible temporary block: stopped. Wait 24-48h before trying again.`);
            return;
          }
        }
        // If unfollowing the last user in the list, no reason to wait.
        if (i === state.selectedResults.length - 1) {
          break;
        }
        await sleep(Math.floor(Math.random() * (timings.timeBetweenUnfollows * 1.2 - timings.timeBetweenUnfollows)) + timings.timeBetweenUnfollows);

        if (counter % 5 === 0) {
          setToast({ show: true, text: `Sleeping ${timings.timeToWaitAfterFiveUnfollows / 60000 } minutes to prevent getting temp blocked` });
          await sleep(timings.timeToWaitAfterFiveUnfollows);
        }
        setToast({ show: false });
      }
    };
    unfollow();
    // Dependency array not entirely legit, but works this way. TODO: Find a way to fix.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  let markup: React.JSX.Element;
  switch (state.status) {
    case "initial":
      markup = <NotSearching onScan={onScan}></NotSearching>;
      break;

    case "scanning": {
      markup = <Searching
        state={state}
        handleScanFilter={handleScanFilter}
        toggleUser={toggleUser}
        pauseScan={pauseScan}
        setState={setState}
        scanningPaused={scanningPaused}
        UserCheckIcon={UserCheckIcon}
        UserUncheckIcon={UserUncheckIcon}
      ></Searching>;
      break;
    }

    case "unfollowing":
      markup = <Unfollowing
        state={state}
        handleUnfollowFilter={handleUnfollowFilter}
        setState={setState}
      ></Unfollowing>;
      break;

    default:
      assertUnreachable(state);
  }

  return (
    <main id="main" role="main" className="iu">
      <section className="overlay">
        <Toolbar
          state={state}
          setState={setState}
          isActiveProcess={isActiveProcess}
          toggleAllUsers={toggleAllUsers}
          toggleCurrentePageUsers={toggleCurrentePageUsers}
          setTimings={setTimings}
          currentTimings={timings}
          whitelistedUsers={state.status === "scanning" ? state.whitelistedResults : loadWhitelist()}
          onWhitelistUpdate={onWhitelistUpdate}
        ></Toolbar>

        {markup}

        {toast.show && <Toast show={toast.show} message={toast.text} onClose={() => setToast({ show: false })} />}
      </section>
    </main>
  );
}

if (location.hostname !== INSTAGRAM_HOSTNAME) {
  alert("Can be used only on Instagram routes");
} else {
  document.title = "InstagramUnfollowers";
  document.body.innerHTML = "";
  render(<App />, document.body);
}
