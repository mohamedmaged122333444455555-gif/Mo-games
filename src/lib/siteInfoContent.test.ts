import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SITE_INFO_TABS,
  getSiteInfoCopy,
  isValidSiteInfoTab,
} from './siteInfoContent.ts';

test('isValidSiteInfoTab accepts only known site info tabs', () => {
  for (const tab of SITE_INFO_TABS) {
    assert.equal(isValidSiteInfoTab(tab), true);
  }
  assert.equal(isValidSiteInfoTab('unknown'), false);
  assert.equal(isValidSiteInfoTab(null), false);
});

test('getSiteInfoCopy returns complete Arabic and English sections including FAQs', () => {
  const ar = getSiteInfoCopy('ar');
  const en = getSiteInfoCopy('en', 'Test Studio');

  assert.equal(ar.faqs.length >= 5, true);
  assert.equal(en.faqs.length >= 5, true);
  assert.ok(ar.copyright.intro.includes('MO GAMES'));
  assert.ok(en.about.points.some((p) => p.body.includes('Test Studio')));
  assert.ok(ar.safety.points.length >= 3);
  assert.ok(ar.privacy.points.length >= 3);
});
