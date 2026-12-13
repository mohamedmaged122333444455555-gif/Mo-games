import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_ENTRY_POPUP_DELAY_MS,
  getNextSitePopupStage,
  shouldScheduleSiteEntryPopup,
} from './sitePopupLogic';

test('SITE_ENTRY_POPUP_DELAY_MS is exactly 10 seconds', () => {
  assert.equal(SITE_ENTRY_POPUP_DELAY_MS, 10_000);
});

test('shouldScheduleSiteEntryPopup enables scheduling only on home before completion', () => {
  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'home',
      completedThisVisit: false,
      stage: 'ready',
      search: '',
    }),
    true
  );

  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'play',
      completedThisVisit: false,
      stage: 'ready',
      search: '',
    }),
    false
  );

  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'admin',
      completedThisVisit: false,
      stage: 'ready',
      search: '',
    }),
    false
  );

  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'home',
      completedThisVisit: true,
      stage: 'ready',
      search: '',
    }),
    false
  );

  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'home',
      completedThisVisit: false,
      stage: 'telegram',
      search: '',
    }),
    false
  );

  assert.equal(
    shouldScheduleSiteEntryPopup({
      view: 'home',
      completedThisVisit: false,
      stage: 'ready',
      search: '?autostart=1',
    }),
    false
  );
});

test('getNextSitePopupStage transitions telegram -> support -> ready', () => {
  assert.equal(getNextSitePopupStage('telegram'), 'support');
  assert.equal(getNextSitePopupStage('support'), 'ready');
  assert.equal(getNextSitePopupStage('ready'), 'ready');
});
