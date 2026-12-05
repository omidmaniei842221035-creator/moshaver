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
 *
 * No transcript, microphone audio, amount, or customer details are persisted by
 * this module. Speech recognition uses the app's cached Whisper.cpp model in a
 * same-origin WASM worker; no browser speech service or audio upload is used.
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
    root.ccVoiceStart = api.startVoiceConversation;
    root.ccVoiceStop = api.stopVoiceConversation;
    root.ccVoiceSubmit = api.submitVoiceTranscript;
    root.ccVoiceSpeak = api.speakVoiceDraft;
    root.ccVoiceClear = api.clearVoiceConversation;
    root.ccSetVoiceDraft = api.setVoiceDraft;
    root.ccCleanup = api.cleanup;
    root.ccGlossSearch = api.filterGlossary;
    root.ccPortfolioSet = api.setPortfolioField;
    root.ccPortfolioSave = api.savePortfolioCase;
    root.ccPortfolioEdit = api.editPortfolioCase;
    root.ccPortfolioCancelEdit = api.cancelPortfolioEdit;
    root.ccPortfolioRemove = api.removePortfolioCase;
    root.ccPortfolioSearch = api.searchPortfolio;
    root.ccPortfolioFilter = api.filterPortfolio;
    root.ccPortfolioTemplate = api.downloadPortfolioTemplate;
    root.ccPortfolioExport = api.downloadPortfolio;
    root.ccPortfolioDemo = api.showPortfolioDemo;
    root.ccPortfolioClear = api.clearPortfolio;
    root.ccPortfolioImportFile = api.importPortfolioFile;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var VERSION = '1.1.0';
  var KASRA = '\u0650';
  var DATA = {
    tab: 'portfolio', input: '', manualIntent: 'auto', verified: false,
    amount: '', dueDate: '', approvedOptions: '',
    voice: 'amir', reply: '', analysis: null, glossaryFilter: '',
    traineeDraft: '', trainingFeedback: null,
    recognition: null, recognitionStart: null, recognitionMode: null, listening: false, pendingSpeech: false,
    speechToken: 0, recognitionBase: '', asrModelReady: false, asrModelBusy: false, asrDownloadLabel: '',
    voiceActive: false, voiceSessionToken: 0, voiceTimer: null, voiceTurns: [], voiceTranscript: '', voiceDraft: '',
    voiceAutoReply: true, voiceAutoListen: true, voiceStatus: 'برای گفتگوی صوتی، ابتدا مدل محلی فارسی را یک‌بار دریافت کنید.',
    voiceSpeakStatus: '', micStatus: 'مدل گفتار فارسی پس از دریافت یک‌باره، روی همین دستگاه اجرا می‌شود.', micStatusBad: false,
    audioContext: null, audioSource: null, speakToken: 0,
    portfolioCases: [], portfolioNextId: 1, portfolioFilter: 'all', portfolioSearch: '', portfolioNotice: '', portfolioEditingId: null, portfolioDemoAdded: false,
    portfolioForm: { amount: '', daysOverdue: '', status: 'active', followupInDays: '', promiseInDays: '', attempts30: '' }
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

  var CASE_STATUSES = [
    { id: 'active', label: 'پیگیری عادی' },
    { id: 'promise', label: 'وعدهٔ پرداخت ثبت‌شده' },
    { id: 'paid_review', label: 'اعلام پرداخت — نیازمند تطبیق' },
    { id: 'dispute', label: 'اعتراض / اختلاف در بررسی' },
    { id: 'hardship', label: 'دشواری پرداخت — بررسی حمایتی' },
    { id: 'complaint', label: 'شکایت / درخواست رسمی' },
    { id: 'wrong_person', label: 'هویت یا شمارهٔ اشتباه' },
    { id: 'contact_review', label: 'درخواست بازبینی تماس' },
    { id: 'resolved', label: 'تعیین‌تکلیف‌شده در این ابزار' }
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

  function asciiDigits(value) {
    return String(value == null ? '' : value).replace(/[۰-۹٠-٩]/g, function (digit) {
      var persian = '۰۱۲۳۴۵۶۷۸۹', arabic = '٠١٢٣٤٥٦٧٨٩';
      var index = persian.indexOf(digit);
      return String(index >= 0 ? index : arabic.indexOf(digit));
    });
  }

  function parseQueueInteger(value, label, options) {
    options = options || {};
    var raw = asciiDigits(value).trim().replace(/ریال|٬|،|,/g, '').replace(/\s+/g, '');
    if (!raw) return options.optional ? { ok: true, value: null } : { ok: false, error: label + ' را وارد کنید.' };
    if (!/^-?\d+$/.test(raw)) return { ok: false, error: label + ' باید عدد صحیح باشد.' };
    var number = Number(raw);
    if (!Number.isSafeInteger(number) || number < options.min || number > options.max) {
      return { ok: false, error: label + ' خارج از بازهٔ مجاز است.' };
    }
    return { ok: true, value: number };
  }

  function caseStatus(value) {
    var raw = String(value == null ? '' : value).trim();
    var key = normalize(raw);
    var found = CASE_STATUSES.filter(function (status) {
      return status.id === raw || normalize(status.label) === key;
    })[0];
    if (found) return found.id;
    var aliases = { open: 'active', current: 'active', paid: 'paid_review', wrong: 'wrong_person', closed: 'resolved', done: 'resolved' };
    return aliases[raw.toLowerCase()] || '';
  }

  function makePortfolioCase(input, id, ref) {
    input = input || {};
    var amount = parseQueueInteger(input.amount, 'ماندهٔ تأییدشده', { optional: true, min: 0, max: Number.MAX_SAFE_INTEGER });
    var daysOverdue = parseQueueInteger(input.daysOverdue, 'روزهای پس از سررسید', { min: 0, max: 10000 });
    var followupInDays = parseQueueInteger(input.followupInDays, 'روز تا پیگیری', { optional: true, min: -10000, max: 10000 });
    var promiseInDays = parseQueueInteger(input.promiseInDays, 'روز تا موعد وعده', { optional: true, min: -10000, max: 10000 });
    var attempts30 = parseQueueInteger(input.attempts30, 'تعداد تماس ثبت‌شده', { optional: true, min: 0, max: 10000 });
    var checks = [amount, daysOverdue, followupInDays, promiseInDays, attempts30];
    var error = checks.filter(function (item) { return !item.ok; })[0];
    if (error) return { ok: false, error: error.error };
    var status = caseStatus(input.status || 'active');
    if (!status) return { ok: false, error: 'وضعیت پرونده از گزینه‌های مجاز نیست.' };
    return {
      ok: true,
      value: {
        id: String(id || ''), ref: String(ref || ''), amount: amount.value,
        daysOverdue: daysOverdue.value || 0, status: status,
        followupInDays: followupInDays.value, promiseInDays: promiseInDays.value,
        attempts30: attempts30.value || 0
      }
    };
  }

  function caseAgingBand(days) {
    days = Math.max(0, Number(days) || 0);
    if (days === 0) return 'بدون تأخیر ثبت‌شده';
    if (days <= 30) return '۱ تا ۳۰ روز';
    if (days <= 60) return '۳۱ تا ۶۰ روز';
    if (days <= 90) return '۶۱ تا ۹۰ روز';
    return 'بیش از ۹۰ روز';
  }

  function caseRecommendation(item) {
    if (item.status === 'resolved') return { rank: 9, label: 'تعیین‌تکلیف‌شده', action: 'این رکورد فقط از صف همین ابزار خارج است؛ وضعیت سامانهٔ اصلی را جداگانه ثبت کنید.' };
    if (item.status === 'wrong_person') return { rank: 0, label: 'بازبینی هویت و حریم خصوصی', action: 'جزئیات بدهی را افشا نکنید؛ شماره، هویت و مجازبودن تماس را طبق رویهٔ بانک بررسی کنید.' };
    if (item.status === 'contact_review') return { rank: 0, label: 'بازبینی درخواست تماس', action: 'ترجیح یا درخواست مشتری را ثبت و اثر آن را طبق سیاست جاری بانک بررسی کنید؛ تماس خارج از رویه انجام ندهید.' };
    if (item.status === 'paid_review') return { rank: 1, label: 'تطبیق پرداخت', action: 'پرداخت را با ثبت سامانه از مسیر امن تطبیق دهید؛ تا روشن‌شدن نتیجه، پرداخت دوباره نخواهید.' };
    if (item.status === 'dispute' || item.status === 'complaint') return { rank: 1, label: 'رسیدگی رسمی', action: 'اعتراض/درخواست را مستند و به مسیر مجاز ارجاع دهید؛ مبلغ مورد اختلاف را قطعی یا نتیجه را پیش‌بینی نکنید.' };
    if (item.status === 'hardship') return { rank: 1, label: 'بررسی حمایتی', action: 'با همدلی و حداقل پرسش لازم، گزینه‌های مصوب همین پرونده را بررسی کنید؛ وعدهٔ امهال یا بخشودگی ندهید.' };
    if (item.status === 'promise' && item.promiseInDays !== null && item.promiseInDays < 0) return { rank: 2, label: 'وعدهٔ موعدگذشته', action: 'ابتدا ثبت پرداخت را بررسی و سپس طبق سیاست تماس پیگیری کنید؛ موعدگذشت را به‌تنهایی امتناع تلقی نکنید.' };
    if (item.followupInDays !== null && item.followupInDays < 0) return { rank: 2, label: 'پیگیری عقب‌افتاده', action: 'گام و زمان ثبت‌شده را بازبینی و طبق سیاست تماس اجرا کنید؛ تلاش‌های قبلی را پیش از تماس ببینید.' };
    if (item.status === 'promise' && item.promiseInDays === null) return { rank: 3, label: 'وعده نیازمند تکمیل', action: 'موعد و مبلغ وعده را از منبع مجاز ثبت کنید؛ تا موعد، پیگیری زودهنگام انجام ندهید.' };
    if (item.status === 'promise' && item.promiseInDays === 0) return { rank: 3, label: 'موعد وعده امروز', action: 'وضعیت پرداخت را با سامانه تطبیق دهید؛ بدون فرض عدم پرداخت و مطابق سیاست تماس.' };
    if (item.followupInDays === 0) return { rank: 3, label: 'پیگیری امروز', action: 'هدف تماس و دادهٔ تأییدشده را آماده کنید؛ زمان و کانال را با ترجیح مشتری و سیاست بانک بسنجید.' };
    if (item.followupInDays !== null && item.followupInDays > 0) return { rank: 4, label: 'پیگیری زمان‌بندی‌شده', action: 'پیگیری را برای موعد ثبت‌شده نگه دارید؛ تاریخ، کانال و تعداد تماس مجاز را از رویهٔ جاری کنترل کنید.' };
    return { rank: 5, label: 'نیازمند برنامهٔ پیگیری', action: 'گام بعدی، مسئول و موعد را در سامانهٔ اصلی تعیین کنید؛ این ابزار به‌تنهایی تماس یا اقدام حقوقی پیشنهاد نمی‌کند.' };
  }

  function analyzePortfolio(cases) {
    var source = Array.isArray(cases) ? cases.filter(function (item) { return item && CASE_STATUSES.some(function (status) { return status.id === item.status; }); }) : [];
    var active = source.filter(function (item) { return item.status !== 'resolved'; });
    var queue = active.map(function (item) {
      var rec = caseRecommendation(item);
      return Object.assign({}, item, { agingBand: caseAgingBand(item.daysOverdue), recommendation: rec });
    }).sort(function (a, b) {
      if (a.recommendation.rank !== b.recommendation.rank) return a.recommendation.rank - b.recommendation.rank;
      var aDue = a.followupInDays === null ? 10001 : a.followupInDays;
      var bDue = b.followupInDays === null ? 10001 : b.followupInDays;
      if (aDue !== bDue) return aDue - bDue;
      if (a.daysOverdue !== b.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return String(a.ref).localeCompare(String(b.ref));
    });
    var aging = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, over90: 0 };
    var totalBalance = 0, overdueBalance = 0, followupsOverdue = 0, dueToday = 0, missedPromises = 0;
    var reviewStatuses = ['paid_review', 'dispute', 'hardship', 'complaint', 'wrong_person', 'contact_review'];
    active.forEach(function (item) {
      var amount = Math.max(0, Number(item.amount) || 0);
      totalBalance = Math.min(Number.MAX_SAFE_INTEGER, totalBalance + amount);
      if (item.daysOverdue > 0) overdueBalance = Math.min(Number.MAX_SAFE_INTEGER, overdueBalance + amount);
      if (item.daysOverdue <= 0) aging.current += 1;
      else if (item.daysOverdue <= 30) aging.d1_30 += 1;
      else if (item.daysOverdue <= 60) aging.d31_60 += 1;
      else if (item.daysOverdue <= 90) aging.d61_90 += 1;
      else aging.over90 += 1;
      if (item.followupInDays !== null && item.followupInDays < 0) followupsOverdue += 1;
      if (item.followupInDays === 0) dueToday += 1;
      if (item.status === 'promise' && item.promiseInDays !== null && item.promiseInDays < 0) missedPromises += 1;
    });
    return {
      totalCases: active.length, resolvedCases: source.length - active.length, totalBalance: totalBalance,
      overdueBalance: overdueBalance, followupsOverdue: followupsOverdue, dueToday: dueToday,
      missedPromises: missedPromises, reviewCases: active.filter(function (item) { return reviewStatuses.indexOf(item.status) >= 0; }).length,
      aging: aging, queue: queue
    };
  }

  function parseCsvRows(text) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    if (text.length > 2 * 1024 * 1024) return { ok: false, error: 'حجم CSV از ۲ مگابایت بیشتر است؛ فایل کوچک‌تر بسازید.' };
    var rows = [], row = [], cell = '', quoted = false;
    for (var i = 0; i < text.length; i += 1) {
      var ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"' && !cell) quoted = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i += 1;
        row.push(cell); cell = '';
        if (row.some(function (part) { return String(part).trim(); })) rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (quoted) return { ok: false, error: 'ساختار نقل‌قول CSV کامل نیست.' };
    row.push(cell);
    if (row.some(function (part) { return String(part).trim(); })) rows.push(row);
    return { ok: true, rows: rows };
  }

  function csvHeaderKey(value) {
    var key = normalize(value).replace(/[\s_-]+/g, '');
    if (/نام|مشتری|تلفن|موبایل|کدملی|شناسهملی|شمارهحساب|شمارهکارت|account|customer|phone|mobile|nationalid/.test(key)) return '__personal__';
    var aliases = {
      caseid: 'ref', caseref: 'ref',
      amountrial: 'amount', balance: 'amount', balancerial: 'amount', amount: 'amount', مانده: 'amount', ماندهریال: 'amount',
      dayspastdue: 'daysOverdue', daysoverdue: 'daysOverdue', dpd: 'daysOverdue', روزتاخیر: 'daysOverdue', روزتأخیر: 'daysOverdue',
      followupindays: 'followupInDays', nextfollowupindays: 'followupInDays', daystofollowup: 'followupInDays', روزتاپیگیری: 'followupInDays',
      promiseindays: 'promiseInDays', paymentpromiseindays: 'promiseInDays', daystopromise: 'promiseInDays', روزتاسررسیدوعده: 'promiseInDays',
      contactattempts30d: 'attempts30', attempts30d: 'attempts30', contacts30d: 'attempts30', تعدادتماس۳۰روز: 'attempts30', وضعیت: 'status', status: 'status'
    };
    return aliases[key] || '';
  }

  function importPortfolioCsv(text, startingId) {
    var parsed = parseCsvRows(text);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    if (parsed.rows.length < 2) return { ok: false, error: 'CSV باید یک سطر عنوان و دست‌کم یک ردیف پرونده داشته باشد.' };
    var headers = parsed.rows[0].map(csvHeaderKey), seen = {};
    for (var h = 0; h < headers.length; h += 1) {
      if (headers[h] === '__personal__') return { ok: false, error: 'فایل شامل ستون هویتی/تماس است؛ نام، تلفن، کد ملی، شماره حساب یا کارت را حذف و فقط ستون‌های ناشناس مجاز را وارد کنید.' };
      if (!headers[h]) return { ok: false, error: 'ستون «' + String(parsed.rows[0][h] || '').slice(0, 40) + '» شناخته‌شده نیست؛ برای جلوگیری از ورود دادهٔ شخصی، فقط قالب نمونه را استفاده کنید.' };
      if (seen[headers[h]]) return { ok: false, error: 'یک ستون بیش از یک‌بار تکرار شده است.' };
      seen[headers[h]] = true;
    }
    var start = Math.max(1, Number(startingId) || 1), cases = [], errors = [], refs = {};
    parsed.rows.slice(1).forEach(function (row, rowIndex) {
      if (!row.some(function (part) { return String(part).trim(); })) return;
      var data = {};
      headers.forEach(function (header, index) { if (header) data[header] = row[index] == null ? '' : row[index]; });
      var index = start + cases.length, wantedRef = String(data.ref || '').trim();
      var ref = /^CASE-\d{1,9}$/.test(wantedRef) && !refs[wantedRef] ? wantedRef : '';
      if (!ref) { var generated = index; do { ref = 'CASE-' + String(generated).padStart(4, '0'); generated += 1; } while (refs[ref]); }
      refs[ref] = true;
      var result = makePortfolioCase(data, 'p-' + index, ref);
      if (!result.ok) errors.push('ردیف ' + (rowIndex + 2) + ': ' + result.error);
      else cases.push(result.value);
    });
    if (errors.length) return { ok: false, error: errors.slice(0, 5).join(' ') };
    if (!cases.length) return { ok: false, error: 'پروندهٔ قابل ورود پیدا نشد.' };
    return { ok: true, cases: cases, nextId: start + cases.length };
  }

  function exportPortfolioCsv(cases) {
    var rows = [['case_id', 'amount_rial', 'days_past_due', 'status', 'followup_in_days', 'promise_in_days', 'contact_attempts_30d']];
    (Array.isArray(cases) ? cases : []).forEach(function (item) {
      rows.push([item.ref, item.amount, item.daysOverdue, item.status, item.followupInDays == null ? '' : item.followupInDays, item.promiseInDays == null ? '' : item.promiseInDays, item.attempts30]);
    });
    return '\uFEFF' + rows.map(function (row) { return row.map(function (value) { return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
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
    DATA.micStatus = message || '';
    DATA.micStatusBad = !!bad;
    var node = el('ccMicStatus');
    if (node) { node.textContent = DATA.micStatus; node.classList.toggle('bad', DATA.micStatusBad); }
  }

  function setVoiceStatus(message) {
    DATA.voiceStatus = message || '';
    var node = el('ccVoiceStatus');
    if (node) node.textContent = DATA.voiceStatus;
  }

  function setVoiceSpeakStatus(message) {
    DATA.voiceSpeakStatus = message || '';
    var node = el('ccVoiceSpeakStatus');
    if (node) node.textContent = DATA.voiceSpeakStatus;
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
      .cc-voice-state{display:flex;align-items:center;gap:8px;border-radius:10px;background:#f0f7f7;border:1px solid #d9ebeb;padding:9px 11px;margin:8px 0;font-size:11px;line-height:1.8;color:#075f73}.cc-voice-state.live{background:#e9f7ef;border-color:#b9e0c7;color:#17633b}.cc-voice-feed{display:flex;flex-direction:column;gap:8px;max-height:380px;overflow:auto;margin-top:10px}.cc-voice-turn{border:1px solid var(--cc-line);border-radius:11px;padding:10px;background:#fff}.cc-voice-turn .cc-voice-line{font-size:11px;line-height:1.9;color:#364650;margin:4px 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}.cc-voice-turn .cc-voice-line.reply{background:#eff8f5;border-radius:8px;padding:7px 9px;color:#174f3b}.cc-voice-turn small{display:block;font-size:9.5px;color:var(--cc-muted)}.cc-voice-current{border:1px solid #cfe3e4;background:#f7fbfb;border-radius:10px;padding:10px;margin-top:10px}.cc-voice-current h5{margin:0 0 6px;font-size:11.5px}.cc-voice-empty{border:1px dashed #cad5dd;border-radius:10px;padding:18px 12px;text-align:center;color:var(--cc-muted);font-size:11px;line-height:1.9}.cc-voice-controls{display:grid;grid-template-columns:1fr 1fr;gap:5px 9px;margin-top:8px}.cc-voice-controls .cc-check{margin-top:2px}
      .cc-port-note{border:1px solid #cde2e3;background:linear-gradient(135deg,#f1fafa,#f8fbfd);border-radius:12px;padding:12px 14px;margin:10px 0;color:#35515a;font-size:11px;line-height:1.9}.cc-port-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:8px;margin:10px 0 12px}.cc-port-kpi{border:1px solid var(--cc-line);background:#fff;border-radius:12px;padding:11px 12px;box-shadow:0 3px 12px #1d34420a}.cc-port-kpi b{display:block;font-size:19px;color:#075f73;line-height:1.4}.cc-port-kpi span{font-size:10px;color:var(--cc-muted);line-height:1.7}.cc-port-layout{display:grid;grid-template-columns:minmax(270px,.72fr) minmax(360px,1.28fr);gap:12px;align-items:start}.cc-port-form{display:grid;grid-template-columns:1fr 1fr;gap:7px}.cc-port-form .full{grid-column:1/-1}.cc-port-toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin:8px 0}.cc-port-toolbar .cc-input,.cc-port-toolbar .cc-select{width:auto;min-width:150px;flex:1}.cc-table-wrap{max-width:100%;overflow:auto;border:1px solid var(--cc-line);border-radius:10px}.cc-port-table{width:100%;min-width:850px;border-collapse:collapse;background:#fff;font-size:10.5px}.cc-port-table th{position:sticky;top:0;background:#f2f7f8;color:#42545c;text-align:right;font-size:10px;padding:9px 8px;white-space:nowrap}.cc-port-table td{padding:9px 8px;border-top:1px solid #edf0f3;vertical-align:top;line-height:1.8}.cc-port-table td small{display:block;color:var(--cc-muted);font-size:9.5px;max-width:285px}.cc-port-table .cc-buttons{margin:0;min-width:110px}.cc-priority{display:inline-block;border-radius:20px;padding:2px 7px;font-size:9px;font-weight:700;background:#edf2f5;color:#53616a}.cc-priority.p0{background:#fff0ed;color:#a83c24}.cc-priority.p1{background:#fff6df;color:#795509}.cc-priority.p2{background:#fff0db;color:#8b4513}.cc-priority.p3{background:#eaf4f5;color:#075f73}.cc-ageing{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.cc-ageing span{border:1px solid var(--cc-line);border-radius:8px;padding:5px 8px;font-size:9.5px;color:#56656f;background:#fafcfd}.cc-port-empty{padding:20px;text-align:center;color:var(--cc-muted);font-size:11px;line-height:1.9}.cc-file{display:none}.cc-port-feedback{font-size:10.5px;line-height:1.8;color:#075f73;margin:6px 0}.cc-port-feedback.bad{color:#a31624}
      @media(max-width:900px){.cc-port-layout{grid-template-columns:1fr}}
      @media(max-width:820px){.cc-grid{grid-template-columns:1fr}.cc-row{grid-template-columns:1fr 1fr}}
      @media(max-width:480px){.cc-card{padding:11px}.cc-row{grid-template-columns:1fr}.cc-tabs button{flex:1}.cc-hero{padding:13px}.cc-voice-controls{grid-template-columns:1fr}.cc-port-form{grid-template-columns:1fr}}
    `;
    root.document.head.appendChild(style);
  }

  function renderTabs() {
    var node = el('ccTabs');
    if (!node) return;
    var tabs = [['portfolio', 'سوپر تحلیل‌گر پیگیری'], ['coach', 'پیشنهاد پاسخ'], ['voice', 'گفتگوی صوتی'], ['course', 'آموزش و تمرین'], ['glossary', 'واژه‌نامه']];
    node.innerHTML = tabs.map(function (x) {
      return `<button class="${DATA.tab === x[0] ? 'active' : ''}" onclick="ccTab('${x[0]}')">${esc(x[1])}</button>`;
    }).join('');
  }

  function queueNumber(value) {
    var n = Number(value) || 0;
    return new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(n);
  }

  function queueMoney(value) {
    return value === null || value === undefined || value === '' ? 'ثبت نشده' : queueNumber(value) + ' ریال';
  }

  function queueStatusLabel(value) {
    var status = CASE_STATUSES.filter(function (item) { return item.id === value; })[0];
    return status ? status.label : 'نامشخص';
  }

  function relativeDayLabel(value, kind) {
    if (value === null || value === undefined) return 'ثبت نشده';
    if (value < 0) return queueNumber(Math.abs(value)) + ' روز گذشته';
    if (value === 0) return 'امروز';
    return queueNumber(value) + ' روز دیگر';
  }

  function filteredPortfolioRows(analysis) {
    var rows;
    if (DATA.portfolioFilter === 'resolved') rows = analysis.records.filter(function (item) { return item.status === 'resolved'; }).map(function (item) { return Object.assign({}, item, { agingBand: caseAgingBand(item.daysOverdue), recommendation: caseRecommendation(item) }); });
    else rows = analysis.queue.slice();
    if (DATA.portfolioFilter === 'review') rows = rows.filter(function (item) { return item.recommendation.rank <= 1; });
    if (DATA.portfolioFilter === 'overdue') rows = rows.filter(function (item) { return item.followupInDays !== null && item.followupInDays < 0; });
    if (DATA.portfolioFilter === 'today') rows = rows.filter(function (item) { return item.followupInDays === 0; });
    if (DATA.portfolioFilter === 'promise') rows = rows.filter(function (item) { return item.status === 'promise'; });
    var q = normalize(DATA.portfolioSearch);
    if (q) rows = rows.filter(function (item) {
      return normalize([item.ref, queueStatusLabel(item.status), item.recommendation.label, item.recommendation.action, item.agingBand, item.daysOverdue].join(' ')).indexOf(q) >= 0;
    });
    return rows;
  }

  function renderPortfolioRows(rows) {
    if (!rows.length) return '<div class="cc-port-empty">برای این فیلتر پرونده‌ای نیست. یک پروندهٔ ناشناس ثبت کنید یا CSV بی‌نام وارد کنید.</div>';
    return '<div class="cc-table-wrap"><table class="cc-port-table"><thead><tr><th>شناسهٔ موقت</th><th>وضعیت</th><th>ماندهٔ واردشده</th><th>روزهای پس از سررسید</th><th>موعد پیگیری</th><th>اولویت و گام بعدی پیشنهادی</th><th>عملیات</th></tr></thead><tbody>' + rows.map(function (item) {
      var cls = 'p' + Math.min(3, item.recommendation.rank);
      var due = item.status === 'promise' ? 'وعده: ' + relativeDayLabel(item.promiseInDays, 'وعده') : 'پیگیری: ' + relativeDayLabel(item.followupInDays, 'پیگیری');
      return '<tr><td><b>' + esc(item.ref) + '</b><small>شناسهٔ ناشناس ابزار</small></td><td>' + esc(queueStatusLabel(item.status)) + '<small>' + esc(item.agingBand) + '؛ بازه صرفاً تحلیلی</small></td><td>' + esc(queueMoney(item.amount)) + '</td><td>' + queueNumber(item.daysOverdue) + ' روز</td><td>' + esc(due) + (item.attempts30 ? '<small>' + queueNumber(item.attempts30) + ' تماس ثبت‌شده در ۳۰ روز</small>' : '') + '</td><td><span class="cc-priority ' + cls + '">' + esc(item.recommendation.label) + '</span><small>' + esc(item.recommendation.action) + '</small></td><td><div class="cc-buttons"><button class="cc-btn" onclick="ccPortfolioEdit(\'' + esc(item.id) + '\')">ویرایش</button><button class="cc-btn" onclick="ccPortfolioRemove(\'' + esc(item.id) + '\')">حذف</button></div></td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  function renderPortfolio() {
    var panel = el('ccPanel');
    if (!panel) return;
    var summary = analyzePortfolio(DATA.portfolioCases);
    summary.records = DATA.portfolioCases.slice();
    var rows = filteredPortfolioRows(summary);
    var form = DATA.portfolioForm;
    var statusOptions = CASE_STATUSES.map(function (item) {
      return '<option value="' + esc(item.id) + '"' + (form.status === item.id ? ' selected' : '') + '>' + esc(item.label) + '</option>';
    }).join('');
    var filters = [['all', 'همهٔ باز'], ['review', 'نیازمند رسیدگی'], ['overdue', 'پیگیری عقب‌افتاده'], ['today', 'موعد امروز'], ['promise', 'وعدهٔ پرداخت'], ['resolved', 'تعیین‌تکلیف‌شده']];
    var filterOptions = filters.map(function (item) { return '<option value="' + item[0] + '"' + (DATA.portfolioFilter === item[0] ? ' selected' : '') + '>' + item[1] + '</option>'; }).join('');
    var aging = '<div class="cc-ageing"><span>بدون تأخیر: ' + queueNumber(summary.aging.current) + '</span><span>۱–۳۰ روز: ' + queueNumber(summary.aging.d1_30) + '</span><span>۳۱–۶۰ روز: ' + queueNumber(summary.aging.d31_60) + '</span><span>۶۱–۹۰ روز: ' + queueNumber(summary.aging.d61_90) + '</span><span>بیش از ۹۰ روز: ' + queueNumber(summary.aging.over90) + '</span></div>';
    panel.innerHTML = `
      <div class="cc-port-note"><b>میز تحلیل‌گر سبد مطالبات</b><br>صف اقدام بر پایهٔ وضعیت ثبت‌شده، موعد پیگیری، وعدهٔ پرداخت و روزهای پس از سررسید مرتب می‌شود؛ علت هر اولویت در همان ردیف قابل مشاهده است. این ابزار مدل مولد، اعتبارسنجی مشتری یا تصمیم‌گیر حقوقی نیست.</div>
      <div class="cc-port-kpis">
        <div class="cc-port-kpi"><b>${queueNumber(summary.totalCases)}</b><span>پروندهٔ باز در همین ابزار</span></div>
        <div class="cc-port-kpi"><b>${esc(queueMoney(summary.totalBalance))}</b><span>جمع مانده‌های ثبت‌شده (ریال)</span></div>
        <div class="cc-port-kpi"><b>${queueNumber(summary.followupsOverdue)}</b><span>پیگیری با موعد گذشته</span></div>
        <div class="cc-port-kpi"><b>${queueNumber(summary.dueToday)}</b><span>پیگیری با موعد امروز</span></div>
        <div class="cc-port-kpi"><b>${queueNumber(summary.reviewCases)}</b><span>موارد نیازمند رسیدگی انسانی</span></div>
        <div class="cc-port-kpi"><b>${queueNumber(summary.missedPromises)}</b><span>وعده با موعد گذشته؛ اول تطبیق پرداخت</span></div>
      </div>
      <div class="cc-port-note"><b>نمای روزهای پس از سررسید:</b>${aging}<small>بازه‌ها برای مرور عملیاتی همین فهرست‌اند؛ جایگزین طبقه‌بندی رسمی، ضابطهٔ جاری یا سامانهٔ بانک نیستند.</small></div>
      <div class="cc-port-layout">
        <section class="cc-card">
          <h4>${DATA.portfolioEditingId ? 'ویرایش پروندهٔ ناشناس' : 'افزودن پرونده به صف'}</h4>
          <p class="cc-help">فقط شناسهٔ خودکار و داده‌های عملیاتیِ غیرهویتی ثبت می‌شوند. نام، تلفن، کد ملی، شمارهٔ حساب/کارت یا متن آزاد مشتری وارد نکنید.</p>
          <div class="cc-port-form">
            <div><label class="cc-label" for="ccQueueAmount">ماندهٔ تأییدشده (ریال، اختیاری)</label><input class="cc-input" id="ccQueueAmount" inputmode="numeric" value="${esc(form.amount)}" oninput="ccPortfolioSet('amount',this.value)" placeholder="مثلاً ۱۵۰۰۰۰۰۰۰"></div>
            <div><label class="cc-label" for="ccQueueDays">روزهای پس از سررسید</label><input class="cc-input" id="ccQueueDays" inputmode="numeric" value="${esc(form.daysOverdue)}" oninput="ccPortfolioSet('daysOverdue',this.value)" placeholder="۰ = بدون تأخیر؛ عدد مثبت = روز"></div>
            <div class="full"><label class="cc-label" for="ccQueueStatus">وضعیت انسانی پرونده</label><select class="cc-select" id="ccQueueStatus" onchange="ccPortfolioSet('status',this.value)">${statusOptions}</select></div>
            <div><label class="cc-label" for="ccQueueFollowup">روز تا موعد پیگیری</label><input class="cc-input" id="ccQueueFollowup" inputmode="numeric" value="${esc(form.followupInDays)}" oninput="ccPortfolioSet('followupInDays',this.value)" placeholder="۰ امروز؛ منفی یعنی عقب‌افتاده"></div>
            <div><label class="cc-label" for="ccQueuePromise">روز تا موعد وعدهٔ پرداخت</label><input class="cc-input" id="ccQueuePromise" inputmode="numeric" value="${esc(form.promiseInDays)}" oninput="ccPortfolioSet('promiseInDays',this.value)" placeholder="اختیاری؛ منفی یعنی موعد گذشته"></div>
            <div class="full"><label class="cc-label" for="ccQueueAttempts">تعداد تماس ثبت‌شده در ۳۰ روز اخیر</label><input class="cc-input" id="ccQueueAttempts" inputmode="numeric" value="${esc(form.attempts30)}" oninput="ccPortfolioSet('attempts30',this.value)" placeholder="اختیاری؛ سقف مجاز را از سیاست بانک بررسی کنید"></div>
          </div>
          <div class="cc-buttons"><button class="cc-btn primary" onclick="ccPortfolioSave()">${DATA.portfolioEditingId ? 'ذخیرهٔ تغییرات' : 'افزودن به صف'}</button>${DATA.portfolioEditingId ? '<button class="cc-btn" onclick="ccPortfolioCancelEdit()">انصراف از ویرایش</button>' : ''}</div>
          <div id="ccPortfolioFormMessage" class="cc-port-feedback">${esc(DATA.portfolioNotice)}</div>
        </section>
        <section class="cc-card">
          <h4>ورود و خروج امنِ فهرست</h4>
          <p class="cc-help">CSV فقط در مرورگر خوانده می‌شود؛ هیچ فایلی به سرور ارسال نمی‌شود. ستون‌های قالب: شناسهٔ ساختگی، ماندهٔ ریالی، روزهای پس از سررسید، وضعیت، روز تا پیگیری، روز تا وعده و تعداد تماس در ۳۰ روز. اعداد نسبی را روزانه از سامانهٔ مجاز به‌روز کنید؛ ستون هویتی/تماس پذیرفته نمی‌شود.</p>
          <div class="cc-buttons"><button class="cc-btn" onclick="document.getElementById('ccPortfolioFile').click()">ورود CSV ناشناس</button><button class="cc-btn" onclick="ccPortfolioTemplate()">دانلود قالب CSV</button><button class="cc-btn" onclick="ccPortfolioExport()">خروجی فهرست</button><button class="cc-btn" onclick="ccPortfolioDemo()">افزودن نمونهٔ آموزشی</button><button class="cc-btn" onclick="ccPortfolioClear()">پاک‌کردن صف</button></div>
          <input class="cc-file" type="file" id="ccPortfolioFile" accept=".csv,text/csv" onchange="ccPortfolioImportFile(this)">
          <div class="cc-port-toolbar"><input class="cc-input" aria-label="جستجو در صف پرونده‌ها" value="${esc(DATA.portfolioSearch)}" oninput="ccPortfolioSearch(this.value)" placeholder="جستجوی شناسه / وضعیت"><select class="cc-select" aria-label="فیلتر صف" onchange="ccPortfolioFilter(this.value)">${filterOptions}</select></div>
          <div class="cc-port-feedback${/\bخطا\b|نامعتبر|نیست/.test(DATA.portfolioNotice) ? ' bad' : ''}">${esc(DATA.portfolioNotice || 'شناسه‌ها ساختگی و خودکارند؛ مانده و سابقه فقط در حافظهٔ موقت همین صفحه می‌مانند.')}</div>
          <p class="cc-help">خروجی CSV را فقط در مسیر امن بانک نگه‌داری کنید. بستن یا بارگذاری مجدد صفحه، دادهٔ صف را از حافظه حذف می‌کند؛ فایل خروجی را برای ادامهٔ کار می‌توان دوباره وارد کرد.</p>
        </section>
      </div>
      <section class="cc-card" style="margin-top:12px"><h4>صف اقدام بعدی (<span id="ccPortfolioCount">${queueNumber(rows.length)}</span>)</h4><div id="ccPortfolioRows">${renderPortfolioRows(rows)}</div></section>
      <div class="cc-source">کمک‌تصمیم آموزشی و محلی است. برچسب‌های اولویت، روزهای تأخیر یا تعداد تماس، حکم قانونی یا مجوز تماس نیستند. پیش از هر تماس، هویت، اطلاعات سامانه، قرارداد، ترجیح مشتری و رویه/اختیار جاری بانک را بررسی کنید. موارد پرداخت‌شده، مورد اختلاف، دشواری مالی، شکایت، هویت اشتباه یا درخواست تغییر تماس به بازبینی انسانی/مسیر رسمی نیاز دارند؛ هیچ تماس یا اقدام حقوقی خودکار انجام نمی‌شود.</div>
    `;
  }

  function renderCoach() {
    var panel = el('ccPanel');
    if (!panel) return;
    var intentOptions = INTENT_CHOICES.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (DATA.manualIntent === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
    panel.innerHTML = `
      <div class="cc-grid">
        <section class="cc-card">
          <h4>پاسخ مشتری را وارد کنید</h4>
          <p class="cc-help">متن را تایپ یا با مدل محلی Whisper فارسی و میکروفون ثبت کنید. صوت فقط در همین دستگاه پردازش می‌شود؛ از Web Speech API یا سرویس تشخیص گفتار بیرونی استفاده نمی‌شود.</p>
          <label class="cc-label" for="ccCustomer">گفتهٔ مشتری</label>
          <textarea class="cc-ta" id="ccCustomer" oninput="ccSet('input',this.value)" placeholder="مثلاً: من هفتهٔ قبل پرداخت کردم، اما هنوز پیامک بدهی آمده است.">${esc(DATA.input)}</textarea>
          <div class="cc-mic">
            <button class="cc-btn" id="ccMicButton" onclick="ccToggleDictation()">🎙 گفتار به نوشتار</button>
            <button class="cc-btn" id="ccInstallButton" onclick="ccInstallLocal()">${DATA.asrModelBusy ? esc(DATA.asrDownloadLabel || 'در حال آماده‌سازی مدل…') : DATA.asrModelReady ? 'مدل فارسی آماده است ✓' : 'دریافت مدل فارسی محلی (~۵۷ MiB)'}</button>
            <span class="cc-micstatus${DATA.micStatusBad ? ' bad' : ''}" id="ccMicStatus">${esc(DATA.micStatus)}</span>
          </div>
          <div class="cc-warning">با اقدام جداگانهٔ شما، فایل پین‌شدهٔ مدل چندزبانهٔ Whisper از Hugging Face دریافت می‌شود (۵۹٫۷ MB، حدود ۵۷ MiB)؛ اندازه و SHA-256 بررسی و نسخهٔ معتبر در حافظهٔ نهان مرورگر ذخیره می‌شود. پس از آن تشخیص می‌تواند آفلاین باشد. صدای میکروفون به شبکه، Web Speech API یا سرویس گفتار بیرونی فرستاده نمی‌شود. میکروفون به HTTPS یا localhost نیاز دارد؛ در file:// متن دستی فعال می‌ماند. RAM لازم از اندازهٔ فایل بیشتر است و به دستگاه/مرورگر بستگی دارد؛ روی دستگاه کم‌حافظه بارگذاری ممکن است نشود. متن/رونوشت در این ابزار ذخیره نمی‌شود. از ورود اطلاعات هویتی غیرضروری خودداری کنید.</div>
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

  function renderVoiceHistory() {
    if (!DATA.voiceTurns.length) return '<div class="cc-voice-empty">هنوز گفتگویی ثبت نشده است.<br>برای شروع، جملهٔ مشتری را بگویید؛ متن تشخیص‌یافته و پاسخ پیشنهادی اینجا می‌مانند و با بستن/پاک‌کردن صفحه حذف می‌شوند.</div>';
    return DATA.voiceTurns.slice(-20).map(function (turn, index) {
      var number = DATA.voiceTurns.length - Math.min(DATA.voiceTurns.length, 20) + index + 1;
      return '<article class="cc-voice-turn"><small>نوبت ' + esc(number) + ' — ' + esc(turn.intentLabel || 'گفتگوی عمومی') + ' · اطمینان ' + esc(turn.confidence || 'کم') + '</small>' +
        '<div class="cc-voice-line"><b>گفتهٔ ثبت‌شده:</b> ' + esc(turn.text) + '</div>' +
        '<div class="cc-voice-line reply"><b>پاسخ پیشنهادی:</b> ' + esc(turn.reply) + '</div></article>';
    }).join('');
  }

  function renderVoiceCurrent() {
    var turn = DATA.voiceTurns.length ? DATA.voiceTurns[DATA.voiceTurns.length - 1] : null;
    if (!turn) return '<div class="cc-voice-empty">پس از اولین نوبت، تحلیل محلی و متن پاسخ اینجا نمایش داده می‌شود.</div>';
    return '<div class="cc-result-top"><span class="cc-pill">موضوع: ' + esc(turn.intentLabel) + '</span><span class="cc-pill' + (turn.confidence === 'کم' ? ' low' : '') + '">اطمینان: ' + esc(turn.confidence) + '</span></div>' +
      '<div class="cc-emotion">' + esc(turn.tone || '') + '</div>' +
      '<label class="cc-label" for="ccVoiceReply">متن پاسخ پیشنهادی (قابل بازبینی و ویرایش)</label>' +
      '<textarea class="cc-ta reply" id="ccVoiceReply" oninput="ccSetVoiceDraft(this.value)">' + esc(DATA.voiceDraft) + '</textarea>' +
      '<div class="cc-section"><h5>گام بعدی پیشنهادی</h5><ul class="cc-list">' + (turn.nextSteps || []).map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="cc-section"><h5>یادآوری‌های حفاظتی</h5><ul class="cc-list risk">' + (turn.safeguards || []).map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul></div>';
  }

  function renderVoice() {
    var panel = el('ccPanel');
    if (!panel) return;
    var intentOptions = INTENT_CHOICES.map(function (x) {
      return '<option value="' + esc(x[0]) + '"' + (DATA.manualIntent === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
    }).join('');
    var active = DATA.voiceActive;
    var listening = DATA.listening && DATA.recognitionMode === 'voice';
    var pending = DATA.pendingSpeech && DATA.recognitionMode !== 'dictation';
    panel.innerHTML = `
      <div class="cc-grid">
        <section class="cc-card">
          <h4>گفتگوی صوتی مستقیم</h4>
          <p class="cc-help">هر نوبت، جملهٔ مشتری را بگویید. مدل Whisper فارسی در همین برنامه و روی دستگاه، گفتار را به متن تبدیل می‌کند؛ سپس قواعد محلی تحلیل و پیش‌نویس قابل بازبینی می‌سازند. هیچ API گفتار یا سرویس بیرونی فراخوانی نمی‌شود.</p>
          <div class="cc-voice-state${active ? ' live' : ''}" id="ccVoiceStatus" aria-live="polite">${esc(DATA.voiceStatus)}</div>
          <div class="cc-buttons">
            <button class="cc-btn primary" id="ccVoiceStartButton" onclick="ccVoiceStart()"${listening || pending ? ' disabled' : ''}>${pending ? 'در حال آماده‌سازی میکروفون…' : listening ? '🎙 در حال شنیدن…' : active ? '🎙 شنیدن نوبت بعد' : '🎙 شروع مکالمه'}</button>
            <button class="cc-btn" onclick="ccVoiceStop()"${active ? '' : ' disabled'}>⏹ پایان مکالمه</button>
            <button class="cc-btn" onclick="ccVoiceClear()">پاک‌کردن گفتگوی صوتی</button>
          </div>
          <div class="cc-mic">
            <button class="cc-btn" id="ccInstallButton" onclick="ccInstallLocal()">${DATA.asrModelBusy ? esc(DATA.asrDownloadLabel || 'در حال آماده‌سازی مدل…') : DATA.asrModelReady ? 'مدل فارسی آماده است ✓' : 'دریافت مدل فارسی محلی (~۵۷ MiB)'}</button>
            <span class="cc-micstatus${DATA.micStatusBad ? ' bad' : ''}" id="ccMicStatus">${esc(DATA.micStatus)}</span>
          </div>
          <label class="cc-label" for="ccVoiceInput">متن گفتار تشخیص‌یافته (همیشه قابل ویرایش)</label>
          <textarea class="cc-ta" id="ccVoiceInput" oninput="ccSet('voiceTranscript',this.value)" placeholder="پس از گفتار، متن اینجا نمایش داده می‌شود؛ می‌توانید اصلاح و ارسال کنید…">${esc(DATA.voiceTranscript)}</textarea>
          <div class="cc-buttons">
            <button class="cc-btn primary" onclick="ccVoiceSubmit()">تحلیل و ساخت پاسخ</button>
            <button class="cc-btn" onclick="ccVoiceSpeak()">🔊 خواندن پاسخ با صدای آفلاین</button>
            <button class="cc-btn" onclick="ccStop()">توقف خوانش</button>
          </div>
          <div class="cc-micstatus" id="ccVoiceSpeakStatus">${esc(DATA.voiceSpeakStatus)}</div>
          <div class="cc-voice-controls">
            <label class="cc-check"><input type="checkbox" id="ccVoiceAutoReply" ${DATA.voiceAutoReply ? 'checked' : ''} onchange="ccSet('voiceAutoReply',this.checked)"><span>پس از تشخیص، پاسخ قاعده‌محور را خودکار بساز و با صدا بخوان</span></label>
            <label class="cc-check"><input type="checkbox" id="ccVoiceAutoListen" ${DATA.voiceAutoListen ? 'checked' : ''} onchange="ccSet('voiceAutoListen',this.checked)"><span>پس از پایان خوانش، نوبت بعد را خودکار بشنو</span></label>
          </div>
          <div class="cc-warning">با اقدام جداگانهٔ شما، فایل پین‌شدهٔ مدل Whisper از Hugging Face دریافت و پیش از ذخیره با اندازه و SHA-256 بررسی می‌شود؛ پس از دریافت و cache شدن فایل‌های برنامه، مدل روی همین دستگاه و بدون اینترنت اجرا می‌شود. صدای ضبط‌شده هرگز از دستگاه خارج نمی‌شود. میکروفون به HTTPS یا localhost نیاز دارد؛ در file:// فقط ورود متن کار می‌کند. RAM لازم از اندازهٔ فایل بیشتر است و به دستگاه/مرورگر بستگی دارد. رونوشت و پاسخ فقط تا وقتی همین صفحه باز است در حافظه می‌مانند؛ با پاک‌کردن یا ترک ابزار حذف می‌شوند. اطلاعات هویتی، رمز و شمارهٔ کامل کارت را وارد نکنید.</div>
          <details class="cc-module"><summary>تنظیمات پاسخ و اطلاعات پرونده</summary><div class="body">
            <label class="cc-label" for="ccVoiceIntent">موضوع پاسخ مشتری</label>
            <select class="cc-select" id="ccVoiceIntent" onchange="ccSet('manualIntent',this.value)">${intentOptions}</select>
            <p class="cc-help">تشخیص خودکار را می‌توان با انتخاب دستی موضوع محدود کرد. در نبود متن روشن، پاسخ عمومی و محافظه‌کارانه ساخته می‌شود.</p>
            <div class="cc-row"><input class="cc-input" id="ccAmount" value="${esc(DATA.amount)}" oninput="ccSet('amount',this.value)" placeholder="ماندهٔ تأییدشده"><input class="cc-input" id="ccDue" value="${esc(DATA.dueDate)}" oninput="ccSet('dueDate',this.value)" placeholder="سررسید تأییدشده"></div>
            <label class="cc-label" for="ccOptions">گزینهٔ مجاز و مصوب (اختیاری)</label>
            <input class="cc-input" id="ccOptions" value="${esc(DATA.approvedOptions)}" oninput="ccSet('approvedOptions',this.value)" placeholder="فقط گزینه‌ای که برای همین پرونده تأیید شده است">
            <label class="cc-check"><input type="checkbox" id="ccFactsVerified" ${DATA.verified ? 'checked' : ''} onchange="ccSet('verified',this.checked)"><span>اطلاعات را در سامانه/پروندهٔ مجاز بررسی و تأیید کرده‌ام.</span></label>
            <label class="cc-label" for="ccVoice">گویندهٔ پاسخ</label>
            <select class="cc-select" id="ccVoice" onchange="ccSetVoice(this.value)"><option value="amir"${DATA.voice === 'amir' ? ' selected' : ''}>امیر — صدای مردانه</option><option value="mana"${DATA.voice === 'mana' ? ' selected' : ''}>مانا — صدای زنانه</option></select>
          </div></details>
        </section>
        <section class="cc-card">
          <h4>تحلیل و پاسخ این نوبت</h4>
          <div id="ccVoiceCurrent">${renderVoiceCurrent()}</div>
          <div class="cc-section"><h5>تاریخچهٔ همین صفحه</h5><p class="cc-help">هر نوبت فقط در حافظهٔ موقت صفحه نگه داشته می‌شود؛ با «پاک‌کردن» یا بستن/بازکردن ابزار حذف می‌شود.</p><div class="cc-voice-feed" id="ccVoiceHistory">${renderVoiceHistory()}</div></div>
        </section>
      </div>
      <div class="cc-source">این ابزار تصمیم‌گیر حقوقی یا مدل مکالمهٔ مولد نیست؛ پاسخ‌ها با الگوهای آفلاین و قواعد فعلی مربی ساخته می‌شوند. پیش از استفاده در مکالمهٔ واقعی، متن، هویت، عددها، قرارداد، بخشنامهٔ جاری و اختیار خود را بررسی کنید. هیچ نرخ، مهلت، بخشودگی یا اقدام قضایی تأییدنشده‌ای به‌عنوان قاعده اعلام نمی‌شود.</div>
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

  function setPortfolioField(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DATA.portfolioForm, key)) return;
    DATA.portfolioForm[key] = String(value == null ? '' : value);
  }

  function portfolioRef(index) { return 'CASE-' + String(index).padStart(4, '0'); }

  function savePortfolioCase() {
    var editing = DATA.portfolioEditingId;
    var existing = editing ? DATA.portfolioCases.filter(function (item) { return item.id === editing; })[0] : null;
    var id = existing ? existing.id : 'p-' + DATA.portfolioNextId;
    var ref = existing ? existing.ref : portfolioRef(DATA.portfolioNextId);
    var result = makePortfolioCase(DATA.portfolioForm, id, ref);
    if (!result.ok) { DATA.portfolioNotice = result.error; renderPortfolio(); return { ok: false, error: result.error }; }
    if (existing) DATA.portfolioCases = DATA.portfolioCases.map(function (item) { return item.id === editing ? result.value : item; });
    else { DATA.portfolioCases.push(result.value); DATA.portfolioNextId += 1; }
    DATA.portfolioEditingId = null;
    DATA.portfolioForm = { amount: '', daysOverdue: '', status: 'active', followupInDays: '', promiseInDays: '', attempts30: '' };
    DATA.portfolioNotice = existing ? 'تغییر پرونده در حافظهٔ موقت همین صفحه ثبت شد.' : 'پروندهٔ ناشناس به صف همین صفحه افزوده شد.';
    renderPortfolio();
    return { ok: true, value: result.value };
  }

  function editPortfolioCase(id) {
    var item = DATA.portfolioCases.filter(function (entry) { return entry.id === id; })[0];
    if (!item) return;
    DATA.portfolioEditingId = item.id;
    DATA.portfolioForm = {
      amount: item.amount ? String(item.amount) : '', daysOverdue: String(item.daysOverdue), status: item.status,
      followupInDays: item.followupInDays === null ? '' : String(item.followupInDays),
      promiseInDays: item.promiseInDays === null ? '' : String(item.promiseInDays), attempts30: item.attempts30 ? String(item.attempts30) : ''
    };
    DATA.portfolioNotice = 'شناسهٔ ' + item.ref + ' برای ویرایش انتخاب شد.';
    renderPortfolio();
  }

  function cancelPortfolioEdit() {
    DATA.portfolioEditingId = null;
    DATA.portfolioForm = { amount: '', daysOverdue: '', status: 'active', followupInDays: '', promiseInDays: '', attempts30: '' };
    DATA.portfolioNotice = '';
    renderPortfolio();
  }

  function removePortfolioCase(id) {
    var item = DATA.portfolioCases.filter(function (entry) { return entry.id === id; })[0];
    if (!item) return;
    if (root.confirm && !root.confirm('پروندهٔ ' + item.ref + ' فقط از فهرست موقت این ابزار حذف شود؟ سامانهٔ اصلی تغییر نمی‌کند.')) return;
    DATA.portfolioCases = DATA.portfolioCases.filter(function (entry) { return entry.id !== id; });
    if (DATA.portfolioEditingId === id) cancelPortfolioEdit();
    DATA.portfolioNotice = 'رکورد از فهرست موقت ابزار حذف شد؛ این کار سامانهٔ اصلی بانک را تغییر نمی‌دهد.';
    renderPortfolio();
  }

  function refreshPortfolioRows() {
    var summary = analyzePortfolio(DATA.portfolioCases);
    summary.records = DATA.portfolioCases.slice();
    var rows = filteredPortfolioRows(summary);
    var container = el('ccPortfolioRows');
    var count = el('ccPortfolioCount');
    if (container) container.innerHTML = renderPortfolioRows(rows);
    if (count) count.textContent = queueNumber(rows.length);
  }

  function searchPortfolio(value) {
    DATA.portfolioSearch = String(value || '');
    refreshPortfolioRows();
  }

  function filterPortfolio(value) {
    var valid = ['all', 'review', 'overdue', 'today', 'promise', 'resolved'];
    DATA.portfolioFilter = valid.indexOf(value) >= 0 ? value : 'all';
    refreshPortfolioRows();
  }

  function portfolioDownload(text, filename) {
    if (!root.Blob || !root.URL || !root.URL.createObjectURL) { DATA.portfolioNotice = 'دریافت فایل در این مرورگر پشتیبانی نمی‌شود.'; renderPortfolio(); return false; }
    var blob = new root.Blob([text], { type: 'text/csv;charset=utf-8' });
    var url = root.URL.createObjectURL(blob), link = root.document.createElement('a');
    link.href = url; link.download = filename; link.style.display = 'none';
    root.document.body.appendChild(link); link.click(); link.remove();
    root.setTimeout(function () { root.URL.revokeObjectURL(url); }, 1000);
    return true;
  }

  function downloadPortfolioTemplate() {
    portfolioDownload(exportPortfolioCsv([]), 'moshaver-collections-template.csv');
  }

  function downloadPortfolio() {
    if (!DATA.portfolioCases.length) { DATA.portfolioNotice = 'صف خالی است؛ ابتدا پرونده ثبت یا CSV وارد کنید.'; renderPortfolio(); return false; }
    var ok = portfolioDownload(exportPortfolioCsv(DATA.portfolioCases), 'moshaver-collections-queue.csv');
    if (ok) { DATA.portfolioNotice = 'فهرست ناشناس به‌صورت CSV روی دستگاه شما آماده شد؛ آن را فقط در مسیر امن بانک نگه دارید.'; renderPortfolio(); }
    return ok;
  }

  function showPortfolioDemo() {
    if (DATA.portfolioDemoAdded) { DATA.portfolioNotice = 'نمونهٔ آموزشی قبلاً افزوده شده است؛ برای حذف آن، صف را پاک کنید.'; renderPortfolio(); return; }
    var examples = [
      { amount: '۸۵۰۰۰۰۰۰', daysOverdue: '۴۲', status: 'paid_review', followupInDays: '-1', attempts30: '2' },
      { amount: '۳۲۰۰۰۰۰۰', daysOverdue: '۶۱', status: 'promise', followupInDays: '0', promiseInDays: '-2', attempts30: '1' },
      { amount: '۱۲۰۰۰۰۰۰۰', daysOverdue: '۹۵', status: 'dispute', followupInDays: '2', attempts30: '3' },
      { amount: '۲۴۰۰۰۰۰۰', daysOverdue: '۱۶', status: 'hardship', followupInDays: '0', attempts30: '1' },
      { amount: '۵۶۰۰۰۰۰۰', daysOverdue: '۲۷', status: 'active', followupInDays: '1', attempts30: '2' },
      { amount: '۰', daysOverdue: '۰', status: 'wrong_person', attempts30: '1' }
    ];
    examples.forEach(function (input) {
      var id = 'p-' + DATA.portfolioNextId, result = makePortfolioCase(input, id, portfolioRef(DATA.portfolioNextId));
      if (result.ok) { DATA.portfolioCases.push(result.value); DATA.portfolioNextId += 1; }
    });
    DATA.portfolioDemoAdded = true;
    DATA.portfolioNotice = 'نمونه‌های کاملاً ساختگی برای نمایش صف افزوده شدند؛ هیچ‌کدام دادهٔ مشتری واقعی نیستند.';
    renderPortfolio();
  }

  function clearPortfolio() {
    if (DATA.portfolioCases.length && root.confirm && !root.confirm('صف موقت همین صفحه پاک شود؟ داده‌ای به سامانهٔ اصلی بانک نوشته نمی‌شود.')) return;
    DATA.portfolioCases = []; DATA.portfolioNextId = 1; DATA.portfolioDemoAdded = false;
    DATA.portfolioEditingId = null; DATA.portfolioFilter = 'all'; DATA.portfolioSearch = '';
    DATA.portfolioForm = { amount: '', daysOverdue: '', status: 'active', followupInDays: '', promiseInDays: '', attempts30: '' };
    DATA.portfolioNotice = 'صف موقت همین صفحه پاک شد.';
    renderPortfolio();
  }

  function importPortfolioFile(input) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { DATA.portfolioNotice = 'حجم CSV از ۲ مگابایت بیشتر است.'; if (input) input.value = ''; renderPortfolio(); return; }
    file.text().then(function (text) {
      var result = importPortfolioCsv(text, DATA.portfolioNextId);
      if (!result.ok) { DATA.portfolioNotice = result.error; if (input) input.value = ''; renderPortfolio(); return; }
      var refs = {};
      DATA.portfolioCases.forEach(function (item) { refs[item.ref] = true; });
      result.cases.forEach(function (item) {
        if (refs[item.ref]) item.ref = portfolioRef(DATA.portfolioNextId);
        refs[item.ref] = true;
        item.id = 'p-' + DATA.portfolioNextId;
        DATA.portfolioNextId += 1;
        DATA.portfolioCases.push(item);
      });
      DATA.portfolioNotice = queueNumber(result.cases.length) + ' ردیف CSV در همین صفحه وارد شد؛ فایل روی دستگاه خوانده شد و به سرور ارسال نشد.';
      if (input) input.value = '';
      renderPortfolio();
    }).catch(function () {
      DATA.portfolioNotice = 'خواندن CSV ممکن نشد؛ فایل را با UTF-8 و قالب نمونه ذخیره کنید.';
      if (input) input.value = '';
      renderPortfolio();
    });
  }

  function renderPanel() {
    renderTabs();
    if (DATA.tab === 'portfolio') renderPortfolio();
    else if (DATA.tab === 'course') renderCourse();
    else if (DATA.tab === 'glossary') renderGlossary();
    else if (DATA.tab === 'voice') renderVoice();
    else renderCoach();
    updateAsrControls();
  }

  function mount() {
    if (!root.document) return;
    addCss();
    var body = el('toolBody');
    if (!body) return;
    cleanup();
    DATA.tab = 'portfolio'; DATA.input = ''; DATA.manualIntent = 'auto'; DATA.verified = false;
    DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = ''; DATA.reply = ''; DATA.analysis = null;
    DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    DATA.voiceActive = false; DATA.voiceTurns = []; DATA.voiceTranscript = ''; DATA.voiceDraft = '';
    DATA.voiceAutoReply = true; DATA.voiceAutoListen = true; DATA.voiceStatus = 'برای گفتگوی صوتی، ابتدا مدل محلی فارسی را یک‌بار دریافت کنید.';
    DATA.voiceSpeakStatus = ''; DATA.micStatus = 'مدل گفتار فارسی پس از دریافت یک‌باره، روی همین دستگاه اجرا می‌شود.'; DATA.micStatusBad = false;
    body.innerHTML = '<div id="ccRoot" class="cc-root"><div class="cc-hero"><b>سوپر تحلیل‌گر پیگیری و آموزش مطالبات بانکی</b><p>صف پیگیری شفاف و ناشناس، تحلیل گفتگوی مشتری، تمرین پاسخ و آموزش حرفه‌ای را در یک ابزار آفلاین کنار هم می‌آورد. هیچ تماس، تصمیم حقوقی یا ثبت در سامانهٔ اصلی خودکار انجام نمی‌شود.</p><span class="cc-privacy">🔒 داده‌های صف فقط در حافظهٔ موقت همین صفحه‌اند؛ گفتار فقط با اقدام شما ضبط می‌شود.</span></div><div id="ccTabs" class="cc-tabs"></div><div id="ccPanel"></div></div>';
    if (typeof root.show === 'function') root.show('tool', true, 'سوپر تحلیل‌گر پیگیری و آموزش مطالبات بانکی');
    var appTitle = el('abTitle'); if (appTitle) appTitle.textContent = 'سوپر تحلیل‌گر مطالبات';
    renderPanel();
    refreshAsrModelStatus();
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

  async function speakText(text, statusId, onComplete) {
    text = String(text || '').trim();
    var status = el(statusId || 'ccSpeakStatus');
    var tts = root.NeuralTTS;
    function update(message) {
      if (statusId === 'ccVoiceSpeakStatus') setVoiceSpeakStatus(message);
      else if (status) status.textContent = message;
    }
    if (!text) { update('پاسخی برای خواندن نیست.'); if (typeof onComplete === 'function') onComplete(false); return false; }
    if (!tts || typeof tts.synth !== 'function') { update('موتور صدای عصبی آفلاین در دسترس نیست.'); if (typeof onComplete === 'function') onComplete(false); return false; }
    stopSpeech();
    var token = DATA.speakToken;
    try {
      var Audio = root.AudioContext || root.webkitAudioContext;
      if (!Audio) throw new Error('AudioContext در این مرورگر در دسترس نیست');
      if (!DATA.audioContext) DATA.audioContext = new Audio({ latencyHint: 'playback' });
      if (DATA.audioContext.state === 'suspended') await DATA.audioContext.resume();
      update('در حال آماده‌سازی صدای عصبی آفلاین…');
      await tts.init();
      if (token !== DATA.speakToken) return false;
      await tts.ensureVoice(DATA.voice || 'amir');
      if (token !== DATA.speakToken) return false;
      var result = await tts.synth(text, { voice: DATA.voice || 'amir', rate: 0.94, pitch: 0, volume: 1 });
      if (token !== DATA.speakToken) return false;
      if (!result || !result.audio || !result.audio.length) throw new Error('برای این پاسخ صوتی تولید نشد');
      var buffer = DATA.audioContext.createBuffer(1, result.audio.length, result.sampleRate);
      buffer.getChannelData(0).set(result.audio);
      var source = DATA.audioContext.createBufferSource(); source.buffer = buffer; source.connect(DATA.audioContext.destination);
      DATA.audioSource = source;
      source.onended = function () {
        if (DATA.audioSource === source) DATA.audioSource = null;
        if (token === DATA.speakToken) {
          update('خوانش به پایان رسید.');
          if (typeof onComplete === 'function') onComplete(true);
        }
      };
      source.start();
      update('در حال خواندن پاسخ با صدای «' + (DATA.voice === 'mana' ? 'مانا' : 'امیر') + '»…');
      return true;
    } catch (e) {
      var message = 'خوانش ناموفق بود: ' + String(e && e.message || e).slice(0, 100);
      update(message);
      if (typeof onComplete === 'function' && token === DATA.speakToken) onComplete(false);
      return false;
    }
  }

  function speakReply() {
    var textNode = el('ccReply');
    return speakText(textNode ? textNode.value : DATA.reply, 'ccSpeakStatus');
  }

  function speakVoiceDraft() {
    var textNode = el('ccVoiceReply');
    if (textNode) DATA.voiceDraft = textNode.value;
    var session = DATA.voiceSessionToken;
    return speakText(DATA.voiceDraft, 'ccVoiceSpeakStatus', function (success) {
      if (success && DATA.voiceActive && DATA.voiceAutoListen && session === DATA.voiceSessionToken) scheduleVoiceListen(session);
      else if (!success && DATA.voiceActive && session === DATA.voiceSessionToken) setVoiceStatus('پاسخ آماده است اما پخش کامل نشد؛ مکالمهٔ خودکار ادامه نمی‌یابد. متن را بازبینی کنید.');
    });
  }

  function stopSpeech() {
    DATA.speakToken += 1;
    DATA.speaking = false;
    if (DATA.audioSource) { try { DATA.audioSource.stop(); } catch (e) {} DATA.audioSource = null; }
    var status = el('ccSpeakStatus');
    if (status) status.textContent = 'خوانش متوقف شد.';
    if (el('ccVoiceSpeakStatus')) setVoiceSpeakStatus('خوانش متوقف شد.');
  }

  function localAsr() { return root.PersianLocalASR || null; }

  function localAsrError(error) {
    var api = localAsr();
    var code = error && error.code;
    return api && typeof api.describeError === 'function' ? api.describeError(code) :
      String(error && error.message || 'تشخیص محلی فارسی ناموفق بود؛ متن را دستی وارد کنید.');
  }

  function updateAsrControls() {
    var install = el('ccInstallButton');
    if (install) {
      install.style.display = DATA.asrModelReady ? 'none' : '';
      install.disabled = !!DATA.asrModelBusy;
      install.textContent = DATA.asrModelBusy ? (DATA.asrDownloadLabel || 'در حال آماده‌سازی مدل…') : 'دریافت مدل فارسی محلی (~۵۷ MiB)';
    }
    var mic = el('ccMicButton');
    if (mic) {
      var isDictating = DATA.listening && DATA.recognitionMode === 'dictation';
      mic.disabled = !isDictating && (!DATA.asrModelReady || DATA.asrModelBusy || DATA.pendingSpeech || !!(DATA.recognitionMode === 'voice' && (DATA.listening || DATA.pendingSpeech)));
      mic.textContent = DATA.pendingSpeech && DATA.recognitionMode === 'dictation' ? 'در حال آماده‌سازی/تبدیل محلی…' : isDictating ? '⏹ توقف و تبدیل به متن' : '🎙 گفتار به نوشتار';
    }
    var start = el('ccVoiceStartButton');
    if (start) start.disabled = !DATA.asrModelReady || DATA.asrModelBusy || DATA.listening || DATA.pendingSpeech;
  }

  async function refreshAsrModelStatus() {
    var api = localAsr();
    if (!api || typeof api.getModelStatus !== 'function') {
      DATA.asrModelReady = false;
      setMicStatus('موتور تشخیص محلی بارگذاری نشده است؛ صفحه را تازه‌سازی کنید.', true);
      updateAsrControls();
      return false;
    }
    try {
      var status = await api.getModelStatus();
      DATA.asrModelReady = !!(status && status.supported && status.installed);
      if (!status || !status.supported) setMicStatus(api.describeError(status && status.reason), true);
      else if (DATA.asrModelReady) setMicStatus('مدل Whisper فارسی آماده است؛ صوت با مدل محلی همین برنامه پردازش می‌شود و ارسال نمی‌شود.');
      else setMicStatus('برای اولین استفاده، مدل محلی Whisper (حدود ۵۷ MiB) را یک‌بار دریافت کنید؛ سپس می‌توانید آفلاین کار کنید.');
      if (DATA.tab === 'voice' && !DATA.voiceTurns.length) setVoiceStatus(DATA.asrModelReady ? 'مدل فارسی آماده است؛ برای شروع، میکروفون را فعال کنید.' : 'ابتدا مدل محلی فارسی را دریافت کنید؛ پس از آن گفتار کاملاً روی دستگاه پردازش می‌شود.');
      updateAsrControls();
      return DATA.asrModelReady;
    } catch (error) {
      DATA.asrModelReady = false;
      setMicStatus(localAsrError(error), true);
      updateAsrControls();
      return false;
    }
  }

  async function installLocalSpeech() {
    var api = localAsr();
    if (DATA.asrModelBusy) return false;
    if (!api || typeof api.downloadModel !== 'function') {
      setMicStatus('موتور تشخیص محلی بارگذاری نشده است؛ صفحه را تازه‌سازی کنید.', true);
      return false;
    }
    DATA.asrModelBusy = true;
    DATA.asrDownloadLabel = 'در حال آماده‌سازی مدل محلی…';
    setMicStatus('در حال بررسی مدل محلی فارسی…');
    updateAsrControls();
    try {
      await api.downloadModel({ onProgress: function (progress) {
        if (!progress) return;
        if (progress.phase === 'downloading') {
          var amount = progress.loaded ? (progress.loaded / 1048576).toFixed(1) + ' MiB' : '';
          DATA.asrDownloadLabel = progress.progress == null ? 'دریافت مدل محلی… ' + amount : 'دریافت مدل محلی… ' + Math.round(progress.progress) + '٪';
          setMicStatus(DATA.asrDownloadLabel + (amount ? ' (' + amount + ' دریافت شد)' : ''));
        } else if (progress.phase === 'loading') {
          DATA.asrDownloadLabel = 'بارگذاری مدل در حافظهٔ محلی…';
          setMicStatus(DATA.asrDownloadLabel);
        } else if (progress.phase === 'ready') {
          DATA.asrDownloadLabel = 'مدل فارسی آماده است ✓';
          setMicStatus('مدل Whisper فارسی آماده است؛ گفتار روی همین دستگاه پردازش می‌شود و ارسال نمی‌شود.');
        }
        updateAsrControls();
      }});
      DATA.asrModelReady = true;
      DATA.asrDownloadLabel = '';
      setMicStatus('مدل Whisper فارسی نصب و آماده شد؛ برای دفعات بعد آفلاین در حافظهٔ مرورگر می‌ماند.');
      if (DATA.tab === 'voice') setVoiceStatus('مدل فارسی آماده است؛ برای شروع، میکروفون را فعال کنید.');
      return true;
    } catch (error) {
      DATA.asrModelReady = false;
      setMicStatus(localAsrError(error), true);
      if (DATA.tab === 'voice') setVoiceStatus(DATA.micStatus);
      return false;
    } finally {
      DATA.asrModelBusy = false;
      updateAsrControls();
    }
  }

  function beginRecognition(mode, sessionToken) {
    if (DATA.pendingSpeech || DATA.listening) {
      if (mode === 'voice') setVoiceStatus('در حال شنیدن یا تبدیل گفتار هستم؛ برای پایان «پایان مکالمه» را بزنید.');
      else setMicStatus('در حال آماده‌سازی یا تبدیل گفتار محلی هستم.');
      return Promise.resolve(false);
    }
    if (DATA.recognition || DATA.recognitionStart) {
      setMicStatus('ابتدا نوبت گفتاری فعال را متوقف کنید.', true);
      return Promise.resolve(false);
    }
    var api = localAsr();
    if (!api || typeof api.startListening !== 'function') {
      setMicStatus('موتور تشخیص محلی بارگذاری نشده است؛ صفحه را تازه‌سازی کنید.', true);
      if (mode === 'voice') setVoiceStatus(DATA.micStatus);
      return Promise.resolve(false);
    }
    if (!DATA.asrModelReady) {
      setMicStatus('ابتدا دکمهٔ «دریافت مدل فارسی محلی» را بزنید؛ صوت به سرویس بیرونی ارسال نمی‌شود.', true);
      if (mode === 'voice') setVoiceStatus(DATA.micStatus);
      return Promise.resolve(false);
    }
    var textarea = el(mode === 'voice' ? 'ccVoiceInput' : 'ccCustomer');
    if (!textarea) {
      setMicStatus('فیلد متن در دسترس نیست؛ ابزار را دوباره باز کنید.', true);
      return Promise.resolve(false);
    }
    var requestToken = ++DATA.speechToken;
    DATA.pendingSpeech = true;
    DATA.listening = false;
    DATA.recognitionMode = mode;
    DATA.recognitionBase = mode === 'dictation' ? String(textarea.value || '').trim() : '';
    DATA.voiceTranscript = mode === 'voice' ? '' : DATA.voiceTranscript;
    setMicStatus('در حال آماده‌سازی میکروفون و مدل محلی…');
    if (mode === 'voice') setVoiceStatus('در حال آماده‌سازی میکروفون و مدل محلی…');
    updateAsrControls();

    function isCurrent() {
      return requestToken === DATA.speechToken && (mode !== 'voice' || (DATA.voiceActive && sessionToken === DATA.voiceSessionToken));
    }
    function resetSession() {
      DATA.recognition = null;
      DATA.recognitionStart = null;
      DATA.recognitionMode = null;
      DATA.pendingSpeech = false;
      DATA.listening = false;
      updateAsrControls();
    }
    function onStatus(status) {
      if (!isCurrent() || !status) return;
      if (status.phase === 'listening') {
        DATA.pendingSpeech = false;
        DATA.listening = true;
        setMicStatus('میکروفون فعال است؛ تشخیص Whisper فارسی روی همین دستگاه انجام می‌شود. پس از مکث، متن ساخته خواهد شد.');
        if (mode === 'voice') setVoiceStatus('در حال شنیدن نوبت گفتاری… پس از مکث، تبدیل محلی آغاز می‌شود.');
      } else if (status.phase === 'transcribing') {
        DATA.pendingSpeech = true;
        DATA.listening = false;
        var percent = Number.isFinite(status.progress) ? ' ' + Math.round(status.progress) + '٪' : '';
        setMicStatus('در حال تبدیل گفتار با مدل محلی فارسی…' + percent);
        if (mode === 'voice') setVoiceStatus('گفتار ثبت شد؛ مدل محلی در حال تبدیل آن به متن است…' + percent);
      } else if (status.phase === 'preparing' || status.phase === 'loading') {
        DATA.pendingSpeech = true;
        DATA.listening = false;
        setMicStatus(status.phase === 'loading' ? 'در حال بارگذاری مدل محلی روی دستگاه…' : 'در حال آماده‌سازی میکروفون…');
        if (mode === 'voice') setVoiceStatus(DATA.micStatus);
      }
      updateAsrControls();
    }
    function onTranscript(text) {
      if (!isCurrent()) return;
      var finalText = api.normalizeText ? api.normalizeText(text) : String(text || '').trim();
      resetSession();
      if (!finalText) {
        setMicStatus('گفتاری تشخیص داده نشد؛ دوباره تلاش کنید یا متن را دستی وارد کنید.', true);
        if (mode === 'voice') setVoiceStatus(DATA.micStatus);
        return;
      }
      if (mode === 'voice') {
        DATA.voiceTranscript = finalText;
        var voiceArea = el('ccVoiceInput'); if (voiceArea) voiceArea.value = finalText;
        setMicStatus('گفتار با مدل Whisper فارسی روی همین دستگاه به متن تبدیل شد؛ صوت ارسال یا ذخیره نشد.');
        if (DATA.voiceAutoReply) processVoiceTranscript(finalText, { speak: true });
        else {
          setVoiceStatus('متن آمادهٔ بازبینی است؛ اصلاح کنید و «تحلیل و ساخت پاسخ» را بزنید.');
          renderVoice();
        }
      } else {
        var area = el('ccCustomer');
        if (area) { area.value = [DATA.recognitionBase, finalText].filter(Boolean).join(' '); DATA.input = area.value; }
        invalidateAnalysis(true);
        setMicStatus('گفتار با مدل محلی فارسی ثبت شد؛ متن را بازبینی و سپس «تحلیل پاسخ» را بزنید.');
      }
      updateAsrControls();
    }
    function onError(error) {
      if (!isCurrent()) return;
      resetSession();
      setMicStatus(localAsrError(error), true);
      if (mode === 'voice') setVoiceStatus(DATA.micStatus + ' برای تلاش دوباره میکروفون را شروع کنید.');
    }

    var startPromise;
    try {
      startPromise = api.startListening({
        silenceMs: mode === 'voice' ? 1500 : 1800,
        maxDurationMs: mode === 'voice' ? 30000 : 45000,
        onStatus: onStatus,
        onTranscript: onTranscript,
        onError: onError
      });
    } catch (error) {
      resetSession();
      setMicStatus(localAsrError(error), true);
      if (mode === 'voice') setVoiceStatus(DATA.micStatus);
      return Promise.resolve(false);
    }
    DATA.recognitionStart = startPromise;
    return Promise.resolve(startPromise).then(function (session) {
      if (!isCurrent()) {
        if (session && typeof session.cancel === 'function') session.cancel();
        return false;
      }
      DATA.recognition = session;
      DATA.recognitionStart = null;
      DATA.pendingSpeech = false;
      DATA.listening = true;
      DATA.recognitionMode = mode;
      if (mode === 'voice') setVoiceStatus('در حال شنیدن نوبت گفتاری…');
      updateAsrControls();
      return true;
    }).catch(function (error) {
      if (!isCurrent()) return false;
      resetSession();
      setMicStatus(localAsrError(error), true);
      if (mode === 'voice') setVoiceStatus(DATA.micStatus + ' برای تلاش دوباره میکروفون را شروع کنید.');
      return false;
    });
  }

  function toggleDictation() {
    if (DATA.recognitionMode === 'dictation' && DATA.recognition && DATA.listening) {
      setMicStatus('در حال تبدیل گفتار محلی به متن…');
      DATA.pendingSpeech = true;
      DATA.listening = false;
      updateAsrControls();
      DATA.recognition.stop().catch(function () {});
      return;
    }
    if (DATA.recognition || DATA.recognitionStart) { setMicStatus('ابتدا مکالمهٔ صوتی فعال را متوقف کنید.', true); return; }
    return beginRecognition('dictation');
  }

  function processVoiceTranscript(text, options) {
    options = options || {};
    var raw = String(text == null ? '' : text).trim();
    if (!raw) { setVoiceStatus('متن کافی برای تحلیل نیست؛ گفتار را بازبینی کنید.'); return null; }
    var answer = analyze(raw, {
      intent: DATA.manualIntent,
      facts: { verified: DATA.verified, amount: DATA.amount, dueDate: DATA.dueDate, approvedOptions: DATA.approvedOptions }
    });
    if (!answer.ok) { setVoiceStatus('متن کافی برای تحلیل نیست.'); return null; }
    var turn = {
      text: raw, intent: answer.intent, intentLabel: answer.intentLabel,
      confidence: answer.confidence, tone: answer.tone, reply: answer.reply,
      nextSteps: answer.nextSteps.slice(), safeguards: answer.safeguards.slice(),
      factsUsed: answer.factsUsed, transcriptStored: false, trainingOnly: true
    };
    DATA.voiceTranscript = raw;
    DATA.voiceDraft = turn.reply;
    DATA.voiceTurns.push(turn);
    if (DATA.voiceTurns.length > 30) DATA.voiceTurns.shift();
    setVoiceStatus('تحلیل محلی انجام شد؛ پاسخ پیشنهادی آمادهٔ بازبینی است.');
    renderVoice();
    if (options.speak) speakVoiceDraft();
    return turn;
  }

  function submitVoiceTranscript() {
    var node = el('ccVoiceInput');
    if (node) DATA.voiceTranscript = node.value;
    return processVoiceTranscript(DATA.voiceTranscript, { speak: DATA.voiceAutoReply });
  }

  function setVoiceDraft(value) {
    DATA.voiceDraft = String(value == null ? '' : value);
    DATA.voiceSpeakStatus = '';
    var status = el('ccVoiceSpeakStatus'); if (status) status.textContent = '';
  }

  function scheduleVoiceListen(sessionToken) {
    clearTimeout(DATA.voiceTimer);
    setVoiceStatus('پاسخ خوانده شد؛ مکالمه برای شنیدن نوبت بعد آماده می‌شود…');
    DATA.voiceTimer = setTimeout(function () {
      DATA.voiceTimer = null;
      if (DATA.voiceActive && DATA.voiceAutoListen && sessionToken === DATA.voiceSessionToken) startVoiceConversation();
    }, 500);
  }

  async function startVoiceConversation() {
    if (DATA.recognitionMode === 'voice' && (DATA.recognition || DATA.recognitionStart || DATA.pendingSpeech || DATA.listening)) { setVoiceStatus('در حال شنیدن یا تبدیل گفتار هستم؛ برای توقف «پایان مکالمه» را بزنید.'); return false; }
    var wasActive = DATA.voiceActive;
    if (!wasActive) {
      DATA.voiceActive = true;
      DATA.voiceSessionToken += 1;
      DATA.voiceSpeakStatus = '';
    }
    setVoiceStatus('در حال آماده‌سازی میکروفون؛ ابتدا تشخیص محلی فارسی بررسی می‌شود…');
    var session = DATA.voiceSessionToken;
    var started = await beginRecognition('voice', session);
    if (session !== DATA.voiceSessionToken) return false;
    if (!started && !wasActive) {
      DATA.voiceActive = false;
      DATA.voiceSessionToken += 1;
      if (/آماده‌سازی|آماده سازی|بررسی پشتیبانی/.test(DATA.voiceStatus)) setVoiceStatus('مکالمه شروع نشد؛ میکروفون یا پشتیبانی گفتار را بررسی کنید.');
    }
    if (DATA.tab === 'voice') renderVoice();
    return started;
  }

  function stopVoiceConversation() {
    DATA.voiceActive = false;
    DATA.voiceSessionToken += 1;
    clearTimeout(DATA.voiceTimer); DATA.voiceTimer = null;
    stopRecognition(true);
    stopSpeech();
    setVoiceStatus('مکالمه متوقف شد؛ متن‌ها فقط تا وقتی این ابزار باز است در حافظهٔ صفحه می‌مانند.');
    if (DATA.tab === 'voice') renderVoice();
  }

  function clearVoiceConversation() {
    stopVoiceConversation();
    DATA.voiceTurns = [];
    DATA.voiceTranscript = '';
    DATA.voiceDraft = '';
    DATA.voiceSpeakStatus = '';
    DATA.voiceAutoReply = true;
    DATA.voiceAutoListen = true;
    setVoiceStatus('تاریخچهٔ گفتگوی صوتی از حافظهٔ همین صفحه پاک شد.');
    if (DATA.tab === 'voice') renderVoice();
  }

  function stopRecognition(abort) {
    DATA.speechToken += 1;
    DATA.pendingSpeech = false;
    var session = DATA.recognition;
    var starting = DATA.recognitionStart;
    DATA.recognition = null; DATA.recognitionStart = null; DATA.recognitionMode = null; DATA.listening = false;
    if (starting && typeof starting.cancel === 'function') { try { starting.cancel(); } catch (e) {} }
    if (session) {
      try {
        var action = abort === false ? session.stop() : session.cancel();
        if (action && typeof action.catch === 'function') action.catch(function () {});
      } catch (e) {}
    }
    updateAsrControls();
  }

  function resetVoiceData() {
    DATA.voiceTurns = [];
    DATA.voiceTranscript = '';
    DATA.voiceDraft = '';
    DATA.voiceAutoReply = true;
    DATA.voiceAutoListen = true;
    DATA.voiceSpeakStatus = '';
  }

  function cleanup() {
    DATA.voiceActive = false;
    DATA.voiceSessionToken += 1;
    clearTimeout(DATA.voiceTimer); DATA.voiceTimer = null;
    stopRecognition(true);
    stopSpeech();
    resetVoiceData();
    DATA.input = ''; DATA.manualIntent = 'auto'; DATA.verified = false;
    DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = '';
    DATA.reply = ''; DATA.analysis = null; DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    DATA.voiceStatus = 'مکالمه متوقف شد؛ داده‌های موقت این ابزار پاک شدند.';
    if (el('ccPanel')) renderPanel();
  }

  function clear() {
    DATA.voiceActive = false;
    DATA.voiceSessionToken += 1;
    clearTimeout(DATA.voiceTimer); DATA.voiceTimer = null;
    stopRecognition(true);
    stopSpeech();
    resetVoiceData();
    DATA.input = ''; DATA.manualIntent = 'auto'; DATA.verified = false;
    DATA.amount = ''; DATA.dueDate = ''; DATA.approvedOptions = '';
    DATA.reply = ''; DATA.analysis = null;
    DATA.traineeDraft = ''; DATA.trainingFeedback = null;
    renderCoach();
  }

  function setFieldValue(key, value) {
    if (!Object.prototype.hasOwnProperty.call(DATA, key)) return;
    DATA[key] = value;
  }

  function setTab(tab) {
    if (['portfolio', 'coach', 'voice', 'course', 'glossary'].indexOf(tab) < 0) return;
    if (tab === DATA.tab) return;
    if (DATA.tab === 'voice') stopVoiceConversation();
    else if (tab !== 'coach') stopRecognition(true);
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
      if (!root.document.hidden) return;
      if (DATA.voiceActive || DATA.recognitionMode === 'voice') stopVoiceConversation();
      else stopRecognition(true);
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
    refreshAsrModelStatus: refreshAsrModelStatus,
    startVoiceConversation: startVoiceConversation,
    stopVoiceConversation: stopVoiceConversation,
    submitVoiceTranscript: submitVoiceTranscript,
    speakVoiceDraft: speakVoiceDraft,
    clearVoiceConversation: clearVoiceConversation,
    setVoiceDraft: setVoiceDraft,
    cleanup: cleanup,
    filterGlossary: filterGlossary,
    caseStatuses: CASE_STATUSES,
    makePortfolioCase: makePortfolioCase,
    analyzePortfolio: analyzePortfolio,
    caseRecommendation: caseRecommendation,
    importPortfolioCsv: importPortfolioCsv,
    exportPortfolioCsv: exportPortfolioCsv,
    setPortfolioField: setPortfolioField,
    savePortfolioCase: savePortfolioCase,
    editPortfolioCase: editPortfolioCase,
    cancelPortfolioEdit: cancelPortfolioEdit,
    removePortfolioCase: removePortfolioCase,
    searchPortfolio: searchPortfolio,
    filterPortfolio: filterPortfolio,
    downloadPortfolioTemplate: downloadPortfolioTemplate,
    downloadPortfolio: downloadPortfolio,
    showPortfolioDemo: showPortfolioDemo,
    clearPortfolio: clearPortfolio,
    importPortfolioFile: importPortfolioFile
  };
});
