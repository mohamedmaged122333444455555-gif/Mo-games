import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkUsernameCollision,
  isOwnerAdminEmail,
  isValidEmail,
  normalizeUsername,
  toUsernameKey,
  toUsernameSkeleton,
  validateUsername,
} from './accountLogic';

test('normalizeUsername trims whitespace and leading @ signs', () => {
  assert.equal(normalizeUsername('  @@Gamer_99  '), 'Gamer_99');
  assert.equal(toUsernameKey('@Ahmed_Pro'), 'ahmed_pro');
  assert.equal(toUsernameSkeleton('Ahmed_Pro-1'), 'ahmedpro1');
});

test('validateUsername enforces length, character set, and reserved handles', () => {
  assert.deepEqual(validateUsername('').reason, 'empty');
  assert.deepEqual(validateUsername('ab').reason, 'too_short');
  assert.deepEqual(validateUsername('a'.repeat(25)).reason, 'too_long');
  assert.deepEqual(validateUsername('user name').reason, 'invalid_chars');
  assert.deepEqual(validateUsername('أحمد').reason, 'invalid_chars');
  assert.deepEqual(validateUsername('.badstart').reason, 'invalid_chars');
  assert.deepEqual(validateUsername('bad..dots').reason, 'invalid_chars');
  assert.deepEqual(validateUsername('Admin').reason, 'reserved');
  assert.deepEqual(validateUsername('mo_games').reason, 'reserved');

  const ok = validateUsername('Mo_Player-7');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalized, 'Mo_Player-7');
  assert.equal(ok.key, 'mo_player-7');
  assert.equal(ok.skeleton, 'moplayer7');

  const dotted = validateUsername('@admin.mo.games');
  assert.equal(dotted.valid, true);
  assert.equal(dotted.normalized, 'admin.mo.games');
  assert.equal(dotted.key, 'admin.mo.games');
  assert.equal(dotted.skeleton, 'adminmogames');
});

test('checkUsernameCollision blocks exact case-insensitive matches and lookalike variants', () => {
  const existing = [
    { id: 'u1', username: 'Hero_One' },
    { id: 'u2', username: 'SpeedRunner' },
    { id: 'u3', username: 'admin.mo.games' },
  ];

  assert.deepEqual(checkUsernameCollision('hero_one', existing), {
    available: false,
    conflictType: 'exact',
  });
  assert.deepEqual(checkUsernameCollision('Hero-One', existing), {
    available: false,
    conflictType: 'similar',
  });
  assert.deepEqual(checkUsernameCollision('hero.one', existing), {
    available: false,
    conflictType: 'similar',
  });
  assert.deepEqual(checkUsernameCollision('heroone', existing), {
    available: false,
    conflictType: 'similar',
  });
  assert.deepEqual(checkUsernameCollision('admin_mo_games', existing), {
    available: false,
    conflictType: 'similar',
  });
  assert.deepEqual(checkUsernameCollision('hero_one', existing, 'u1'), {
    available: true,
  });
  assert.deepEqual(checkUsernameCollision('Hero_Two', existing), {
    available: true,
  });
});

test('email validation and owner admin email check', () => {
  assert.equal(isValidEmail('player@example.com'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(
    isOwnerAdminEmail('MMMMMOOOOOOLLL39@gmail.com', 'mmmmmoooooolll39@gmail.com'),
    true
  );
  assert.equal(
    isOwnerAdminEmail('someone@gmail.com', 'mmmmmoooooolll39@gmail.com'),
    false
  );
});
