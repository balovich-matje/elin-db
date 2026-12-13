"""Build player-facing indexes; do not treat the presence of a row as a drop source."""


def omit_item(row):
    if row['id'].startswith('test_') or set(row['tag'].split(',')) & {'editor', 'hidden', 'oneblock_only'}:
        return 'Test, editor, hidden or alternate-mode item'
    if 'godArtifact' in row['tag'].split(','):
        return 'Reward spoiler; excluded from ordinary search'
    if not row['name']:
        return 'No English display name'


def item_kind(category, categories):
    if category in {'crafter','processor','facility','generator'}:
        return 'station'
    if category == 'fish':
        return 'fish'
    if category == 'seed':
        return 'seed'
    root = category
    for _ in range(5):
        parent = categories.get(root, {}).get('_parent')
        if not parent:
            break
        root = parent
    return {'food':'food','drink':'food','furniture':'furniture','block':'building',
            'book':'book','tool':'tool'}.get(root,'item')


def add_items(db, things, categories, crafting, dishes, sites, farm, evidence):
    for key, row in things.items():
        ref = 'thing:' + key
        if omit_item(row):
            continue
        category = row['category']
        entry = db.setdefault(ref, dict(name=row['name'], nameJa=row['name_JP'], aliases=[],
            category=categories.get(category, {}).get('name') or category.replace('_',' ').strip().title(),
            kind=item_kind(category, categories), description=row['detail'] or None,
            evidence=evidence('things.csv', key)))
        if ref in sites:
            entry['craftSites'] = sites[ref]
        if ref in farm['targets']:
            entry['farmTarget'] = ref
        if row['LV'].isdigit():
            entry.setdefault('baseLevel', int(row['LV']))
        if row['weight'].isdigit() and not entry.get('gearSource'):
            entry['baseWeight'] = int(row['weight'])
    for key, recipe in dishes.items():
        if recipe['output'] in db:
            db[recipe['output']]['dishRecipe'] = key
    for key, recipe in crafting.items():
        output = recipe['output']
        if output not in db:
            continue
        db[output]['craftRecipe'] = key
        inputs = {recipe['station']}
        for slot in recipe['slots']:
            inputs.add(slot.get('item'))
            inputs.update(x['item'] for x in slot.get('options', []))
        for ref in inputs:
            if ref in db and ref != output:
                db[ref].setdefault('usedBy', []).append(output)
    for entry in db.values():
        if 'usedBy' in entry:
            entry['usedBy'].sort(key=lambda ref: (db[ref]['name'].casefold(), ref))
