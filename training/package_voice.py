#!/usr/bin/env python3
"""Package a Piper ONNX voice for this app's window.TTS_PART loader."""
from __future__ import annotations

import argparse
import base64
import json
import re
import shutil
import sys
from pathlib import Path
from typing import Any

DEFAULT_DATASET = "MahtaFetrat/Mana-TTS"
DEFAULT_BASE_CHECKPOINT = (
    "rhasspy/piper-checkpoints@75145195cb7fcfbc5b4daf5b32cc3f9a80a09f5b:"
    "fa/fa_IR/amir/medium/epoch=2199-step=897600.ckpt"
)
ID_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,39}$")


def _js_json(value: Any) -> str:
    # JSON is valid JavaScript; escaping U+2028/U+2029 also works in older engines.
    return json.dumps(value, ensure_ascii=True, separators=(",", ":")).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def package_voice(
    onnx_path: str | Path,
    config_path: str | Path,
    output_dir: str | Path,
    voice_id: str,
    name: str,
    gender: str = "f",
    title: str = "",
    noise_scale: float = 0.3,
    noise_w: float = 0.4,
    pace_scale: float = 0.98,
    chunk_chars: int = 4_000_000,
    dataset_id: str = DEFAULT_DATASET,
    dataset_revision: str = "",
    base_checkpoint: str = DEFAULT_BASE_CHECKPOINT,
) -> dict[str, Any]:
    if not ID_RE.fullmatch(voice_id):
        raise ValueError("voice_id must use lowercase ASCII letters, digits, '-' or '_' (max 40 chars)")
    if gender not in ("f", "m"):
        raise ValueError("gender must be 'f' or 'm'")
    if chunk_chars < 4 or chunk_chars % 4:
        raise ValueError("chunk_chars must be a positive multiple of 4")
    if not name.strip():
        raise ValueError("A display name is required")

    model_path = Path(onnx_path).expanduser().resolve()
    cfg_path = Path(config_path).expanduser().resolve()
    destination = Path(output_dir).expanduser().resolve()
    if not model_path.is_file() or model_path.stat().st_size == 0:
        raise FileNotFoundError(f"ONNX model does not exist or is empty: {model_path}")
    if not cfg_path.is_file():
        raise FileNotFoundError(f"Piper config does not exist: {cfg_path}")
    cfg = json.loads(cfg_path.read_text(encoding="utf-8"))
    if not isinstance(cfg.get("phoneme_id_map"), dict) or not cfg["phoneme_id_map"]:
        raise ValueError("Piper config is missing phoneme_id_map")
    sample_rate = int((cfg.get("audio") or {}).get("sample_rate") or 0)
    if sample_rate != 22_050:
        raise ValueError(f"This app's Persian TTS path expects 22050 Hz; config has {sample_rate}")
    espeak_voice = ((cfg.get("espeak") or {}).get("voice") or "").lower()
    if not espeak_voice.startswith("fa"):
        raise ValueError(f"Expected espeak.voice=fa in the Persian Piper config, got {espeak_voice!r}")

    if destination.exists() and any(destination.iterdir()):
        raise FileExistsError(f"Output directory is not empty: {destination}")
    destination.mkdir(parents=True, exist_ok=True)

    model_name = f"fa_IR-{voice_id}-medium.onnx"
    packaged_model = destination / model_name
    packaged_config = destination / (model_name + ".json")
    shutil.copy2(model_path, packaged_model)
    shutil.copy2(cfg_path, packaged_config)

    # The existing browser loader stores Base64 character lengths in `lens`
    # and validates the decoded ONNX byte length in `len`.
    payload = base64.b64encode(model_path.read_bytes()).decode("ascii")
    parts = [payload[i : i + chunk_chars] for i in range(0, len(payload), chunk_chars)]
    part_lengths = [len(part) for part in parts]
    wrapper = {
        "cfg": cfg,
        "parts": len(parts),
        "len": model_path.stat().st_size,
        "lens": part_lengths,
    }
    voice_file = destination / f"voice-{voice_id}.js"
    voice_file.write_text(
        "(window.TTS_VOICES=window.TTS_VOICES||{})["
        + _js_json(voice_id)
        + "]="
        + _js_json(wrapper)
        + ";\n",
        encoding="utf-8",
    )
    for index, part in enumerate(parts):
        (destination / f"{voice_id}-{index}.js").write_text(
            "window.TTS_PART&&window.TTS_PART("
            + _js_json(voice_id)
            + f",{index},"
            + _js_json(part)
            + ");\n",
            encoding="ascii",
        )

    display_title = title.strip() or name.strip()
    manifest_entry = {
        "id": voice_id,
        "name": name.strip(),
        "gender": gender,
        "title": display_title,
        "file": f"voice-{voice_id}.js",
        "noiseScale": noise_scale,
        "noiseW": noise_w,
        "paceScale": pace_scale,
    }
    (destination / "manifest-entry.json").write_text(
        json.dumps(manifest_entry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (destination / "manifest-entry.js.txt").write_text(
        "  " + _js_json(manifest_entry) + ",\n", encoding="utf-8"
    )

    provenance = f"""Experimental Piper voice package: {voice_id}

Model: {model_name}
Sample rate: {sample_rate} Hz
Dataset: {dataset_id}
Dataset revision: {dataset_revision or 'not recorded'}
Base checkpoint: {base_checkpoint}

The ManaTTS dataset page declares CC0 1.0 and includes an ethical-use notice
prohibiting impersonation, identity theft, and fraud. The referenced Piper
checkpoint's model card declares CC0 for its source data. Confirm upstream
terms and the legal status of derivative weights before redistribution. The
Piper training software is separately licensed; a software license is not a
substitute for checking model/data rights.

This is an experimental single-speaker voice. No quality improvement is
claimed. Evaluate it against existing voices on the same held-out prompts
before replacing or publishing any model.

Integration: copy voice-{voice_id}.js and {voice_id}-*.js into the app's
voices/ directory, then add the object in manifest-entry.js.txt to
voices/manifest.js. The app caches voice chunks after their first successful
load; ONNX inference itself is local and makes no speech API request.
"""
    (destination / "PROVENANCE.txt").write_text(provenance, encoding="utf-8")

    summary = {
        "voice_id": voice_id,
        "model": model_name,
        "config": model_name + ".json",
        "sample_rate": sample_rate,
        "model_bytes": model_path.stat().st_size,
        "base64_chars": len(payload),
        "part_count": len(parts),
        "part_lengths": part_lengths,
        "directory": str(destination),
    }
    (destination / "package-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return summary


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--onnx", required=True)
    parser.add_argument("--config", required=True, help="Matching Piper .onnx.json config written at training time")
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--voice-id", default="mana-exp")
    parser.add_argument("--name", default="مانا آزمایشی")
    parser.add_argument("--gender", choices=("f", "m"), default="f")
    parser.add_argument("--title", default="صدای آزمایشی — نیازمند ارزیابی")
    parser.add_argument("--noise-scale", type=float, default=0.3)
    parser.add_argument("--noise-w", type=float, default=0.4)
    parser.add_argument("--pace-scale", type=float, default=0.98)
    parser.add_argument("--chunk-chars", type=int, default=4_000_000)
    parser.add_argument("--dataset-id", default=DEFAULT_DATASET)
    parser.add_argument("--dataset-revision", default="")
    parser.add_argument("--base-checkpoint", default=DEFAULT_BASE_CHECKPOINT)
    return parser


def main() -> int:
    args = build_parser().parse_args()
    try:
        summary = package_voice(
            onnx_path=args.onnx,
            config_path=args.config,
            output_dir=args.output_dir,
            voice_id=args.voice_id,
            name=args.name,
            gender=args.gender,
            title=args.title,
            noise_scale=args.noise_scale,
            noise_w=args.noise_w,
            pace_scale=args.pace_scale,
            chunk_chars=args.chunk_chars,
            dataset_id=args.dataset_id,
            dataset_revision=args.dataset_revision,
            base_checkpoint=args.base_checkpoint,
        )
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
