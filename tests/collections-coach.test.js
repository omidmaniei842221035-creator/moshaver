'use strict';

const assert = require('node:assert/strict');
const Coach = require('../lib/collections-coach.js');

(async function run() {
  assert.equal(Coach.version, '1.1.0');
  assert.equal(Coach.normalize('ي كِ — بدهی\u200cمعوق'), 'ی ک بدهی معوق');
  assert.equal(Coach.analyze('   ').ok, false);

  const cases = [
    ['من هفتهٔ قبل واریز کردم ولی هنوز بدهی نشان می‌دهد', 'paid'],
    ['به مبلغ ثبت‌شده اعتراض دارم و محاسبه اشتباه است', 'dispute'],
    ['چند ماه است بیکارم و توان پرداخت قسط را ندارم', 'hardship'],
    ['درخواست مهلت و تقسیط مجدد دارم', 'arrangement'],
    ['شماره اشتباه است، من این شخص نیستم', 'wrong_person'],
    ['از این تماس‌ها خسته شده‌ام، شکایت می‌کنم', 'complaint'],
    ['الان نمی‌توانم صحبت کنم، بعداً تماس بگیرید', 'callback'],
    ['لطفاً ریز محاسبه و مبلغ را توضیح دهید', 'info'],
    ['دیگر به من زنگ نزنید', 'stop_contact']
  ];
  for (const [text, expected] of cases) {
    assert.equal(Coach.analyze(text).intent, expected, `intent for: ${text}`);
  }

  const queueItem = (input, index) => {
    const result = Coach.makePortfolioCase(input, `p-${index}`, `CASE-${String(index).padStart(4, '0')}`);
    assert.equal(result.ok, true, result.error);
    return result.value;
  };
  const verifiedDigits = Coach.makePortfolioCase({
    amount: '۱۲۳٬۴۵۶', daysOverdue: '۱۴', status: 'paid_review', followupInDays: '-۲', attempts30: '۳'
  }, 'p-10', 'CASE-0010');
  assert.equal(verifiedDigits.ok, true);
  assert.equal(verifiedDigits.value.amount, 123456, 'Persian digits and grouped rial amounts should parse');
  assert.equal(verifiedDigits.value.followupInDays, -2);
  assert.equal(Coach.makePortfolioCase({ amount: '-1', status: 'active' }, 'p-x', 'CASE-9999').ok, false);
  assert.equal(Coach.makePortfolioCase({ daysOverdue: '-4', status: 'active' }, 'p-x', 'CASE-9999').ok, false);
  assert.equal(Coach.makePortfolioCase({ status: 'invented_status', daysOverdue: '0' }, 'p-x', 'CASE-9999').ok, false);
  assert.equal(Coach.makePortfolioCase({ status: 'active' }, 'p-x', 'CASE-9999').ok, false, 'days past due must be explicit so missing data is not misclassified as current');

  const portfolio = [
    queueItem({ amount: '۵۰۰۰', daysOverdue: '۰', status: 'wrong_person' }, 1),
    queueItem({ amount: '۱۰۰۰۰', daysOverdue: '۱۵', status: 'paid_review', followupInDays: '-1' }, 2),
    queueItem({ amount: '۲۰۰۰۰', daysOverdue: '۴۵', status: 'promise', followupInDays: '2', promiseInDays: '-3' }, 3),
    queueItem({ amount: '۴۰۰۰۰', daysOverdue: '۹۵', status: 'active', followupInDays: '0' }, 4),
    queueItem({ amount: '۱۰۰۰۰۰', daysOverdue: '۱۰', status: 'resolved' }, 5)
  ];
  const portfolioReport = Coach.analyzePortfolio(portfolio);
  assert.equal(portfolioReport.totalCases, 4);
  assert.equal(portfolioReport.resolvedCases, 1);
  assert.equal(portfolioReport.totalBalance, 75000, 'the open-balance total should exclude resolved records');
  assert.equal(portfolioReport.followupsOverdue, 1);
  assert.equal(portfolioReport.dueToday, 1);
  assert.equal(portfolioReport.missedPromises, 1);
  assert.equal(portfolioReport.reviewCases, 2);
  assert.deepEqual(portfolioReport.queue.map(item => item.status), ['wrong_person', 'paid_review', 'promise', 'active']);
  assert.match(portfolioReport.queue[0].recommendation.action, /جزئیات بدهی را افشا نکنید/);
  assert.match(portfolioReport.queue[1].recommendation.action, /پرداخت دوباره نخواهید/);
  assert.match(portfolioReport.queue[2].recommendation.action, /امتناع تلقی نکنید/);
  assert.match(portfolioReport.queue[3].agingBand, /بیش از ۹۰/);

  const csv = 'case_id,amount_rial,days_past_due,status,followup_in_days,promise_in_days,contact_attempts_30d\nCASE-0010,"۱۲۳٬۴۵۶",۱۴,paid_review,-۲,,۳';
  const importedQueue = Coach.importPortfolioCsv(csv, 20);
  assert.equal(importedQueue.ok, true, importedQueue.error);
  assert.equal(importedQueue.cases.length, 1);
  assert.equal(importedQueue.cases[0].ref, 'CASE-0010');
  assert.equal(importedQueue.cases[0].amount, 123456);
  assert.equal(importedQueue.cases[0].followupInDays, -2);
  const roundTrip = Coach.importPortfolioCsv(Coach.exportPortfolioCsv(importedQueue.cases), 30);
  assert.equal(roundTrip.ok, true, roundTrip.error);
  assert.equal(roundTrip.cases[0].status, 'paid_review');
  assert.equal(Coach.importPortfolioCsv('case_id,customer_name,phone,amount_rial\nCASE-0001,A,09120000000,1').ok, false, 'CSV with personal data columns must be rejected');
  assert.equal(Coach.importPortfolioCsv('case_id,unknown_column\nCASE-0001,x').ok, false, 'unrecognized CSV columns must not be silently accepted');

  const paid = Coach.analyze('من قسط را واریز کردم، دوباره از من پول نخواهید');
  assert.match(paid.reply, /پرداخت دوباره را پیشنهاد نمی‌کنم/);
  assert.equal(paid.factsUsed, false);
  assert.equal(paid.transcriptStored, false);
  assert.equal(paid.trainingOnly, true);

  const noFacts = Coach.analyze('چرا این مبلغ در حساب من ثبت شده؟', {
    facts: { verified: false, amount: '۱۲۳٬۴۵۶', dueDate: '۱۴۰۵/۰۹/۰۱' }
  });
  assert.doesNotMatch(noFacts.reply, /۱۲۳٬۴۵۶|۱۴۰۵\/۰۹\/۰۱/);
  assert.ok(noFacts.safeguards.some(x => /تأیید نشده/.test(x)));

  const verified = Coach.analyze('لطفاً ریز محاسبه را توضیح دهید', {
    facts: { verified: true, amount: '۱۲۳٬۴۵۶ ریال', dueDate: '۱۴۰۵/۰۹/۰۱' }
  });
  assert.match(verified.reply, /۱۲۳٬۴۵۶ ریال/);
  assert.match(verified.reply, /۱۴۰۵\/۰۹\/۰۱/);
  assert.equal(verified.factsUsed, true);

  const arrangement = Coach.analyze('مهلت بیشتری می‌خواهم', {
    facts: { verified: true, approvedOptions: 'بررسی تقسیط طبق فرآیند مصوب' }
  });
  assert.match(arrangement.reply, /بررسی تقسیط طبق فرآیند مصوب/);
  assert.match(arrangement.reply, /به قرارداد، وضعیت پرونده/);

  const dispute = Coach.analyze('به بدهی ثبت‌شده اعتراض دارم', {
    facts: { verified: true, amount: '۱۰۰۰۰۰۰ ریال', approvedOptions: 'بخشودگی' }
  });
  assert.doesNotMatch(dispute.reply, /۱۰۰۰۰۰۰|بخشودگی/);

  assert.equal(Coach.course.length, 9);
  assert.equal(Coach.scenarios.length, 6);
  assert.ok(Coach.glossary.reduce((n, group) => n + group[1].length, 0) >= 30);
  for (const scenario of Coach.scenarios) {
    assert.ok(scenario.title && scenario.customer && scenario.objective);
  }

  Coach.setField('manualIntent', 'paid');
  Coach.setField('input', 'من پرداخت کردم');
  Coach.setField('traineeDraft', 'متوجه نگرانی شما هستم. اجازه دهید رسید را از مسیر امن با سامانه تطبیق بدهم؛ آیا شناسه پرداخت را دارید؟');
  const feedback = Coach.evaluateTraining();
  assert.ok(feedback);
  assert.equal(feedback.checks.length, 4);
  assert.equal(feedback.passed, 4);

  Coach.setField('manualIntent', 'wrong_person');
  Coach.setField('input', 'شماره اشتباه است');
  Coach.setField('traineeDraft', 'بابت تماس اشتباه عذر می‌خواهم. برای حفظ حریم خصوصی، جزئیاتی مطرح نمی‌کنم. آیا اجازه می‌دهید شماره را طبق روال بررسی کنم؟');
  const privacyFeedback = Coach.evaluateTraining();
  assert.equal(privacyFeedback.checks.length, 4);
  assert.equal(privacyFeedback.passed, 4);

  // Exercise the app-owned Whisper integration using a local-only mock engine.
  const oldDocument = global.document;
  const oldLocalAsr = global.PersianLocalASR;
  const oldSpeechRecognition = global.SpeechRecognition;
  const oldWebkitSpeechRecognition = global.webkitSpeechRecognition;
  const oldConfirm = global.confirm;
  const oldNeuralTTS = global.NeuralTTS;
  const oldAudioContext = global.AudioContext;
  let modelInstalled = false;
  let starts = 0;
  let cancellations = 0;
  let activeOptions = null;
  let pendingResolve = null;
  let resolveStart = null;
  const transcript = { value: 'متن پیشین' };
  const status = { textContent: '', classList: { toggle() {} } };
  const voiceInput = { value: '' };
  const voiceStatus = { textContent: '' };
  const voiceSpeakStatus = { textContent: '' };
  const voicePanel = { innerHTML: '' };
  const voiceTabs = { innerHTML: '' };
  let synthesized = [];
  let playedClips = 0;
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.destination = {}; }
    createBuffer(channels, length, sampleRate) {
      const samples = new Float32Array(length);
      return { sampleRate, getChannelData() { return samples; } };
    }
    createBufferSource() {
      const source = { connect() {}, stop() {}, start() { playedClips += 1; if (this.onended) this.onended(); } };
      return source;
    }
  }
  function makeSession(options) {
    return {
      async stop() {
        options.onStatus({ phase: 'transcribing', progress: 100 });
        options.onTranscript('من قسط را واریز کردم');
        return { text: 'من قسط را واریز کردم' };
      },
      async cancel() { cancellations += 1; }
    };
  }
  global.document = {
    hidden: false,
    getElementById(id) {
      if (id === 'ccCustomer') return transcript;
      if (id === 'ccVoiceInput') return voiceInput;
      if (id === 'ccMicStatus') return status;
      if (id === 'ccVoiceStatus') return voiceStatus;
      if (id === 'ccVoiceSpeakStatus') return voiceSpeakStatus;
      if (id === 'ccPanel') return voicePanel;
      if (id === 'ccTabs') return voiceTabs;
      return null;
    }
  };
  global.SpeechRecognition = class ForbiddenBrowserSpeechRecognition { constructor() { throw new Error('browser speech API must not be used'); } };
  global.webkitSpeechRecognition = global.SpeechRecognition;
  global.PersianLocalASR = {
    modelId: 'test-whisper-fa',
    async getModelStatus() { return { supported: true, installed: modelInstalled, loaded: false, modelId: 'test-whisper-fa' }; },
    async downloadModel(options) {
      if (options && options.onProgress) {
        options.onProgress({ phase: 'downloading', loaded: 1024 * 1024, total: 2 * 1024 * 1024, progress: 50 });
        options.onProgress({ phase: 'loading' });
        options.onProgress({ phase: 'ready' });
      }
      modelInstalled = true;
      return { installed: true, loaded: true };
    },
    describeError(code) { return 'local ASR error: ' + String(code || 'unknown'); },
    normalizeText(text) { return String(text || '').replace(/\s+/g, ' ').trim(); },
    startListening(options) {
      starts += 1;
      activeOptions = options;
      if (pendingResolve) {
        const session = makeSession(options);
        const promise = new Promise(resolve => { resolveStart = () => resolve(session); });
        promise.cancel = () => { cancellations += 1; };
        return promise;
      }
      options.onStatus({ phase: 'listening' });
      return Promise.resolve(makeSession(options));
    }
  };
  try {
    await Coach.refreshAsrModelStatus();
    assert.match(status.textContent, /۵۷ MiB|model/i);
    assert.equal(starts, 0);

    assert.equal(await Coach.installLocalSpeech(), true, 'the model button should install the bundled-model workflow');
    assert.equal(modelInstalled, true);
    assert.equal(await Coach.refreshAsrModelStatus(), true);

    // Dictation uses the installed local model and appends its editable transcript.
    const startedDictation = await Coach.toggleDictation();
    assert.equal(startedDictation, true);
    assert.equal(starts, 1);
    assert.equal(typeof activeOptions.onTranscript, 'function');
    await Coach.toggleDictation();
    assert.equal(transcript.value, 'متن پیشین من قسط را واریز کردم');
    assert.match(status.textContent, /مدل محلی فارسی/);

    // The direct voice conversation uses the same local model, then keeps the
    // existing local analyzer and offline Persian TTS response pipeline.
    Coach.setField('manualIntent', 'auto');
    global.NeuralTTS = {
      async init() {},
      async ensureVoice(voice) { return voice; },
      async synth(text, options) {
        synthesized.push({ text, voice: options.voice });
        return { audio: new Float32Array([0.1, 0.2]), sampleRate: 22050 };
      }
    };
    global.AudioContext = FakeAudioContext;
    Coach.setTab('voice');
    assert.equal(await Coach.startVoiceConversation(), true);
    assert.equal(starts, 2);
    assert.equal(activeOptions.onStatus instanceof Function, true);
    activeOptions.onTranscript('من قسط را واریز کردم');
    assert.equal(voiceInput.value, 'من قسط را واریز کردم');
    assert.match(voicePanel.innerHTML, /من قسط را واریز کردم/);
    assert.match(voicePanel.innerHTML, /پرداخت دوباره را پیشنهاد نمی‌کنم/);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(playedClips, 1, 'a local transcript should synthesize and play the existing reply');
    assert.equal(synthesized[0].voice, 'amir', 'the existing default speaker must remain selected');
    await new Promise(resolve => setTimeout(resolve, 650));
    assert.equal(starts, 3, 'after a reply, automatic listening should start another local ASR turn');
    Coach.stopVoiceConversation();

    // The same response pipeline accepts corrected, manually entered text.
    voiceInput.value = 'مهلت بیشتری می‌خواهم';
    const typedTurn = Coach.submitVoiceTranscript();
    assert.equal(typedTurn.intent, 'arrangement');
    assert.match(voicePanel.innerHTML, /گزینه‌های مجاز را بررسی کنیم/);
    Coach.clearVoiceConversation();
    assert.doesNotMatch(voicePanel.innerHTML, /من قسط را واریز کردم|مهلت بیشتری می‌خواهم/);

    // If the model is absent, speech capture is blocked rather than falling back
    // to any browser/cloud recognition service.
    modelInstalled = false;
    await Coach.refreshAsrModelStatus();
    const beforeMissingModel = starts;
    assert.equal(await Coach.startVoiceConversation(), false);
    assert.equal(starts, beforeMissingModel);
    assert.match(voiceStatus.textContent, /مدل فارسی محلی/);

    // Navigation while microphone startup is pending cancels the local capture.
    modelInstalled = true;
    await Coach.refreshAsrModelStatus();
    Coach.setTab('coach');
    pendingResolve = () => { if (resolveStart) resolveStart(); };
    const startsBeforeCancel = starts;
    const pendingStart = Coach.toggleDictation();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(starts, startsBeforeCancel + 1);
    Coach.cleanup();
    resolveStart();
    pendingResolve = null;
    await pendingStart;
    assert.ok(cancellations >= 1, 'cleanup should cancel an in-flight local microphone session');
    assert.equal(global.PersianLocalASR.modelId, 'test-whisper-fa');
  } finally {
    Coach.cleanup();
    if (oldDocument === undefined) delete global.document; else global.document = oldDocument;
    if (oldLocalAsr === undefined) delete global.PersianLocalASR; else global.PersianLocalASR = oldLocalAsr;
    if (oldSpeechRecognition === undefined) delete global.SpeechRecognition; else global.SpeechRecognition = oldSpeechRecognition;
    if (oldWebkitSpeechRecognition === undefined) delete global.webkitSpeechRecognition; else global.webkitSpeechRecognition = oldWebkitSpeechRecognition;
    if (oldConfirm === undefined) delete global.confirm; else global.confirm = oldConfirm;
    if (oldNeuralTTS === undefined) delete global.NeuralTTS; else global.NeuralTTS = oldNeuralTTS;
    if (oldAudioContext === undefined) delete global.AudioContext; else global.AudioContext = oldAudioContext;
  }

  console.log('collections-coach: anonymized queue priorities/CSV safeguards, classifications, verified facts, course, glossary, scenarios, practice checks and local ASR/voice flow passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
