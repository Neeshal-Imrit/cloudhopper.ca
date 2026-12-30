// Sends one recorded answer for review and describes the outcome.
const MIN_ANSWER_MS = 3000;
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 40_000]; // The AI is often busy for a short while.

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Returns { status: 'done', ...scores } or { status: 'skipped' | 'failed', message },
// where message is a key of `messages` in i18n.js. Calls onBusy before each new try,
// and getToken for a new bot-check token before each request, if the server needs one.
export async function requestReview(round, language, { delays = RETRY_DELAYS_MS, onBusy = () => {}, getToken = null } = {}) {
  let review = await sendReview(round, language, getToken);
  for (const delay of delays) {
    if (review.message !== 'busy') break;
    onBusy();
    await wait(delay);
    review = await sendReview(round, language, getToken);
  }
  return review;
}

async function sendReview({ question, recording, answerMs }, language, getToken) {
  if (answerMs < MIN_ANSWER_MS) return { status: 'skipped', message: 'too_short' };
  if (!recording) return { status: 'skipped', message: 'no_recording' };
  const headers = { 'Content-Type': recording.type };
  if (getToken) {
    try {
      headers['X-Captcha-Token'] = await getToken();
    } catch {
      return { status: 'failed', message: 'captcha_blocked' };
    }
  }
  try {
    const response = await fetch(`api/review?${new URLSearchParams({ question, language })}`, {
      method: 'POST',
      headers,
      body: recording,
    });
    const data = await response.json();
    if (!response.ok) return { status: 'failed', message: data.error };
    if (!data.heard) return { status: 'skipped', message: 'no_speech' };
    return { status: 'done', ...data };
  } catch {
    return { status: 'failed', message: 'app_unreachable' };
  }
}

export function averageScores(rounds) {
  const done = rounds.map((round) => round.review).filter((review) => review?.status === 'done');
  if (done.length === 0) return null;
  const average = (name) => Math.round((done.reduce((sum, r) => sum + r[name], 0) / done.length) * 10) / 10;
  return { confidence: average('confidence'), content: average('content'), structure: average('structure') };
}
