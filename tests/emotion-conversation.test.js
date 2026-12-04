'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const EmotionEngine = require('../emotion-engine.js');
const Conversation = require('../lib/emotion-conversation.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
assert.match(html, /<script src="lib\/emotion-conversation\.js"><\/script>/);
assert.match(html, /id="emChatText" oninput="emConversationInputChanged\(\)"/);
assert.match(html, /EM_LAST=analysis;emRender\(analysis\)/);
assert.match(html, /function emConversationCleanup\(\)/);
assert.match(html, /processLocally=true/);
assert.match(html, /function emConversationLocalFallbackMessage\(availability,installAvailable\)/);
assert.match(html, /دکمهٔ «نصب گفتار فارسی محلی» را بزنید/);
assert.match(html, /این مرورگر API تشخیص گفتار محلی را پشتیبانی نمی‌کند/);
assert.match(html, /مجوز Microphone را برای همین نشانی روی Allow بگذارید/);
assert.match(html, /event\.error==='audio-capture'/);
assert.match(html, /window\.confirm\(/);
assert.match(html, /emConversationAnalyze\(snapshot,\{newTurn:true,clearDraftAfter:true/);
assert.match(html, /emConversationAnalyze\(finalText,\{newTurn:true,clearDraftAfter:true/);
assert.match(serviceWorker, /shahr-advisor-pc-v40/);
assert.match(serviceWorker, /\.\/lib\/emotion-conversation\.js/);
const conversationStart = html.indexOf('function emConversationInputChanged');
const conversationEnd = html.indexOf('function emStopPlaybackOnly', conversationStart);
assert.ok(conversationStart >= 0 && conversationEnd > conversationStart);
assert.doesNotMatch(html.slice(conversationStart, conversationEnd), /store\.set|localStorage/);
assert.match(html, /if\(typeof emStop==='function'&&\(v!=='tool'\|\|!document\.getElementById\('emText'\)\)\)\{emStop\(\);if\(typeof emConversationCleanup==='function'\)emConversationCleanup\(\)\}/);

const angry = EmotionEngine.analyze('از این وضعیت عصبانی و کلافه‌ام');
assert.equal(angry.layers.length, 20);
assert.match(Conversation.buildReply(angry, angry.text), /ناراحت‌کننده|فرساینده/);

const sad = EmotionEngine.analyze('خیلی ناراحتم و امیدی ندارم');
assert.match(Conversation.buildReply(sad, sad.text), /متأسفم|عجله نکنید/);

const happy = EmotionEngine.analyze('چه روز خوبی دارم و خوشحالم');
assert.match(Conversation.buildReply(happy, happy.text), /خوشحالم/);

const question = EmotionEngine.analyze('چطور این کار را انجام بدهم؟');
assert.match(Conversation.buildReply(question, question.text), /زمینهٔ بیشتری/);

const riskText = 'من خودم را می‌کشم';
const risk = EmotionEngine.analyze(riskText);
assert.equal(Conversation.needsImmediateSupport(riskText), true);
assert.equal(Conversation.needsImmediateSupport('دیگر نمی‌خواهم زندگی کنم'), true);
assert.equal(Conversation.needsImmediateSupport('کاش بمیرم'), true);
assert.match(Conversation.buildReply(risk, riskText), /خدمات اضطراری محل/);

const summary = Conversation.summary(angry);
assert.equal(summary.label, angry.primary.label);
assert.equal(summary.sentiment, angry.sentiment.label);
assert.ok(summary.tags.length > 0);

const state = { turns: [], nextTurnId: 1 };
const first = Conversation.processTurn(EmotionEngine, 'امروز خیلی خوشحالم', state, { newTurn: true });
assert.equal(first.ok, true);
assert.equal(first.analysis.layers.length, 20);
assert.equal(first.turns.length, 1);
assert.equal(first.turn.id, 1);
assert.equal(state.turns.length, 0, 'processing must not mutate caller state before it is committed');
const second = Conversation.processTurn(EmotionEngine, 'این روز برایم مهم است', { turns: first.turns, nextTurnId: first.nextTurnId }, { newTurn: true });
assert.equal(second.turns.length, 2, 'typed messages must form separate turns');
assert.equal(second.turn.id, 2);
const revised = Conversation.processTurn(EmotionEngine, 'امروز واقعاً خیلی خوشحالم', { turns: second.turns, nextTurnId: second.nextTurnId }, { revisionId: 1 });
assert.equal(revised.turns.length, 2, 'editing a draft must update its turn rather than append a duplicate');
assert.equal(revised.turn.text, 'امروز واقعاً خیلی خوشحالم');
assert.equal(Conversation.processTurn(EmotionEngine, 'x', state, {}).reason, 'short');
assert.equal(Conversation.processTurn(null, 'متن معتبر', state, {}).reason, 'engine');

assert.equal(Conversation.buildReply({ ok: false }, ''), 'متوجه نشدم؛ اگر مایلید، جمله را دوباره بگویید یا بنویسید.');
console.log('emotion-conversation: offline replies, multi-turn state, 20-layer analysis and safety prompt passed');
