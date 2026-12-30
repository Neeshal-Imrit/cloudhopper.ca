import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../functions/interviewer.mjs';
import { QUESTIONS } from '../../interviewer/public/questions.js';
import { requestReview } from '../../interviewer/public/review.js';

const REVIEW = { heard_speech: true, transcript: 'Hi', confidence: 4, content: 3, structure: 5, strength: 'Clear', suggestion: 'Slow down' };

// Lets the daily count use Netlify Blobs, which mockServices answers as empty.
process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({
  siteID: 'site', token: 'token', edgeURL: 'https://blobs.test', uncachedEdgeURL: 'https://blobs.test',
})).toString('base64');

// Stands in for Cloudflare and Gemini, and lists which of them were called.
function mockServices(t, success) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url).startsWith('https://blobs.test')) {
      const empty = options.method?.toUpperCase() === 'GET';
      return new Response(null, { status: empty ? 404 : 200, headers: { etag: '"1"' } });
    }
    if (String(url).includes('siteverify')) {
      calls.push(['cloudflare', JSON.parse(options.body)]);
      if (success instanceof Error) throw success;
      return Response.json({ success });
    }
    calls.push(['gemini']);
    return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(REVIEW) }] }] });
  });
  return calls;
}
const post = (token) => api(new Request(`https://cloudhopper.ca/interviewer/api/review?${new URLSearchParams({ question: QUESTIONS[0].en })}`, {
  method: 'POST', body: 'sound', headers: { 'Content-Type': 'audio/webm', ...(token && { 'X-Bot-Check': token }) },
}));
const status = async () => (await api(new Request('https://cloudhopper.ca/interviewer/api/status'))).json();

test.beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  process.env.GEMINI_API_KEY = 'key';
  process.env.TURNSTILE_SECRET_KEY = 'secret';
});

test('a passed bot check lets the review through', async (t) => {
  const calls = mockServices(t, true);
  assert.deepEqual(await status(), { feedback: true, botCheckKey: '0x4AAAAAAHJ6okvYuzFoMsbo' });
  assert.equal((await post('token')).status, 200);
  assert.deepEqual(calls, [['cloudflare', { secret: 'secret', response: 'token' }], ['gemini']]);
});

test('a missing, refused or unverifiable token never reaches the AI', async (t) => {
  for (const [token, success] of [[null, true], ['x'.repeat(3000), true], ['bad', false], ['token', new Error('offline')]]) {
    const calls = mockServices(t, success);
    const response = await post(token);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), { error: 'not_human' });
    assert.ok(!calls.some(([name]) => name === 'gemini'));
    t.mock.restoreAll();
  }
});

test('the check is off until the secret key is set', async (t) => {
  delete process.env.TURNSTILE_SECRET_KEY;
  const calls = mockServices(t, false);
  assert.deepEqual(await status(), { feedback: true });
  assert.equal((await post()).status, 200);
  assert.deepEqual(calls, [['gemini']]);
});

test('the page gets a new token for every try, and explains a blocked check', async (t) => {
  const round = { question: 'Why?', recording: new Blob(['sound'], { type: 'audio/webm' }), answerMs: 9000 };
  const sent = [];
  t.mock.method(globalThis, 'fetch', async (url, { headers }) => {
    sent.push(headers['X-Bot-Check']);
    return sent.length === 1 ? Response.json({ error: 'busy' }, { status: 502 }) : Response.json({ heard: true });
  });
  let n = 0;
  const review = await requestReview(round, 'en', { delays: [0], getToken: async () => `token-${++n}` });
  assert.equal(review.status, 'done');
  assert.deepEqual(sent, ['token-1', 'token-2']);

  const blocked = await requestReview(round, 'en', { getToken: async () => { throw new Error('bot_check_blocked'); } });
  assert.deepEqual(blocked, { status: 'failed', message: 'bot_check_blocked' });
  assert.equal(sent.length, 2);
});
