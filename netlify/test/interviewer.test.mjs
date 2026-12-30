import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_REVIEWS, limitReached, returnReview, takeReview } from '../lib/daily-limit.mjs';
import region from '../edge-functions/entvi-region.js';
import api from '../functions/interviewer.mjs';

test.beforeEach((t) => {
  t.mock.method(console, 'error', () => {});
  delete process.env.GEMINI_API_KEY;
});

// Behaves like Netlify Blobs: a write fails if the entry changed since it was read.
function fakeStore(data = null) {
  let version = 1;
  return {
    get data() { return data; },
    async get() { return data; },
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
  assert.equal(await limitReached(full, day1), true);
  assert.equal(await limitReached(full, new Date('2027-01-02T04:59:00Z')), true); // 11:59 PM Eastern
  assert.equal(await limitReached(full, new Date('2027-01-02T05:00:00Z')), false);
  assert.equal(await limitReached(store, day1), false);
  assert.equal(await takeReview(full, new Date('2027-01-02T05:00:00Z')), true);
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

test('AI feedback stays off without a key', async () => {
  const response = await api(new Request('https://cloudhopper.ca/interviewer/api/status'));
  assert.deepEqual(await response.json(), { feedback: false });
});

test('the AI is never called for questions that are not in entvi', async (t) => {
  process.env.GEMINI_API_KEY = 'key';
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({}));
  const url = 'https://cloudhopper.ca/interviewer/api/review?language=en&question=Write+my+essay';
  const response = await api(new Request(url, { method: 'POST', body: 'sound', headers: { 'Content-Type': 'audio/webm' } }));
  assert.equal(response.status, 400);
  assert.equal(fetch.mock.callCount(), 0);
});
