import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReviewError, isKnownQuestion, isReady, reviewAnswer } from './gemini.js';

const PUBLIC_DIR = fileURLToPath(new URL('./public', import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '127.0.0.1'; // Only reachable from this computer.

const MAX_AUDIO_BYTES = 14 * 1024 * 1024; // Gemini accepts 20 MB after encoding.
const AUDIO_TYPES = ['audio/webm', 'audio/m4a'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

const sendJson = (res, status, data) => send(res, status, JSON.stringify(data), 'application/json');

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
  }
  return size <= limit ? Buffer.concat(chunks) : null;
}

// POST /api/review?question=...&language=en with the recording as the body.
async function handleReview(req, res, url) {
  // Requiring an audio type also stops other websites from posting here unnoticed.
  const mimeType = req.headers['content-type'];
  if (!AUDIO_TYPES.includes(mimeType)) return sendJson(res, 415, { error: 'failed' });
  const question = url.searchParams.get('question');
  if (!isKnownQuestion(question)) return sendJson(res, 400, { error: 'failed' });
  const audio = await readBody(req, MAX_AUDIO_BYTES);
  if (!audio?.length) return sendJson(res, 400, { error: 'failed' });

  try {
    sendJson(res, 200, await reviewAnswer({ question, audio, mimeType, language: url.searchParams.get('language') }));
  } catch (err) {
    if (!(err instanceof ReviewError)) console.error(err);
    sendJson(res, 502, { error: err instanceof ReviewError ? err.message : 'failed' });
  }
}

async function handle(req, res) {
  let url;
  let pathname;
  try {
    url = new URL(req.url, 'http://localhost');
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return send(res, 400, 'Bad request');
  }

  if (pathname === '/api/review' && req.method === 'POST') return handleReview(req, res, url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
  if (pathname === '/api/status') return sendJson(res, 200, { feedback: await isReady() });

  const file = normalize(join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname));
  const type = TYPES[extname(file)];
  if (!file.startsWith(PUBLIC_DIR + sep) || !type) return send(res, 404, 'Not found');

  try {
    send(res, 200, await readFile(file), type);
  } catch {
    send(res, 404, 'Not found');
  }
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error('Request failed:', err.message);
    if (!res.headersSent) send(res, 500, 'Something went wrong');
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set another one with the PORT environment variable.`);
  } else {
    console.error(err.message);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Interview practice is running at http://localhost:${PORT}`);
  console.log('Press Ctrl+C to stop.');
});
