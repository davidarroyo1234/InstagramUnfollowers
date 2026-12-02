import React, { useState } from "react";
import { Timings } from "../model/timings";
import { UserNode } from "../model/user";
import { WhitelistManager } from "./WhitelistManager";
import { getUnfollowsInLast24h, loadScanFollowers, saveScanFollowers } from "../utils/storage";

/** Conservative preset: slower pacing and a low daily cap to avoid action blocks. */
const SAFE_PRESET: Timings = {
  timeBetweenSearchCycles: 2000,
  timeToWaitAfterFiveSearchCycles: 20000,
  timeBetweenUnfollows: 30000,
  timeToWaitAfterFiveUnfollows: 300000,
  dailyUnfollowLimit: 50,
};

interface SettingMenuProps {
  setSettingState: (state: boolean) => void;
  currentTimings: Timings;
  setTimings: (timings: Timings) => void;
  whitelistedUsers: readonly UserNode[];
  onWhitelistUpdate: (users: readonly UserNode[]) => void;
}

export const SettingMenu = ({
  setSettingState,
  currentTimings,
  setTimings,
  whitelistedUsers,
  onWhitelistUpdate,
}: SettingMenuProps) => {
  const [timeBetweenSearchCycles, setTimeBetweenSearchCycles] = useState(currentTimings.timeBetweenSearchCycles);
  const [timeToWaitAfterFiveSearchCycles, setTimeToWaitAfterFiveSearchCycles] = useState(currentTimings.timeToWaitAfterFiveSearchCycles);
  const [timeBetweenUnfollows, setTimeBetweenUnfollows] = useState(currentTimings.timeBetweenUnfollows);
  const [timeToWaitAfterFiveUnfollows, setTimeToWaitAfterFiveUnfollows] = useState(currentTimings.timeToWaitAfterFiveUnfollows);
  const [dailyUnfollowLimit, setDailyUnfollowLimit] = useState(currentTimings.dailyUnfollowLimit);
  const [scanFollowers, setScanFollowers] = useState(loadScanFollowers());
  const unfollowsToday = getUnfollowsInLast24h();

  const applySafePreset = () => {
    setTimeBetweenSearchCycles(SAFE_PRESET.timeBetweenSearchCycles);
    setTimeToWaitAfterFiveSearchCycles(SAFE_PRESET.timeToWaitAfterFiveSearchCycles);
    setTimeBetweenUnfollows(SAFE_PRESET.timeBetweenUnfollows);
    setTimeToWaitAfterFiveUnfollows(SAFE_PRESET.timeToWaitAfterFiveUnfollows);
    setDailyUnfollowLimit(SAFE_PRESET.dailyUnfollowLimit);
  };

  const handleSave = (event: any) => {
    event.preventDefault();
    setTimings({
      timeBetweenSearchCycles,
      timeToWaitAfterFiveSearchCycles,
      timeBetweenUnfollows,
      timeToWaitAfterFiveUnfollows,
      dailyUnfollowLimit,
    });
    saveScanFollowers(scanFollowers);
    setSettingState(false);
  };

  // @ts-ignore
  const handleInputChange = (event: any, setter: (value: number) => void) => {

    const value = Number(event?.target?.value);
    setter(value);
  };

  return (
    <form onSubmit={handleSave}>
      <div className="backdrop">
        <div className="setting-menu">
          {/* Settings Module */}
          <div className="settings-module">
            <div className="module-header">
              <h3>Settings</h3>
            </div>

            <div className="settings-content">
              <div className="row">
                <label className="minimun-width">Default time between search cycles</label>
                <input
                  type="number"
                  id="searchCycles"
                  name="searchCycles"
                  min={500}
                  max={999999}
                  value={timeBetweenSearchCycles}
                  onChange={(e) => handleInputChange(e, setTimeBetweenSearchCycles)}
                />
                <label className="margin-between-input-and-label">(ms)</label>
              </div>

              <div className="row">
                <label className="minimun-width">Default time to wait after five search cycles</label>
                <input
                  type="number"
                  id="fiveSearchCycles"
                  name="fiveSearchCycles"
                  min={4000}
                  max={999999}
                  value={timeToWaitAfterFiveSearchCycles}
                  onChange={(e) => handleInputChange(e, setTimeToWaitAfterFiveSearchCycles)}
                />
                <label className="margin-between-input-and-label">(ms)</label>
              </div>

              <div className="row">
                <label className="minimun-width">Default time between unfollows</label>
                <input
                  type="number"
                  id="timeBetweenUnfollow"
                  name="timeBetweenUnfollow"
                  min={1000}
                  max={999999}
                  value={timeBetweenUnfollows}
                  onChange={(e) => handleInputChange(e, setTimeBetweenUnfollows)}
                />
                <label className="margin-between-input-and-label">(ms)</label>
              </div>

              <div className="row">
                <label className="minimun-width">Default time to wait after five unfollows</label>
                <input
                  type="number"
                  id="timeAfterFiveUnfollows"
                  name="timeAfterFiveUnfollows"
                  min={70000}
                  max={999999}
                  value={timeToWaitAfterFiveUnfollows}
                  onChange={(e) => handleInputChange(e, setTimeToWaitAfterFiveUnfollows)}
                />
                <label className="margin-between-input-and-label">(ms)</label>
              </div>

              <div className="row">
                <label className="minimun-width">Max unfollows per 24 hours</label>
                <input
                  type="number"
                  id="dailyUnfollowLimit"
                  name="dailyUnfollowLimit"
                  min={1}
                  max={500}
                  value={dailyUnfollowLimit}
                  onChange={(e) => handleInputChange(e, setDailyUnfollowLimit)}
                />
                <label className="margin-between-input-and-label">({unfollowsToday} used)</label>
              </div>

              <div className="row">
                <label className="minimun-width">
                  <input
                    type="checkbox"
                    checked={scanFollowers}
                    onChange={(e) => setScanFollowers(e.currentTarget.checked)}
                  />
                  &nbsp;Also scan my followers (fans + unfollow history)
                </label>
              </div>

              <div className="row">
                <button className="btn" type="button" onClick={applySafePreset}>Apply safe mode preset</button>
              </div>

              <div className="warning-container">
                <h3 className="warning"><b>WARNING:</b> Modifying these settings can lead to your account being banned.</h3>
                <h3 className="warning">USE IT AT YOUR OWN RISK!!!!</h3>
              </div>
            </div>
          </div>

          {/* Divider */}
          <hr className="module-divider" />

          {/* Whitelist Management Module */}
          <div className="whitelist-module">
            <WhitelistManager
              whitelistedUsers={whitelistedUsers}
              onWhitelistUpdate={onWhitelistUpdate}
            />
          </div>

          {/* Action Buttons */}
          <div className="btn-container">
            <button className="btn" type="button" onClick={() => setSettingState(false)}>Cancel</button>
            <button className="btn" type="submit">Save</button>
          </div>
        </div>
      </div>
    </form>
  );
};
