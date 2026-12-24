import './setupEnv.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  analyzeSentence,
  countWords,
  generateAiPartnerReply,
} from '../src/services/groqCoachService.js';

describe('groqCoachService', () => {
  it('skips 1-word fillers (fewer than 2 words) without calling Groq', async () => {
    let fetchCalled = false;
    const mockFetch = async () => {
      fetchCalled = true;
      throw new Error('Should not be called');
    };

    assert.equal(countWords('  Hi!  '), 1);

    const res1 = await analyzeSentence('ok', {
      apiKey: 'gsk_test_key',
      fetchFn: mockFetch,
    });
    const res2 = await analyzeSentence('   ', {
      apiKey: 'gsk_test_key',
      fetchFn: mockFetch,
    });

    assert.equal(fetchCalled, false);
    assert.deepEqual(res1, { hasMistake: false });
    assert.deepEqual(res2, { hasMistake: false });
  });

  it('checks 2+ word sentences and strips markdown code fences before JSON.parse', async () => {
    let capturedRequest = null;
    const mockFetch = async (url, init) => {
      capturedRequest = { url, init };
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [
              {
                message: {
                  content:
                    '```json\n{"hasMistake":true,"correctedText":"I went home yesterday.","naturalVersion":"I headed home yesterday.","explanation":"Use past tense \'went\' with \'yesterday\'.","category":"grammar"}\n```',
                },
              },
            ],
          };
        },
      };
    };

    const result = await analyzeSentence('I go home yesterday', {
      topic: 'Daily Life',
      apiKey: 'gsk_test_key',
      fetchFn: mockFetch,
    });

    assert.ok(capturedRequest.url.includes('api.groq.com'));
    assert.equal(
      capturedRequest.init.headers.Authorization,
      'Bearer gsk_test_key'
    );
    const parsedReqBody = JSON.parse(capturedRequest.init.body);
    assert.equal(parsedReqBody.model, 'openai/gpt-oss-20b');
    assert.equal(parsedReqBody.reasoning_effort, 'low');
    assert.ok(parsedReqBody.max_tokens >= 600);
    assert.ok(
      parsedReqBody.messages[0].content.includes('IGNORE missing periods')
    );
    assert.deepEqual(result, {
      hasMistake: true,
      correctedText: 'I went home yesterday.',
      naturalVersion: 'I headed home yesterday.',
      explanation: "Use past tense 'went' with 'yesterday'.",
      category: 'grammar',
    });

    const twoWordResult = await analyzeSentence('I well', {
      apiKey: 'gsk_test_key',
      fetchFn: mockFetch,
    });
    assert.equal(twoWordResult.hasMistake, true);

    const punctuationOnlyResult = await analyzeSentence('i went home yesterday', {
      apiKey: 'gsk_test_key',
      fetchFn: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    hasMistake: true,
                    correctedText: 'I went home yesterday.',
                    explanation: 'Capitalized I and added period.',
                    category: 'grammar',
                  }),
                },
              },
            ],
          };
        },
      }),
    });
    assert.deepEqual(punctuationOnlyResult, {
      hasMistake: false,
      correctedText: '',
      naturalVersion: '',
      explanation: '',
      category: 'none',
    });
  });

  it('handles HTTP 429, network failures, malformed JSON, and timeouts cleanly', async () => {
    const rateLimitRes = await analyzeSentence(
      'I am very happy to meet you today.',
      {
        apiKey: 'gsk_test_key',
        fetchFn: async () => ({ ok: false, status: 429 }),
      }
    );
    assert.deepEqual(rateLimitRes, {
      hasMistake: false,
      correctedText: '',
      naturalVersion: '',
      explanation: '',
      category: 'none',
    });

    const networkErrRes = await analyzeSentence(
      'She do not like coffee in morning.',
      {
        apiKey: 'gsk_test_key',
        fetchFn: async () => {
          throw new Error('ECONNRESET');
        },
      }
    );
    assert.equal(networkErrRes.hasMistake, false);

    const malformedJsonRes = await analyzeSentence(
      'We was going to the park.',
      {
        apiKey: 'gsk_test_key',
        fetchFn: async () => ({
          ok: true,
          status: 200,
          async json() {
            return { choices: [{ message: { content: 'not valid json {' } }] };
          },
        }),
      }
    );
    assert.equal(malformedJsonRes.hasMistake, false);

    const timeoutRes = await analyzeSentence(
      'This request should abort on timeout.',
      {
        apiKey: 'gsk_test_key',
        timeoutMs: 20,
        fetchFn: (_url, { signal }) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            });
          }),
      }
    );
    assert.equal(timeoutRes.hasMistake, false);
  });

  it('generateAiPartnerReply passes last 6 turns with user/assistant roles and returns null on failure', async () => {
    let sentBody = null;
    const recentTurns = [
      { speakerId: 'u1', originalText: 'Turn 1' },
      { speakerId: null, originalText: 'Turn 2' },
      { speakerId: 'u1', originalText: 'Turn 3' },
      { speakerId: null, originalText: 'Turn 4' },
      { speakerId: 'u1', originalText: 'Turn 5' },
      { speakerId: null, originalText: 'Turn 6' },
      { speakerId: 'u1', originalText: 'Turn 7 latest user message' },
    ];

    const reply = await generateAiPartnerReply(
      {
        topic: 'Travel',
        proficiencyLevel: 'Intermediate',
        recentTurns,
      },
      {
        apiKey: 'gsk_test_key',
        fetchFn: async (_url, init) => {
          sentBody = JSON.parse(init.body);
          return {
            ok: true,
            status: 200,
            async json() {
              return {
                choices: [
                  {
                    message: {
                      content: 'Which city in Japan would you visit first?',
                    },
                  },
                ],
              };
            },
          };
        },
      }
    );

    assert.equal(reply, 'Which city in Japan would you visit first?');
    assert.equal(sentBody.model, 'openai/gpt-oss-20b');
    assert.equal(sentBody.reasoning_effort, 'low');
    assert.ok(sentBody.max_tokens >= 600);
    // 1 system prompt + last 6 turns = 7 messages
    assert.equal(sentBody.messages.length, 7);
    assert.equal(sentBody.messages[1].role, 'assistant');
    assert.equal(sentBody.messages[1].content, 'Turn 2');
    assert.equal(sentBody.messages[6].role, 'user');
    assert.equal(sentBody.messages[6].content, 'Turn 7 latest user message');

    const failedReply = await generateAiPartnerReply(
      { topic: 'Travel', recentTurns },
      {
        apiKey: 'gsk_test_key',
        fetchFn: async () => ({ ok: false, status: 429 }),
      }
    );
    assert.equal(failedReply, null);
  });
});
