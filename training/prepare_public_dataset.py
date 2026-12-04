#!/usr/bin/env python3
"""Prepare a public Persian audio/text dataset for Piper training.

Default input is one ManaTTS parquet shard, not the entire 35.9 GB corpus.
Rows are assigned to train/held-out by a stable hash of their public file name,
so a rerun with the same source revision reproduces the split. Data is written
locally; this script does not call a speech-synthesis or inference API.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import sys
from pathlib import Path
from typing import Any

DEFAULT_DATASET = "MahtaFetrat/Mana-TTS"
DEFAULT_DATA_FILES = "dataset/dataset_part_001.parquet"
# Revision that added dataset_part_001.parquet. Use --revision main with the
# dataset/*.parquet pattern to deliberately train on the complete corpus.
DEFAULT_REVISION = "2f003653516375df15285ed210a26b7f5c9ba715"
TARGET_RATE = 22_050


def clean_transcript(value: Any) -> str:
    """Keep Piper's pipe-delimited CSV format unambiguous."""
    text = str(value or "").replace("|", " ").replace("\r", " ").replace("\n", " ")
    return " ".join(text.split())


def _first(row: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        value = row.get(key)
        if value is not None and str(value).strip():
            return value
    return None


def record_text(row: dict[str, Any]) -> str:
    value = _first(row, "transcript", "text", "sentence")
    return clean_transcript(value) if value is not None else ""


def record_quality_ok(row: dict[str, Any], policy: str) -> bool:
    if policy == "all":
        return True
    # ManaTTS uses HIGH/MIDDLE. Accept rows from other corpora that do not have
    # a quality column, but filter known low-confidence ManaTTS rows.
    quality = _first(row, "match_quality", "match quality")
    if quality is None:
        return True
    return str(quality).strip().upper() == "HIGH"


def record_cer(row: dict[str, Any]) -> float | None:
    value = _first(row, "CER", "cer")
    if value is None:
        return None
    try:
        cer = float(value)
    except (TypeError, ValueError):
        return None
    return cer if math.isfinite(cer) and 0 <= cer <= 1 else None


def record_identity(row: dict[str, Any], row_index: int) -> str:
    value = _first(row, "file_name", "file name", "filename", "id")
    if value is not None:
        return str(value).strip()
    # Stable for a fixed source/revision if the corpus has no filename field.
    return "{}|{}|{}".format(row_index, record_text(row), _first(row, "duration") or "")


def stable_fraction(identity: str) -> float:
    digest = hashlib.sha256(identity.encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big") / float(2**64)


def assign_split(bucket: float, train_percent: float, test_percent: float) -> str | None:
    """Return a deterministic split name; leftover hash space is not selected."""
    if bucket < 0 or bucket >= 1:
        raise ValueError("bucket must be in [0, 1)")
    test_edge = test_percent / 100.0
    train_edge = test_edge + train_percent / 100.0
    if bucket < test_edge:
        return "heldout"
    if bucket < train_edge:
        return "train"
    return None


def _array_and_rate(audio: Any, row: dict[str, Any], np: Any, sf: Any) -> tuple[Any, int]:
    """Handle list/array audio, soundfile-style dictionaries, and AudioDecoder."""
    samples = None
    rate = None
    if isinstance(audio, dict):
        rate = audio.get("sampling_rate") or audio.get("sample_rate") or audio.get("samplerate")
        samples = audio.get("array")
        if samples is None and audio.get("bytes"):
            samples, read_rate = sf.read(io.BytesIO(audio["bytes"]), dtype="float32", always_2d=True)
            rate = rate or read_rate
        if samples is None and audio.get("path"):
            samples, read_rate = sf.read(audio["path"], dtype="float32", always_2d=True)
            rate = rate or read_rate
    elif hasattr(audio, "get_all_samples"):
        decoded = audio.get_all_samples()
        samples = decoded.data
        rate = getattr(decoded, "sample_rate", None)
    elif hasattr(audio, "get_samples_played_in_range"):
        metadata = getattr(audio, "metadata", None)
        duration = getattr(metadata, "duration_seconds", None)
        if duration is None:
            raise ValueError("AudioDecoder has no duration metadata")
        decoded = audio.get_samples_played_in_range(0, float(duration))
        samples = decoded.data
        rate = getattr(decoded, "sample_rate", None)
    else:
        # Mana-TTS Parquet stores audio as a numeric list, not an HF Audio object.
        samples = audio

    rate = rate or _first(row, "samplerate", "sample_rate", "sample rate", "sampling_rate")
    if samples is None or not rate:
        raise ValueError("Could not decode audio array/sample rate")
    if hasattr(samples, "detach"):
        samples = samples.detach().cpu().numpy()
    arr = np.asarray(samples, dtype=np.float32)
    if arr.ndim == 0 or arr.size == 0:
        raise ValueError("Empty audio")
    if arr.ndim == 2:
        # torchcodec commonly returns [channels, samples], soundfile [samples, channels].
        if arr.shape[0] <= 8 and arr.shape[1] > 8:
            arr = arr.mean(axis=0)
        elif arr.shape[1] <= 8:
            arr = arr.mean(axis=1)
        else:
            raise ValueError("Unsupported multichannel audio shape: " + str(arr.shape))
    elif arr.ndim != 1:
        raise ValueError("Unsupported audio shape: " + str(arr.shape))
    return arr, int(float(rate))


def _resample(arr: Any, source_rate: int, target_rate: int, np: Any) -> Any:
    if source_rate == target_rate:
        return arr
    from scipy.signal import resample_poly

    divisor = math.gcd(source_rate, target_rate)
    return np.asarray(resample_poly(arr, target_rate // divisor, source_rate // divisor), dtype=np.float32)


def prepare(args: argparse.Namespace) -> dict[str, Any]:
    try:
        import numpy as np
        import soundfile as sf
        from datasets import load_dataset
    except ImportError as exc:
        raise RuntimeError("Install training/requirements.txt first") from exc

    if args.train_percent <= 0 or args.test_percent <= 0 or args.train_percent + args.test_percent > 100:
        raise ValueError("train/test percentages must be positive and sum to at most 100")
    if args.sample_rate <= 0 or args.min_seconds <= 0 or args.max_seconds <= args.min_seconds:
        raise ValueError("Invalid sample rate or duration limits")
    if args.eval_prompt_count < 1 or args.max_train_samples < 0:
        raise ValueError("eval-prompt-count must be positive and max-train-samples cannot be negative")
    if not 0 <= args.max_cer <= 1:
        raise ValueError("max-cer must be between 0 and 1; 0 disables this optional filter")

    output = Path(args.output_dir).expanduser().resolve()
    output.mkdir(parents=True, exist_ok=True)
    if any(output.iterdir()):
        raise RuntimeError(f"{output} is not empty; choose a fresh output directory")
    wav_dir = output / "wavs"
    wav_dir.mkdir(parents=True, exist_ok=True)

    print(
        f"Loading {args.dataset_id!r}, files={args.data_files!r}, "
        f"revision={args.revision!r}, split={args.split!r} (streaming)"
    )
    dataset = load_dataset(
        args.dataset_id,
        data_files=args.data_files,
        split=args.split,
        streaming=True,
        revision=args.revision or None,
    )

    train_meta = (output / "metadata.csv").open("w", encoding="utf-8", newline="")
    heldout_meta = (output / "metadata.heldout.csv").open("w", encoding="utf-8", newline="")
    written = {"train": 0, "heldout": 0}
    seconds = {"train": 0.0, "heldout": 0.0}
    cer_sum = {"train": 0.0, "heldout": 0.0}
    cer_count = {"train": 0, "heldout": 0}
    eval_rows: list[tuple[float, str, str]] = []
    skipped = {"quality": 0, "cer": 0, "text": 0, "split": 0, "duration": 0, "audio": 0, "train_cap": 0}
    metadata_handles = {"train": train_meta, "heldout": heldout_meta}

    try:
        for row_index, row in enumerate(dataset):
            if not record_quality_ok(row, args.match_quality):
                skipped["quality"] += 1
                continue
            text = record_text(row)
            if not text:
                skipped["text"] += 1
                continue
            cer = record_cer(row)
            if args.max_cer and cer is not None and cer > args.max_cer:
                skipped["cer"] += 1
                continue
            identity = record_identity(row, row_index)
            split_name = assign_split(stable_fraction(identity), args.train_percent, args.test_percent)
            if split_name is None:
                skipped["split"] += 1
                continue
            if split_name == "train" and args.max_train_samples and written["train"] >= args.max_train_samples:
                skipped["train_cap"] += 1
                continue
            try:
                arr, source_rate = _array_and_rate(row.get("audio"), row, np, sf)
                duration = len(arr) / source_rate
                if duration < args.min_seconds or duration > args.max_seconds:
                    skipped["duration"] += 1
                    continue
                arr = _resample(arr, source_rate, args.sample_rate, np)
                if not np.isfinite(arr).all():
                    raise ValueError("Audio contains NaN/Inf")
                arr = np.clip(arr, -1.0, 1.0)
                index = written[split_name] + 1
                utterance_id = f"{split_name}-{index:07d}.wav"
                sf.write(wav_dir / utterance_id, arr, args.sample_rate, subtype="PCM_16")
                metadata_handles[split_name].write(utterance_id + "|" + text + "\n")
                written[split_name] += 1
                seconds[split_name] += len(arr) / args.sample_rate
                if cer is not None:
                    cer_sum[split_name] += cer
                    cer_count[split_name] += 1
                if split_name == "heldout":
                    eval_rows.append((stable_fraction(identity), utterance_id, text))
                if written["train"] and written["train"] % 250 == 0:
                    print(
                        f"Prepared train={written['train']} ({seconds['train'] / 3600:.2f} h), "
                        f"heldout={written['heldout']} ({seconds['heldout'] / 3600:.2f} h)"
                    )
            except Exception as exc:
                skipped["audio"] += 1
                if skipped["audio"] <= 5:
                    print(f"Skipping row {row_index}: {type(exc).__name__}: {exc}", file=sys.stderr)
    finally:
        train_meta.close()
        heldout_meta.close()

    if not written["train"] or not written["heldout"]:
        raise RuntimeError(
            "Train or held-out split is empty. Check dataset fields / quality policy, "
            "or increase the selected shard(s) and split percentages."
        )

    eval_rows.sort(key=lambda item: item[0])
    with (output / "eval-prompts.tsv").open("w", encoding="utf-8", newline="") as prompts:
        prompts.write("reference_wav\ttranscript\n")
        for _, filename, text in eval_rows[: args.eval_prompt_count]:
            prompts.write(filename + "\t" + text + "\n")

    summary = {
        "dataset_id": args.dataset_id,
        "data_files": args.data_files,
        "revision": args.revision,
        "source_split": args.split,
        "match_quality_policy": args.match_quality,
        "max_cer": args.max_cer,
        "train_percent": args.train_percent,
        "test_percent": args.test_percent,
        "sample_rate": args.sample_rate,
        "train_utterances": written["train"],
        "train_hours": round(seconds["train"] / 3600, 3),
        "mean_train_utterance_seconds": round(seconds["train"] / written["train"], 3),
        "mean_train_cer": round(cer_sum["train"] / cer_count["train"], 5) if cer_count["train"] else None,
        "heldout_utterances": written["heldout"],
        "heldout_hours": round(seconds["heldout"] / 3600, 3),
        "mean_heldout_cer": round(cer_sum["heldout"] / cer_count["heldout"], 5) if cer_count["heldout"] else None,
        "metadata": "metadata.csv",
        "heldout_metadata": "metadata.heldout.csv",
        "audio_dir": "wavs",
        "skipped": skipped,
    }
    (output / "prepared-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return summary


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset-id", default=DEFAULT_DATASET)
    parser.add_argument("--data-files", default=DEFAULT_DATA_FILES, help="HF dataset file or glob; use dataset/*.parquet for all shards")
    parser.add_argument("--revision", default=DEFAULT_REVISION, help="Hub commit/revision; use main with a multi-shard glob")
    parser.add_argument("--split", default="train")
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--sample-rate", type=int, default=TARGET_RATE)
    parser.add_argument("--match-quality", choices=("high", "all"), default="high")
    parser.add_argument("--max-cer", type=float, default=0.0, help="Optional upper bound on CER; 0 disables this filter")
    parser.add_argument("--train-percent", type=float, default=90.0)
    parser.add_argument("--test-percent", type=float, default=10.0)
    parser.add_argument("--max-train-samples", type=int, default=0, help="0 means no cap; held-out rows are not capped")
    parser.add_argument("--eval-prompt-count", type=int, default=24)
    parser.add_argument("--min-seconds", type=float, default=0.5)
    parser.add_argument("--max-seconds", type=float, default=15.0)
    return parser


if __name__ == "__main__":
    try:
        prepare(build_parser().parse_args())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise SystemExit(1)
