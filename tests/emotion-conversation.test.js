'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const EmotionEngine = require('../emotion-engine.js');
const Conversation = require('../lib/emotion-conversation.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const localAsr = fs.readFileSync(path.join(root, 'lib/asr/persian-local-asr.js'), 'utf8');
assert.match(html, /<script src="lib\/asr\/persian-local-asr\.js"><\/script>/);
assert.match(html, /<script src="lib\/emotion-conversation\.js"><\/script>/);
assert.match(html, /id="emChatText" oninput="emConversationInputChanged\(\)"/);
assert.match(html, /EM_LAST=analysis;emRender\(analysis\)/);
assert.match(html, /function emConversationCleanup\(\)/);
assert.match(html, /function emConversationBeginRecognition\(sessionToken\)/);
assert.match(html, /emConversationAnalyze\(snapshot,\{newTurn:true,clearDraftAfter:true/);
assert.match(html, /emConversationAnalyze\(finalText,\{newTurn:true,clearDraftAfter:true/);
assert.match(html, /Whisper فارسی روی همین دستگاه/);
assert.match(html, /دریافت مدل فارسی محلی \(~۵۷ MiB\)/);
assert.doesNotMatch(html, /SpeechRecognition|webkitSpeechRecognition|emChatRemoteConsent|remoteConsent/);
assert.match(html, /function emConversationGroundedReply\(text,helper,fallback\)/);
assert.match(html, /replyBuilder:\(analysis,message,fallback\)=>emConversationGroundedReply\(message,helper,fallback\)/);
assert.match(html, /grText\(grAsk\(query,\{mode:'all'\}\)\)/);
assert.match(html, /const previous=turns\.slice\(\)\.reverse\(\)\.find\(/);
assert.match(html, /عنوان سند: '\+d\.title/);
assert.match(html, /const meta=\[d\.title,d\.no\]/);
assert.match(html, /w\+' '\+\(r\.p\.meta\|\|''\)/);
assert.ok(html.includes('([0-9۰-۹٠-٩]+)\\s*از\\s*[0-9۰-۹٠-٩]+'), 'PDF page markers should accept Persian and Arabic-Indic digits');
assert.match(html, /پاسخ با نقل‌قول و نشانی سند\/صفحه همراه است/);
const replyStart = html.indexOf('function emConversationGroundedReply');
const replyEnd = html.indexOf('\nfunction emConversationInputChanged', replyStart);
assert.ok(replyStart >= 0 && replyEnd > replyStart, 'the conversation route helper should be extractable for focused tests');
const replyContext = { console: { warn: () => {} }, GR_NO: 'پاسخ قطعی از اسناد موجود قابل استخراج نیست.', EM_CHAT: { turns: [] } };
vm.createContext(replyContext);
vm.runInContext(html.slice(replyStart, replyEnd) + '\nthis.emConversationGroundedReply = emConversationGroundedReply;', replyContext);
let routed = null;
replyContext.grAsk = (text, options) => { routed = { text, options }; return { verdict: 'ok' }; };
replyContext.grText = () => 'متن مستند: «شرط تسهیلات»\nنشانی: بخشنامه آزمایشی، صفحه ۲';
const routeHelper = { isRegulatoryQuestion: Conversation.isRegulatoryQuestion, isRegulatoryFollowUp: Conversation.isRegulatoryFollowUp, needsImmediateSupport: Conversation.needsImmediateSupport };
assert.match(replyContext.emConversationGroundedReply('شرایط تسهیلات در بخشنامه چیست؟', routeHelper, 'پاسخ عمومی'), /نشانی: بخشنامه آزمایشی، صفحه ۲/);
assert.equal(routed.options.mode, 'all', 'spoken and typed regulation questions must search every registered/uploaded document');
assert.equal(replyContext.emConversationGroundedReply('از نرخ سود ناراحتم', routeHelper, 'پاسخ همراهانه'), 'پاسخ همراهانه');
assert.equal(routed.text, 'شرایط تسهیلات در بخشنامه چیست؟', 'non-regulatory messages should not invoke the document search');
replyContext.EM_CHAT.turns = [{ text: 'شرایط تسهیلات در بخشنامه چیست؟', reply: 'مفاد مرتبط — نشانی: بخشنامه آزمایشی، صفحه ۲' }];
assert.equal(Conversation.isRegulatoryFollowUp('بیشتر توضیح بده'), true);
assert.match(replyContext.emConversationGroundedReply('بیشتر توضیح بده', routeHelper, 'پاسخ عمومی'), /نشانی: بخشنامه آزمایشی، صفحه ۲/);
assert.equal(routed.text, 'شرایط تسهیلات در بخشنامه چیست؟', 'a generic follow-up should reuse the prior cited circular question without diluting its retrieval terms');
replyContext.EM_CHAT.turns = [];
replyContext.grAsk = () => { throw new Error('search unavailable'); };
assert.match(replyContext.emConversationGroundedReply('بخشنامهٔ بارگذاری‌شده را توضیح بده', routeHelper, 'پاسخ عمومی'), /پاسخ قطعی از اسناد موجود قابل استخراج نیست/);
assert.match(localAsr, /language: 'fa'/);
assert.match(localAsr, /whisper-base-q5_1-fa/);
assert.match(localAsr, /same-origin Whisper\.cpp WASM worker/);
assert.match(localAsr, /context\.transcribeData\(mono/);
assert.doesNotMatch(localAsr, /transcribeFile\s*\(/);
assert.match(localAsr, /MODEL_CACHE_HEADER/);
assert.match(serviceWorker, /shahr-advisor-pc-v45/);
assert.match(serviceWorker, /shahr-advisor-asr-v2/);
assert.match(serviceWorker, /\.\/lib\/asr\/whisper\/wasm\/whisper-node\.wasm/);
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

const question = EmotionEngine.analyze('چطور می‌توانم برای وام اقدام کنم؟');
assert.match(Conversation.buildReply(question, question.text), /زمینهٔ بیشتری/);
assert.equal(Conversation.isRegulatoryQuestion('شرایط تسهیلات در بخشنامه چیست؟'), true);
assert.equal(Conversation.isRegulatoryQuestion('بخشنامهٔ بارگذاری‌شده را توضیح بده'), true);
assert.equal(Conversation.isRegulatoryQuestion('دربارهٔ بخشنامه‌های بانکی آپلودشده صحبت کن و توضیح بده'), true);
assert.equal(Conversation.isRegulatoryQuestion('این بخشنامه را برایم تشریح کن'), true);
assert.equal(Conversation.isRegulatoryQuestion('بند ۳ را توضیح بده'), true);
assert.equal(Conversation.isRegulatoryQuestion('وام برای کارکنان چه شرایطی داره'), true);
assert.equal(Conversation.isRegulatoryQuestion('تسهیلات همدلی شهر'), true, 'short bank-topic prompts should not fall back to the generic response');
assert.equal(Conversation.isRegulatoryQuestion('از نرخ سود ناراحتم'), false, 'a non-question emotional statement should keep the supportive path');
assert.equal(Conversation.isRegulatoryQuestion('چرا امروز ناراحتم؟'), false, 'unrelated questions should keep the supportive path');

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
const sourceAnswer = 'متن مستند: «حداکثر مدت بازپرداخت ۳۶ ماه است.»\nنشانی: بخشنامه آزمایشی، صفحه ۲';
const grounded = Conversation.processTurn(EmotionEngine, 'حداکثر مدت بازپرداخت در بخشنامه چند ماه است؟', state, {
  newTurn: true,
  replyBuilder: (analysis, text, fallback) => Conversation.isRegulatoryQuestion(text) ? sourceAnswer : fallback
});
assert.equal(grounded.turn.reply, sourceAnswer, 'a grounded answer should replace the generic response in the shared turn pipeline');
assert.equal(grounded.turns[0].reply, sourceAnswer, 'the saved conversation turn should retain its citation');
const safeOverride = Conversation.processTurn(EmotionEngine, riskText, state, { newTurn: true, replyBuilder: () => 'پاسخ مقرراتی ناامن' });
assert.match(safeOverride.turn.reply, /خدمات اضطراری محل/, 'the safety response must not be replaced by document routing');
assert.equal(Conversation.processTurn(EmotionEngine, 'x', state, {}).reason, 'short');
assert.equal(Conversation.processTurn(null, 'متن معتبر', state, {}).reason, 'engine');

assert.equal(Conversation.buildReply({ ok: false }, ''), 'متوجه نشدم؛ اگر مایلید، جمله را دوباره بگویید یا بنویسید.');
console.log('emotion-conversation: grounded regulation routing, citations, multi-turn state, local Whisper ASR wiring, 20-layer analysis and safety prompt passed');
