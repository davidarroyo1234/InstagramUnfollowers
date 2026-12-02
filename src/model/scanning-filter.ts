export interface ScanningFilter {
  readonly showNonFollowers: boolean;
  readonly showFollowers: boolean;
  readonly showVerified: boolean;
  readonly showPrivate: boolean;
  readonly showWithOutProfilePicture: boolean;
  readonly sortOrder: 'alphabetical' | 'chronological_desc' | 'chronological_asc';
  /** Comma separated keywords matched against username and full name. */
  readonly keywords: string;
  readonly keywordMode: 'include' | 'exclude';
}

export const DEFAULT_SCANNING_FILTER: ScanningFilter = {
  showNonFollowers: true,
  showFollowers: false,
  showVerified: true,
  showPrivate: true,
  showWithOutProfilePicture: true,
  sortOrder: 'alphabetical',
  keywords: '',
  keywordMode: 'include',
};
