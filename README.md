# Elin Field Guide

An unofficial, incomplete reference for Elin: database, guides, and tools for crafting, farming, cooking, and DNA.

- [Feedback preview](https://balovich-matje.github.io/elin-db/)
- [Report a bug or suggest an improvement](https://github.com/balovich-matje/elin-db/issues/new)

Start with `01-WEBSITE-PLAN.md` for the work queue and `02-GAME-MECHANICS.md` for research notes.

## Public build and licensing

The feedback site is public to anyone with its URL; it is not access-controlled. To build it locally, run `npm ci --ignore-scripts` followed by `python3 -B build_public_site.py --output /path/to/empty/output`. Add `--snapshot-dir PATH` to use the pinned CSVs offline. The public builder uses project code, factual reference data, original explanations, and separately licensed OCR dependencies. It does not publish game sprites, raw game files, or verbatim in-game descriptions. GitHub Actions deploys the feedback site after pushes to `main`.

MIT covers this project’s original code and documentation, not Elin, its game content, or third-party dependencies. Elin belongs to its respective rights holders. See the `LICENSE` file and the OCR license notices included with the public build.

## Run the local cooking atlas (chunk 2)

```sh
python3 -B build_ingredients.py
npm ci --ignore-scripts
python3 -B build_local_site.py
python3 -B -m http.server 8765 --bind 127.0.0.1 --directory data/local/site
```

Open `http://127.0.0.1:8765/`. The site builder needs Pillow and the matching Stable install; use `--game-root PATH` if Elin is installed elsewhere. It extracts the cooking and reward tiles and stages them with the data under `data/local/site/`. To also extract the original attribute UI icons, run `uv run --no-project --with UnityPy==1.25.0 python extract_god_icons.py` before staging; without them the page still displays text labels. Serve that directory on loopback only; do not commit it, publish it, or use it as the public build. The asset check compares each staged icon against its exact source rectangle. `node --input-type=module --check < site/app.js` checks script syntax; the Python test suite includes the staging check when the local game is available.

Try searching for “wheat,” opening the bread dough branch, and using the Yowyn source card. Follow the wheat detail link and return: the query, open branch, open source card and focus should be preserved. Only the pizza journey is in this slice.

## Pilot calculator (chunk 3)

Open the pizza page and scroll to **Cooking calculator · Pizza**. The first model is deliberately narrow: bread dough, optional yeast or sugar, and no other toppings. You can override raw nutrition and mark individual ingredients decayed, change effective Cooking and Gourmet, and copy a build-stamped link that restores those choices on the same hosted site. A localhost link is not publicly reachable.

The calculator previews the successful dish separately from the failure roll. It implements the normal player-craft branches inspected in the installed Stable `RecipeCard.Craft`, `RecipeCard.MakeDish` and `CraftUtil.MixIngredients`; see the mechanics notebook for the call chain. Plain bread dough at raw nutrition 10 with Gourmet off gives `5 + trunc(10 × 80/100) = 13`; the four optional slots still count when empty. At skill 41 against recipe difficulty 42, there are 45 failing ordered pairs out of 1,000. These are inspection-based checks, not observed in-game rolls. The raw trait line shows the snapshot contributions only, not the finished tooltip. No result is claimed for arbitrary toppings, modified traits, failed-dish stats, or effects on the eater.

After rebuilding the fixture, run `node --test tests/cooking.test.mjs` as well as the Python tests.

## DNA evaluator

Open `#view=genes` from Tools. Paste a screenshot or select a PNG, JPEG, or WebP under 20 MB. The browser reads it immediately; it looks for the tooltip automatically in a full screenshot. If it misses, select the tooltip on the preview and read it again. The OCR worker and English data are served from the staged site; the screenshot is not sent over the network. The editable transcript is a fallback. Only confirmed records are persisted to this site’s browser storage. The general-purpose grading rubric covers selected effects; uncertain matches remain visible and ungraded.

## Crafting assistant (chunk 4)

Use **Crafting assistant** in the header or open `http://127.0.0.1:8765/#view=crafting`. Search the five imported recipes by name, ingredient or station. Look up **bed** for its carpenter’s table, level-1 Carpentry difficulty, and four each of logs and dye. Quick craft still has a skill: the installed `TraitSelfFactory.IDReqEle` returns Handicraft. `RecipeSource.GetReqSkill` and `TraitCrafter.IDReqEle` resolve the station skill/difficulty separately from recipe learning.

The bed and pizza have no always-known flag in the pinned export. `RecipeManager.GetUnlearnedRecipe` gives a code-derived inspiration route subject to pool and skill checks; it does not guarantee discovery or establish all other learning routes. Bonfire, workbench and carpenter’s table have the always-known flag.[1]

The bed’s optional technical panel shows only the isolated `Thing.OnCreate` enhancement roll at +10 quality bonus, starting at zero enhancement and with no later overrides. The six exact weights (including no enhancement) total 1,800 / 1,800. Final furniture prefix odds remain withheld pending a full craft-path/tooltip check; enhancement, rarity and quality are not interchangeable. Pizza has no furniture enhancement panel. Run `node --test tests/*.test.mjs` for both tool suites after rebuilding the fixture.

## Farm picker (chunk 5)

Open `http://127.0.0.1:8765/#view=farm`. Search **godbane**, **true obsidian**, **spider queen**, or **long sword**. The first is a procedural ore candidate, not a confirmed placement or mining threshold. `Zone_Dungeon.OnGenerateMap` can skip the generic ore pass for imported floors. The creature example combines a pinned bestiary row with a player report, not a confirmed spawn gate. The sword example is a code-derived outcome of the repeatable wooden-weapon craft, not a direct recipe or drop.[1][6]

The repeatable filter excludes methods whose reset behavior is unknown. The spoiler toggle controls both displayed methods and their search terms; it is a UI preference, not a secrecy boundary for the local JSON. No rate per floor or expedition is published. The Node tests cover ore aliases, hidden search terms, evidence types and the distinction between an unknown rate and zero.

## Guide checkpoint (chunk 6)

Open **Guides** in the header for the field tips, hammer-alchemy starter chain and cooking walkthrough. The cooking guide opens the shared pizza tree rather than keeping a separate recipe copy. The hammer guide labels uncertain returns and hides the destructive-route notes until requested. Evidence is linked beside each section.

Searching `godbane` in the dish search now offers **Find godbane in Farm picker**, carrying the search across. The shortcut uses default, spoiler-safe matches and resets the repeatable-only filter for that handoff.

## Database checkpoint (chunk 6)

Open `http://127.0.0.1:8765/#view=database`. The first slice has five gear entries (long sword, short sword, helm, shield and buckler), three creatures (chicken, putit and dark spider queen), and two unique NPCs (Fiama and Loytel). Entries are drawn from the pinned Stable snapshot; search supports localized names and the documented Loytel alias. Source level is neither an equip requirement nor a minimum spawn level. Gear roll details, unsupported drop tables and NPC story/service details are not filled with guesses.[1]

The long sword and dark spider queen link to their sourced Farm picker methods and back. Entry links carry the selected category and query, so **Back to database results** restores them. Test with `node --test tests/database.test.mjs` after rebuilding the fixture. The second slice adds six location records (Yowyn, Vernis, Palmia, Tinker’s Camp, Vernis Mine, and the Cave random Nefia type) and three gods (Opatos, Kumiromi, and Ehekatl). Random types are distinct from named locations; the Vernis Mine entry links to the obsidian eligibility notes. Offering categories are shown as source fields; reward names and stats are opt-in on the god pages.[1]

The last local MVP slice adds four map objects (wheat, rice, oak tree and mushroom), five materials (oak, iron, gold, obsidian and true obsidian), and nine loose resources. Their detail pages keep map objects, item forms and material IDs separate. Wheat links to its Yowyn acquisition note; regular and true obsidian link to their separate Farm picker entries. Harvest fields are not tool thresholds or yield guarantees. The current 37 records are a bounded preview, not complete catalog coverage.[1]

The GitHub Pages feedback build is separate from the local build and may differ in presentation and coverage.

## Worship profiles (local MVP follow-up)

In **Database → Gods**, open Opatos, Kumiromi, or Ehekatl. The vertical slider visits each integer bonus change and the gift gates from 0 down to the cap. The default cap is 30 as a preview, not a global maximum; enter your effective Faith. You can also set days worshipped and Devout/Sacred Twilight ranks. The model assumes active worship without excommunication. Piety and Faith are separate values.[7]

The apostle and artifact appear directly on the page. Their sprite cards jump to their profiles. The Stable assembly’s `TraitAltar`, `Religion.GetGiftRank` / `TryGetGift` and `ActPray.TryPray` establish the offering cap and sequential manual-prayer gates at 15 and 30. `Chara.GetPietyValue` / `RefreshFaithElement` establishes the stat arithmetic. Pet ranges cover the imported race/job/character contributions before gear, not an actual recruit's full sheet, derived HP/MP or every downstream feat effect. Artifact combat fields and traits come from pinned rows and the fixed-attribute branch of `Thing.ApplyMaterial`; the listed source weight is not a promise about another build’s tooltip. For example, the community Earth Hammer page and the pinned weight field disagree, so the preview labels that number as a source field rather than claiming the tooltip was verified.[1][7][8] The other two wiki profiles are useful cross-checks, not replacements for the pinned rows.[9][10]

Run `node --test tests/gods.test.mjs` after rebuilding the fixture. The three-god scope does not add standalone reward entries to database search.

Refactor checks: Opatos at 30 piety and zero worship days gives +6 Strength. With 900 in-game days and no feat bonuses, the same piety reproduces the reported +14/+21/+19/+21/+15/+15 vector. That is one matching input combination, not a reconstruction of the player's save. `Card.DamageHP` applies Opatos's 10% incoming HP damage reduction to physical and elemental damage in the regular damage branch; `AttackSource.Finish` skips it. Combat action numbers are AI usage settings (`CharaAbility.Refresh`), not spell ranks or result magnitudes. Nature's Embrace uses the recruit's minimum Will and NPC branches in `Ability.GetPower`, `Element.GetCost`, `Chara.CalcCastingChance`, `ConHOT`, and the pinned condition/dice rows: baseline Power 90, 6 MP, 95% normal cast chance, 7 turns, `1d5+1` HP per turn. Situational effects can change actual results.[1]

The god-page reward cards now indicate the 15/30 piety thresholds only. Their profiles stay visible throughout; shared gift, conversion and altar rules live in **Worship mechanics**. The altar weights are derived from the standard altar’s weight and the god material’s multiplier; the location list is a community reference. Ability previews float above the page and pin on activation. Their **[i]** explains the preliminary AI consideration roll traced through `CharaAbility.Refresh` and `GoalCombat`; this is distinct from the final action choice and spell success. Pinned links open a small ability reference, not a player calculator.

## Rebuild and test chunk 1

From this directory with Python 3.9+ (standard library only):

```sh
python3 -B build_ingredients.py
python3 -B -m unittest discover -s tests -v
```

The builder downloads and checks the SHA-256 of thirteen CSVs from a fixed revision for **EA 23.362 Patch 1 (Stable)**. It writes deterministic JSON to `data/local/ingredients.json`. That directory is deliberately ignored; do not add it to a public build without checking redistribution. No raw tables, art, or game binaries are vendored. For offline use, pass `--snapshot-dir PATH` to the builder and set `ELIN_SNAPSHOT_DIR=PATH` when running tests. That folder must contain the exact `things.csv`, `recipes.csv`, `zones.csv`, `categories.csv`, `materials.csv`, `objs.csv`, `charas.csv`, `religions.csv`, `races.csv`, `jobs.csv`, `elements.csv`, `calc.csv`, and `stats.csv` from the pinned export.[1]

### Shape and limits

- `records`: namespaced game IDs, English/Japanese names, and per-record evidence; `recipes`: ordered, attributable slots and linked output/station IDs.
- `recipe:734` links to `thing:oven`; the first slot matches the `dough` ID or origin. The documented bread dough match is a **cross-source inference**, not an origin column in the pinned export: its name, Japanese name, tiles, and components match the authoring row, which declares origin `dough`. The installed Stable `Recipe.Ingredient.IsValidIngredient` supplies the exact-ID/origin rule. The row did not have an explicit `dough_bread` ID in the authoring sheet, so the checked-in evidence records how the two rows were matched. No vanilla gameplay verification yet.[1][2]
- `processor:6` links to `thing:millstone`. Wheat and rice plant are alternatives in the same slot; yeast is required separately.[1]
- `slot_accepts(...)` returns `True` for a supported choice, `False` for a known invalid choice, and `None` when the slice cannot decide. For example, it does not model the full seasoning category tree. `sourceLevel` is a source field, not a hard unlock threshold. `acquisition` includes the cited Yowyn wheat lead and its karma caveat; missing methods stay unknown.[1][5]

The upstream repository has an MIT license file; this does not establish a right to redistribute game data or game assets. The output is for local development and carries its provenance/unknowns for the next chunk.[4]

## Sources

[1] https://github.com/pocke/elin-chara-viewer/tree/b2305e8f01a6c4c9b2a1d3a263f66fd6e0e20d55/db/EA%2023.362%20Patch%201
[2] https://docs.google.com/spreadsheets/d/175DaEeB-8qU3N4iBTnaal1ZcP5SU6S_Z/gviz/tq?tqx=out:csv&sheet=Food
[4] https://github.com/pocke/elin-chara-viewer/blob/b2305e8f01a6c4c9b2a1d3a263f66fd6e0e20d55/LICENSE
[5] https://ylvapedia.wiki/index.php?title=Elin:Farming&oldid=49727
[6] https://steamcommunity.com/sharedfiles/filedetails/?id=3843152111
[7] https://ylvapedia.wiki/wiki/Elin:Gods
[8] https://ylvapedia.wiki/wiki/Elin:Earth_Hammer
[9] https://ylvapedia.wiki/wiki/Elin:Kumiromi_Scythe
[10] https://ylvapedia.wiki/wiki/Elin:Lucky_Dagger
