import type { LaunchPopupStage } from '../components/StartupLaunchPopups.tsx';

export const SITE_ENTRY_POPUP_DELAY_MS = 10_000;

export type AppView = 'home' | 'play' | 'admin';

export function shouldScheduleSiteEntryPopup(params: {
  view: AppView;
  completedThisVisit: boolean;
  stage: LaunchPopupStage;
  search?: string;
}): boolean {
  if (params.view !== 'home') return false;
  if (params.completedThisVisit) return false;
  if (params.stage !== 'ready') return false;
  if (params.search) {
    const query = new URLSearchParams(params.search);
    if (query.get('autostart') === '1') return false;
  }
  return true;
}

export function getNextSitePopupStage(current: LaunchPopupStage): LaunchPopupStage {
  if (current === 'telegram') return 'support';
  return 'ready';
}
