/**
 * Computes end-of-call speaking stats for the current user from recorded turns.
 */
export function computeFluencySummary(turns = [], currentUserId = null) {
  const safeTurns = Array.isArray(turns) ? turns : [];
  const userTurns = safeTurns.filter((turn) =>
    currentUserId
      ? String(turn.speakerId) === String(currentUserId)
      : turn.speakerId !== null
  );

  const sentencesSpoken = userTurns.length;
  const mistakeTurns = userTurns.filter((turn) => turn.aiFeedback?.hasMistake);
  const correctionsCaught = mistakeTurns.length;

  let topFocusArea = 'Great job!';
  if (correctionsCaught > 0) {
    const counts = new Map();
    for (const turn of mistakeTurns) {
      const rawCat = String(turn.aiFeedback?.category || '').trim().toLowerCase();
      if (!rawCat || rawCat === 'none') continue;
      counts.set(rawCat, (counts.get(rawCat) || 0) + 1);
    }

    let bestCategory = 'grammar';
    let bestCount = -1;
    for (const [cat, count] of counts.entries()) {
      if (count > bestCount) {
        bestCategory = cat;
        bestCount = count;
      }
    }
    topFocusArea =
      bestCategory.charAt(0).toUpperCase() + bestCategory.slice(1);
  }

  return {
    sentencesSpoken,
    correctionsCaught,
    topFocusArea,
  };
}
