/*!
 * Emotion Conversation — deterministic offline replies, with an injectable grounded-answer hook.
 * This module never persists or transmits conversation text.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.EmotionConversation = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var NEGATIVE = { angry: true, furious: true, frustrated: true, disgusted: true, contemptuous: true, sarcastic: true };
  var SUPPORTIVE = { sad: true, longing: true, hopeless: true, anxious: true, scared: true, ashamed: true, pleading: true };
  var POSITIVE = { happy: true, excited: true, grateful: true, hopeful: true, romantic: true, intimate: true, humorous: true };

  function normalize(text) {
    return String(text == null ? '' : text).toLowerCase()
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\u200c\u200d]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  var BANK_TOPIC = /بانک|بانکی|بخشنامه|اطلاعیه|دستورالعمل|ضوابط|ضابطه|مقررات|قانون|قوانین|تسهیلات|وام|قرض|اعتبار|ضامن|وثیقه|وثایق|سقف|حداکثر|حداقل|شرایط|الزام|نرخ|سود|کارمزد|میانگین|معدل|سپرده|بازپرداخت|اقساط|قسط|تنفس|مهلت|تعهد|ضمانت|چک|سفته|برات|گام|مرابحه|مدارک|قرارداد|استعلام|رتبه/;
  var DOCUMENT_REFERENCE = /بخشنامه|اطلاعیه|دستورالعمل|ضوابط|ضابطه|مقررات|قانون|سند|فایل|پی\s*دی\s*اف|pdf|آپلود|بارگذار|ماده|تبصره|بند|پیوست|جدول|فصل/;
  var QUESTION_INTENT = /[؟?]|(?:^|[\s،,:؛])(?:آیا|چه|چی|چیست|چیه|چند|چقدر|چنده|چگونه|چطور|چجوری|کدام|کدوم|کجا|چرا)(?=$|[\s،,:؛؟?])|توضیح|تشریح|شرح|خلاصه|معنی|مفهوم|منظور|مقصود|تفسیر|بازگو|بگو|بگید|بفرما|روشن\s*کن|مقایسه\s*کن|استعلام\s*کن|جستجو\s*کن|پیدا\s*کن|صحبت\s*کن|حرف\s*بزن|راهنمایی|اطلاعات\s*بده|می\s*خواهم\s*بدانم|می\s*خوام\s*بدونم|درباره|در\s*مورد/;
  var SELF_REPORT = /(?:حالم|احساسم|ناراحتم|عصبانی|خسته|نگرانم|می\s*ترسم|می\s*ترسیدم|خوشحالم|امیدوارم|ناامیدم|غمگینم|دلگیرم)/;
  var FOLLOW_UP = /(?:بیشتر|ادامه|جزئیات|توضیح|شرح|تشریح|مثال|منظورش|مقصودش|معنیش|این\s*(?:بخش|بند|مورد)|آن\s*(?:بخش|بند|مورد)|اون\s*(?:بخش|بند|مورد)|بگو|بگی|روشن\s*تر)/;

  function isRegulatoryQuestion(text) {
    var n = normalize(text);
    var hasTopic = BANK_TOPIC.test(n) || DOCUMENT_REFERENCE.test(n);
    var explicitIntent = QUESTION_INTENT.test(n);
    var topicPrompt = n.split(/\s+/).filter(Boolean).length <= 10 && !SELF_REPORT.test(n);
    var looksLikeQuestion = explicitIntent || topicPrompt;
    return hasTopic && looksLikeQuestion;
  }

  function isRegulatoryFollowUp(text) {
    var n = normalize(text);
    return n.length <= 120 && FOLLOW_UP.test(n);
  }

  function needsImmediateSupport(text) {
    var n = normalize(text);
    return /خودکشی|خودزنی|آسیب.{0,12}به خود|به خودم.{0,12}آسیب|خودم.{0,18}(?:بکشم|می کشم|می زنم|بزنم)|نمی ?(?:خواهم|خوام).{0,18}(?:زنده|زندگی)|نمی ?(?:خواهم|خوام) دیگر باشم|(?:می ?(?:خواهم|خوام)|دلم می ?خواهد|کاش|ای کاش).{0,18}(?:بمیرم|خودم.{0,8}بکشم|به زندگی.{0,8}پایان|زنده نباشم|دیگر نباشم)/.test(n);
  }

  function buildReply(analysis, text) {
    if (!analysis || !analysis.ok) return 'متوجه نشدم؛ اگر مایلید، جمله را دوباره بگویید یا بنویسید.';
    if (needsImmediateSupport(text)) {
      return 'متأسفم که این‌قدر سخت می‌گذرد. اگر همین حالا در خطر هستید یا ممکن است به خودتان آسیب بزنید، تنها نمانید و فوراً با خدمات اضطراری محل یا فردی قابل‌اعتماد تماس بگیرید. آیا اکنون در خطر فوری هستید؟';
    }

    var id = analysis.primary && analysis.primary.id || 'neutral';
    var sentiment = analysis.sentiment && analysis.sentiment.score || 0;
    if (NEGATIVE[id]) {
      return 'به‌نظر می‌رسد این موضوع ناراحت‌کننده یا فرساینده بوده است؛ ممکن است برداشت من از متن دقیق نباشد. اگر مایلید، بگویید کدام بخش برایتان مهم‌تر است تا با دقت بیشتری همراهی‌تان کنم.';
    }
    if (SUPPORTIVE[id] || (analysis.emotions && (analysis.emotions.sadness >= 45 || analysis.emotions.fear >= 45))) {
      return 'متأسفم که با چنین شرایط یا احساسی روبه‌رو هستید. لازم نیست عجله کنید؛ اگر دوست دارید، کمی بیشتر بگویید الان چه چیزی ذهنتان را درگیر کرده است.';
    }
    if (sentiment <= -30) {
      return 'می‌شنوم که این موضوع برایتان دشوار بوده است؛ ممکن است برداشت من از متن دقیق نباشد. دوست دارید دربارهٔ کدام بخش بیشتر صحبت کنیم؟';
    }
    if (id === 'grateful' || (analysis.emotions && analysis.emotions.gratitude >= 50)) {
      return 'خواهش می‌کنم؛ خوشحالم که این گفتگو برایتان مفید بوده است. دوست دارید موضوع دیگری را هم با هم بررسی کنیم؟';
    }
    if (POSITIVE[id] || sentiment >= 30) {
      return 'خوشحالم که این تجربهٔ خوب را با من در میان گذاشتید. چه چیزی در آن برایتان از همه مهم‌تر یا خوشایندتر بود؟';
    }
    if (id === 'curious' || (analysis.tones && analysis.tones.question >= 45) || /[؟?]/.test(String(text || ''))) {
      return 'سؤال شما را شنیدم. می‌توانم لحن و محتوای همین متن را بررسی کنم؛ اگر پاسخ اطلاعاتی می‌خواهید، لطفاً کمی زمینهٔ بیشتری بگویید.';
    }
    return 'متوجه شدم. دوست دارید کدام بخش را با هم بیشتر بررسی کنیم؟';
  }

  function summary(analysis) {
    if (!analysis || !analysis.ok) return { label: 'تحلیل نشد', sentiment: 'نامشخص', tags: [] };
    return {
      label: analysis.primary && analysis.primary.label || 'خنثی',
      confidence: analysis.primary && analysis.primary.confidence || 0,
      sentiment: analysis.sentiment && analysis.sentiment.label || 'خنثی',
      score: analysis.sentiment && analysis.sentiment.score || 0,
      tags: (analysis.tags || []).filter(function (tag) { return tag.kind !== 'prosody'; }).slice(0, 5).map(function (tag) { return tag.label; })
    };
  }

  function processTurn(engine, text, state, options) {
    options = options || {};
    state = state || {};
    var raw = String(text == null ? '' : text).trim();
    if (raw.length < 2) return { ok: false, reason: 'short' };
    if (!engine || typeof engine.analyze !== 'function') return { ok: false, reason: 'engine' };

    var analysis;
    try { analysis = engine.analyze(raw); }
    catch (error) { return { ok: false, reason: 'analysis', error: error }; }
    if (!analysis || !analysis.ok) return { ok: false, reason: 'analysis' };

    var turns = Array.isArray(state.turns) ? state.turns.slice() : [];
    var nextId = Number.isSafeInteger(state.nextTurnId) && state.nextTurnId > 0 ? state.nextTurnId : 1;
    var index = -1;
    if (!options.newTurn && options.revisionId != null) {
      index = turns.findIndex(function (turn) { return turn.id === options.revisionId; });
    }
    var reply = buildReply(analysis, raw);
    if (!needsImmediateSupport(raw) && typeof options.replyBuilder === 'function') {
      try {
        var contextualReply = options.replyBuilder(analysis, raw, reply);
        if (typeof contextualReply === 'string' && contextualReply.trim()) reply = contextualReply.trim();
      } catch (error) { /* fall back to the deterministic offline emotion response */ }
    }
    var turn = {
      id: index >= 0 ? turns[index].id : nextId++,
      text: raw,
      reply: reply,
      summary: summary(analysis)
    };
    if (index >= 0) turns[index] = turn;
    else {
      turns.push(turn);
      if (turns.length > 24) turns.shift();
    }
    return { ok: true, analysis: analysis, reply: reply, summary: turn.summary, turn: turn, turns: turns, nextTurnId: nextId };
  }

  return { buildReply: buildReply, summary: summary, processTurn: processTurn, needsImmediateSupport: needsImmediateSupport, isRegulatoryQuestion: isRegulatoryQuestion, isRegulatoryFollowUp: isRegulatoryFollowUp };
});
