import { UserNode } from "./user";

export interface UnfollowLogEntry {
  readonly user: UserNode;
  readonly unfollowedSuccessfully: boolean;
  /** Set when the user was not processed (daily limit reached or Instagram block detected). */
  readonly skippedReason?: string;
}
