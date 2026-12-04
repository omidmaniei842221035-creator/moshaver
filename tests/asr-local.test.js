'use strict';

// The test substitutes only the ESM import boundary and shrinks the pinned
// binary fixture. All capture, cache, hashing, resampling, cancellation, and
// transcription logic under test is otherwise the production module source.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const REAL_MODEL_BYTES = 59707625;
const REAL_MODEL_SHA256 = '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898';
const FIXTURE_BYTES = 4096;
const fixture = new Uint8Array(FIXTURE_BYTES);
new DataView(fixture.buffer).setUint32(0, 0x67676d6c, true);
const fixtureSha256 = crypto.createHash('sha256').update(fixture).digest('hex');
const originalSource = fs.readFileSync(path.join(__dirname, '..', 'lib/asr/persian-local-asr.js'), 'utf8');

function createCacheStorage() {
  const entries = new Map();
  const normalizeKey = key => typeof key === 'string' ? new URL(key).href : key.url;
  const cache = {
    async match(key) {
      const response = entries.get(normalizeKey(key));
      return response ? response.clone() : null;
    },
    async put(key, response) {
      entries.set(normalizeKey(key), response.clone());
    },
    async delete(key) {
      return entries.delete(normalizeKey(key));
    }
  };
  return {
    entries,
    cache,
    async open(name) {
      assert.equal(name, 'shahr-advisor-asr-v2');
      return cache;
    },
    async delete(name) {
      assert.equal(name, 'shahr-advisor-asr-v2');
      entries.clear();
      return true;
    }
  };
}

function makeAudioHarness(options = {}) {
  const bytes = options.bytes || fixture;
  const expectedHash = options.expectedHash || fixtureSha256;
  const cacheStorage = createCacheStorage();
  const networkRequests = [];
  const whisperCalls = { configure: null, init: null, transcribe: null, release: 0 };
  const tracks = [];
  const audioContexts = [];
  let microphoneCalls = 0;
  let processor = null;

  class FakeAudioContext {
    constructor(config) {
      this.config = config;
      this.state = 'running';
      this.sampleRate = 48000;
      this.destination = {};
      audioContexts.push(this);
    }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() {
      processor = { connect() {}, disconnect() {}, onaudioprocess: null };
      return processor;
    }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    async close() { this.state = 'closed'; }
    async resume() { this.state = 'running'; }
  }

  const whisperApi = {
    configureWasm(config) { whisperCalls.configure = config; },
    async initWhisper(config) {
      whisperCalls.init = config;
      return {
        transcribeData(audio, transcribeOptions) {
          whisperCalls.transcribe = { audio, options: transcribeOptions };
          return {
            stop() {},
            promise: Promise.resolve({ result: 'سلام از دستگاه', segments: [] })
          };
        },
        async release() { whisperCalls.release += 1; }
      };
    }
  };

  const sandbox = {
    document: { currentScript: { src: 'https://moshaver.example/lib/asr/persian-local-asr.js' } },
    location: { protocol: 'https:', hostname: 'moshaver.example', href: 'https://moshaver.example/' },
    URL,
    isSecureContext: true,
    WebAssembly,
    Worker: function FakeWorker() {},
    AudioContext: FakeAudioContext,
    crypto: crypto.webcrypto,
    Response,
    caches: cacheStorage,
    navigator: {
      mediaDevices: {
        getUserMedia() {
          microphoneCalls += 1;
          if (options.denyMicrophone) return Promise.reject(new Error('permission denied'));
          const track = { stopped: false, stop() { this.stopped = true; } };
          tracks.push(track);
          return Promise.resolve({ getTracks() { return [track]; } });
        }
      },
      storage: { async persist() { return true; } }
    },
    fetch(url, requestOptions) {
      networkRequests.push({ url: String(url), options: requestOptions });
      if (options.failFetch) return Promise.reject(new Error('offline'));
      return Promise.resolve(new Response(bytes, {
        status: 200,
        headers: { 'content-type': 'application/octet-stream', 'content-length': String(bytes.byteLength) }
      }));
    }
  };
  sandbox.window = sandbox;
  sandbox.__testImport = async specifier => {
    assert.equal(specifier, 'https://moshaver.example/lib/asr/whisper/index.js');
    return whisperApi;
  };
  vm.createContext(sandbox);

  const transformedSource = originalSource
    .replace(`var MODEL_SHA256 = '${REAL_MODEL_SHA256}';`, `var MODEL_SHA256 = '${expectedHash}';`)
    .replace(`var MODEL_BYTES = ${REAL_MODEL_BYTES};`, `var MODEL_BYTES = ${FIXTURE_BYTES};`)
    .replace("whisperApiPromise = import(assetUrl('./whisper/index.js')).then", "whisperApiPromise = root.__testImport(assetUrl('./whisper/index.js')).then");
  assert.notEqual(transformedSource, originalSource, 'the ESM import seam should be found');
  assert.ok(!transformedSource.includes('import(assetUrl('), 'tests must replace the production dynamic import boundary');
  vm.runInContext(transformedSource, sandbox, { filename: 'persian-local-asr.test.js' });

  return {
    api: sandbox.PersianLocalASR,
    cacheStorage,
    networkRequests,
    whisperCalls,
    tracks,
    audioContexts,
    get microphoneCalls() { return microphoneCalls; },
    get processor() { return processor; }
  };
}

(async function run() {
  const wasmBytes = fs.readFileSync(path.join(__dirname, '..', 'lib/asr/whisper/wasm/whisper-node.wasm'));
  const wasmModule = await WebAssembly.compile(wasmBytes);
  assert.ok(WebAssembly.Module.imports(wasmModule).length > 0);
  assert.ok(WebAssembly.Module.exports(wasmModule).length > 0);

  const harness = makeAudioHarness();
  const api = harness.api;
  assert.ok(api, 'ASR module should install its public API');

  const beforeInstall = await api.getModelStatus();
  assert.equal(beforeInstall.supported, true);
  assert.equal(beforeInstall.installed, false);
  await assert.rejects(api.startListening({}), error => error && error.code === 'MODEL_REQUIRED');
  assert.equal(harness.microphoneCalls, 0, 'microphone must remain untouched until a local model is installed');
  assert.equal(harness.networkRequests.length, 0, 'starting ASR must not initiate a model download or call a recognition API');

  const progress = [];
  const installed = await api.downloadModel({ onProgress: event => progress.push(event) });
  assert.equal(installed.installed, true);
  assert.equal(installed.loaded, true);
  assert.equal(installed.bytes, FIXTURE_BYTES);
  assert.equal(harness.networkRequests.length, 1, 'only the one-time model file may be fetched');
  assert.equal(harness.networkRequests[0].url, api.modelUrl);
  assert.equal(harness.networkRequests[0].options.mode, 'cors');
  assert.equal(harness.networkRequests[0].options.credentials, 'omit');
  assert.equal(harness.whisperCalls.configure.worker, true);
  assert.equal(harness.whisperCalls.configure.threads, false);
  assert.equal(harness.whisperCalls.init.filePath, api.modelUrl);
  assert.equal(harness.whisperCalls.init.modelCacheName, api.modelCacheName);
  assert.equal(harness.whisperCalls.init.modelCacheKey, api.modelUrl);
  assert.ok(progress.some(event => event.phase === 'downloading'));
  assert.ok(progress.some(event => event.phase === 'ready'));

  const cached = await harness.cacheStorage.cache.match(api.modelUrl);
  assert.ok(cached, 'verified model should be kept in Cache Storage for offline use');
  assert.equal(cached.headers.get('x-moshaver-asr-model'), api.modelId);
  assert.equal(Number(cached.headers.get('x-moshaver-asr-bytes')), FIXTURE_BYTES);
  assert.equal((await api.getModelStatus()).installed, true);

  const statuses = [];
  const transcripts = [];
  const session = await api.startListening({
    silenceMs: 700,
    onStatus: event => statuses.push(event),
    onTranscript: text => transcripts.push(text),
    onError: error => { throw error; }
  });
  assert.equal(harness.microphoneCalls, 1);
  assert.ok(harness.processor && typeof harness.processor.onaudioprocess === 'function');
  assert.ok(statuses.some(event => event.phase === 'listening'));

  const capturedSamples = new Float32Array(48000);
  capturedSamples.fill(0.1);
  const outputSamples = new Float32Array(48000);
  harness.processor.onaudioprocess({
    inputBuffer: { getChannelData() { return capturedSamples; } },
    outputBuffer: { getChannelData() { return outputSamples; } }
  });
  assert.ok(outputSamples.every(sample => sample === 0), 'monitor output must be muted');

  const result = await session.stop();
  assert.equal(result.text, 'سلام از دستگاه');
  assert.deepEqual(transcripts, ['سلام از دستگاه']);
  assert.equal(harness.whisperCalls.transcribe.options.language, 'fa');
  assert.equal(harness.whisperCalls.transcribe.options.maxThreads, 1);
  assert.equal(harness.whisperCalls.transcribe.audio.length, 16000, '48 kHz mic audio must be resampled to mono 16 kHz');
  assert.ok(harness.whisperCalls.transcribe.audio.every(sample => Math.abs(sample - 0.1) < 1e-6));
  assert.equal(harness.tracks[0].stopped, true, 'microphone tracks must stop after a completed turn');
  assert.equal(harness.audioContexts[0].state, 'closed');
  assert.equal(harness.networkRequests.length, 1, 'captured speech and transcription must cause no network request');

  let noSpeechError = null;
  const silentSession = await api.startListening({ onError: error => { noSpeechError = error; } });
  await assert.rejects(silentSession.finish(false, 'no-speech'), error => error && error.code === 'NO_SPEECH');
  assert.equal(noSpeechError && noSpeechError.code, 'NO_SPEECH', 'silence timeout must reset the consumer instead of leaving its mic UI stuck');
  assert.equal(harness.tracks[1].stopped, true);

  const denied = makeAudioHarness({ denyMicrophone: true });
  await denied.api.downloadModel({});
  await assert.rejects(denied.api.startListening({}), error => error && error.code === 'MIC_PERMISSION');

  await api.removeModel();
  assert.equal(harness.whisperCalls.release, 1);
  assert.equal((await api.getModelStatus()).installed, false);
  assert.equal(harness.cacheStorage.entries.size, 0);

  const corrupted = fixture.slice();
  corrupted[FIXTURE_BYTES - 1] ^= 1;
  const tampered = makeAudioHarness({ bytes: corrupted, expectedHash: fixtureSha256 });
  await assert.rejects(tampered.api.downloadModel({}), error => error && error.code === 'MODEL_INVALID' && /SHA-256/.test(error.message));
  assert.equal(tampered.cacheStorage.entries.size, 0, 'model integrity failure must never write to the offline cache');

  const invalidMagic = fixture.slice();
  new DataView(invalidMagic.buffer).setUint32(0, 0, true);
  const invalid = makeAudioHarness({ bytes: invalidMagic, expectedHash: crypto.createHash('sha256').update(invalidMagic).digest('hex') });
  await assert.rejects(invalid.api.downloadModel({}), error => error && error.code === 'MODEL_INVALID' && /Whisper/.test(error.message));
  assert.equal(invalid.cacheStorage.entries.size, 0);

  const offline = makeAudioHarness({ failFetch: true });
  await assert.rejects(offline.api.downloadModel({}), error => error && error.code === 'MODEL_FETCH');
  assert.equal(offline.cacheStorage.entries.size, 0);

  console.log('asr-local: pinned model fixture download/cache/hash verification, local microphone capture, mocked Persian transcript, silence cleanup, permission errors and no-audio-network policy passed');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
