export const ICEBREAKERS_BY_TOPIC = {
  'Daily Life': [
    'What small habit makes your morning noticeably better?',
    "What's a movie or show you could easily watch again?",
    'How do you usually unwind after a long, busy day?',
    'What food reminds you most of home or childhood?',
  ],
  'Job Interviews': [
    'How would you explain a project you built to a non-technical friend?',
    'What kind of team environment helps you do your best work?',
    "What's a tough problem you solved recently and what did you learn?",
    'What skill are you intentionally sharpening right now?',
  ],
  'Free Talk': [
    'If you could spend a week learning any random skill, what would it be?',
    'What place have you visited—or want to visit—that surprised you?',
    "What's an everyday technology you couldn't imagine living without?",
    'Do you prefer planning every detail or figuring things out on the go?',
  ],
};

export const ALL_ICEBREAKERS = Object.values(ICEBREAKERS_BY_TOPIC).flat();

/**
 * Picks an open-ended icebreaker matching the call topic without repeating the current prompt.
 */
export function getRandomIcebreaker(topic, currentPrompt = '') {
  const pool = ICEBREAKERS_BY_TOPIC[topic] || ALL_ICEBREAKERS;
  const candidates = pool.filter((q) => q !== currentPrompt);
  const source = candidates.length > 0 ? candidates : pool;
  return source[Math.floor(Math.random() * source.length)];
}
