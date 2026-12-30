import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEXT } from '../public/i18n.js';
import { QUESTIONS } from '../public/questions.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const shape = (list) => Object.entries(list).filter(([key]) => key !== 'messages').map(([key, value]) => `${key}:${typeof value}`).sort();

test('English and French have the same texts', () => {
  assert.deepEqual(shape(TEXT.fr), shape(TEXT.en));
  assert.deepEqual(Object.keys(TEXT.fr.messages).sort(), Object.keys(TEXT.en.messages).sort());
});

test('every question exists in both languages', () => {
  for (const question of QUESTIONS) assert.ok(question.en && question.fr, JSON.stringify(question));
});

test('every text the page asks for exists', () => {
  const html = [...read('../public/index.html').matchAll(/data-i18n(?:-\w+)?="(\w+)"/g)].map((m) => m[1]);
  const app = [...read('../public/app.js').matchAll(/\btext\.(\w+)/g)].map((m) => m[1]);
  for (const key of [...html, ...app]) assert.ok(key in TEXT.en, key);
});

test('the privacy page has the same sections in both languages', () => {
  const [en, fr] = read('../public/privacy.html').split('<article').slice(1);
  for (const tag of ['<h2>', '<p', '<strong>', '<a ']) assert.equal(fr.split(tag).length, en.split(tag).length, tag);
});

test('visitors are not shown the name of the AI model', () => {
  for (const file of ['index.html', 'privacy.html', 'app.js', 'captcha.js', 'review.js', 'i18n.js']) {
    assert.doesNotMatch(read(`../public/${file}`), /gemini/i, file);
  }
});
