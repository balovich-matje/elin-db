"""Build the public feedback site independently of the installed game."""

import argparse
import json
from pathlib import Path
import shutil

from build_ingredients import build
from build_local_site import ROOT, stage_frontend

# These keys carry verbatim game prose or IDs for local-only art.
LOCAL_FIELDS = {"description", "detail", "summary", "notes", "icon", "furniturePrefixes"}
FEEDBACK_URL = "https://github.com/balovich-matje/elin-db/issues/new"
CTEXT = "Unofficial Elin reference · Local preview"


def public_data(value):
    if isinstance(value, dict):
        return {key: ([] if key == "notes" else public_data(child))
                for key, child in value.items() if key not in LOCAL_FIELDS or key == "notes"}
    if isinstance(value, list):
        return [public_data(child) for child in value]
    return value


def stage_public(out, snapshot_dir=None):
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise ValueError("Public output directory must be empty")
    fixture = public_data(build(snapshot_dir))
    stage_frontend(out)
    (out / "ingredients.json").write_text(json.dumps(fixture, ensure_ascii=False), encoding="utf-8")
    index = out / "index.html"
    html = index.read_text(encoding="utf-8")
    if html.count(CTEXT) != 1:
        raise ValueError("Expected one preview footer label")
    index.write_text(html.replace('<html lang="en">', '<html lang="en" data-public-preview>')
                     .replace('<title>', '<meta name="robots" content="noindex">\n  <title>', 1)
                     .replace(CTEXT, f'Unofficial Elin reference · Feedback preview · <a href="{FEEDBACK_URL}">Send feedback</a>'),
                     encoding="utf-8")
    (out / ".nojekyll").touch()
    shutil.copyfile(ROOT / "LICENSE", out / "LICENSE")
    (out / "ocr/NOTICE.txt").write_text(
        "Tesseract.js and Tesseract.js-core: see bundled license files.\n"
        "English trained data: https://github.com/tesseract-ocr/tessdata_best (Apache-2.0).\n",
        encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot-dir", type=Path)
    parser.add_argument("--output", type=Path, default=ROOT / ".pages")
    args = parser.parse_args()
    try:
        stage_public(args.output, args.snapshot_dir)
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"Public site build failed: {exc}\n")
    print(args.output)


if __name__ == "__main__":
    main()
