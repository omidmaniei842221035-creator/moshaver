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
  let available = 'unavailable';
  let starts = 0;
  let confirms = 0;
  const consent = { checked: false };
  const transcript = { value: '' };
  const status = { textContent: '', classList: { toggle() {} } };
  let lastRecognition;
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
      if (id === 'ccMicStatus') return status;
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
  }

  console.log('collections-coach: classifications, safeguards, verified facts, course, glossary, scenarios, practice checks, and speech privacy gate passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
