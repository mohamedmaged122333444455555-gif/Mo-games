import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canOfferInstallBanner,
  detectIOSUserAgent,
  isStandaloneDisplayMode,
} from './pwaInstall.ts';

test('isStandaloneDisplayMode detects standalone media query or navigator.standalone', () => {
  assert.equal(isStandaloneDisplayMode(false, false), false);
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, undefined), false);
});

test('detectIOSUserAgent identifies iPhone, iPad, and iPod user agents', () => {
  assert.equal(
    detectIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'),
    true
  );
  assert.equal(
    detectIOSUserAgent('Mozilla/5.0 (iPad; CPU OS 16_5 like Mac OS X)'),
    true
  );
  assert.equal(
    detectIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'),
    false
  );
});

test('canOfferInstallBanner hides banner when installed or dismissed', () => {
  assert.equal(canOfferInstallBanner({ isInstalled: false, dismissed: false }), true);
  assert.equal(canOfferInstallBanner({ isInstalled: true, dismissed: false }), false);
  assert.equal(canOfferInstallBanner({ isInstalled: false, dismissed: true }), false);
  assert.equal(canOfferInstallBanner({ isInstalled: true, dismissed: true }), false);
});
