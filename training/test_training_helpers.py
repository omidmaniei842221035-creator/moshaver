"""Small offline tests for the public-data and browser-packaging helpers."""
from __future__ import annotations

import base64
import json
import re
import tempfile
import unittest
from pathlib import Path

from package_voice import package_voice
from prepare_public_dataset import (
    assign_split,
    clean_transcript,
    record_cer,
    record_quality_ok,
    record_text,
    stable_fraction,
)


class DatasetPreparationTests(unittest.TestCase):
    def test_pipe_delimiter_and_whitespace_are_sanitized(self) -> None:
        self.assertEqual(clean_transcript("  متن | آزمایشی\n بعد  "), "متن آزمایشی بعد")

    def test_transcript_field_is_used(self) -> None:
        self.assertEqual(record_text({"transcript": "متن فارسی"}), "متن فارسی")

    def test_high_quality_filter_handles_hub_column_names(self) -> None:
        self.assertTrue(record_quality_ok({"match_quality": "HIGH"}, "high"))
        self.assertTrue(record_quality_ok({"match quality": "high"}, "high"))
        self.assertFalse(record_quality_ok({"match_quality": "MIDDLE"}, "high"))
        self.assertTrue(record_quality_ok({"match_quality": "MIDDLE"}, "all"))
        self.assertTrue(record_quality_ok({"transcript": "no quality column"}, "high"))

    def test_cer_is_read_without_treating_it_as_audio_quality(self) -> None:
        self.assertEqual(record_cer({"CER": 0.05}), 0.05)
        self.assertIsNone(record_cer({"cer": "missing"}))
        self.assertIsNone(record_cer({"CER": 1.5}))

    def test_hash_split_is_deterministic_and_disjoint(self) -> None:
        self.assertEqual(stable_fraction("302-27.wav"), stable_fraction("302-27.wav"))
        self.assertEqual(assign_split(0.02, train_percent=80, test_percent=10), "heldout")
        self.assertEqual(assign_split(0.50, train_percent=80, test_percent=10), "train")
        self.assertIsNone(assign_split(0.95, train_percent=80, test_percent=10))


class BrowserPackageTests(unittest.TestCase):
    def test_package_emits_loader_metadata_and_base64_chunks(self) -> None:
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            model = root / "tiny.onnx"
            config = root / "tiny.onnx.json"
            output = root / "out"
            model.write_bytes(bytes(range(32)))
            config.write_text(
                json.dumps(
                    {
                        "audio": {"sample_rate": 22050},
                        "espeak": {"voice": "fa"},
                        "phoneme_id_map": {"_": [0], "^": [1], "$": [2]},
                    }
                ),
                encoding="utf-8",
            )
            summary = package_voice(
                model,
                config,
                output,
                voice_id="test-voice",
                name="صدای آزمایشی",
                chunk_chars=8,
            )
            self.assertEqual(summary["model_bytes"], 32)
            self.assertEqual(summary["part_count"], 6)
            wrapper = (output / "voice-test-voice.js").read_text(encoding="utf-8")
            self.assertIn('"parts":6', wrapper)
            self.assertIn('"len":32', wrapper)
            self.assertTrue((output / "test-voice-0.js").exists())
            self.assertTrue((output / "test-voice-5.js").exists())
            self.assertTrue((output / "manifest-entry.js.txt").exists())
            encoded_parts = []
            for index in range(summary["part_count"]):
                chunk = (output / f"test-voice-{index}.js").read_text(encoding="ascii")
                match = re.search(r'window\.TTS_PART&&window\.TTS_PART\("test-voice",\d+,"([^"]+)"\)', chunk)
                self.assertIsNotNone(match)
                encoded_parts.append(match.group(1))
            self.assertEqual(base64.b64decode("".join(encoded_parts)), model.read_bytes())


if __name__ == "__main__":
    unittest.main()
