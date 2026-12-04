var __import_meta_url=(document.currentScript&&document.currentScript.src)||location.href;
var Uccharan = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // stub-fs.js
  var stub_fs_exports = {};
  __export(stub_fs_exports, {
    readFile: () => readFile
  });
  async function readFile() {
    throw new Error("node:fs not available in browser");
  }
  var init_stub_fs = __esm({
    "stub-fs.js"() {
    }
  });

  // stub-crypto.js
  var stub_crypto_exports = {};
  __export(stub_crypto_exports, {
    webcrypto: () => webcrypto
  });
  var webcrypto;
  var init_stub_crypto = __esm({
    "stub-crypto.js"() {
      webcrypto = { subtle: null };
    }
  });

  // ../np/uccharan/package/index.js
  var index_exports = {};
  __export(index_exports, {
    LANGUAGES: () => LANGUAGES,
    PROFILES: () => PROFILES,
    SoundIndex: () => SoundIndex2,
    convertWordlist: () => convertWordlist2,
    createSoundIndex: () => createSoundIndex,
    hasMisaki: () => hasMisaki2,
    hasTranslit: () => hasTranslit2,
    init: () => init,
    isLoaded: () => isLoaded,
    kittenIds: () => kittenIds2,
    kokoroIds: () => kokoroIds2,
    languagesFor: () => languagesFor,
    loadKokoro: () => loadKokoro2,
    loadLanguage: () => loadLanguage,
    loadMisaki: () => loadMisaki2,
    loadStress: () => loadStress,
    loadTranslit: () => loadTranslit,
    loadWikipron: () => loadWikipron,
    matchTerms: () => matchTerms,
    matchaIds: () => matchaIds2,
    normalize: () => normalize,
    normalizeSync: () => normalizeSync,
    phonemize: () => phonemize,
    phonemizeSync: () => phonemizeSync,
    piperIds: () => piperIds,
    respell: () => respell2,
    transliterate: () => transliterate,
    transliterateSync: () => transliterateSync,
    version: () => version2
  });

  // ../np/uccharan/package/dist/uccharan_wasm.js
  var SoundIndex = class {
    __destroy_into_raw() {
      const ptr = this.__wbg_ptr;
      this.__wbg_ptr = 0;
      SoundIndexFinalization.unregister(this);
      return ptr;
    }
    free() {
      const ptr = this.__destroy_into_raw();
      wasm.__wbg_soundindex_free(ptr, 0);
    }
    /**
     * The corrected text with its changes, as JSON; options as JSON.
     * @param {string} text
     * @param {string} lang_tag
     * @param {string} options
     * @returns {string}
     */
    applyJson(text, lang_tag, options) {
      let deferred5_0;
      let deferred5_1;
      try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
          ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len0 = WASM_VECTOR_LEN;
          ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len1 = WASM_VECTOR_LEN;
          ptr2 = passStringToWasm0(options, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len2 = WASM_VECTOR_LEN;
        } catch (e) {
          if (ptr2) {
            wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
          }
          if (ptr1) {
            wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
          }
          if (ptr0) {
            wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
          }
          throw e;
        }
        wasm.soundindex_applyJson(retptr, this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr4 = r0;
        var len4 = r1;
        if (r3) {
          ptr4 = 0;
          len4 = 0;
          throw takeFromExternrefTable0(r2);
        }
        deferred5_0 = ptr4;
        deferred5_1 = len4;
        return getStringFromWasm0(ptr4, len4);
      } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred5_0, deferred5_1, 1);
      }
    }
    /**
     * Candidates as JSON; options as JSON.
     * @param {string} text
     * @param {string} lang_tag
     * @param {string} options
     * @returns {string}
     */
    findJson(text, lang_tag, options) {
      let deferred5_0;
      let deferred5_1;
      try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
          ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len0 = WASM_VECTOR_LEN;
          ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len1 = WASM_VECTOR_LEN;
          ptr2 = passStringToWasm0(options, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len2 = WASM_VECTOR_LEN;
        } catch (e) {
          if (ptr2) {
            wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
          }
          if (ptr1) {
            wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
          }
          if (ptr0) {
            wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
          }
          throw e;
        }
        wasm.soundindex_findJson(retptr, this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
        var ptr4 = r0;
        var len4 = r1;
        if (r3) {
          ptr4 = 0;
          len4 = 0;
          throw takeFromExternrefTable0(r2);
        }
        deferred5_0 = ptr4;
        deferred5_1 = len4;
        return getStringFromWasm0(ptr4, len4);
      } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
        wasm.__wbindgen_export3(deferred5_0, deferred5_1, 1);
      }
    }
    /**
     * Number of terms.
     * @returns {number}
     */
    get length() {
      const ret = wasm.soundindex_length(this.__wbg_ptr);
      return ret >>> 0;
    }
    /**
     * Build the index.
     * @param {string} vocabulary
     * @param {string} options
     */
    constructor(vocabulary, options) {
      try {
        const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
        let ptr0, len0, ptr1, len1;
        try {
          ptr0 = passStringToWasm0(vocabulary, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len0 = WASM_VECTOR_LEN;
          ptr1 = passStringToWasm0(options, wasm.__wbindgen_export, wasm.__wbindgen_export2);
          len1 = WASM_VECTOR_LEN;
        } catch (e) {
          if (ptr1) {
            wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
          }
          if (ptr0) {
            wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
          }
          throw e;
        }
        wasm.soundindex_new(retptr, ptr0, len0, ptr1, len1);
        var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
        var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
        var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
        if (r2) {
          throw takeFromExternrefTable0(r1);
        }
        this.__wbg_ptr = r0;
        SoundIndexFinalization.register(this, this.__wbg_ptr, this);
        return this;
      } finally {
        wasm.__wbindgen_add_to_stack_pointer(16);
      }
    }
  };
  if (Symbol.dispose) SoundIndex.prototype[Symbol.dispose] = SoundIndex.prototype.free;
  function convertWordlist(text, to, lang_tag) {
    let deferred5_0;
    let deferred5_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1, ptr2, len2;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(to, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.convertWordlist(retptr, ptr0, len0, ptr1, len1, ptr2, len2);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr4 = r0;
      var len4 = r1;
      if (r3) {
        ptr4 = 0;
        len4 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred5_0 = ptr4;
      deferred5_1 = len4;
      return getStringFromWasm0(ptr4, len4);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred5_0, deferred5_1, 1);
    }
  }
  function has(lang_tag) {
    const ptr0 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.has(ptr0, len0);
    return ret !== 0;
  }
  function hasMisaki(lang_tag) {
    const ptr0 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.hasMisaki(ptr0, len0);
    return ret !== 0;
  }
  function hasTranslit(lang_tag) {
    const ptr0 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.hasTranslit(ptr0, len0);
    return ret !== 0;
  }
  function kittenIds(phonemes) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const ptr0 = passStringToWasm0(phonemes, wasm.__wbindgen_export, wasm.__wbindgen_export2);
      const len0 = WASM_VECTOR_LEN;
      wasm.kittenIds(retptr, ptr0, len0);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var v2 = getArrayI32FromWasm0(r0, r1).slice();
      wasm.__wbindgen_export3(r0, r1 * 4, 4);
      return v2;
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function kokoroIds(tokens) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const ptr0 = passStringToWasm0(tokens, wasm.__wbindgen_export, wasm.__wbindgen_export2);
      const len0 = WASM_VECTOR_LEN;
      wasm.kokoroIds(retptr, ptr0, len0);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var v2 = getArrayI32FromWasm0(r0, r1).slice();
      wasm.__wbindgen_export3(r0, r1 * 4, 4);
      return v2;
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function load(lang_tag, bytes) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1;
      try {
        ptr0 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(bytes, wasm.__wbindgen_export);
        len1 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.load(retptr, ptr0, len0, ptr1, len1);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      if (r1) {
        throw takeFromExternrefTable0(r0);
      }
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function loadKokoro(bytes) {
    let deferred3_0;
    let deferred3_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_export);
      const len0 = WASM_VECTOR_LEN;
      wasm.loadKokoro(retptr, ptr0, len0);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr2 = r0;
      var len2 = r1;
      if (r3) {
        ptr2 = 0;
        len2 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred3_0 = ptr2;
      deferred3_1 = len2;
      return getStringFromWasm0(ptr2, len2);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred3_0, deferred3_1, 1);
    }
  }
  function loadMisaki(lang_tag, gold, silver) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1, ptr2, len2;
      try {
        ptr0 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(gold, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(silver, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.loadMisaki(retptr, ptr0, len0, ptr1, len1, ptr2, len2);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      if (r1) {
        throw takeFromExternrefTable0(r0);
      }
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function loadPack(bytes) {
    let deferred3_0;
    let deferred3_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_export);
      const len0 = WASM_VECTOR_LEN;
      wasm.loadPack(retptr, ptr0, len0);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr2 = r0;
      var len2 = r1;
      if (r3) {
        ptr2 = 0;
        len2 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred3_0 = ptr2;
      deferred3_1 = len2;
      return getStringFromWasm0(ptr2, len2);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred3_0, deferred3_1, 1);
    }
  }
  function matchaIds(phonemes) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const ptr0 = passStringToWasm0(phonemes, wasm.__wbindgen_export, wasm.__wbindgen_export2);
      const len0 = WASM_VECTOR_LEN;
      wasm.matchaIds(retptr, ptr0, len0);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var v2 = getArrayI32FromWasm0(r0, r1).slice();
      wasm.__wbindgen_export3(r0, r1 * 4, 4);
      return v2;
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function normalizeJson(text, lang_tag, options) {
    let deferred5_0;
    let deferred5_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1, ptr2, len2;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(options, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.normalizeJson(retptr, ptr0, len0, ptr1, len1, ptr2, len2);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr4 = r0;
      var len4 = r1;
      if (r3) {
        ptr4 = 0;
        len4 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred5_0 = ptr4;
      deferred5_1 = len4;
      return getStringFromWasm0(ptr4, len4);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred5_0, deferred5_1, 1);
    }
  }
  function render(text, lang_tag, profile_name, normalize2, improved, hinglish, punctuation, flags) {
    let deferred10_0;
    let deferred10_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const val5 = +improved;
      const val6 = +hinglish;
      const val7 = +punctuation;
      const val8 = +flags;
      let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(profile_name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passStringToWasm0(normalize2, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len3 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr3) {
          wasm.__wbindgen_export3(ptr3, len3 * 1, 1);
        }
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.render(retptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, val5, val6, val7, val8);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr9 = r0;
      var len9 = r1;
      if (r3) {
        ptr9 = 0;
        len9 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred10_0 = ptr9;
      deferred10_1 = len9;
      return getStringFromWasm0(ptr9, len9);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred10_0, deferred10_1, 1);
    }
  }
  function renderWordlists(text, lang_tag, profile_name, normalize2, improved, hinglish, punctuation, flags, lists) {
    let deferred11_0;
    let deferred11_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const val6 = +improved;
      const val7 = +hinglish;
      const val8 = +punctuation;
      const val9 = +flags;
      let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(profile_name, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passStringToWasm0(normalize2, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len3 = WASM_VECTOR_LEN;
        ptr4 = passArrayJsValueToWasm0(lists, wasm.__wbindgen_export);
        len4 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr4) {
          wasm.__wbindgen_export6(ptr4, len4);
          wasm.__wbindgen_export3(ptr4, len4 * 4, 4);
        }
        if (ptr3) {
          wasm.__wbindgen_export3(ptr3, len3 * 1, 1);
        }
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.renderWordlists(retptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, val6, val7, val8, val9, ptr4, len4);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr10 = r0;
      var len10 = r1;
      if (r3) {
        ptr10 = 0;
        len10 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred11_0 = ptr10;
      deferred11_1 = len10;
      return getStringFromWasm0(ptr10, len10);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred11_0, deferred11_1, 1);
    }
  }
  function respell(ipa, lang_tag, source, style) {
    let deferred6_0;
    let deferred6_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
      try {
        ptr0 = passStringToWasm0(ipa, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(source, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passStringToWasm0(style, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len3 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr3) {
          wasm.__wbindgen_export3(ptr3, len3 * 1, 1);
        }
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.respell(retptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr5 = r0;
      var len5 = r1;
      if (r3) {
        ptr5 = 0;
        len5 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred6_0 = ptr5;
      deferred6_1 = len5;
      return getStringFromWasm0(ptr5, len5);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred6_0, deferred6_1, 1);
    }
  }
  function sentences(text, lang_tag, normalize2, improved, hinglish) {
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      const val4 = +improved;
      const val5 = +hinglish;
      let ptr0, len0, ptr1, len1, ptr2, len2;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(normalize2, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.sentences(retptr, ptr0, len0, ptr1, len1, ptr2, len2, val4, val5);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      if (r3) {
        throw takeFromExternrefTable0(r2);
      }
      var v6 = getArrayJsValueFromWasm0(r0, r1);
      wasm.__wbindgen_export3(r0, r1 * 4, 4);
      return v6;
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
    }
  }
  function transliterateJson(text, lang_tag, options) {
    let deferred5_0;
    let deferred5_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      let ptr0, len0, ptr1, len1, ptr2, len2;
      try {
        ptr0 = passStringToWasm0(text, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(lang_tag, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(options, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        len2 = WASM_VECTOR_LEN;
      } catch (e) {
        if (ptr2) {
          wasm.__wbindgen_export3(ptr2, len2 * 1, 1);
        }
        if (ptr1) {
          wasm.__wbindgen_export3(ptr1, len1 * 1, 1);
        }
        if (ptr0) {
          wasm.__wbindgen_export3(ptr0, len0 * 1, 1);
        }
        throw e;
      }
      wasm.transliterateJson(retptr, ptr0, len0, ptr1, len1, ptr2, len2);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      var r2 = getDataViewMemory0().getInt32(retptr + 4 * 2, true);
      var r3 = getDataViewMemory0().getInt32(retptr + 4 * 3, true);
      var ptr4 = r0;
      var len4 = r1;
      if (r3) {
        ptr4 = 0;
        len4 = 0;
        throw takeFromExternrefTable0(r2);
      }
      deferred5_0 = ptr4;
      deferred5_1 = len4;
      return getStringFromWasm0(ptr4, len4);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred5_0, deferred5_1, 1);
    }
  }
  function version() {
    let deferred1_0;
    let deferred1_1;
    try {
      const retptr = wasm.__wbindgen_add_to_stack_pointer(-16) >>> 0;
      wasm.version(retptr);
      var r0 = getDataViewMemory0().getInt32(retptr + 4 * 0, true);
      var r1 = getDataViewMemory0().getInt32(retptr + 4 * 1, true);
      deferred1_0 = r0;
      deferred1_1 = r1;
      return getStringFromWasm0(r0, r1);
    } finally {
      wasm.__wbindgen_add_to_stack_pointer(16);
      wasm.__wbindgen_export3(deferred1_0, deferred1_1, 1);
    }
  }
  function __wbg_get_imports() {
    const import0 = {
      __proto__: null,
      __wbg_Error_208446807d0d1e30: function(arg0, arg1) {
        const ret = Error(getStringFromWasm0(arg0, arg1));
        return ret;
      },
      __wbg___wbindgen_string_get_7ce8eee7fd327545: function(arg0, arg1) {
        const obj = arg1;
        const ret = typeof obj === "string" ? obj : void 0;
        var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_export, wasm.__wbindgen_export2);
        var len1 = WASM_VECTOR_LEN;
        getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
        getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
      },
      __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
        throw new Error(getStringFromWasm0(arg0, arg1));
      },
      __wbindgen_generic_0000000000000001: function(arg0, arg1) {
        const ret = getStringFromWasm0(arg0, arg1);
        return ret;
      },
      __wbindgen_init_externref_table: function() {
        const table = wasm.__wbindgen_externrefs;
        table.set(0, void 0);
        table.set(1024, void 0);
        table.set(1025, null);
        table.set(1026, true);
        table.set(1027, false);
      }
    };
    return {
      __proto__: null,
      "./uccharan_wasm_bg.js": import0
    };
  }
  var SoundIndexFinalization = typeof FinalizationRegistry === "undefined" ? { register: () => {
  }, unregister: () => {
  } } : new FinalizationRegistry((ptr) => wasm.__wbg_soundindex_free(ptr, 1));
  function addToExternrefTable0(obj) {
    const idx = wasm.__wbindgen_export5();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
  }
  function getArrayI32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getInt32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
  }
  function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
      result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__wbindgen_export6(ptr, len);
    return result;
  }
  var cachedDataViewMemory0 = null;
  function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || cachedDataViewMemory0.buffer.detached === void 0 && cachedDataViewMemory0.buffer !== wasm.memory.buffer) {
      cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
  }
  var cachedInt32ArrayMemory0 = null;
  function getInt32ArrayMemory0() {
    if (cachedInt32ArrayMemory0 === null || cachedInt32ArrayMemory0.byteLength === 0) {
      cachedInt32ArrayMemory0 = new Int32Array(wasm.memory.buffer);
    }
    return cachedInt32ArrayMemory0;
  }
  function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
  }
  var cachedUint8ArrayMemory0 = null;
  function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
      cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
  }
  function isLikeNone(x) {
    return x === void 0 || x === null;
  }
  function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
  }
  function passArrayJsValueToWasm0(array, malloc) {
    const ptr = malloc(array.length * 4, 4) >>> 0;
    for (let i = 0; i < array.length; i++) {
      const add = addToExternrefTable0(array[i]);
      getDataViewMemory0().setUint32(ptr + 4 * i, add, true);
    }
    WASM_VECTOR_LEN = array.length;
    return ptr;
  }
  function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === void 0) {
      const buf = cachedTextEncoder.encode(arg);
      const ptr2 = malloc(buf.length, 1) >>> 0;
      getUint8ArrayMemory0().subarray(ptr2, ptr2 + buf.length).set(buf);
      WASM_VECTOR_LEN = buf.length;
      return ptr2;
    }
    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;
    const mem = getUint8ArrayMemory0();
    let offset = 0;
    for (; offset < len; offset++) {
      const code = arg.charCodeAt(offset);
      if (code > 127) break;
      mem[ptr + offset] = code;
    }
    if (offset !== len) {
      if (offset !== 0) {
        arg = arg.slice(offset);
      }
      ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
      const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
      const ret = cachedTextEncoder.encodeInto(arg, view);
      offset += ret.written;
      ptr = realloc(ptr, len, offset, 1) >>> 0;
    }
    WASM_VECTOR_LEN = offset;
    return ptr;
  }
  function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__wbindgen_export4(idx);
    return value;
  }
  var cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
  cachedTextDecoder.decode();
  var MAX_SAFARI_DECODE_BYTES = 2146435072;
  var numBytesDecoded = 0;
  function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
      cachedTextDecoder = new TextDecoder("utf-8", { ignoreBOM: true });
      cachedTextDecoder.decode();
      numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
  }
  var cachedTextEncoder = new TextEncoder();
  if (!("encodeInto" in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function(arg, view) {
      const buf = cachedTextEncoder.encode(arg);
      view.set(buf);
      return {
        read: arg.length,
        written: buf.length
      };
    };
  }
  var WASM_VECTOR_LEN = 0;
  var wasmModule;
  var wasmInstance;
  var wasm;
  function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedInt32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
  }
  async function __wbg_load(module, imports) {
    if (typeof Response === "function" && module instanceof Response) {
      if (!module.ok) {
        throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
      }
      if (typeof WebAssembly.instantiateStreaming === "function") {
        try {
          return await WebAssembly.instantiateStreaming(module, imports);
        } catch (e) {
          const validResponse = expectedResponseType(module.type);
          if (validResponse && module.headers.get("Content-Type") !== "application/wasm") {
            console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
          } else {
            throw e;
          }
        }
      }
      const bytes = await module.arrayBuffer();
      return await WebAssembly.instantiate(bytes, imports);
    } else {
      const instance = await WebAssembly.instantiate(module, imports);
      if (instance instanceof WebAssembly.Instance) {
        return { instance, module };
      } else {
        return instance;
      }
    }
    function expectedResponseType(type) {
      switch (type) {
        case "basic":
        case "cors":
        case "default":
          return true;
      }
      return false;
    }
  }
  var __wbg_init_promise;
  async function __wbg_init(module_or_path) {
    if (wasm !== void 0) return wasm;
    if (__wbg_init_promise === void 0) {
      __wbg_init_promise = __wbg_init_once(module_or_path);
      __wbg_init_promise.catch(() => {
        __wbg_init_promise = void 0;
      });
    }
    return __wbg_init_promise;
  }
  async function __wbg_init_once(module_or_path) {
    if (module_or_path !== void 0) {
      if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
        ({ module_or_path } = module_or_path);
      } else {
        console.warn("using deprecated parameters for the initialization function; pass a single object instead");
      }
    }
    const imports = __wbg_get_imports();
    if (typeof module_or_path === "string" || typeof Request === "function" && module_or_path instanceof Request || typeof URL === "function" && module_or_path instanceof URL) {
      module_or_path = fetch(module_or_path);
    }
    const { instance, module } = await __wbg_load(await module_or_path, imports);
    return __wbg_finalize_init(instance, module);
  }

  // ../np/uccharan/package/packs.js
  var PACKS = Object.freeze({
    "ca": {
      "sha256": "f43c4166a27da16e50054ad17023a50441ce5ca667fe146e0caa98ad48ba3a32",
      "size": 194839
    },
    "cmn": {
      "sha256": "32ef24288c85dbb6d4ed5bf1ff25afacd0d1e406a1024eed671c1356adb862c8",
      "size": 1699631
    },
    "cs": {
      "sha256": "9f4da9b8fba91aa9f39270d07dec9a72cee4b8373d3d917191a686a2462bb1c8",
      "size": 77151
    },
    "da": {
      "sha256": "31ea15551be0bbaf1ceb8793acabf45d216041e742f1b4ddd45855f5a65ae78d",
      "size": 657638
    },
    "de": {
      "sha256": "5a604a6503873a2d7f1e53c647e39a463b7696d8a8b20baf6be4ad5c610ea9cf",
      "size": 372646
    },
    "en-gb": {
      "sha256": "c267d028790da5440ae90df87da7b131800f7932124afe356193e387aaab13ad",
      "size": 707290
    },
    "en-us": {
      "sha256": "337e2c2c25c3d1a376f857634c20e2a220bcc91e65876ec58623f2feaf997aac",
      "size": 727189
    },
    "fa": {
      "sha256": "fb9ec449eb8d5106aad8e1ce93058e1a0d72cc309f75d66e509b2d32825355d2",
      "size": 1151366
    },
    "fi": {
      "sha256": "68b0f8d7f6454db01a4874344e853dac5b5f54e0b9acbabc39d838a9bade2255",
      "size": 136680
    },
    "fr": {
      "sha256": "f09e6d36ebf29950099d3df4b4587ce9409b68f52085d700b6418ba11ca2dec9",
      "size": 181277
    },
    "he": {
      "sha256": "77073b28ef9b4696b6c0e15a41bc753b5d2cbedb19686284524596489fea7776",
      "size": 8516
    },
    "hi": {
      "sha256": "970df73a97f846c7089d8794acce6f54f745ffcbfa208b77a5710ad84a2e3a31",
      "size": 2964
    },
    "hu": {
      "sha256": "24a33b41ada5eccb82ede40f1dbe9677a367a679cc474866c071fdaba9c338da",
      "size": 44777
    },
    "it": {
      "sha256": "f500dc08197da28721172218146ba468939964a8e7265f7b81ae6cf6d4449819",
      "size": 188304
    },
    "kokoro-en-gb": {
      "sha256": "dcd66185dfe6f43c0d244287ffbd895a0f17465e533d1d0394a7d9ed9d7ccea0",
      "size": 2066805
    },
    "kokoro-en-us": {
      "sha256": "05a70e6f2314c04fcfc7b0a50387025a4919436551cb69a6074417df0641aa76",
      "size": 1914413
    },
    "nb": {
      "sha256": "ae2b27494d29c31042a0d12d9120e216753942b30bb9534b40cfaa5c192c788f",
      "size": 99555
    },
    "nl": {
      "sha256": "74ac5c59314639fcc79c0b8880c25c5036c27c5acea4e762ce6cf1e876bd6ca0",
      "size": 242384
    },
    "pl": {
      "sha256": "bbd723181b9923b6aa567f59100c37bf60682f3b520122b2abdaf6c0a957a84d",
      "size": 239163
    },
    "pt": {
      "sha256": "7662c0faf867e2dff2da29f1a4b927ca2f9bfc9a979dab308e0ab44d80cdaec8",
      "size": 215118
    },
    "pt-br": {
      "sha256": "181a522f2df06ed6897ed67b2f0235f4162390ab215d15d72182caa863fb199c",
      "size": 170933
    },
    "ro": {
      "sha256": "8f60693549f155fa6a30accbda95e8750e296668a9f14cf073f2b79bda6fd9d3",
      "size": 308230
    },
    "sd": {
      "sha256": "2b7fa672f8212c400ec54b69b45d696d32a84c693eee8163ddf52ef26c00a99b",
      "size": 119911
    },
    "sv": {
      "sha256": "0db60d4b4ab24d2e1d373eb185c346631bfd812797dc65a6383ad867b69e9af9",
      "size": 171085
    },
    "th": {
      "sha256": "64c3dcb62d4223b4724f8ecff4cd8cb8c0ccefe21099034d8610ee16d38e5dc7",
      "size": 894982
    },
    "tr": {
      "sha256": "c52bbb871db4aa0f9df2a4be2b59a109962a316b02a73d156b62165ac76ce35b",
      "size": 230491
    },
    "ur": {
      "sha256": "acd79fd0c91e2feb76d64115ae24f5e68fc841866381185bc6dfeb36af9f7936",
      "size": 542615
    },
    "yue": {
      "sha256": "1e90bdce5aa293abe6f0b2e9abf09320b87a17f8197b7335277ce13db94d3838",
      "size": 1272193
    },
    "ja": {
      "sha256": "5f37d145cdd39bbaf6515a262755305074f3b8aca3035fcc0b637edf963d7a06",
      "size": 8446227
    },
    "stress-ru": {
      "sha256": "20eb24d983ce75ffe6bef09a872d777ae74a4f3ec5987ae241e750e512530daa",
      "size": 5523390
    },
    "stress-uk": {
      "sha256": "53d85a232af9da0391529742a3648e15175e043f8285dfd4f9cc4f64d1607b89",
      "size": 2139316
    },
    "wikipron-en-gb": {
      "sha256": "04683c84c64aa3daefe99ab66582e541995cc3cfa2d2e58193c36bf0fdaefb61",
      "size": 728103
    },
    "wikipron-en-us": {
      "sha256": "8bd3db37d343c862a93b8350d9b6525a3989ed8e679be79ceb761ebcb612dacf",
      "size": 741599
    },
    "wikipron-hi": {
      "sha256": "8f5d330038f296d4e712d3a17a0837268bd2a91033d7b029d8fad0952b10a889",
      "size": 321723
    },
    "xlit-bn": {
      "sha256": "0273a468778c752d8a070852abfb39cd0cd0a61b2148a58c20626a06e99fded1",
      "size": 7836025
    },
    "xlit-gu": {
      "sha256": "4f5c4e575c3d465643b8a3ef2ade0b4b1206736d156914f99213558c9cfd0e39",
      "size": 5951140
    },
    "xlit-hi": {
      "sha256": "59e5dde0354e4d4c55530baedc3034d5ed7eff0a382056a1d269d012b0c9ca52",
      "size": 8666025
    },
    "xlit-kn": {
      "sha256": "1ecd0a56e9d6fe4729554b25994c417d96fe98464f35d008a6f66482dfaca6b5",
      "size": 6651694
    },
    "xlit-ml": {
      "sha256": "cb87b660c5c662510ec5d690465072c84b782e56b31483a48e089576fcfa493c",
      "size": 6378093
    },
    "xlit-mr": {
      "sha256": "623f1a488324d18819d84177f21f3a900bd47025904fb80d5f7dbda2efb4bec8",
      "size": 7355539
    },
    "xlit-pa": {
      "sha256": "4938d0597c56d7de5e91d791ab2819ef8a3e402f14324ba76c75c479c521f5c4",
      "size": 3132326
    },
    "xlit-ta": {
      "sha256": "4cc9b3ea2400ee9ad689a09023ee8dd9286861819827e38fda7d8a3cc9048dc8",
      "size": 7039209
    },
    "xlit-te": {
      "sha256": "c6d63469c0184646d0ff4f12198313f409a536f2fbf269a127648ad488e59c83",
      "size": 7025004
    }
  });
  var SHARE_ALIKE = Object.freeze([
    "stress-ru",
    "stress-uk",
    "wikipron-en-gb",
    "wikipron-en-us",
    "wikipron-hi",
    "xlit-bn",
    "xlit-gu",
    "xlit-hi",
    "xlit-kn",
    "xlit-ml",
    "xlit-mr",
    "xlit-pa",
    "xlit-ta",
    "xlit-te"
  ]);

  // ../np/uccharan/package/index.js
  var LANGUAGES = Object.freeze(["en-us", "en-gb", "hi", "bn", "mr", "te", "ne", "kn", "ta", "ml", "as", "gu", "bho", "mai", "pa", "or", "kok", "si", "sa", "ur", "sd", "mag", "doi", "brx", "sat", "mni", "ks", "fa", "es", "de", "nl", "fr", "it", "pt-br", "pt", "pl", "tr", "cs", "sv", "ca", "ro", "hu", "fi", "nb", "da", "fr-be", "fr-ch", "el", "id", "ms", "sw", "ru", "uk", "ar", "vi", "vi-vn-x-south", "ko", "cmn", "yue", "tl", "he", "th", "ja", "lv", "sr", "hr", "bs", "ka", "lt", "sk", "kk", "sl", "et", "cy", "is", "lb"]);
  var PROFILES = Object.freeze(["espeak-ipa", "piper", "kokoro", "kitten", "matcha", "sherpa-onnx"]);
  var ALIASES = { en: "en-us", "en-us": "en-us", "en-gb": "en-gb", "en-gb-x-rp": "en-gb", "en-uk": "en-gb", hi: "hi", "hi-in": "hi", bn: "bn", "bn-in": "bn", "bn-bd": "bn", mr: "mr", te: "te", ne: "ne", "ne-np": "ne", kn: "kn", ta: "ta", ml: "ml", as: "as", gu: "gu", bho: "bho", bhojpuri: "bho", mai: "mai", maithili: "mai", pa: "pa", "pa-in": "pa", or: "or", odia: "or", oriya: "or", kok: "kok", gom: "kok", konkani: "kok", si: "si", sinhala: "si", sa: "sa", sanskrit: "sa", ur: "ur", "ur-pk": "ur", urdu: "ur", sd: "sd", sindhi: "sd", mag: "mag", magahi: "mag", doi: "doi", "doi-in": "doi", dgo: "doi", dogri: "doi", brx: "brx", "brx-in": "brx", bodo: "brx", boro: "brx", sat: "sat", "sat-in": "sat", "sat-olck": "sat", santali: "sat", mni: "mni", "mni-in": "mni", "mni-mtei": "mni", "mni-beng": "mni", manipuri: "mni", meitei: "mni", meetei: "mni", ks: "ks", "ks-in": "ks", "ks-arab": "ks", "ks-deva": "ks", kas: "ks", kashmiri: "ks", koshur: "ks", fa: "fa", "fa-ir": "fa", fas: "fa", per: "fa", pes: "fa", persian: "fa", farsi: "fa", es: "es", "es-es": "es", spanish: "es", de: "de", "de-de": "de", deu: "de", german: "de", nl: "nl", "nl-nl": "nl", "nl-be": "nl", nld: "nl", dutch: "nl", fr: "fr", "fr-fr": "fr", fra: "fr", french: "fr", it: "it", "it-it": "it", ita: "it", italian: "it", "pt-br": "pt-br", "por-br": "pt-br", brazilian: "pt-br", pt: "pt", "pt-pt": "pt", por: "pt", portuguese: "pt", pl: "pl", "pl-pl": "pl", pol: "pl", polish: "pl", tr: "tr", "tr-tr": "tr", tur: "tr", turkish: "tr", cs: "cs", "cs-cz": "cs", ces: "cs", cze: "cs", czech: "cs", sv: "sv", "sv-se": "sv", swe: "sv", swedish: "sv", ca: "ca", "ca-es": "ca", cat: "ca", catalan: "ca", ro: "ro", "ro-ro": "ro", ron: "ro", rum: "ro", romanian: "ro", hu: "hu", "hu-hu": "hu", hun: "hu", hungarian: "hu", fi: "fi", "fi-fi": "fi", fin: "fi", finnish: "fi", nb: "nb", "nb-no": "nb", no: "nb", nob: "nb", nor: "nb", norwegian: "nb", da: "da", "da-dk": "da", dan: "da", danish: "da", "fr-be": "fr-be", "fr-ch": "fr-ch", el: "el", "el-gr": "el", ell: "el", gre: "el", greek: "el", id: "id", "id-id": "id", ind: "id", indonesian: "id", ms: "ms", "ms-my": "ms", msa: "ms", zsm: "ms", may: "ms", malay: "ms", sw: "sw", "sw-ke": "sw", "sw-tz": "sw", "sw-cd": "sw", swa: "sw", swh: "sw", swahili: "sw", kiswahili: "sw", ru: "ru", "ru-ru": "ru", rus: "ru", russian: "ru", uk: "uk", "uk-ua": "uk", ukr: "uk", ukrainian: "uk", ar: "ar", ara: "ar", arb: "ar", "ar-sa": "ar", arabic: "ar", vi: "vi", "vi-vn": "vi", vie: "vi", vietnamese: "vi", "vi-vn-x-south": "vi-vn-x-south", "vi-south": "vi-vn-x-south", "vi-x-south": "vi-vn-x-south", ko: "ko", "ko-kr": "ko", kor: "ko", korean: "ko", cmn: "cmn", zh: "cmn", "zh-cn": "cmn", "zh-hans": "cmn", "zh-sg": "cmn", "zh-tw": "cmn", "zh-hant": "cmn", zho: "cmn", chi: "cmn", "cmn-hans": "cmn", "cmn-hant": "cmn", mandarin: "cmn", chinese: "cmn", yue: "yue", "yue-hk": "yue", "zh-hk": "yue", "zh-yue": "yue", "yue-hant": "yue", "yue-hans": "yue", "zh-mo": "yue", cantonese: "yue", tl: "tl", "tl-ph": "tl", tgl: "tl", fil: "tl", "fil-ph": "tl", tagalog: "tl", filipino: "tl", he: "he", heb: "he", iw: "he", "he-il": "he", hebrew: "he", th: "th", tha: "th", "th-th": "th", thai: "th", ja: "ja", jpn: "ja", "ja-jp": "ja", japanese: "ja", lv: "lv", "lv-lv": "lv", lav: "lv", lvs: "lv", latvian: "lv", lt: "lt", "lt-lt": "lt", lit: "lt", lithuanian: "lt", et: "et", "et-ee": "et", est: "et", ekk: "et", estonian: "et", is: "is", "is-is": "is", isl: "is", ice: "is", icelandic: "is", sr: "sr", srp: "sr", "sr-rs": "sr", "sr-latn": "sr", "sr-cyrl": "sr", "sr-latn-rs": "sr", "sr-cyrl-rs": "sr", "sr-me": "sr", serbian: "sr", hr: "hr", hrv: "hr", "hr-hr": "hr", croatian: "hr", bs: "bs", bos: "bs", "bs-ba": "bs", "bs-latn": "bs", "bs-cyrl": "bs", bosnian: "bs", sk: "sk", slk: "sk", slo: "sk", "sk-sk": "sk", slovak: "sk", sl: "sl", slv: "sl", "sl-si": "sl", slovenian: "sl", slovene: "sl", ka: "ka", "ka-ge": "ka", kat: "ka", geo: "ka", georgian: "ka", kk: "kk", "kk-kz": "kk", kaz: "kk", kazakh: "kk", cy: "cy", "cy-gb": "cy", cym: "cy", wel: "cy", welsh: "cy", lb: "lb", "lb-lu": "lb", ltz: "lb", luxembourgish: "lb", letzeburgesch: "lb" };
  var isNode = typeof process !== "undefined" && process.versions != null && process.versions.node != null && typeof window === "undefined";
  var ready = null;
  var wasmReady = false;
  var dataBase = new URL("./data/", __import_meta_url);
  var loading = /* @__PURE__ */ new Map();
  var LATIN = /* @__PURE__ */ new Set(["es", "de", "nl", "fr", "it", "pt-br", "pt", "pl", "tr", "cs", "sv", "ca", "ro", "hu", "fi", "nb", "da", "fr-be", "fr-ch", "id", "ms", "sw", "lv", "sr", "hr", "bs", "lt", "sk", "sl", "et", "cy", "is", "lb"]);
  var TABLE_OF = { bho: "hi", mai: "hi", mag: "hi", "fr-be": "fr", "fr-ch": "fr" };
  var WORD_TABLES = /* @__PURE__ */ new Set(["ur", "sd", "fa", "cmn", "yue", "th", "de", "nl", "fr", "it", "pt-br", "pt", "pl", "tr", "cs", "sv", "ca", "ro", "hu", "fi", "nb", "da", "he"]);
  var tablesLoaded = /* @__PURE__ */ new Set();
  function canonical(lang) {
    const tag = ALIASES[String(lang).toLowerCase().replace("_", "-")];
    if (!tag) throw new Error(`unknown language "${lang}" (expected ${LANGUAGES.join(", ")})`);
    return tag;
  }
  async function readBytes(url) {
    if (isNode && url.protocol === "file:") {
      const { readFile: readFile2 } = await Promise.resolve().then(() => (init_stub_fs(), stub_fs_exports));
      return new Uint8Array(await readFile2(url));
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`failed to fetch ${url}: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
  async function sha256Hex(bytes) {
    const subtle = globalThis.crypto?.subtle ?? (isNode ? (await Promise.resolve().then(() => (init_stub_crypto(), stub_crypto_exports))).webcrypto.subtle : null);
    if (!subtle) return null;
    const digest = new Uint8Array(await subtle.digest("SHA-256", bytes));
    return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function readPack(name) {
    const url = new URL(`${name}.ucd`, dataBase);
    const bytes = await readBytes(url);
    const want = PACKS[name];
    if (want) {
      const got = await sha256Hex(bytes);
      if (got != null && (got !== want.sha256 || bytes.length !== want.size)) {
        throw new Error(`${url}: SHA-256 ${got} does not match the ${name} pack of this uccharan version`);
      }
    }
    return bytes;
  }
  function init(options = {}) {
    if (!ready) {
      if (options.dataBaseUrl) dataBase = new URL(options.dataBaseUrl, typeof location !== "undefined" ? location.href : __import_meta_url);
      ready = (async () => {
        let source = options.wasm;
        if (source == null) source = await readBytes(new URL("./dist/uccharan_wasm_bg.wasm", __import_meta_url));
        else if (typeof source === "string" || source instanceof URL) source = await readBytes(new URL(source, __import_meta_url));
        await __wbg_init({ module_or_path: source });
        wasmReady = true;
      })();
    }
    return ready;
  }
  async function loadLanguage(lang, bytes) {
    const tag = canonical(lang);
    await init();
    if (bytes) {
      load(tag, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      return;
    }
    const pack = TABLE_OF[tag] || tag;
    if (has(pack) && (!WORD_TABLES.has(pack) || tablesLoaded.has(pack))) return;
    if (WORD_TABLES.has(pack)) tablesLoaded.add(pack);
    if (!loading.has(pack)) {
      loading.set(
        pack,
        readPack(pack).then((b) => load(pack, b)).finally(() => loading.delete(pack))
      );
    }
    await loading.get(pack);
  }
  async function loadMisaki2(lang, gold, silver) {
    await init();
    const text = (x) => typeof x === "string" ? x : JSON.stringify(x);
    loadMisaki(canonical(lang), text(gold), text(silver));
  }
  async function loadKokoro2(lang = "en-us") {
    const tag = canonical(lang);
    await init();
    if (!tag.startsWith("en") || hasMisaki(tag)) return;
    const key = `kokoro-${tag}`;
    if (!loading.has(key)) {
      loading.set(key, readPack(key).then((b) => {
        if (!hasMisaki(tag)) loadKokoro(b);
      }).finally(() => loading.delete(key)));
    }
    await loading.get(key);
  }
  async function loadWikipron(lang, bytes) {
    const key = `wikipron-${canonical(lang)}`;
    await init();
    if (bytes) {
      loadPack(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      return;
    }
    if (!loading.has(key)) {
      loading.set(key, readPack(key).then((b) => loadPack(b)));
    }
    await loading.get(key);
  }
  async function loadStress(lang, bytes) {
    const key = `stress-${canonical(lang)}`;
    await init();
    if (bytes) {
      loadPack(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      return;
    }
    if (!loading.has(key)) {
      loading.set(key, readPack(key).then((b) => loadPack(b)));
    }
    await loading.get(key);
  }
  function hasMisaki2(lang) {
    return wasmReady && hasMisaki(canonical(lang));
  }
  function isLoaded(lang) {
    return ready != null && wasmReady && has(canonical(lang));
  }
  var HAS_LATIN = /[A-Za-z]/;
  var HAS_DEVANAGARI = /[ऀ-ॿ]/;
  function languagesFor(text, lang = "en-us") {
    const tag = canonical(lang);
    const need = [tag];
    const english = tag === "en-us" || tag === "en-gb";
    const latin = LATIN.has(tag);
    if (!english && !latin && HAS_LATIN.test(text)) need.push(tag === "tl" ? "en-us" : "en-gb");
    if (tag !== "hi" && HAS_DEVANAGARI.test(text)) need.push("hi");
    return need;
  }
  function run(text, o) {
    const lang = canonical(o.lang ?? "en-us");
    const profile = o.profile ?? "espeak-ipa";
    const normalize2 = o.normalize ?? "natural";
    const improved = Boolean(o.improved);
    const hinglish = Boolean(o.hinglish);
    if (profile === "piper" || profile === "sherpa-onnx") {
      const sentences2 = sentences(text, lang, normalize2, improved, hinglish);
      if (profile === "piper") return sentences2;
      return sentences2.map((s) => Array.from(s, (ch) => ch.codePointAt(0)));
    }
    if (o.wordlists && o.wordlists.length) {
      return renderWordlists(text, lang, profile, normalize2, improved, hinglish, o.punctuation !== false, Boolean(o.languageFlags), Array.from(o.wordlists));
    }
    return render(text, lang, profile, normalize2, improved, hinglish, o.punctuation !== false, Boolean(o.languageFlags));
  }
  async function phonemize(text, options = {}) {
    await init();
    wasmReady = true;
    await Promise.all(languagesFor(text, options.lang).map((l) => loadLanguage(l)));
    if (options.profile === "kokoro" && canonical(options.lang ?? "en-us").startsWith("en")) await loadKokoro2(options.lang ?? "en-us");
    return run(text, options);
  }
  function phonemizeSync(text, options = {}) {
    if (!wasmReady) throw new Error("uccharan is not initialised: await init() and loadLanguage() first");
    for (const l of languagesFor(text, options.lang)) {
      if (!has(l)) throw new Error(`language data for "${l}" is not loaded: await loadLanguage("${l}") first`);
    }
    return run(text, options);
  }
  function piperIds(sentence, voiceConfig) {
    const map = voiceConfig.phoneme_id_map ?? voiceConfig;
    const pad = map["_"] ?? [0];
    const ids = [];
    const missing = [];
    if (map["^"]) ids.push(...map["^"], ...pad);
    for (const ch of sentence.normalize("NFD")) {
      const v = map[ch];
      if (v) ids.push(...v, ...pad);
      else missing.push(ch);
    }
    if (map["$"]) ids.push(...map["$"]);
    return { ids, missing };
  }
  function kokoroIds2(tokens) {
    return Array.from(kokoroIds(tokens));
  }
  function kittenIds2(phonemes) {
    return Array.from(kittenIds(phonemes));
  }
  function matchaIds2(phonemes) {
    return Array.from(matchaIds(phonemes));
  }
  async function version2() {
    await init();
    wasmReady = true;
    return version();
  }
  function normalizeRun(text, o) {
    const lang = canonical(o.lang ?? "en-us");
    const opts = {
      mode: o.improved ? "improved" : "compatible",
      digits: o.digits ?? "context",
      en_scale: o.enScale ?? "auto",
      latin: o.latin ?? "keep",
      urls: o.urls ?? "read",
      respell: o.respell ?? "native",
      wordlists: Array.from(o.wordlists ?? [])
    };
    const r = JSON.parse(normalizeJson(text, lang, JSON.stringify(opts)));
    return {
      text: r.text,
      sentences: r.sentences.map((s) => ({ start: s.utf16[0], end: s.utf16[1] })),
      spans: r.spans.map((s) => ({
        kind: s.kind,
        lang: s.lang,
        start: s.src.utf16[0],
        end: s.src.utf16[1],
        outStart: s.out.utf16[0],
        outEnd: s.out.utf16[1],
        text: s.text,
        spoken: s.spoken,
        src: s.src,
        out: s.out,
        entry: s.entry ?? null,
        value: s.value ?? null
      }))
    };
  }
  async function normalize(text, options = {}) {
    await init();
    wasmReady = true;
    const langs = new Set(languagesFor(text, options.lang));
    if (!canonical(options.lang ?? "en-us").startsWith("en")) langs.add("en-gb");
    await Promise.all([...langs].map((l) => loadLanguage(l)));
    return normalizeRun(text, options);
  }
  function normalizeSync(text, options = {}) {
    if (!wasmReady) throw new Error("uccharan is not initialised: await init() and loadLanguage() first");
    return normalizeRun(text, options);
  }
  async function loadTranslit(lang, bytes) {
    const key = `xlit-${canonical(lang)}`;
    await init();
    wasmReady = true;
    if (bytes) {
      loadPack(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      return;
    }
    if (!loading.has(key)) {
      loading.set(key, readPack(key).then((b) => loadPack(b)));
    }
    await loading.get(key);
  }
  function hasTranslit2(lang) {
    return wasmReady && hasTranslit(canonical(lang));
  }
  function transliterateRun(text, o) {
    const lang = canonical(o.lang ?? "hi");
    const opts = { english: o.english ?? "keep", alternatives: o.alternatives ?? 3, context: o.context !== false };
    const r = JSON.parse(transliterateJson(text, lang, JSON.stringify(opts)));
    return {
      text: r.text,
      pack: hasTranslit(lang),
      spans: r.spans.map((s) => ({
        kind: s.kind,
        start: s.src.utf16[0],
        end: s.src.utf16[1],
        outStart: s.out.utf16[0],
        outEnd: s.out.utf16[1],
        text: s.text,
        written: s.written,
        src: s.src,
        out: s.out,
        alternatives: s.alternatives ?? []
      }))
    };
  }
  async function transliterate(text, options = {}) {
    await init();
    wasmReady = true;
    const lang = canonical(options.lang ?? "hi");
    const langs = /* @__PURE__ */ new Set([lang, "en-gb"]);
    if (["bho", "mai", "mag", "doi"].includes(lang)) langs.add("hi");
    await Promise.all([...langs].map((l) => loadLanguage(l).catch(() => {
    })));
    return transliterateRun(text, options);
  }
  function transliterateSync(text, options = {}) {
    if (!wasmReady) throw new Error("uccharan is not initialised: await init() and loadLanguage() first");
    return transliterateRun(text, options);
  }
  async function respell2(ipa, options = {}) {
    await init();
    wasmReady = true;
    const lang = canonical(options.lang ?? "en-us");
    await loadLanguage(lang);
    const r = respell(ipa, lang, options.source ?? "", options.style ?? "native");
    return r ? JSON.parse(r) : null;
  }
  async function convertWordlist2(text, to, lang = "") {
    await init();
    wasmReady = true;
    return convertWordlist(text, to, lang ? canonical(lang) : "");
  }
  function soundCandidates(items) {
    return items.map((c) => ({
      start: c.src.utf16[0],
      end: c.src.utf16[1],
      text: c.text,
      term: c.term,
      index: c.index,
      score: c.score,
      exact: c.exact,
      kind: c.kind,
      words: c.words,
      src: c.src
    }));
  }
  var SoundIndex2 = class {
    constructor(native) {
      this.native = native;
    }
    /** Number of terms. */
    get length() {
      return this.native.length;
    }
    /** Places in `text` that sound like a term (UTF-16 `start`/`end`). */
    find(text, options = {}) {
      const lang = canonical(options.lang ?? "en-us");
      const opts = { max_words: options.maxWords ?? 3, min_score: options.minScore ?? 0.6, all: Boolean(options.all) };
      return soundCandidates(JSON.parse(this.native.findJson(text, lang, JSON.stringify(opts))).candidates);
    }
    /** `text` with what sounds like a term replaced by the term, and every change made. */
    apply(text, options = {}) {
      const lang = canonical(options.lang ?? "en-us");
      const opts = { max_words: options.maxWords ?? 3, fix_case: options.fixCase !== false };
      if (options.threshold != null) opts.threshold = options.threshold;
      if (options.uncertainThreshold != null) opts.uncertain_threshold = options.uncertainThreshold;
      if (options.ordinaryThreshold != null) opts.ordinary_threshold = options.ordinaryThreshold;
      if (options.confidence != null) opts.confidence = Array.from(options.confidence);
      if (options.maxConfidence != null) opts.max_confidence = options.maxConfidence;
      const r = JSON.parse(this.native.applyJson(text, lang, JSON.stringify(opts)));
      return {
        text: r.text,
        changes: r.changes.map((c) => ({
          start: c.src.utf16[0],
          end: c.src.utf16[1],
          outStart: c.out.utf16[0],
          outEnd: c.out.utf16[1],
          from: c.from,
          to: c.to,
          index: c.index,
          score: c.score,
          caseOnly: c.case_only,
          src: c.src,
          out: c.out
        })),
        candidates: soundCandidates(r.candidates)
      };
    }
    /** Release the WebAssembly memory of the index. */
    free() {
      this.native.free();
    }
  };
  async function createSoundIndex(vocabulary, options = {}) {
    await init();
    wasmReady = true;
    const langs = (options.langs ?? ["en-us", "hi"]).map(canonical);
    await Promise.all([.../* @__PURE__ */ new Set(["en-us", "hi", ...langs])].map((l) => loadLanguage(l)));
    const text = typeof vocabulary === "string" ? vocabulary : JSON.stringify(Array.from(vocabulary));
    const ordinary = Array.from(options.ordinaryWords ?? []);
    return new SoundIndex2(new SoundIndex(text, JSON.stringify({ langs, ordinary_words: ordinary })));
  }
  async function matchTerms(text, vocabulary, options = {}) {
    const own = !(vocabulary instanceof SoundIndex2);
    const index = own ? await createSoundIndex(vocabulary, options) : vocabulary;
    await Promise.all(languagesFor(text, options.lang).map((l) => loadLanguage(l)));
    try {
      return index.find(text, options);
    } finally {
      if (own) index.free();
    }
  }
  return __toCommonJS(index_exports);
})();
