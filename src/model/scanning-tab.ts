export type ScanningTab = 'non_whitelisted' | 'whitelisted' | 'fans' | 'lost' | 'gained';

export function isAudienceTab(tab: ScanningTab): tab is 'fans' | 'lost' | 'gained' {
  return tab === 'fans' || tab === 'lost' || tab === 'gained';
}
