import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))


class IngredientTest(unittest.TestCase):
    def test_build_resolves_pizza_through_bread_dough(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "fixture.json"
            command = [sys.executable, str(ROOT / "build_ingredients.py"), "--output", str(out)]
            if snapshot_dir := os.environ.get("ELIN_SNAPSHOT_DIR"):
                command.extend(["--snapshot-dir", snapshot_dir])
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            first = out.read_bytes()
            subprocess.run(result.args, capture_output=True, text=True, check=True)
            self.assertEqual(first, out.read_bytes())
            data = json.loads(first)
        gods = {k: v for k, v in data["database"].items() if v["kind"] == "god"}
        self.assertEqual(len(gods), 13)
        self.assertEqual([x["id"] for x in gods["religion:wind"]["rewardReference"]["artifacts"]], ["shirt_wind", "windbow"])
        self.assertIsNone(gods["religion:eyth"]["rewardReference"])
        self.assertIn("worship", gods["religion:earth"])
        milking = data["database"]["skill:milking"]
        self.assertIn("unused", milking["mechanics"][0])
        self.assertIn("milk animals", milking["description"].lower())
        self.assertIn("skill:taming", milking["related"])
        pizza = data["recipes"]["recipe:734"]
        self.assertEqual(pizza["station"], "thing:oven")
        self.assertEqual([s["optional"] for s in pizza["slots"]], [False, True, True, True, True])
        self.assertEqual(pizza["slots"][0]["documentedCandidates"][0], "thing:dough_bread")
        self.assertIn("thing:dough_cake", pizza["slots"][0]["documentedCandidates"])
        dough = data["recipes"]["processor:6"]
        self.assertEqual(dough["output"], "thing:dough_bread")
        self.assertEqual(dough["station"], "thing:millstone")
        self.assertEqual([s["options"] for s in dough["slots"]], [
            ["thing:wheat", "thing:rice_plant"], ["thing:yeast"],
        ])
        self.assertEqual(data["origins"]["thing:dough_bread"]["evidence"]["kind"], "inferred_join")
        source, = data["acquisition"]["thing:wheat"]
        self.assertEqual(source["place"], "zone:yowyn")
        self.assertEqual(source["evidence"]["kind"], "community")
        self.assertIn("karma", source["caveat"])
        from build_ingredients import slot_accepts

        self.assertIs(slot_accepts(data, "recipe:734", 0, "thing:dough_bread"), True)
        self.assertIs(slot_accepts(data, "recipe:734", 0, "thing:oven"), False)
        self.assertIsNone(slot_accepts(data, "recipe:734", 0, "thing:unimported"))
        self.assertIs(slot_accepts(data, "recipe:734", 1, None), True)
        self.assertIs(slot_accepts(data, "recipe:734", 0, None), False)
        self.assertIs(slot_accepts(data, "processor:6", 0, "thing:rice_plant"), True)
        self.assertIs(slot_accepts(data, "processor:6", 0, "thing:yeast"), False)
        self.assertIsNone(slot_accepts(data, "recipe:734", 1, "thing:yeast"))

    def test_build_rejects_mismatched_pin_before_writing(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "things.csv").write_text("id,name\n734,pizza\n")
            out = folder / "fixture.json"
            result = subprocess.run(
                [sys.executable, str(ROOT / "build_ingredients.py"), "--output", str(out),
                 "--snapshot-dir", str(folder)], capture_output=True, text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Snapshot checksum mismatch: things.csv", result.stderr)
            self.assertFalse(out.exists())
