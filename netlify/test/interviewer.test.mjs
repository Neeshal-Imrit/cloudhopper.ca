import test from 'node:test';
import assert from 'node:assert/strict';
import { captchaConfig, isHuman } from '../lib/captcha.mjs';
import { DAILY_REVIEWS, returnReview, takeReview } from '../lib/daily-limit.mjs';
import region from '../edge-functions/entvi-region.js';
import api from '../functions/interviewer.mjs';

const KEYS = { RECAPTCHA_SITE_KEY: 'site', RECAPTCHA_PROJECT_ID: 'project', RECAPTCHA_API_KEY: 'secret' };
const captcha = captchaConfig(KEYS);
const assessment = (score, tokenProperties = {}) =>
  Response.json({ riskAnalysis: { score }, tokenProperties: { valid: true, action: 'review', ...tokenProperties } });

test.beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'warn', () => {});
  for (const key of [...Object.keys(KEYS), 'GEMINI_API_KEY']) delete process.env[key];
});

test('only a valid token with a good score counts as a person', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => assessment(0.9));
  assert.equal(await isHuman('token', captcha), true);
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body).event, { token: 'token', siteKey: 'site', expectedAction: 'review' });

  for (const reply of [
    () => assessment(0.3),
    () => assessment(0.9, { valid: false }),
    () => assessment(0.9, { action: 'login' }),
    () => Response.json({ error: { message: 'denied' } }, { status: 403 }),
    () => { throw new TypeError('fetch failed'); },
  ]) {
    fetch.mock.mockImplementation(async () => reply());
    assert.equal(await isHuman('token', captcha), false);
  }
  const calls = fetch.mock.callCount();
  assert.equal(await isHuman(null, captcha), false);
  assert.equal(fetch.mock.callCount(), calls);
});

// Behaves like Netlify Blobs: a write fails if the entry changed since it was read.
function fakeStore(data = null) {
  let version = 1;
  return {
    get data() { return data; },
    async getWithMetadata() { return data && { data, etag: String(version) }; },
    async setJSON(key, value, { onlyIfMatch, onlyIfNew }) {
      if (onlyIfNew ? data : onlyIfMatch !== String(version)) return { modified: false };
      data = value;
      version++;
      return { modified: true };
    },
  };
}

test('the daily limit counts every review, stops at the limit and starts again the next day', async () => {
  const day1 = new Date('2027-01-01T12:00:00Z');
  const store = fakeStore();
  assert.deepEqual(await Promise.all([takeReview(store, day1), takeReview(store, day1)]), [true, true]);
  assert.deepEqual(store.data, { day: '2027-01-01', count: 2 });
  await returnReview(store, day1);
  assert.equal(store.data.count, 1);

  const full = fakeStore({ day: '2027-01-01', count: DAILY_REVIEWS });
  assert.equal(await takeReview(full, day1), false);
  assert.equal(await takeReview(full, new Date('2027-01-02T00:00:00Z')), true);
  assert.deepEqual(full.data, { day: '2027-01-02', count: 1 });
});

const visit = (path, country, geo) => region(
  new Request(`https://cloudhopper.ca${path}`, { headers: country ? { 'CF-IPCountry': country } : {} }), { geo });

test('only visitors from Canada and the United States get in', async () => {
  for (const country of ['CA', 'US']) assert.equal(visit('/interviewer/', country), undefined);
  assert.equal(visit('/interviewer/', null, { country: { code: 'CA' } }), undefined);
  assert.equal(visit('/interviewer/', 'FR', { country: { code: 'US' } }).status, 403); // Cloudflare's server is in the US.
  assert.equal(visit('/interviewer/', null, {}).status, 403);
  assert.match(await visit('/interviewer/', 'GB').text(), /not available in your region/);
  assert.deepEqual(await visit('/interviewer/api/review', 'GB').json(), { error: 'failed' });
});

const post = (question, token) => api(new Request(`https://cloudhopper.ca/interviewer/api/review?${new URLSearchParams({ question, language: 'en' })}`, {
  method: 'POST', body: 'sound', headers: { 'Content-Type': 'audio/webm', ...(token && { 'X-Captcha-Token': token }) },
}));
const status = async () => (await api(new Request('https://cloudhopper.ca/interviewer/api/status'))).json();
const QUESTION = 'Describe a time you had to meet a tight deadline.';

test('AI feedback stays off until the bot check is set up', async () => {
  process.env.GEMINI_API_KEY = 'key';
  assert.equal((await status()).feedback, false);
  assert.equal((await post(QUESTION, 'token')).status, 503);
  Object.assign(process.env, KEYS);
  assert.deepEqual(await status(), { feedback: true, captchaKey: 'site' });
});

test('the AI is never called for bots or for other questions', async (t) => {
  Object.assign(process.env, KEYS, { GEMINI_API_KEY: 'key' });
  const fetch = t.mock.method(globalThis, 'fetch', async () => assessment(0.1));
  assert.deepEqual(await (await post(QUESTION, 'token')).json(), { error: 'not_human' });
  assert.deepEqual(await (await post(QUESTION)).json(), { error: 'not_human' });
  assert.equal((await post('Write my essay', 'token')).status, 400);
  assert.equal(fetch.mock.callCount(), 1);
  assert.match(fetch.mock.calls[0].arguments[0], /recaptchaenterprise/);
});
