import assert from 'node:assert/strict';
import * as whisper from '../lib/asr/whisper/index.js';

const modelUrl = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/362722b3fdcd2300b58a8286933ead1c48619667/ggml-base-q5_1.bin?download=true';
const cacheName = 'shahr-advisor-asr-v2';
const modelBytes = new Uint8Array(4096);
new DataView(modelBytes.buffer).setUint32(0, 0x67676d6c, true);
const cacheEntries = new Map([[modelUrl, new Response(modelBytes, {
  status: 200,
  headers: { 'content-type': 'application/octet-stream', 'content-length': String(modelBytes.byteLength) }
})]]);
const cachedModel = {
  async match(key) {
    const response = cacheEntries.get(String(key));
    return response ? response.clone() : null;
  },
  async put(key, response) { cacheEntries.set(String(key), response.clone()); }
};
const fsFiles = new Map();
const calls = { init: null, transcript: null, freed: 0, downloads: 0 };
const originalLocation = globalThis.location;
const originalCaches = globalThis.caches;
const originalFetch = globalThis.fetch;

globalThis.location = { href: 'https://moshaver.example/' };
globalThis.caches = { async open(name) { assert.equal(name, cacheName); return cachedModel; } };
globalThis.fetch = async () => {
  calls.downloads += 1;
  throw new Error('ASR model/audio must be served from the verified cache in this test');
};

// Exercise the real package loader/context API against a stub WASM boundary;
// this verifies Cache Storage and transcribeData wiring, not ASR accuracy.
const runtime = {
  FS: {
    analyzePath(path) { return { exists: fsFiles.has(path) }; },
    mkdir() {},
    writeFile(path, bytes) { fsFiles.set(path, new Uint8Array(bytes)); }
  },
  __wasm_maximum_memory_bytes() { return 128 * 1024 * 1024; },
  __wasm_init_whisper(modelPath, useGpu, flash, dtwPreset, dtwTop) {
    calls.init = { modelPath, useGpu, flash, dtwPreset, dtwTop };
    return { ok: true, id: 19, dtw: false };
  },
  __wasm_transcribe(id, audio, options) {
    calls.transcript = { id, audio, options };
    return { ok: true, result: 'سلام، رونویسی فقط روی دستگاه انجام شد.' };
  },
  __wasm_free_whisper(id) { calls.freed += 1; return { ok: true, id }; }
};

try {
  whisper.configureWasm({
    worker: false,
    threads: false,
    moduleFactory: async () => runtime,
    modelCacheName: cacheName
  });

  const context = await whisper.initWhisper({
    filePath: modelUrl,
    modelUrl,
    useGpu: false,
    worker: false,
    cacheModel: true,
    modelCacheName: cacheName,
    modelCacheKey: modelUrl,
    maxModelBytes: modelBytes.byteLength
  });

  assert.ok(calls.init);
  assert.ok(calls.init.modelPath.startsWith('/models/whisper-'));
  assert.equal(calls.init.useGpu, false);
  assert.equal(calls.downloads, 0, 'the runtime must read the pre-cached model rather than fetch it again');
  const metadata = context.getModelInfo();
  assert.equal(metadata.cacheHit, true);
  assert.equal(metadata.cacheName, cacheName);
  assert.equal(metadata.cacheKey, modelUrl);
  assert.deepEqual(Array.from(fsFiles.get(metadata.wasmFilePath)), Array.from(modelBytes));

  const input = new Float32Array(16000);
  input.fill(0.125);
  const operation = context.transcribeData(input, { language: 'fa', maxThreads: 1 });
  const result = await operation.promise;
  assert.equal(result.result, 'سلام، رونویسی فقط روی دستگاه انجام شد.');
  assert.equal(calls.transcript.id, 19);
  assert.equal(calls.transcript.options.language, 'fa');
  assert.equal(calls.transcript.options.maxThreads, 1);
  assert.equal(calls.transcript.audio.length, 16000);
  assert.ok(calls.transcript.audio.every(sample => sample === 0.125));
  assert.equal(calls.downloads, 0, 'transcribeData must not issue any audio or model request');

  await context.release();
  assert.equal(calls.freed, 1);
  console.log('whisper-runtime: real ESM API loaded fixture bytes from Cache Storage and forwarded fa/16 kHz samples to a mocked WASM runtime; no network');
} finally {
  if (originalLocation === undefined) delete globalThis.location; else globalThis.location = originalLocation;
  if (originalCaches === undefined) delete globalThis.caches; else globalThis.caches = originalCaches;
  if (originalFetch === undefined) delete globalThis.fetch; else globalThis.fetch = originalFetch;
}
