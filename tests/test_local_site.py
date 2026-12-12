import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
GAME = Path(os.environ.get("ELIN_GAME_ROOT", Path.home() / "GameHub/steamapps/common/Elin"))


class LocalSiteTest(unittest.TestCase):
    @unittest.skipUnless((GAME / "Package/_Elona/Texture/objs_S.png").is_file(), "Elin atlas not installed")
    def test_build_stages_site_and_original_game_tiles(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "site"
            result = subprocess.run([sys.executable, str(ROOT / "build_local_site.py"),
                                     "--game-root", str(GAME), "--output", str(out)],
                                    text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            for name in ("index.html", "app.js", "cooking.mjs", "crafting.mjs", "farm.mjs", "guides.mjs", "database.mjs", "gods.mjs", "weapons.mjs", "mechanics.mjs", "style.css"):
                self.assertTrue((out / name).is_file(), name)
            self.assertIn('rel="icon" type="image/svg+xml" href="favicon.svg"', (out / "index.html").read_text())
            self.assertEqual((out / "favicon.svg").read_bytes(), (ROOT / "site/favicon.svg").read_bytes())
            bundle = json.loads((out / "ingredients.json").read_text())
            self.assertIn("recipe:734", bundle["recipes"])
            from PIL import Image, ImageChops
            with Image.open(GAME / "Package/_Elona/Texture/objs_S.png") as atlas:
                for key, tile in [("734", 3722), ("dough_bread", 3411), ("wheat", 3410),
                                  ("rice_plant", 3425), ("yeast", 3416)]:
                    x, y = tile % 100 * 32, tile // 100 * 32
                    with Image.open(out / "icons" / (key + ".png")) as image:
                        self.assertEqual(image.size, (32, 32))
                        self.assertIsNotNone(image.getbbox())
                        self.assertTrue(all(b.getbbox() is None for b in ImageChops.difference(
                            image, atlas.crop((x, y, x + 32, y + 32)).convert("RGBA")
                        ).split()), key)
            for key in ("golden_knight", "fairysan", "cat_black", "blunt_earth", "scythe_kumi", "luckydagger", "exile", "defender", "staff_element", "pole_holy",
                        "black_angel", "android", "shirt_wind", "windbow", "cloak_mani", "gun_mani",
                        "white_vixen", "fox_maid", "militant", "kogitsunemaru", "sword_muramasa2", "warmonger"):
                with Image.open(out / "icons" / (key + ".png")) as image:
                    self.assertIsNotNone(image.getbbox(), key)
            self.assertFalse((out / "objs_S.png").exists())
