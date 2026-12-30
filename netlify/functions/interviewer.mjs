// Runs the entvi API on Netlify. interviewer/server.js does the same job on a local computer.
import { botCheckConfig, isPerson } from '../lib/bot-check.mjs';
import { ReviewError, isKnownQuestion, isReady, reviewAnswer } from '../../interviewer/gemini.js';

const MAX_AUDIO_BYTES = 4.4 * 1024 * 1024; // Netlify accepts about 4.5 MB. A 5-minute answer is about 1.2 MB.
const AUDIO_TYPES = ['audio/webm', 'audio/m4a'];
const TIMEOUT_MS = 50_000; // Netlify stops a function after 60 seconds.

const json = (status, data) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export default async (req) => {
  const url = new URL(req.url);
  const botCheck = botCheckConfig();
  if (url.pathname.endsWith('/status')) {
    return req.method === 'GET' ? json(200, { feedback: await isReady(), botCheckKey: botCheck?.siteKey }) : json(405, { error: 'failed' });
  }
  if (req.method !== 'POST') return json(405, { error: 'failed' });

  // Requiring an audio type also stops other websites from posting here unnoticed.
  const mimeType = req.headers.get('content-type');
  if (!AUDIO_TYPES.includes(mimeType)) return json(415, { error: 'failed' });
  const question = url.searchParams.get('question');
  if (!isKnownQuestion(question)) return json(400, { error: 'failed' });
  const audio = Buffer.from(await req.arrayBuffer());
  if (!audio.length || audio.length > MAX_AUDIO_BYTES) return json(400, { error: 'failed' });

  if (botCheck && !await isPerson(req.headers.get('x-bot-check'), botCheck.secret)) return json(403, { error: 'not_human' });

  try {
    const language = url.searchParams.get('language');
    return json(200, await reviewAnswer({ question, audio, mimeType, language, timeoutMs: TIMEOUT_MS }));
  } catch (err) {
    if (!(err instanceof ReviewError)) console.error(err);
    return json(502, { error: err instanceof ReviewError ? err.message : 'failed' });
  }
};

export const config = {
  path: ['/interviewer/api/status', '/interviewer/api/review'],
  // Limits how fast one visitor can use up the Gemini key.
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
