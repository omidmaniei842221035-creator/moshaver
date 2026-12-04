/*!
 * Persian offline reading lexicon — 1.0.0
 *
 * This is a high-confidence, phrase-level pronunciation aid, not a newly trained
 * acoustic model. It adds an ezafe marker only to curated word sequences; it does
 * not guess ezafe between every pair of adjacent words.
 *
 * Research basis (accessed 2026-12-03):
 * - UT Persian Online: ezafe links a head to possessors, post-nominal adjectives,
 *   and names; it is commonly unwritten after consonants and written after vowels.
 *   https://sites.la.utexas.edu/persian_online_resources/language-specific-grammar/ezfe/
 *   https://sites.la.utexas.edu/persian_online_resources/language-specific-grammar/ezfe-1/
 * - Encyclopaedia Iranica, “Eżāfa”: nominal/adjectival and nested chains; also
 *   warns that lexicalized/common expressions can omit ezafe, so blanket insertion
 *   would be unsafe.
 *   https://www.iranicaonline.org/articles/ezafa/
 * - Official Central Bank of Iran notices (terms only; no article text is copied):
 *   https://www.cbi.ir/showitem/24015.aspx
 *   https://www.cbi.ir/showitem/29400.aspx
 *   https://cbi.ir/showitem/32247.aspx
 * - Bank Maskan public pages/search-indexed material for mortgage and deposit terms:
 *   https://www.bank-maskan.ir/history-of-maskan-bank
 *   https://loan.bank-maskan.ir/web/markazi/news-list
 *
 * Entries are short lexical facts / constructions. The source field identifies
 * the provenance family; domain phrases are curated from the official terminology
 * and then checked against the cited ezafe rules, not copied as running sentences.
 * The annotation preserves display text and adds U+0650 only to exact head words
 * whose ezafe is supported by an entry. TTS consumes that marker locally/offline.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.TTS_FA_READING = api;
})(typeof self !== 'undefined' ? self : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var VERSION = '1.0.0';
  var DIACRITICS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  var TOKEN_RE = /[\p{L}\p{M}]+(?:\u200c[\p{L}\p{M}]+)*/gu;
  var entries = [];

  function canonicalToken(value) {
    return String(value == null ? '' : value).normalize('NFC').toLowerCase()
      .replace(DIACRITICS, '')
      .replace(/\u0640/g, '')
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[ةۀ]/g, 'ه')
      .replace(/[ؤ]/g, 'و')
      .replace(/[أإ]/g, 'ا')
      .replace(/[\u200c\u200d]/g, '')
      .trim();
  }

  function addGroup(category, source, rows) {
    rows.forEach(function (row) {
      var phrase = row[0], links = row[1];
      var tokens = String(phrase).trim().split(/\s+/).map(canonicalToken);
      if (tokens.length < 2 || tokens.some(function (x) { return !x; })) throw new Error('Invalid Persian reading entry: ' + phrase);
      if (!Array.isArray(links) || !links.length || links.some(function (x) { return x < 0 || x >= tokens.length - 1 || x % 1; })) {
        throw new Error('Invalid ezafe link positions: ' + phrase);
      }
      entries.push({ phrase: phrase, tokens: tokens, links: links.slice(), category: category, source: source });
    });
  }

  function pairs(category, source, head, modifiers) {
    addGroup(category, source, modifiers.map(function (tail) { return [head + ' ' + tail, [0]]; }));
  }

  /* Official/current banking language: CBI and Bank Maskan publications. */
  pairs('loan', 'cbi-24015,cbi-29400', 'وام', [
    'مسکن', 'ازدواج', 'فرزندآوری', 'دانشجویی', 'اشتغال', 'خوداشتغالی', 'ضروری',
    'بانکی', 'اعتباری', 'قرض‌الحسنه', 'خرید', 'ساخت', 'تعمیر', 'کارمندی',
    'تکلیفی', 'حمایتی', 'فوری', 'کوتاه‌مدت', 'میان‌مدت', 'بلندمدت', 'کم‌بهره'
  ]);
  addGroup('loan', 'cbi-24015,cbi-29400,bank-maskan', [
    ['وام ودیعه مسکن', [0, 1]],
    ['وام خرید مسکن', [0, 1]],
    ['وام ساخت مسکن', [0, 1]],
    ['وام تعمیر مسکن', [0, 1]],
    ['وام قرض‌الحسنه ازدواج', [0, 1]],
    ['وام قرض‌الحسنه فرزندآوری', [0, 1]],
    ['وام قرض‌الحسنه ودیعه مسکن', [0, 1, 2]],
    ['وام مسکن فرزند سوم', [0, 1]],
    ['وام خرید کالا', [0, 1]],
    ['وام سرمایه در گردش', [0]],
    ['وام کارکنان بانک', [0, 1]]
  ]);

  pairs('housing', 'cbi-24015,cbi-29400,bank-maskan', 'مسکن', [
    'مهر', 'روستایی', 'شهری', 'اجتماعی', 'ملی', 'جوانان', 'فرسوده', 'مقاوم', 'مناسب', 'ارزان'
  ]);
  pairs('housing', 'cbi-24015,cbi-29400,bank-maskan', 'خرید', [
    'مسکن', 'ملک', 'کالا', 'واحد مسکونی'
  ]);
  pairs('housing', 'cbi-24015,cbi-29400,bank-maskan', 'ساخت', [
    'مسکن', 'واحد مسکونی', 'مجتمع مسکونی', 'ساختمان'
  ]);
  pairs('housing', 'cbi-24015,bank-maskan', 'تعمیر', [
    'مسکن', 'واحد مسکونی', 'ساختمان'
  ]);
  addGroup('housing', 'cbi-24015,cbi-29400,bank-maskan', [
    ['ودیعه مسکن', [0]],
    ['کمک ودیعه مسکن', [0, 1]],
    ['تسهیلات ودیعه مسکن', [0, 1]],
    ['سقف وام مسکن', [0, 1]],
    ['سقف وام ودیعه مسکن', [0, 1, 2]],
    ['سقف تسهیلات مسکن', [0, 1]],
    ['بازار مسکن', [0]],
    ['بخش مسکن', [0]],
    ['واحد مسکونی', [0]],
    ['واحدهای مسکونی', [0]],
    ['ملک مسکونی', [0]],
    ['طرح اقدام ملی مسکن', [0, 1]],
    ['طرح مسکن مهر', [0, 1]],
    ['اوراق تسهیلات مسکن', [0, 1]],
    ['اوراق حق تقدم تسهیلات مسکن', [0, 1, 2]],
    ['گواهی حق تقدم', [0, 1]]
  ]);

  addGroup('housing', 'cbi-32247', [
    ['کمک‌ودیعه مسکن', [0]],
    ['کمک ودیعه مسکن', [1]],
    ['تسهیلات کمک‌ودیعه مسکن', [0, 1]],
    ['تسهیلات کمک ودیعه مسکن', [0, 2]],
    ['سقف کلی تسهیلات کمک‌ودیعه مسکن', [0, 1, 2, 3]],
    ['سقف فردی تسهیلات کمک‌ودیعه مسکن', [0, 1, 2, 3]]
  ]);

  pairs('facility', 'cbi-24015,cbi-29400,bank-maskan', 'تسهیلات', [
    'مسکن', 'بانکی', 'مالی', 'اعتباری', 'قرض‌الحسنه', 'کوتاه‌مدت', 'بلندمدت',
    'کارمندی', 'رفاهی', 'تکلیفی', 'سرمایه‌ای', 'ریالی', 'ارزی', 'مشارکتی',
    'غیرمشارکتی', 'حمایتی', 'خرد', 'جدید', 'فعال', 'معوق', 'دریافتی'
  ]);
  addGroup('facility', 'cbi-24015,cbi-29400,bank-maskan', [
    ['تسهیلات خرید مسکن', [0, 1]],
    ['تسهیلات ساخت مسکن', [0, 1]],
    ['تسهیلات تعمیر مسکن', [0, 1]],
    ['تسهیلات خرید کالا', [0, 1]],
    ['تسهیلات مشارکت مدنی', [0, 1]],
    ['تسهیلات فروش اقساطی', [0, 1]],
    ['تسهیلات قرض‌الحسنه ازدواج', [0, 1]],
    ['تسهیلات قرض‌الحسنه فرزندآوری', [0, 1]],
    ['تسهیلات قرض‌الحسنه ودیعه مسکن', [0, 1, 2]],
    ['تسهیلات ودیعه یا خرید', [0]],
    ['تسهیلات مسکن روستایی', [0, 1]],
    ['تسهیلات مسکن مهر', [0, 1]],
    ['تسهیلات کارکنان بانک', [0, 1]]
  ]);

  /* Bank accounts, deposits and investment vocabulary. */
  pairs('account', 'cbi-29400,bank-maskan', 'حساب', [
    'بانکی', 'جاری', 'پس‌انداز', 'قرض‌الحسنه', 'سرمایه‌گذاری', 'سپرده', 'مشترک',
    'ممتاز', 'مسدود', 'فعال', 'حقوقی', 'حقیقی', 'ریالی', 'ارزی', 'کوتاه‌مدت', 'بلندمدت'
  ]);
  addGroup('account', 'cbi-29400,bank-maskan', [
    ['حساب قرض‌الحسنه جاری', [0, 1]],
    ['حساب قرض‌الحسنه پس‌انداز', [0, 1]],
    ['حساب سرمایه‌گذاری کوتاه‌مدت', [0, 1]],
    ['حساب سرمایه‌گذاری بلندمدت', [0, 1]],
    ['حساب سرمایه‌گذاری کوتاه‌مدت ممتاز', [0, 1, 2]],
    ['حساب پس‌انداز مسکن', [0, 1]],
    ['حساب پس‌انداز مسکن جوانان', [0, 1, 2]],
    ['حساب جاری بانک', [0, 1]],
    ['حساب سپرده بانکی', [0, 1]],
    ['حساب بانکی مشتری', [0, 1]],
    ['نوع حساب بانکی', [0, 1]]
  ]);
  pairs('deposit', 'cbi-29400,bank-maskan', 'سپرده', [
    'بانکی', 'جاری', 'دیداری', 'غیردیداری', 'قرض‌الحسنه', 'پس‌انداز', 'سرمایه‌گذاری',
    'مدت‌دار', 'کوتاه‌مدت', 'بلندمدت', 'قانونی', 'ویژه', 'ارزی', 'ریالی', 'مشتری'
  ]);
  addGroup('deposit', 'cbi-29400,bank-maskan', [
    ['سپرده قرض‌الحسنه جاری', [0, 1]],
    ['سپرده قرض‌الحسنه پس‌انداز', [0, 1]],
    ['سپرده سرمایه‌گذاری مدت‌دار', [0, 1]],
    ['سپرده سرمایه‌گذاری کوتاه‌مدت', [0, 1]],
    ['سپرده سرمایه‌گذاری بلندمدت', [0, 1]],
    ['سپرده پس‌انداز مسکن', [0, 1]],
    ['سپرده پس‌انداز مسکن جوانان', [0, 1, 2]],
    ['سپرده نزد بانک', [0]]
  ]);

  /* Rates, limits, repayments and routine application language. */
  pairs('rate', 'cbi-24015,cbi-29400', 'نرخ', [
    'سود', 'بهره', 'کارمزد', 'شکست', 'تورم', 'ارز', 'جریمه', 'بازپرداخت', 'مصوب', 'سپرده', 'تسهیلات'
  ]);
  addGroup('rate', 'cbi-24015,cbi-29400', [
    ['نرخ سود بانکی', [0, 1]],
    ['نرخ سود سپرده', [0, 1]],
    ['نرخ سود تسهیلات', [0, 1]],
    ['نرخ سود وام', [0, 1]],
    ['نرخ سود سپرده کوتاه‌مدت', [0, 1, 2]],
    ['نرخ سود سپرده بلندمدت', [0, 1, 2]],
    ['نرخ سود مصوب', [0, 1]],
    ['نرخ کارمزد بانکی', [0, 1]],
    ['نرخ جریمه تأخیر', [0, 1]],
    ['نرخ بازپرداخت وام', [0, 1]],
    ['سود بانکی', [0]],
    ['سود سپرده', [0]],
    ['سود تسهیلات', [0]],
    ['سود وام', [0]],
    ['سود ویژه بانک', [0, 1]],
    ['سود سالانه', [0]],
    ['سود ماهانه', [0]],
    ['سود دریافتی', [0]],
    ['سود پرداختی', [0]],
    ['سود قطعی', [0]],
    ['سود علی‌الحساب', [0]],
    ['سود سپرده کوتاه‌مدت', [0, 1]],
    ['سود سپرده بلندمدت', [0, 1]],
    ['سقف وام', [0]],
    ['سقف تسهیلات', [0]],
    ['سقف اعتبار', [0]],
    ['سقف اعتباری', [0]],
    ['سقف فردی تسهیلات', [0, 1]],
    ['سقف کلی تسهیلات', [0, 1]],
    ['سقف پرداخت', [0]],
    ['سقف تعهدات', [0]]
  ]);
  addGroup('repayment', 'cbi-24015,cbi-29400,bank-maskan', [
    ['مبلغ وام', [0]],
    ['مبلغ وام مسکن', [0, 1]],
    ['مبلغ تسهیلات', [0]],
    ['مبلغ اقساط', [0]],
    ['مبلغ بازپرداخت', [0]],
    ['مبلغ بدهی', [0]],
    ['مبلغ سپرده', [0]],
    ['مبلغ قرارداد', [0]],
    ['مبلغ ضمانت', [0]],
    ['جدول بازپرداخت', [0]],
    ['جدول اقساط', [0]],
    ['مدت بازپرداخت', [0]],
    ['دوره بازپرداخت', [0]],
    ['سررسید اقساط', [0]],
    ['تاریخ سررسید', [0]],
    ['قسط ماهانه', [0]],
    ['قسط بانکی', [0]],
    ['قسط معوق', [0]],
    ['اقساط وام', [0]],
    ['اقساط تسهیلات', [0]],
    ['اقساط ماهانه', [0]],
    ['اقساط معوق', [0]],
    ['اقساط معوقه', [0]],
    ['بدهی معوق', [0]],
    ['بدهی غیرجاری', [0]],
    ['بدهی بانکی', [0]],
    ['بازپرداخت وام', [0]],
    ['بازپرداخت تسهیلات', [0]],
    ['تسویه بدهی', [0]],
    ['تسویه وام', [0]],
    ['تسویه حساب', [0]],
    ['پرداخت اقساط', [0]],
    ['پرداخت وام', [0]],
    ['پرداخت تسهیلات', [0]],
    ['دریافت وام', [0]],
    ['دریافت تسهیلات', [0]],
    ['اعطای وام', [0]],
    ['اعطای تسهیلات', [0]],
    ['نحوه پرداخت', [0]],
    ['فرآیند پرداخت', [0]],
    ['روش بازپرداخت', [0]],
    ['هزینه بازپرداخت', [0]]
  ]);

  /* Credit assessment, guarantees, customers, documents and public banking terms. */
  pairs('credit', 'cbi-29400,bank-maskan', 'اعتبار', [
    'بانکی', 'اسنادی', 'تجاری', 'مالی', 'مشتری', 'متقاضی', 'مصوب', 'موجود', 'لازم'
  ]);
  pairs('credit', 'cbi-29400,bank-maskan', 'اعتباری', [
    'بانکی', 'مشتری', 'متقاضی', 'جدید', 'فعال', 'غیرجاری'
  ]);
  addGroup('credit', 'cbi-29400,bank-maskan', [
    ['رتبه اعتباری', [0]],
    ['امتیاز اعتباری', [0]],
    ['سابقه اعتباری', [0]],
    ['پرونده اعتباری', [0]],
    ['گزارش اعتباری', [0]],
    ['وضعیت اعتباری', [0]],
    ['توان اعتباری', [0]],
    ['ظرفیت اعتباری', [0]],
    ['کشش اعتباری', [0]],
    ['حد اعتباری', [0]],
    ['تعهدات اعتباری', [0]],
    ['کمیته اعتباری', [0]],
    ['ارکان اعتباری', [0]],
    ['مؤسسه اعتباری', [0]],
    ['موسسه اعتباری', [0]],
    ['ضوابط اعتباری', [0]],
    ['مقررات اعتباری', [0]],
    ['مصوبه اعتباری', [0]],
    ['سامانه اعتبارسنجی', [0]],
    ['اعتبارسنجی متقاضیان', [0]],
    ['اعتبارسنجی مشتری', [0]],
    ['مشتری اعتباری', [0]],
    ['مشتری حقیقی', [0]],
    ['مشتری حقوقی', [0]],
    ['شخص حقیقی', [0]],
    ['شخص حقوقی', [0]],
    ['متقاضی دریافت تسهیلات', [0, 1]],
    ['متقاضی دریافت وام', [0, 1]],
    ['متقاضی واجد شرایط', [0, 1]],
    ['درخواست وام', [0]],
    ['درخواست تسهیلات', [0]],
    ['درخواست اعتبار', [0]],
    ['فرم درخواست وام', [0, 1]],
    ['فرم درخواست تسهیلات', [0, 1]],
    ['مدارک مورد نیاز', [0, 1]],
    ['مدارک هویتی', [0]],
    ['مدارک مالی', [0]],
    ['مدارک شغلی', [0]],
    ['مدارک بانکی', [0]],
    ['مدارک تکمیلی', [0]],
    ['ضامن رسمی', [0]],
    ['ضامن معتبر', [0]],
    ['ضامن بانکی', [0]],
    ['وثیقه ملکی', [0]],
    ['وثیقه بانکی', [0]],
    ['سند ملکی', [0]],
    ['ضمانت بانکی', [0]],
    ['ضمانت‌نامه بانکی', [0]],
    ['چک برگشتی', [0]],
    ['بدهی قبلی', [0]],
    ['بدهی جاری', [0]],
    ['پرونده مشتری', [0]],
    ['پرونده متقاضی', [0]],
    ['تشکیل پرونده', [0]],
    ['بررسی پرونده', [0]],
    ['تکمیل پرونده', [0]],
    ['پاسخ بانک', [0]],
    ['شعبه بانک', [0]],
    ['شعبه بانک شهر', [0, 1]],
    ['سامانه بانک مرکزی', [0, 1]],
    ['سامانه بانک مسکن', [0, 1]],
    ['سامانه سمات', [0]],
    ['بانک مرکزی', [0]],
    ['بانک مسکن', [0]],
    ['بانک شهر', [0]],
    ['بانک عامل', [0]],
    ['بانک دولتی', [0]],
    ['بانک خصوصی', [0]],
    ['بانک ملی', [0]],
    ['بانک ملت', [0]],
    ['بانک صادرات', [0]],
    ['شبکه بانکی', [0]],
    ['نظام بانکی', [0]],
    ['عملیات بانکی', [0]],
    ['خدمات بانکی', [0]],
    ['مقررات بانکی', [0]],
    ['ضوابط بانکی', [0]],
    ['اوراق بهادار', [0]],
    ['اوراق مشارکت', [0]],
    ['اعتبار اسنادی', [0]],
    ['سرمایه اولیه', [0]],
    ['سرمایه بانک', [0]],
    ['منابع بانکی', [0]],
    ['منابع مالی', [0]],
    ['منابع سپرده', [0]],
    ['میانگین حساب', [0]],
    ['مانده حساب', [0]],
    ['مانده سپرده', [0]],
    ['مانده بدهی', [0]],
    ['مانده تسهیلات', [0]],
    ['میانگین موجودی', [0]],
    ['تأیید درخواست', [0]],
    ['شرایط دریافت', [0]],
    ['هزینه درمان', [0]],
    ['هزینه تحصیل', [0]],
    ['هزینه ازدواج', [0]],
    ['هزینه خرید مسکن', [0, 1]],
    ['هزینه تعمیر مسکن', [0, 1]],
    ['خرید خودرو', [0]],
    ['خرید ملک', [0]],
    ['فروش اقساطی', [0]],
    ['مشارکت مدنی', [0]],
    ['بازار بین‌بانکی', [0]],
    ['شورای پول', [0]],
    ['مصوبه شورای پول', [0, 1]],
    ['مصوبه شورای پول و اعتبار', [0, 1]],
    ['بانک مرکزی جمهوری اسلامی ایران', [0, 1, 2, 3]],
    ['وزارت راه', [0]],
    ['سامانه وزارت راه', [0, 1]],
    ['وزارت راه و شهرسازی', [0]],
    ['صندوق رفاه دانشجویان', [0, 1]]
  ]);

  /* High-frequency examples from the UT grammar and Iranica; safe, literal chains. */
  addGroup('general-grammar', 'ut-ezafe,iranica-ezafe', [
    ['کتاب من', [0]],
    ['کتاب خوب', [0]],
    ['کتاب معروف', [0]],
    ['کتاب استاد', [0]],
    ['قلم تو', [0]],
    ['پدر من', [0]],
    ['پدر خوب', [0]],
    ['مادر بهرام', [0]],
    ['پدر سارا', [0]],
    ['دفتر استاد', [0]],
    ['فیلم خوب', [0]],
    ['مرد خوشحال', [0]],
    ['فیلمساز معروف', [0]],
    ['کلاس مهم', [0]],
    ['سال دیگر', [0]],
    ['خیابان فردوسی', [0]],
    ['دانشگاه تهران', [0]],
    ['شهر تهران', [0]],
    ['کشور ایران', [0]],
    ['آقای افشار', [0]],
    ['دانشجوی خوب', [0]],
    ['پای من', [0]],
    ['خانه ما', [0]],
    ['هفته دیگر', [0]],
    ['هفته دوم سال', [0, 1]],
    ['خانه بزرگ', [0]],
    ['خانه بزرگ قدیمی', [0, 1]],
    ['خانه بزرگ قدیمی سفید', [0, 1, 2]],
    ['آب گرم', [0]],
    ['آب زندگی', [0]],
    ['شهر قدیمی', [0]],
    ['روز شنبه', [0]],
    ['خلیج فارس', [0]],
    ['دریای سیاه', [0]],
    ['دریای خزر', [0]],
    ['دریای ژاپن', [0]],
    ['کوه البرز', [0]],
    ['اقیانوس آرام', [0]],
    ['فصل بهار', [0]],
    ['سال بعد', [0]],
    ['آب حوض', [0]],
    ['در خانه جدید', [1]]
  ]);

  /* Compile a compact trie once; runtime matching is linear in input tokens and
     bounded by the longest curated phrase, even for long text blocks. */
  var trie = { next: Object.create(null), entries: null };
  entries.forEach(function (entry, index) {
    var node = trie;
    entry.tokens.forEach(function (token) {
      if (!node.next[token]) node.next[token] = { next: Object.create(null), entries: null };
      node = node.next[token];
    });
    if (!node.entries) node.entries = [];
    node.entries.push(index);
  });

  function annotate(text) {
    text = String(text == null ? '' : text);
    var tokens = [], match, re = new RegExp(TOKEN_RE.source, 'gu');
    while ((match = re.exec(text))) {
      tokens.push({ start: match.index, end: re.lastIndex, key: canonicalToken(match[0]), raw: match[0] });
    }
    var insertAt = Object.create(null), matchedEntries = Object.create(null);
    for (var i = 0; i < tokens.length; i++) {
      var node = trie;
      for (var j = i; j < tokens.length; j++) {
        if (j > i && !/^\s+$/u.test(text.slice(tokens[j - 1].end, tokens[j].start))) break;
        node = node.next[tokens[j].key];
        if (!node) break;
        if (!node.entries) continue;
        node.entries.forEach(function (entryIndex) {
          var entry = entries[entryIndex];
          matchedEntries[entryIndex] = true;
          entry.links.forEach(function (relativeIndex) {
            var target = tokens[i + relativeIndex];
            /* A human-supplied vowel mark takes precedence; never stack marks. */
            if (!target || /[\u064B-\u065F\u0670\u06D6-\u06ED]/u.test(target.raw)) return;
            insertAt[target.end] = true;
          });
        });
      }
    }
    var positions = Object.keys(insertAt).map(Number).sort(function (a, b) { return b - a; });
    var output = text;
    positions.forEach(function (at) { output = output.slice(0, at) + '\u0650' + output.slice(at); });
    return {
      text: output,
      inserted: positions.length,
      matches: Object.keys(matchedEntries).map(function (x) { return entries[+x].phrase; })
    };
  }

  return {
    version: VERSION,
    entries: entries,
    entryCount: entries.length,
    sourceIndex: {
      utEzafe: 'https://sites.la.utexas.edu/persian_online_resources/language-specific-grammar/ezfe/',
      iranicaEzafe: 'https://www.iranicaonline.org/articles/ezafa/',
      cbi24015: 'https://www.cbi.ir/showitem/24015.aspx',
      cbi29400: 'https://www.cbi.ir/showitem/29400.aspx',
      cbi32247: 'https://cbi.ir/showitem/32247.aspx',
      bankMaskan: 'https://www.bank-maskan.ir/history-of-maskan-bank'
    },
    canonicalToken: canonicalToken,
    annotate: annotate
  };
});
