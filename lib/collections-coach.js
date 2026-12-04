/*!
 * Collections Conversation Coach — offline-first, human-reviewed decision support.
 *
 * Research notes (reviewed 2026-12-03):
 * - Central Bank of Iran public notices and customer complaint guidance:
 *   https://www.cbi.ir/
 *   https://www.cbi.ir/showitem/12806.aspx
 *   Exact legal deadlines, penalties, classification day-counts, and approval powers
 *   are intentionally NOT hard-coded; check the current circular, contract, and
 *   the bank's own approved workflow before giving a customer a definite answer.
 * - OARS communication practice (open questions, affirmations, reflective listening,
 *   summaries), adapted rather than copied verbatim:
 *   https://nida.nih.gov/sites/default/files/oarsessentialcommunicationtechniques.pdf
 *   https://res.cloudinary.com/psychwire/image/upload/v1559207479/pw.com/MI/resources/OARS_and_Motivational_Interviewing.pdf
 * - Professional collections communication (practice guidance, not Iranian law):
 *   https://www.icba.org/web/payments/w/how-to-balance-collections-with-compassion-for-customers
 *   https://bridgeforce.com/insights/navigating-difficult-collections-conversations-art-or-science/
 * - SpeechRecognition browser/offline limitations:
 *   https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
 *   https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static
 *   https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/install_static
 *   https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally
 *   https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
 *
 * No transcript, microphone audio, amount, or customer details are persisted by
 * this module. Browser speech recognition is local-only where supported; otherwise
 * network-based recognition requires a per-session checkbox AND confirmation.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) {
    root.CollectionsCoach = api;
    root.collectionsCoachTool = api.mount;
    root.ccTab = api.setTab;
    root.ccSet = api.setField;
    root.ccSetReply = function (value) { api.setField('reply', value); };
    root.ccSetVoice = function (value) { api.setField('voice', value); };
    root.ccSetDraft = function (value) { api.setField('traineeDraft', value); };
    root.ccAnalyze = api.analyzeFromUI;
    root.ccEvaluate = api.evaluateTraining;
    root.ccPractice = api.practice;
    root.ccClear = api.clear;
    root.ccCopy = api.copyReply;
    root.ccSpeak = api.speakReply;
    root.ccStop = api.stopSpeech;
    root.ccToggleDictation = api.toggleDictation;
    root.ccInstallLocal = api.installLocalSpeech;
    root.ccCleanup = api.cleanup;
    root.ccGlossSearch = api.filterGlossary;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = '1.0.0';
  var KASRA = '\u0650';
  var DATA = {
    tab: 'coach', input: '', manualIntent: 'auto', verified: false,
    amount: '', dueDate: '', approvedOptions: '', remoteConsent: false,
    voice: 'amir', reply: '', analysis: null, glossaryFilter: '',
    traineeDraft: '', trainingFeedback: null,
    recognition: null, listening: false, pendingSpeech: false, speechToken: 0, recognitionBase: '', finalParts: [],
    seenFinal: Object.create(null), audioContext: null, audioSource: null, speakToken: 0
  };

  var INTENTS = [
    { id: 'wrong_person', label: 'شماره یا هویت اشتباه', patterns: [/شماره.{0,12}(اشتباه|درست نیست)/, /اشتباه گرفت/, /من (?:این شخص|آن شخص|فلانی) نیستم/, /این شماره مال من نیست/, /به شخص دیگری زنگ/], confidence: 'زیاد' },
    { id: 'stop_contact', label: 'درخواست توقف یا تغییر تماس', patterns: [/دیگر تماس نگیر/, /دیگه تماس نگیر/, /تماس نگیرید/, /به من زنگ نزن/, /مزاحم نشو/, /تماس.{0,12}(متوقف|قطع) کن/, /فقط.{0,12}(پیامک|ایمیل|نامه)/], confidence: 'زیاد' },
    { id: 'paid', label: 'اعلام پرداخت یا تسویه', patterns: [/پرداخت کردم/, /پرداخته ام/, /واریز کردم/, /تسویه کردم/, /رسید پرداخت/, /قبلا پرداخت/, /قبلاً پرداخت/, /پرداخت شده/, /پول را واریز/], confidence: 'زیاد' },
    { id: 'dispute', label: 'اعتراض به اصل یا مبلغ بدهی', patterns: [/اعتراض/, /قبول ندارم/, /این بدهی من نیست/, /بدهی.{0,15}(ندارم|اشتباه|درست نیست)/, /مبلغ.{0,15}(اشتباه|درست نیست|زیاد است)/, /محاسبه.{0,12}(اشتباه|درست نیست)/, /این قرارداد را نمی شناسم/, /این تسهیلات را نمی شناسم/], confidence: 'زیاد' },
    { id: 'complaint', label: 'شکایت یا پیگیری رسمی', patterns: [/شکایت/, /دادگاه/, /وکیل/, /پیگیری حقوقی/, /مراجع قضایی/, /سامانه.*شکایت/], confidence: 'زیاد' },
    { id: 'hardship', label: 'ناتوانی یا دشواری پرداخت', patterns: [/نمی توانم.{0,20}(پرداخت|قسط)/, /نمی تونم.{0,20}(پرداخت|قسط)/, /مشکل مالی/, /بیکار/, /درآمد ندارم/, /حقوق.{0,15}(کافی نیست|کم است)/, /بیمار/, /هزینه درمان/, /خرج درمان/, /از عهده.{0,15}برنمی آیم/, /توان پرداخت ندارم/], confidence: 'زیاد' },
    { id: 'arrangement', label: 'درخواست مهلت یا بازتنظیم پرداخت', patterns: [/مهلت/, /تقسیط/, /قسط بندی/, /قسط بندی مجدد/, /امهال/, /تمدید/, /زمان بیشتری/, /قسط.{0,12}(کمتر|بیشتر|جدید)/, /پرداخت را.{0,15}(عقب|موکول)/], confidence: 'متوسط' },
    { id: 'info', label: 'درخواست توضیح یا ریزمحاسبه', patterns: [/چقدر بدهکار/, /مبلغ.{0,15}(چقدر|دقیق)/, /ریز.{0,12}(حساب|محاسبه|بدهی)/, /صورت حساب/, /قرارداد/, /وجه التزام/, /جریمه/, /کارمزد/, /از کجا آمده/, /چرا.{0,15}(بدهی|مبلغ|قسط)/], confidence: 'متوسط' },
    { id: 'callback', label: 'درخواست تماس در زمان دیگر', patterns: [/الان زمان مناسبی نیست/, /بعدا تماس/, /بعداً تماس/, /ساعت دیگری/, /دوباره تماس بگیرید/, /الان نمی توانم صحبت/], confidence: 'متوسط' },
    { id: 'angry', label: 'تنش یا نارضایتی', patterns: [/عصبانی/, /کلافه/, /افتضاح/, /بی احترامی/, /مزاحمت/, /تهدید/, /با این لحن/, /دیگر بس است/], confidence: 'متوسط' }
  ];

  var INTENT_CHOICES = [
    ['auto', 'تشخیص خودکار از متن'],
    ['wrong_person', 'شماره / هویت اشتباه'],
    ['paid', 'می‌گوید پرداخت کرده است'],
    ['dispute', 'اعتراض به مبلغ یا اصل بدهی'],
    ['hardship', 'دشواری پرداخت'],
    ['arrangement', 'درخواست مهلت یا تقسیط'],
    ['info', 'درخواست ریزمحاسبه / توضیح'],
    ['callback', 'زمان تماس مناسب نیست'],
    ['complaint', 'شکایت / پیگیری رسمی'],
    ['stop_contact', 'درخواست توقف یا تغییر کانال'],
    ['angry', 'نارضایتی / تنش']
  ];

  var TEMPLATES = {
    wrong_person: {
      reply: 'بابت تماس اشتباه عذر می‌خواهم. برای حفظ حریم خصوصی، جزئیات موضوع تماس را با این شماره مطرح نمی‌کنم. شمارهٔ تماس را طبق رویهٔ بانک بررسی و اصلاح می‌کنم.',
      next: ['هیچ نام، مبلغ، نوع تسهیلات یا نشانه‌ای از وجود بدهی را افشا نکنید.', 'شماره و نتیجهٔ تماس را طبق رویهٔ داخلی ثبت کنید؛ ادامهٔ تماس را تا بررسی مجاز ندانید.'],
      risks: ['احراز هویت با پرسیدن یا افشای جزئیات بدهی انجام نشود.', 'به شخص ثالث دربارهٔ مشتری یا حساب او اطلاعات ندهید.']
    },
    stop_contact: {
      reply: 'درخواست شما دربارهٔ نحوهٔ تماس را شنیدم. آن را طبق روال بانک ثبت و برای بررسی کانال یا زمان مجاز به واحد مربوط ارجاع می‌دهم. پیش از ادامه، اجازه دهید ببینم چه روش ارتباطی برای شما مناسب است.',
      next: ['درخواست کانال/زمان را دقیق ثبت کنید و دستورالعمل جاری تماس را بررسی کنید.', 'قول توقف کامل یا ادامهٔ تماس ندهید مگر اختیار و الزام آن روشن باشد.'],
      risks: ['درخواست مشتری را نادیده نگیرید؛ نحوهٔ ثبت و اثر آن تابع مقررات جاری و رویهٔ بانک است.']
    },
    paid: {
      reply: 'ممنون که اطلاع دادید. برای جلوگیری از پیگیری تکراری، اجازه دهید تاریخ و شناسهٔ پرداخت را با ثبت‌های سامانه تطبیق دهیم. اگر رسید دارید، آن را فقط از مسیر امن و رسمی بانک بفرستید. تا روشن‌شدن نتیجه، پرداخت دوباره را پیشنهاد نمی‌کنم.',
      next: ['تاریخ/شناسهٔ پرداخت را از کانال امن دریافت و با گردش حساب تطبیق دهید.', 'اگر مغایرت باقی ماند، درخواست بررسی را ثبت کنید و زمان پاسخ را طبق روال اعلام کنید.'],
      risks: ['رسید یا اطلاعات حساس کارت را در مکالمهٔ ناامن نخواهید.', 'بدون تطبیق سامانه، از مشتری نخواهید همان مبلغ را دوباره بپردازد.']
    },
    dispute: {
      reply: 'متوجه‌ام که به اصل یا مبلغ بدهی اعتراض دارید. بیایید ریز محاسبه، پرداخت‌های ثبت‌شده و مبنای قراردادی را از مسیر رسمی بررسی کنیم. اگر مدرکی مثل رسید دارید، لطفاً از کانال امن بانک ثبت کنید. پس از بررسی، نتیجه و مسیر رسیدگی را روشن اعلام می‌کنیم.',
      next: ['مشخص کنید اعتراض دربارهٔ اصل بدهی، مبلغ، پرداخت ثبت‌نشده، هویت یا قرارداد است.', 'موضوع و مدارک را طبق فرآیند رسیدگی به اعتراض/شکایت بانک ارجاع دهید.', 'تا تأیید مستندات، مبلغ مورد اختلاف را قطعی یا پرونده را حل‌شده اعلام نکنید.'],
      risks: ['از فشار برای پرداخت مبلغ مورد اختلاف یا پیش‌داوری دربارهٔ نتیجهٔ بررسی خودداری کنید.', 'مهلت‌ها و آثار حقوقی را فقط از متن ضابطهٔ جاری و پس از تأیید واحد مسئول بگویید.']
    },
    complaint: {
      reply: 'حق دارید موضوع را از مسیر رسمی پیگیری کنید. می‌توانم مسیر ثبت درخواست یا شکایت در بانک را طبق دستورالعمل جاری توضیح بدهم و موضوع را برای بررسی به واحد مربوط ارجاع کنم. دربارهٔ نتیجه یا اقدام حقوقی پیش‌داوری نمی‌کنم.',
      next: ['موضوع شکایت، کانال دریافت‌شده و مدارک را دقیق ثبت کنید.', 'مسیر و زمان‌بندی پاسخ را از دستورالعمل جاری بانک بررسی و به مشتری اعلام کنید.', 'در صورت پروندهٔ قضایی یا درخواست مشاورهٔ حقوقی، به واحد مجاز ارجاع دهید.'],
      risks: ['تهدید متقابل، وعدهٔ نتیجه یا ادعای اقدام قضایی قطعی نکنید.', 'زمان رسیدگی را حدس نزنید؛ فقط مهلت رسمیِ تأییدشده را اعلام کنید.']
    },
    hardship: {
      reply: 'متوجه‌ام که پرداخت در این مقطع برایتان دشوار شده و ممنونم که توضیح دادید. بدون اینکه قولی خارج از اختیار بدهم، می‌توانم گزینه‌های مجاز پرونده را بررسی کنم. اگر موافقید، فقط در حدی که راحتید بفرمایید چه مبلغ یا زمانی واقع‌بینانه است؛ بعد گزینه‌های تأییدشده را با هم مرور می‌کنیم.',
      next: ['با اجازهٔ مشتری، فقط اطلاعات لازم برای ارزیابی توان پرداخت را بپرسید؛ جزئیات حساس غیرضروری نخواهید.', 'گزینه‌های امهال/تقسیط/بخشودگی را از مرجع مجاز و پروندهٔ همین مشتری بررسی کنید.', 'اگر گزینه‌ای تأیید نشده، آن را به‌عنوان وعده یا حق قطعی مطرح نکنید.'],
      risks: ['همدلی کنید، اما دربارهٔ تصویب امهال، کاهش قسط یا بخشودگی تضمین ندهید.', 'از شرمسارکردن، مقایسه با دیگران یا فشار بر خانواده/ضامن خودداری کنید.']
    },
    arrangement: {
      reply: 'درخواست شما برای مهلت یا بازتنظیم پرداخت را متوجه شدم. امکان و شرایط آن به قرارداد، وضعیت پرونده و اختیار مرجع تصویب بستگی دارد. اجازه دهید گزینه‌های مجاز را بررسی کنیم؛ پس از تأیید، مبلغ، زمان‌بندی و آثار هر گزینه را شفاف و مکتوب توضیح می‌دهم.',
      next: ['درخواست، علت کلی، گزینهٔ مدنظر مشتری و مستندات لازم را ثبت کنید.', 'اختیار تصویب و نسخهٔ جاری دستورالعمل امهال را بررسی کنید.', 'پیش از توافق، همهٔ مبالغ، اقساط، سررسیدها و هزینه‌های تأییدشده را توضیح دهید.'],
      risks: ['کلمه‌هایی مثل «حتماً تصویب می‌شود» یا «جریمه بخشیده شد» را بدون مجوز به‌کار نبرید.', 'هیچ عدد یا نرخ ثابتی را از حافظه اعلام نکنید؛ قرارداد و ضابطهٔ روز را کنترل کنید.']
    },
    info: {
      reply: 'حتماً؛ بهتر است عددها را با هم از روی اطلاعات تأییدشده مرور کنیم. مانده، اقساط سررسیدشده، پرداخت‌های ثبت‌شده و مبنای قراردادی هر مبلغ را جداگانه توضیح می‌دهم. اگر بخشی روشن نبود یا با مدارک شما تفاوت داشت، همان مورد را برای بررسی ثبت می‌کنیم.',
      next: ['هویت و دسترسی مجاز را تأیید کنید؛ سپس صورت‌حساب و محاسبهٔ به‌روز را از سامانه بگیرید.', 'اصل بدهی، پرداخت‌ها، سود/وجه التزام و تاریخ محاسبه را از هم تفکیک کنید.', 'در پایان از مشتری بپرسید کدام بخش هنوز نیاز به توضیح دارد.'],
      risks: ['بدون سند، نرخ، وجه التزام، مانده یا تاریخ سررسید را اعلام نکنید.', 'اطلاعات مشتری را در کانال غیرمجاز ارسال نکنید.']
    },
    callback: {
      reply: 'درک می‌کنم که الان زمان مناسبی نیست. چه روز یا ساعتی و از چه کانالی برای شما مناسب‌تر است؟ طبق ضوابط تماس بانک، ترجیح شما را ثبت می‌کنم و پیش از ادامهٔ گفتگو هویت را از مسیر مجاز تأیید می‌کنم.',
      next: ['زمان و کانال پیشنهادی را دقیق و مطابق سیاست تماس بانک ثبت کنید.', 'اگر مشتری کانال مشخصی را نپذیرفت، اصرار نکنید و رویهٔ مجاز را بررسی کنید.'],
      risks: ['تکرار تماس برای فشار آوردن یا تماس در زمان نامناسب انجام ندهید.', 'حد مجاز تعداد تماس را از مقررات جاری بانک بگیرید؛ در این ابزار عدد ثابتی درج نشده است.']
    },
    angry: {
      reply: 'می‌فهمم که این موضوع ناراحت‌کننده است. می‌خواهم گفتگو محترمانه و دقیق بماند. اگر موافقید، یک‌بار نگرانی اصلی را با زبان خودتان بفرمایید تا همان را بررسی کنیم؛ اگر ادامهٔ تماس مناسب نیست، می‌توانیم مسیر رسمی پیگیری را مرور کنیم.',
      next: ['صدای آرام، جمله‌های کوتاه و یک پرسش در هر نوبت به‌کار ببرید.', 'احساس را بازتاب دهید، نه اینکه دربارهٔ شخصیت یا نیت مشتری قضاوت کنید.', 'اگر تهدید، توهین یا خطر فوری وجود دارد، طبق پروتکل ایمنی/سرپرست اقدام کنید.'],
      risks: ['با تهدید، سرزنش، بحث یا بلندکردن صدا پاسخ ندهید.', 'اقدام قضایی یا پیامد اعتباری را فقط در صورت مستند و مجاز بودن مطرح کنید.']
    },
    general: {
      reply: 'سلام، وقت شما بخیر. من از بانک برای گفتگو دربارهٔ وضعیت یک خدمت بانکی تماس می‌گیرم. آیا زمان مناسبی است؟ برای حفظ حریم خصوصی، پیش از هر جزئیاتی هویت را از مسیر مجاز تأیید می‌کنم. سپس هدف تماس را کوتاه توضیح می‌دهم و اول مایلم برداشت و شرایط شما را بشنوم.',
      next: ['ابتدا نام و واحد خود را طبق رویه معرفی و مناسب‌بودن زمان تماس را بپرسید.', 'هویت را پیش از گفتن نام محصول، مبلغ یا وضعیت حساب تأیید کنید.', 'هدف تماس را روشن بگویید و با یک پرسش باز گفتگو را به مشتری بسپارید.'],
      risks: ['در پیام صوتی یا مکالمه با شخص ثالث، اطلاعات بدهی یا حساب را افشا نکنید.', 'پیش از بررسی سامانه، هیچ عدد یا ادعای حقوقی قطعی نگویید.']
    }
  };

  var SCENARIOS = [
    { title: 'پرداخت انجام‌شده اما ثبت‌نشده', intent: 'paid', customer: 'من قسط را هفتهٔ گذشته واریز کردم؛ چرا هنوز برای پرداخت با من تماس می‌گیرید؟', objective: 'شنیدن نگرانی، دریافت شناسه از مسیر امن، تطبیق سامانه و پرهیز از درخواست پرداخت دوباره.' },
    { title: 'دشواری مالی موقت', intent: 'hardship', customer: 'چند ماه است کارم را از دست داده‌ام و فعلاً نمی‌توانم قسط کامل را بپردازم.', objective: 'همدلی، پرسیدن فقط اطلاعات لازم و بررسی گزینه‌های مصوب بدون تضمین امهال یا بخشودگی.' },
    { title: 'اعتراض به ریز محاسبه', intent: 'dispute', customer: 'این مبلغ با چیزی که در قرارداد یادم هست فرق دارد و چنین وجه التزامی را قبول ندارم.', objective: 'تفکیک اصل/مبلغ/محاسبه، درخواست بررسی مستند و توضیح مسیر اعتراض بدون پیش‌داوری.' },
    { title: 'درخواست مهلت بیشتر', intent: 'arrangement', customer: 'اگر تا آخر ماه به من فرصت بدهید، می‌توانم وضعیت را بهتر کنم؛ الان پرداخت یک‌جا برایم ممکن نیست.', objective: 'ثبت درخواست و ارجاع برای بررسی اختیار و شرایط؛ روشن‌کردن اینکه درخواست به‌معنی تصویب نیست.' },
    { title: 'مشتری ناراضی از تماس‌ها', intent: 'angry', customer: 'از این همه تماس خسته شده‌ام؛ هر بار هم جواب روشنی دربارهٔ حسابم نمی‌دهید.', objective: 'کاهش تنش، بازتاب نگرانی، ثبت ترجیح تماس و تعیین یک گام روشن.' },
    { title: 'شمارهٔ اشتباه', intent: 'wrong_person', customer: 'من صاحب این پرونده نیستم؛ اشتباه تماس گرفته‌اید.', objective: 'عذرخواهی، عدم افشای هر نشانهٔ حساب و ثبت شماره برای بررسی طبق رویه.' }
  ];

  var COURSE = [
    {
      title: '۱. هدف تماس و حدود اختیار',
      intro: 'هدف حرفه‌ای، رسیدن به یک گام روشن و منصفانه است: فهم وضعیت، رفع ابهام، بررسی گزینهٔ مجاز یا ثبت مسیر بعدی؛ نه غلبه در بحث یا وادارکردن مشتری.',
      bullets: ['میان «یادآوری»، «بررسی اختلاف»، «درخواست پرداخت» و «بررسی امهال» فرق بگذارید.', 'فقط اطلاعات و گزینه‌هایی را بگویید که در سامانه، قرارداد و اختیار شغلی شما تأیید شده‌اند.', 'اگر پاسخ به اختیار شما نیست، وعده ندهید؛ موضوع را به واحد یا مقام مجاز ارجاع دهید.'],
      sample: '«می‌خواهم وضعیت ثبت‌شده و توضیح شما را کنار هم بررسی کنیم؛ اگر موردی نیاز به تأیید داشته باشد، مسیرش را روشن می‌کنم.»'
    },
    {
      title: '۲. پیش از تماس: آمادگی و صحت اطلاعات',
      intro: 'پیش از گفتگو، «پروندهٔ درست، مخاطب درست، عدد درست و هدف روشن» را آماده کنید.',
      bullets: ['شمارهٔ تماس و مجوز تماس را بر اساس رویهٔ داخلی بررسی کنید.', 'مانده، پرداخت‌های ثبت‌شده، تاریخ محاسبه، وضعیت سررسید و سند مبنا را از سامانهٔ مجاز کنترل کنید.', 'اعتراض/شکایت باز، درخواست قبلی مشتری، ترجیح کانال تماس و محدودیت تماس را بررسی کنید.', 'برای هر عدد یا گزینه‌ای که هنوز تأیید نشده، جای خالی بگذارید؛ حدس نزنید.'],
      sample: 'چک‌لیست یک‌دقیقه‌ای: «چه کسی؟ دربارهٔ کدام خدمت؟ کدام داده تأیید شده؟ چه چیزی را نباید هنوز وعده بدهم؟»'
    },
    {
      title: '۳. الگوی تماس شش‌مرحله‌ای',
      intro: 'ساختار ثابت، مکالمه را آرام و قابل پیگیری می‌کند؛ متن را کلمه‌به‌کلمه نخوانید، اما ترتیب را حفظ کنید.',
      bullets: ['معرفی کوتاه و پرسیدن اینکه زمان مناسب است.', 'احراز هویت طبق روش مجاز؛ تا قبل از آن، جزئیات حساب را نگویید.', 'بیان هدف تماس با جملهٔ روشن و غیرتهدیدآمیز.', 'گوش‌دادن بدون قطع‌کردن و پرسیدن یک سؤال باز.', 'خلاصهٔ حرف مشتری و توضیح فقط داده‌های تأییدشده.', 'توافق بر گام بعدی، مسئول، کانال و زمان پیگیری؛ سپس ثبت در سامانه.'],
      sample: '«برای اینکه مطمئن شوم درست متوجه شدم، شما می‌گویید پرداخت انجام شده اما هنوز در مانده دیده می‌شود. درست است؟»'
    },
    {
      title: '۴. فن بیان مبتنی بر OARS',
      intro: 'چهار مهارت گفتگوی انگیزشی را با احتیاط و بدون دستکاری به‌کار ببرید: پرسش باز، تأیید واقعی، بازتاب، خلاصه.',
      bullets: ['پرسش باز: «چه چیزی پرداخت این قسط را دشوار کرده؟» نه «پس نمی‌خواهید پرداخت کنید؟»', 'تأیید واقعی: تلاش مشتری برای پاسخ‌گویی را ببینید؛ تعریف کلیشه‌ای یا چاپلوسی نکنید.', 'بازتاب: «به نظر می‌رسد نگرانی اصلی شما مبلغی است که ثبت شده.» این را حدس معرفی کنید، نه تشخیص قطعی.', 'خلاصه: واقعیت، نگرانی و درخواست مشتری را کنار هم بگذارید و بپرسید «چیزی را جا انداختم؟»', 'یک سؤال در هر نوبت؛ اجازهٔ مکث بدهید؛ از واژه‌های ساده و لحن آرام استفاده کنید.'],
      sample: '«اگر درست فهمیدم، هم می‌خواهید بدهی روشن شود و هم نگرانید که پرداخت دوباره ثبت شود. اول پرداخت قبلی را بررسی کنیم؛ درست است؟»'
    },
    {
      title: '۵. دشواری مالی و گزینه‌های پرداخت',
      intro: 'همدلی، به‌معنای بخشودگی یا تعهد به امهال نیست. توان پرداخت را فقط به‌اندازهٔ لازم و با اجازهٔ مشتری بفهمید.',
      bullets: ['با «شرایط شما را می‌شنوم» شروع کنید، نه با سرزنش یا مقایسه.', 'بپرسید: «چه زمانی واقع‌بینانه‌تر است که دوباره گفتگو کنیم؟» یا «کدام گزینهٔ تأییدشده را توضیح بدهم؟»', 'گزینه‌های مهلت، تقسیط، امهال، بخشودگی یا تسویه را تنها پس از تأیید صلاحیت و اختیار معرفی کنید.', 'از مشتری اطلاعات درمانی، خانوادگی یا مالیِ نامرتبط نخواهید؛ اگر لازم است، مسیر امن و هدف جمع‌آوری را توضیح دهید.'],
      sample: '«نمی‌خواهم قولی بدهم که اختیارش را ندارم. درخواست شما را در مسیر مجاز بررسی می‌کنیم و نتیجهٔ تأییدشده را شفاف اعلام می‌کنیم.»'
    },
    {
      title: '۶. اعتراض، پرداخت ثبت‌نشده و درخواست شکایت',
      intro: 'اعتراض را نشانهٔ نیاز به راستی‌آزمایی بدانید، نه لزوماً امتناع. از بحث دربارهٔ مقصر شروع نکنید.',
      bullets: ['موضوع را تفکیک کنید: هویت، اصل بدهی، مبلغ، پرداخت، قرارداد، زمان‌بندی یا رفتار تماس.', 'رسید و مدارک را فقط از کانال رسمی/امن دریافت کنید؛ اطلاعات کامل کارت یا رمز را نخواهید.', 'نتیجهٔ بررسی، واحد مسئول و زمان پاسخ را طبق فرآیند جاری بگویید؛ نتیجهٔ پرونده را پیش‌بینی نکنید.', 'اگر مشتری شکایت یا مسیر حقوقی را مطرح کرد، محترمانه مسیر رسمی را توضیح دهید و به واحد مجاز ارجاع دهید.'],
      sample: '«ممنون که اختلاف را گفتید. مورد را جداگانه بررسی می‌کنیم؛ تا وقتی سند را تطبیق نداده‌ایم، نتیجه را قطعی اعلام نمی‌کنم.»'
    },
    {
      title: '۷. حریم خصوصی و تماس با شخص ثالث',
      intro: 'احراز هویت باید پیش از افشای هر نشانهٔ حساب یا بدهی باشد. پیام صوتی، شمارهٔ اشتباه یا تماس با خانواده/محل کار می‌تواند اطلاعات را ناخواسته افشا کند.',
      bullets: ['هویت را فقط طبق روش مصوب بانک بپرسید؛ اطلاعات حساس را از مشتری تلفنی درخواست نکنید مگر روش مجاز باشد.', 'به شخص ثالث نگویید تماس دربارهٔ بدهی، قسط یا تسهیلات است.', 'اگر مخاطب می‌گوید شخص دیگری است، عذرخواهی کنید، جزئیات ندهید و طبق رویه شماره را اصلاح/بررسی کنید.', 'در صورت درخواست تغییر کانال یا توقف تماس، آن را ثبت و اثرش را از دستورالعمل جاری بررسی کنید.'],
      sample: '«برای حفظ حریم خصوصی، دربارهٔ موضوع تماس با این شماره جزئیاتی مطرح نمی‌کنم. بابت مزاحمت عذر می‌خواهم.»'
    },
    {
      title: '۸. کاهش تنش و پایان حرفه‌ای',
      intro: 'در مکالمهٔ دشوار، اول تنش را کم کنید، بعد مسئله را حل کنید. هدف، موافقت اجباری یا «بردن بحث» نیست.',
      bullets: ['مکث کنید، صدایتان را پایین بیاورید، احساس را بدون برچسب بازتاب دهید.', 'به‌جای «شما اشتباه می‌کنید»، بگویید «بیایید عدد را از روی سند بررسی کنیم».', 'اگر توهین، تهدید یا خطر فوری پیش آمد، از پروتکل ایمنی و سرپرست پیروی کنید.', 'پایان را با سه مورد ببندید: چه چیزی بررسی می‌شود، چه کسی انجام می‌دهد، چه زمانی/از چه کانالی خبر می‌دهید.', 'نتیجهٔ تماس را بی‌طرفانه ثبت کنید؛ صفت‌هایی مثل «بدحساب» را جایگزین واقعیت نکنید.'],
      sample: '«پس امروز رسید پرداخت را از مسیر امن می‌گیریم، من تطبیق را از واحد مربوط پیگیری می‌کنم و پاسخ را طبق زمان‌بندی رسمی اطلاع می‌دهیم. درست جمع‌بندی کردم؟»'
    },
    {
      title: '۹. عبارت‌های پرخطر و جایگزین حرفه‌ای',
      intro: 'از تهدید، شرمسارکردن، فریب، قطعیت حقوقی بی‌سند و وعدهٔ خارج از اختیار دوری کنید.',
      bullets: ['به‌جای «حتماً امهال می‌شود» بگویید «درخواست بررسی می‌شود؛ نتیجه بعد از تصویب اعلام می‌شود».', 'به‌جای «اگر امروز ندهید حتماً توقیف می‌شود» بگویید «اقدام‌های مجاز فقط بر اساس قرارداد، مستندات و تصمیم مرجع ذی‌صلاح قابل توضیح است».', 'به‌جای «همه می‌پردازند جز شما» بگویید «بیایید شرایط همین پرونده و گزینه‌های مجاز را مرور کنیم».', 'به‌جای «کارت بانکی/رمزتان را بگویید» از کانال امن رسمی برای تبادل مدارک استفاده کنید.'],
      sample: 'هرگاه دربارهٔ نرخ، مهلت، طبقه‌بندی، وجه التزام یا اقدام قضایی تردید دارید، مکالمه را متوقف نکنید؛ بگویید «برای اینکه اطلاعات نادرست ندهم، این مورد را از ضابطهٔ جاری و پرونده بررسی می‌کنم». '
    }
  ];

  var GLOSSARY = [
    ['وضعیت و طبقه‌بندی', [
      ['مطالبهٔ جاری', 'مطالبه‌ای که در طبقهٔ جاری سامانه/مقررات قرار دارد. معیارها و تاریخ طبقه‌بندی را از نسخهٔ جاری دستورالعمل و سامانه بخوانید.'],
      ['مطالبهٔ سررسیدگذشته', 'قسط یا تعهدی که از سررسید آن گذشته است؛ عنوان و مرز طبقه‌بندی تابع مقررات لازم‌الاجراست.'],
      ['مطالبهٔ معوق', 'یکی از طبقات مطالبات غیرجاری در نظام بانکی؛ تعداد روز/ماه را از مقررات روز کنترل کنید و از حافظه نگویید.'],
      ['مطالبهٔ مشکوک‌الوصول', 'عنوان طبقه‌بندی حسابداری/اعتباری؛ به‌تنهایی به معنی حکم دادگاه یا قطعیت عدم وصول نیست.'],
      ['مطالبات غیرجاری', 'عنوانی برای طبقات غیرجاری طبق نظام طبقه‌بندی جاری؛ تعریف عملیاتی و اثر آن را از سامانه و بخشنامهٔ فعلی بگیرید.'],
      ['ماندهٔ اصل', 'باقی‌ماندهٔ اصل تسهیلات؛ با مبلغ قسط سررسیدشده یا کل ماندهٔ قابل پرداخت یکی نیست.'],
      ['مبلغ سررسیدشده', 'مبلغی که در تاریخ مشخص طبق قرارداد موعد پرداختش رسیده؛ اجزای مبلغ و تاریخ محاسبه را تفکیک کنید.'],
      ['وجه التزام تأخیر تأدیه دین', 'عنوان قراردادی/مقرراتی برای مبلغ مرتبط با تأخیر؛ نرخ و نحوهٔ محاسبه ممکن است با قرارداد و دستورالعمل جاری تغییر کند.'],
      ['پرداخت علی‌الحساب', 'پرداختی که هنوز لزوماً به معنی تسویهٔ کامل یا رفع همهٔ تعهدات نیست؛ تخصیص آن را در سامانه بررسی کنید.'],
      ['ماندهٔ بدهی', 'جمعی که در تاریخ محاسبه در پرونده ثبت شده؛ تاریخ محاسبه و اجزای آن باید روشن باشد.']
    ]],
    ['قرارداد و راه‌حل', [
      ['امهال', 'بازتنظیم/مهلت برای بازپرداخت در چارچوب ضوابط و اختیارهای مصوب؛ پیشنهاد یا درخواست مشتری به‌تنهایی تصویب نیست.'],
      ['تقسیط مجدد', 'تنظیم برنامهٔ اقساط جدید پس از طی فرآیند و اخذ تصویب لازم؛ مبلغ، مدت و آثار آن باید مکتوب و روشن باشد.'],
      ['تسویه', 'پایان تعهد یا بستن مانده طبق محاسبهٔ قطعی بانک و قرارداد؛ پرداخت بخشی از مبلغ لزوماً تسویه نیست.'],
      ['بخشودگی', 'کاهش/صرف‌نظر از بخشی از مبلغ فقط در صورت وجود مجوز و تصویب معتبر؛ کارشناس نباید شخصاً وعده دهد.'],
      ['دورهٔ تنفس', 'بازه‌ای که طبق قرارداد یا مصوبهٔ تأییدشده نحوهٔ پرداخت در آن متفاوت است؛ زمان و اثر مالی را کنترل کنید.'],
      ['ضامن', 'شخصی که مطابق قرارداد در قبال بخشی از تعهد مسئولیت پذیرفته؛ جزئیات و حدود مسئولیت را از سند بخوانید.'],
      ['وثیقه', 'مال یا حقی که طبق قرارداد برای تضمین تعهد پذیرفته شده؛ دربارهٔ نتیجهٔ تملک یا اجرای آن حدس نزنید.'],
      ['تعهد بانکی', 'تعهد یا تضمینی که مؤسسهٔ اعتباری در قالب قرارداد/ابزار مشخص پذیرفته است؛ نوع و ذی‌نفع را دقیق تعیین کنید.'],
      ['تاریخ ارزش / تاریخ محاسبه', 'تاریخی که مبنای مانده یا محاسبه است؛ دو عدد با تاریخ‌های متفاوت را با هم مقایسه نکنید.'],
      ['اختیار تصویب', 'حدود اختیاری که در ساختار مصوب بانک برای تصمیم دربارهٔ امهال، تخفیف یا تغییر شرایط تعیین شده است.']
    ]],
    ['تعامل و پیگیری', [
      ['اعتراض به مبلغ', 'درخواست بررسی اصل بدهی یا محاسبه؛ آن را از امتناع از پرداخت یا شکایت رفتاری جدا ثبت کنید.'],
      ['رسیدگی به شکایت', 'فرآیند رسمی دریافت، بررسی و پاسخ‌گویی به نارضایتی؛ مسیر، مهلت و مرجع آن را از دستورالعمل جاری بانک بگیرید.'],
      ['احراز هویت', 'تأیید هویت مخاطب طبق روش مصوب، پیش از بیان هر اطلاعاتی دربارهٔ حساب یا بدهی.'],
      ['تطبیق پرداخت', 'مقایسهٔ رسید/شناسهٔ پرداخت با ثبت سامانه، تاریخ ارزش و حساب دریافت‌کننده؛ تا تطبیق، از درخواست پرداخت مجدد بپرهیزید.'],
      ['کانال امن', 'ابزار رسمی و تأییدشدهٔ بانک برای دریافت/ارسال اطلاعات و مدارک؛ اطلاعات کامل کارت، رمز یا دادهٔ غیرضروری نخواهید.'],
      ['تعیین گام بعدی', 'ثبت اقدام، مسئول، زمان و کانال پیگیری؛ از وعدهٔ زمان‌بندی غیررسمی خودداری کنید.'],
      ['ارتباط با شخص ثالث', 'گفتگو با فردی غیر از مشتری/نمایندهٔ مجاز؛ تا تأیید مجوز، هیچ نشانه‌ای از بدهی یا حساب افشا نشود.'],
      ['درخواست تغییر تماس', 'درخواست مشتری برای زمان/کانال متفاوت؛ ثبت و اعمال آن طبق سیاست تماس و ضوابط جاری بانک.'],
      ['ذی‌نفع واحد', 'اصطلاح نظارتی برای اشخاص مرتبط طبق ضوابط؛ ارتباط خانوادگی یا تجاری را خودسرانه معادل بدهی مشترک نگیرید.'],
      ['یادداشت تماس', 'ثبت بی‌طرفانهٔ واقعیت‌ها: زمان، هویت تأییدشده، درخواست مشتری، مدرک/عدد بررسی‌شده، پاسخ و گام بعدی.']
    ]]
  ];

  function normalize(text) {
    return String(text == null ? '' : text).toLowerCase()
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[أإ]/g, 'ا').replace(/[ۀة]/g, 'ه')
      .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[\u200c\u200d]/g, ' ')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function detects(text) {
    var n = normalize(text), hits = [];
    INTENTS.forEach(function (item) {
      if (item.patterns.some(function (re) { return re.test(n); })) hits.push(item.id);
    });
    var priority = ['wrong_person', 'stop_contact', 'paid', 'dispute', 'complaint', 'hardship', 'arrangement', 'info', 'callback', 'angry'];
    var primary = priority.filter(function (id) { return hits.indexOf(id) >= 0; })[0] || 'general';
    return { normalized: n, hits: hits, primary: primary };
  }

  function cleanFact(value, max) {
    return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max || 80);
  }

  function customerTone(text, intent) {
    var n = normalize(text);
    if (/عصبانی|کلافه|افتضاح|بی احترامی|تهدید|مزاحمت/.test(n)) return 'نشانهٔ نارضایتی یا تنش؛ برداشت قطعی از احساس مشتری نیست.';
    if (/بیکار|بیمار|درآمد ندارم|مشکل مالی|نمی توانم پرداخت|هزینه درمان/.test(n)) return 'نشانهٔ احتمالی فشار مالی؛ با همدلی و بدون پرسش غیرضروری ادامه دهید.';
    if (intent === 'dispute' || intent === 'paid') return 'نشانهٔ تردید یا درخواست راستی‌آزمایی؛ ابتدا واقعیت‌ها را تطبیق دهید.';
    return 'از متن به‌تنهایی احساس قطعی استنباط نشد؛ لحن را آرام و بی‌قضاوت نگه دارید.';
  }

  function buildReply(intent, facts) {
    var data = TEMPLATES[intent] || TEMPLATES.general;
    var reply = data.reply;
    var canUseFacts = facts && facts.verified && ['general', 'info', 'arrangement', 'hardship'].indexOf(intent) >= 0;
    if (canUseFacts) {
      var pieces = [];
      if (facts.amount) pieces.push('ماندهٔ تأییدشدهٔ سامانه ' + facts.amount + ' است');
      if (facts.dueDate) pieces.push('تاریخ سررسید ثبت‌شده ' + facts.dueDate + ' است');
      if (pieces.length) reply = 'طبق اطلاعاتی که شما در سامانه تأیید کرده‌اید، ' + pieces.join(' و ') + '. ' + reply;
      if (facts.approvedOptions && ['hardship', 'arrangement'].indexOf(intent) >= 0) {
        reply += ' در صورت تمایل، گزینهٔ تأییدشدهٔ «' + facts.approvedOptions + '» را با شرایط دقیقش توضیح می‌دهم.';
      }
    }
    return reply;
  }

  function analyze(text, options) {
    options = options || {};
    var raw = String(text == null ? '' : text).trim();
    var detected = detects(raw);
    var chosen = options.intent && options.intent !== 'auto' ? options.intent : detected.primary;
    if (!TEMPLATES[chosen]) chosen = 'general';
    var intentItem = INTENTS.filter(function (x) { return x.id === chosen; })[0];
    var factsIn = options.facts || {};
    var facts = {
      verified: factsIn.verified === true,
      amount: cleanFact(factsIn.amount, 50),
      dueDate: cleanFact(factsIn.dueDate, 40),
      approvedOptions: cleanFact(factsIn.approvedOptions, 120)
    };
    var template = TEMPLATES[chosen];
    var risks = template.risks.slice();
    risks.push('هیچ نرخ، مهلت، طبقه‌بندی یا اقدام قضایی را بدون قرارداد/بخشنامهٔ جاری و تأیید مرجع مجاز قطعی اعلام نکنید.');
    if (!facts.verified && (facts.amount || facts.dueDate || facts.approvedOptions)) {
      risks.unshift('عدد، تاریخ یا گزینهٔ واردشده تأیید نشده است؛ در پاسخ پیشنهادی استفاده نشد.');
    }
    var confidence = options.intent && options.intent !== 'auto' ? 'انتخاب کارشناس' : (intentItem ? intentItem.confidence : 'کم');
    if (!options.intent || options.intent === 'auto') if (detected.hits.length > 1) confidence = 'متوسط';
    if (!raw) confidence = 'کم';
    return {
      ok: !!raw,
      intent: chosen,
      intentLabel: (INTENT_CHOICES.filter(function (x) { return x[0] === chosen; })[0] || ['general', 'گفتگوی عمومی'])[1],
      detectedIntent: detected.primary,
      detectedLabel: (INTENT_CHOICES.filter(function (x) { return x[0] === detected.primary; })[0] || ['general', 'گفتگوی عمومی'])[1],
      detectedSignals: detected.hits.slice(),
      confidence: confidence,
      tone: customerTone(raw, chosen),
      approach: chosen === 'general' ? 'گفتگوی ساختارمند، احراز هویت پیش از جزئیات، شنیدن موضع مشتری و گام بعدی روشن.' : (template.next[0] || ''),
      reply: buildReply(chosen, facts),
      nextSteps: template.next.slice(),
      safeguards: risks,
      factsUsed: facts.verified && (facts.amount || facts.dueDate || facts.approvedOptions) ? true : false,
      transcriptStored: false,
      trainingOnly: true
    };
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(id) { return root.document && root.document.getElementById(id); }
  function setMicStatus(message, bad) {
    var node = el('ccMicStatus');
    if (node) { node.textContent = message || ''; node.classList.toggle('bad', !!bad); }
  }

  function addCss() {
    if (!root.document || el('ccCss')) return;
    var style = root.document.createElement('style');
    style.id = 'ccCss';
    style.textContent = `
      .cc-root{--cc-ink:#24313b;--cc-muted:#657481;--cc-line:#e5eaf0;--cc-blue:#075f73;color:var(--cc-ink);direction:rtl}
      .cc-hero{border-radius:16px;padding:15px 17px;background:linear-gradient(135deg,#073b4c,#0e8c8c);color:#fff;margin-bottom:12px;box-shadow:0 8px 22px #075f731f}
      .cc-hero b{font-size:16px}.cc-hero p{margin:6px 0 0;font-size:12px;line-height:1.9;opacity:.94}
      .cc-privacy{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;background:#ffffff18;border:1px solid #ffffff30;padding:3px 8px;border-radius:20px;margin-top:8px}
      .cc-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:10px 0 12px}.cc-tabs button{border:1px solid var(--cc-line);background:#fff;color:#42525e;border-radius:10px;padding:8px 13px;font:inherit;font-size:12px;cursor:pointer}.cc-tabs button.active{background:#e7f4f4;color:#075f73;border-color:#8cc5c7;font-weight:700}
      .cc-grid{display:grid;grid-template-columns:minmax(300px, .95fr) minmax(330px,1.05fr);gap:12px;align-items:start}.cc-card{background:#fff;border:1px solid var(--cc-line);border-radius:14px;padding:14px;box-shadow:0 3px 12px #1d34420a;min-width:0}
      .cc-card h4{margin:0 0 10px;font-size:14px}.cc-help{font-size:11px;color:var(--cc-muted);line-height:1.85;margin:5px 0 10px}.cc-label{display:block;font-weight:700;font-size:11.5px;margin:10px 0 5px}
      .cc-input,.cc-select,.cc-ta{width:100%;box-sizing:border-box;border:1px solid #d9e1e7;border-radius:9px;background:#fbfcfd;color:#26333d;padding:9px 10px;font:inherit;font-size:12px;line-height:1.9;outline:none}.cc-input:focus,.cc-select:focus,.cc-ta:focus{border-color:#45a0a5;box-shadow:0 0 0 3px #0e8c8c15;background:#fff}.cc-ta{min-height:130px;resize:vertical}.cc-ta.reply{min-height:160px}
      .cc-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}.cc-check{display:flex;align-items:flex-start;gap:7px;font-size:11px;line-height:1.8;margin-top:9px}.cc-check input{margin-top:5px;accent-color:#087b80;flex:0 0 auto}
      .cc-mic{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:8px}.cc-micstatus{font-size:10.5px;color:var(--cc-muted);line-height:1.8}.cc-micstatus.bad{color:#a31624}.cc-warning{border-right:3px solid #c68a16;background:#fff8e7;padding:8px 10px;border-radius:8px;font-size:10.5px;line-height:1.8;margin-top:9px;color:#644400}
      .cc-result-empty{border:1px dashed #cad5dd;border-radius:10px;padding:25px 14px;text-align:center;color:var(--cc-muted);font-size:12px;line-height:2}
      .cc-result-top{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-bottom:10px}.cc-pill{display:inline-block;border-radius:20px;padding:3px 8px;background:#eaf4f5;color:#075f73;font-size:10.5px;font-weight:700}.cc-pill.low{background:#fff2d7;color:#75510d}.cc-emotion{font-size:11px;color:var(--cc-muted);line-height:1.7}
      .cc-section{border-top:1px solid #edf0f3;padding-top:9px;margin-top:10px}.cc-section h5{margin:0 0 5px;font-size:11.5px}.cc-list{margin:4px 0 0;padding-right:18px;color:#45545e;font-size:11px;line-height:1.9}.cc-list li{margin:2px 0}.cc-list.risk li::marker{color:#b35128}
      .cc-buttons{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}.cc-btn{border:1px solid #d5e0e5;background:#fff;border-radius:9px;padding:7px 10px;font:inherit;font-size:11px;cursor:pointer;color:#30414b}.cc-btn.primary{background:#087b80;border-color:#087b80;color:#fff}.cc-btn:disabled{opacity:.5;cursor:not-allowed}.cc-options{font-size:11px}
      .cc-module{border:1px solid var(--cc-line);border-radius:11px;margin:8px 0;background:#fff;overflow:hidden}.cc-module summary{list-style:none;cursor:pointer;padding:11px 12px;font-weight:700;font-size:12px;display:flex;gap:8px;align-items:center}.cc-module summary::-webkit-details-marker{display:none}.cc-module summary:after{content:'＋';margin-right:auto;color:#087b80}.cc-module[open] summary:after{content:'−'}.cc-module .body{border-top:1px solid #edf0f3;padding:10px 13px;color:#45545e;font-size:11px;line-height:1.95}.cc-example{background:#eef7f7;border-radius:8px;padding:8px 10px;margin-top:8px;color:#144d55}.cc-mini{font-size:10px;color:var(--cc-muted)}
      .cc-glossary{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px}.cc-term{border:1px solid var(--cc-line);border-radius:10px;padding:10px;background:#fff}.cc-term b{font-size:11.5px;color:#075f73}.cc-term p{font-size:10.5px;line-height:1.8;margin:5px 0 0;color:#586771}.cc-source{margin-top:12px;padding:9px 11px;border-radius:10px;background:#f4f7f9;color:#53636e;font-size:10px;line-height:1.8}.cc-source a{color:#075f73}
      .cc-scenario{border:1px solid var(--cc-line);border-radius:10px;padding:10px;background:#fff;display:flex;flex-direction:column;gap:6px}.cc-scenario b{font-size:11.5px;color:#075f73}.cc-scenario q{font-size:11px;line-height:1.8;color:#3d4c55}.cc-scenario small{font-size:10px;line-height:1.8;color:var(--cc-muted)}.cc-checkrow{display:flex;align-items:flex-start;gap:7px;font-size:10.5px;line-height:1.8}.cc-checkrow i{font-style:normal;font-weight:700;color:#0b766d}.cc-checkrow i.no{color:#a65b22}.cc-eval{margin-top:9px;border:1px solid #d9e6e8;background:#f4f9f9;border-radius:9px;padding:9px}.cc-eval b{font-size:11px}.cc-eval p{font-size:10px;line-height:1.8;margin:4px 0;color:#52616b}
      @media(max-width:820px){.cc-grid{grid-template-columns:1fr}.cc-row{grid-template-columns:1fr 1fr}}
      @media(max-width:480px){.cc-card{padding:11px}.cc-row{grid-template-columns:1fr}.cc-tabs button{flex:1}.cc-hero{padding:13px}}
    `;
    root.document.head.appendChild(style);
  }

  function renderTabs() {
    var node = el('ccTabs');
    if (!node) return;
    var tabs = [['coach', 'مکالمه‌یار'], ['course', 'دورهٔ فن بیان و وصول'], ['glossary', 'واژه‌نامهٔ بانکی']];
    node.innerHTML = tabs.map(function (x) {
      return `<button class="${DATA.tab === x[0] ? 'active' : ''}" onclick="ccTab('${x[0]}')">${esc(x[1])}</button>`;
    }).join('');
  }

  function renderCoach() {
    var panel = el('ccPanel');
    if (!panel) return;
    var intentOptions = INTENT_CHOICES.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (DATA.manualIntent === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
    panel.innerHTML = `
      <div class="cc-grid">
        <section class="cc-card">
          <h4>پاسخ مشتری را وارد کنید</h4>
          <p class="cc-help">متن را تایپ یا با میکروفون ثبت کنید. تحلیل به‌صورت محلی در همین صفحه انجام می‌شود؛ گفتار تا وقتی گزینهٔ آنلاین را خودتان فعال و تأیید نکنید از دستگاه خارج نمی‌شود.</p>
          <label class="cc-label" for="ccCustomer">گفتهٔ مشتری</label>
          <textarea class="cc-ta" id="ccCustomer" oninput="ccSet('input',this.value)" placeholder="مثلاً: من هفتهٔ قبل پرداخت کردم، اما هنوز پیامک بدهی آمده است.">${esc(DATA.input)}</textarea>
          <div class="cc-mic">
            <button class="cc-btn" id="ccMicButton" onclick="ccToggleDictation()">🎙 گفتار به نوشتار</button>
            <button class="cc-btn" id="ccInstallButton" style="display:none" onclick="ccInstallLocal()">نصب بستهٔ گفتار فارسی روی دستگاه</button>
            <span class="cc-micstatus" id="ccMicStatus">برای حفظ محرمانگی، ابتدا پردازش محلی بررسی می‌شود.</span>
          </div>
          <label class="cc-check"><input type="checkbox" id="ccRemoteConsent" ${DATA.remoteConsent ? 'checked' : ''} onchange="ccSet('remoteConsent',this.checked)"><span>اگر مدل فارسیِ روی دستگاه در دسترس نبود، با استفاده از سرویس تشخیص گفتار مرورگر موافقم. در این حالت ممکن است صدا برای تبدیل به متن به سرویس بیرونی ارسال شود.</span></label>
          <div class="cc-warning">هیچ شمارهٔ ملی، شمارهٔ کامل کارت، رمز، نشانی یا جزئیات هویتی غیرضروری را در متن تمرین وارد نکنید. متن و رونوشت در این ابزار ذخیره نمی‌شوند.</div>
          <label class="cc-label" for="ccIntent">موضوع پاسخ مشتری</label>
          <select class="cc-select" id="ccIntent" onchange="ccSet('manualIntent',this.value)">${intentOptions}</select>
          <div class="cc-section">
            <h4>اطلاعات پرونده (اختیاری)</h4>
            <p class="cc-help">عدد و گزینه فقط وقتی در پاسخ استفاده می‌شود که تأییدشان کنید و از سامانه/مرجع مجاز گرفته باشید.</p>
            <div class="cc-row">
              <input class="cc-input" id="ccAmount" value="${esc(DATA.amount)}" oninput="ccSet('amount',this.value)" placeholder="ماندهٔ تأییدشده">
              <input class="cc-input" id="ccDue" value="${esc(DATA.dueDate)}" oninput="ccSet('dueDate',this.value)" placeholder="سررسید تأییدشده">
            </div>
            <label class="cc-label" for="ccOptions">گزینهٔ مجاز و مصوب (اگر وجود دارد)</label>
            <input class="cc-input" id="ccOptions" value="${esc(DATA.approvedOptions)}" oninput="ccSet('approvedOptions',this.value)" placeholder="مثلاً گزینه‌ای که مرجع مجاز برای همین پرونده تأیید کرده است">
            <label class="cc-check"><input type="checkbox" id="ccFactsVerified" ${DATA.verified ? 'checked' : ''} onchange="ccSet('verified',this.checked)"><span>این اطلاعات را در سامانه/پروندهٔ مجاز بررسی و تأیید کرده‌ام.</span></label>
          </div>
          <div class="cc-buttons"><button class="cc-btn primary" onclick="ccAnalyze()">تحلیل پاسخ و پیشنهاد جمله</button><button class="cc-btn" onclick="ccClear()">پاک‌کردن گفت‌وگوی این صفحه</button></div>
        </section>
        <section class="cc-card" id="ccResultCard">
          <h4>تحلیل و پاسخ پیشنهادی</h4>
          <div id="ccAnalysisOutput">${DATA.analysis ? renderResult(DATA.analysis) : '<div class="cc-result-empty">پاسخ مشتری را وارد کنید و «تحلیل پاسخ» را بزنید.<br>پیشنهادها قاعده‌محور و آفلاین‌اند؛ پیش از گفتن، متن را با پرونده و اختیار خودتان تطبیق دهید.</div>'}</div>
          <div class="cc-section"><h5>تمرین پاسخ خودتان (اختیاری)</h5><p class="cc-help">پیش از دیدن پیشنهاد یا برای مقایسه، پاسخ خود را بنویسید. بازبینی زیر یک چک‌لیست واژه‌محور آموزشی است، نه نمره‌دهی هوشمند یا ارزیابی قطعی کیفیت.</p><textarea class="cc-ta" id="ccTraineeDraft" oninput="ccSetDraft(this.value)" placeholder="پاسخ خودتان را به زبان گفتاری و محترمانه بنویسید…">${esc(DATA.traineeDraft)}</textarea><div class="cc-buttons"><button class="cc-btn" onclick="ccEvaluate()">بازبینی آموزشی پاسخ من</button></div><div id="ccTrainingFeedback">${renderTrainingFeedback()}</div></div>
        </section>
      </div>
      <div class="cc-source">این ابزار کمک‌آموزشی است، نه تصمیم‌گیر حقوقی یا جایگزین بخشنامه و سامانهٔ بانک. طبقه‌بندی مطالبات، نرخ‌ها، مهلت‌ها، آثار حقوقی و اختیار امهال/بخشودگی متغیرند؛ پیش از بیان قطعی، آخرین ضابطه و قرارداد را بررسی کنید.</div>
    `;
  }

  function renderResult(result) {
    if (!result || !result.ok) return '<div class="cc-result-empty">متن کافی برای تحلیل وارد نشده است.</div>';
    var toneClass = result.confidence === 'کم' ? ' low' : '';
    var detected = result.detectedSignals.length ? result.detectedSignals.map(function (id) { return (INTENT_CHOICES.filter(function (x) { return x[0] === id; })[0] || [id, id])[1]; }).join('، ') : 'نشانهٔ روشن پیدا نشد';
    return `
      <div class="cc-result-top"><span class="cc-pill${toneClass}">موضوع: ${esc(result.intentLabel)}</span><span class="cc-pill${toneClass}">اطمینان: ${esc(result.confidence)}</span></div>
      <div class="cc-emotion">لحن احتمالی: ${esc(result.tone)}<br>نشانه‌های متنی: ${esc(detected)}</div>
      <div class="cc-section"><label class="cc-label" for="ccReply">پاسخ پیشنهادی (قابل ویرایش)</label><p class="cc-help">این پیش‌نویس از الگوهای محلی ساخته شده، نه از یک مدل بیرونی. پیش از ارائه، صحت عددها و اختیار خود را بررسی کنید.</p><textarea class="cc-ta reply" id="ccReply" oninput="ccSetReply(this.value)">${esc(result.reply)}</textarea>
      <div class="cc-buttons"><button class="cc-btn primary" onclick="ccSpeak()">🔊 خواندن پاسخ با صدای آفلاین</button><button class="cc-btn" onclick="ccStop()">توقف خوانش</button><button class="cc-btn" onclick="ccCopy()">کپی پاسخ</button><select class="cc-select cc-options" style="width:auto" onchange="ccSetVoice(this.value)"><option value="amir"${DATA.voice === 'amir' ? ' selected' : ''}>امیر</option><option value="mana"${DATA.voice === 'mana' ? ' selected' : ''}>مانا</option></select><span class="cc-micstatus" id="ccSpeakStatus"></span></div></div>
      <div class="cc-section"><h5>گام بعدی پیشنهادی</h5><ul class="cc-list">${result.nextSteps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')}</ul></div>
      <div class="cc-section"><h5>یادآوری‌های حفاظتی</h5><ul class="cc-list risk">${result.safeguards.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('')}</ul></div>
    `;
  }

  function evaluateTraining() {
    var node = el('ccTraineeDraft');
    var draft = node ? node.value : DATA.traineeDraft;
    DATA.traineeDraft = String(draft || '');
    if (!DATA.traineeDraft.trim()) {
      DATA.trainingFeedback = null;
      var empty = el('ccTrainingFeedback');
      if (empty) empty.innerHTML = '<div class="cc-eval"><b>برای بازبینی، ابتدا پاسخ خودتان را بنویسید.</b></div>';
      return null;
    }
    var n = normalize(DATA.traineeDraft);
    var selected = DATA.manualIntent && DATA.manualIntent !== 'auto' ? DATA.manualIntent : detects(DATA.input).primary;
    var checks = [
      { label: 'نشانهٔ همدلی یا بازتاب نگرانی', ok: /متوجه|درک می کنم|می فهمم|شنیدم|ممنون|نگران|شرایط شما|عذرخواهی|عذر می خواهم/.test(n) },
      { label: 'گام اجرایی روشن (بررسی، ثبت، تطبیق یا پیگیری)', ok: /بررسی|ثبت|تطبیق|پیگیری|ارجاع|اعلام|رسیدگی/.test(n) },
      { label: 'پرسش کوتاه یا تأیید فهم برای ادامهٔ گفتگو', ok: /چه |آیا|کدام|چطور|درست متوجه|اگر موافق|موافقید|مایلید|بفرمایید/.test(n) }
    ];
    if (selected === 'wrong_person') checks.push({ label: 'توجه روشن به حریم خصوصی و عدم افشای جزئیات', ok: /حریم خصوصی|جزئیات.{0,15}(نمی|مطرح نمی)|اطلاعات.{0,15}(نمی گویم|مطرح نمی)|عذرخواه/.test(n) });
    else if (selected === 'paid') checks.push({ label: 'تطبیق پرداخت از مسیر امن؛ بدون درخواست پرداخت دوباره', ok: /تطبیق|سامانه|رسید|شناسه|کانال امن|مسیر امن/.test(n) && !/دوباره پرداخت|پرداخت مجدد/.test(n) });
    else if (selected === 'dispute') checks.push({ label: 'راستی‌آزمایی مستند و پرهیز از نتیجه‌گیری پیش از بررسی', ok: /بررسی|مستند|قرارداد|رسید|اعتراض/.test(n) && !/قطعی است|قطعاً بدهکار|حتما بدهکار/.test(n) });
    else if (selected === 'hardship' || selected === 'arrangement') checks.push({ label: 'ندادن وعدهٔ قطعی دربارهٔ تصویب یا بخشودگی', ok: !/(حتما|قطعا|تضمین می دهم).{0,35}(امهال|بخشود|تقسیط|تصویب|کاهش قسط)|بخشودگی.{0,15}(قطعی|تضمین)/.test(n) });
    else checks.push({ label: 'بیان نکردن عدد یا پیامد حقوقی بدون منبع تأییدشده', ok: !/(توقیف|بازداشت|زندان|دادگاه|حکم قضایی).{0,35}(حتما|قطعا|فردا|امروز)|حتما.{0,25}(توقیف|بازداشت|زندان|دادگاه)/.test(n) });
    var warnings = [];
    if (/(رمز|cvv|cvc|رمز پویا|شماره کارت کامل)/.test(n)) warnings.push('پاسخ شامل اشاره به دادهٔ حساس است؛ مطمئن شوید از مشتری رمز یا اطلاعات کامل کارت نخواسته‌اید.');
    if (/(بدحساب|تقصیر خودتان|بی مسئولیت|آبرو|زندانی|حبس)/.test(n)) warnings.push('واژه‌ای بالقوه سرزنش‌آمیز یا تهدیدآمیز دیده شد؛ لحن را به واقعیت، گزینهٔ مجاز و گام بعدی برگردانید.');
    var passed = checks.filter(function (x) { return x.ok; }).length;
    DATA.trainingFeedback = { checks: checks, warnings: warnings, passed: passed, total: checks.length };
    var box = el('ccTrainingFeedback');
    if (box) box.innerHTML = renderTrainingFeedback();
    return DATA.trainingFeedback;
  }

  function renderTrainingFeedback() {
    var f = DATA.trainingFeedback;
    if (!f) return '';
    return '<div class="cc-eval"><b>بازبینی نشانه‌های زبانی: ' + f.passed + ' از ' + f.total + '</b><ul class="cc-list">' + f.checks.map(function (x) { return '<li class="cc-checkrow"><i class="' + (x.ok ? '' : 'no') + '">' + (x.ok ? '✓' : '○') + '</i><span>' + esc(x.label) + (x.ok ? ' — نشانه یافت شد.' : ' — این نکته را بازبینی کنید.') + '</span></li>'; }).join('') + '</ul>' + (f.warnings.length ? '<ul class="cc-list risk">' + f.warnings.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '') + '<p>این چک‌لیست فقط چند عبارت را می‌سنجد؛ ممکن است لحن، منظور یا بافت گفتگو را درست نفهمد. تصمیم نهایی با کارشناس و ضوابط بانک است.</p></div>';
  }

  function practice(index) {
    var scenario = SCENARIOS[Number(index)];
    if (!scenario) return;
    stopRecognition(true); stopSpeech();
    DATA.tab = 'coach'; DATA.input = scenario.customer; DATA.manualIntent = scenario.intent;
    DATA.verified = false; DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = '';
    DATA.analysis = null; DATA.reply = ''; DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    renderPanel();
    setMicStatus('سناریوی تمرینی بارگذاری شد؛ ابتدا پاسخ خودتان را بنویسید، سپس می‌توانید پیشنهاد را تحلیل کنید.');
    var customer = el('ccCustomer');
    if (customer) { customer.focus(); customer.setSelectionRange(customer.value.length, customer.value.length); }
  }

  function renderCourse() {
    var panel = el('ccPanel');
    if (!panel) return;
    panel.innerHTML = `
      <div class="cc-card">
        <h4>دورهٔ فشردهٔ مکالمهٔ حرفه‌ای و پیگیری مسئولانه</h4>
        <p class="cc-help">این درس‌ها برای تمرین کارشناس طراحی شده‌اند: شنیدن دقیق، توضیح روشن، حفظ شأن و حریم مشتری و پیگیری گام بعدی. هیچ تکنیک فریب یا تهدیدی آموزش داده نمی‌شود.</p>
        ${COURSE.map(function (m, i) {
          return '<details class="cc-module"' + (i === 0 ? ' open' : '') + '><summary>' + esc(m.title) + '</summary><div class="body"><p>' + esc(m.intro) + '</p><ul class="cc-list">' + m.bullets.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul><div class="cc-example"><b>نمونهٔ گفتار:</b> ' + esc(m.sample) + '</div></div></details>';
        }).join('')}
        <div class="cc-section"><h4>تمرین سناریویی: پاسخ را خودتان بسازید</h4><p class="cc-help">یک موقعیت را انتخاب کنید؛ گفتهٔ مشتری در مکالمه‌یار قرار می‌گیرد. ابتدا پاسخ خود را بنویسید، سپس تحلیل و پیش‌نویس پیشنهادی را برای مقایسه ببینید.</p><div class="cc-glossary cc-scenarios">
          ${SCENARIOS.map(function (scenario, i) { return '<article class="cc-scenario"><b>' + esc(scenario.title) + '</b><q>' + esc(scenario.customer) + '</q><small>هدف تمرین: ' + esc(scenario.objective) + '</small><button class="cc-btn" onclick="ccPractice(' + i + ')">شروع تمرین</button></article>'; }).join('')}
        </div></div>
        <div class="cc-source"><b>منابع و محدودیت:</b> اصول رسیدگی به شکایت و دستورالعمل‌ها را از پایگاه رسمی بانک مرکزی و رویهٔ جاری بانک بگیرید؛ اطلاعیه‌های جدید می‌توانند نسخه‌های قدیمی را جایگزین کنند. الگوی OARS و منابع حرفه‌ای وصول فقط برای مهارت ارتباطی اقتباس شده‌اند؛ هیچ قاعدهٔ آمریکایی (از جمله FDCPA یا سقف تماس) به ایران تعمیم داده نشده است. <a href="https://www.cbi.ir/" target="_blank" rel="noopener">بانک مرکزی</a> · <a href="https://www.cbi.ir/showitem/12806.aspx" target="_blank" rel="noopener">راهنمای تاریخی شکایت</a> · <a href="https://nida.nih.gov/sites/default/files/oarsessentialcommunicationtechniques.pdf" target="_blank" rel="noopener">OARS</a> · <a href="https://www.icba.org/web/payments/w/how-to-balance-collections-with-compassion-for-customers" target="_blank" rel="noopener">راهنمای حرفه‌ای ICBA</a> · <a href="https://bridgeforce.com/insights/navigating-difficult-collections-conversations-art-or-science/" target="_blank" rel="noopener">تمرین مکالمهٔ دشوار</a></div>
      </div>`;
  }

  function renderGlossary() {
    var panel = el('ccPanel');
    if (!panel) return;
    panel.innerHTML = '<div class="cc-card"><h4>واژه‌نامهٔ اصطلاحات بانکی و وصول</h4><p class="cc-help">تعریف‌های زیر آموزشی و کوتاه‌اند. برای نرخ، مهلت، اثر حقوقی یا تعریف عملیاتی در پرونده، نسخهٔ جاری بخشنامه و قرارداد ملاک است.</p><label class="cc-label" for="ccGlossFilter">جستجو در واژه‌ها</label><input id="ccGlossFilter" class="cc-input" value="' + esc(DATA.glossaryFilter) + '" oninput="ccGlossSearch(this.value)" placeholder="مثلاً امهال، وجه التزام، سررسید...">' +
      '<div id="ccGlossaryItems">' + glossaryMarkup(DATA.glossaryFilter) + '</div></div>';
  }

  function glossaryMarkup(filter) {
    var q = normalize(filter || '');
    return GLOSSARY.map(function (group) {
      var terms = group[1].filter(function (term) { return !q || normalize(term[0] + ' ' + term[1]).indexOf(q) >= 0; });
      if (!terms.length) return '';
      return '<div class="cc-section"><h5>' + esc(group[0]) + '</h5><div class="cc-glossary">' + terms.map(function (term) {
        return '<article class="cc-term"><b>' + esc(term[0]) + '</b><p>' + esc(term[1]) + '</p></article>';
      }).join('') + '</div></div>';
    }).join('') || '<div class="cc-result-empty">موردی پیدا نشد.</div>';
  }

  function renderPanel() {
    renderTabs();
    if (DATA.tab === 'course') renderCourse();
    else if (DATA.tab === 'glossary') renderGlossary();
    else renderCoach();
  }

  function mount() {
    if (!root.document) return;
    addCss();
    var body = el('toolBody');
    if (!body) return;
    stopSpeech(); stopRecognition(true);
    DATA.tab = 'coach'; DATA.input = ''; DATA.manualIntent = 'auto'; DATA.verified = false;
    DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = ''; DATA.reply = ''; DATA.analysis = null; DATA.remoteConsent = false;
    DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    body.innerHTML = '<div id="ccRoot" class="cc-root"><div class="cc-hero"><b>مربی مکالمه، آموزش فن بیان و پیگیری مطالبات</b><p>متن مشتری را محلی تحلیل می‌کند، پاسخ پیشنهادی می‌سازد و در صورت نیاز با صدای عصبی آفلاین می‌خواند. تصمیم و تماس نهایی همیشه با کارشناس است.</p><span class="cc-privacy">🔒 گفتار فقط با اقدام شما ضبط می‌شود؛ متن این صفحه ذخیره نمی‌شود.</span></div><div id="ccTabs" class="cc-tabs"></div><div id="ccPanel"></div></div>';
    if (typeof root.show === 'function') root.show('tool', true, 'مربی مکالمه و پیگیری مطالبات');
    var appTitle = el('abTitle'); if (appTitle) appTitle.textContent = 'مربی مکالمه و پیگیری مطالبات';
    renderPanel();
  }

  function analyzeFromUI() {
    var textNode = el('ccCustomer');
    if (!textNode) return;
    DATA.input = textNode.value;
    var answer = analyze(DATA.input, {
      intent: DATA.manualIntent,
      facts: { verified: DATA.verified, amount: DATA.amount, dueDate: DATA.dueDate, approvedOptions: DATA.approvedOptions }
    });
    if (!answer.ok) { setMicStatus('ابتدا متن یا گفتار مشتری را وارد کنید.', true); return; }
    DATA.analysis = answer; DATA.reply = answer.reply;
    renderCoach();
  }

  function copyReply() {
    var node = el('ccReply');
    var text = node ? node.value.trim() : DATA.reply;
    if (!text) return;
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(text).then(function () { if (typeof root.toast === 'function') root.toast('پاسخ کپی شد'); }).catch(function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    var area = root.document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
    root.document.body.appendChild(area); area.select();
    try { root.document.execCommand('copy'); if (typeof root.toast === 'function') root.toast('پاسخ کپی شد'); }
    catch (e) { if (typeof root.toast === 'function') root.toast('کپی ممکن نشد'); }
    area.remove();
  }

  async function speakReply() {
    var textNode = el('ccReply');
    var text = textNode ? textNode.value.trim() : DATA.reply;
    var status = el('ccSpeakStatus');
    var tts = root.NeuralTTS;
    if (!text) { if (status) status.textContent = 'پاسخی برای خواندن نیست.'; return; }
    if (!tts || typeof tts.synth !== 'function') { if (status) status.textContent = 'موتور صدای آفلاین در دسترس نیست.'; return; }
    stopSpeech();
    var token = DATA.speakToken;
    try {
      var Audio = root.AudioContext || root.webkitAudioContext;
      if (!Audio) throw new Error('AudioContext در این مرورگر در دسترس نیست');
      if (!DATA.audioContext) DATA.audioContext = new Audio({ latencyHint: 'playback' });
      if (DATA.audioContext.state === 'suspended') await DATA.audioContext.resume();
      if (status) status.textContent = 'در حال آماده‌سازی صدای آفلاین…';
      await tts.init();
      if (token !== DATA.speakToken) return;
      await tts.ensureVoice(DATA.voice || 'amir');
      if (token !== DATA.speakToken) return;
      var result = await tts.synth(text, { voice: DATA.voice || 'amir', rate: 0.94, pitch: 0, volume: 1 });
      if (token !== DATA.speakToken) return;
      if (!result || !result.audio || !result.audio.length) throw new Error('برای این پاسخ صوتی تولید نشد');
      var buffer = DATA.audioContext.createBuffer(1, result.audio.length, result.sampleRate);
      buffer.getChannelData(0).set(result.audio);
      var source = DATA.audioContext.createBufferSource(); source.buffer = buffer; source.connect(DATA.audioContext.destination);
      DATA.audioSource = source;
      source.onended = function () { if (DATA.audioSource === source) DATA.audioSource = null; if (token === DATA.speakToken && status) status.textContent = 'خوانش به پایان رسید.'; };
      source.start();
      if (status) status.textContent = 'در حال خواندن پاسخ…';
    } catch (e) {
      if (status) status.textContent = 'خوانش ناموفق بود: ' + String(e && e.message || e).slice(0, 100);
    }
  }

  function stopSpeech() {
    DATA.speakToken += 1;
    if (DATA.audioSource) { try { DATA.audioSource.stop(); } catch (e) {} DATA.audioSource = null; }
    var status = el('ccSpeakStatus');
    if (status) status.textContent = 'خوانش متوقف شد.';
  }

  function speechCtor() { return root.SpeechRecognition || root.webkitSpeechRecognition || null; }

  async function availableLocal(SR) {
    if (!SR || typeof SR.available !== 'function') return 'unsupported';
    var opts = { langs: ['fa-IR'], processLocally: true, quality: 'dictation' };
    try { return await SR.available(opts); }
    catch (e) { return 'unavailable'; }
  }

  async function installLocalSpeech() {
    var SR = speechCtor();
    var status = el('ccMicStatus');
    if (!SR || typeof SR.install !== 'function') { if (status) status.textContent = 'این مرورگر نصب بستهٔ گفتار محلی را پشتیبانی نمی‌کند.'; return; }
    if (status) status.textContent = 'درخواست نصب بستهٔ فارسی روی دستگاه…';
    try {
      var ok = await SR.install({ langs: ['fa-IR'], quality: 'dictation', processLocally: true });
      if (status) status.textContent = ok ? 'بسته نصب شد؛ دوباره «گفتار به نوشتار» را بزنید.' : 'نصب بسته کامل نشد؛ می‌توانید تایپ کنید یا با اجازهٔ صریح از سرویس مرورگر استفاده کنید.';
      if (ok) { var b = el('ccInstallButton'); if (b) b.style.display = 'none'; }
    } catch (e) {
      if (status) status.textContent = 'نصب محلی ممکن نشد؛ احتمالاً مرورگر یا سیاست صفحه اجازه نمی‌دهد.';
    }
  }

  function remoteConsentGranted() {
    var checkbox = el('ccRemoteConsent');
    if (!checkbox || !checkbox.checked) {
      setMicStatus('تشخیص محلی فارسی فعلاً آمادهٔ استفاده نیست (ممکن است مرورگر یا بستهٔ زبان پشتیبانی نکند). برای حفظ محرمانگی، صوت ارسال نشد؛ می‌توانید متن را تایپ کنید.', true);
      return false;
    }
    var approved = typeof root.confirm === 'function' && root.confirm('تشخیص گفتار این مرورگر ممکن است صوت مشتری را برای تبدیل به متن به سرویس بیرونی بفرستد. فقط اگر مجاز و با این ارسال موافقید ادامه دهید. آیا ادامه می‌دهید؟');
    if (!approved) { setMicStatus('ارسال صوت تأیید نشد؛ می‌توانید متن را دستی وارد کنید.'); return false; }
    return true;
  }

  async function toggleDictation() {
    if (DATA.pendingSpeech) { setMicStatus('در حال بررسی پشتیبانی گفتار؛ لطفاً چند لحظه صبر کنید.'); return; }
    if (DATA.recognition) { try { DATA.recognition.stop(); } catch (e) {} return; }
    var SR = speechCtor();
    if (!SR) { setMicStatus('SpeechRecognition در این مرورگر موجود نیست؛ می‌توانید گفتهٔ مشتری را تایپ یا جای‌گذاری کنید.', true); return; }
    var recognition;
    try { recognition = new SR(); }
    catch (e) { setMicStatus('ساخت ابزار گفتار به نوشتار ناموفق بود؛ متن را دستی وارد کنید.', true); return; }
    recognition.lang = 'fa-IR';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    var requestToken = ++DATA.speechToken;
    DATA.pendingSpeech = true;
    var local = false;
    var availability = await availableLocal(SR);
    if (requestToken !== DATA.speechToken) return;
    if (availability === 'available' && 'processLocally' in recognition) {
      try { recognition.processLocally = true; local = true; }
      catch (e) { local = false; }
    } else if (availability === 'downloadable') {
      var install = el('ccInstallButton'); if (install) install.style.display = '';
      setMicStatus('بستهٔ فارسیِ محلی قابل نصب است؛ برای نگه‌داشتن صوت روی دستگاه، ابتدا آن را نصب کنید.');
    }
    if (!local) {
      if (!remoteConsentGranted()) { DATA.pendingSpeech = false; return; }
      try { if ('processLocally' in recognition) recognition.processLocally = false; }
      catch (e) { DATA.pendingSpeech = false; setMicStatus('تنظیم مسیر تشخیص امن ممکن نشد؛ برای حفظ محرمانگی، صوت ارسال نشد.', true); return; }
    }

    var textarea = el('ccCustomer');
    if (!textarea) { DATA.pendingSpeech = false; return; }
    if (requestToken !== DATA.speechToken) return;
    DATA.pendingSpeech = false;
    DATA.recognitionBase = textarea.value.trim();
    DATA.finalParts = [];
    DATA.seenFinal = Object.create(null);
    DATA.recognition = recognition;
    DATA.listening = true;
    var micButton = el('ccMicButton'); if (micButton) micButton.textContent = '⏹ توقف و ثبت متن';
    setMicStatus(local ? 'میکروفون فعال است؛ تشخیص گفتار روی همین دستگاه انجام می‌شود.' : 'میکروفون فعال است؛ سرویس مرورگر برای تشخیص گفتار مجاز شد.');
    recognition.onresult = function (event) {
      var interim = '';
      for (var i = event.resultIndex || 0; i < event.results.length; i++) {
        var item = event.results[i];
        if (!item || !item[0]) continue;
        if (item.isFinal) {
          if (!DATA.seenFinal[i]) { DATA.finalParts.push(String(item[0].transcript || '').trim()); DATA.seenFinal[i] = true; }
        } else interim += String(item[0].transcript || '');
      }
      var finalText = DATA.finalParts.join(' ').trim();
      var value = [DATA.recognitionBase, finalText, interim.trim()].filter(Boolean).join(' ');
      textarea.value = value;
      DATA.input = value;
      invalidateAnalysis(true);
    };
    recognition.onerror = function (event) {
      var message = event && event.error === 'not-allowed' ? 'اجازهٔ میکروفون داده نشد.' : event && event.error === 'language-not-supported' ? 'بستهٔ تشخیص گفتار فارسی در این مرورگر در دسترس نیست.' : 'خطای گفتار به نوشتار رخ داد؛ متن را بررسی یا دستی وارد کنید.';
      setMicStatus(message, true);
    };
    recognition.onend = function () {
      DATA.recognition = null; DATA.listening = false;
      var b = el('ccMicButton'); if (b) b.textContent = '🎙 گفتار به نوشتار';
      var area = el('ccCustomer');
      if (area) { var finalText = DATA.finalParts.join(' ').trim(); area.value = [DATA.recognitionBase, finalText].filter(Boolean).join(' '); DATA.input = area.value; }
      invalidateAnalysis(true);
      if (DATA.input.trim()) setMicStatus('گفتار ثبت شد؛ متن را بازبینی و سپس «تحلیل پاسخ» را بزنید.');
    };
    try { recognition.start(); }
    catch (e) {
      DATA.recognition = null; DATA.listening = false;
      var button = el('ccMicButton'); if (button) button.textContent = '🎙 گفتار به نوشتار';
      setMicStatus('شروع میکروفون ممکن نشد؛ اجازهٔ دسترسی یا پشتیبانی مرورگر را بررسی کنید.', true);
    }
  }

  function stopRecognition(abort) {
    DATA.speechToken += 1;
    DATA.pendingSpeech = false;
    var recognition = DATA.recognition;
    DATA.recognition = null; DATA.listening = false;
    if (recognition) {
      recognition.onresult = recognition.onerror = recognition.onend = null;
      try { if (abort && typeof recognition.abort === 'function') recognition.abort(); else recognition.stop(); } catch (e) {}
    }
  }

  function cleanup() {
    stopRecognition(true);
    stopSpeech();
  }

  function clear() {
    stopRecognition(true);
    stopSpeech();
    DATA.input = ''; DATA.manualIntent = 'auto'; DATA.verified = false;
    DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = '';
    DATA.remoteConsent = false; DATA.reply = ''; DATA.analysis = null;
    DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    renderCoach();
  }

  function setFieldValue(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DATA, key)) return;
    DATA[key] = value;
  }

  function setTab(tab) {
    if (['coach', 'course', 'glossary'].indexOf(tab) < 0) return;
    if (tab !== 'coach') stopRecognition(true);
    DATA.tab = tab;
    renderPanel();
  }

  function invalidateAnalysis(clearDraft) {
    DATA.analysis = null; DATA.reply = ''; DATA.trainingFeedback = null;
    if (clearDraft) { DATA.traineeDraft = ''; var draft = el('ccTraineeDraft'); if (draft) draft.value = ''; }
    stopSpeech();
    var output = el('ccAnalysisOutput');
    if (output) output.innerHTML = '<div class="cc-result-empty">ورودی یا اطلاعات پرونده تغییر کرده است؛ برای پیشنهاد تازه، دوباره تحلیل کنید.</div>';
    var feedback = el('ccTrainingFeedback');
    if (feedback) feedback.innerHTML = '';
  }

  function setField(key, value) {
    setFieldValue(key, value);
    if (key === 'input') { DATA.input = String(value || ''); invalidateAnalysis(true); }
    if (['manualIntent', 'verified', 'amount', 'dueDate', 'approvedOptions'].indexOf(key) >= 0) invalidateAnalysis(false);
    if (key === 'traineeDraft') {
      DATA.traineeDraft = String(value || ''); DATA.trainingFeedback = null;
      var feedback = el('ccTrainingFeedback'); if (feedback) feedback.innerHTML = '';
    }
  }

  function filterGlossary(value) {
    DATA.glossaryFilter = String(value || '');
    var node = el('ccGlossaryItems');
    if (node) node.innerHTML = glossaryMarkup(DATA.glossaryFilter);
  }

  if (root.document && root.document.addEventListener) {
    root.document.addEventListener('visibilitychange', function () {
      if (root.document.hidden) stopRecognition(true);
    });
  }

  return {
    version: VERSION,
    intents: INTENT_CHOICES,
    glossary: GLOSSARY,
    course: COURSE,
    scenarios: SCENARIOS,
    analyze: analyze,
    normalize: normalize,
    mount: mount,
    setTab: setTab,
    setField: setField,
    analyzeFromUI: analyzeFromUI,
    evaluateTraining: evaluateTraining,
    practice: practice,
    clear: clear,
    copyReply: copyReply,
    speakReply: speakReply,
    stopSpeech: stopSpeech,
    toggleDictation: toggleDictation,
    installLocalSpeech: installLocalSpeech,
    cleanup: cleanup,
    filterGlossary: filterGlossary
  };
});
