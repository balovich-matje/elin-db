"""Extract supported base tiles only into ignored, local preview staging."""
import csv
import io
from contextlib import ExitStack
from build_ingredients import read_snapshot


SHEETS = {'obj_S': ('objs_S', 32), 'obj': ('objs', 64), 'chara': ('objs_C', 128)}


def stage_catalog(game, out, fixture, snapshot_dir):
    from PIL import Image
    icons = out / 'icons'
    with ExitStack() as stack:
        sheets = {}
        written = set()
        for table, prefix in [('charas.csv','chara'), ('things.csv','thing'), ('objs.csv','obj')]:
            raw = read_snapshot(table, snapshot_dir)
            for row in csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))):
                entry = fixture['database'].get(prefix+':'+row['id'])
                if not entry or entry.get('icon'):
                    continue
                render = row['_idRenderData'].partition(' ')[0]
                first = row['tiles'].partition(',')[0]
                if render not in SHEETS or not first.isdigit() or int(first)==0:
                    continue
                name, cell = SHEETS[render]
                if name not in sheets:
                    sheets[name] = stack.enter_context(Image.open(game / 'Package/_Elona/Texture' / (name+'.png')))
                atlas = sheets[name]
                tile = int(first)
                x, y = tile % 100 * cell, tile // 100 * cell
                if x+cell > atlas.width or y+cell > atlas.height:
                    continue
                stem = f'catalog_{name}_{tile}'
                if stem not in written:
                    image = atlas.crop((x,y,x+cell,y+cell)).convert('RGBA')
                    box = image.getbbox()
                    if not box:
                        continue
                    image.crop(box).save(icons / (stem+'.png'))
                    written.add(stem)
                entry['icon'] = stem
