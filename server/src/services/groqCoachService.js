import { env } from '../config/env.js';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const REQUEST_TIMEOUT_MS = 6000;
const MIN_WORDS_FOR_ANALYSIS = 2;
const VALID_CATEGORIES = new Set(['grammar', 'vocabulary', 'fluency', 'none']);

export const SAFE_COACH_FALLBACK = Object.freeze({
  hasMistake: false,
  correctedText: '',
  naturalVersion: '',
  explanation: '',
  category: 'none',
});

/**
 * Counts whitespace-delimited words in an utterance.
 */
export const countWords = (text) => {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
};

const isConfiguredApiKey = (apiKey) =>
  Boolean(apiKey && apiKey.trim() && apiKey.trim() !== 'your_groq_api_key_here');

/**
 * Executes a Groq Chat Completions request bounded by a 6-second timeout.
 * Returns the assistant message string or null on rate-limit, timeout, or error.
 */
const callGroqChat = async ({
  messages,
  temperature = 0.2,
  maxTokens = 600,
  responseFormat,
  apiKey = env.groqApiKey,
  model = process.env.GROQ_MODEL || env.groqModel || 'openai/gpt-oss-20b',
  fetchFn = globalThis.fetch,
  timeoutMs = REQUEST_TIMEOUT_MS,
}) => {
  if (!isConfiguredApiKey(apiKey)) {
    console.error('[GroqCoach] Missing or placeholder GROQ_API_KEY.');
    return null;
  }
  if (typeof fetchFn !== 'function') {
    console.error('[GroqCoach] Global fetch is unavailable.');
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const body = {
      model,
      messages,
      temperature,
      max_tokens: Math.max(600, maxTokens),
      reasoning_effort: 'low',
      ...(responseFormat ? { response_format: responseFormat } : {}),
    };

    const response = await fetchFn(GROQ_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 429) {
      console.error('[GroqCoach] Rate limit (429) hit from Groq API.');
      return null;
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      console.error(
        `[GroqCoach] Groq API returned HTTP ${response.status}: ${errorBody}`
      );
      return null;
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content ?? null;
  } catch (err) {
    const reason =
      err?.name === 'AbortError'
        ? `Timed out after ${timeoutMs}ms`
        : err?.message || 'Unknown network error';
    console.error(`[GroqCoach] Groq API request failed: ${reason}`, err);
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const stripCodeFences = (rawContent) =>
  String(rawContent)
    .replace(/```json|```/gi, '')
    .trim();

const normalizeForComparison = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeCoachPayload = (rawContent, originalText = '') => {
  if (!rawContent || typeof rawContent !== 'string') {
    return { ...SAFE_COACH_FALLBACK };
  }

  const cleaned = stripCodeFences(rawContent);

  try {
    const parsed = JSON.parse(cleaned);
    const hasMistake = Boolean(parsed?.hasMistake);
    const rawCategory = String(parsed?.category || '').toLowerCase();
    const category = VALID_CATEGORIES.has(rawCategory)
      ? rawCategory
      : hasMistake
        ? 'grammar'
        : 'none';

    if (!hasMistake) {
      return {
        hasMistake: false,
        correctedText: '',
        naturalVersion: '',
        explanation: '',
        category: 'none',
      };
    }

    const correctedText = String(parsed?.correctedText || '').trim();
    if (
      originalText &&
      correctedText &&
      normalizeForComparison(originalText) ===
        normalizeForComparison(correctedText)
    ) {
      return { ...SAFE_COACH_FALLBACK };
    }

    return {
      hasMistake: true,
      correctedText,
      naturalVersion: String(parsed?.naturalVersion || '').trim(),
      explanation: String(parsed?.explanation || '').trim(),
      category: category === 'none' ? 'grammar' : category,
    };
  } catch (err) {
    console.error('[GroqCoach] Failed to parse Groq JSON payload:', cleaned, err);
    return { ...SAFE_COACH_FALLBACK };
  }
};

/**
 * Analyzes an English learner sentence with a strict spoken-English teacher prompt.
 * Skips 1-word fillers (checks >= 2 words) and ignores STT punctuation/capitalization.
 */
export const analyzeSentence = async (text, options = {}) => {
  const trimmed = String(text || '').trim();
  if (countWords(trimmed) < MIN_WORDS_FOR_ANALYSIS) {
    return { hasMistake: false };
  }

  const topic = options.topic || 'General conversation';
  const rawContent = await callGroqChat({
    messages: [
      {
        role: 'system',
        content:
          'You are a strict spoken English teacher reviewing live speech-to-text transcripts. ' +
          'Catch EVERY grammar, tense, verb form, preposition, article, plural/singular, word-order, and unnatural phrasing mistake. ' +
          'IGNORE missing periods, commas, question marks, and capitalization caused by speech-to-text, and NEVER mention punctuation in your explanation. ' +
          'If a sentence sounds awkward or broken—such as "I go yesterday to my home", "I pretty well", or "how is day going on so far"—you MUST set "hasMistake": true. ' +
          'Respond ONLY with raw JSON matching this exact schema (no markdown fences): ' +
          '{"hasMistake": boolean, "correctedText": string, "naturalVersion": string, "explanation": string, "category": "grammar" | "vocabulary" | "fluency" | "none"}. ' +
          'Rules when hasMistake is true: ' +
          '"correctedText": direct grammatical fix matching the user\'s exact meaning. ' +
          '"naturalVersion": 1 single short, natural spoken alternative (max 15 words) showing how a native speaker says it casually. ' +
          '"explanation": max 1 short line (under 10 words) naming the exact grammar/wording rule. ' +
          'Only if the spoken sentence is already completely natural and grammatically correct, return {"hasMistake": false, "correctedText": "", "naturalVersion": "", "explanation": "", "category": "none"}.',
      },
      {
        role: 'user',
        content: `Topic: ${topic}\nSpoken transcript: "${trimmed}"`,
      },
    ],
    temperature: 0.1,
    maxTokens: 600,
    responseFormat: { type: 'json_object' },
    apiKey: options.apiKey,
    model: options.model,
    fetchFn: options.fetchFn,
    timeoutMs: options.timeoutMs,
  });

  return normalizeCoachPayload(rawContent, trimmed);
};

// Backwards-compatible alias
export const analyzeUtterance = analyzeSentence;

/**
 * Generates a natural, context-aware AI Demo Partner reply using up to the last 6 conversation turns.
 */
export const generateAiPartnerReply = async (
  { topic = 'General', proficiencyLevel = 'Intermediate', recentTurns = [] } = {},
  options = {}
) => {
  const historyMessages = recentTurns
    .slice(-6)
    .map((turn) => {
      const content = String(turn?.originalText ?? turn?.content ?? '').trim();
      if (!content) return null;
      const role =
        turn?.role === 'assistant' || turn?.speakerId === null
          ? 'assistant'
          : 'user';
      return { role, content };
    })
    .filter(Boolean);

  if (historyMessages.length === 0) {
    return null;
  }

  const aiText = await callGroqChat({
    messages: [
      {
        role: 'system',
        content:
          `You are a friendly English conversation partner chatting with a ${proficiencyLevel} learner about "${topic}". ` +
          'Respond naturally and specifically to what the learner just said—never use repetitive generic filler phrases. ' +
          'Keep your reply to at most 2 short sentences and end with a varied, open-ended follow-up question.',
      },
      ...historyMessages,
    ],
    temperature: 0.7,
    maxTokens: 600,
    apiKey: options.apiKey,
    model:
      options.model ||
      process.env.GROQ_MODEL ||
      env.groqModel ||
      'openai/gpt-oss-20b',
    fetchFn: options.fetchFn,
    timeoutMs: options.timeoutMs,
  });

  return aiText && aiText.trim() ? aiText.trim() : null;
};
