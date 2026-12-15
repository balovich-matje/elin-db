"""Expand literal alternatives and explicit category selectors, not inferred origins."""
import re

# Stable 23.362 Patch 1 CardRow._origin matches, cross-checked against
# each serialized nutrition pair. Do not equate category and origin.
ORIGINS = {
    'fruit': 'apple berry orange 117 118 grape 779 780 785 786 787 788 790 cactus',
    'vegi': 'leaf_tea carrot cabbage tomato corn potato radish 697 781 782 783 784 pepper_red seaweed seaweed2 bamboo_shoot mushroom 699 700 701 mushroom_rare',
    'meat': '_meat meat_marble deadbody dattamono',
    'egg': '_egg egg_fertilized marshmallow_nama',
    'fish': '62 63 64 65 65_gold 66 67 68 69 70 71 72 73 74 75 76 77 78 79 80 81 82 83 84 85 86 87 88 89 90 91 92 93 94 95 fish_slice',
    'nuts': '696 crim coffee_bean',
    'cream': 'cream_whipped cream_choco anko cream_custard cream_maccha',
    'rice': '719 720',
    'milk': '_milk milk_mother 778 milk_kumiromi milk_horome milkcan milk_custard',
    'seasoning': 'yeast jam cheese sugar mayo ketchup spice butter sauce wasabi oil_olive oil_chili sesame pepper pepper_black natto ajinomoto protein miso gelatin pot_honey',
    'dough': 'dough_bread dough_cake drug_crim flour noodle tempurako',
}


def expand_slot(slot, things, category_child, nutrition, record, records):
    raw = slot['raw'].removeprefix('+')
    if '|' not in raw and not raw.startswith('#') and raw.partition('/')[0] not in ORIGINS:
        return
    amounts = {}
    category, quantity = False, 1
    for index, token in enumerate(raw.split('|')):
        match = re.fullmatch(r'(#?)([a-zA-Z0-9_]+)(?:/([1-9][0-9]*))?', token)
        if not match:
            return
        marker, key, count = match.groups()
        if index == 0:
            # RecipeSource.GetIngredients parses both settings once, from the first token.
            category, quantity = bool(marker), int(count or 1)
        elif marker or count:
            return
        # Category selectors use the pinned category ancestry, not a short hand-picked
        # sample. Only retain named rows that can supply the calculator's nutrition input.
        keys = [k for k, row in things.items()
                if row['name'] and category_child(row['category'], key)] if category else [key, *ORIGINS.get(key, "").split()]
        for item in keys:
            if item not in things:
                continue
            if item in ('grass','pasture') and raw == 'grass/5|pasture':
                # Plain resource rows have no nutrition element; allow a per-instance override.
                ref = record(item)
                records[ref].update(rawNutrition=0, rawMainTraits={})
            else:
                ref = nutrition(item)
            if ref:
                amounts[ref] = quantity
    if amounts:
        existing = [ref for ref in slot['documentedCandidates'] if ref in amounts]
        slot['documentedCandidates'] = list(dict.fromkeys(existing + list(amounts)))
        slot['candidateCoverage'] = 'partial'
        if '|' in raw:
            slot['amounts'] = amounts
