import test from 'node:test';
import assert from 'node:assert/strict';
import { ReviewError, parseReview, reviewAnswer } from '../gemini.js';
import { averageScores, requestReview } from '../public/review.js';

const REVIEW = {
  heard_speech: true, transcript: 'I led a team.', confidence: 4, content: 3, structure: 5,
  strength: 'Clear start', suggestion: 'Add a result',
};
const reply = (data) => ({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(data) }] }] });
const answer = { question: 'Why?', audio: Buffer.from('sound'), mimeType: 'audio/webm', language: 'fr' };

test.beforeEach((t) => {
  process.env.GEMINI_API_KEY = 'test-key';
  t.mock.method(console, 'error', () => {});
});

test('sends the question and recording, and returns the scores', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json(reply(REVIEW)));
  const review = await reviewAnswer(answer);
  assert.equal(review.content, 3);
  assert.equal(review.suggestion, 'Add a result');

  const [, options] = fetch.mock.calls[0].arguments;
  const body = JSON.parse(options.body);
  assert.equal(options.headers['x-goog-api-key'], 'test-key');
  assert.equal(body.store, false);
  assert.match(body.input[0].text, /Feedback language: French[\s\S]*Why\?/);
  assert.deepEqual(body.input[1], { type: 'audio', data: Buffer.from('sound').toString('base64'), mime_type: 'audio/webm' });
});

for (const [status, message, expected] of [
  [400, 'API key not valid. Please pass a valid API key.', /^bad_key$/],
  [429, 'Quota exceeded', /^quota$/],
  [503, 'Overloaded', /^busy$/],
  [400, 'Bad field', /^failed$/],
]) {
  test(`explains a ${status} error: ${message}`, async (t) => {
    t.mock.method(globalThis, 'fetch', async () => Response.json([{ error: { message } }], { status }));
    await assert.rejects(reviewAnswer(answer), (err) => err instanceof ReviewError && expected.test(err.message));
  });
}

test('tells a slow answer apart from a lost connection', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new DOMException('late', 'TimeoutError'); });
  await assert.rejects(reviewAnswer(answer), { message: 'slow' });
  fetch.mock.mockImplementation(async () => { throw new TypeError('fetch failed'); });
  await assert.rejects(reviewAnswer(answer), { message: 'unreachable' });
});

test('rejects reviews that are not in the expected format', () => {
  assert.throws(() => parseReview({}), ReviewError);
  assert.throws(() => parseReview(reply({ ...REVIEW, content: 9 })), ReviewError);
  assert.throws(() => parseReview(reply({ ...REVIEW, suggestion: undefined })), ReviewError);
  assert.deepEqual(parseReview(reply({ heard_speech: false })), { heard: false });
});

test('short or missing recordings are not sent', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => {});
  assert.equal((await requestReview({ question: 'Why?', recording: {}, answerMs: 500 })).status, 'skipped');
  assert.equal((await requestReview({ question: 'Why?', recording: null, answerMs: 9000 })).status, 'skipped');
  assert.equal(fetch.mock.callCount(), 0);
});

test('averages only the reviewed answers', () => {
  const rounds = [{ review: { status: 'done', ...REVIEW } }, { review: { status: 'done', ...REVIEW, content: 4 } }, { review: { status: 'failed' } }, {}];
  assert.deepEqual(averageScores(rounds), { confidence: 4, content: 3.5, structure: 5 });
  assert.equal(averageScores([{}]), null);
});

test('retries when Gemini is busy, but not for other errors', async (t) => {
  const round = { question: 'Why?', recording: new Blob(['sound'], { type: 'audio/webm' }), answerMs: 9000 };
  const onBusy = t.mock.fn();
  const replies = [['busy', 502], ['busy', 502], [null, 200]];
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    const [error, status] = replies.shift();
    return Response.json(error ? { error } : { heard: true, content: 3 }, { status });
  });
  assert.equal((await requestReview(round, 'en', { delays: [0, 0, 0], onBusy })).status, 'done');
  assert.equal(onBusy.mock.callCount(), 2);
  assert.equal(fetch.mock.callCount(), 3);

  replies.push(['quota', 502]);
  assert.equal((await requestReview(round, 'en', { delays: [0, 0, 0] })).message, 'quota');
  assert.equal(fetch.mock.callCount(), 4);

  replies.push(['busy', 502], ['busy', 502]);
  assert.deepEqual(await requestReview(round, 'en', { delays: [0] }), { status: 'failed', message: 'busy' });
});

test('sends a new bot-check token with every try, and explains a blocked check', async (t) => {
  const round = { question: 'Why?', recording: new Blob(['sound'], { type: 'audio/webm' }), answerMs: 9000 };
  let n = 0;
  const getToken = async () => `token-${++n}`;
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ error: 'busy' }, { status: 502 }));
  await requestReview(round, 'en', { delays: [0], getToken });
  assert.deepEqual(fetch.mock.calls.map((call) => call.arguments[1].headers['X-Captcha-Token']), ['token-1', 'token-2']);

  const blocked = await requestReview(round, 'en', { getToken: async () => { throw new Error('blocked'); } });
  assert.deepEqual(blocked, { status: 'failed', message: 'captcha_blocked' });
  assert.equal(fetch.mock.callCount(), 2);
});
