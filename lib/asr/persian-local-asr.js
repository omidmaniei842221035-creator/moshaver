/*!
 * Local Persian ASR service for moshaver.
 * Audio is captured with getUserMedia and passed to a same-origin Whisper.cpp WASM worker.
 * The only remote request made by this module is the optional first-time model download.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.PersianLocalASR = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root) {
  'use strict';

  var MODEL_ID = 'whisper-base-q5_1-fa';
  var MODEL_REVISION = '362722b3fdcd2300b58a8286933ead1c48619667';
  var MODEL_SHA256 = '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898';
  var MODEL_BYTES = 59707625;
  var MODEL_URL = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/' + MODEL_REVISION + '/ggml-base-q5_1.bin?download=true';
  var MODEL_CACHE = 'shahr-advisor-asr-v2';
  var MODEL_CACHE_HEADER = 'x-moshaver-asr-model';
  var MODEL_CACHE_BYTES_HEADER = 'x-moshaver-asr-bytes';
  var MODEL_MIN_BYTES = MODEL_BYTES;
  var MODEL_MAX_BYTES = MODEL_BYTES;
  var MODEL_ESTIMATE_BYTES = MODEL_BYTES;
  var SAMPLE_RATE = 16000;
  var MODEL_MAGIC = 0x67676d6c;
  var modelInstalled = false;
  var whisperApiPromise = null;
  var modelContext = null;
  var modelContextPromise = null;
  var modelDownloadPromise = null;
  var activeSession = null;
  var scriptUrl = '';

  try {
    scriptUrl = root.document && root.document.currentScript && root.document.currentScript.src || '';
    if (!scriptUrl && root.location && root.location.href) {
      scriptUrl = new URL('lib/asr/persian-local-asr.js', root.location.href).href;
    }
  } catch (e) {}

  function asrError(code, message, cause) {
    var error = new Error(message || code);
    error.name = 'PersianLocalASRError';
    error.code = code;
    if (cause) error.cause = cause;
    return error;
  }

  function getSupportIssue() {
    var location = root.location;
    var protocol = location && location.protocol;
    var localHost = location && /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname || '');
    if (!location || (protocol !== 'https:' && !(protocol === 'http:' && localHost))) return 'INSECURE_CONTEXT';
    if (root.isSecureContext === false) return 'INSECURE_CONTEXT';
    if (typeof root.WebAssembly === 'undefined' || typeof root.Worker !== 'function') return 'UNSUPPORTED';
    if (!root.crypto || !root.crypto.subtle || typeof root.crypto.subtle.digest !== 'function') return 'INTEGRITY_UNAVAILABLE';
    if (!root.navigator || !root.navigator.mediaDevices || typeof root.navigator.mediaDevices.getUserMedia !== 'function') return 'MIC_UNAVAILABLE';
    if (!root.AudioContext && !root.webkitAudioContext) return 'AUDIO_UNAVAILABLE';
    if (!root.caches || typeof root.caches.open !== 'function' || typeof root.fetch !== 'function' || typeof root.Response !== 'function') return 'CACHE_UNAVAILABLE';
    return '';
  }

  function assetUrl(relative) {
    if (!scriptUrl) throw asrError('UNSUPPORTED', 'The local ASR assets could not be located.');
    return new URL(relative, scriptUrl).href;
  }

  function whisperApi() {
    if (!whisperApiPromise) {
      whisperApiPromise = import(assetUrl('./whisper/index.js')).then(function (api) {
        api.configureWasm({
          worker: true,
          threads: false,
          indexScriptUrl: assetUrl('./whisper/index.js'),
          jsPath: assetUrl('./whisper/wasm/whisper-node.js'),
          wasmPath: assetUrl('./whisper/wasm/whisper-node.wasm'),
          workerPath: assetUrl('./whisper/worker.js'),
          modelCacheName: MODEL_CACHE
        });
        return api;
      }).catch(function (error) {
        whisperApiPromise = null;
        throw error;
      });
    }
    return whisperApiPromise;
  }

  function report(callback, data) {
    if (typeof callback !== 'function') return;
    try { callback(data); } catch (e) {}
  }

  function cacheStorage() {
    if (!root.caches || typeof root.caches.open !== 'function') {
      throw asrError('CACHE_UNAVAILABLE', 'Persistent browser storage is not available for the local speech model.');
    }
    return root.caches;
  }

  async function getModelStatus() {
    var issue = getSupportIssue();
    if (issue) return { supported: false, reason: issue, installed: false, loaded: !!modelContext, modelId: MODEL_ID, estimatedBytes: MODEL_ESTIMATE_BYTES };
    try {
      var cache = await cacheStorage().open(MODEL_CACHE);
      var response = await cache.match(MODEL_URL);
      var installed = !!response && response.headers.get(MODEL_CACHE_HEADER) === MODEL_ID;
      var bytes = response ? Number(response.headers.get(MODEL_CACHE_BYTES_HEADER) || response.headers.get('content-length') || 0) : 0;
      if (installed && (!Number.isFinite(bytes) || bytes < MODEL_MIN_BYTES || bytes > MODEL_MAX_BYTES)) {
        await cache.delete(MODEL_URL);
        installed = false;
        bytes = 0;
      }
      modelInstalled = installed;
      return { supported: true, reason: '', installed: installed, loaded: !!modelContext, bytes: bytes, modelId: MODEL_ID, estimatedBytes: MODEL_ESTIMATE_BYTES };
    } catch (error) {
      return { supported: false, reason: 'CACHE_UNAVAILABLE', installed: false, loaded: !!modelContext, modelId: MODEL_ID, estimatedBytes: MODEL_ESTIMATE_BYTES, error: error };
    }
  }

  async function ensureModelContext(onProgress) {
    if (modelContext) return modelContext;
    if (modelContextPromise) return modelContextPromise;
    modelContextPromise = (async function () {
      var status = await getModelStatus();
      if (!status.supported) throw asrError(status.reason || 'UNSUPPORTED', describeError(status.reason));
      if (!status.installed) throw asrError('MODEL_REQUIRED', 'Download the local Persian speech model before starting the microphone.');
      report(onProgress, { phase: 'loading', progress: null, bytes: status.bytes || MODEL_ESTIMATE_BYTES });
      var api = await whisperApi();
      var context = await api.initWhisper({
        filePath: MODEL_URL,
        modelUrl: MODEL_URL,
        useGpu: false,
        worker: true,
        cacheModel: true,
        modelCacheName: MODEL_CACHE,
        modelCacheKey: MODEL_URL,
        maxModelBytes: MODEL_MAX_BYTES
      });
      modelContext = context;
      report(onProgress, { phase: 'ready', progress: 100, bytes: status.bytes || MODEL_ESTIMATE_BYTES });
      return context;
    })().catch(function (error) {
      modelContextPromise = null;
      throw error;
    }).then(function (context) {
      modelContextPromise = null;
      return context;
    });
    return modelContextPromise;
  }

  function combineChunks(chunks, total) {
    var bytes = new Uint8Array(total);
    var offset = 0;
    chunks.forEach(function (chunk) { bytes.set(chunk, offset); offset += chunk.byteLength; });
    return bytes;
  }

  function validateModelBytes(bytes) {
    if (!bytes || bytes.byteLength !== MODEL_BYTES) {
      throw asrError('MODEL_INVALID', 'The downloaded Persian speech model has an unexpected size; it was not installed.');
    }
    var magic = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
    if (magic !== MODEL_MAGIC) throw asrError('MODEL_INVALID', 'The downloaded file is not a valid Whisper.cpp model; it was not installed.');
  }

  async function verifyModelBytes(bytes) {
    validateModelBytes(bytes);
    var source = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    var digest = await root.crypto.subtle.digest('SHA-256', source);
    var actual = Array.prototype.map.call(new Uint8Array(digest), function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
    if (actual !== MODEL_SHA256) throw asrError('MODEL_INVALID', 'The downloaded model failed its SHA-256 integrity check; it was not installed.');
    return true;
  }

  async function downloadModel(options) {
    options = options || {};
    if (modelDownloadPromise) return modelDownloadPromise;
    var issue = getSupportIssue();
    if (issue) throw asrError(issue, describeError(issue));
    modelDownloadPromise = (async function () {
      var existing = await getModelStatus();
      if (existing.installed) {
        report(options.onProgress, { phase: 'loading', progress: null, bytes: existing.bytes || MODEL_ESTIMATE_BYTES });
        var loaded = await ensureModelContext(options.onProgress);
        return { installed: true, loaded: true, bytes: existing.bytes, context: loaded };
      }

      report(options.onProgress, { phase: 'downloading', progress: 0, loaded: 0, total: 0 });
      var response;
      try {
        response = await root.fetch(MODEL_URL, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' });
      } catch (error) {
        throw asrError('MODEL_FETCH', 'Could not download the local speech model. Check the network connection and try again.', error);
      }
      if (!response || !response.ok || response.type === 'opaque') {
        throw asrError('MODEL_FETCH', 'The model host did not allow a verified model download (' + (response ? response.status : 'no response') + ').');
      }
      var headerTotal = Number(response.headers && response.headers.get('content-length') || 0);
      if (headerTotal && (headerTotal < MODEL_MIN_BYTES || headerTotal > MODEL_MAX_BYTES)) {
        throw asrError('MODEL_INVALID', 'The model host returned a file with an unexpected size.');
      }

      var chunks = [];
      var loadedBytes = 0;
      if (response.body && typeof response.body.getReader === 'function') {
        var reader = response.body.getReader();
        try {
          while (true) {
            var part = await reader.read();
            if (part.done) break;
            var chunk = part.value instanceof Uint8Array ? part.value : new Uint8Array(part.value);
            loadedBytes += chunk.byteLength;
            if (loadedBytes > MODEL_MAX_BYTES) throw asrError('MODEL_INVALID', 'The model download exceeded the expected maximum size.');
            chunks.push(chunk);
            report(options.onProgress, { phase: 'downloading', progress: headerTotal ? Math.min(99, loadedBytes / headerTotal * 100) : null, loaded: loadedBytes, total: headerTotal });
          }
        } finally {
          try { reader.releaseLock(); } catch (e) {}
        }
      } else {
        var buffer = await response.arrayBuffer();
        loadedBytes = buffer.byteLength;
        if (loadedBytes > MODEL_MAX_BYTES) throw asrError('MODEL_INVALID', 'The model download exceeded the expected maximum size.');
        chunks.push(new Uint8Array(buffer));
        report(options.onProgress, { phase: 'downloading', progress: headerTotal ? Math.min(99, loadedBytes / headerTotal * 100) : null, loaded: loadedBytes, total: headerTotal });
      }
      if (headerTotal && loadedBytes !== headerTotal) throw asrError('MODEL_INVALID', 'The model download was incomplete and was not installed.');
      var modelBytes = combineChunks(chunks, loadedBytes);
      await verifyModelBytes(modelBytes);

      var cache;
      try {
        cache = await cacheStorage().open(MODEL_CACHE);
        await cache.put(MODEL_URL, new root.Response(modelBytes, {
          status: 200,
          headers: {
            'content-type': 'application/octet-stream',
            'content-length': String(modelBytes.byteLength),
            [MODEL_CACHE_HEADER]: MODEL_ID,
            [MODEL_CACHE_BYTES_HEADER]: String(modelBytes.byteLength)
          }
        }));
      } catch (error) {
        throw asrError('CACHE_FAILED', 'The model downloaded but could not be saved for offline use. Check browser storage and try again.', error);
      }
      modelInstalled = true;
      try {
        if (root.navigator && root.navigator.storage && typeof root.navigator.storage.persist === 'function') await root.navigator.storage.persist();
      } catch (e) {}

      var loadedContext;
      try {
        loadedContext = await ensureModelContext(options.onProgress);
      } catch (error) {
        /* Keep a valid model in the cache if this device cannot allocate it now. */
        throw asrError(error && error.code || 'MODEL_LOAD', 'The model is saved locally, but this device could not load it into memory: ' + (error && error.message || 'unknown error'), error);
      }
      report(options.onProgress, { phase: 'ready', progress: 100, loaded: modelBytes.byteLength, total: modelBytes.byteLength });
      return { installed: true, loaded: true, bytes: modelBytes.byteLength, context: loadedContext };
    })().finally(function () {
      modelDownloadPromise = null;
    });
    return modelDownloadPromise;
  }

  function describeError(code) {
    switch (code) {
      case 'INSECURE_CONTEXT': return 'تشخیص محلی به نشانی HTTPS یا localhost نیاز دارد؛ فایل index.html را مستقیم باز نکنید. از نصب‌کنندهٔ محلی برنامه استفاده کنید.';
      case 'UNSUPPORTED': return 'این مرورگر WebAssembly Worker لازم برای مدل محلی را پشتیبانی نمی‌کند.';
      case 'INTEGRITY_UNAVAILABLE': return 'مرورگر امکان بررسی رمزنگاری‌شدهٔ یکپارچگی مدل را نمی‌دهد؛ از مرورگر به‌روز و نشانی HTTPS استفاده کنید.';
      case 'MIC_UNAVAILABLE': return 'دسترسی میکروفون در این مرورگر/نشانی امن در دسترس نیست؛ مجوز میکروفون را بررسی کنید.';
      case 'AUDIO_UNAVAILABLE': return 'ضبط صوت محلی در این مرورگر پشتیبانی نمی‌شود.';
      case 'CACHE_UNAVAILABLE': return 'حافظهٔ پایدار مرورگر در دسترس نیست؛ نشانی برنامه و فضای ذخیره‌سازی را بررسی کنید.';
      case 'MODEL_REQUIRED': return 'برای تشخیص محلی، ابتدا دکمهٔ دریافت مدل فارسی را بزنید. هیچ صدایی به سرویس بیرونی فرستاده نمی‌شود.';
      case 'MODEL_FETCH': return 'دریافت مدل محلی ناموفق بود؛ اتصال اینترنت را بررسی کنید و دوباره تلاش کنید. صوت ضبط‌شده ارسال نمی‌شود.';
      case 'MODEL_INVALID': return 'فایل مدل کامل یا معتبر نیست؛ دادهٔ ناقص نصب نشد. دوباره دریافت کنید.';
      case 'CACHE_FAILED': return 'مدل دریافت شد، اما مرورگر نتوانست آن را برای کار آفلاین نگه دارد. فضای ذخیره‌سازی را بررسی کنید.';
      case 'NO_SPEECH': return 'گفتاری تشخیص داده نشد؛ نزدیک‌تر به میکروفون صحبت کنید یا دوباره تلاش کنید.';
      case 'MIC_PERMISSION': return 'دسترسی میکروفون داده نشد یا میکروفون در دسترس نیست؛ مجوز مرورگر و دستگاه ورودی را بررسی کنید.';
      case 'AUDIO_DECODE': return 'راه‌اندازی ضبط صوت محلی ممکن نشد؛ دوباره تلاش کنید یا متن را دستی وارد کنید.';
      case 'CANCELLED': return 'ضبط یا تشخیص متوقف شد.';
      default: return 'تشخیص محلی فارسی ناموفق بود: ' + String(code || 'خطای ناشناخته');
    }
  }

  function normalizeText(text) {
    return String(text == null ? '' : text).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function concatSamples(chunks) {
    var total = chunks.reduce(function (sum, chunk) { return sum + chunk.length; }, 0);
    var samples = new Float32Array(total);
    var offset = 0;
    chunks.forEach(function (chunk) { samples.set(chunk, offset); offset += chunk.length; });
    return samples;
  }

  function resampleMono(input, sourceRate, targetRate) {
    if (!(input instanceof Float32Array)) input = new Float32Array(input || []);
    sourceRate = Number(sourceRate) || targetRate;
    targetRate = Number(targetRate) || SAMPLE_RATE;
    if (!input.length || sourceRate === targetRate) return input;
    var ratio = sourceRate / targetRate;
    var outLength = Math.floor(input.length / ratio);
    var output = new Float32Array(outLength);
    for (var i = 0; i < outLength; i++) {
      var left = i * ratio;
      var right = (i + 1) * ratio;
      var pos = left;
      var sum = 0;
      var weight = 0;
      while (pos < right) {
        var index = Math.floor(pos);
        var next = Math.min(right, index + 1);
        var width = next - pos;
        sum += (input[index] || 0) * width;
        weight += width;
        pos = next;
      }
      output[i] = weight ? sum / weight : 0;
    }
    return output;
  }

  function safeCallback(session, name, value) {
    report(session.options[name], value);
  }

  function stopTracks(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    stream.getTracks().forEach(function (track) { try { track.stop(); } catch (e) {} });
  }

  function closeAudio(session) {
    if (!session || session.audioClosed) return;
    session.audioClosed = true;
    if (session.processor) {
      session.processor.onaudioprocess = null;
      try { session.processor.disconnect(); } catch (e) {}
    }
    if (session.source) try { session.source.disconnect(); } catch (e) {}
    if (session.mute) try { session.mute.disconnect(); } catch (e) {}
    stopTracks(session.stream);
    if (session.audioContext && session.audioContext.state !== 'closed') {
      try { var closing = session.audioContext.close(); if (closing && typeof closing.catch === 'function') closing.catch(function () {}); } catch (e) {}
    }
  }

  function setupCapture(session) {
    var context = session.audioContext;
    if (!context || typeof context.createMediaStreamSource !== 'function' || typeof context.createScriptProcessor !== 'function') {
      throw asrError('AUDIO_DECODE', describeError('AUDIO_DECODE'));
    }
    session.source = context.createMediaStreamSource(session.stream);
    session.processor = context.createScriptProcessor(4096, 1, 1);
    session.mute = context.createGain();
    session.mute.gain.value = 0;
    session.source.connect(session.processor);
    session.processor.connect(session.mute);
    session.mute.connect(context.destination);
    session.startedAt = Date.now();
    session.lastSpeechAt = 0;
    session.firstSpeechAt = 0;
    session.chunks = [];
    session.processor.onaudioprocess = function (event) {
      if (session.cancelled || !session.recording) return;
      var input = event.inputBuffer && event.inputBuffer.getChannelData ? event.inputBuffer.getChannelData(0) : null;
      if (!input || !input.length) return;
      session.chunks.push(new Float32Array(input));
      var energy = 0;
      for (var i = 0; i < input.length; i++) energy += input[i] * input[i];
      var rms = Math.sqrt(energy / input.length);
      var now = Date.now();
      if (rms >= session.threshold) {
        if (!session.firstSpeechAt) session.firstSpeechAt = now;
        session.lastSpeechAt = now;
      }
      var elapsed = now - session.startedAt;
      if (!session.firstSpeechAt && elapsed >= session.noSpeechMs) {
        session.finish(false, 'no-speech').catch(function () {});
      } else if (session.firstSpeechAt && now - session.lastSpeechAt >= session.silenceMs && now - session.firstSpeechAt >= session.minSpeechMs) {
        session.finish(true, 'silence').catch(function () {});
      } else if (elapsed >= session.maxDurationMs) {
        session.finish(true, 'maximum-duration').catch(function () {});
      }
      var output = event.outputBuffer && event.outputBuffer.getChannelData ? event.outputBuffer.getChannelData(0) : null;
      if (output && typeof output.fill === 'function') output.fill(0);
    };
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      return context.resume();
    }
    return Promise.resolve();
  }

  function makeSession(options) {
    var session = {
      options: options,
      stream: null,
      audioContext: null,
      source: null,
      processor: null,
      mute: null,
      chunks: [],
      recording: false,
      cancelled: false,
      audioClosed: false,
      finishPromise: null,
      contextPromise: null,
      transcriptionStop: null,
      startedAt: 0,
      firstSpeechAt: 0,
      lastSpeechAt: 0,
      threshold: Math.max(0.004, Number(options.energyThreshold) || 0.008),
      silenceMs: Math.max(700, Number(options.silenceMs) || 1500),
      noSpeechMs: Math.max(3000, Number(options.noSpeechMs) || 10000),
      maxDurationMs: Math.max(5000, Number(options.maxDurationMs) || 30000),
      minSpeechMs: Math.max(100, Number(options.minSpeechMs) || 250)
    };
    session.finish = function (shouldTranscribe, reason) { return finishSession(session, shouldTranscribe, reason); };
    session.stop = function () { return session.finish(true, 'manual'); };
    session.cancel = function () {
      session.cancelled = true;
      if (session.transcriptionStop) {
        try { session.transcriptionStop(); } catch (e) {}
      }
      closeAudio(session);
      if (activeSession === session) activeSession = null;
      if (session.finishPromise) return session.finishPromise.catch(function () {});
      return Promise.resolve({ text: '', cancelled: true });
    };
    return session;
  }

  async function finishSession(session, shouldTranscribe, reason) {
    if (session.finishPromise) return session.finishPromise;
    session.recording = false;
    closeAudio(session);
    if (!shouldTranscribe || session.cancelled) {
      if (activeSession === session) activeSession = null;
      if (!session.cancelled && reason === 'no-speech') {
        var noSpeech = asrError('NO_SPEECH', describeError('NO_SPEECH'));
        safeCallback(session, 'onError', noSpeech);
        throw noSpeech;
      }
      return { text: '', cancelled: true, reason: reason };
    }
    session.finishPromise = (async function () {
      var rate = session.audioContext && session.audioContext.sampleRate || SAMPLE_RATE;
      var samples = concatSamples(session.chunks || []);
      session.chunks = [];
      if (!samples.length) throw asrError('NO_SPEECH', describeError('NO_SPEECH'));
      var mono = resampleMono(samples, rate, SAMPLE_RATE);
      if (mono.length < SAMPLE_RATE / 3) throw asrError('NO_SPEECH', describeError('NO_SPEECH'));
      if (session.cancelled) throw asrError('CANCELLED', describeError('CANCELLED'));
      safeCallback(session, 'onStatus', { phase: 'transcribing', reason: reason, progress: 0 });
      var context = await session.contextPromise;
      if (session.cancelled) throw asrError('CANCELLED', describeError('CANCELLED'));
      var operation = context.transcribeData(mono, {
        language: 'fa',
        temperature: 0,
        maxThreads: 1,
        noSpeechThold: 0.6,
        onProgress: function (progress) {
          safeCallback(session, 'onStatus', { phase: 'transcribing', reason: reason, progress: Number(progress) || 0 });
        }
      });
      session.transcriptionStop = operation && operation.stop;
      var result = await operation.promise;
      if (session.cancelled || result && result.isAborted) throw asrError('CANCELLED', describeError('CANCELLED'));
      var text = normalizeText(result && result.result || (result && result.segments || []).map(function (part) { return part.text || ''; }).join(' '));
      if (!text) throw asrError('NO_SPEECH', describeError('NO_SPEECH'));
      safeCallback(session, 'onStatus', { phase: 'complete', progress: 100, reason: reason });
      safeCallback(session, 'onTranscript', text);
      return { text: text, result: result, reason: reason };
    })().catch(function (error) {
      if (!session.cancelled) safeCallback(session, 'onError', error);
      throw error;
    }).finally(function () {
      session.transcriptionStop = null;
      if (activeSession === session) activeSession = null;
    });
    return session.finishPromise;
  }

  function makeAudioContext() {
    var Constructor = root.AudioContext || root.webkitAudioContext;
    try { return new Constructor({ sampleRate: SAMPLE_RATE, latencyHint: 'interactive' }); }
    catch (e) { return new Constructor(); }
  }

  function startListening(options) {
    options = options || {};
    var issue = getSupportIssue();
    if (issue) return Promise.reject(asrError(issue, describeError(issue)));
    if (activeSession) return Promise.reject(asrError('BUSY', 'Another local microphone session is already active.'));

    var begin = function () {
      var session = makeSession(options);
      var AudioContextConstructor = root.AudioContext || root.webkitAudioContext;
      try { session.audioContext = makeAudioContext(); }
      catch (error) { return Promise.reject(asrError('AUDIO_DECODE', describeError('AUDIO_DECODE'), error)); }
      var micPromise;
      try {
        micPromise = root.navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
      } catch (error) {
        try { session.audioContext.close(); } catch (e) {}
        return Promise.reject(asrError('MIC_PERMISSION', describeError('MIC_PERMISSION'), error));
      }
      activeSession = session;
      report(options.onStatus, { phase: 'preparing' });
      session.contextPromise = ensureModelContext(function (progress) {
        report(options.onStatus, { phase: 'loading', progress: progress.progress });
      });
      session.startPromise = Promise.resolve(micPromise).then(function (stream) {
        session.stream = stream;
        if (session.cancelled) {
          stopTracks(stream); closeAudio(session);
          throw asrError('CANCELLED', describeError('CANCELLED'));
        }
        return session.contextPromise.then(function () {
          if (session.cancelled) {
            closeAudio(session);
            throw asrError('CANCELLED', describeError('CANCELLED'));
          }
          return setupCapture(session);
        });
      }, function (error) {
        throw asrError('MIC_PERMISSION', describeError('MIC_PERMISSION'), error);
      }).then(function () {
        if (session.cancelled) throw asrError('CANCELLED', describeError('CANCELLED'));
        session.recording = true;
        report(options.onStatus, { phase: 'listening' });
        return session;
      }).catch(function (error) {
        closeAudio(session);
        if (activeSession === session) activeSession = null;
        throw error && error.code ? error : asrError('AUDIO_DECODE', describeError('AUDIO_DECODE'), error);
      });
      session.startPromise.cancel = session.cancel;
      return session.startPromise;
    };

    if (modelInstalled) return begin();
    var pendingSession = null;
    var cancelledBeforeBegin = false;
    var waiting = getModelStatus().then(function (status) {
      if (cancelledBeforeBegin) throw asrError('CANCELLED', describeError('CANCELLED'));
      if (!status.supported) throw asrError(status.reason || 'UNSUPPORTED', describeError(status.reason));
      if (!status.installed) throw asrError('MODEL_REQUIRED', describeError('MODEL_REQUIRED'));
      var pending = begin();
      pendingSession = activeSession;
      return pending;
    });
    waiting.cancel = function () {
      cancelledBeforeBegin = true;
      if (pendingSession) return pendingSession.cancel();
      return Promise.resolve({ text: '', cancelled: true });
    };
    return waiting;
  }

  async function removeModel() {
    if (activeSession) await activeSession.cancel();
    if (modelContextPromise) {
      try { await modelContextPromise; } catch (e) {}
      modelContextPromise = null;
    }
    if (modelContext) {
      try { await modelContext.release(); } catch (e) {}
      modelContext = null;
    }
    try { await cacheStorage().delete(MODEL_CACHE); }
    catch (error) { throw asrError('CACHE_FAILED', 'Could not remove the locally stored speech model.', error); }
    modelInstalled = false;
    return { installed: false, modelId: MODEL_ID };
  }

  return {
    modelId: MODEL_ID,
    modelRevision: MODEL_REVISION,
    modelUrl: MODEL_URL,
    modelSha256: MODEL_SHA256,
    modelBytes: MODEL_BYTES,
    modelCacheName: MODEL_CACHE,
    sampleRate: SAMPLE_RATE,
    estimatedModelBytes: MODEL_ESTIMATE_BYTES,
    getModelStatus: getModelStatus,
    downloadModel: downloadModel,
    prepareModel: ensureModelContext,
    removeModel: removeModel,
    startListening: startListening,
    describeError: describeError,
    normalizeText: normalizeText,
    resampleMono: resampleMono,
    validateModelBytes: validateModelBytes,
    verifyModelBytes: verifyModelBytes
  };
});
