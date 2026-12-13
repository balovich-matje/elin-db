"""Extract supported base tiles only into ignored, local preview staging."""
import csv
import io
from contextlib import ExitStack
from build_ingredients import read_snapshot


# Columns/rows from the pinned render pass → PMesh asset, not the sprite's physical height.
SHEETS = {'obj_S': ('objs_S', 64, 64), 'obj': ('objs', 64, 64), 'chara': ('objs_C', 32, 32),
          'obj_L': ('objs_L', 24, 64), 'obj_LV': ('objs_L', 24, 64),
          'chara_L': ('objs_CL', 32, 16),
          'chara_LW': ('objs_CL', 16, 16),
          'chara_LL': ('objs_CLL', 8, 8)}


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
                name, cols, rows = SHEETS[render]
                if name not in sheets:
                    sheets[name] = stack.enter_context(Image.open(game / 'Package/_Elona/Texture' / (name+'.png')))
                atlas = sheets[name]
                tile = int(first)
                if atlas.width % cols or atlas.height % rows:
                    raise ValueError(f'Unexpected grid for {name}')
                width,height = atlas.width//cols, atlas.height//rows
                x, y = tile % 100 * width, tile // 100 * height
                if x+width > atlas.width or y+height > atlas.height:
                    continue
                stem = f'catalog_{name}_{width}x{height}_{tile}'
                if stem not in written:
                    image = atlas.crop((x,y,x+width,y+height)).convert('RGBA')
                    box = image.getbbox()
                    if not box:
                        continue
                    image.crop(box).save(icons / (stem+'.png'))
                    written.add(stem)
                entry['icon'] = stem
