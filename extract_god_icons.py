"""Extract exact UI sprites by name from the installed game (local only).

Run: uv run --no-project --with UnityPy==1.25.0 python extract_god_icons.py
"""
from pathlib import Path
import argparse
import json
import UnityPy


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--game-root", type=Path, default=Path.home()/"GameHub/steamapps/common/Elin")
    p.add_argument("--output", type=Path, default=Path(__file__).resolve().parent/"data/local/god-icons")
    args = p.parse_args()
    version = json.loads((args.game_root / "version.json").read_text(encoding="utf-8-sig"))
    if (version["versionText"], version["channel"]) != ("EA 23.362 Patch 1", "Stable"):
        p.exit(1, "Attribute sprites require the matching Stable install.\n")
    root = args.game_root / "Elin_Data"
    names = {"ele_"+a for a in ("STR", "END", "DEX", "PER", "LER", "WIL", "MAG", "CHA", "LUC", "SPD")}
    env = UnityPy.load(str(root/"resources.assets"), str(root/"sharedassets0.assets"))
    args.output.mkdir(parents=True, exist_ok=True)
    hits = set()
    for obj in env.objects:
        if obj.type.name == "Sprite" and (name := obj.peek_name()) in names:
            img = obj.read().image
            if img.getbbox():
                img.save(args.output/(name+".png"))
                hits.add(name)
    if not {"ele_STR", "ele_END", "ele_DEX", "ele_PER", "ele_LER", "ele_WIL", "ele_MAG", "ele_CHA"} <= hits:
        p.exit(1, f"Required attribute sprites missing: {sorted(names - hits)}\n")
    print(f"Extracted {len(hits)} attribute sprites")


if __name__ == "__main__":
    main()
