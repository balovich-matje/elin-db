"""Build player-facing indexes; do not treat the presence of a row as a drop source."""


def reference_exclusion(table, row):
    if table == 'zones.csv' and row['name'].lower().startswith(('test ', 'dev room')):
        return 'Developer or test map'
    if table == 'charas.csv':
        if row['id'].startswith('test_') or row['id'] in {'chara', 'player'}:
            return 'Test or player template'
        if row['id'] in {'golden_knight','fairysan','cat_black','exile','defender','black_angel','android','white_vixen','fox_maid','militant'}:
            return 'Reward character; see deity profile'
        if '#' in row['name'] or (row['name']=='*r' and (not row['aka'] or '*' in row['aka'])):
            return 'Generated name without a stable literal label'
    if table == 'elements.csv' and not row['category']:
        return 'Unclassified engine field, not a standalone mechanic'
    if 'name' in row and not row['name']:
        return 'No English name'


# Player-facing paraphrases of the pinned elements.textExtra, not inferred rates.
FEAT_EFFECTS = {
    'featGolem': 'Prevents daze and bleeding. It does not imply immunity to other conditions.',
    'featManaBond': 'Reduces the consequences of mana overflow.',
    'featGrowParts': 'Starts with fewer body parts but can grow additional ones.',
    'featFairyWeak': 'Improves evasion but prevents equipping items heavier than 1s.',
    'featFluffyTail': 'Equipping waist gear slows this character down.',
    'featSnail': 'Salt can melt this character.',
    'featManaPrecision': 'Makes allied targets less likely to be hit by your area spells.',
    'featMetal': 'Greatly reduces incoming damage.',
    'featElderCrab': 'Can hold a target in place with its claws.',
    'featSpike': 'Attackers can take damage from this character’s thorns.',
    'featSplit': 'Taking damage can cause this character to split.',
    'featAcidBody': 'Attackers can be burned by this character’s acid.',
    'featLoyal': 'Can protect allies by guarding them.',
    'featNirvana': 'Insults can give this character the Euphoric condition.',
    'featBaby': 'Milk supports growth. This character can also imprint.',
    'featHeavyEater': 'Raises the hunger limit.',
    'featLightEater': 'Lowers the hunger limit.',
    'featNorland': 'Raises the hunger limit and protects items from destruction by cold.',
    'featMassSummoner': 'Raises the number of minions you can have summoned at once.',
}


def add_references(db, tables, evidence):
    linked = {(entry['evidence']['table'], entry['evidence']['key']) for entry in db.values()}
    groups = {'feat':'Feats','resist':'Resistances','enchant':'Enchantments','ether':'Ether disease',
              'mutation':'Mutations','slot':'Body slots','tech':'Technology','landfeat':'Land feats',
              'policy':'Policies','food':'Food effects'}
    for table, rows in tables.items():
        for row in rows:
            key = row['id']
            if (table,key) in linked or reference_exclusion(table,row):
                continue
            entry = dict(name=row['name'], nameJa=row.get('name_JP',''), aliases=[], evidence=evidence(table,key),
                         description=row.get('detail') or None)
            if table in {'races.csv','jobs.csv'}:
                kind = 'race' if table=='races.csv' else 'job'
                ref = f'{kind}:{key}'
                entry.update(kind=kind,baseStats={k:int(row[k]) for k in ('STR','END','DEX','PER','LER','WIL','MAG','CHA','SPD')
                                                 if row[k].lstrip('-').isdigit()})
            elif table == 'elements.csv':
                ref = f'element:{key}'
                if row['category'] == 'feat':
                    summary = FEAT_EFFECTS.get(row['alias'])
                    if summary and row['textExtra']:
                        entry['effectText'] = summary
                    elif row['textExtra'] and not any(c in row['textExtra'] for c in '#{}@'):
                        entry['notes'] = [s.strip() for s in row['textExtra'].splitlines() if s.strip()]
                entry.update(kind='effect',category=groups.get(row['category'],row['category'].title()),
                             aliases=[row['alias']] if row['alias'] else [])
            elif table == 'stats.csv':
                ref = f'status:{key}'
                entry.update(kind='status',category=row['group'] or 'Other conditions', aliases=[row['alias']],
                             condition={k:row[k] for k in ('alias','duration','durationMax','defenseAttb','resistance')})
            elif table == 'zones.csv':
                ref = f'zone:{key}'
                entry.update(kind='location',locationType='Other locations',biome=row['idBiome'],
                             baseLevel=int(row['LV']) if row['LV'].isdigit() else None)
            elif table == 'objs.csv':
                ref = f'obj:{key}'
                entry.update(kind='object', category=row['objType'].title(), harvestField=row['reqHarvest'] or None)
            elif table == 'charas.csv':
                ref = f'chara:{key}'
                if row['name']=='*r':
                    entry.update(name=row['aka'],nameJa=row['aka_JP'],category='Generated characters')
                else:
                    entry.update(category='Named records' if row['aka'] else 'Other characters',
                                 aliases=[row['aka']] if row['aka'] else [])
                entry.update(kind='character',race=row['race'],job=None if row['job']=='none' else row['job'],
                             baseLevel=int(row['LV']) if row['LV'].isdigit() else None)
            else:
                raise ValueError(f'Unsupported reference source: {table}')
            if ref in db:
                raise ValueError(f'Duplicate reference: {ref}')
            db[ref] = entry
    for row in tables['charas.csv']:
        entry = db.get('chara:'+row['id'])
        if entry:
            entry['identityLinks'] = [ref for ref in ('race:'+row['race'],'job:'+row['job']) if ref in db and ref not in {'job:none','race:none'}]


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


def add_processes(db, rows, things, records, sites, farm, evidence):
    stations = {}
    for key, thing in things.items():
        if 'thing:'+key in db:
            stations.setdefault(thing['trait'].split(',')[0], []).append('thing:'+key)
    for row in rows:
        key = row['id']
        page = 'process:'+key
        matches = stations.get(row['factory'], [])
        station = matches[0] if len(matches)==1 else None
        output = 'thing:'+row['thing']
        if output not in db:
            output = None
        output_name = db[output]['name'] if output else row['thing'] or 'Special operation'
        title = db[station]['name'] if station else row['factory']
        quantity = int(row['num']) if output and row['num'].isdigit() else None
        inputs = [[('thing:'+token if 'thing:'+token in db else token) for token in slot.split(',')]
                  for slot in (row['ing1'],row['ing2'],row['ing3']) if slot]
        literal = bool(station and output and inputs and all(ref in db for slot in inputs for ref in slot))
        process = dict(station=station, output=output, quantity=quantity, inputs=inputs, literal=literal,
                       rawYield=row['num'], unavailable='notImplemented' in row.values())
        db[page] = dict(name=f'{output_name} · {title} #{key}', nameJa='', kind='process', aliases=[row['factory']],
                        category=title, process=process, craftSites=sites.get(station,[]), evidence=evidence('recipes.csv',key))
        for ref in sorted({s for slot in inputs for s in slot} | {station or ''}):
            if ref in db:
                db[ref].setdefault('usedBy',[]).append(page)
        if output:
            db[output].setdefault('madeBy',[]).append(page)
        if not literal or not quantity or key in ('6','18'):
            continue
        for ref in [output, station, *(s for slot in inputs for s in slot)]:
            records.setdefault(ref, {k:db[ref][k] for k in ('name','nameJa','evidence')})
        farm['targets'].setdefault(output, dict(name=output_name, nameJa=db[output]['nameJa'], aliases=[],
                                                kind='resource',evidence=db[output]['evidence']))
        db[output]['farmTarget'] = output
        farm['methods'].setdefault(output,[]).append(dict(kind='processor', title='Process at the '+title,
            station=station, stationSites=sites.get(station,[]), inputs=[dict(quantity=1,options=opts) for opts in inputs],
            outputQuantity=quantity, repeatability='repeatable', rate=None, spoiler=False, details=[],
            evidence=evidence('recipes.csv',key), references=[db[station]['evidence']]))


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
        db[output]['farmTarget'] = output
        farm['targets'].setdefault(output, {k:db[output][k] for k in ('name','nameJa','kind','aliases','evidence')})
        methods = farm['methods'].setdefault(output,[])
        method = next((m for m in methods if m['kind']=='directCraft'), None)
        if method is None:
            method = dict(kind='directCraft', repeatability='repeatable', rate=None, spoiler=False,
                          station=recipe['station'], inputs=recipe['slots'], evidence=recipe['evidence'])
            methods.append(method)
        method['stationSites'] = sites.get(recipe['station'],[])
        method['title'] = 'Craft at ' + things[recipe['station'].split(':')[1]]['name'] if recipe['station'] else 'Craft by hand'
        method['details'] = [{'always_known':'Always known.', 'unknown':'Learning method not verified.',
                              'inspiration_candidate':'Eligible for inspiration, not a guaranteed unlock.'}[recipe['learning']]]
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
