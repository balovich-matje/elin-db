"""Community location leads, separate from the pinned check for one rock."""


def add_stone_routes(farm, database):
    for key in ('3', '49', '50', '51', '52', '53', '54', '56'):
        ref = 'material:' + key
        name = database[ref]['name']
        target = farm['targets'][ref]
        if target['form'] != 'thing:rock':
            raise ValueError(f'Unexpected stone form: {ref}')
        def route(title, details, page) -> dict:
            return dict(kind='gather', title=title, details=details, rate=None,
                        repeatability='repeatable', evidence=dict(kind='community',
                        url='https://ylvapedia.wiki/wiki/Elin:'+page, label='Ylvapedia · '+page))
        mountain = route('Mountain wilderness · huge rocks', [
            f'Enter a brown mountain tile and look for a huge rock made of {name}. Check the material before using a pickaxe: not every rock gives {name}.',
            'We don’t know how often marble appears or the lowest danger level where you can find it. The calculator tells you whether you can mine it once you find it.'
        ], 'Resources')
        mountain['hugeRock'] = True
        mountain['evidence'] = dict(kind='community',label='Player report · marble boulders',
                                    url='https://www.reddit.com/r/ElinsInn/comments/1hch5dn/')
        void = route('The Void · changing floors and walls', [
            f'Inspect the material on intermediate floors. Dig {name} flooring with a shovel or mine matching stone walls with a pickaxe.',
            'According to the wiki, floors can reset and give you different materials. The entrance and the deepest floor you’ve reached don’t reset this way.'
        ], 'Digging')
        methods = farm['methods'].setdefault(ref, [])
        if key == '50':
            methods.append(mountain)
        methods.append(void)
        floors = {'51': 'Derphy streets', '52': 'Derphy inn', '49': 'Merchant’s Guild',
                  '54': 'Mysilia blacksmith or Port Kapul Fighter’s Guild'}
        if key in floors:
            settlement = route(floors[key]+' · owned floors', [
                f'Check the floor for {name} before using a shovel. Taking owned flooring costs karma and can turn witnesses hostile.'
            ], 'Digging')
            settlement['repeatability'] = 'unknown'
            methods.append(settlement)
