# Local Persian ASR attributions

- **Whisper.cpp browser runtime** — `@fugood/node-whisper-wasm` 1.2.0-rc.3; MIT. The upstream license notice is included in `whisper-node-MIT.txt`.
- **Whisper model weights** — multilingual `ggml-base-q5_1.bin` from `ggerganov/whisper.cpp`, pinned to revision `362722b3fdcd2300b58a8286933ead1c48619667`; model-card license metadata is MIT. The model is downloaded on first use rather than committed. The expected 59,707,625-byte size and SHA-256 are enforced before browser-cache installation. The attribution and license notice are in `whisper-base-model-MIT.txt`.

The selected delivery method is an explicit, one-time download from the pinned Hugging Face revision, followed by local Cache Storage use. If delivery changes later, retain the pinned artifact identity and integrity check or supply an equivalent trusted model file.
