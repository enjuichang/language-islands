"""Local projection regressions. Run with the project's Python environment."""
import importlib.util
from pathlib import Path
import sys
from unittest import TestCase, main, mock

import numpy as np

scripts = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(scripts))
spec = importlib.util.spec_from_file_location("project", scripts / "bunpro-project.py")
project = importlib.util.module_from_spec(spec)
spec.loader.exec_module(project)


class MeaningTests(TestCase):
    def test_history_preserves_the_nearest_studied_definitions(self):
        days = [""] + ["2026-03-03"] * 8 + ["2026-02-02"] * 4 + ["2026-01-01"] * 7
        words = [{"source_item_id": i, "studied_on": day} for i, day in enumerate(days)]
        order = list(range(1, len(words)))
        links = project.dated_neighbors(words, 0, order, np.arange(len(order)) / 100)
        for day in sorted(set(days)):
            visible = {i for i, when in enumerate(days) if when <= day}
            self.assertEqual([link["id"] for link in links if link["id"] in visible][:8],
                             [i for i in order if i in visible][:8])

    def test_continent_encoder_inputs_only_follow_english_glosses(self):
        words = [{"source_item_id": i, "studied_on": "", "word": form, "reading": form, "en": gloss}
                 for i, (form, gloss) in enumerate([("母", "mother"), ("お母さん", "mother"), ("母音", "vowel")])]
        labels = [("家族", "Family", "", "relatives"), ("言葉", "Language", "", "speech")]
        calls = []

        def encode(texts, prompts, cache):
            calls.append(texts)
            semantic = np.array([[1., 0.], [1., 0.], [0., 1.]])
            return semantic, semantic, semantic

        with mock.patch.object(project, "projection", side_effect=encode), mock.patch.object(Path, "exists", return_value=False):
            project.project_words(words, labels)
        self.assertEqual(calls[1], ["query: mother", "query: mother", "query: vowel"])
        self.assertEqual(words[0]["semantic"]["neighbors"][0], {"id": 1, "distance": 0})
        self.assertEqual(words[0]["semantic"]["cluster"], words[1]["semantic"]["cluster"])
        self.assertNotEqual(words[0]["semantic"]["cluster"], words[2]["semantic"]["cluster"])


if __name__ == "__main__":
    main()
