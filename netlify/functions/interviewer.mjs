// Runs the entvi API on Netlify. interviewer/server.js does the same job on a local computer.
import { limitReached, returnReview, takeReview } from '../lib/daily-limit.mjs';
import { ReviewError, isReady, reviewAnswer } from '../../interviewer/gemini.js';
import { QUESTIONS } from '../../interviewer/public/questions.js';

const MAX_AUDIO_BYTES = 4.4 * 1024 * 1024; // Netlify accepts about 4.5 MB. A 5-minute answer is about 1.2 MB.
const AUDIO_TYPES = ['audio/webm', 'audio/m4a'];
const TIMEOUT_MS = 50_000; // Netlify stops a function after 60 seconds.

const KNOWN_QUESTIONS = new Set(QUESTIONS.flatMap((question) => Object.values(question)));

const json = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  const url = new URL(req.url);
  if (url.pathname.endsWith('/status')) {
    if (req.method !== 'GET') return json(405, { error: 'failed' });
    if (!await isReady()) return json(200, { feedback: false });
    // If the count cannot be read, the check before each review still applies.
    const full = await limitReached().catch((err) => console.error(err));
    return json(200, full ? { feedback: false, reason: 'daily_limit' } : { feedback: true });
  }
  if (req.method !== 'POST') return json(405, { error: 'failed' });

  // Requiring an audio type also stops other websites from posting here unnoticed.
  const mimeType = req.headers.get('content-type');
  if (!AUDIO_TYPES.includes(mimeType)) return json(415, { error: 'failed' });
  // Only entvi's own questions, so the AI cannot be used for anything else.
  const question = url.searchParams.get('question');
  if (!KNOWN_QUESTIONS.has(question)) return json(400, { error: 'failed' });
  const audio = Buffer.from(await req.arrayBuffer());
  if (!audio.length || audio.length > MAX_AUDIO_BYTES) return json(400, { error: 'failed' });

  try {
    if (!await takeReview()) return json(429, { error: 'daily_limit' });
    const language = url.searchParams.get('language');
    return json(200, await reviewAnswer({ question, audio, mimeType, language, timeoutMs: TIMEOUT_MS }));
  } catch (err) {
    if (!(err instanceof ReviewError)) console.error(err);
    if (err.message === 'busy') await returnReview().catch((error) => console.error(error));
    return json(502, { error: err instanceof ReviewError ? err.message : 'failed' });
  }
};

export const config = {
  path: ['/interviewer/api/status', '/interviewer/api/review'],
  // Limits how fast one visitor can use up the Gemini key.
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
