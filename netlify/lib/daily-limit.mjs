// Caps how many AI reviews the whole site can use in a day. Stores only the day and the count.
import { getStore } from '@netlify/blobs';

// One review is one answer, so this is 5 interviews of 5 questions. Change the number to change the limit.
export const DAILY_REVIEWS = 25;
const KEY = 'reviews';
const TRIES = 8;

// A new day starts at midnight Eastern time.
const dayOf = (now) => now.toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });

const usage = () => getStore({ name: 'entvi-usage', consistency: 'strong' });

// Counts one review and returns true, or returns false if today's limit is used up.
export const takeReview = (store = usage(), now = new Date()) => change(1, store, now);

// Gives back a review that the AI was too busy to do.
export const returnReview = (store = usage(), now = new Date()) => change(-1, store, now);

// Tells whether today's limit is used up, without counting anything.
export async function limitReached(store = usage(), now = new Date()) {
  const data = await store.get(KEY, { type: 'json' });
  return data?.day === dayOf(now) && data.count >= DAILY_REVIEWS;
}

async function change(amount, store, now) {
  const day = dayOf(now);
  for (let i = 0; i < TRIES; i++) {
    const entry = await store.getWithMetadata(KEY, { type: 'json' });
    const count = Math.max(0, (entry?.data.day === day ? entry.data.count : 0) + amount);
    if (count > DAILY_REVIEWS) return false;
    // Fails if another visitor's review was counted in between. Then read the new count and try again.
    const condition = entry ? { onlyIfMatch: entry.etag } : { onlyIfNew: true };
    const { modified } = await store.setJSON(KEY, { day, count }, condition);
    if (modified) return true;
  }
  throw new Error('The daily count is too busy');
}
