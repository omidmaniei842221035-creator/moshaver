/* ============================================================================
 * NeuralTTS — صدای عصبی آفلاین فارسی
 * Piper VITS (int8) + ONNX Runtime Web (WASM) + uccharan (واژه‌نگار)
 * همهٔ فایل‌ها از داخل پوشهٔ برنامه بارگذاری می‌شوند؛ هیچ ارتباطی با اینترنت نیست.
 * مدل‌ها درون Web Worker اجرا می‌شوند تا رابط کاربری هنگام تولید صدا قفل نشود.
 * ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document;
  var BASE = (function () {
    try { var s = doc.currentScript && doc.currentScript.src; if (s) return s.replace(/[^/]*$/, ''); } catch (e) {}
    return 'lib/tts/';
  })();
  var VDIR = BASE.replace(/lib\/tts\/$/, 'voices/');

  /* فهرست پیش‌فرض صداها؛ با voices/manifest.js قابل گسترش است */
  /* noiseScale/noiseW: مقادیر بهینه‌شده با سنجش کیفیت (DNSMOS) برای هر صدا */
  var VOICES = [
    { id: 'amir', name: 'امیر', gender: 'm', title: 'امیر — مرد، صدای رسمی و گرم', file: 'voice-amir.js', noiseScale: 0.5, noiseW: 0.45, paceScale: 0.92 },
    { id: 'mana', name: 'مانا', gender: 'f', title: 'مانا — زن، صدای لطیف و صمیمی', file: 'voice-mana.js', noiseScale: 0.3, noiseW: 0.4, paceScale: 0.98 }
  ];
  var S = {
    state: 'idle', error: null, progress: 0, step: '', worker: false, ort: null, ucc: null,
    sessions: {}, pending: {}, voicePromises: {}, cfgs: {}, loaded: {}, listeners: [], stats: {}, reqId: 0, voicesDef: {}
  };
  var runtimePromise = null, worker = null, ortUrl = null, wasmUrl = null, mainOrtPromise = null;
  var WASM_LEN = 10551547;      /* اندازهٔ دقیق هستهٔ WebAssembly (ort-wasm-simd.wasm) */
  var wasmBytes = null;         /* بایت‌های هسته در حافظه؛ موتور اجرای مدل آن را از همین‌جا می‌گیرد */
  var workerHasWasm = false;
  /* روی http/https همه‌چیز از فایل‌های واقعیِ هم‌مبدأ خوانده می‌شود (بدون Blob و بدون fetch با نشانی data:) تا
     محدودیت‌های مرورگرهای قدیمی و سیاست‌های امنیتی (CSP) مانع اجرای صدا نشوند.
     در حالت file:// (باز کردن مستقیم فایل) واکشی فایل محلی مجاز نیست؛ پس همان مسیر قبلی (Blob) به کار می‌رود. */
  var IS_HTTP = /^https?:$/.test((root.location && root.location.protocol) || '');
  var ORT_FILE = BASE + 'ort.min.js', WORKER_FILE = BASE + 'tts-worker.js', WASM_FILE = BASE + 'ort-wasm-simd.wasm';
  function absUrl(p) { try { return new URL(p, root.location.href).href; } catch (e) { return p; } }
  /* آیا مرورگر از WebAssembly SIMD پشتیبانی می‌کند؟ (هستهٔ اجرای مدل به آن نیاز دارد) */
  function simdOK() {
    try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); }
    catch (e) { return false; }
  }
  function setupOrt(ort, wasm) {
    ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': wasm, 'ort-wasm-simd-threaded.wasm': wasm, 'ort-wasm.wasm': wasm, 'ort-wasm-threaded.wasm': wasm };
    ort.env.wasm.numThreads = 1; ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
    return ort;
  }

  function emit() { S.listeners.forEach(function (f) { try { f(S); } catch (e) {} }); }
  function setStep(step, p) { S.step = step; S.progress = p; emit(); }
  function errMsg(e) {
    var m = e && e.message;
    return (typeof m === 'string' && m) ? m : (typeof e === 'number' ? 'خطای داخلی موتور صدا' : String(e || 'خطای نامشخص'));
  }

  function loadScript(src, drop, timeoutMs) {
    return new Promise(function (res, rej) {
      if (S.loaded[src]) return res();
      var s = doc.createElement('script'), tm = null, fin = false;
      var done = function (ok, err) {
        if (fin) return; fin = true;
        if (tm) clearTimeout(tm);
        s.onload = s.onerror = null;
        if (drop || !ok) { try { s.remove(); } catch (e) {} }
        if (ok) { S.loaded[src] = 1; res(); } else rej(err);
      };
      s.onload = function () { done(true); };
      s.onerror = function () { done(false, new Error('بارگذاری فایل ناموفق بود: ' + src.replace(/^.*\//, ''))); };
      s.src = src; s.async = true;
      (doc.head || doc.documentElement).appendChild(s);
      /* اگر ارتباط در میانهٔ دریافت متوقف بماند، بدون مهلت هیچ خطایی برنمی‌گردد و بارگذاری تا ابد معطل می‌ماند */
      tm = setTimeout(function () { done(false, new Error('بارگذاری فایل بیش از حد طول کشید: ' + src.replace(/^.*\//, ''))); }, timeoutMs || 150000);
    });
  }
  /* رمزگشایی base64: با تابع درونی مرورگرهای جدید، وگرنه با atob.
     عمداً از fetch با نشانی data: استفاده نمی‌شود: در مرورگرهای قدیمی‌تر برای رشته‌های بزرگ خطای «Failed to fetch» می‌دهد
     و اگر سیاست امنیتی صفحه (CSP) آن را مسدود کند نیز شکست می‌خورد. */
  function b64bytes(b64) {
    if (root.Uint8Array && root.Uint8Array.fromBase64) { try { return Promise.resolve(root.Uint8Array.fromBase64(b64)); } catch (e) {} }
    return Promise.resolve().then(function () {
      var bin = atob(b64), n = bin.length, u = new Uint8Array(n);
      for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
      return u;
    });
  }
  /* حذف یک فایل از حافظهٔ نهان مرورگر (تا در تلاش دوباره، از شبکه دریافت شود نه از نسخهٔ خرابِ ذخیره‌شده) */
  function uncache(src) {
    try {
      if (!root.caches || !root.caches.keys || !root.location) return Promise.resolve();
      var url = new URL(src, root.location.href).href;
      return root.caches.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { return root.caches.open(k).then(function (c) { return c.delete(url); }); }));
      }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  function blobUrl(bytes, type) { return URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' })); }

  /* ---- دریافت هستهٔ WebAssembly ----
     منبع نخست، تکه‌های base64 هستند که با تگ اسکریپت بارگذاری می‌شوند: همان روشی که خودِ صفحه با آن باز می‌شود و به fetch وابسته نیست
     (پس خطای شبکه، پراکسی یا پر شدن حافظهٔ نهان مرورگر نمی‌تواند مانع شود). اگر تکه‌ها در دسترس نبودند، فایل .wasm با fetch،
     اعتبارسنجی اندازه و تلاش دوباره دریافت می‌شود. در هر دو حالت بایت‌های هسته مستقیماً به موتور اجرای مدل داده می‌شود. */
  function wasmFromParts() {
    return loadScript(BASE + 'ort-wasm.js').then(function () {
      var d = root.TTS_ORT_WASM; if (!d) throw new Error('هستهٔ WebAssembly یافت نشد');
      root.TTS_ORT_WASM = null;
      var p = typeof d === 'string' ? b64bytes(d) : loadParts(BASE, 'ort-wasm', d.parts, function (got, n) { setStep('بارگذاری هستهٔ WebAssembly (تکهٔ ' + got + ' از ' + n + ')…', 0.14 + 0.14 * got / n); }, d.lens);
      return p.then(function (wb) { if (d.len && wb.length !== d.len) throw new Error('هستهٔ WebAssembly ناقص دریافت شد'); return wb; });
    });
  }
  function wasmFromNet() {
    if (typeof root.fetch !== 'function') return Promise.reject(new Error('fetch در این مرورگر در دسترس نیست'));
    var attempt = function (n) {
      var url = absUrl(WASM_FILE) + (n ? '?r=' + Date.now() : '');
      var ctl = typeof AbortController === 'function' ? new AbortController() : null, tm = null, opt = { credentials: 'same-origin' };
      if (ctl) { opt.signal = ctl.signal; tm = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 20000); }
      var clear = function () { if (tm) { clearTimeout(tm); tm = null; } };
      return root.fetch(url, opt).then(function (r) {
        if (!r || !r.ok) throw new Error('پاسخ نامعتبر سرور (' + (r ? r.status : 'بدون پاسخ') + ')');
        return r.arrayBuffer();
      }).then(function (b) {
        var u = new Uint8Array(b);
        if (u.length !== WASM_LEN) throw new Error('هستهٔ WebAssembly ناقص دریافت شد (' + u.length + ' بایت)');
        return u;
      }).then(function (u) { clear(); return u; }, function (e) {
        clear();
        if (n >= 2) throw e;
        return new Promise(function (r) { setTimeout(r, 500); }).then(function () { return attempt(n + 1); });
      });
    };
    return attempt(0);
  }
  function loadWasmBytes() {
    if (wasmBytes) return Promise.resolve(wasmBytes);
    return wasmFromParts().catch(function (e1) {
      return wasmFromNet().catch(function (e2) {
        throw new Error('دریافت هستهٔ WebAssembly ناموفق بود (' + errMsg(e1) + ' | ' + errMsg(e2) + ')');
      });
    }).then(function (u) { wasmBytes = u; return u; });
  }
  /* موتور اجرای مدل هستهٔ WebAssembly را با fetch می‌خواهد. این تابع کاری می‌کند که همان بایت‌های درون حافظه را بگیرد
     و هیچ درخواستی به شبکه فرستاده نشود؛ پس خطای «Failed to fetch» دیگر نمی‌تواند صدای عصبی را از کار بیندازد. */
  function wasmResponse() {
    return Promise.resolve(new Response(wasmBytes, { status: 200, headers: { 'Content-Type': 'application/wasm' } }));
  }
  function patchFetch(scope) {
    try {
      if (!scope || scope.__ttsFetch || typeof scope.fetch !== 'function') return;
      var real = scope.fetch.bind(scope);
      scope.__ttsFetch = real;
      scope.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && input.url) || String(input);
        if (wasmBytes && (url === wasmUrl || /ort-wasm[^/]*\.wasm(\?|$)/.test(url))) return wasmResponse();
        return real(input, init);
      };
    } catch (e) {}
  }

  /* ---- بارگذاری فایل‌های حجیم به‌صورت تکه‌های کوچک‌تر ----
     هر تکه یک فایل جاوااسکریپت کوچک است که TTS_PART را صدا می‌زند. تکه‌ها هم‌زمان (حداکثر ۳ تا) بارگذاری می‌شوند،
     در صورت خطای شبکه دوباره تلاش می‌شود و در پایان اندازهٔ داده با مقدار مورد انتظار سنجیده می‌شود. */
  var PART_STORE = {};
  root.TTS_PART = function (id, i, b64) { var st = PART_STORE[id]; if (st) st[i] = b64; };
  function loadParts(dir, id, count, onProgress, lens) {
    var store = PART_STORE[id] = new Array(count), got = 0, next = 0;
    function one(i) {
      var src = dir + id + '-' + i + '.js';
      var attempt = function (n) {
        delete S.loaded[src];
        var load = function () {
          return loadScript(src, true, 60000).then(function () {
            /* تکه باید دقیقاً به‌اندازهٔ مورد انتظار باشد؛ دریافت ناقص یا پاسخ نامعتبر (مثلاً صفحهٔ خطا) پذیرفته نمی‌شود */
            if (typeof store[i] !== 'string') throw new Error('تکهٔ ' + (i + 1) + ' از ' + count + ' فایل «' + id + '» دریافت نشد');
            if (lens && lens[i] && store[i].length !== lens[i]) { store[i] = null; throw new Error('تکهٔ ' + (i + 1) + ' از ' + count + ' فایل «' + id + '» ناقص دریافت شد'); }
          });
        };
        /* در تلاش دوم به بعد، نسخهٔ ذخیره‌شده کنار گذاشته می‌شود تا فایل از نو از شبکه دریافت شود */
        return (n ? uncache(src) : Promise.resolve()).then(load).catch(function (e) {
          if (n >= 2) throw e;
          return new Promise(function (r) { setTimeout(r, 400); }).then(function () { return attempt(n + 1); });
        });
      };
      return attempt(0).then(function () { got++; if (onProgress) onProgress(got, count); });
    }
    function pump() { var i = next++; return i < count ? one(i).then(pump) : null; }
    return Promise.all([pump(), pump(), pump()]).then(function () {
      var jobs = [], k;
      for (k = 0; k < count; k++) { jobs.push(b64bytes(store[k])); store[k] = null; }
      return Promise.all(jobs);
    }).then(function (arr) {
      var n = 0, o = 0, out, k;
      for (k = 0; k < arr.length; k++) n += arr[k].length;
      out = new Uint8Array(n);
      for (k = 0; k < arr.length; k++) { out.set(arr[k], o); o += arr[k].length; }
      PART_STORE[id] = null;
      return out;
    });
  }

  /* ---- اجرای مدل درون Web Worker ---- */
  function startWorker() {
    if (worker) return worker;
    var url;
    if (IS_HTTP) url = WORKER_FILE;   /* فایل واقعیِ هم‌مبدأ */
    else {
      var src = root.TTS_WORKER_MAIN;
      if (typeof src !== 'function') throw new Error('فایل رشتهٔ پردازش صدا یافت نشد');
      url = URL.createObjectURL(new Blob(['(' + src.toString() + ')()'], { type: 'text/javascript' }));
    }
    worker = new Worker(url);
    worker.onmessage = function (e) {
      var m = e.data, p;
      if (m.type === 'ready') { p = S.pending['v:' + m.voice]; if (p) { delete S.pending['v:' + m.voice]; p.res(); } }
      else if (m.type === 'audio') { p = S.pending[m.id]; if (p) { delete S.pending[m.id]; p.res({ data: m.data, ms: m.ms }); } }
      else if (m.type === 'error') {
        p = S.pending[m.voice ? 'v:' + m.voice : m.id];
        if (p) { delete S.pending[m.voice ? 'v:' + m.voice : m.id]; p.rej(new Error(m.message)); }
      }
    };
    worker.onerror = function () {
      /* رشتهٔ پردازش از کار افتاد: همه‌چیز را به حالت نخست برگردان تا تلاش بعدی روی رشتهٔ اصلی انجام شود */
      S.worker = false; worker = null; workerHasWasm = false; S.sessions = {}; S.voicePromises = {};
      VOICES.forEach(function (v) { var d = (root.TTS_VOICES || {})[v.id]; if (d) d.b64 = null; delete S.loaded[VDIR + v.file]; });
      Object.keys(S.pending).forEach(function (id) { var p = S.pending[id]; delete S.pending[id]; p.rej(new Error('رشتهٔ پردازش صدا متوقف شد')); });
    };
    S.worker = true;
    return worker;
  }
  /* مسیر جایگزین: اجرای مدل روی رشتهٔ اصلی (اگر ساخت Worker ممکن نبود) */
  function mainOrt() {
    if (mainOrtPromise) return mainOrtPromise;
    mainOrtPromise = Promise.resolve().then(function () {
      var ort = root.ort; if (!ort) throw new Error('موتور اجرای مدل بارگذاری نشد');
      patchFetch(root);
      S.ort = setupOrt(ort, wasmUrl); return S.ort;
    });
    return mainOrtPromise;
  }
  function runModel(voice, ids, scales) {
    if (S.worker && worker) {
      var id = ++S.reqId;
      return new Promise(function (res, rej) { S.pending[id] = { res: res, rej: rej }; worker.postMessage({ type: 'synth', id: id, voice: voice, ids: ids, scales: scales }); });
    }
    return Promise.resolve().then(function () {
      var ort = S.ort, n = ids.length, big = new BigInt64Array(n), i, t0 = Date.now();
      for (i = 0; i < n; i++) big[i] = BigInt(ids[i]);
      return S.sessions[voice].run({
        input: new ort.Tensor('int64', big, [1, n]),
        input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(n)]), [1]),
        scales: new ort.Tensor('float32', new Float32Array(scales), [3])
      }).then(function (res) { return { data: res.output.data, ms: Date.now() - t0 }; });
    });
  }

  /* ---- راه‌اندازی موتور ---- */
  function initRuntime() {
    if (runtimePromise) return runtimePromise;
    S.state = 'loading'; S.error = null; emit();
    var t0 = Date.now();
    runtimePromise = (function () {
      setStep('بارگذاری موتور اجرای مدل…', 0.06);
      return loadScript(VDIR + 'manifest.js').catch(function () { /* فهرست اختیاری است */ }).then(function () {
        var list = root.TTS_VOICE_LIST;
        if (list && list.length) VOICES = list.map(function (v) { return { id: v.id, name: v.name, gender: v.gender || 'm', title: v.title || v.name, file: v.file || ('voice-' + v.id + '.js'), noiseScale: v.noiseScale, noiseW: v.noiseW, paceScale: v.paceScale }; });
        /* موتور اجرای مدل (ONNX Runtime) یک فایل واقعی است و با تگ اسکریپت بارگذاری می‌شود */
        return loadScript(ORT_FILE, true);
      }).then(function () {
        if (!root.ort) throw new Error('فایل موتور اجرای مدل یافت نشد');
        if (!simdOK()) throw new Error('مرورگر شما از WebAssembly SIMD پشتیبانی نمی‌کند؛ صدای عصبی روی این مرورگر کار نمی‌کند');
        setStep('بارگذاری هستهٔ WebAssembly…', 0.14);
        return loadWasmBytes();
      }).then(function () {
        /* موتور اجرای مدل نشانی file:// را با fetch نمی‌خواند (به‌جای آن XHR به کار می‌برد که روی فایل محلی خطا می‌دهد)؛
           پس در حالت file:// نشانی Blob به آن داده می‌شود. در هر دو حالت fetch درون برنامه رهگیری شده و بایت‌های درون حافظه
           برگردانده می‌شود، یعنی هیچ درخواستی به شبکه فرستاده نمی‌شود. */
        wasmUrl = IS_HTTP ? absUrl(WASM_FILE) : blobUrl(wasmBytes, 'application/wasm');
        patchFetch(root);
        setStep('بارگذاری واژه‌نگار (تبدیل متن به آوا)…', 0.3);
        return loadScript(BASE + 'uccharan.js');
      }).then(function () {
        S.ucc = root.Uccharan; if (!S.ucc) throw new Error('واژه‌نگار بارگذاری نشد');
        return loadScript(BASE + 'uccharan-wasm.js', true).then(function () { return b64bytes(root.TTS_UCC_WASM); });
      }).then(function (wb) {
        root.TTS_UCC_WASM = null;
        return S.ucc.init({ wasm: wb }).then(function () { return loadScript(BASE + 'fa-ucd.js', true); });
      }).then(function () {
        return b64bytes(root.TTS_FA_UCD).then(function (b) { root.TTS_FA_UCD = null; return S.ucc.loadLanguage('fa', b); });
      }).then(function () {
        /* در حالت file:// کد موتور و رشتهٔ پردازش از فایل‌های همراه خوانده و در Blob قرار می‌گیرند */
        if (IS_HTTP) return null;
        return loadScript(BASE + 'ort-embed.js', true).then(function () {
          var js = root.TTS_ORT_JS; if (!js) throw new Error('فایل موتور اجرای مدل یافت نشد');
          root.TTS_ORT_JS = null; ortUrl = blobUrl(js, 'text/javascript');
          return loadScript(WORKER_FILE, true);
        });
      }).then(function () {
        try { startWorker(); } catch (e) { S.worker = false; }
        S.stats.runtimeMs = Date.now() - t0;
        S.state = 'ready'; setStep('موتور صدا آماده است', 0.4);
      }).catch(function (e) { S.state = 'error'; S.error = errMsg(e); emit(); throw e; });
    })();
    return runtimePromise;
  }

  function ensureVoice(id) {
    var v = VOICES.filter(function (x) { return x.id === id; })[0] || VOICES[0];
    id = v.id;
    if (S.voicePromises[id]) return S.voicePromises[id];
    var t0 = Date.now();
    var pr = initRuntime().then(function () {
      S.state = 'ready'; S.error = null;
      setStep('بارگذاری صدای «' + v.name + '»…', 0.55);
      return loadScript(VDIR + v.file);
    }).then(function () {
      var d = (root.TTS_VOICES || {})[id]; if (!d || (!d.b64 && !d.parts)) throw new Error('فایل صدای «' + v.name + '» یافت نشد');
      S.cfgs[id] = d.cfg; S.voicesDef[id] = { noiseScale: v.noiseScale, noiseW: v.noiseW, paceScale: v.paceScale };
      var p;
      if (d.b64) { var b = d.b64; d.b64 = null; p = b64bytes(b); }
      else p = loadParts(VDIR, id, d.parts, function (got, n) { setStep('بارگذاری صدای «' + v.name + '» (تکهٔ ' + got + ' از ' + n + ')…', 0.55 + 0.18 * got / n); }, d.lens);
      return p.then(function (mb) { if (d.len && mb.length !== d.len) throw new Error('فایل صدای «' + v.name + '» ناقص دریافت شد'); return mb; });
    }).then(function (mb) {
      function onMain() {
        return mainOrt().then(function (ort) {
          return ort.InferenceSession.create(mb, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        }).then(function (sess) { S.sessions[id] = sess; return id; });
      }
      if (S.worker && worker) {
        /* مدل روی رشتهٔ پردازش ساخته می‌شود؛ یک کپی روی رشتهٔ اصلی می‌ماند تا در صورت شکست، همان‌جا ادامه دهیم */
        return new Promise(function (res, rej) {
          S.pending['v:' + id] = { res: function () { S.sessions[id] = true; res(id); }, rej: rej };
          worker.postMessage({ type: 'init', voice: id, ortJs: IS_HTTP ? absUrl(ORT_FILE) : ortUrl, wasm: workerHasWasm ? null : wasmBytes, wasmUrl: wasmUrl, model: mb });
          workerHasWasm = true;
        }).catch(function () { S.worker = false; worker = null; workerHasWasm = false; return onMain(); });
      }
      return onMain();
    }).then(function (r) {
      var dv = (root.TTS_VOICES || {})[id]; if (dv) dv.b64 = null;
      S.stats['voice_' + id] = Date.now() - t0;
      setStep('صدای «' + v.name + '» آماده است', 1);
      return r;
    }).catch(function (e) {
      delete S.voicePromises[id];   /* تا در صورت رفع مشکل شبکه، تلاش دوباره ممکن باشد */
      S.state = 'error'; S.error = errMsg(e); emit(); throw e;
    });
    S.voicePromises[id] = pr;
    return pr;
  }

  /* ---- نرمال‌سازی متن برای خوانش ---- */
  var AR = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ؤ': 'و', 'إ': 'ا', 'أ': 'ا', 'ة': 'ه', 'ۀ': 'ه' };
  /* حروف لاتین: واژه‌نگار برای متن لاتین به داده‌های زبان انگلیسی نیاز دارد که در این برنامه بارگذاری نمی‌شود؛
     پس نشانی‌های اینترنتی و ایمیل حذف، سرواژه‌های پرکاربرد به تلفظ فارسی تبدیل و بقیه حرف‌به‌حرف خوانده می‌شوند. */
  var LATIN_WORDS = {
    pdf: 'پی‌دی‌اف', sms: 'اس‌ام‌اس', mms: 'ام‌ام‌اس', iban: 'آی‌بان', atm: 'ای‌تی‌ام', pin: 'پین', cvv: 'سی‌وی‌وی', cvv2: 'سی‌وی‌وی دو',
    otp: 'اوتی‌پی', url: 'یوآرال', id: 'آی‌دی', vip: 'وی‌آی‌پی', gps: 'جی‌پی‌اس', excel: 'اکسل', word: 'ورد', email: 'ایمیل', online: 'آنلاین',
    offline: 'آفلاین', internet: 'اینترنت', bank: 'بانک', swift: 'سوئیفت', bic: 'بیک', visa: 'ویزا', mastercard: 'مسترکارت', shetab: 'شتاب',
    satna: 'ساتنا', ach: 'ای‌سی‌اچ', rtgs: 'آر‌تی‌جی‌اس', cbi: 'سی‌بی‌آی', kyc: 'کی‌وای‌سی', npl: 'ان‌پی‌ال', ltv: 'ال‌تی‌وی', dscr: 'دی‌اس‌سی‌آر',
    wifi: 'وای‌فای', usb: 'یواس‌بی', pc: 'پی‌سی', cpu: 'سی‌پی‌یو', ai: 'هوش مصنوعی', it: 'آی‌تی', hr: 'منابع انسانی', pr: 'روابط عمومی',
    qa: 'کنترل کیفیت', ok: 'اوکی', bmi: 'بی‌ام‌آی', b2b: 'بی‌تو‌بی', b2c: 'بی‌تو‌سی', crm: 'سی‌آرام', erp: 'ای‌آر‌پی', pos: 'پوز',
    psp: 'پی‌اس‌پی', ipg: 'آی‌پی‌جی', mdm: 'ام‌دی‌ام', sms2: 'اس‌ام‌اس', ivr: 'آی‌وی‌آر', cbs: 'سی‌بی‌اس', core: 'کور', app: 'اپ', web: 'وب',
    site: 'سایت', software: 'نرم‌افزار', hardware: 'سخت‌افزار', system: 'سیستم', service: 'سرویس', customer: 'مشتری', loan: 'وام', credit: 'اعتبار',
    card: 'کارت', account: 'حساب', transfer: 'انتقال', payment: 'پرداخت', receipt: 'رسید', report: 'گزارش', file: 'فایل', form: 'فرم', code: 'کد',
    number: 'شماره', date: 'تاریخ', time: 'زمان', manager: 'مدیر', branch: 'شعبه', office: 'اداره', center: 'مرکز', total: 'جمع', tax: 'مالیات',
    net: 'خالص', gross: 'ناخالص', income: 'درآمد', profit: 'سود', loss: 'زیان', risk: 'ریسک', rate: 'نرخ', score: 'امتیاز', test: 'آزمون', demo: 'دمو',
    info: 'اطلاعات', support: 'پشتیبانی', login: 'ورود', logout: 'خروج', user: 'کاربر', password: 'گذرواژه', username: 'نام کاربری', mobile: 'موبایل',
    phone: 'تلفن', tel: 'تلفن', fax: 'فکس', address: 'نشانی', city: 'شهر', country: 'کشور', iran: 'ایران', tehran: 'تهران', shahr: 'شهر',
    english: 'انگلیسی', persian: 'فارسی', farsi: 'فارسی', google: 'گوگل', chrome: 'کروم', firefox: 'فایرفاکس', safari: 'سافاری', edge: 'اج',
    windows: 'ویندوز', android: 'اندروید', ios: 'آی‌اواس', iphone: 'آیفون', telegram: 'تلگرام', whatsapp: 'واتساپ', instagram: 'اینستاگرام',
    linkedin: 'لینکدین', twitter: 'توییتر', facebook: 'فیسبوک', youtube: 'یوتیوب', wikipedia: 'ویکی‌پدیا', openai: 'اوپن‌ای‌آی', chatgpt: 'چت‌جی‌پی‌تی'
  };
  var LATIN_LETTERS = { a: 'ای', b: 'بی', c: 'سی', d: 'دی', e: 'ای', f: 'اف', g: 'جی', h: 'اچ', i: 'آی', j: 'جی', k: 'کی', l: 'ال', m: 'ام', n: 'ان', o: 'او', p: 'پی', q: 'کیو', r: 'آر', s: 'اس', t: 'تی', u: 'یو', v: 'وی', w: 'دبلیو', x: 'ایکس', y: 'وای', z: 'زد' };
  var TRANSLIT = [['sh', 'ش'], ['ch', 'چ'], ['kh', 'خ'], ['gh', 'غ'], ['zh', 'ژ'], ['th', 'ت'], ['ph', 'ف'], ['ee', 'ای'], ['oo', 'او'], ['ou', 'او'], ['ai', 'ای'], ['ea', 'ای'], ['au', 'او'], ['a', 'ا'], ['b', 'ب'], ['c', 'ک'], ['d', 'د'], ['e', 'ا'], ['f', 'ف'], ['g', 'گ'], ['h', 'ه'], ['i', 'ای'], ['j', 'ج'], ['k', 'ک'], ['l', 'ل'], ['m', 'م'], ['n', 'ن'], ['o', 'او'], ['p', 'پ'], ['q', 'ک'], ['r', 'ر'], ['s', 'س'], ['t', 'ت'], ['u', 'یو'], ['v', 'و'], ['w', 'و'], ['x', 'کس'], ['y', 'ی'], ['z', 'ز']];
  function translit(w) { var out = '', i = 0; while (i < w.length) { var hit = null; for (var k = 0; k < TRANSLIT.length; k++) if (w.substr(i, TRANSLIT[k][0].length) === TRANSLIT[k][0]) { hit = TRANSLIT[k]; break; } if (hit) { out += hit[1]; i += hit[0].length; } else i++; } return out; }
  function latinToFa(t) {
    return t.replace(/[A-Za-z][A-Za-z0-9._+\-]*/g, function (w) {
      var low = w.toLowerCase().replace(/[._+\-]+$/, '');
      if (LATIN_WORDS[low]) return LATIN_WORDS[low];
      if (/^[a-z]{1,6}$/.test(low) && w === w.toUpperCase()) return low.split('').map(function (c) { return LATIN_LETTERS[c]; }).join(' ');
      if (/^[a-z]{1,14}$/.test(low)) return translit(low);
      return '';
    });
  }
  function digitsApart(m, pre, num) { return pre + num.split('').join(' '); }
  function cleanText(t) {
    return String(t == null ? '' : t)
      .replace(/[يىكؤإأةۀ]/g, function (c) { return AR[c] || c; })
      .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{2028}\u{2029}]/gu, ' ')
      .replace(/[«»"“”„]/g, ' ')
      .replace(/[‏‎‪-‮]/g, '')
      .replace(/[●▪◆■□▲△▼▽★☆✓✔✗✘×÷±≈≠≤≥∞∑∏√∆∂∇∈∉⊂⊃∪∩]/g, ' ')
      .replace(/https?:\/\/\S+|www\.\S+|[\w.+-]+@[\w-]+\.[\w.-]+/gi, ' ')
      /* عددهای ممیزی و جداکنندهٔ هزارگان را خود واژه‌نگار به حروف تبدیل می‌کند */
      .replace(/([۰-۹\d])\s*[٪%]/g, '$1 درصد ')
      .replace(/(^|[^\d۰-۹])([0۰][\d۰-۹]{9,10})(?![۰-۹\d])/g, digitsApart)   /* شمارهٔ همراه و تلفن با پیش‌شماره */
      .replace(/(^|[^\d۰-۹])([\d۰-۹]{12,})(?![۰-۹\d])/g, digitsApart)
      .replace(/[A-Za-z]+/g, function (w) { return latinToFa(w); })
      .replace(/[ـ]+/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\s*\n\s*/g, '، ')
      .trim();
  }
  /* نرمال‌سازی فارسی و نگه‌داشتن نشانه‌های آواشناختیِ قابل اتکا */
  var DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
  var WORD_RE = /[\p{L}\p{M}]+(?:\u200c[\p{L}\p{M}]+)*/gu;
  function stripDiacritics(s) { return String(s || '').replace(DIACRITICS_RE, ''); }
  function canonicalFa(s) {
    return stripDiacritics(s).replace(/[يىك]/g, function (c) { return AR[c] || c; }).replace(/\u200c/g, '');
  }
  var JOINED_BETTER = Object.create(null);
  'همچنین همین همدلی همراه همکاری همسر همکاران همزمان همخوان نامعتبر نادرست نامشخص ناقص نامطلوب بیشتر درخواست دریافت درست بررسی برادر برگه اینترنت'.split(/\s+/).forEach(function (w) { JOINED_BETTER[w] = 1; });
  JOINED_BETTER['بیمعنی'] = 1;
  var ZWNJ_BETTER = {
    'اینکه': 'این\u200cکه', 'اینقدر': 'این\u200cقدر', 'آنکه': 'آن\u200cکه', 'آنچه': 'آن\u200cچه',
    'هرگز': 'هر\u200cگز', 'هریک': 'هر\u200cیک', 'هیچکدام': 'هیچ\u200cکدام', 'هیچکس': 'هیچ\u200cکس', 'هیچوقت': 'هیچ\u200cوقت',
    'خوشبین': 'خوش\u200cبین', 'دانشبنیان': 'دانش\u200cبنیان', 'بهرهبرداری': 'بهره\u200cبرداری', 'بهرهمند': 'بهره\u200cمند', 'بهرهوری': 'بهره\u200cوری',
    'پسانداز': 'پس\u200cانداز', 'بینالمللی': 'بین\u200cالمللی', 'یکسوم': 'یک\u200cسوم', 'نیمرخ': 'نیم\u200cرخ', 'نیمفاصله': 'نیم\u200cفاصله',
    'ناامید': 'نا\u200cامید', 'ناامیدی': 'نا\u200cامیدی', 'ناامن': 'نا\u200cامن', 'ناموفق': 'نا\u200cموفق', 'ناسازگاری': 'نا\u200cسازگاری',
    'درآمد': 'در\u200cآمد', 'درخصوص': 'در\u200cخصوص', 'درباره': 'در\u200cباره', 'برسد': 'بر\u200cسد'
  };
  function fixZwnj(w) {
    var c = canonicalFa(w);
    if (JOINED_BETTER[c]) w = w.replace(/\u200c/g, '');
    c = canonicalFa(w);
    if (ZWNJ_BETTER[c]) w = ZWNJ_BETTER[c];
    /* نیم‌فاصله پیش از ی/ئ/ای/یی/ویِ پایانی در واژه‌نگار آواهای نادرست می‌سازد؛ «ه‌ی» را جداگانه به ezafe بدل می‌کنیم. */
    w = w.replace(/\u200c(?=ی|ئ|ای|یی|وی|و|ِ)/g, function (m, off, s) {
      return s.slice(0, off).endsWith('ه') && s.charAt(off + 1) === 'ی' ? m : '';
    });
    return w;
  }
  function collapseStretch(w) {
    var stretch = null;
    w = w.replace(/([\p{L}])\1+/gu, function (run, ch) {
      var n = Array.from(run).length, vowel = /[اوی]/.test(ch);
      if (n >= 3) {
        if (!stretch || n > stretch.count) stretch = { char: ch, count: n, vowel: vowel };
        return ch;
      }
      return run;
    });
    return { word: w, stretch: stretch };
  }
  function prepareWord(raw) {
    var tail = (String(raw).match(/[\u064B-\u065F\u0670]+$/) || [''])[0];
    var hadKasra = tail.indexOf('\u0650') >= 0;
    var hehHamza = /ه[\u064B-\u065F\u0670]*\u0654[\u064B-\u065F\u0670]*$/.test(raw);
    var clean = stripDiacritics(raw);
    var hehYeh = /ه\u200cی$/.test(clean);
    var ezafe = !!(hadKasra || hehHamza || hehYeh);
    var ezafeType = /ه(?:\u200cی)?$/.test(clean) ? 'he' : (/ی$/.test(clean) ? 'yeh' : (/[اوى]$/.test(clean) ? 'vowel' : 'other'));
    if (hehYeh) clean = clean.replace(/\u200cی$/, '');
    var stretched = collapseStretch(clean);
    var word = fixZwnj(stretched.word);
    return {
      word: word, canonical: canonicalFa(word), original: raw, ezafe: ezafe, ezafeType: ezafeType,
      ayn: /^ع/.test(clean), stretch: stretched.stretch, emphasis: '',
      lengthScale: stretched.stretch && !stretched.stretch.vowel ? Math.min(1.16, 1 + 0.035 * (stretched.stretch.count - 1)) : 1
    };
  }
  function prepareText(text) {
    var cleaned = cleanText(text), words = [];
    /* دادهٔ واژگانیِ اضافهٔ فارسی، فقط روی عبارت‌های دقیق و پُراطمینان؛ هرگز اضافهٔ همهٔ دو واژهٔ مجاور حدس زده نمی‌شود. */
    try {
      var readingDb = root.TTS_FA_READING;
      if (readingDb && typeof readingDb.annotate === 'function') {
        var annotated = readingDb.annotate(cleaned);
        if (annotated && typeof annotated.text === 'string') cleaned = annotated.text;
      }
    } catch (e) {}
    /* نشانۀ کشش را در متادیتا نگه می‌داریم، اما تکرار حروف را به صورت درستِ واژه برمی‌گردانیم. */
    var prepared = cleaned.replace(WORD_RE, function (w) { var info = prepareWord(w); words.push(info); return info.word; });
    /* خط تیرهٔ بلند، در گفتار یک مکث میانه می‌گیرد. */
    prepared = prepared.replace(/[—–]/g, '؛');
    var scale = 1;
    words.forEach(function (w) { if (w.lengthScale > scale) scale = w.lengthScale; });
    return { text: prepared, words: words, lengthScale: scale, original: cleaned };
  }
  function normalizePrepared(text) {
    var t = String(text == null ? '' : text); if (!t) return '';
    try { var r = S.ucc.normalizeSync(t, { lang: 'fa' }); if (r && r.text) t = r.text; } catch (e) {}
    return t;
  }
  function normalize(text) {
    var p = prepareText(text);
    return normalizePrepared(p.text);
  }
  var FUNCTION_WORDS = Object.create(null);
  'و یا که را به از در با برای تا اگر اما ولی آن این من تو او ما شما ایشان آنان آنها همین همان هم نیز همه هر هیچ نه مگر چون پس زیرا بلکه آیا چه چرا چطور چگونه کجا کی کدام چند چقدر است هست بود شد می نمی ها های هایی تر ترین'.split(/\s+/).forEach(function (w) { FUNCTION_WORDS[w] = 1; });
  var NO_PLURAL_HA = Object.create(null);
  'بها رها سها طاها مها نها لها دها تها جها کها گها پها فها قها خها غها ثها ذها ضها ظها صها حها عها هها یها اها وها شها زها چها ژها بهای رهای بهایی رهایی پربها کمبها بیبها گرانبها ارزانبها خوشبها بدبها نیکبها پربهای کمبهای بیبهای گرانبهای ارزانبهای رهاسازی رهاکردن رهاشدن رهاشده رهاساز رهاییبخش'.split(/\s+/).forEach(function (w) { NO_PLURAL_HA[w] = 1; });
  var PREFIX_STRESS = [
    ['دانش', 2], ['بهره', 2], ['تازه', 2], ['باز', 2], ['فرا', 2], ['این', 2], ['آن', 2], ['غیر', 1], ['فوق', 1],
    ['هیچ', 1], ['هر', 1], ['هم', 1], ['خود', 1], ['پیش', 1], ['پس', 1], ['نا', 2], ['بی', 1], ['بین', 1],
    ['نو', 1], ['بد', 1], ['یک', 1], ['نیم', 1], ['در', 1], ['بر', 1], ['خوش', 1]
  ];
  var PREFIX_STRESS_EXCEPTIONS = { 'اینترنت': 1, 'همه': 1, 'همین': 1, 'همان': 1, 'هرگز': 1, 'هیچکس': 1, 'هیچکدام': 1 };
  var COMMON_PHONES = {
    'تسهیلات': 'tashˈilɑt', 'شعب': 'ʃˈoʔaːb', 'سپرده': 'sˈepordˌeː', 'سامانه': 'sˈɑmɑnˌeː',
    'ارائه': 'erˈɑeː', 'حقوقی': 'hoq1ˈuːq1i', 'گزارش': 'ɡˈozɑrˌeʃ', 'کلیه': 'kˌollijˈejeː',
    'ذینفع': 'zinˈafʔ', 'تامین': 'tˈaʔmin', 'سررسید': 'sarrˈesid', 'اطلاعیه': 'ˌeːttelɑʔˈije',
    'کارکنان': 'kˈɑrkonˌɑn', 'بالاتر': 'bˈɑlɑtˌar', 'کنترل': 'kˈontorˌol', 'بازپرداخت': 'bɑzpardˈɑxt'
  };
  var VERB_PHONES = Object.create(null);

  [["روم","rˈavam"],["روی","rˈavi"],["رود","rˈavad"],["رویم","rˈavim"],["روید","rˈavid"],["روند","rˈavand"],["شنوم","ʃenˈavam"],["شنوی","ʃenˈavi"],["شنود","ʃenˈavad"],["شنویم","ʃenˈavim"],["شنوید","ʃenˈavid"],["شنوند","ʃenˈavand"],["دهم","dˈaham"],["دهی","dˈahi"],["دهد","dˈahad"],["دهیم","dˈahim"],["دهید","dˈahid"],["دهند","dˈahand"],["یابم","jˈɑbam"],["یابد","jˈɑbad"],["یابی","jˈɑbi"],["یابیم","jˈɑbim"],["یابید","jˈɑbid"],["یابند","jˈɑband"],["بردم","bˈordam"],["برد","bˈord"],["بردی","bˈordi"],["بردیم","bˈordim"],["بردید","bˈordid"],["بردند","bˈordand"],["پردازم","pardˈɑzam"],["پردازی","pardˈɑzi"],["پردازد","pardˈɑzad"],["پردازیم","pardˈɑzim"],["پردازید","pardˈɑzid"],["پردازند","pardˈɑzand"],["پرسم","pˈorsam"],["پرسی","pˈorsi"],["پرسد","pˈorsad"],["پرسیم","pˈorsim"],["پرسید","pˈorsid"],["پرسند","pˈorsand"],["دید","dˈid"],["دیدم","dˈidam"],["دیدی","dˈidi"],["دیدیم","dˈidim"],["دیدید","dˈidid"],["دیدند","dˈidand"],["داد","dˈɑd"],["دادم","dˈɑdam"],["دادی","dˈɑdi"],["دادیم","dˈɑdim"],["دادید","dˈɑdid"],["دادند","dˈɑdand"],["ایستاد","iːstˈɑd"],["ایستادم","iːstˈɑdam"],["ایستادی","iːstˈɑdi"],["ایستادیم","iːstˈɑdim"],["ایستادید","iːstˈɑdid"],["ایستادند","iːstˈɑdand"],["گویم","ɡˈujam"],["گویی","ɡˈuji"],["گوید","ɡˈujad"],["گوییم","ɡˈujim"],["گویید","ɡˈujid"],["گویند","ɡˈujand"],["خواهم","xˈɑham"],["خواهی","xˈɑhi"],["خواهد","xˈɑhad"],["خواهیم","xˈɑhim"],["خواهید","xˈɑhid"],["خواهند","xˈɑhand"],["شوم","ʃˈavam"],["شوی","ʃˈavi"],["شود","ʃavˈad"],["شویم","ʃˈavim"],["شوید","ʃˈavid"],["شوند","ʃavˈand"],["کنم","kˈonam"],["کنی","kˈoni"],["کند","kˈonad"],["کنیم","kˈonim"],["کنید","kˈonid"],["کنند","kˈonand"],["آیم","ˈɑjam"],["آیی","ˈɑji"],["آید","ˈɑjad"],["آییم","ˈɑjim"],["آیید","ˈɑjid"],["آیند","ˈɑjand"],["افتم","ˈoftam"],["افتی","ˈofti"],["افتد","ˈoftad"],["افتیم","ˈoftim"],["افتید","ˈoftid"],["افتند","ˈoftand"],["گیرم","ɡˈiram"],["گیری","ɡˈiri"],["گیرد","ɡˈirad"],["گیریم","ɡˈirim"],["گیرید","ɡˈirid"],["گیرند","ɡˈirand"],["نویسم","nevˈisam"],["نویسی","nevˈisi"],["نویسد","nevˈisad"],["نویسیم","nevˈisim"],["نویسید","nevˈisid"],["نویسند","nevˈisand"],["خوانم","xˈɑnam"],["خوانی","xˈɑni"],["خواند","xˈɑnd"],["خوانیم","xˈɑnim"],["خوانید","xˈɑnid"],["خوانند","xˈɑnand"],["دانم","dˈɑnam"],["دانی","dˈɑni"],["داند","dˈɑnad"],["دانیم","dˈɑnim"],["دانید","dˈɑnid"],["دانند","dˈɑnand"],["بینم","bˈinam"],["بینی","bˈini"],["بیند","bˈinad"],["بینیم","bˈinim"],["بینید","bˈinid"],["بینند","bˈinand"],["فهمم","fˈahmam"],["فهمی","fˈahmi"],["فهمد","fˈahmad"],["فهمیم","fˈahmim"],["فهمید","fˈahmid"],["فهمند","fˈahmand"],["مانم","mˈɑnam"],["مانی","mˈɑni"],["ماند","mˈɑnad"],["مانیم","mˈɑnim"],["مانید","mˈɑnid"],["مانند","mˈɑnand"],["پذیرم","pazˈiram"],["پذیری","pazˈiri"],["پذیرد","pazˈirad"],["پذیریم","pazˈirim"],["پذیرید","pazˈirid"],["پذیرند","pazˈirand"],["گذارم","ɡozˈɑram"],["گذاری","ɡozˈɑri"],["گذارد","ɡozˈɑrad"],["گذاریم","ɡozˈɑrim"],["گذارید","ɡozˈɑrid"],["گذارند","ɡozˈɑrand"],["خورم","xˈoram"],["خوری","xˈori"],["خورد","xˈord"],["خوریم","xˈorim"],["خورید","xˈorid"],["خورند","xˈorand"],["برم","bˈaram"],["بری","bˈari"],["بریم","bˈarim"],["برید","bˈarid"],["برند","bˈarand"],["آورم","ˈɑvaram"],["آوری","ˈɑvari"],["آورد","ˈɑvard"],["آوریم","ˈɑvarim"],["آورید","ˈɑvarid"],["آورند","ˈɑvarand"],["اندازم","ˈandɑzam"],["اندازی","ˈandɑzi"],["اندازد","ˈandɑzad"],["اندازیم","ˈandɑzim"],["اندازید","ˈandɑzid"],["اندازند","ˈandɑzand"],["شمارم","ʃomˈɑram"],["شماری","ʃomˈɑri"],["شمارد","ʃomˈɑrad"],["شماریم","ʃomˈɑrim"],["شمارید","ʃomˈɑrid"],["شمارند","ʃomˈɑrand"],["فروشم","fˈoruʃam"],["فروشی","fˈoruʃi"],["فروشد","fˈoruʃad"],["فروشیم","fˈoruʃim"],["فروشید","fˈoruʃid"],["فروشند","fˈoruʃand"],["گشتم","ɡˈaʃtam"],["گشتی","ɡˈaʃti"],["گشت","ɡˈaʃt"],["گشتیم","ɡˈaʃtim"],["گشتید","ɡˈaʃtid"],["گشتند","ɡˈaʃtand"],["کردم","kˈardam"],["کردی","kˈardi"],["کرد","kˈard"],["کردیم","kˈardim"],["کردید","kˈardid"],["کردند","kˈardand"],["شدم","ʃˈodam"],["شدی","ʃˈodi"],["شد","ʃˈod"],["شدیم","ʃˈodim"],["شدید","ʃˈodid"],["شدند","ʃˈodand"],["رفتم","rˈaftam"],["رفتی","rˈafti"],["رفت","rˈaft"],["رفتیم","rˈaftim"],["رفتید","rˈaftid"],["رفتند","rˈaftand"],["گفتم","ɡˈoftam"],["گفتی","ɡˈofti"],["گفت","ɡˈoft"],["گفتیم","ɡˈoftim"],["گفتید","ɡˈoftid"],["گفتند","ɡˈoftand"],["نوشتم","nevˈeʃtam"],["نوشتی","nevˈeʃti"],["نوشت","nevˈeʃt"],["نوشتیم","nevˈeʃtim"],["نوشتید","nevˈeʃtid"],["نوشتند","nevˈeʃtand"],["خواستم","xˈɑstam"],["خواستی","xˈɑsti"],["خواست","xˈɑst"],["خواستیم","xˈɑstim"],["خواستید","xˈɑstid"],["خواستند","xˈɑstand"],["دانستم","dˈɑnestam"],["دانستی","dˈɑnesti"],["دانست","dˈɑnest"],["دانستیم","dˈɑnestim"],["دانستید","dˈɑnestid"],["دانستند","dˈɑnestand"],["فهمیدم","fˈahmidam"],["فهمیدی","fˈahmidi"],["فهمیدیم","fˈahmidim"],["فهمیدید","fˈahmidid"],["فهمیدند","fˈahmidand"],["شنیدم","ʃenˈidam"],["شنیدی","ʃenˈidi"],["شنید","ʃenˈid"],["شنیدیم","ʃenˈidim"],["شنیدید","ʃenˈidid"],["شنیدند","ʃenˈidand"],["گرفتم","ɡˈereftam"],["گرفتی","ɡˈerefti"],["گرفت","ɡˈereft"],["گرفتیم","ɡˈereftim"],["گرفتید","ɡˈereftid"],["گرفتند","ɡˈereftand"],["آمدم","ˈɑmadam"],["آمدی","ˈɑmadi"],["آمد","ˈɑmad"],["آمدیم","ˈɑmadim"],["آمدید","ˈɑmadid"],["آمدند","ˈɑmadand"],["ماندم","mˈɑndam"],["ماندی","mˈɑndi"],["ماندیم","mˈɑndim"],["ماندید","mˈɑndid"],["ماندند","mˈɑndand"],["گذاشتم","ɡˈozɑʃtam"],["گذاشتی","ɡˈozɑʃti"],["گذاشت","ɡˈozɑʃt"],["گذاشتیم","ɡˈozɑʃtim"],["گذاشتید","ɡˈozɑʃtid"],["گذاشتند","ɡˈozɑʃtand"],["پذیرفتم","pazˈiroftam"],["پذیرفتی","pazˈirofti"],["پذیرفت","pazˈiroft"],["پذیرفتیم","pazˈiroftim"],["پذیرفتید","pazˈiroftid"],["پذیرفتند","pazˈiroftand"],["انداختم","ˈandɑxtam"],["انداختی","ˈandɑxti"],["انداخت","ˈandɑxt"],["انداختیم","ˈandɑxtim"],["انداختید","ˈandɑxtid"],["انداختند","ˈandɑxtand"],["پرداختم","pardˈɑxtam"],["پرداختی","pardˈɑxti"],["پرداخت","pardˈɑxt"],["پرداختیم","pardˈɑxtim"],["پرداختید","pardˈɑxtid"],["پرداختند","pardˈɑxtand"],["خوردم","xˈordam"],["خوردی","xˈordi"],["خوردیم","xˈordim"],["خوردید","xˈordid"],["خوردند","xˈordand"],["آوردم","ˈɑvardam"],["آوردی","ˈɑvardi"],["آوردیم","ˈɑvardim"],["آوردید","ˈɑvardid"],["آوردند","ˈɑvardand"],["کشیدم","kˈeʃidam"],["کشیدی","kˈeʃidi"],["کشید","kˈeʃid"],["کشیدیم","kˈeʃidim"],["کشیدید","kˈeʃidid"],["کشیدند","kˈeʃidand"],["زدم","zˈadam"],["زدی","zˈadi"],["زد","zˈad"],["زدیم","zˈadim"],["زدید","zˈadid"],["زدند","zˈadand"],["نشستم","neʃˈastam"],["نشستی","neʃˈasti"],["نشست","neʃˈast"],["نشستیم","neʃˈastim"],["نشستید","neʃˈastid"],["نشستند","neʃˈastand"],["خوابیدم","xˈɑbidam"],["خوابیدی","xˈɑbidi"],["خوابید","xˈɑbid"],["خوابیدیم","xˈɑbidim"],["خوابیدید","xˈɑbidid"],["خوابیدند","xˈɑbidand"],["پرسیدم","pˈorsidam"],["پرسیدی","pˈorsidi"],["پرسیدیم","pˈorsidim"],["پرسیدید","pˈorsidid"],["پرسیدند","pˈorsidand"],["جستم","dʒˈastam"],["جستی","dʒˈasti"],["جست","dʒˈast"],["جستیم","dʒˈastim"],["جستید","dʒˈastid"],["جستند","dʒˈastand"],["یافتم","jˈɑftam"],["یافتی","jˈɑfti"],["یافت","jˈɑft"],["یافتیم","jˈɑftim"],["یافتید","jˈɑftid"],["یافتند","jˈɑftand"],["شمردم","ʃemˈordam"],["شمردی","ʃemˈordi"],["شمرد","ʃemˈord"],["شمردیم","ʃemˈordim"],["شمردید","ʃemˈordid"],["شمردند","ʃemˈordand"],["فروختم","fˈoruxtam"],["فروختی","fˈoruxti"],["فروخت","fˈoruxt"],["فروختیم","fˈoruxtim"],["فروختید","fˈoruxtid"],["فروختند","fˈoruxtand"],["خریدم","xˈaridam"],["خریدی","xˈaridi"],["خرید","xˈarid"],["خریدیم","xˈaridim"],["خریدید","xˈaridid"],["خریدند","xˈaridand"],["ساختم","sˈɑxtam"],["ساختی","sˈɑxti"],["ساخت","sˈɑxt"],["ساختیم","sˈɑxtim"],["ساختید","sˈɑxtid"],["ساختند","sˈɑxtand"],["پوشیدم","pˈuːʃidam"],["پوشیدی","pˈuːʃidi"],["پوشید","pˈuːʃid"],["پوشیدیم","pˈuːʃidim"],["پوشیدید","pˈuːʃidid"],["پوشیدند","pˈuːʃidand"],["توانستم","tˈavɑnˌestam"],["توانستی","tˈavɑnˌesti"],["توانست","tˈavɑnest"],["توانستیم","tˈavɑnˌestim"],["توانستید","tˈavɑnˌestid"],["توانستند","tˈavɑnˌestand"],["توانم","tˈavɑnˌam"],["توانی","tˈavɑni"],["تواند","tavˈɑnad"],["توانیم","tˈavɑnim"],["توانید","tˈavɑnid"],["توانند","tˈavɑnˌand"],["بایست","bˈɑjest"],["نماید","nemˈɑjad"],["گردد","ɡˈardad"],["ایستم","iːstˈam"],["ایستی","iːstˈi"],["ایستد","iːstˈad"],["ایستیم","iːstˈim"],["ایستید","iːstˈid"],["ایستند","iːstˈand"],["باشد","bˈɑʃad"],["باشند","bˈɑʃand"],["باش","bˈɑʃ"],["باشیم","bˈɑʃim"],["باشید","bˈɑʃid"],["باشم","bˈɑʃam"],["رسد","rˈesad"],["رساند","rˈesɑnd"],["رسانیم","resˈɑnim"],["رسند","rˈasand"],["رسه","rˈeseː"],["رس","rˈes"],["سازد","sˈɑzad"],["سازم","sˈɑzam"],["سازی","sˈɑzi"],["سازیم","sˈɑzim"],["سازید","sˈɑzid"],["سازند","sˈɑzand"],["دارد","dˈɑrad"],["دارم","dˈɑram"],["داری","dˈɑri"],["داریم","dˈɑrim"],["دارید","dˈɑrid"],["دارند","dˈɑrand"],["ترسم","tˈarsam"],["ترسی","tˈarsi"],["ترسد","tˈarsad"],["ترسیم","tˈarsim"],["ترسید","tˈarsid"],["ترسند","tˈarsand"],["ترسیدم","tarsˈidam"],["خوام","xˈɑm"],["خواد","xˈɑd"],["خوای","xˈɑj"],["خوایم","xˈɑjim"],["خوامت","xˈɑmat"],["خواهمت","xˈɑhamt"],["گم","ɡˈom"],["گن","ɡˈon"],["گه","ɡˈeː"],["گونی","ɡˈuni"],["کشم","kˈeʃam"],["کشی","kˈeʃi"],["کشد","kˈeʃad"],["کشیم","kˈeʃim"],["کشند","kˈeʃand"],["کنه","kˈoneː"],["کنن","kˈonan"],["کن","kˈon"],["زنم","zˈanam"],["زنی","zˈani"],["زند","zˈanad"],["زنیم","zˈanim"],["زنید","zˈanid"],["زنند","zˈanand"],["شی","ʃˈi"],["شه","ʃˈeː"],["شم","ʃˈam"],["شن","ʃˈan"],["طلبم","tˈalabam"],["طلبی","tˈalabi"],["طلبد","tˈalabad"],["طلبیم","tˈalabim"],["طلبید","tˈalabid"],["طلبند","tˈalaband"],["فرمایند","farmˈɑjand"],["فرمایید","farmˈɑiːd"],["فرماید","farmˈɑjad"],["فرمایم","farmˈɑjam"],["فرمایی","farmˈɑji"],["فرماییم","farmˈɑjim"],["لرزد","lˈarzad"],["لرزم","lˈarzam"],["لرزی","lˈarzi"],["لرزیم","lˈarzim"],["لرزید","lˈarzid"],["لرزند","lˈarzand"],["چرخد","tʃˈarxad"],["چرخم","tʃˈarxam"],["چرخی","tʃˈarxi"],["چرخیم","tʃˈarxim"],["چرخید","tʃˈarxid"],["چرخند","tʃˈarxand"],["چسبند","tʃˈasband"],["چسبم","tʃˈasbam"],["چسبی","tʃˈasbi"],["چسبیم","tʃˈasbim"],["چسبید","tʃˈasbid"],["سنجد","sˈandʒad"],["سنجم","sˈandʒam"],["سنجی","sˈandʒi"],["سنجیم","sˈandʒim"],["سنجید","sˈandʒid"],["سنجند","sˈandʒand"],["شناسند","ʃenˈɑsand"],["شناسم","ʃenˈɑsam"],["شناسی","ʃenˈɑsi"],["شناسیم","ʃenˈɑsim"],["شناسید","ʃenˈɑsid"],["شناسد","ʃenˈɑsad"],["تپد","tˈapad"],["تپم","tˈapam"],["تپی","tˈapi"],["تپیم","tˈapim"],["تپید","tˈapid"],["تپند","tˈapand"],["یاب","jˈɑb"],["ی","iː"],["رم","rˈam"],["ریزم","rˈizam"],["ریزی","rˈizi"],["ریزد","rˈizad"],["ریزیم","rˈizim"],["ریزید","rˈizid"],["ریزند","rˈizand"],["میرم","mˈiram"],["آد","ˈɑd"],["آی","ˈɑj"],["دونم","dˈuːnam"],["دونی","dˈuːni"],["دونه","dˈuːneː"],["دونستم","dunˈestam"],["دونستی","dunˈesti"],["دونست","dunˈest"],["دونستیم","dunˈestim"],["دونستید","dunˈestid"],["دونستند","dunˈestand"],["تونم","tˈunam"],["تونی","tˈuni"],["تونه","tˈuneː"],["تونن","tˈunan"],["تونید","tˈunid"],["تونیم","tˈunim"],["ذارم","zˈɑram"],["ذاره","zˈɑreː"],["ذارن","zˈɑran"],["کرو","kˈaro"],["گردند","ɡˈardand"],["توان","tˈavɑn"],["بایستی","bɑjˈesti"],["باید","bˈɑjad"],["نمایند","nemˈɑjand"],["دم","dˈam"],["گذاره","ɡozˈɑreː"],["زاره","zˈɑreː"],["خوره","xˈoreː"],["گرده","ɡˈardeː"],["ام","ˈɑm"],["اد","ˈɑd"],["ای","ˈɑj"],["اری","ˈɑri"],["گی","ɡˈi"],["کردد","kˈardad"],["گرد","ɡˈard"],["باشی","bˈɑʃi"],["ره","rˈe"]].forEach(function (p) { VERB_PHONES[p[0]] = p[1]; });
  VERB_PHONES['ره'] = 'rˈe';

  function isVowel(c) { return /[aeiouɑ]/.test(c || ''); }
  function vowelPositions(ph) {
    var a = []; for (var i = 0; i < ph.length; i++) if (isVowel(ph.charAt(i))) a.push(i); return a;
  }
  function stressMarkAt(ph, i) {
    var s = i; while (s > 0 && /[ˈˌ]/.test(ph.charAt(s - 1))) s--;
    return { start: s, marks: ph.slice(s, i) };
  }
  function setStress(ph, i, mark) {
    var m = stressMarkAt(ph, i);
    return ph.slice(0, m.start) + mark + ph.slice(i);
  }
  function collapsePrimaryStress(ph) {
    var ix = [], re = /ˈ/g, m;
    while ((m = re.exec(ph))) ix.push(m.index);
    if (ix.length < 2) return ph;
    var a = ph.split(''), last = ix[ix.length - 1];
    for (var i = 0; i < ix.length - 1; i++) a[ix[i]] = 'ˌ';
    return a.join('');
  }
  function fixInitialVowel(ph, info) {
    var m = ph.match(/^([ˈˌ]?)([aeo])ː/);
    if (!m || !m[1]) return ph;
    var rest = ph.slice(m[0].length), mark = m[1];
    if (mark === 'ˌ' || rest.indexOf('ˈ') >= 0) mark = '';
    var lead = mark + m[2];
    if (info && info.ayn && m[2] === 'a' && ph.indexOf('ʔ') !== 1) lead = mark + 'ʔ' + m[2];
    return lead + rest;
  }
  function noPrimary(ph) { return ph.indexOf('ˈ') < 0; }
  function wordVerbPhones(info) {
    if (!info) return null;
    var c = info.canonical, neg = c.indexOf('نمی') === 0, pos = c.indexOf('می') === 0;
    if (!neg && !pos) return null;
    var stem = c.slice(neg ? 3 : 2), p = VERB_PHONES[stem];
    if (!p) return null;
    return (neg ? 'nˌemi' : 'mi') + p;
  }
  function movePrefixStress(ph, info) {
    if (!info || PREFIX_STRESS_EXCEPTIONS[info.canonical] || info.word.indexOf('\u200c') < 0) return ph;
    var prefix = null;
    for (var i = 0; i < PREFIX_STRESS.length; i++) {
      var q = PREFIX_STRESS[i];
      if (info.canonical.indexOf(q[0]) === 0 && info.canonical.length > q[0].length + 1) { prefix = q; break; }
    }
    if (!prefix) return ph;
    var marks = [], r = /ˈ/g, m; while ((m = r.exec(ph))) marks.push(m.index);
    if (marks.length !== 1) return ph;
    var vowels = vowelPositions(ph), pi = marks[0] + 1, pv = 0;
    for (i = 0; i < vowels.length; i++) if (vowels[i] < pi) pv++; else break;
    if (pv >= prefix[1] || vowels.length <= prefix[1]) return ph;
    var target = -1;
    for (i = vowels.length - 1; i >= 0; i--) {
      if (i >= prefix[1] && !(i === vowels.length - 1 && /[ei]ː?$/.test(ph.slice(vowels[i])))) { target = vowels[i]; break; }
    }
    if (target < 0) return ph;
    ph = setStress(ph, pi, 'ˌ');
    return setStress(ph, target, 'ˈ');
  }
  function pluralHaStress(ph, info) {
    if (!info || NO_PLURAL_HA[info.canonical] || !/ها(?:ی|یی|یم|یت|یش|یمان|یتان|یشان)?$/.test(info.canonical)) return ph;
    var h = ph.lastIndexOf('h'), target = -1;
    if (h < 0) return ph;
    for (var i = h + 1; i < ph.length; i++) if (/[ɑa]/.test(ph.charAt(i))) { target = i; break; }
    if (target < 0) return ph;
    var prim = [], r = /ˈ/g, m; while ((m = r.exec(ph))) prim.push(m.index);
    for (i = prim.length - 1; i >= 0; i--) ph = ph.slice(0, prim[i]) + 'ˌ' + ph.slice(prim[i] + 1);
    return setStress(ph, target, 'ˈ');
  }
  function cleanWordStress(ph, info, override) {
    if (override) return ph;
    ph = fixInitialVowel(ph, info);
    ph = collapsePrimaryStress(ph);
    if (noPrimary(ph) && info && !FUNCTION_WORDS[info.canonical]) {
      var vs = vowelPositions(ph), last = vs.length ? vs[vs.length - 1] : -1;
      if (vs.length >= 2 && !(last >= 0 && /[ei]ː?$/.test(ph.slice(last)))) ph = setStress(ph, last, 'ˈ');
    }
    ph = movePrefixStress(ph, info);
    return pluralHaStress(ph, info);
  }
  function appendEzafe(ph, info) {
    if (!info || !info.ezafe) return ph;
    /* اگر واژه‌نگار /je/ را از روی ی پایانی ساخته، دوباره اضافه‌اش نکن. */
    if (/j[ˈˌ]?eː?$/.test(ph)) return ph.replace(/j[ˈˌ]?eː?$/, 'je');
    if (/j$/.test(ph)) return ph + 'e';
    /* پس از همخوان /e/ است؛ هِ پایانیِ ملفوظ هم همخوان است (کوهِ البرز). /ye/ پس از پایان واکه‌ای یا هِ غیرملفوظ می‌آید. */
    return info.ezafeType === 'other' || (info.ezafeType === 'he' && /h$/.test(ph)) ? ph + 'e' : ph + 'je';
  }
  function lengthenVowel(ph, type) {
    var re, matches = [], m;
    if (type === 'alef') re = /ɑu|ɑː|ɑ|aː|a/g;
    else if (type === 'yeh') re = /iː|i/g;
    else if (type === 'waw') re = /ɑu|uː|u|oː|o/g;
    else re = /eː|iː|ɑː|uː|oː|aː|e|i|ɑ|u|o|a/g;
    while ((m = re.exec(ph))) matches.push({ start: m.index, text: m[0] });
    if (!matches.length) return { phonemes: ph, changed: false };
    var hit = matches[matches.length - 1], repl;
    switch (hit.text) {
      case 'ɑu': repl = 'ɑuu'; break;
      case 'ɑ': repl = 'ɑː'; break;
      case 'a': repl = 'aa'; break;
      case 'aː': repl = 'aːa'; break;
      case 'i': repl = 'ii'; break;
      case 'iː': repl = 'iːiː'; break;
      case 'u': repl = 'uːuː'; break;
      case 'uː': repl = 'uːuː'; break;
      case 'o': repl = 'oo'; break;
      case 'oː': repl = 'oːo'; break;
      case 'e': repl = 'eː'; break;
      case 'eː': repl = 'eːjeː'; break;
      case 'ɑː': repl = 'ɑː'; break;
      default: return { phonemes: ph, changed: false };
    }
    return { phonemes: ph.slice(0, hit.start) + repl + ph.slice(hit.start + hit.text.length), changed: true };
  }
  function applyStretch(ph, info) {
    if (!info || !info.stretch) return { phonemes: ph, lengthScale: 1 };
    var ch = info.stretch.char, type = /[ا]/.test(ch) ? 'alef' : ch === 'ی' ? 'yeh' : ch === 'و' ? 'waw' : null;
    if (!type) return { phonemes: ph, lengthScale: info.lengthScale || 1 };
    var r = lengthenVowel(ph, type);
    return { phonemes: r.phonemes, lengthScale: r.changed ? 1 : (info.lengthScale || 1) };
  }
  function getPhonemeWordCount(sents) {
    var n = 0, punc = /^[,.;:!?؟،؛…—–]+$/;
    (sents || []).forEach(function (s) { String(s).split(/\s+/).forEach(function (t) { if (t && !punc.test(t) && t !== '⏎') n++; }); });
    return n;
  }
  function mapPunctuation(p) {
    if (!p) return '';
    return p.replace(/[؛;]/g, ', .').replace(/:/g, ',');
  }
  function processPhonemes(sents, words, intent) {
    var aligned = getPhonemeWordCount(sents) === (words || []).length, wi = 0, scale = 1;
    var out = (sents || []).map(function (sentence, si) {
      var s = String(sentence).replace(/\s+$/, '');
      /* علامت پایانی را موتور لحن و مکثِ برنامه مدیریت می‌کند؛ خود Piper روی «؟/!» گاهی هجا را می‌بُرد. */
      s = s.replace(/[.!?؟…]+$/, '');
      var toks = s.split(/(\s+)/);
      for (var i = 0; i < toks.length; i++) {
        var tok = toks[i]; if (!tok || tok === '⏎' || /^\s+$/.test(tok)) continue;
        if (/^[,.;:!?؟،؛…—–]+$/.test(tok)) { toks[i] = mapPunctuation(tok); continue; }
        var pm = tok.match(/([,.;:!?؟،؛…—–]+)$/), punct = pm ? pm[1] : '', ph = punct ? tok.slice(0, -punct.length) : tok;
        var info = aligned ? words[wi] : null; wi++;
        if (!ph) { toks[i] = mapPunctuation(punct); continue; }
        var over = info && COMMON_PHONES[info.canonical], verb = !over && wordVerbPhones(info), isOverride = !!(over || verb);
        if (over) ph = over; else if (verb) ph = verb;
        ph = cleanWordStress(ph, info, isOverride);
        if (info && info.emphasis === 'strong' && !info.stretch) { var emph = lengthenVowel(ph, null); if (emph.changed) ph = emph.phonemes; }
        ph = appendEzafe(ph, info);
        var stretched = applyStretch(ph, info); ph = stretched.phonemes; if (stretched.lengthScale > scale) scale = stretched.lengthScale;
        toks[i] = ph + mapPunctuation(punct);
      }
      return toks.join('');
    });
    var q = !!(intent && intent.question), ex = !!(intent && intent.exclaim);
    if (out.length && (q || ex)) {
      for (var j = out.length - 1; j >= 0; j--) {
        var parts = out[j].split(/\s+/), found = false;
        for (var k = parts.length - 1; k >= 0; k--) {
          if (!parts[k] || /^[,.;:!?؟،؛…—–]+$/.test(parts[k])) continue;
          var pm2 = parts[k].match(/([,.;:!?؟،؛…—–]+)$/), tail = pm2 ? pm2[1] : '', core = tail ? parts[k].slice(0, -tail.length) : parts[k];
          var len = lengthenVowel(core, null);
          parts[k] = len.phonemes + tail; out[j] = parts.join(' '); found = true; break;
        }
        if (found) break;
      }
    }
    return { sents: out, lengthScale: scale, aligned: aligned };
  }
  function toPhonemes(text, options) {
    options = options || {};
    var prep = prepareText(text), t = normalizePrepared(prep.text);
    var em = Object.create(null);
    (Array.isArray(options.emphasisWords) ? options.emphasisWords : []).forEach(function (w) { var c = canonicalFa(w); if (c) em[c] = 1; });
    prep.words.forEach(function (w) { if (em[w.canonical]) w.emphasis = 'strong'; });
    if (!t) return { text: '', sents: [], lengthScale: prep.lengthScale, question: false, exclaim: false };
    var sents;
    try { sents = S.ucc.phonemizeSync(t, { lang: 'fa', profile: 'piper', normalize: 'natural' }) || []; }
    catch (e) {
      /* اگر واژه‌نگار با حروف غیرفارسی روبه‌رو شد، آن‌ها را کنار می‌گذارد و دوباره می‌کوشد. */
      var t2 = t.replace(/[A-Za-z\u0370-\u03FF\u0400-\u04FF]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!t2) return { text: t, sents: [], lengthScale: prep.lengthScale, question: false, exclaim: false };
      try { sents = S.ucc.phonemizeSync(t2, { lang: 'fa', profile: 'piper', normalize: 'natural' }) || []; prep.words = []; }
      catch (e2) { throw new Error('تبدیل متن به آوا ناموفق بود'); }
    }
    var q = !!options.question || /[؟?]\s*$/.test(prep.original), ex = !!options.exclaim || /!+\s*$/.test(prep.original);
    var fixed = processPhonemes(sents, prep.words, { question: q, exclaim: ex });
    if (fixed.lengthScale < prep.lengthScale) fixed.lengthScale = prep.lengthScale;
    return { text: t, sents: fixed.sents, lengthScale: fixed.lengthScale, question: q, exclaim: ex };
  }
  /* تقسیم جمله‌های بلند به بندهای کوتاه‌تر (تولید سریع‌تر، مکث طبیعی‌تر) */
  function splitClauses(text, maxWords) {
    maxWords = maxWords || 16;
    var words = function (s) { return s.split(/\s+/).length; };
    var sents = String(text).split(/(?<=[.!?؟…])\s+/), out = [];
    sents.forEach(function (s) {
      s = s.trim(); if (!s) return;
      var cl = s.split(/(?<=[،؛:])\s+/), cur = '';
      cl.forEach(function (c) {
        c = c.trim(); if (!c) return;
        var n = cur ? words(cur) + words(c) : words(c);
        if (cur && n <= maxWords && (words(cur) < 4 || n <= 9)) cur += ' ' + c;
        else { if (cur) out.push(cur); cur = c; }
      });
      if (cur) out.push(cur);
    });
    /* بندهای بسیار بلندِ بدون نقطه‌گذاری: شکستن نزدیک‌ترین واژهٔ پیوندی به میانه */
    var res = [];
    out.forEach(function (c) {
      if (words(c) <= 26) { res.push(c); return; }
      var w = c.split(/\s+/), best = -1, score = 1e9;
      for (var i = 6; i < w.length - 5; i++) {
        var d = Math.abs(i - w.length / 2) - (/^(و|اما|ولی|که|تا|چون|زیرا|یا|پس|بلکه|هرچند|اگرچه)$/.test(w[i].replace(/[،؛:]/g, '')) ? 4 : 0);
        if (d < score) { score = d; best = i; }
      }
      if (best < 0) { res.push(c); return; }
      res.push(w.slice(0, best).join(' ')); res.push(w.slice(best).join(' '));
    });
    return res.length ? res : [String(text)];
  }

  /* ---- پردازش سیگنال ---- */
  function rmsActive(x, sr) {
    var win = Math.max(1, Math.round(sr * 0.02)), n = Math.floor(x.length / win), sum = 0, cnt = 0, i, j, mx = 0, fr = new Float32Array(n);
    for (i = 0; i < n; i++) { var s = 0; for (j = 0; j < win; j++) { var v = x[i * win + j]; s += v * v; } fr[i] = Math.sqrt(s / win); if (fr[i] > mx) mx = fr[i]; }
    var gate = mx * 0.1;
    for (i = 0; i < n; i++) if (fr[i] > gate) { sum += fr[i] * fr[i]; cnt++; }
    return cnt ? Math.sqrt(sum / cnt) : 0;
  }
  function trim(x, sr, keepMs) {
    var thr = 0.012, n = x.length, i = 0, j = n - 1;
    while (i < n && Math.abs(x[i]) < thr) i++;
    while (j > i && Math.abs(x[j]) < thr) j--;
    var k = Math.round(sr * (keepMs == null ? 30 : keepMs) / 1000);
    i = Math.max(0, i - k); j = Math.min(n - 1, j + k);
    return x.subarray(i, j + 1);
  }
  function fade(x, sr, ms) {
    var n = Math.min(x.length >> 1, Math.round(sr * (ms || 8) / 1000)), i;
    for (i = 0; i < n; i++) { var g = i / n; x[i] *= g; x[x.length - 1 - i] *= g; }
    return x;
  }
  /* تغییر زیر و بمی با بازنمونه‌برداری (درون‌یابی مکعبی) — ratio>1 صدای زیرتر */
  function resample(x, ratio) {
    if (Math.abs(ratio - 1) < 0.004) return x;
    var n = Math.max(1, Math.round(x.length / ratio)), y = new Float32Array(n), i, p, i0, t, a, b, c, d, L = x.length;
    for (i = 0; i < n; i++) {
      p = i * ratio; i0 = Math.floor(p); t = p - i0;
      a = x[i0 > 0 ? i0 - 1 : 0]; b = x[i0 < L ? i0 : L - 1]; c = x[i0 + 1 < L ? i0 + 1 : L - 1]; d = x[i0 + 2 < L ? i0 + 2 : L - 1];
      y[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    }
    return y;
  }
  function polish(x, sr, gain) {
    x = trim(x, sr, 30);
    if (!x.length) return x;
    var r = rmsActive(x, sr), g = r > 1e-5 ? Math.min(8, 0.10 / r) : 1;
    g *= (gain == null ? 1 : Math.max(0.3, Math.min(1.2, gain)));
    var i, pk = 0, y = new Float32Array(x.length);
    for (i = 0; i < x.length; i++) { var v = x[i] * g; y[i] = v; if (Math.abs(v) > pk) pk = Math.abs(v); }
    if (pk > 0.85) { for (i = 0; i < y.length; i++) { var a = Math.abs(y[i]); if (a > 0.85) { var s = y[i] < 0 ? -1 : 1; y[i] = s * (0.85 + 0.13 * Math.tanh((a - 0.85) / 0.13)); } } }
    return fade(y, sr, 8);
  }

  /* ---- سنتز یک قطعه ---- */
  function synth(text, o) {
    o = o || {};
    var voice = o.voice || (VOICES[0] && VOICES[0].id) || 'amir';
    return initRuntime().then(function () { return ensureVoice(voice); }).then(function () {
      var cfg = S.cfgs[voice] || {}, inf = cfg.inference || {}, sr = (cfg.audio && cfg.audio.sample_rate) || 22050;
      var pr = toPhonemes(text, o), t = pr.text, sents = pr.sents;
      /* فقط برای آزمون و عیب‌یابی: اگر رشتهٔ آوا از بیرون داده شود، همان خوانده می‌شود */
      if (o.phonemes != null) sents = Array.isArray(o.phonemes) ? o.phonemes.slice() : String(o.phonemes).split('\n');
      if (!sents.length) return { audio: new Float32Array(0), sampleRate: sr, duration: 0, ms: 0, phonemes: '', missing: [], text: t };
      var ids = [], missing = [], ph = '';
      sents.forEach(function (s) {
        var r = S.ucc.piperIds(s, cfg.phoneme_id_map || {});
        ids = ids.concat(r.ids); if (r.missing && r.missing.length) missing = missing.concat(r.missing); ph += s + ' ';
      });
      if (!ids.length) return { audio: new Float32Array(0), sampleRate: sr, duration: 0, ms: 0, phonemes: ph, missing: missing };
      var vd = S.voicesDef[voice] || {}, ex = Math.max(0, Math.min(1, o.express || 0));
      /* کالیبراسیون محتاطانهٔ سرعت برای هر گوینده؛ rate کوچک‌تر یعنی اجرای آرام‌تر در Piper. */
      var paceScale = o.paceScale != null ? o.paceScale : (vd.paceScale != null ? vd.paceScale : 1);
      var rate = Math.max(0.6, Math.min(1.6, (o.rate || 1) * Math.max(0.7, Math.min(1.2, paceScale))));
      /* پرسشِ واژه‌پرسشی در فارسی پایان افتان دارد؛ فقط پرسش بله/خیر اندکی بالا می‌رود. */
      var qType = o.questionType || (pr.question ? 'polar' : 'none');
      var qShift = pr.question ? (qType === 'wh' ? -0.5 : 0.8) : 0;
      var pitch = Math.max(-9, Math.min(9, (o.pitch || 0) + qShift + (pr.exclaim ? 0.8 : 0))), ratio = 1 + pitch / 100;
      var ns = o.noiseScale != null ? o.noiseScale : (vd.noiseScale != null ? vd.noiseScale : (inf.noise_scale != null ? inf.noise_scale : 0.5));
      var nw = o.noiseW != null ? o.noiseW : (vd.noiseW != null ? vd.noiseW : (inf.noise_w != null ? inf.noise_w : 0.4));
      ns *= 1 + 0.3 * ex; nw *= 1 + 0.5 * ex;   /* هیجان بیشتر = تنوع آهنگ بیشتر */
      var ls = Math.max(0.7, Math.min(1.5, (o.lengthScale || 1) * (pr.lengthScale || 1))) / rate * ratio;
      var t0 = Date.now();
      return runModel(voice, ids, [ns, ls, nw]).then(function (r) {
        var y = polish(resample(r.data, ratio), sr, o.volume == null ? 1 : Math.max(0.3, Math.min(1.2, o.volume)));
        return { audio: y, sampleRate: sr, duration: y.length / sr, ms: Date.now() - t0, modelMs: r.ms, phonemes: ph.trim(), missing: missing, text: t };
      });
    });
  }

  function wavBlob(audio, sr) {
    var n = audio.length, buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf), i;
    function ws(o, s) { for (var k = 0; k < s.length; k++) dv.setUint8(o + k, s.charCodeAt(k)); }
    ws(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); ws(36, 'data'); dv.setUint32(40, n * 2, true);
    for (i = 0; i < n; i++) { var v = Math.max(-1, Math.min(1, audio[i])); dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true); }
    return new Blob([buf], { type: 'audio/wav' });
  }

  root.NeuralTTS = {
    get voices() { return VOICES; }, state: S,
    build: '4.1.4',   /* با APP_BUILD در index.html یکسان است؛ اگر نخواند، صفحه کد قدیمی را از حافظهٔ نهان گرفته است */
    uncache: uncache,
    init: initRuntime, ensureVoice: ensureVoice, synth: synth, phonemize: toPhonemes, normalize: normalize, cleanText: cleanText, splitClauses: splitClauses, wavBlob: wavBlob,
    on: function (f) { S.listeners.push(f); return function () { S.listeners = S.listeners.filter(function (x) { return x !== f; }); }; },
    voice: function (id) { return VOICES.filter(function (x) { return x.id === id; })[0]; },
    isReady: function (id) { return !!S.sessions[id]; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
