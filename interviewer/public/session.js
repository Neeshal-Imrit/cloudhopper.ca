// Interview timing rules. No page code here, so the rules can be tested alone.
export const MINUTE = 60_000;

export function shuffle(items, random = Math.random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export class Session {
  constructor({ questions, prepMs, answerMs, now }) {
    this.questions = questions;
    this.prepMs = prepMs;
    this.answerMs = answerMs;
    this.startedAt = now;
    this.rounds = []; // { question, notes, prepMs, answerMs }
    this.phase = null; // 'prep' | 'answer' | 'done'
    this.nextQuestion(now);
  }

  get round() {
    return this.rounds.at(-1);
  }

  // Questions still to come after the current one.
  get questionsLeft() {
    return this.questions.length - this.rounds.length;
  }

  setPhase(phase, now, duration) {
    this.phase = phase;
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + duration;
  }

  nextQuestion(now) {
    if (this.questionsLeft === 0) return this.finish(now);
    this.rounds.push({ question: this.questions[this.rounds.length], notes: '', prepMs: 0, answerMs: 0 });
    this.setPhase('prep', now, this.prepMs);
  }

  recordPhase(now) {
    const spent = Math.min(now, this.phaseEndsAt) - this.phaseStartedAt;
    if (this.phase === 'prep') this.round.prepMs = spent;
    if (this.phase === 'answer') this.round.answerMs = spent;
  }

  // Moves on: preparation to answer, answer to the next question.
  advance(now) {
    if (this.phase === 'done') return;
    this.recordPhase(now);
    if (this.phase === 'prep') this.setPhase('answer', now, this.answerMs);
    else this.nextQuestion(now);
  }

  // Returns true if the phase changed because time ran out.
  tick(now) {
    if (this.phase === 'done' || now < this.phaseEndsAt) return false;
    this.advance(now);
    return true;
  }

  stop(now) {
    if (this.phase === 'done') return;
    this.recordPhase(now);
    this.finish(now);
  }

  finish(now) {
    this.phase = 'done';
    this.finishedAt = now;
  }
}

export function formatTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
