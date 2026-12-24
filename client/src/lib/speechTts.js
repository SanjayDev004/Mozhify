/**
 * Picks a preferred natural English voice from window.speechSynthesis.getVoices().
 */
export const selectPreferredEnglishVoice = () => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }

  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  const preferredPatterns = [
    (v) => v.lang === 'en-US' && /natural|google|samantha|aria|jenny/i.test(v.name),
    (v) => v.lang === 'en-US',
    (v) => v.lang?.toLowerCase().startsWith('en'),
  ];

  for (const matches of preferredPatterns) {
    const found = voices.find(matches);
    if (found) return found;
  }

  return voices[0] || null;
};

export const isSpeechTtsSupported = () =>
  typeof window !== 'undefined' &&
  'speechSynthesis' in window &&
  typeof window.SpeechSynthesisUtterance === 'function';

export const cancelSpeechTts = () => {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser cancel quirks
    }
  }
};

/**
 * Speaks text aloud using browser SpeechSynthesisUtterance with en-US & rate 0.98.
 */
export const speakAiUtterance = (text, { onStart, onEnd } = {}) => {
  const cleaned = String(text || '').trim();
  if (!cleaned || !isSpeechTtsSupported()) {
    onEnd?.();
    return false;
  }

  cancelSpeechTts();

  const utterance = new window.SpeechSynthesisUtterance(cleaned);
  utterance.lang = 'en-US';
  utterance.rate = 0.98;

  const preferredVoice = selectPreferredEnglishVoice();
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }

  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    onEnd?.();
  };

  utterance.onstart = () => {
    onStart?.();
  };
  utterance.onend = finish;
  utterance.onerror = finish;

  try {
    onStart?.();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    finish();
    return false;
  }
};
