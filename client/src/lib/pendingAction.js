export const PENDING_ACTION_KEY = 'mozhify_pending_action';

const AUTH_PATHS = ['/login', '/signup', '/auth'];

const isSafeRedirectPath = (value) => {
  if (typeof value !== 'string' || !value.startsWith('/')) return false;
  return !AUTH_PATHS.some(
    (authPath) => value === authPath || value.startsWith(`${authPath}?`)
  );
};

export function savePendingAction(
  targetUrl,
  storage = globalThis?.sessionStorage
) {
  if (!isSafeRedirectPath(targetUrl)) return false;
  try {
    storage?.setItem?.(PENDING_ACTION_KEY, targetUrl);
    return true;
  } catch {
    return false;
  }
}

export function peekPendingAction(storage = globalThis?.sessionStorage) {
  try {
    const stored = storage?.getItem?.(PENDING_ACTION_KEY) || '';
    return isSafeRedirectPath(stored) ? stored : '';
  } catch {
    return '';
  }
}

export function consumePendingAction(
  fallbackFrom = '',
  storage = globalThis?.sessionStorage
) {
  let stored = '';
  try {
    stored = storage?.getItem?.(PENDING_ACTION_KEY) || '';
    storage?.removeItem?.(PENDING_ACTION_KEY);
  } catch {
    stored = '';
  }

  if (isSafeRedirectPath(stored)) return stored;
  if (isSafeRedirectPath(fallbackFrom)) return fallbackFrom;
  return '/';
}
