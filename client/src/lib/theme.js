export const THEME_STORAGE_KEY = 'mozhify_theme';

export function getInitialTheme(storage = globalThis?.localStorage) {
  try {
    const stored = storage?.getItem?.(THEME_STORAGE_KEY);
    return stored === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(
  theme,
  root = globalThis?.document?.documentElement,
  storage = globalThis?.localStorage
) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  if (root?.classList) {
    if (normalized === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }
  try {
    storage?.setItem?.(THEME_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return normalized;
}
