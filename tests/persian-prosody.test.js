/* Offline regression checks for the Persian speech planner. Run: node tests/persian-prosody.test.js */
'use strict';
const assert = require('node:assert/strict');
const EmotionEngine = require('../emotion-engine.js');

function plan(text) {
  const analysis = EmotionEngine.analyze(text);
  assert.equal(analysis.ok, true, `analysis should succeed: ${text}`);
  const rows = EmotionEngine.speechPlan(analysis);
  assert.ok(rows.length, `speech plan should contain at least one unit: ${text}`);
  return rows[0];
}

const neutral = plan('امروز جلسه برگزار می‌شود.');
assert.ok(neutral.rate < 1, 'neutral/formal speech should be paced below the former 1.0 default');
assert.equal(neutral.questionType, 'none');

const excited = plan('خیلی خوشحالم که دوباره دیدمت!');
assert.ok(excited.rate <= 1.05, 'even high-energy speech must not run away into rapid delivery');

const plainPositive = EmotionEngine.analyze('امروز هوا خوب است.');
assert.notEqual(plainPositive.primary.id, 'happy', 'a single mild positive word should not force an excited reading style');

const wh = plan('چرا نتیجه هنوز اعلام نشده؟');
assert.equal(wh.questionType, 'wh');
assert.equal(wh.speechAnalysis.finalTone, 'low', 'Persian wh-questions are planned with a low final boundary');

const polar = plan('آیا نتیجه را بررسی کردی؟');
assert.equal(polar.questionType, 'polar');
assert.equal(polar.speechAnalysis.finalTone, 'rise', 'yes/no questions use a distinct rising boundary');
assert.ok(wh.pauseAfter >= 480 && polar.pauseAfter >= 500, 'question boundaries need adequate inter-clause pauses');

const focused = plan('فقط امروز درخواست را ثبت کنید.');
assert.ok(focused.speechAnalysis.focusCandidates.some(x => x.word === 'امروز'));
assert.ok(focused.emphasisSpans.some(x => focused.ttsText.slice(x.start, x.end) === 'امروز'), 'explicit focus markers should reach the neural synthesis plan');

const complex = plan('این درخواست که پس از بررسی مدارک و تأیید کمیته، در سامانه ثبت شده است، چه زمانی پاسخ خواهد گرفت؟');
assert.ok(complex.speechAnalysis.complexity > neutral.speechAnalysis.complexity);
assert.ok(complex.speechAnalysis.tempoFactor < neutral.speechAnalysis.tempoFactor, 'syntactically heavier clauses should be paced more carefully');
assert.equal(complex.speechAnalysis.layers.length, 8, 'speech plan should expose the eight analysis layers');

const ellipsis = plan('کمی صبر کنید…');
assert.ok(ellipsis.pauseAfter >= 650, 'ellipsis should trigger a longer reflective pause');

console.log('Persian prosody tests passed:', {
  neutralRate: neutral.rate,
  excitedRate: excited.rate,
  whQuestion: wh.speechAnalysis.finalTone,
  polarQuestion: polar.speechAnalysis.finalTone,
  complexTempo: complex.speechAnalysis.tempoFactor,
  layers: complex.speechAnalysis.layers.map(x => x.id)
});
