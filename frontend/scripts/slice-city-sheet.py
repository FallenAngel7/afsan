"""Slice the 4x4 fantasy city sprite sheet into 16 transparent stamp PNGs.

Usage (from the frontend/ folder):
    python -I scripts/slice-city-sheet.py [city|village] <sheet-number> [output-dir]

Reads scripts/source/<family>-sheet-<n>.jpg, writes public/stamps/<family>/<name>.png (family defaults
to city) and merges the pixel
sizes into src/data/stamps/cityArtManifest.json (other sheets' entries are kept).
Requires only Pillow.

Pipeline
  1. Flood-fill the white background from the sheet edges. Cream/white stone
     highlights are enclosed by ink outlines, so they are never reached.
  2. Remove large pure-white pockets that are enclosed (e.g. under bridge arches).
  3. Turn the pale lavender drop shadow into a soft semi-transparent shadow so it
     blends with any map style instead of showing as an opaque grey blob.
  4. Feather the two outermost pixel rings so the JPEG anti-aliasing leaves no white halo.
  5. Assign every connected piece to the grid cell holding its centre (the grand castle
     slightly overflows its cell), crop each cell and trim transparent margins.
"""
import json
import sys
from collections import deque
from pathlib import Path

from PIL import Image, ImageChops

# Row-major file names for each sprite sheet (scripts/source/city-sheet-<n>.jpg).
SHEETS = {
    1: [
        'grand-castle', 'mini-castle', 'city-gatehouse', 'watchtower',
        'wall-straight', 'wall-corner', 'grand-library', 'wizard-tower',
        'temple', 'tavern-inn', 'guildhall', 'central-plaza',
        'market-square', 'stone-bridge', 'town-well', 'river-dock',
    ],
    2: [
        'cottage-thatched', 'townhouse-stone', 'house-l-shaped', 'house-courtyard',
        'row-houses', 'noble-manor', 'rustic-hut', 'stone-warehouse',
        'blacksmith-forge', 'bakery-oven', 'windmill', 'watermill',
        'barn-stables', 'market-arcade', 'small-chapel', 'ruined-house',
    ],
    3: [
        'oak-tree', 'oak-cluster', 'pine-tree', 'pine-cluster',
        'city-park', 'flowering-bushes', 'hedge-straight', 'hedge-corner',
        'road-cobble-straight', 'road-cobble-curve', 'road-cobble-cross', 'alley-dirt',
        'horse-cart', 'barrels-crates', 'stone-statue', 'street-lantern',
    ],
}
# The village & farm sets: scripts/source/village-sheet-<n>.jpg -> public/stamps/village/.
VILLAGE_SHEETS = {
    1: [
        'mud-cottage', 'timber-farmhouse', 'shepherd-cottage', 'fisherman-hut',
        'village-tavern', 'elder-hall', 'stone-millhouse', 'wooden-granary',
        'wooden-barn', 'chicken-coop', 'pigsty-pen', 'hay-shed',
        'village-smithy', 'herbalist-cottage', 'wooden-chapel', 'wooden-footbridge',
    ],
    2: [
        'wheat-field', 'vegetable-garden', 'pumpkin-patch', 'fruit-orchard',
        'wood-fence-straight', 'wood-fence-corner', 'farm-gate', 'mossy-stone-wall',
        'scarecrow', 'haystacks', 'firewood-pile', 'village-well',
        'campfire-pot', 'clothesline', 'wooden-rowboat', 'roadside-shrine',
    ],
}
GRID = 4
BG_MIN = 238          # every channel >= this -> background candidate
PURE_WHITE_MIN = 250  # enclosed pockets must be this white ...
POCKET_AREA = 120     # ... and at least this many pixels to be cut out
FEATHER_FULL = 190    # channel minimum at/below which an edge pixel is fully opaque
MAX_SIDE = 512
SHADOW_RGB = (45, 38, 70)
SHADOW_MAX_ALPHA = 0.5


def neighbours4(i, w, h):
    x = i % w
    if x:
        yield i - 1
    if x < w - 1:
        yield i + 1
    if i >= w:
        yield i - w
    if i < w * (h - 1):
        yield i + w


def main():
    root = Path(__file__).resolve().parent.parent
    args = sys.argv[1:]
    # Optional leading "village" selects the village & farm sheets instead of the city ones.
    family = args.pop(0) if args and args[0] in ('city', 'village') else 'city'
    number = int(args[0]) if args else 1
    names = (VILLAGE_SHEETS if family == 'village' else SHEETS)[number]
    sheet = root / f'scripts/source/{family}-sheet-{number}.jpg'
    out_dir = Path(args[1]) if len(args) > 1 else root / f'public/stamps/{family}'
    out_dir.mkdir(parents=True, exist_ok=True)

    img = Image.open(sheet).convert('RGB')
    w, h = img.size
    r, g, b = img.split()
    minc = bytes(ImageChops.darker(ImageChops.darker(r, g), b).tobytes())
    rb, gb, bb = r.tobytes(), g.tobytes(), b.tobytes()
    n = w * h

    # 1. edge flood fill
    bg = bytearray(n)
    queue = deque()
    for x in range(w):
        for i in (x, n - w + x):
            if minc[i] >= BG_MIN and not bg[i]:
                bg[i] = 1
                queue.append(i)
    for y in range(h):
        for i in (y * w, y * w + w - 1):
            if minc[i] >= BG_MIN and not bg[i]:
                bg[i] = 1
                queue.append(i)
    while queue:
        for j in neighbours4(queue.popleft(), w, h):
            if not bg[j] and minc[j] >= BG_MIN:
                bg[j] = 1
                queue.append(j)

    # 2. enclosed pure-white pockets
    seen = bytearray(n)
    for start in range(n):
        if bg[start] or seen[start] or minc[start] < PURE_WHITE_MIN:
            continue
        seen[start] = 1
        comp, queue = [start], deque([start])
        while queue:
            for j in neighbours4(queue.popleft(), w, h):
                if not bg[j] and not seen[j] and minc[j] >= PURE_WHITE_MIN:
                    seen[j] = 1
                    comp.append(j)
                    queue.append(j)
        if len(comp) >= POCKET_AREA:
            for j in comp:
                bg[j] = 1

    # 3. shadow: pale, neutral/bluish pixels reachable from the background
    def shadow_like(i):
        lo, hi = minc[i], max(rb[i], gb[i], bb[i])
        return lo >= 165 and hi - lo <= 45 and bb[i] >= rb[i] - 4

    alpha = bytearray(b'\xff' * n)
    shadow = bytearray(n)
    queue = deque()
    for i in range(n):
        if bg[i]:
            alpha[i] = 0
            if i % w and i >= w and i % w < w - 1 and i < n - w:
                for j in neighbours4(i, w, h):
                    if not bg[j] and not shadow[j] and shadow_like(j):
                        shadow[j] = 1
                        queue.append(j)
    while queue:
        for j in neighbours4(queue.popleft(), w, h):
            if not bg[j] and not shadow[j] and shadow_like(j):
                shadow[j] = 1
                queue.append(j)
    for i in range(n):
        if shadow[i]:
            lum = (rb[i] + gb[i] + bb[i]) / 3
            alpha[i] = max(0, min(255, round(255 * SHADOW_MAX_ALPHA * (250 - lum) / (250 - 165))))

    # 4. feather two rings around the removed area
    ring = deque(i for i in range(n) if bg[i] or shadow[i])
    depth = {}
    for i in ring:
        depth[i] = 0
    while ring:
        i = ring.popleft()
        if depth[i] >= 2:
            continue
        for j in neighbours4(i, w, h):
            if j not in depth:
                depth[j] = depth[i] + 1
                ring.append(j)
                if not bg[j] and not shadow[j]:
                    m = minc[j]
                    alpha[j] = max(0, min(255, round(255 * (BG_MIN - m) / (BG_MIN - FEATHER_FULL))))

    alpha_img = Image.frombytes('L', (w, h), bytes(alpha))
    shadow_img = Image.frombytes('L', (w, h), bytes(v * 255 for v in shadow))
    colour = Image.composite(Image.new('RGB', (w, h), SHADOW_RGB), img, shadow_img)

    # 5. group pieces into grid cells (pieces labelled on a 1/4 scale mask; each piece goes to the cell holding its centre)
    scale = 4
    small = alpha_img.point(lambda v: 255 if v > 24 else 0).reduce(scale).point(lambda v: 255 if v else 0)
    sw, sh = small.size
    sdata = small.tobytes()
    label = [0] * (sw * sh)
    cells = {}
    count = 0
    for start in range(sw * sh):
        if not sdata[start] or label[start]:
            continue
        count += 1
        label[start] = count
        stack, total, sx, sy = [start], 0, 0, 0
        while stack:
            i = stack.pop()
            total += 1
            sx += i % sw
            sy += i // sw
            x, y = i % sw, i // sw
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < sw and 0 <= ny < sh:
                        j = ny * sw + nx
                        if sdata[j] and not label[j]:
                            label[j] = count
                            stack.append(j)
        if total >= 4:  # ignore specks
            col = min(GRID - 1, int(sx / total / (sw / GRID)))
            row = min(GRID - 1, int(sy / total / (sh / GRID)))
            cells[count] = row * GRID + col

    manifest = {}
    for index, name in enumerate(names):
        mask = bytes(255 if cells.get(label[i]) == index else 0 for i in range(sw * sh))
        mask_img = Image.frombytes('L', (sw, sh), mask).resize((w, h), Image.NEAREST)
        cell_alpha = ImageChops.multiply(alpha_img, mask_img)
        box = cell_alpha.getbbox()
        if not box:
            raise SystemExit(f'cell {index} ({name}) is empty - check the sheet')
        pad = 2
        box = (max(0, box[0] - pad), max(0, box[1] - pad), min(w, box[2] + pad), min(h, box[3] + pad))
        stamp = colour.convert('RGBA')
        stamp.putalpha(cell_alpha)
        stamp = stamp.crop(box)
        if max(stamp.size) > MAX_SIDE:
            f = MAX_SIDE / max(stamp.size)
            stamp = stamp.resize((round(stamp.width * f), round(stamp.height * f)), Image.LANCZOS)
        stamp.save(out_dir / f'{name}.png', optimize=True)
        manifest[name] = {'width': stamp.width, 'height': stamp.height}
        print(f'{name}.png  {stamp.width}x{stamp.height}')

    # Pixel sizes are imported by src/data/stamps/cityStamps.ts (kept in src/, not public/).
    manifest_path = root / 'src/data/stamps/cityArtManifest.json'
    if manifest_path.exists():
        manifest = {**json.loads(manifest_path.read_text()), **manifest}
    manifest_path.write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
