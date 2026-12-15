"""Stage a local-only static site with selected tiles from the installed game."""

import argparse
import mmap
import struct
import json
from pathlib import Path
import shutil
import os

ROOT = Path(__file__).resolve().parent
TILES = {"734": 3722, "dough_bread": 3411, "wheat": 3410, "rice_plant": 3425, "yeast": 3416}


def furniture_prefixes(game):
    # Unity LangList row: aligned key, empty field, then JP and EN arrays.
    marker = struct.pack('<I', 17) + b'quality_furniture' + bytes(7)
    with (game / 'Elin_Data/sharedassets0.assets').open('rb') as stream, \
            mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as asset:
        start = asset.find(marker)
        if start < 0:
            return []
        pos = start + len(marker)
        names = []
        for _ in range(2):
            if asset[pos:pos+4] != struct.pack('<I', 12):
                return []
            pos += 4
            names = []
            for _ in range(12):
                size = int.from_bytes(asset[pos:pos+4], 'little')
                if not 0 < size <= 128:
                    return []
                names.append(asset[pos+4:pos+4+size].decode('utf-8'))
                pos += 4 + ((size + 3) // 4) * 4
        return names


def stage(game, out):
    from PIL import Image

    fixture_path = ROOT / "data/local/ingredients.json"
    fixture = json.loads(fixture_path.read_text(encoding="utf-8"))
    version = json.loads((game / "version.json").read_text(encoding="utf-8-sig"))
    if (version["versionText"], version["channel"]) != (fixture["snapshot"]["build"], "Stable"):
        raise ValueError("Game atlas and ingredient fixture must be from the same Stable build")
    with Image.open(game / "Package/_Elona/Texture/objs_S.png") as atlas:
        if atlas.size != (2048, 2048):
            raise ValueError("Unexpected small-object atlas dimensions")
        icons = {}
        for key, tile in TILES.items():
            if f"thing:{key}" not in fixture["records"]:
                raise ValueError(f"Icon has no fixture entry: {key}")
            x, y = tile % 100 * 32, tile // 100 * 32
            icons[key] = atlas.crop((x, y, x + 32, y + 32)).convert("RGBA")
            if not icons[key].getbbox():
                raise ValueError(f"Empty icon tile: {key}")
    for atlas_name, cell, tiles in (
        ("objs_C.png", 128, {"golden_knight": 1212, "fairysan": 817, "cat_black": 1408, "exile": 1703, "defender": 1213, "black_angel": 819, "android": 822, "white_vixen": 821, "fox_maid": 820, "militant": 823}),
        ("objs.png", 64, {"blunt_earth": 4400, "scythe_kumi": 4311, "pole_holy": 4403, "sword_muramasa2": 4308}),
        ("objs_S.png", 32, {"luckydagger": 817, "staff_element": 920, "windbow": 823, "shirt_wind": 833, "cloak_mani": 834, "gun_mani": 832, "kogitsunemaru": 826, "warmonger": 829}),
    ):
        with Image.open(game / "Package/_Elona/Texture" / atlas_name) as atlas:
            for key, index in tiles.items():
                x, y = index % 100 * cell, index // 100 * cell
                icon = atlas.crop((x, y, x + cell, y + cell)).convert("RGBA")
                if not icon.getbbox():
                    raise ValueError(f"Empty reward sprite: {key}")
                icons[key] = icon.crop(icon.getbbox())
    for icon in (ROOT / "data/local/god-icons").glob("ele_*.png"):
        with Image.open(icon) as image:
            icons[icon.stem] = image.convert("RGBA")
    (out / "icons").mkdir(parents=True, exist_ok=True)
    for key, icon in icons.items():
        icon.save(out / "icons" / (key + ".png"))
    stage_frontend(out)
    if snapshot_dir := os.environ.get("ELIN_SNAPSHOT_DIR"):
        from local_sprites import stage_catalog
        stage_catalog(game, out, fixture, Path(snapshot_dir))
        fixture['furniturePrefixes'] = furniture_prefixes(game)
        (out / "ingredients.json").write_text(json.dumps(fixture,ensure_ascii=False),encoding="utf-8")
    else:
        shutil.copyfile(fixture_path, out / "ingredients.json")


def stage_frontend(out):
    out.mkdir(parents=True, exist_ok=True)
    for file in ("index.html", "app.js", "condition.mjs", "cooking.mjs", "crafting.mjs", "farm.mjs", "guides.mjs", "database.mjs", "gods.mjs", "weapons.mjs", "mechanics.mjs", "genes.mjs", "gene-ocr.mjs", "night-chart.svg", "favicon.svg", "style.css"):
        shutil.copyfile(ROOT / "site" / file, out / file)
    vendor = out / "ocr"
    vendor.mkdir(exist_ok=True)
    for src, dst in {
        "tesseract.js/dist/tesseract.esm.min.js": "tesseract.mjs",
        "tesseract.js/dist/worker.min.js": "worker.min.js",
        "tesseract.js/dist/tesseract.min.js.LICENSE.txt": "tesseract.LICENSE.txt",
        "tesseract.js/dist/worker.min.js.LICENSE.txt": "worker.LICENSE.txt",
        "tesseract.js-core/tesseract-core-lstm.wasm.js": "tesseract-core-lstm.wasm.js",
        "tesseract.js-core/LICENSE": "core.LICENSE.txt",
        "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz": "eng.traineddata.gz",
    }.items():
        path = ROOT / "node_modules" / src
        if not path.is_file():
            raise ValueError("Missing OCR dependencies; run npm ci --ignore-scripts first")
        shutil.copyfile(path, vendor / dst)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game-root", type=Path, default=Path.home() / "GameHub/steamapps/common/Elin")
    parser.add_argument("--output", type=Path, default=ROOT / "data/local/site")
    args = parser.parse_args()
    try:
        stage(args.game_root, args.output)
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"Local site build failed: {exc}\n")
    print(args.output)


if __name__ == "__main__":
    main()
