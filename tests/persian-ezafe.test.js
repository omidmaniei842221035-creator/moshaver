/* Offline regression tests for the Persian phrase-reading lexicon. */
'use strict';
const assert = require('node:assert/strict');
const lexicon = require('../lib/tts/fa-reading-lexicon.js');
const kasra = '\u0650';

assert.equal(lexicon.version, '1.0.0');
assert.ok(lexicon.entryCount >= 350, 'the curated offline phrase database should remain substantial');

function annotated(text) {
  return lexicon.annotate(text);
}

assert.equal(annotated('وام مسکن').text, `وام${kasra} مسکن`, 'the requested mortgage phrase needs an ezafe after وام');
assert.equal(
  annotated('متقاضی دریافت وام مسکن').text,
  `متقاضی${kasra} دریافت${kasra} وام${kasra} مسکن`,
  'a recognized nested sequence should mark each curated nominal link'
);
assert.equal(annotated('وام ودیعه مسکن').text, `وام${kasra} ودیعه${kasra} مسکن`);
assert.equal(annotated('تسهیلات کمک‌ودیعه مسکن').text, `تسهیلات${kasra} کمک‌ودیعه${kasra} مسکن`);
assert.equal(annotated('سقف کلی تسهیلات کمک‌ودیعه مسکن').text, `سقف${kasra} کلی${kasra} تسهیلات${kasra} کمک‌ودیعه${kasra} مسکن`);
assert.equal(annotated('وام قرض‌الحسنه ازدواج').text, `وام${kasra} قرض‌الحسنه${kasra} ازدواج`);
assert.equal(annotated('مبلغ وام مسکن').text, `مبلغ${kasra} وام${kasra} مسکن`, 'overlapping entries should combine without duplicate marks');

const explicit = annotated(`وام${kasra} مسکن`);
assert.equal(explicit.text, `وام${kasra} مسکن`, 'a user-supplied kasra must not be duplicated or changed');
assert.equal(explicit.inserted, 0);
assert.equal(annotated('وام مسكن').text, `وام${kasra} مسكن`, 'Arabic kaf spelling variants should still match');
assert.equal(annotated('وام\nمسکن').text, `وام${kasra}\nمسکن`, 'line breaks may separate a phrase without losing its lexical link');

assert.equal(annotated('وام، مسکن').text, 'وام، مسکن', 'punctuation breaks a lexical match');
assert.equal(annotated('وام به بانک پرداخت شد').inserted, 0, 'the analyzer must not infer ezafe for arbitrary adjacent words');
assert.equal(annotated('پدربزرگ').inserted, 0, 'lexicalized single-word compounds must remain untouched');
assert.equal(annotated('در خانه جدید').text, `در خانه${kasra} جدید`, 'the preposition در must not be mistaken for the noun در');

console.log(`Persian ezafe lexicon tests passed: ${lexicon.entryCount} entries, exact phrase matching, spelling variants, and conservative boundaries.`);
