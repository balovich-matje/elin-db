"""Selected Stable Trait restock additions, not the full random item pool."""


def festival_stock(database, ref, pools):
    from collections import Counter
    for town, keys in pools.items():
        for key, weight in Counter(keys.split()).items():
            item = 'thing:' + key
            row = dict(item=item, weight=weight, choices=len(keys.split()))
            if town:
                row['town'] = 'zone:' + town
                shops = database[row['town']]['festival']['shops']
                if ref not in shops:
                    shops.append(ref)
            database[ref].setdefault('stock', []).append(row)
            database[item].setdefault('sellers', []).append(ref)


def mart_picks(elements, effects):
    for key, odds in [('monsterball', 10), ('rp_random', 30), ('map_treasure', 100), ('water', 40), ('1165', 1000)]:
        yield dict(item='thing:' + key, upgrade=1, oneIn=odds)
    # At +2 ShopLv is 30, and the weighted draw allows levels up to ShopLv + 10.
    for row in elements:
        if 'loytelMart' not in row['tag'].split(',') or int(row['LV']) > 40:
            continue
        forms = row['thing'].replace(' ', '')
        if forms:
            label = {'B': 'Spellbook', 'BS': 'Spellbook or scroll'}[forms]
            yield dict(item=effects[int(row['id'])], upgrade=2, form=label)


def starter_goods(ref):
    for key in ('board_home', 'board_resident', '1', '2'):
        yield dict(item='thing:' + key, amount='1')
    extended = ref == 'chara:nino'
    yield dict(item='thing:rp_food', amount='5',
               condition=f'Level {10 if extended else 5}. This batch doesn’t restock.')
    if not extended:
        yield dict(item='element:2119', form='Plan', amount='1')
        return
    for key in ('board_expedition', 'mailpost', 'record', 'tent2', 'tent1', 'wagon1', 'wagon_big',
                'wagon_big2', 'wagon_big3', 'wagon_big4', 'wagon_big5', 'teleporter', 'teleporter2',
                'recharger', 'machine_gene2'):
        yield dict(item='thing:' + key, amount='1')
    for key in ('torch_wall', 'factory_sign', 'beehive'):
        yield dict(item='thing:' + key, form='Recipe', amount='1', condition='Doesn’t restock.')


def add_stock(database, elements):
    for town, month in [('olvina', 3), ('kapul', 6), ('yowyn', 9), ('noyel', 12)]:
        database['zone:' + town]['festival'] = dict(month=month, level=0, shops=[])
    gamble = ('chest_gamble', '1–20 per stack', 'Three chances per restock. Each has a 1 in 3 chance to add a stack (70.37% for at least one stack).')
    additions = {
        'Innkeeper': [('ration', '2–5', ''), gamble],
        'MerchantGeneral': [gamble],
        'MerchantGeneralExotic': [('tool_talisman', '1', '')],
        'MerchantEcopo': [(key, qty, '') for key, qty in [
            ('ecomark', '5'), ('whip_egg', '1'), ('helm_chef', '1'), ('hammer_strip', '1'),
            ('brush_strip', '1'), ('1165', '1'), ('plat', '100')]],
        'MerchantMagic': [('letter_trial', '1', 'Only if you haven’t joined the Mage Guild. Added on the ground floor of Lumiest, never on its other floors. Outside Lumiest, the chance is 25%.')],
        'MerchantPlat': [('book_exp', '10', ''), ('lucky_coin', '10', 'One batch only. The shop won’t restock these coins.')],
    }
    effects = {int(v['evidence']['key']): k for k, v in database.items()
               if v['kind'] in ('ability', 'spell') and v['evidence']['table'] == 'elements.csv'}
    magic = {
        'Healer': [('Potion', 8400, '4–9'), ('Potion', 8401, '2–5'), ('Potion', 8402, '1–3')],
        'MerchantMagic': [('Scroll', key, '4–9') for key in (8220, 8221, 8200, 8201)],
        'MerchantEcopo': [('Scroll', 9160, '5')],
    }
    for ref, entry in sorted(database.items()):
        trait = entry.get('service', {}).get('trait')
        rows = list(additions.get(trait, []))
        if ref in ('chara:fiama', 'chara:nino'):
            for good in starter_goods(ref):
                entry.setdefault('stock', []).append(good)
                database[good['item']].setdefault('sellers', []).append(ref)
        if ref == 'chara:farris':
            rows.extend((key, amount, '') for key, amount in (
                ('drawing_paper', '10'), ('drawing_paper2', '10'), ('stethoscope', '1'),
                ('whip_love', '1'), ('whip_interest', '1'), ('syringe_blood', '20')))
            rows.append(('chest_tax', '1', 'Survival mode only.'))
        if ref == 'chara:loytel':
            rows.extend((key, '1', '') for key in (
                'board_map', 'board_build', 'book_resident', 'board_party', 'board_party2',
                'book_roster', '3', '4', '5'))
            rows.append(('rp_block', '10', 'Level 1. This batch doesn’t restock.'))
        if ref == 'thing:loytel_mart':
            entry['stockAccess'] = 'Loytel Mart must be installed in a zone your faction owns.'
            rows.extend((key, '1', '') for key in ('ticket_massage', 'ticket_armpillow', 'ticket_champagne'))
        if trait == 'MerchantJunk' or ref == 'thing:loytel_mart':
            entry['chestRolls'] = 'Each restock gives you three chances at a chest. Each has a 20% chance to add one, so there’s a 48.8% chance of at least one chest. All have hard locks.'
            for key, odds in [('chest3', '16.2%'), ('chest_boss', '2%'), ('chest_treasure', '1.8%')]:
                rows.append((key, '1', f'Hard lock. {odds} chance per roll, three rolls per restock.'))
        if trait == 'MerchantFestival':
            rows.append(('1085', '1', 'Added during festivals.'))
            rows.append(('holyFeather', '1', 'Added during the festival in Noyel.'))
        if ref == 'chara:girl_blue':
            rows.append(('779', '1–3', 'Only Aoi gets this extra fruit.'))
        for key, amount, condition in rows:
            item = 'thing:' + key
            entry.setdefault('stock', []).append(dict(item=item, amount=amount, condition=condition))
            database[item].setdefault('sellers', []).append(ref)
        if trait == 'MerchantFestival':
            next(row for row in entry['stock'] if row['item'] == 'thing:holyFeather')['town'] = 'zone:noyel'
            festival_stock(database, ref, {
                'olvina': '1125 1126 pillow_truth 1230',
                'yowyn': 'hat_mushroom hat_witch hat_kumiromi',
                'noyel': ('1127 1128 xmas_sled xmas_bigbag xmas_bigbox xmas_blackcat xmas_blackcat '
                          'xmas_jure xmas_crown xmas_ball xmas_ball xmas_ball xmas_string'),
                None: '1081 1082 1083 1084',
            })
        if trait == 'MerchantLamp':
            festival_stock(database, ref, {
                'kapul': '999 1000 1001 1002 1003 1004', 'yowyn': '1072 1073',
                'noyel': '1069', 'olvina': '1070 1071', None: '953 954 955 956',
            })
        if ref == 'thing:loytel_mart':
            for pick in mart_picks(elements, effects):
                entry['stock'].append(pick)
                database[pick['item']].setdefault('sellers', []).append(ref)
        supplies = list(magic.get(trait, []))
        if ref == 'chara:farris':
            supplies.extend([('Scroll', 8220, '4–9'), ('Scroll', 8221, '4–9')])
        if ref == 'chara:rodwyn':
            supplies.append(('Spellbook', 8790, '1'))
            supplies.extend(('Potion', key, '3–5') for key in (8791, 8792, 8794))
        for form, effect, amount in supplies:
            item = effects[effect]
            entry.setdefault('stock', []).append(dict(item=item, amount=amount, form=form))
            database[item].setdefault('sellers', []).append(ref)
