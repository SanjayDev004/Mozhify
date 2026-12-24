import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PENDING_ACTION_KEY,
  consumePendingAction,
  peekPendingAction,
  savePendingAction,
} from '../src/lib/pendingAction.js';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  getInitialTheme,
} from '../src/lib/theme.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('theme helpers default to light, toggle dark class, and persist in storage', () => {
  const storage = createMemoryStorage();
  const classes = new Set();
  const root = {
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
    },
  };

  assert.equal(getInitialTheme(storage), 'light');

  applyTheme('dark', root, storage);
  assert.equal(classes.has('dark'), true);
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'dark');
  assert.equal(getInitialTheme(storage), 'dark');

  applyTheme('light', root, storage);
  assert.equal(classes.has('dark'), false);
  assert.equal(storage.getItem(THEME_STORAGE_KEY), 'light');
});

test('pendingAction saves, ignores unsafe/auth URLs, and consumes once', () => {
  const storage = createMemoryStorage();

  assert.equal(savePendingAction('/login', storage), false);
  assert.equal(savePendingAction('https://evil.example', storage), false);
  assert.equal(savePendingAction('/call?mode=ai-demo&topic=Daily%20Life', storage), true);
  assert.equal(
    peekPendingAction(storage),
    '/call?mode=ai-demo&topic=Daily%20Life'
  );

  const consumed = consumePendingAction('', storage);
  assert.equal(consumed, '/call?mode=ai-demo&topic=Daily%20Life');
  assert.equal(storage.getItem(PENDING_ACTION_KEY), null);
  assert.equal(consumePendingAction('/history', storage), '/history');
  assert.equal(consumePendingAction('', storage), '/');
});
