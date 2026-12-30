import test from 'node:test';
import assert from 'node:assert/strict';
import { MINUTE, Session, formatTime, shuffle } from '../public/session.js';
import { QUESTIONS } from '../public/questions.js';

const start = ({ count = 3, prep = 1, answer = 3 } = {}) =>
  new Session({ questions: QUESTIONS.slice(0, count), prepMs: prep * MINUTE, answerMs: answer * MINUTE, now: 0 });

for (const [count, prep, answer] of [[1, 1, 2], [5, 3, 3], [10, 3, 5]]) {
  test(`${count} questions, ${prep} min prep, ${answer} min answers run in full`, () => {
    const session = start({ count, prep, answer });
    for (let now = 0; session.phase !== 'done'; now += 250) session.tick(now);
    assert.equal(session.rounds.length, count);
    assert.equal(session.finishedAt, count * (prep + answer) * MINUTE);
    assert.ok(session.rounds.every((r) => r.prepMs === prep * MINUTE && r.answerMs === answer * MINUTE));
  });
}

test('questions left counts down to zero', () => {
  const session = start({ count: 3 });
  const left = [];
  for (let now = 0; session.phase !== 'done'; session.advance((now += 1000))) {
    if (session.phase === 'prep') left.push(session.questionsLeft);
  }
  assert.deepEqual(left, [2, 1, 0]);
});

test('finishing early does not add questions', () => {
  const session = start({ count: 2 });
  for (let now = 0; session.phase !== 'done'; ) session.advance((now += 1000));
  assert.equal(session.rounds.length, 2);
  assert.equal(session.finishedAt, 4000);
});

test('waking from sleep moves on one phase and caps the recorded time', () => {
  const session = start();
  session.tick(10 * MINUTE);
  assert.equal(session.phase, 'answer');
  assert.equal(session.round.prepMs, MINUTE);
  session.tick(60 * MINUTE);
  assert.equal(session.rounds.length, 2);
  assert.equal(session.rounds[0].answerMs, 3 * MINUTE);
});

test('stopping records the time spent so far', () => {
  const session = start({ prep: 2 });
  session.advance(30_000);
  session.stop(75_000);
  assert.equal(session.round.prepMs, 30_000);
  assert.equal(session.round.answerMs, 45_000);
});

test('helpers', () => {
  assert.equal(formatTime(61_000), '1:01');
  assert.equal(formatTime(-5), '0:00');
  const ids = QUESTIONS.map((question) => question.en);
  assert.deepEqual(shuffle(ids).sort(), [...ids].sort());
});
