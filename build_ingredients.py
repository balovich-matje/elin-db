"""Build the small local Stable ingredient fixture using only the standard library."""

import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
import urllib.request

from catalog import add_processes, add_items, omit_item, add_references, reference_exclusion

ROOT = Path(__file__).resolve().parent
COMMIT = "b2305e8f01a6c4c9b2a1d3a263f66fd6e0e20d55"
BUILD = "EA 23.362 Patch 1"
SNAPSHOT = f"https://raw.githubusercontent.com/pocke/elin-chara-viewer/{COMMIT}/db/EA%2023.362%20Patch%201"
HASHES = {
    "materials.csv": "ffd916e7d60493a02551fdd25b44e17a6e66073e43a721f581b403758c057dd7",
    "objs.csv": "d406a2e739613295fdbc71f99438edf48194a461affd51f4c0cd7fa332357518",
    "charas.csv": "82ecde76e5b3e18b078ebbb05004576705851a9d5b718c511230f24c045cefde",
    "religions.csv": "99943686819f2bd368191eee268f3c6772460de102bfcf207de52af83bd6952d",
    "races.csv": "1c6e31f9a6ee12b526a0062d4e59f97b22e7de861ffe02a81f5be98ad6e2467a",
    "jobs.csv": "0716fcd202913abd6988bb674f46081615806a3688758414d0aaa785299dd2fa",
    "elements.csv": "38fe3c2f728775760737a49a804ef0c19c125870ecec018f8e1294e0c1703334",
    "calc.csv": "1cb391e8e22e80a141703933f57c09e2019ee068da560deb3bdde6a4444b09b3",
    "stats.csv": "2641207b596a8daf405ff784f026353b555c454b23fe3f1ab5d3baa4e52ba7f3",
    "things.csv": "23250b3c940be40e037185ba1930c11c7a739deb6c0089f0b5c65eef040dae1f",
    "recipes.csv": "1a0392d8cbf1c728a254e823ae6eea7754827b3d84a0df324172d85edb256ba7",
    "categories.csv": "0cd795784952feaace21f81ff165ab32bd2ba212b3284745789d32f3d4202e71",
    "zones.csv": "35d86c6dbf20cc1987fd915b3b2f09b69a94f6152f72e8d8f414ce4d56585fde",
}


def read_snapshot(table, snapshot_dir):
    url = f"{SNAPSHOT}/{table}"
    if snapshot_dir is None:
        with urllib.request.urlopen(url, timeout=15) as response:
            raw = response.read(8 * 1024 * 1024)
    else:
        raw = (snapshot_dir / table).read_bytes()
    if hashlib.sha256(raw).hexdigest() != HASHES[table]:
        raise ValueError(f"Snapshot checksum mismatch: {table}")
    return raw


def selected_rows(table, ids, snapshot_dir):
    raw = read_snapshot(table, snapshot_dir)
    rows = {}
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
        if row["id"] in ids:
            if row["id"] in rows:
                raise ValueError(f"Duplicate ID in {table}: {row['id']}")
            rows[row["id"]] = row
    if rows.keys() != ids:
        raise ValueError(f"Missing from {table}: {sorted(ids - rows.keys())}")
    return rows


def evidence(table, key):
    return {"kind": "snapshot", "table": table, "key": key, "url": f"{SNAPSHOT}/{table}"}


def build(snapshot_dir=None):
    notes = json.loads((ROOT / "data/ingredient-evidence.json").read_text(encoding="utf-8"))
    things = selected_rows("things.csv", {
        "734", "dough", "dough_bread", "wheat", "rice_plant", "yeast", "oven",
        "millstone", "smelter", "vegi", "meat", "nuts", "sugar",
        "bed", "factory_wood", "workbench", "bonfire", "log", "dye", "resin", "plank", "rock",
        "ore", "sword", "weapon_wood", "string", "stick", "rune",
        "dagger", "helm", "shield", "shield_wood", "berry", "mushroom", "ingot", "ore_gem", "blunt_earth", "scythe_kumi", "luckydagger", "altar", "altar_machine", "altar_fox", "altar_fox2", "altar_strife",
    }, snapshot_dir)
    processor_rows = selected_rows("recipes.csv", {"6", "18"}, snapshot_dir)
    zones = selected_rows("zones.csv", {"yowyn", "vernis", "vernis_mine", "tinkerCamp", "palmia", "dungeon", "startSite"}, snapshot_dir)
    categories = selected_rows("categories.csv", {"_seasoning", "seasoning", "bed", "meal_bread", "crafter",
                                                       "sword", "dagger", "head", "shield"}, snapshot_dir)
    if categories["_seasoning"]["_parent"] != "seasoning" or any(
        things[key]["category"] != "_seasoning" for key in ("yeast", "sugar")
    ):
        raise ValueError("Pinned pizza seasoning relationship changed")
    pizza = things["734"]
    mill = processor_rows["6"]
    origin = notes["origin"]
    anchor = origin["match"]
    candidate = things[origin["candidate"]]
    if {key: candidate[key] for key in anchor} != anchor or origin["origin"] not in things:
        raise ValueError("Bread dough origin evidence does not match the pinned row")
    if mill["thing"] != origin["candidate"]:
        raise ValueError("Pinned processor output does not match the documented dough")
    if pizza["factory"] not in things or things["millstone"]["trait"].split(",")[0] != mill["factory"]:
        raise ValueError("Missing or mismatched station")

    slots = []
    for raw in pizza["components"].split(","):
        optional = raw.startswith("+")
        token = raw.removeprefix("+")
        kind = "category" if token.startswith("#") else "thing_or_origin"
        key = token.removeprefix("#")
        if kind == "thing_or_origin" and key not in things:
            raise ValueError(f"Unresolved pizza slot: {raw}")
        candidates = [f"thing:{origin['candidate']}"] if key == origin["origin"] and kind == "thing_or_origin" else []
        slots.append({"raw": raw, "optional": optional, "quantity": 1,
                      "match": {"kind": kind, "id": key}, "documentedCandidates": candidates,
                      "candidateCoverage": "partial" if candidates else "unknown"})

    processors = {}
    for key, station in (("6", "millstone"), ("18", "smelter")):
        row = processor_rows[key]
        if row["thing"] not in things or things[station]["trait"].split(",")[0] != row["factory"]:
            raise ValueError(f"Unresolved processor output or station: {key}")
        inputs = []
        for raw in (row["ing1"], row["ing2"], row["ing3"]):
            if not raw:
                continue
            ids = raw.split(",")
            if not set(ids) <= things.keys():
                raise ValueError(f"Unresolved processor slot: {raw}")
            inputs.append({"raw": raw, "optional": False, "quantity": 1,
                           "options": [f"thing:{item}" for item in ids]})
        processors[f"processor:{key}"] = {"output": f"thing:{row['thing']}", "outputQuantity": int(row["num"]),
            "station": f"thing:{station}", "processorType": row["factory"], "slots": inputs,
            "evidence": evidence("recipes.csv", key), "stationEvidence": evidence("things.csv", station)}

    records = {f"thing:{key}": {"name": row["name"], "nameJa": row["name_JP"],
                               "category": row["category"], "evidence": evidence("things.csv", key)}
               for key, row in things.items()}
    records.update({f"zone:{key}": {"name": row["name"], "nameJa": row["name_JP"],
                                    "evidence": evidence("zones.csv", key)}
                    for key, row in zones.items()})
    for key in ("dough_bread", "yeast", "sugar"):
        values = {part.split("/")[0]: int(part.split("/")[1]) if "/" in part else 1
                  for part in things[key]["elements"].split(",") if part}
        records[f"thing:{key}"]["rawNutrition"] = values["nutrition"]
        records[f"thing:{key}"]["rawMainTraits"] = {trait: values[trait]
            for trait in ("STR", "END", "DEX", "PER", "LER", "WIL", "MAG", "CHA") if trait in values}
    crafting = {}
    for key in ("bed", "factory_wood", "workbench", "bonfire", "734"):
        row = things[key]
        factory = row["factory"]
        station = None if factory == "self" else f"thing:{factory}"
        if station is not None and station not in records:
            raise ValueError(f"Unknown crafting station: {factory}")
        skill = "handicraft"  # TraitSelfFactory or TraitCrafter default in this slice.
        if station is not None:
            params = things[factory]["trait"].split(",")
            if len(params) > 1 and params[1]:
                skill = params[1]
        if key == "734":
            craft_slots = [{"item": f"thing:{slot['match']['id']}" if slot["match"]["kind"] != "category" else None,
                            "category": slot["match"]["id"] if slot["match"]["kind"] == "category" else None,
                            "quantity": slot["quantity"], "optional": slot["optional"], "color": False}
                           for slot in slots]
        else:
            craft_slots = []
            for raw in row["components"].split(","):
                item, _, quantity = raw.removeprefix("$").partition("/")
                if item not in things:
                    raise ValueError(f"Unresolved crafting slot: {raw}")
                craft_slots.append({"item": f"thing:{item}", "quantity": int(quantity or "1"),
                                    "optional": False, "color": raw.startswith("$")})
        recipe_key = row["recipeKey"]
        if recipe_key == "*":
            learning = "always_known"
        elif not recipe_key and not (set(row["tag"].split(",")) & {"hiddenRecipe", "oneblock_only"}):
            learning = "inspiration_candidate"
        else:
            learning = "unknown"
        crafting[f"recipe:{key}"] = {
            "output": f"thing:{key}", "station": station, "quickCraft": factory == "self",
            "skill": skill, "recipeLevel": int(row["LV"]), "learning": learning, "slots": craft_slots,
            "categoryAllowsEnhancement": "enc" in categories[row["category"]]["tag"].split(","),
            "evidence": evidence("things.csv", key),
        }
    # Only stations whose skill behavior is already understood, and literal ingredient slots.
    all_things = {r["id"]: r for r in csv.DictReader(io.StringIO(read_snapshot("things.csv", snapshot_dir).decode("utf-8-sig")))}
    all_categories = {r["id"]: r for r in csv.DictReader(io.StringIO(read_snapshot("categories.csv", snapshot_dir).decode("utf-8-sig")))}
    stations = {"factory_wood": "carpentry", "factory_stone": "sculpture", "factory_metal": "blacksmith",
                "loom": "weaving", "workbench": "handicraft", "self": "handicraft"}
    for key, row in all_things.items():
        factory = row["factory"]
        cat = all_categories.get(row["category"], {})
        if f"recipe:{key}" in crafting or factory not in stations or not row["components"] or not row["name"] or not row["LV"].isdigit() or row["category"] == "block" or cat.get("_parent") == "block":
            continue
        matches = [re.fullmatch(r"(\$?)([^$/#?+]+)(?:/([1-9][0-9]*))?", token) for token in row["components"].split(",")]
        if not all(m and m[2] in all_things for m in matches):
            continue
        if set(row["tag"].split(",")) & {"hiddenRecipe", "oneblock_only", "godArtifact"}:
            continue
        station = None if factory == "self" else f"thing:{factory}"
        for id_ in {key, *(m[2] for m in matches), *([factory] if station else [])}:
            item = all_things[id_]
            records.setdefault(f"thing:{id_}", {"name": item["name"], "nameJa": item["name_JP"], "category": item["category"],
                                                  "evidence": evidence("things.csv", id_)})
        crafting[f"recipe:{key}"] = {
            "output": f"thing:{key}", "station": station, "quickCraft": station is None,
            "skill": stations[factory], "recipeLevel": int(row["LV"]),
            "learning": "always_known" if row["recipeKey"] == "*" else "inspiration_candidate" if not row["recipeKey"] else "unknown",
            "slots": [{"item": f"thing:{m[2]}", "quantity": int(m[3] or 1), "optional": False, "color": bool(m[1])} for m in matches],
            "categoryAllowsEnhancement": "enc" in cat.get("tag", "").split(","), "evidence": evidence("things.csv", key),
        }
    characters = selected_rows("charas.csv", {"spider_queen", "putty", "chicken", *NPC_REFERENCES, "golden_knight", "fairysan", "cat_black"}, snapshot_dir)
    materials = selected_rows("materials.csv", {"0", "1", "2", "3", "12", "13", "18", "19", "55", "107", "16", "17", "29", "31", "34", "36", "38", "41", "43", "69", "71", "75", "76", "92", "20"}, snapshot_dir)
    objects = selected_rows("objs.csv", {"6", "18", "35", "58", "72", "88"}, snapshot_dir)
    farm = build_farm(things, zones, records, materials, objects["18"], characters["spider_queen"])
    religion_raw = read_snapshot("religions.csv", snapshot_dir)
    gods = {r["id"]: r for r in csv.DictReader(io.StringIO(religion_raw.decode("utf-8-sig")))}
    faith_elements = {r["alias"]: r for r in csv.DictReader(io.StringIO(read_snapshot("elements.csv", snapshot_dir).decode("utf-8-sig")))}
    arrow_calc = selected_rows("calc.csv", {"arrow_"}, snapshot_dir)["arrow_"]
    if tuple(arrow_calc[k] for k in ("num", "sides", "bonus")) != ("1+p/160+e/30", "8+p/12", "p/25"):
        raise ValueError("Arrow spell calculation changed")
    heal_keys = {"SpHealLight", "SpHealHeavy", "SpHealCritical", "SpHeal", "SpHealTouch", "SpHealEris", "SpHealOdina"}
    heal_rows = selected_rows("calc.csv", heal_keys, snapshot_dir)
    database_actions = build_action_entries(faith_elements)
    for key, row in heal_rows.items():
        action = database_actions[f"spell:{key}"]["action"]
        if faith_elements[key]["proc"] == "Heal":
            action.update(preview="heal", diceFields=[row[k] for k in ("num", "sides", "bonus")])
    conditions = {r["alias"]: r for r in csv.DictReader(io.StringIO(read_snapshot("stats.csv", snapshot_dir).decode("utf-8-sig")))}
    condition = conditions["ConBuffStats"]
    if (condition["duration"], condition["durationMax"], condition["gainRes"], condition["defenseAttb"], condition["resistance"]) != ("p/8+5", "999", "0", "", ""):
        raise ValueError("Speed condition calculation changed")
    for key, proc in (("spell:SpSpeedUp", "BuffStats,SPD"), ("spell:SpSpeedDown", "DebuffStats,SPD"),
                      ("ability:ActLulwyTrick", "LulwyTrick,SPD")):
        if faith_elements[key.split(":")[1]]["proc"] != proc:
            raise ValueError(f"Speed action branch changed: {key}")
        database_actions[key]["action"].update(preview="speed", conditionEvidence=evidence("stats.csv", condition["id"]))
    combat_conditions = {
        "SpHero": ("Buff", "ConHero", "p/4+10", "0", "", "STR,p/30+5,DEX,p/30+5", "ConFear,ConConfuse"),
        "SpHolyVeil": ("Buff", "ConHolyVeil", "p/6+5", "0", "", "", "ConFear"),
        "SpWeakness": ("Debuff", "ConWeakness", "p/50+10", "999", "WIL", "", ""),
        "SpBane": ("Debuff", "ConBane", "p/50+10", "999", "LER", "LUC,-50-p/3", ""),
    }
    for key, (branch, alias, duration, cap, defense, effects, nullify) in combat_conditions.items():
        row = conditions[alias]
        expected = (duration, cap, defense, effects, nullify, "20" if branch == "Debuff" else "10", "20" if branch == "Debuff" else "0", "", "")
        fields = ("duration", "durationMax", "defenseAttb", "elements", "nullify", "hexPower", "gainRes", "negate", "resistance")
        if tuple(row[k] for k in fields) != expected or faith_elements[key]["proc"] != f"{branch},{alias}":
            raise ValueError(f"Combat condition changed: {key}")
        database_actions[f"spell:{key}"]["action"].update(preview="combatCondition", conditionEvidence=evidence("stats.csv", row["id"]))
    area_calcs = selected_rows("calc.csv", {"missile_", "breathe_"}, snapshot_dir)
    for key, row in faith_elements.items():
        family = {("ActMissile", "Missile", "SPELL"): "missile", ("ActBreathe", "Breathe", "ABILITY"): "breath"}.get((row["type"],row["proc"],row["group"]))
        if not family:
            continue
        calc = "missile_" if family == "missile" else "breathe_"
        fields = tuple(area_calcs[calc][f] for f in ("num", "sides", "bonus"))
        if fields != (("1+p/1600+e/300", "6+p/12", "") if family == "missile" else ("1+p/80+e/20", "6+p/100", "e/4")):
            raise ValueError(f"Area damage calculation changed: {calc}")
        kind = "spell" if family == "missile" else "ability"
        database_actions[f"{kind}:{key}"]["action"].update(preview=family, calcEvidence=evidence("calc.csv", calc), diceFields=fields)
    reward_keys = [tuple(r["rewards"].split(",")) for r in gods.values() if r["rewards"]]
    reward_charas = selected_rows("charas.csv", {p for p, _ in reward_keys}, snapshot_dir)
    reward_items = selected_rows("things.csv", {a for _, items in reward_keys for a in items.split("|")}, snapshot_dir)
    full_gods = {k: row for k, row in gods.items() if row["rewards"]}
    bestiary = {r["id"]: r for r in csv.DictReader(io.StringIO(read_snapshot("charas.csv", snapshot_dir).decode("utf-8-sig")))
                if r["chance"].isdigit() and int(r["chance"]) > 0 and r["name"] and not any(marker in r["name"] for marker in "#*")}
    database = build_database({**bestiary, **characters}, farm["targets"])
    database.update(build_gear_entries(snapshot_dir, farm["targets"], faith_elements))
    extra_locations = selected_rows("zones.csv", {"kapul", "aquli", "foxtown", "foxtown_nefu", "mysilia", "derphy", "lumiest",
                                                   "truce_ground", "noyel", "windrest", "dungeon_plain", "dungeon_forest",
                                                   "dungeon_ruin", "dungeon_water", "dungeon_factory"}, snapshot_dir)
    database.update(build_world_entries({**zones, **extra_locations}, gods))
    database.update(database_actions)
    for key, god in gods.items():
        entry = database[f"religion:{key}"]
        entry["rewardReference"] = None
        if key not in full_gods:
            def faith_stat(alias, amount):
                row = faith_elements[alias]
                return {"alias": alias, "id": int(row["id"]), "name": row["name"] or alias,
                        "value": amount, "group": row["category"], "notes": list(filter(None, row["textExtra"].split(",")))}
            perk_alias = f"featGod_{key}1"
            bonuses = [faith_stat(a, amount) for a, amount in unpack_elements(god["elements"])]
            if key == "eyth":
                entry["worshipAccess"] = "sacredTwilight"
                entry["faithPreview"] = {
                    "bonuses": bonuses,
                    "perk": faith_stat(perk_alias, 1) if perk_alias in faith_elements else None,
                    "voidFaith": True, "petAt": None, "artifactAt": None,
                }
            elif key in {"oblivion", "harmony"}:
                # ReligionOblivion/ReligionHarmony.CanJoin are both false in the pinned runtime.
                entry["worshipAccess"] = "notJoinable"
                entry["nominalBonuses"] = bonuses
            else:
                raise ValueError(f"Unhandled no-reward deity: {key}")
        if god["rewards"]:
            pet, artifacts = god["rewards"].split(",")
            c = reward_charas[pet]
            entry["rewardReference"] = {
                "apostle": {"id": pet, "description": god["textPet"], "job": c["job"], "level": int(c["LV"])},
                "artifacts": [{"id": a, "name": reward_items[a]["name"], "category": reward_items[a]["category"]}
                              for a in artifacts.split("|")],
            }
    database.update(build_attribute_entries(gods, snapshot_dir))
    database.update(build_skill_entries(gods, snapshot_dir))
    vein = objects["18"]
    vein_skill, vein_base = vein["reqHarvest"].split(",")
    if vein_skill != "mining":
        raise ValueError("Obsidian vein no longer uses Mining")
    obsidian = materials["55"]
    database["skill:mining"]["harvestExample"] = {
        "name": "Obsidian ore vein", "base": int(vein_base), "hardness": int(obsidian["hardness"]),
        "objectHp": int(vein["hp"]), "hard": "hard" in obsidian["tag"].split(","),
        "toolHardness": int(materials["2"]["hardness"]),
    }
    stump = objects["72"]
    stump_skill, stump_base = stump["reqHarvest"].split(",")
    if stump_skill != "lumberjack":
        raise ValueError("Oak stump no longer uses Lumberjacking")
    oak = materials["1"]
    database["skill:lumberjack"]["harvestExample"] = {
        "name": "Oak stump", "base": int(stump_base), "hardness": int(oak["hardness"]),
        "objectHp": int(stump["hp"]), "hard": "hard" in oak["tag"].split(","),
        "toolHardness": int(materials["2"]["hardness"]),
    }
    for key, worship in build_worship(full_gods, {**things, **reward_items}, reward_charas, materials, snapshot_dir).items():
        database[f"religion:{key}"]["worship"] = worship
    database.update(build_resource_entries(things, farm["targets"], snapshot_dir))
    atlas, cooking = build_cooking_atlas(all_things, all_categories, records, slots)
    expand_farm(farm, database, crafting, all_things, records, snapshot_dir)
    site_manifest = json.loads((ROOT / "data/station-placements.json").read_text(encoding="utf-8"))
    if site_manifest["build"] != BUILD:
        raise ValueError("Fixed station placements are not pinned to this build")
    station_sites = {}
    for key, site in sorted(site_manifest["sites"].items()):
        zone = f"zone:{key}"
        location = database[zone]
        if location["kind"] != "location" or not re.fullmatch(r"[a-f0-9]{64}", site["sha256"]):
            raise ValueError(f"Invalid map evidence: {key}")
        location["stationMap"] = {"map": site["map"], "sha256": site["sha256"]}
        location["stations"] = []
        for item, count in sorted(site["stations"].items()):
            row = all_things[item]
            if not isinstance(count, int) or count < 1:
                raise ValueError(f"Invalid station count: {key} {item}")
            ref = f"thing:{item}"
            records.setdefault(ref, {"name": row["name"], "nameJa": row["name_JP"], "evidence": evidence("things.csv", item)})
            location["stations"].append({"item": ref, "count": count})
            station_sites.setdefault(ref, []).append(zone)
    # The hammer and nail rows use literal alternatives with per-choice quantities.
    for key in ("hammer", "nail"):
        row = all_things[key]
        if row["factory"] != "factory_tinker" or all_things[row["factory"]]["trait"] != "Workbench,handicraft" or row["recipeKey"] != "*":
            raise ValueError(f"Pinned tinkering recipe changed: {key}")
        slots = []
        for raw in row["components"].split(","):
            options = []
            for choice in raw.split("|"):
                match = re.fullmatch(r"([a-z0-9_]+)(?:/([1-9][0-9]*))?", choice)
                if not match or match[1] not in all_things:
                    raise ValueError(f"Unsupported tinkering selector: {choice}")
                item, qty = match.groups()
                ref = f"thing:{item}"
                records.setdefault(ref, {"name": all_things[item]["name"], "evidence": evidence("things.csv", item)})
                options.append({"item": ref, "quantity": int(qty or 1)})
            slots.append({**(options[0] if len(options) == 1 else {"options": options}), "optional": False, "color": False})
        records[f"thing:{key}"] = {"name": row["name"], "nameJa": row["name_JP"], "evidence": evidence("things.csv", key)}
        crafting[f"recipe:{key}"] = {"output": f"thing:{key}", "station": "thing:factory_tinker", "quickCraft": False,
            "skill": "handicraft", "recipeLevel": int(row["LV"]), "learning": "always_known", "slots": slots,
            "categoryAllowsEnhancement": False, "evidence": evidence("things.csv", key)}
    for recipe in crafting.values():
        source = all_things[recipe["output"].removeprefix("thing:")]
        if not recipe["categoryAllowsEnhancement"]:
            rule = "category"
        elif int(source["quality"]) >= 4:
            rule = "artifact"
        elif "static_craft" in source["tag"].split(",") or source["factory"] in {
                "factory_floor", "factory_block", "factory_wall", "factory_platform"}:
            rule = "static"
        else:
            rule = "ordinary"
        recipe["enhancementRule"] = rule
        if recipe["station"] in station_sites:
            recipe["stationSites"] = station_sites[recipe["station"]]
    for processor in processors.values():
        output = processor["output"]
        target = records[output]
        farm["targets"].setdefault(output, {"name": target["name"], "nameJa": target["nameJa"],
                                           "kind": "resource", "aliases": [], "evidence": target["evidence"]})
        farm["methods"].setdefault(output, []).append({"kind": "processor", "title": "Process at the " + records[processor["station"]]["name"],
            "station": processor["station"], "inputs": processor["slots"], "outputQuantity": processor["outputQuantity"],
            "stationSites": station_sites.get(processor["station"], []),
            "repeatability": "repeatable", "rate": None, "spoiler": False, "evidence": processor["evidence"],
            "details": ["Ore and ingot are item forms. This row does not establish a source for any particular ore material."]
                       if processor["processorType"] == "Smelter" else [],
            "references": [processor["stationEvidence"]]})
    add_items(database, all_things, all_categories, crafting, atlas, station_sites, farm, evidence)
    tables = {table: list(csv.DictReader(io.StringIO(read_snapshot(table, snapshot_dir).decode("utf-8-sig"))))
              for table in ("races.csv", "jobs.csv", "stats.csv", "elements.csv", "charas.csv", "zones.csv", "objs.csv")}
    add_references(database, tables, evidence)
    add_character_sites(database, tables['zones.csv'])
    add_services(database, tables['charas.csv'])
    add_lessons(database, tables['elements.csv'])
    from merchant_stock import add_stock
    add_stock(database, tables['elements.csv'])
    from stone_routes import add_stone_routes
    add_stone_routes(farm, database)
    stations = {}
    for ref, entry in database.items():
        if entry['kind'] == 'station':
            stations.setdefault(entry['name'], []).append(ref)
    for peers in stations.values():
        if len(peers) < 2:
            continue
        for ref in peers:
            row = all_things[ref.split(':', 1)[1]]
            database[ref].update(stationPeers=[other for other in peers if other != ref],
                                 noBaseTile=not row['_idRenderData'] and row['tiles']=='0')
    for plant in tables['objs.csv']:
        tags = plant['tag'].split(',')
        if 'seed' not in tags:
            continue
        obj, seed = 'obj:'+plant['id'], 'seed:'+plant['id']
        database[obj]['seedVariant'] = seed
        database[seed] = dict(kind='seed', name=plant['name']+' seed', nameJa='', aliases=[],
                              seedOf=obj, category=plant['objType'].title()+' seeds',
                              randomSeed='rareSeed' not in tags and plant['alias']!='redpepper' and int(plant['chance'])>0,
                              evidence=evidence('objs.csv',plant['id']))
        plant_name = database[obj]['name']
        database[seed]['farmTarget'] = seed
        farm['targets'][seed] = {k: database[seed][k] for k in ('kind','name','nameJa','aliases','evidence')}
        route = dict(plant=obj, seed=seed, rate=None, repeatability='repeatable', spoiler=False,
                     evidence=database[seed]['evidence'])
        farm['methods'][seed] = [dict(route, kind='seedRoll', seedChance=int(plant['chance']),
            title='Seed roll from '+plant_name,
            details=['Remove the plant for a chance to get seeds. Just picking the crop won’t give you seeds.'])]
        growth = plant['_growth'].split(',')
        removal = removal_output(growth)
        if removal:
            product, details = removal
            database[product]['farmTarget'] = product
            database[obj]['harvestProduct'] = product
            farm['targets'].setdefault(product, {k: database[product][k] for k in ('kind','name','nameJa','aliases','evidence')})
            farm['methods'].setdefault(product, []).append(dict(route, kind='removal',
                title=f"Remove {plant_name} (plant {plant['id']})", details=details))
            continue
        if len(growth) < 5 or growth[0] not in {'Tree','Crop','Berry','Rice','Wheat','Cactus'}:
            continue
        product = 'thing:'+growth[3]
        if not int(growth[2]) or product not in farm['targets'] or not growth[4].isdigit() or int(growth[4]) < 1:
            continue
        database[product]['farmTarget'] = product
        database[obj]['harvestProduct'] = product
        farm['methods'].setdefault(product, []).append(dict(route, kind='harvest', yieldMax=int(growth[4]),
            title='Harvest from '+plant_name,
            details=['Pick the crop when it’s ripe, before you remove the plant.']))
    feats = {r['alias']: 'element:'+r['id'] for r in tables['elements.csv'] if r['category']=='feat'}
    for race in tables['races.csv']:
        race_ref = 'race:'+race['id']
        for token in race['elements'].split(','):
            feat = feats.get(token.partition('/')[0])
            if feat in database and race_ref in database:
                database[feat].setdefault('innateRaces', []).append(race_ref)
                database[race_ref].setdefault('innateFeats', []).append(feat)
    for ref, character in sorted(database.items(), key=lambda pair: pair[1]['name'].casefold()):
        for identity in character.get('identityLinks', []):
            database[identity].setdefault('examples', []).append(ref)
    process_table = csv.DictReader(io.StringIO(read_snapshot("recipes.csv", snapshot_dir).decode("utf-8-sig")))
    add_processes(database, process_table, all_things, records, station_sites, farm, evidence)
    description_rows = {"things.csv": things, "charas.csv": characters, "materials.csv": materials,
                        "objs.csv": objects, "zones.csv": zones, "religions.csv": gods}
    for entry in database.values():
        source = entry["evidence"]
        row = description_rows.get(source["table"], {}).get(source["key"], {})
        entry.setdefault("description", row.get("detail") or row.get("textFlavor") or None)
    if any(related not in database for entry in database.values() for related in entry.get("related", [])):
        raise ValueError("Database entry points to an unknown related entry")
    if any(entry.get("farmTarget") and entry["farmTarget"] not in farm["targets"] for entry in database.values()):
        raise ValueError("Database entry points to an unknown farm target")
    acquisition = notes["acquisition"]
    if not {acquisition["target"], acquisition["place"]} <= records.keys():
        raise ValueError("Unresolved acquisition reference")
    return {
        "schemaVersion": 1,
        "snapshot": {"build": BUILD, "channel": "Stable", "commit": COMMIT, "sha256": HASHES},
        "records": records,
        "recipes": {**atlas, **processors},
        "crafting": crafting,
        "farm": farm,
        "database": database,
        "geneEffects": [
            {"id": int(row["id"]), "name": row["name"] or alias, "group": row["category"],
             "aliases": [alias, *filter(None, row["altname"].split(",")), *database.get(route, {}).get("aliases", []),
                         *([database[route]["name"]] if route in database else [])],
             "notes": list(filter(None, row["textExtra"].split(","))),
             "description": row["detail"] or None, "route": route if route in database else None}
            for alias, row in faith_elements.items()
            if row["category"] in {"attribute", "skill", "resist", "enchant", "feat", "slot", "ability"}
            for kind in [{"SPELL": "spell", "ABILITY": "ability"}.get(row["group"], "ability") if row["category"] == "ability" else row["category"]]
            for route in [f"{kind}:{alias}"]
        ],
        "cooking": cooking,
        "origins": {f"thing:{origin['candidate']}": {"origin": f"thing:{origin['origin']}",
                                                     "evidence": origin["evidence"]}},
        "acquisition": {acquisition["target"]: [acquisition]},
        "unknowns": notes["unknowns"],
    }


def unpack_elements(raw):
    for token in filter(None, raw.split(",")):
        key, sep, amount = token.partition("/")
        yield key, int(amount) if sep else 1


def build_attribute_entries(gods, snapshot_dir):
    raw = read_snapshot("elements.csv", snapshot_dir)
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    attributes = {r["alias"]: r for r in rows if r["category"] == "attribute"}
    notes = json.loads((ROOT / "data/attribute-mechanics.json").read_text(encoding="utf-8"))
    if attributes.keys() != notes.keys():
        raise ValueError("Attribute mechanics coverage does not match the pinned rows")
    icon_aliases = {"STR", "END", "DEX", "PER", "LER", "WIL", "MAG", "CHA", "SPD"}
    related = {
        "STR": ["END", "life"], "END": ["STR", "life", "vigor"], "DEX": ["HIT", "PV"],
        "PER": ["DV"], "LER": ["mana"], "WIL": ["life", "mana", "piety"], "MAG": ["mana"],
        "life": ["STR", "END", "WIL"], "mana": ["MAG", "WIL", "LER", "antiMagic"],
        "vigor": ["END"], "DV": ["PER", "evasionPerfect"], "PV": ["DEX", "penetration", "FPV"],
        "penetration": ["PV"], "PDR": ["EDR", "PV"], "EDR": ["PDR"], "piety": ["WIL"],
    }
    entries = {}
    for alias, row in attributes.items():
        runtime, *mechanics = notes[alias]
        deity_links = [f"religion:{key}" for key, god in gods.items()
                       if alias == "piety" or any(x.split("/")[0] == alias for x in god["elements"].split(","))]
        category = ("Primary attribute" if "primary" in row["tag"].split(",") else
                    "Internal NPC stat" if alias == "INT" else "Other stat")
        entries[f"attribute:{alias}"] = {
            "kind": "attribute", "category": category, "name": row["name"], "nameJa": row["name_JP"],
            "description": row["detail"] or None,
            "aliases": [alias] if alias.casefold() != row["name"].casefold() else [],
            "icon": f"ele_{alias}" if alias in icon_aliases else None,
            "mechanics": mechanics, "runtime": runtime,
            "linkedSkills": sorted({r["name"] for r in rows if r["category"] == "skill"
                                    and r["aliasParent"] == alias and r["name"]}),
            "linkedSkillIds": [f"skill:{r['alias']}" for r in sorted(rows, key=lambda x: x["name"].casefold())
                               if r["category"] == "skill" and r["aliasParent"] == alias],
            "related": [f"attribute:{a}" for a in related.get(alias, [])] + deity_links,
            "evidence": evidence("elements.csv", row["id"]),
        }
    return entries


def build_skill_entries(gods, snapshot_dir):
    raw = read_snapshot("elements.csv", snapshot_dir)
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    names = {r["alias"]: r["name"] for r in rows if r["alias"] and r["name"]}
    notes = json.loads((ROOT / "data/skill-mechanics.json").read_text(encoding="utf-8"))
    groups = {"weapon": "Weapon", "combat": "Combat", "general": "General", "craft": "Crafting",
              "labor": "Labor", "mind": "Mind", "stealth": "Stealth"}
    entries = {}
    for row in rows:
        if row["category"] != "skill":
            continue
        alias = row["alias"]
        parent = f"attribute:{row['aliasParent']}"
        profile = notes.get(alias, {})
        milestones = []
        for line in row["levelBonus"].splitlines():
            level, label = line.split(",", 1)
            milestones.append({"level": int(level), "label": names.get(label, label)})
        gods_for_skill = [f"religion:{key}" for key, god in gods.items()
                          if any(x.split("/")[0] == alias for x in god["elements"].split(","))]
        synonyms = {"martial": ["unarmed"], "weaponDagger": ["dagger"], "weaponBlunt": ["blunt weapon"],
                    "twohand": ["two hand", "two-handed"], "blacksmith": ["blacksmithing"],
                    "controlmana": ["control mana"], "handicraft": ["handicraft"], "reading": ["reading"]}
        books = []
        if alias == "reading":
            for spell in rows:
                if "B" not in spell["thing"] or int(spell["chance"] or 0) == 0 or spell["aliasRef"] == "mold":
                    continue
                title = spell["name"] or spell["alias"]
                if spell["aliasRef"] in names:
                    title = f"{names[spell['aliasRef']]} · {title}"
                books.append({"id": spell["id"], "title": title, "difficulty": 10 + int(spell["LV"]),
                              "attribute": spell["aliasParent"] or "MAG"})
        entries[f"skill:{alias}"] = {
            "kind": "skill", "category": groups[row["categorySub"]], "name": row["name"],
            "nameJa": row["name_JP"], "aliases": list(dict.fromkeys([alias, *synonyms.get(alias, [])])),
            "governingAttribute": parent, "summary": row["detail"], "description": row["detail"] or None, "milestones": milestones,
            **({"books": sorted(books, key=lambda x: (x["title"].casefold(), x["id"]))} if books else {}),
            "mechanics": profile.get("mechanics", []), "practice": profile.get("practice"),
            "runtime": profile.get("runtime"), "links": profile.get("links", []),
            "related": list(dict.fromkeys([parent, *gods_for_skill, *profile.get("related", [])])),
            "evidence": evidence("elements.csv", row["id"]),
        }
    if not {f"skill:{alias}" for alias in notes} <= entries.keys():
        raise ValueError("Skill notes refer to missing pinned skill rows")
    return entries


def build_worship(gods, things, characters, materials, snapshot_dir):
    # The pinned CSV hash also fixes the element display labels and magnitude factors.
    raw_elements = read_snapshot("elements.csv", snapshot_dir)
    elements = {r["alias"]: r for r in csv.DictReader(io.StringIO(raw_elements.decode("utf-8-sig")))}
    calc = selected_rows("calc.csv", {"SpHOT", "SpEarthquake"}, snapshot_dir)
    hot, quake = calc["SpHOT"], calc["SpEarthquake"]
    if (quake["num"], quake["sides"], quake["bonus"], elements["SpEarthquake"]["aliasRef"]) != (
        "1+p/30", "2+e/3", "", "eleImpact"
    ):
        raise ValueError("Earth Hammer Earthquake formula changed")
    conditions = selected_rows("stats.csv", {"51"}, snapshot_dir)
    if (hot["num"], hot["sides"], hot["bonus"], conditions["51"]["duration"]) != (
        "1+p/125", "4+p/75", "1+p/100", "p/80+6"
    ):
        raise ValueError("Nature’s Embrace formula changed")
    races = selected_rows("races.csv", {"servant"}, snapshot_dir)
    jobs = selected_rows("jobs.csv", {"warrior", "archer", "predator", "wizard", "paladin", "gunner", "warmage"}, snapshot_dir)
    mats = {row["alias"]: row for row in materials.values()}
    pet_names = {"golden_knight": "Golden Knight", "fairysan": "Cute Fairy", "cat_black": "Black Cat",
                 "exile": "Exile", "defender": "Defender", "black_angel": "Black Angel", "android": "Android",
                 "white_vixen": "White Vixen", "fox_maid": "Fox Maid", "militant": "Militant"}
    physical = {"life": "life", "mana": "mana", "vigor": "vigor", "DV": "DV", "PV": "PV",
                "PDR": "PDR", "EDR": "EDR", "EP": "evasionPerfect", "INT": "INT", "martial": "martial"}
    core = ("STR", "END", "DEX", "PER", "LER", "WIL", "MAG", "CHA", "SPD")

    def trait(alias, value):
        row = elements.get(alias, {})
        return {"alias": alias, "id": int(row["id"]) if row else None, "name": row.get("name") or alias,
                "value": value, "type": row.get("type"), "group": row.get("category"), "unit": "", "notes": row.get("textExtra", "").split(",") if row.get("textExtra") else []}

    def traits(raw):
        return [trait(alias, value) for alias, value in unpack_elements(raw)]

    def action(token):
        # CharaAbility.Refresh: a missing chance defaults to 100; any third field enables party mode.
        fields = token.split("/")
        alias = fields[0]
        row = elements[alias]
        element = elements.get(row["aliasRef"], {}) if "domain" in row["tag"].split(",") else {}
        label = f"{element['name']} {row['name']}" if element.get("name") else row["name"]
        spell = row["group"] == "SPELL"
        result = {"alias": alias, "name": label, "aiUse": int(fields[1]) if len(fields) > 1 else 100,
                "party": len(fields) > 2, "cooldown": int(row["cooldown"] or 0), "spell": spell,
                "stat": elements.get(row["aliasParent"], {}).get("name"), "statAlias": row["aliasParent"],
                "baseCost": int(row["cost"].split(",")[0]), "noCostInc": "noCostInc" in row["tag"].split(","),
                "effect": row["proc"], "detail": row["detail"], "evidence": evidence("elements.csv", row["id"])}
        if alias == "SpHealHeavy":
            result["healingInstinctUpgrade"] = action("SpHealCritical")
        return result

    def attribute(alias, race_base, job_base, personal, level):
        factor = int(elements.get(alias, {}).get("lvFactor") or 0)
        def projected(base, high):
            if not base:
                return 0
            n = level - 1 + (level // 2 if high else 0)
            offset = max(0, level // 3 - 1) if high else 0
            return int(base * (100 + n * factor // 10) / 100) + offset * factor // 100
        # Character source modifiers are listed separately and added to this pre-gear profile.
        lo = projected(race_base, False) + projected(job_base, False) + personal
        hi = projected(race_base, True) + projected(job_base, True) + personal
        help_text = {"INT": "Internal NPC behavior stat, separate from Learning and Magic. The game checks it when opening doors and attempting to open locked doors."}
        return {**trait(alias, personal), "race": race_base, "job": job_base, "min": lo, "max": hi,
                "help": help_text.get(alias)}

    def artifact_profile(key, artifact_id):
        artifact = things[artifact_id]
        if artifact["quality"] != "4" or "godArtifact" not in artifact["tag"].split(","):
            raise ValueError(f"Not a fixed-stat god artifact: {artifact_id}")
        mat = mats[artifact["defMat"]]
        # Religion.OnReforge delegates to the deity's IsFaithElement (EA 23.362.1).
        def faction(effect):
            id_ = effect["id"]
            if artifact_id in {"windbow", "gun_mani"} or id_ in {64, 65, 66, 67, 92}:
                return False
            if key == "wind":
                return effect["type"] != "Resistance" and id_ not in {77, 152, 226}
            if key == "element":
                return id_ == 411 or (effect["type"] == "Resistance" and id_ != 959)
            if key == "trickery":
                return id_ != 656
            ids = {"earth": {55, 56, 70, 421, 423, 954}, "healing": {60, 423, 461},
                   "machine": {105, 427, 466, 664, 957}, "moonshadow": {401, 661, 916},
                   "strife": {423, 460, 463, 464, 465, 468}}
            return id_ in ids.get(key, set())

        artifact_traits = traits(artifact["elements"])
        for effect in artifact_traits:
            effect["faction"] = faction(effect)
        return {"id": artifact_id, "name": artifact["name"], "level": int(artifact["LV"]),
                "category": artifact["category"], "attackType": artifact["attackType"],
                "range": int(artifact["range"] or 0), "material": mat["name"],
                "weightGrams": int(artifact["weight"]),
                "offense": [int(n) for n in artifact["offense"].split(",") if n],
                "defense": [int(n) for n in artifact["defense"].split(",") if n],
                "penetration": int(artifact["substats"].split(",")[0] or 0),
                "description": artifact["detail"],
                "traits": artifact_traits, "materialTraits": traits(mat["elements"]),
                "evidence": [evidence("things.csv", artifact_id), evidence("materials.csv", mat["id"])]
                + ([evidence("calc.csv", "SpEarthquake"), evidence("elements.csv", "9151")]
                   if artifact_id == "blunt_earth" else [])}

    results = {}
    for key, god in gods.items():
        pet_id, artifact_ids = god["rewards"].split(",")
        pet = characters[pet_id]
        artifacts = [artifact_profile(key, id_) for id_ in artifact_ids.split("|")]
        race, job = races[pet["race"]], jobs[pet["job"]]
        level = int(pet["LV"])
        personal = dict(unpack_elements(pet["elements"]))
        stats = [attribute(k, int(race[k]), int(job[k]), personal.get(k, 0), level) for k in core]
        stats += [attribute(alias, int(race[field]), 0, personal.get(alias, 0), level) for field, alias in physical.items()]
        perk = trait(f"featGod_{key}1", 1)
        altar_locations = {"earth": ["Truce Ground", "Palmia"], "healing": ["Truce Ground", "Noyel"],
                           "machine": ["Truce Ground", "Aquli Teola"], "trickery": ["Mifu Village"],
                           "moonshadow": ["Nefu Village"], "strife": ["Where Winds Rest", "Aquli Teola"]}
        altar_maps = {"element": ["truceground.z"], "healing": ["truceground.z", "noyel.z"],
                      "wind": ["truceground.z"], "machine": ["truceground.z", "aquli.z"],
                      "trickery": ["foxtown.z"], "moonshadow": ["foxtown_nefu.z"],
                      "strife": ["windrest.z", "aquli.z"]}
        fixed_altars = {"machine": "altar_machine", "trickery": "altar_fox", "moonshadow": "altar_fox2", "strife": "altar_strife"}
        fixed = things.get(fixed_altars.get(key))
        fixed_material = mats[fixed["defMat"]] if fixed else None
        results[key] = {
            "bonuses": traits(god["elements"]), "perk": perk,
            "petAt": 15, "artifactAt": 30,
            "altar": {"material": mats[god["idMaterial"]]["name"],
                      "weight": int(things["altar"]["weight"]) * int(mats[god["idMaterial"]]["weight"]) // 100000,
                      "locations": altar_locations.get(key, ["Truce Ground"]),
                      "maps": altar_maps.get(key, []), "source": "https://ylvapedia.wiki/wiki/Elin:Gods",
                      "fixedVariant": {"name": fixed["name"], "material": fixed_material["name"],
                                       "evidence": evidence("things.csv", fixed["id"])} if fixed else None},
            "pet": {"id": pet_id, "name": pet_names[pet_id], "level": level, "race": race["name"],
                    "job": job["name"], "tactics": pet["tactics"], "attributes": stats,
                    "traits": traits(pet["elements"]), "abilities": [action(token) for token in pet["actCombat"].split(",") if token],
                    "raceTraits": traits(race["elements"]), "jobTraits": traits(job["elements"]),
                    "evidence": [evidence("charas.csv", pet_id), evidence("races.csv", pet["race"]), evidence("jobs.csv", pet["job"])]},
            "artifacts": artifacts,
            **({"artifact": artifacts[0]} if len(artifacts) == 1 else {}),
        }
    return results


def build_action_entries(elements):
    profiles = {}
    for alias, row in elements.items():
        if row["category"] != "ability":
            continue
        kind = {"SPELL": "spell", "ABILITY": "ability"}[row["group"]]
        label = row["name"] or alias
        variant = elements.get(row["aliasRef"], {})
        element = variant.get("name") if row["aliasRef"].startswith("ele") else None
        aliases = [alias, *filter(None, row["altname"].split(","))]
        if element:
            aliases.extend(f"{word} {label}" for word in filter(None, variant["altname"].split(",")))
        title = f"{element} {label}" if element and "domain" in row["tag"].split(",") else label
        base_cost = row["cost"].split(",")[0]
        parent = elements.get(row["aliasParent"], {})
        profiles[f"{kind}:{alias}"] = {
            "kind": kind, "name": title, "nameJa": row["name_JP"], "aliases": list(dict.fromkeys(aliases)),
            "category": (row["categorySub"] or "general").title(), "description": row["detail"] or None,
            "action": {"engineType": row["type"], "element": element, "target": row["target"],
                       "baseCost": int(base_cost) if base_cost else None, "attribute": parent.get("name"),
                       "radiusField": row["radius"] or None,
                       "preview": "arrow" if row["type"] == "ActArrow" and row["proc"] == "Arrow" else None},
            "related": [f"attribute:{row['aliasParent']}"] if parent.get("category") == "attribute" else [],
            "evidence": evidence("elements.csv", row["id"]),
        }
    return profiles


def build_world_entries(zones, gods):
    towns = {"yowyn", "vernis", "palmia", "kapul", "aquli", "foxtown", "foxtown_nefu", "mysilia", "derphy", "lumiest", "noyel"}
    types = {**{key: "Town" for key in towns}, "tinkerCamp": "Camp", "vernis_mine": "Named dungeon",
             "truce_ground": "Landmark", "windrest": "Landmark", "startSite": "Starting area"}
    entries = {}
    for key, row in zones.items():
        location_type = "Random Nefia type" if row["type"].startswith("Zone_RandomDungeon") else types[key]
        entries[f"zone:{key}"] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "location",
            "aliases": ["Nefia"] if location_type == "Random Nefia type" else [],
            "description": row["detail"] or row["textFlavor"] or None,
            "locationType": location_type, "biome": row["idBiome"], "baseLevel": int(row["LV"]),
            "farmTarget": "material:55" if key == "vernis_mine" else None,
            "related": {
                "vernis_mine": ["zone:vernis"], "vernis": ["zone:vernis_mine"],
                "startSite": ["chara:fiama", "chara:loytel"],
            }.get(key, []),
            "evidence": evidence("zones.csv", key),
        }
    for key, row in gods.items():
        entries[f"religion:{key}"] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "god",
            "description": row["detail"] or None,
            "aliases": [part for field in ("name2", "name2_JP") for part in row[field].split(",") if part],
            "offerings": row["cat_offer"].split(",") if row["cat_offer"] else [],
            "evidence": evidence("religions.csv", key),
        }
    return entries


def build_gear_entries(snapshot_dir, farm_targets, elements):
    def rows(table):
        return csv.DictReader(io.StringIO(read_snapshot(table, snapshot_dir).decode("utf-8-sig")))

    categories = {r["id"]: r for r in rows("categories.csv")}
    materials = {r["alias"]: r for r in rows("materials.csv")}
    families = {"melee": "Melee weapon", "ranged": "Ranged weapon", "armor": "Armor", "neck": "Accessory", "finger": "Accessory"}
    entries = {}
    for row in rows("things.csv"):
        category = categories.get(row["category"], {})
        parent = category.get("_parent")
        if omit_item(row) or parent not in families:
            continue
        key = row["id"]
        entry = f"thing:{key}"
        skill = elements.get(category["skill"], {})
        mat = materials[row["defMat"]]
        entries[entry] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "gear", "aliases": [],
            "description": row["detail"] or None,
            "category": category["name"], "family": "Ammunition" if row["category"] == "ammo" else families[parent],
            "slot": category["slot"] if category["slot"] not in ("", "_void") else None,
            "skill": skill.get("name"), "related": [f"skill:{skill['alias']}"] if skill.get("category") == "skill" else [],
            "baseLevel": int(row["LV"]), "farmTarget": entry if entry in farm_targets else None,
            "gearSource": {"material": mat["name"], "materialEvidence": evidence("materials.csv", mat["id"]),
                           "weight": int(row["weight"]), "offense": row["offense"] or None,
                           "defense": row["defense"] or None, "attackType": row["attackType"] or None},
            "evidence": evidence("things.csv", key), "categoryEvidence": evidence("categories.csv", row["category"]),
        }
    return entries


# Paraphrases of the named English branches in the installed Drama workbooks.
NPC_REFERENCES = {
    "fiama": ("Fiama gives you crafting recipes as you work through the tutorial in the Meadow.",
              "startSite", "quest_fiama_reward"),
    "loytel": ("Loytel asks you to craft a shipping box and gives you the materials.",
               "startSite", "quest_shippingChest"),
    "ashland": ("Ashland explains how to build your settlement and craft items. Check the bulletin board for the first requests.",
                None, "startQuest"),
    "kettle": ("Kettle is a traveling alchemist who can copy items.", None, None),
    "farris": ("Talk to Farris, the talesinger of Olvina, during the Nymelle exploration quest.",
               None, "QuestExploration_MeetFarris"),
    "poppy": ("Poppy is a dog you can talk to during a quest.", None, "quest_take"),
}


def build_database(characters, farm_targets):
    entries = {}
    for key, row in characters.items():
        if key in {"golden_knight", "fairysan", "cat_black"}:
            continue  # Reward identities are only rendered on opt-in god panels.
        entry = f"chara:{key}"
        npc = key in NPC_REFERENCES
        if npc and (row["chance"] != "0" or row["idText"] != key or entry in farm_targets):
            raise ValueError(f"Pinned NPC identity or spawn scope changed: {key}")
        entries[entry] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "npc" if npc else "creature",
            "aliases": [row["aka"]] if npc and row["aka"] else [],
            "baseLevel": int(row["LV"]), "race": row["race"],
            "description": row["detail"] or None,
            "category": row["race"].replace("_", " ").capitalize() if not npc and row["race"] else None,
            "job": None if npc or row["job"] == "none" else row["job"],
            "dialogue": row["idText"] if npc else None,
            "farmTarget": entry if entry in farm_targets else None,
            "evidence": evidence("charas.csv", key),
        }
        if npc:
            role, location, branch = NPC_REFERENCES[key]
            entries[entry]["npcReference"] = {"role": role, "location": f"zone:{location}" if location else None,
                                               "workbook": f"{key}.xlsx", "branch": branch}
    return entries


def build_resource_entries(things, farm_targets, snapshot_dir):
    entries = {}
    materials = {r["id"]: r for r in csv.DictReader(io.StringIO(read_snapshot("materials.csv", snapshot_dir).decode("utf-8-sig")))}
    plants = [r for r in csv.DictReader(io.StringIO(read_snapshot("objs.csv", snapshot_dir).decode("utf-8-sig")))
              if r["_growth"] or r["objType"] == "tree"]
    mat_ids = {r["alias"]: key for key, r in materials.items()}

    def plant_output(row):
        growth = row["_growth"].split(",")
        if len(growth) > 3 and growth[3]:
            return "mushroom" if growth[3] == "#mushroom" else growth[3] if not growth[3].startswith("#") else None
        if growth[0].startswith("Tree") and row["components"] == "log":
            return "log"
        return None

    outputs = {key for row in plants if (key := plant_output(row))}
    forms = selected_rows("things.csv", {r["thing"] for r in materials.values()} | outputs, snapshot_dir)
    resources = {**{k: things[k] for k in ("wheat", "rice_plant", "berry", "mushroom", "log", "resin", "ore", "ore_gem", "ingot")}, **forms}
    for key, row in resources.items():
        entries[f"thing:{key}"] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "resource", "aliases": [],
            "evidence": evidence("things.csv", key),
        }
    for key, row in materials.items():
        entry = f"material:{key}"
        entries[entry] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "material",
            "category": row["category"], "aliases": [row["alias"], *[a.strip() for a in row["altName"].split(",") if a.strip()]],
            "hardness": int(row["hardness"]), "tier": int(row["tier"]),
            "related": [f"thing:{row['thing']}"],
            "farmTarget": entry if entry in farm_targets else None,
            "evidence": evidence("materials.csv", key),
        }
    for row in plants:
        key = row["id"]
        tree = row["_growth"].startswith("Tree") or row["objType"] == "tree"
        output = plant_output(row)
        related = [f"thing:{output}"] if output else []
        if tree and row["defMat"] in mat_ids:
            related.append(f"material:{mat_ids[row['defMat']]}")
        entries[f"obj:{key}"] = {
            "name": row["name"], "nameJa": row["name_JP"], "kind": "plant",
            "category": "Fungus" if "mushroom" in row["name"] else "Tree" if tree else "Crop" if output else "Other plant",
            "aliases": [row["alias"]] if row["alias"] else [], "related": related,
            "harvestField": row["reqHarvest"], "evidence": evidence("objs.csv", key),
        }
    for entry_id, entry in tuple(entries.items()):
        for related in entry.get("related", []):
            if entries[related]["kind"] == "resource":
                entries[related].setdefault("related", []).append(entry_id)
    # Classify loose harvests for browsing after linking the underlying item forms.
    # Keep generic multi-material fiber and FoodMeat out of the botanical category.
    botanical = (outputs | {"grass"}) - {"fiber", "dattamono"}
    for key in botanical:
        item = entries[f"thing:{key}"]
        item.update(kind="plant", category="Harvested items")
    return entries


def build_cooking_atlas(things, categories, records, pizza_slots):
    def record(key):
        r = things[key]
        ref = f"thing:{key}"
        records.setdefault(ref, {"name": r["name"], "nameJa": r["name_JP"], "category": r["category"],
                                 "evidence": evidence("things.csv", key)})
        return ref

    def food_traits(fields):
        return {k: int(v) for k,v in fields.items()
                if k.removeprefix("sustain_") in {"STR","END","DEX","PER","LER","WIL","MAG","CHA"}
                and v.lstrip("-").isdigit()}

    def nutrition(key):
        fields = dict((part.partition("/")[0], part.partition("/")[2]) for part in things[key]["elements"].split(",") if part)
        # Plain pebbles in yakiimo have no nutrition element, unlike food variants.
        n = fields.get("nutrition", "0" if key == "stone" else "")
        if not n.isdigit():
            return 'thing:'+key if key in ('grass','pasture') and 'rawNutrition' in records.get('thing:'+key,{}) else None
        item = record(key)
        records[item].update(rawNutrition=int(n), rawMainTraits=food_traits(fields))
        return item

    def category_child(key, parent):
        while key:
            if key == parent:
                return True
            key = categories.get(key, {}).get("_parent", "")
        return False

    # Verified literal/category slots; retain other syntax without promising valid variants.
    atlas, calculators = {}, {}
    for key, row in things.items():
        station = things.get(row["factory"], {})
        if row["trait"] != "FoodMeal" or not row["components"] or row["components"] == "-" or not row["LV"].isdigit() or station.get("trait", "").split(",")[-1] != "cooking":
            continue
        recipe_slots = []
        for raw in row["components"].split(","):
            simple = re.fullmatch(r"(\+?)(#?)([^/|@$?#]+)(?:/([1-9][0-9]*))?", raw)
            if not simple:
                recipe_slots.append({"raw": raw, "optional": raw.startswith("+"), "quantity": None,
                                     "match": {"kind": "unresolved", "id": raw}, "documentedCandidates": [], "candidateCoverage": "unknown"})
                continue
            opt, cat, token, qty = simple.groups()
            candidates = []
            if cat:
                candidates = [i for i in ("yeast","sugar","cheese","radish","apple") if category_child(things[i]["category"], token)]
            elif token == "dough":
                candidates = ["dough_bread"]
            elif token in things:
                candidates = [token]
            # Keep the raw selector and show only a handful of evidenced examples.
            recipe_slots.append({"raw": raw, "optional": bool(opt), "quantity": int(qty or 1),
                                 "match": {"kind": "category" if cat else "thing_or_origin", "id": token},
                                 "documentedCandidates": [record(i) for i in candidates], "candidateCoverage": "partial" if candidates else "unknown"})
        if key == "734":
            # Preserve the original pizza links; category examples have the same proven ancestry.
            for previous, slot in zip(pizza_slots, recipe_slots):
                slot["documentedCandidates"] = list(dict.fromkeys(previous["documentedCandidates"] + slot["documentedCandidates"]))
        from cooking_options import expand_slot
        for slot in recipe_slots:
            expand_slot(slot, things, category_child, nutrition, record, records)
        dish = f"recipe:{key}"
        atlas[dish] = {"output": record(key), "station": record(row["factory"]), "sourceLevel": int(row["LV"]),
                       "slots": recipe_slots, "evidence": evidence("things.csv", key)}
        # Unknown ingredient instances require explicit player nutrition, never a placeholder zero.
        options = [[ref for ref in slot["documentedCandidates"] if nutrition(ref.split(":",1)[1])] for slot in recipe_slots]
        extra = [nutrition(i) for i in ("yeast", "sugar", "cheese")] if len(recipe_slots) < 3 and not any(s["match"]["id"] == "seasoning" for s in recipe_slots) else []
        innate = food_traits(dict(part.split('/', 1) for part in row['elements'].split(',') if '/' in part))
        calculators[dish] = {"retainedTraits": {k:v for k,v in innate.items() if v<0},
                             "slotOptions": [opts+["manual"] for opts in options],
                             "extraSeasoning": [ref for ref in extra if ref]+["manual"] if extra else [],
                             "noFail": "no_fail" in row["tag"].split(","), "bonusNutrition": 6 if key=="zassouni" else 0}
    return atlas, calculators


def add_lessons(database, elements):
    groups = {}
    for row in elements:
        tags = set(row['tag'].split(','))
        if 'unused' in tags or row['category'] != 'skill':
            continue
        group = row['categorySub']
        if 'guild' in tags:
            guilds = tags.intersection({'fighter', 'mage', 'merchant', 'thief'})
            if len(guilds) != 1:
                raise ValueError(f"Invalid guild tags for skill alias {row['alias']}: {sorted(guilds)}")
            guild = next(iter(guilds))
            group = 'guild:' + guild
        ref = 'skill:' + row['alias']
        database[ref]['teacher'] = group
        groups.setdefault(group, []).append(ref)
    for refs in groups.values():
        refs.sort(key=lambda ref: database[ref]['name'].casefold())
    database['chara:trainer']['lessons'] = groups


def add_services(database, characters):
    # Explicit Stable trait allowlist, checked against each ShopType override.
    shops = {
        '': 'Goods', 'Black': 'Black market', 'Book': 'Book', 'Bread': 'Bread', 'Deed': 'Deed',
        'Drug': 'Drug', 'Dye': 'Dye', 'Ecopo': 'Ecopo', 'Exotic': 'Exotic', 'Festival': 'Festival',
        'Fireworks': 'Fireworks', 'Fish': 'Fish', 'Fruit': 'Fruit', 'Furniture': 'Furniture',
        'General': 'General', 'GeneralExotic': 'Exotic general', 'Gun': 'Gun', 'Junk': 'Junk',
        'Lamp': 'Lamp', 'Magic': 'Magic', 'Map': 'Map', 'Meat': 'Meat', 'Plan': 'Plan',
        'Plat': 'Platinum', 'Souvenir': 'Souvenir', 'Travel': 'Traveling', 'Travel2': 'Traveling',
        'Weapon': 'Weapon',
    }
    labels = {'Merchant'+key: value+' shop' for key, value in shops.items()}
    labels.update(Kettle='Item copying', Healer='Healing', Trainer='Skill training')
    labels.update(Appraiser='Item identification', Banker='Deposit storage', Bartender='Revival and drinks',
                  Chef='Meals and sweets', Innkeeper='Meals and food shop', Informer='Lock opening and fame sales',
                  Secretary='Town investment and influence shop', AnimalTamer='Animals and pet supplies',
                  Miral='Medal shop', Slaver='Slave trade')
    meal = 'You must be hungry to order. One payment feeds every hungry party member.'
    travel = 'Trade outside your territory and tents. The merchant won’t trade if they belong to your faction or are your minion. You can’t invest in this shop.'
    access = {
        'MerchantTravel': travel, 'MerchantTravel2': travel,
        'MerchantBlack': 'You need Thieves’ Guild rank 4 to trade inside the guild. Outside the guild, you can trade at any rank in Derphy, Port Kapul or your faction’s territory. Everywhere else you need rank 4.',
        'MerchantExotic': 'Join the Merchant Guild and reach rank 4 to shop here.',
        'MerchantPlat': 'Pay with platinum. If the merchant joins your faction, the shop closes unless you’re playing Survival.',
        'Kettle': 'Finish Gold Beneath to copy items or invest in Kettle’s shop. In Survival, you can do both right away.',
        'Trainer': 'Guild trainers only teach members. Other trainers have different specialties. You can’t train on player-made maps.',
        'Bartender': 'The bartender can revive dead members of your faction, but not summons.',
        'Appraiser': 'Identify items one at a time or all at once. You can also pay extra for a superior appraisal.',
        'Secretary': 'You can invest in towns that allow it, but not inside a guild.',
        'Chef': meal, 'Innkeeper': meal,
        'Informer': 'Bring the informer a locked item. The informer can’t open hard locks. You can also sell 20% of your fame for 1 oren per point. The game rounds down the number of points you sell. For example, with 47 fame you sell 9 points for 9 orens.',
        'Healer': 'One payment heals your whole party. Some areas also let you invest in the shop.',
    }
    for row in characters:
        ref, trait = 'chara:'+row['id'], row['trait']
        if ref in database and trait in ('Fiama', 'Nino', 'Loytel', 'Farris', 'MerchantPlan',
                                        'MerchantBlack', 'MerchantTravel', 'MerchantTravel2'):
            bars = trait in ('Fiama', 'Nino', 'Loytel', 'MerchantPlan', 'MerchantTravel2')
            currency = 'thing:money2' if bars else 'thing:money'
            database[ref]['trade'] = dict(currency=currency, buysItems=not bars,
                                          allowsCriminal=trait in ('MerchantBlack', 'MerchantTravel', 'MerchantTravel2'))
            database[currency].setdefault('shops', []).append(ref)
        if ref not in database or trait not in labels:
            continue
        service = dict(label=labels[trait], trait=trait)
        if trait in access:
            service['access'] = access[trait]
        database[ref]['service'] = service


def add_character_sites(database, zones):
    manifest = json.loads((ROOT / 'data/character-placements.json').read_text(encoding='utf-8'))
    if manifest['build'] != BUILD:
        raise ValueError('Character map build mismatch')
    files = {row['id']: row['idFile']+'.z' for row in zones}
    for key, site in manifest['sites'].items():
        zone = 'zone:'+key
        entry = database[zone]
        if files[key] != site['map'] or not re.fullmatch(r'[a-f0-9]{64}', site['sha256']):
            raise ValueError(f'Invalid character map: {key}')
        entry['characterMap'] = {'map': site['map'], 'sha256': site['sha256']}
        entry['mapCharacters'] = {}
        for source, count in site['characters'].items():
            ref = 'chara:'+source
            if ref not in database or type(count) is not int or count < 1:
                raise ValueError(f'Invalid character placement: {key} {source}')
            entry['mapCharacters'][ref] = count
            database[ref].setdefault('mapSites', []).append(zone)


def removal_output(growth):
    """Pinned GrowSystem subclass overrides; not ordinary pickable produce."""
    soil = 'From day 5 onward, you may get nothing if you’re over the soil limit.'
    if growth[0] in {'Flower','SunFlower','Rose','Herb'}:
        return 'thing:'+growth[3], [
            'Remove the plant when it’s grown or mature (stages 2 and 3) to get one item. You also have a 50% chance to get grass.', soil]
    if growth[0] == 'Weed':
        return 'thing:grass', ['Pull up the weed for grass. You can also get seeds.']
    if growth[0] == 'Pasture':
        return 'thing:pasture', [
            'Remove the plant before it withers. You get 1 at stage 1, 1–2 at stage 2 or 1–3 at stage 3.',
            'Seeds at +2 or higher can give you more, except on player-made maps.', soil]
    if growth[0] == 'Seaweed':
        return 'thing:seaweed2', [
            'Grow underwater without sunlight. Remove before withering for 1–2 at stage 1, 2–5 at stage 2 or 2–7 at stage 3.', soil]
    return None


def expand_farm(farm, database, crafting, things, records, snapshot_dir):
    targets, methods = farm["targets"], farm["methods"]
    for key, entry in database.items():
        if entry["kind"] not in {"gear", "creature", "material", "resource", "plant"}:
            continue
        target = {field: entry[field] for field in ("name","nameJa","kind","aliases","evidence")}
        if entry["kind"] == "plant" and key.startswith("thing:"):
            target["kind"] = "resource"  # An inventory item, not a plant object to locate.
        targets.setdefault(key, target)
        entry["farmTarget"] = key
        if entry["kind"] == "material":
            targets[key].update(tier=entry["tier"],hardness=entry["hardness"],form=entry["related"][0])
        records.setdefault(key, {"name":entry["name"], "nameJa":entry["nameJa"], "evidence":entry["evidence"]})
        recipe = crafting.get(key.replace("thing:", "recipe:", 1)) if key.startswith("thing:") else None
        if recipe and key not in {"thing:734"}:
            methods.setdefault(key, []).append({"kind":"directCraft", "title":"Craft this item", "station":recipe["station"],
                "inputs":recipe["slots"], "repeatability":"repeatable", "rate":None, "spoiler":False,
                "details":["This is a direct recipe. Check the station and learning information in Crafting Assistant."],
                "evidence":recipe["evidence"]})
    groups = {"ore": [], "gem": []}
    for row in csv.DictReader(io.StringIO(read_snapshot("materials.csv", snapshot_dir).decode("utf-8-sig"))):
        for group, pool in groups.items():
            copies = row["groups"].split(",").count(group) + int(row["category"] == group)
            if not copies:
                continue
            key = f"material:{row['id']}"
            pool.append({"id":key,"tier":int(row["tier"]),"weight":int(row["chance"])*copies,"copies":copies})
            targets[key]["veinGroup"] = group
            targets[key]["name"] = f"{row['name']} {'ore' if group == 'ore' else 'gem'}"
    farm["veinPools"] = groups


def build_farm(things, zones, records, materials, vein, queen):
    mine = zones["vernis_mine"]
    weapon = things["weapon_wood"]
    if (mine["type"], mine["LV"], vein["reqHarvest"], materials["55"]["tier"], weapon["factory"]) != (
        "Zone_VernisMine", "5", "mining,10", "1", "factory_wood"
    ):
        raise ValueError("Pinned farm assumptions changed")
    proof = lambda *symbols: {"kind": "code-derived", "symbols": list(symbols), "build": BUILD}
    targets = {}
    for key in ("55", "107"):
        row = materials[key]
        if f"thing:{row['thing']}" not in records:
            raise ValueError(f"Missing ore form for material {key}")
        targets[f"material:{key}"] = {
            "name": f"{row['name']} ore", "nameJa": row["name_JP"], "kind": "material",
            "aliases": [row["alias"], row["altName"].strip()], "form": f"thing:{row['thing']}",
            "tier": int(row["tier"]), "hardness": int(row["hardness"]),
            "evidence": evidence("materials.csv", key),
        }
    targets["chara:spider_queen"] = {
        "name": queen["name"], "nameJa": queen["name_JP"], "kind": "creature", "aliases": [],
        "baseLevel": int(queen["LV"]), "evidence": evidence("charas.csv", "spider_queen"),
    }
    targets["thing:sword"] = {
        "name": things["sword"]["name"], "nameJa": things["sword"]["name_JP"], "kind": "gear",
        "aliases": ["sword", "weapon"], "evidence": evidence("things.csv", "sword"),
    }
    sword_inputs = []
    for raw in weapon["components"].split(","):
        item, _, quantity = raw.removeprefix("+").partition("/")
        if item not in things:
            raise ValueError(f"Unresolved gear input: {raw}")
        sword_inputs.append({"item": f"thing:{item}", "quantity": int(quantity or "1"),
                             "optional": raw.startswith("+")})
    methods = {
        "material:55": [
            {"kind": "procedural", "title": "Check for natural ore veins in Vernis Mine",
             "place": "zone:vernis_mine", "vein": "obj:18", "eligibilityB1": "eligible",
             "harvestability": "unverified", "repeatability": "unknown", "rate": None, "spoiler": False,
             "details": [
                 f"Vernis Mine B1 has danger {int(mine['LV']) + 1}; on a procedurally generated floor, a tier-1 roll can select obsidian. Imported maps can skip that pass. This is not a guaranteed vein or an observed find.",
                 "The tier-1 material can roll below danger 25. From danger 60 the generic route excludes tier 1; that says nothing about fixed placements or other routes.",
                 f"Obsidian hardness is {materials['55']['hardness']}. The vein has a base harvest row of {vein['reqHarvest'].replace(',', ' ')}; that is not a player skill threshold. The tool, material and effective skill matter."
             ], "evidence": proof("Zone_VernisMine.DangerLv", "Zone_Dungeon.OnGenerateMap", "Zone.TryGenerateOre", "MATERIAL.GetRandomMaterial", "BaseTaskHarvest.SetTarget"),
             "references": [evidence("zones.csv", "vernis_mine"), evidence("objs.csv", "18")]},
            {"kind": "access", "title": "Vernis Mine B1 exit lock (story spoiler)",
             "place": "zone:vernis_mine", "repeatability": "not applicable", "rate": None, "spoiler": True,
             "details": ["The B1 exit is locked while the Vernis quest phase is below 7. This is a route warning, not another ore source."],
             "evidence": proof("Zone_VernisMine.LockExit")},
        ],
        "chara:spider_queen": [
            {"kind": "habitat", "title": "Look in higher-danger Nefia",
             "repeatability": "unknown", "rate": None, "spoiler": False,
             "details": [f"The creature row has base level {queen['LV']}. A player guide recommends looking in level-40+ Nefia; that does not establish a minimum spawn level or an encounter rate."],
             "evidence": {"kind": "community", "url": "https://steamcommunity.com/sharedfiles/filedetails/?id=3843152111"}},
        ],
        "thing:sword": [
            {"kind": "craft", "title": "Roll a wooden weapon at the carpenter’s table",
             "station": f"thing:{weapon['factory']}", "inputs": sword_inputs, "repeatability": "repeatable",
             "rate": None, "spoiler": False,
             "details": ["Long sword is one of the outputs of the wooden-weapon recipe. It is not a direct long-sword recipe, a monster drop or a guaranteed result."],
             "evidence": proof("RecipeCard.Craft — wooden weapon output pool"),
             "references": [evidence("things.csv", "weapon_wood")]},
        ],
    }
    if not {"zone:vernis_mine", "thing:factory_wood"} <= records.keys():
        raise ValueError("Unresolved farm station or location")
    return {"targets": targets, "methods": methods}


def slot_accepts(data, recipe_id, slot_index, item_id):
    """Return True, False, or None when this slice cannot establish eligibility."""
    if slot_index < 0:
        raise IndexError("Slot index cannot be negative")
    slot = data["recipes"][recipe_id]["slots"][slot_index]
    if item_id is None:
        return slot["optional"]
    if "options" in slot:
        return item_id in slot["options"]
    if item_id not in data["records"]:
        return None
    if slot["match"]["kind"] == "category":
        return None  # This slice does not include category ancestry.
    if item_id == f"thing:{slot['match']['id']}" or item_id in slot["documentedCandidates"]:
        return True
    if item_id in data["origins"]:
        return False
    if data["records"][item_id].get("category") in {"crafter", "processor"}:
        return False  # Known station records, not ingredient variations.
    return None


def coverage_report(fixture, snapshot_dir):
    if fixture["snapshot"]["sha256"] != HASHES:
        raise ValueError("Coverage cannot compare different snapshots")
    pages = {}
    for key, entry in fixture["database"].items():
        source = entry["evidence"]
        if entry.get('seedOf'):
            if key != 'seed:'+source['key'] or fixture['database'][entry['seedOf']]['evidence'] != source:
                raise ValueError(f'Invalid derived seed: {key}')
            continue
        pair = (source["table"], str(source["key"]))
        if pair in pages:
            raise ValueError(f"Duplicate page source: {pair}")
        pages[pair] = key
    tables = {}
    for table in sorted(HASHES):
        records = tables[table] = []
        raw = read_snapshot(table, snapshot_dir)
        for row in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))):
            record = {"id": row["id"], "state": "missing"}
            page = pages.pop((table, row["id"]), None)
            if page:
                record.update(state="published", page=page)
            elif table in {"categories.csv", "calc.csv"}:
                record.update(state="excluded", reason="Supporting lookup table, not a standalone entity")
            elif table == "things.csv" and omit_item(row):
                record.update(state="excluded", reason=omit_item(row))
            elif reference_exclusion(table,row):
                record.update(state="excluded", reason=reference_exclusion(table,row))
            elif "name" in row and not row["name"]:
                record.update(state="excluded", reason="No English display name")
            elif "godArtifact" in row.get("tag", "").split(","):
                record.update(state="excluded", reason="Reward spoiler; not exposed in ordinary search")
            records.append(record)
    if pages:
        raise ValueError(f"Unknown page sources: {list(pages)[:5]}")
    return {"build": BUILD, "commit": COMMIT, "tables": tables}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot-dir", type=Path, help="Use these pinned CSVs without network access")
    parser.add_argument("--coverage", type=Path, help="Write the per-ID catalog audit to a local JSON file")
    parser.add_argument("--output", type=Path, default=ROOT / "data/local/ingredients.json")
    args = parser.parse_args()
    try:
        fixture = build(args.snapshot_dir)
        if args.coverage:
            report = coverage_report(fixture, args.snapshot_dir)
            args.coverage.parent.mkdir(parents=True, exist_ok=True)
            args.coverage.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(fixture, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
                               encoding="utf-8")
    except (OSError, ValueError, KeyError) as exc:
        parser.exit(1, f"Ingredient build failed: {exc}\n")
    print(args.output)


if __name__ == "__main__":
    main()
