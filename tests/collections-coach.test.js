'use strict';

const assert = require('node:assert/strict');
const Coach = require('../lib/collections-coach.js');

(async function run() {
  assert.equal(Coach.version, '1.0.0');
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

  // Exercise the privacy gate with a mock SpeechRecognition API. This verifies
  // application logic, not real browser support or speech-recognition quality.
  const oldDocument = global.document;
  const oldSpeechRecognition = global.SpeechRecognition;
  const oldConfirm = global.confirm;
  const oldNeuralTTS = global.NeuralTTS;
  const oldAudioContext = global.AudioContext;
  let available = 'unavailable';
  let starts = 0;
  let confirms = 0;
  const consent = { checked: false };
  const transcript = { value: '' };
  const status = { textContent: '', classList: { toggle() {} } };
  let lastRecognition;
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
  class FakeRecognition {
    constructor() { this.processLocally = false; lastRecognition = this; }
    static async available(options) {
      assert.deepEqual(options.langs, ['fa-IR']);
      assert.equal(options.processLocally, true);
      return available;
    }
    start() { starts += 1; }
    stop() { if (this.onend) this.onend(); }
    abort() {}
  }
  global.document = {
    hidden: false,
    getElementById(id) {
      if (id === 'ccRemoteConsent') return consent;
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
  global.SpeechRecognition = FakeRecognition;
  global.confirm = () => { confirms += 1; return false; };
  try {
    await Coach.toggleDictation();
    assert.equal(starts, 0, 'remote recognition must not start without checkbox consent');
    assert.equal(confirms, 0, 'unchecked consent must not trigger a confirmation');

    consent.checked = true;
    await Coach.toggleDictation();
    assert.equal(starts, 0, 'remote recognition must not start if the confirmation is declined');
    assert.equal(confirms, 1);

    global.confirm = () => { confirms += 1; return true; };
    await Coach.toggleDictation();
    assert.equal(starts, 1, 'remote recognition should start only after both consent steps');
    assert.equal(lastRecognition.lang, 'fa-IR');
    assert.equal(lastRecognition.processLocally, false);
    const finalResult = [{ transcript: 'من قسط را واریز کردم' }];
    finalResult.isFinal = true;
    lastRecognition.onresult({ resultIndex: 0, results: [finalResult] });
    assert.match(transcript.value, /من قسط را واریز کردم/);
    Coach.cleanup();

    available = 'available';
    consent.checked = false;
    await Coach.toggleDictation();
    assert.equal(starts, 2, 'available local recognition should not require remote-service consent');
    assert.equal(lastRecognition.processLocally, true);
    Coach.cleanup();

    // The direct voice-conversation tab should prefer local fa-IR recognition,
    // transcribe a completed turn, run the existing analyzer, and expose its reply.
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
    consent.checked = false;
    const confirmsBeforeLocalVoice = confirms;
    await Coach.startVoiceConversation();
    assert.equal(starts, 3);
    assert.equal(lastRecognition.processLocally, true);
    assert.equal(confirms, confirmsBeforeLocalVoice, 'local conversation must not ask for online-service confirmation');
    const voiceResult = [{ transcript: 'من قسط را واریز کردم' }];
    voiceResult.isFinal = true;
    lastRecognition.onresult({ resultIndex: 0, results: [voiceResult] });
    lastRecognition.onend();
    assert.equal(voiceInput.value, 'من قسط را واریز کردم');
    assert.match(voicePanel.innerHTML, /من قسط را واریز کردم/);
    assert.match(voicePanel.innerHTML, /پرداخت دوباره را پیشنهاد نمی‌کنم/);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(playedClips, 1, 'an analyzed voice turn should synthesize and play the reply');
    assert.equal(synthesized[0].voice, 'amir', 'the existing default speaker must remain selected');
    await new Promise(resolve => setTimeout(resolve, 650));
    assert.equal(starts, 4, 'after reading a reply, the default voice mode should listen for the next turn');
    assert.equal(lastRecognition.processLocally, true, 'automatic next-turn listening must retain local-first recognition');
    Coach.stopVoiceConversation();

    // The same response pipeline is available for corrected, manually entered text.
    voiceInput.value = 'مهلت بیشتری می‌خواهم';
    const typedTurn = Coach.submitVoiceTranscript();
    assert.equal(typedTurn.intent, 'arrangement');
    assert.match(voicePanel.innerHTML, /گزینه‌های مجاز را بررسی کنیم/);
    Coach.clearVoiceConversation();
    assert.doesNotMatch(voicePanel.innerHTML, /من قسط را واریز کردم|مهلت بیشتری می‌خواهم/);

    available = 'unavailable';
    consent.checked = false;
    const startsBeforeVoiceGate = starts;
    const confirmsBeforeVoiceGate = confirms;
    await Coach.startVoiceConversation();
    assert.equal(starts, startsBeforeVoiceGate, 'voice mode must not use remote recognition without checkbox consent');
    assert.equal(confirms, confirmsBeforeVoiceGate, 'unchecked voice consent must not trigger a confirmation');
    assert.match(voiceStatus.textContent, /برای حفظ محرمانگی/);

    consent.checked = true;
    global.confirm = () => { confirms += 1; return false; };
    await Coach.startVoiceConversation();
    assert.equal(starts, startsBeforeVoiceGate, 'voice mode must stop when per-turn remote confirmation is declined');
    assert.equal(confirms, confirmsBeforeVoiceGate + 1);

    global.confirm = () => { confirms += 1; return true; };
    await Coach.startVoiceConversation();
    assert.equal(starts, startsBeforeVoiceGate + 1, 'remote voice recognition requires checkbox consent and a fresh confirmation');
    assert.equal(lastRecognition.processLocally, false);
    Coach.stopVoiceConversation();
    consent.checked = false;
    Coach.setTab('coach');

    let resolveAvailability;
    FakeRecognition.available = () => new Promise(resolve => { resolveAvailability = resolve; });
    const startsBeforeCancel = starts;
    const pendingStart = Coach.toggleDictation();
    assert.equal(typeof resolveAvailability, 'function');
    Coach.cleanup(); // Simulate navigating away while capability detection is pending.
    resolveAvailability('available');
    await pendingStart;
    assert.equal(starts, startsBeforeCancel, 'navigation must cancel pending microphone initialization');
  } finally {
    Coach.cleanup();
    if (oldDocument === undefined) delete global.document; else global.document = oldDocument;
    if (oldSpeechRecognition === undefined) delete global.SpeechRecognition; else global.SpeechRecognition = oldSpeechRecognition;
    if (oldConfirm === undefined) delete global.confirm; else global.confirm = oldConfirm;
    if (oldNeuralTTS === undefined) delete global.NeuralTTS; else global.NeuralTTS = oldNeuralTTS;
    if (oldAudioContext === undefined) delete global.AudioContext; else global.AudioContext = oldAudioContext;
  }

  console.log('collections-coach: classifications, safeguards, verified facts, course, glossary, scenarios, practice checks, dictation privacy gate, and direct voice conversation flow passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
