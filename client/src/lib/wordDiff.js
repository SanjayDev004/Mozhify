const normalizeWordKey = (token) =>
  String(token || '')
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');

const tokenizeWords = (text) =>
  String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

/**
 * Computes word-level diff operations between originalText and correctedText,
 * ignoring punctuation and capitalization differences when matching tokens.
 * Groups adjacent removals before additions for clean inline display.
 */
export const computeWordDiff = (originalText, correctedText) => {
  const origTokens = tokenizeWords(originalText);
  const corrTokens = tokenizeWords(correctedText);

  const origKeys = origTokens.map(normalizeWordKey);
  const corrKeys = corrTokens.map(normalizeWordKey);

  const m = origTokens.length;
  const n = corrTokens.length;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (origKeys[i] && origKeys[i] === corrKeys[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const rawOps = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (origKeys[i] && origKeys[i] === corrKeys[j]) {
      rawOps.push({
        type: 'same',
        original: origTokens[i],
        improved: corrTokens[j],
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      rawOps.push({ type: 'removed', original: origTokens[i] });
      i += 1;
    } else {
      rawOps.push({ type: 'added', improved: corrTokens[j] });
      j += 1;
    }
  }

  while (i < m) {
    rawOps.push({ type: 'removed', original: origTokens[i] });
    i += 1;
  }
  while (j < n) {
    rawOps.push({ type: 'added', improved: corrTokens[j] });
    j += 1;
  }

  // Ensure removed tokens always precede added tokens within each changed span.
  const orderedOps = [];
  let pendingRemoved = [];
  let pendingAdded = [];

  const flushPending = () => {
    orderedOps.push(...pendingRemoved, ...pendingAdded);
    pendingRemoved = [];
    pendingAdded = [];
  };

  for (const op of rawOps) {
    if (op.type === 'same') {
      flushPending();
      orderedOps.push(op);
    } else if (op.type === 'removed') {
      pendingRemoved.push(op);
    } else {
      pendingAdded.push(op);
    }
  }
  flushPending();

  return orderedOps;
};
