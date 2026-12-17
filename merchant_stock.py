"""Selected Stable Trait restock additions, not the full random item pool."""


def add_stock(database):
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
    for ref, entry in sorted(database.items()):
        trait = entry.get('service', {}).get('trait')
        rows = list(additions.get(trait, []))
        if ref == 'chara:girl_blue':
            rows.append(('779', '1–3', 'Only Aoi gets this extra fruit.'))
        for key, amount, condition in rows:
            item = 'thing:' + key
            entry.setdefault('stock', []).append(dict(item=item, amount=amount, condition=condition))
            database[item].setdefault('sellers', []).append(ref)
