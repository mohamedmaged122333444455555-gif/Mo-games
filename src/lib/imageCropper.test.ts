import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCenterSquareCrop } from './imageCropper.ts';

test('computeCenterSquareCrop center-crops wide landscape image to 1:1 square', () => {
  const crop = computeCenterSquareCrop(1600, 900);
  assert.deepEqual(crop, { sx: 350, sy: 0, side: 900 });
});

test('computeCenterSquareCrop center-crops tall portrait image to 1:1 square', () => {
  const crop = computeCenterSquareCrop(600, 1000);
  assert.deepEqual(crop, { sx: 0, sy: 200, side: 600 });
});

test('computeCenterSquareCrop preserves already-square dimensions', () => {
  const crop = computeCenterSquareCrop(512, 512);
  assert.deepEqual(crop, { sx: 0, sy: 0, side: 512 });
});
