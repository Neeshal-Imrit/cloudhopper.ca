import { QUESTIONS } from './questions.js';
import { botCheckToken, loadBotCheck } from './bot-check.js';
import { Camera } from './camera.js';
import { TEXT } from './i18n.js';
import { Recorder } from './recorder.js';
import { averageScores, requestReview } from './review.js';
import { MINUTE, Session, formatTime, shuffle } from './session.js';

const $ = (id) => document.getElementById(id);
const screens = ['setup', 'interview', 'review'];
let session = null;
let timer = null;
const recorder = new Recorder();

/* Language: chosen on the start screen only, so it cannot change during an interview. */
let language = 'en';
let text = TEXT[language];
const message = (key) => text.messages[key] ?? text.messages.failed;

function setLanguage(next) {
  language = next;
  text = TEXT[language];
  document.documentElement.lang = language;
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = text[node.dataset.i18n];
  for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', text[node.dataset.i18nLabel]);
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = text[node.dataset.i18nPlaceholder];
  for (const node of document.querySelectorAll('[data-minutes]')) node.textContent = text.minutes(Number(node.dataset.minutes));
  for (const node of document.querySelectorAll('[data-privacy]')) node.href = `privacy.html?lang=${language}`;
  for (const node of document.querySelectorAll('[data-language]')) node.setAttribute('aria-pressed', node.dataset.language === language);
  $('camera-error').textContent = '';
  $('mic-error').textContent = '';
  showSettings();
  showFeedbackHint();
}
$('language').addEventListener('click', (event) => {
  const next = event.target.dataset.language;
  if (next && !$('start').disabled) setLanguage(next);
});

function show(name) {
  for (const id of screens) $(id).hidden = id !== name;
  $('language').hidden = name !== 'setup';
  $('footer').hidden = name === 'interview';
  // One camera panel moves between screens, so the video keeps playing.
  const slot = $(`${name}-camera`);
  if (slot) {
    slot.append($('camera'));
    if (camera.stream) $('video').play().catch(() => {});
  }
  window.scrollTo(0, 0);
}

/* Camera */
const camera = new Camera(({ on, stream, error }) => {
  $('video').srcObject = stream;
  $('video').hidden = !on;
  $('camera-off').hidden = on;
  $('camera-toggle').checked = on;
  $('camera-error').textContent = error && message(error);
});
$('camera-toggle').addEventListener('change', (event) => {
  $('camera-error').textContent = '';
  if (event.target.checked) camera.turnOn();
  else camera.turnOff();
});

/* Setup */
function settings() {
  const form = new FormData($('setup-form'));
  return { count: Number(form.get('count')), prep: Number(form.get('prep')), answer: Number(form.get('answer')) };
}

function showSettings() {
  const { count, prep, answer } = settings();
  $('count-value').textContent = count;
  $('answer-value').textContent = text.minutes(answer);
  $('answer').setAttribute('aria-valuetext', text.minutes(answer));
  $('total-time').textContent = text.totalTime(count * (prep + answer));
}
$('setup-form').addEventListener('input', showSettings);

// Feedback needs an API key on the server. Checked again when the student returns to the page.
let botCheckKey = null; // Set only where the server uses a bot check.
let feedbackReason = null; // Why feedback is off: a key of `messages` in i18n.js.
async function checkFeedback() {
  const status = await fetch('api/status').then((r) => r.json()).catch(() => ({}));
  const ready = Boolean(status.feedback);
  feedbackReason = status.reason ?? null;
  botCheckKey = status.botCheckKey ?? botCheckKey;
  showFeedbackHint();
  const box = $('feedback');
  if (ready === !box.disabled) return; // Keep the student's own choice.
  box.disabled = !ready;
  box.checked = ready;
  showFeedbackHint();
}

function showFeedbackHint() {
  $('feedback-hint').textContent = !$('feedback').disabled ? text.feedbackOn
    : feedbackReason ? message(feedbackReason) : text.feedbackOff;
}
window.addEventListener('focus', checkFeedback);
$('feedback').addEventListener('change', () => { $('mic-error').textContent = ''; });

$('setup-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const feedback = $('feedback').checked;
  $('mic-error').textContent = '';
  if (feedback) {
    $('start').disabled = true; // Wait for the browser's microphone question.
    try {
      await recorder.open();
    } catch (err) {
      $('mic-error').textContent = message(err.message);
      return;
    } finally {
      $('start').disabled = false;
    }
  }
  if (feedback && botCheckKey) loadBotCheck().catch(() => {}); // Tried again with the first answer.
  const { count, prep, answer } = settings();
  session = new Session({
    questions: shuffle(QUESTIONS).slice(0, count).map((question) => question[language]),
    prepMs: prep * MINUTE,
    answerMs: answer * MINUTE,
    now: Date.now(),
  });
  session.feedback = feedback;
  show('interview');
  showPhase();
  timer = setInterval(update, 250);
});

/* Interview */
function showPhase() {
  recorder.stop();
  if (session.phase === 'done') return showReview();
  const number = session.rounds.length;
  const total = session.questions.length;
  const left = text.left(session.questionsLeft);
  const preparing = session.phase === 'prep';
  $('interview').dataset.phase = session.phase;
  $('progress').textContent = text.progress(number, total);
  $('left').textContent = left;
  $('phase').textContent = preparing
    ? text.prepare
    : session.feedback ? text.answerRecording : text.answer;
  $('question').textContent = session.round.question;
  $('advance').textContent = preparing ? text.answerNow : text.finishAnswer;
  $('announce').textContent = preparing
    ? `${text.progress(number, total)}. ${left}. ${session.round.question} ${text.prepare}.`
    : text.answerStarted;
  if (preparing) {
    $('notes-label').textContent = text.notesFor(number);
    $('notes').value = '';
  } else if (session.feedback) {
    recordAnswer(session, session.round);
  }
  showTime();
}

async function recordAnswer(owner, round) {
  round.review = { status: 'waiting' };
  round.recording = await recorder.start();
  reviewRound(owner, round);
}

// Each answer is reviewed as soon as it ends, so a slow review does not hold up the others.
async function reviewRound(owner, round) {
  round.review = { status: 'waiting' };
  showRound(owner, round);
  const onBusy = () => {
    round.review = { status: 'waiting', busy: true };
    showRound(owner, round);
  };
  const getToken = botCheckKey && (() => botCheckToken(botCheckKey, language));
  round.review = await requestReview(round, language, { onBusy, getToken });
  showRound(owner, round);
}

function showTime() {
  const now = Date.now();
  const left = Math.max(0, session.phaseEndsAt - now);
  $('phase-time').textContent = formatTime(left);
  $('phase-bar').style.transform = `scaleX(${left / (session.phaseEndsAt - session.phaseStartedAt)})`;
}

function update() {
  if (session.tick(Date.now())) showPhase();
  else showTime();
}

$('notes').addEventListener('input', () => { session.round.notes = $('notes').value; });
$('advance').addEventListener('click', () => {
  session.advance(Date.now());
  showPhase();
});
$('end').addEventListener('click', () => {
  if (!confirm(text.endConfirm)) return;
  session.stop(Date.now());
  showPhase();
});
window.addEventListener('beforeunload', (event) => {
  if (session && session.phase !== 'done') event.preventDefault();
});

/* Review */
const spent = (round) => text.spent(formatTime(round.prepMs), formatTime(round.answerMs));

function summary() {
  const time = formatTime(session.finishedAt - session.startedAt);
  return text.summary(session.rounds.length, session.questions.length, time);
}

function element(tag, content, className = '') {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  return node;
}

function scoreList(scores) {
  const list = element('dl', '', 'scores');
  for (const [name, value] of Object.entries(scores)) {
    const row = document.createElement('div');
    row.append(element('dt', name), element('dd', `${value.toLocaleString(language)} / 5`));
    list.append(row);
  }
  return list;
}

const SCORES = (r) => ({ [text.confidence]: r.confidence, [text.content]: r.content, [text.structure]: r.structure });

function feedbackNodes(owner, round) {
  const review = round.review;
  if (!review) return owner.feedback ? [element('p', text.notAnswered, 'pending')] : [];
  if (review.status === 'waiting') return [element('p', review.busy ? text.busy : text.reviewing, 'pending spinner')];
  if (review.status === 'skipped') return [element('p', message(review.message), 'pending')];
  if (review.status === 'failed') {
    const retry = element('button', text.retry, 'quiet retry');
    retry.type = 'button';
    retry.addEventListener('click', () => reviewRound(owner, round));
    return [element('p', message(review.message), 'error'), retry];
  }
  const advice = (label, phrase) => {
    const line = element('p', '', 'advice');
    line.append(element('strong', label), phrase);
    return line;
  };
  const transcript = document.createElement('details');
  transcript.append(element('summary', text.said), element('p', review.transcript));
  return [
    scoreList(SCORES(review)),
    advice(text.worked, review.strength),
    advice(text.tryThis, review.suggestion),
    transcript,
  ];
}

function roundItem(owner, round) {
  const item = document.createElement('li');
  const notes = round.notes.trim();
  item.append(
    element('h2', round.question),
    element('p', spent(round), 'hint digits'),
    ...feedbackNodes(owner, round),
    element('p', notes ? `${text.notes}\n${notes}` : text.noNotes, notes ? 'written' : 'written hint'),
  );
  return item;
}

function showOverall() {
  const reviews = session.rounds.map((round) => round.review).filter(Boolean);
  const ready = reviews.filter((review) => review.status !== 'waiting').length;
  $('review-progress').hidden = ready === reviews.length;
  $('review-progress').textContent = ready === reviews.length ? '' : text.reviewProgress(ready, reviews.length);
  const average = averageScores(session.rounds);
  $('overall').replaceChildren(...(average ? [element('h2', text.average), scoreList(SCORES(average))] : []));
}

// Updates one answer on the summary, if that interview is still on screen.
function showRound(owner, round) {
  if (owner !== session || session.phase !== 'done') return;
  $('review-list').children[session.rounds.indexOf(round)]?.replaceWith(roundItem(owner, round));
  showOverall();
}

function showReview() {
  clearInterval(timer);
  camera.turnOff();
  recorder.close();
  $('review-summary').textContent = summary();
  $('review-list').replaceChildren(...session.rounds.map((round) => roundItem(session, round)));
  showOverall();
  show('review');
  $('review-title').focus();
}

function resultText(round, i) {
  const lines = [`${i + 1}. ${round.question}`, spent(round)];
  const review = round.review;
  if (review?.status === 'done') {
    const scores = Object.entries(SCORES(review)).map(([name, value]) => `${name} ${value}/5`);
    lines.push('', scores.join(', '), text.worked + review.strength, text.tryThis + review.suggestion);
    lines.push('', text.said, review.transcript);
  }
  if (review?.status === 'waiting') lines.push('', text.notReady);
  lines.push('', round.notes.trim() ? text.notes + round.notes.trim() : text.noNotes);
  return lines.join('\n');
}

$('download').addEventListener('click', () => {
  const body = session.rounds.map(resultText).join('\n\n---\n\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([`${text.title}\n${summary()}\n\n${body}\n`], { type: 'text/plain' }));
  link.download = text.fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
$('restart').addEventListener('click', () => show('setup'));

setLanguage('en');
checkFeedback();
show('setup');
