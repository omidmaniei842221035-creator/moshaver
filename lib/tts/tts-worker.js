/* ============================================================================
 * tts-worker.js — رشتهٔ پردازش صدای عصبی (Web Worker)
 * روی http/https این فایل مستقیماً به‌عنوان Worker اجرا می‌شود.
 * در حالت باز کردن مستقیم فایل (file://) ساخت Worker از روی فایل مجاز نیست؛ پس همین فایل به‌صورت یک
 * اسکریپت معمولی بارگذاری می‌شود و کد آن درون یک Worker از نوع Blob قرار می‌گیرد.
 * ========================================================================== */
(function (root) {
  'use strict';
  function workerMain() {
    var ort = null, sess = {}, realFetch = null, wasmBytes = null, wasmUrl = null;
    /* موتور اجرای مدل، هستهٔ WebAssembly را با fetch می‌خواهد. اینجا همان بایت‌هایی که از صفحه رسیده‌اند به آن داده می‌شود
       تا هیچ درخواستی به شبکه فرستاده نشود و خطای «Failed to fetch» نتواند صدای عصبی را از کار بیندازد. */
    function installWasm(bytes, url) {
      wasmBytes = bytes; if (url) wasmUrl = url;
      if (realFetch) return;
      realFetch = typeof self.fetch === 'function' ? self.fetch.bind(self) : null;
      self.fetch = function (input, init) {
        var url = typeof input === 'string' ? input : (input && input.url) || String(input);
        if (wasmBytes && (url === wasmUrl || /ort-wasm[^/]*\.wasm(\?|$)/.test(url))) {
          return Promise.resolve(new Response(wasmBytes, { status: 200, headers: { 'Content-Type': 'application/wasm' } }));
        }
        if (realFetch) return realFetch(input, init);
        return Promise.reject(new TypeError('Failed to fetch'));
      };
    }
    self.onmessage = function (e) {
      var m = e.data;
      if (m.type === 'init') {
        try {
          if (m.wasm) installWasm(m.wasm, m.wasmUrl);
          if (!ort) {
            importScripts(m.ortJs);
            ort = self.ort;
            /* نشانی‌ها فقط پشتیبان‌اند؛ در حالت عادی هسته از بایت‌های درون حافظه خوانده می‌شود */
            ort.env.wasm.wasmPaths = { 'ort-wasm-simd.wasm': wasmUrl || 'ort-wasm-simd.wasm', 'ort-wasm-simd-threaded.wasm': wasmUrl || 'ort-wasm-simd-threaded.wasm', 'ort-wasm.wasm': wasmUrl || 'ort-wasm.wasm', 'ort-wasm-threaded.wasm': wasmUrl || 'ort-wasm-threaded.wasm' };
            ort.env.wasm.numThreads = 1; ort.env.wasm.simd = true; ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
          }
          ort.InferenceSession.create(m.model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }).then(function (s) {
            sess[m.voice] = s; self.postMessage({ type: 'ready', voice: m.voice });
          }, function (err) {
            self.postMessage({ type: 'error', voice: m.voice, message: 'مدل صدا راه‌اندازی نشد' + (err && err.message ? ' (' + err.message + ')' : '') });
          });
        } catch (err) { self.postMessage({ type: 'error', voice: m.voice, message: String(err && err.message || err) }); }
      } else if (m.type === 'synth') {
        var t0 = Date.now(), n = m.ids.length, big = new BigInt64Array(n), i;
        for (i = 0; i < n; i++) big[i] = BigInt(m.ids[i]);
        var feeds = {
          input: new ort.Tensor('int64', big, [1, n]),
          input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(n)]), [1]),
          scales: new ort.Tensor('float32', new Float32Array(m.scales), [3])
        };
        sess[m.voice].run(feeds).then(function (res) {
          var copy = new Float32Array(res.output.data);
          self.postMessage({ type: 'audio', id: m.id, data: copy, ms: Date.now() - t0 }, [copy.buffer]);
        }, function (err) { self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) }); });
      }
    };
  }
  root.TTS_WORKER_MAIN = workerMain;
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) workerMain();
})(typeof self !== 'undefined' ? self : this);
