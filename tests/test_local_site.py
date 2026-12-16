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
    @unittest.skipUnless((GAME / "Package/_Elona/Map").is_dir(), "Elin maps not installed")
    def test_pinned_character_archives(self):
        import hashlib
        sites = json.loads((ROOT / 'data/character-placements.json').read_text())['sites']
        for site in sites.values():
            with self.subTest(archive=site['map']):
                archive = GAME / 'Package/_Elona/Map' / site['map']
                self.assertEqual(hashlib.sha256(archive.read_bytes()).hexdigest(), site['sha256'])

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
            if os.environ.get("ELIN_SNAPSHOT_DIR"):
                labels = bundle.get('furniturePrefixes', [])
                self.assertEqual(len(labels), 12)
                self.assertEqual((labels[2],labels[-1]), ('cool','godly'))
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
            if os.environ.get("ELIN_SNAPSHOT_DIR"):
                bundle = json.loads((out / "ingredients.json").read_text())
                self.assertNotIn("icon",bundle["database"]["thing:cauldron2"])
                for ref, atlas_name, cell, tile in [("chara:korgon", "objs_CLL", 256, 3), ("chara:unicorn", "objs_CL", 256, 207),
                                                     ("chara:kraken", "objs_CL", 256, 202),
                                                     ("chara:shark_mech", "objs_CL", 256, 206),
                                                     ("thing:cauldron", "objs", 64, 2823)]:
                    path = out / "icons" / (bundle["database"][ref]["icon"] + ".png")
                    self.assertTrue(path.is_file(), ref)
                    with Image.open(path) as image, Image.open(GAME / "Package/_Elona/Texture" / (atlas_name + ".png")) as sheet:
                        x, y = tile % 100 * cell, tile // 100 * cell
                        source = sheet.crop((x, y, x + cell, y + cell)).convert("RGBA")
                        self.assertEqual(image.tobytes(), source.crop(source.getbbox()).tobytes(), ref)
            self.assertFalse((out / "objs_S.png").exists())
            if os.environ.get("ELIN_SNAPSHOT_DIR"):
                for ref, stem in [('chara:minotaur','catalog_objs_CL_128x256_113'),('thing:caseL','catalog_objs_L_80x64_1603')]:
                    self.assertEqual(bundle['database'][ref].get('icon'),stem)
                for ref, atlas_name, cell, tile in [('chara:bat','objs_C',128,1710), ('thing:wheat','objs_S',32,3410), ('thing:bed','objs',64,1604)]:
                    self.assertTrue(bundle['database'][ref].get('icon'),ref)
                    path = out / 'icons' / (bundle['database'][ref]['icon']+'.png')
                    with Image.open(path) as image, Image.open(GAME / 'Package/_Elona/Texture' / (atlas_name+'.png')) as sheet:
                        x,y=tile%100*cell,tile//100*cell
                        source=sheet.crop((x,y,x+cell,y+cell)).convert('RGBA')
                        self.assertEqual(image.tobytes(),source.crop(source.getbbox()).tobytes())
