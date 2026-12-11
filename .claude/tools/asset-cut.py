#!/usr/bin/env python3
"""Cuts sprites out of a sheet generated outside the game (Picsart) and brings them
to the size of the procedural sprite they replace.

The sheet arrives on a solid white background with the subjects in a row: the
background is removed by flood-filling from the edge (the ink outlines close the
silhouette, so the white inside a windscreen stays), and the subjects are separated
on the empty columns.

  python3 .claude/tools/asset-cut.py foglio.jpg --names sedan,taxi,police,scooter \
      --rotate 270 --size 78x32,78x32,82x34,44x17 --scale 4 --out assets/veicoli

`--rotate` turns the nose towards +x (the game draws everything facing east).
`--size` is the sprite's logical size: the PNG comes out `--scale` times larger and
the game shrinks it into its canvas, which is sharper than enlarging.
`--fit stretch` distorts it to fill the box (that's the collision box),
`--fit contain` keeps the proportions; `--stretch-max 1.2` (with contain) allows up
to 20% distortion before leaving a margin: the models draw cars stubbier than the
game's, and a car three quarters the length of its box shows at every collision.

`--walk` is for walk cycles (pedestrians, protagonist): every frame of the sheet
comes out at the **same scale** and with the **shoulders** (the tallest column of the
silhouette, once turned towards +x) at the same point, in the centre. With normal
cropping the long-stride frame, being larger, would come out shrunk and the character
would pulse.

`--paint` separates the paint: the sheet must be generated with lime-green bodywork,
and next to `name.png` comes `name.paint.png`, the paint alone in greyscale, which the
game multiplies by the body colour. Green is the key because no vehicle has other
green parts; white highlights stay outside the mask and so stay white on any colour.
"""
import argparse
import os
import sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit('Pillow is required (python3 -m pip install pillow): this is a tool, the page never loads it')

KEY = (255, 0, 255)


def strip_background(img, tol):
    rgb = img.convert('RGB')
    w, h = rgb.size
    # Fill from a frame of seeds, not just the corners: a subject touching a
    # corner would leave the rest of the background cut off.
    seeds = [(x, 0) for x in range(0, w, 16)] + [(x, h - 1) for x in range(0, w, 16)]
    seeds += [(0, y) for y in range(0, h, 16)] + [(w - 1, y) for y in range(0, h, 16)]
    for s in seeds:
        if rgb.getpixel(s) != KEY and sum(rgb.getpixel(s)) > 600:
            ImageDraw.floodfill(rgb, s, KEY, thresh=tol)
    out = img.convert('RGBA')
    px, kp = out.load(), rgb.load()
    for y in range(h):
        for x in range(w):
            if kp[x, y] == KEY:
                px[x, y] = (0, 0, 0, 0)
    return out


def split_paint(img):
    import numpy as np
    a = np.asarray(img.convert('RGBA')).astype(np.float32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    # Paint = green is the dominant channel and the pixel has colour. JPEG also
    # smears green onto the ink edges: there saturation holds but value is low,
    # and black should rightly stay black (tinted dark grey stays dark).
    green = (g >= mx - 1) & (g - np.maximum(r, b) > 6)
    mask = np.where(green, np.clip((sat - 0.12) / 0.18, 0, 1), 0) * (al / 255)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    sel = lum[mask > 0.8]
    ref = np.percentile(sel, 85) if sel.size else 200
    # Tinted paint is colour × grey: the full tone must sit close to white,
    # or every colour would come out darker than the one asked for.
    grey = np.clip(lum * (240 / max(ref, 1)), 0, 255)
    # In the base, green disappears entirely even where the mask is partial: a
    # green halo around a red car shows more than a grey edge.
    mb = np.sqrt(mask)
    base = a.copy()
    for c in range(3):
        base[..., c] = a[..., c] * (1 - mb) + np.minimum(grey, lum) * mb
    paint = np.zeros_like(a)
    paint[..., 0] = paint[..., 1] = paint[..., 2] = grey
    paint[..., 3] = mb * al
    return (Image.fromarray(base.astype(np.uint8), 'RGBA'),
            Image.fromarray(paint.astype(np.uint8), 'RGBA'))


def split_rows(img, min_gap):
    t = img.transpose(Image.Transpose.TRANSPOSE)
    return [p.transpose(Image.Transpose.TRANSPOSE) for p in split_columns(t, min_gap)]


def split_blobs(img, min_gap):
    """Subjects as separate blobs, top to bottom: for sheets where objects overlap
    both by row and by column (weapons of different lengths stacked)."""
    from PIL import ImageFilter
    k = 4
    small = img.getchannel('A').point(lambda v: 255 if v > 16 else 0).resize(
        (img.width // k, img.height // k), Image.BOX).point(lambda v: 255 if v else 0)
    r = max(1, (min_gap // k) | 1)
    grown = small.filter(ImageFilter.MaxFilter(r))
    w, h = grown.size
    px = grown.load()
    seen, boxes = set(), []
    for y in range(h):
        for x in range(w):
            if px[x, y] and (x, y) not in seen:
                stack, x0, y0, x1, y1 = [(x, y)], x, y, x, y
                seen.add((x, y))
                while stack:
                    cx, cy = stack.pop()
                    x0, y0, x1, y1 = min(x0, cx), min(y0, cy), max(x1, cx), max(y1, cy)
                    for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                        if 0 <= nx < w and 0 <= ny < h and px[nx, ny] and (nx, ny) not in seen:
                            seen.add((nx, ny))
                            stack.append((nx, ny))
                if (x1 - x0) * (y1 - y0) > 4:
                    boxes.append((x0 * k, y0 * k, (x1 + 1) * k, (y1 + 1) * k))
    boxes.sort(key=lambda b: ((b[1] + b[3]) / 2, b[0]))
    parts = []
    for b in boxes:
        part = img.crop(b)
        parts.append(part.crop(part.getbbox()))
    return parts


def split_columns(img, min_gap):
    a = img.getchannel('A')
    w, h = img.size
    data = a.load()
    filled = [any(data[x, y] > 16 for y in range(0, h, 2)) for x in range(w)]
    spans, start, gap = [], None, 0
    for x, f in enumerate(filled + [False] * (min_gap + 1)):
        if f:
            if start is None:
                start = x
            gap = 0
        elif start is not None:
            gap += 1
            if gap > min_gap:
                spans.append((start, x - gap + 1))
                start, gap = None, 0
    return [img.crop((x0, 0, x1, h)).crop(img.crop((x0, 0, x1, h)).getbbox()) for x0, x1 in spans]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheet')
    ap.add_argument('--names', required=True)
    ap.add_argument('--size', required=True, help='logical WxH, one per name or one for all')
    ap.add_argument('--rotate', type=int, default=0, help='degrees anticlockwise')
    ap.add_argument('--scale', type=int, default=4)
    ap.add_argument('--fit', choices=['stretch', 'contain'], default='stretch')
    ap.add_argument('--tol', type=int, default=48)
    ap.add_argument('--gap', type=int, default=12)
    ap.add_argument('--stretch-max', type=float, default=1.0)
    ap.add_argument('--paint', action='store_true')
    ap.add_argument('--rows', action='store_true', help='subjects stacked vertically instead of in a row')
    ap.add_argument('--blobs', action='store_true', help='subjects as separate blobs, top to bottom')
    ap.add_argument('--walk', action='store_true', help='frames of a cycle: single scale, shoulders centred')
    ap.add_argument('--shoulders', type=float, help='with --walk: shoulder width in logical px, the same across different sheets')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    names = a.names.split(',')
    sizes = [tuple(int(v) for v in s.split('x')) for s in a.size.split(',')]
    if len(sizes) == 1:
        sizes *= len(names)
    split = split_blobs if a.blobs else split_rows if a.rows else split_columns
    parts = split(strip_background(Image.open(a.sheet), a.tol), a.gap)
    if len(parts) != len(names):
        sys.exit(f'found {len(parts)} subjects, expected {len(names)}: raise --gap or check the background')
    os.makedirs(a.out, exist_ok=True)
    if a.rotate:
        parts = [p.rotate(a.rotate, expand=True, resample=Image.BICUBIC) for p in parts]
        parts = [p.crop(p.getbbox()) for p in parts]
    if a.walk:
        walk(parts, names, sizes, a)
        return
    for name, (w, h), part in zip(names, sizes, parts):
        W, H = w * a.scale, h * a.scale
        if a.fit == 'stretch':
            res = part.resize((W, H), Image.LANCZOS)
        else:
            kx, ky = W / part.width, H / part.height
            k = min(kx, ky)
            # The box's short side rules; the other can stretch up to stretch_max.
            sx = min(kx, k * a.stretch_max)
            sy = min(ky, k * a.stretch_max)
            sub = part.resize((max(1, round(part.width * sx)), max(1, round(part.height * sy))), Image.LANCZOS)
            res = Image.new('RGBA', (W, H))
            res.paste(sub, ((W - sub.width) // 2, (H - sub.height) // 2))
        save(res, name, a, f'(source {part.width}x{part.height}, ratio {part.width / part.height:.2f})')


def save(res, name, a, note=''):
    path = os.path.join(a.out, f'{name}.png')
    if a.paint:
        res, paint = split_paint(res)
        paint.save(os.path.join(a.out, f'{name}.paint.png'), optimize=True)
    res.save(path, optimize=True)
    print(f'{path}  {res.width}x{res.height}  {note}')


def shoulders(part):
    """Shoulder column and centre of the silhouette on that column."""
    import numpy as np
    al = np.asarray(part.getchannel('A')) > 16
    cols = al.sum(axis=0).astype(float)
    # Moving average: a protruding hand mustn't win over the shoulders.
    k = max(3, part.width // 12)
    smooth = np.convolve(cols, np.ones(k) / k, mode='same')
    sx = int(smooth.argmax())
    ys = np.nonzero(al[:, sx])[0]
    return sx, (ys.min() + ys.max()) / 2, ys.max() - ys.min()


def walk(parts, names, sizes, a):
    W, H = sizes[0][0] * a.scale, sizes[0][1] * a.scale
    anchors = [shoulders(p) for p in parts]
    # The smallest of the scales that fit every frame in the box with the shoulders
    # centred: the long stride rules, the other frames fit with room to spare.
    if a.shoulders:
        # Different poses of the same character come from different sheets, each at its
        # own scale: they're aligned on the median shoulder width, which doesn't change
        # with the stride. Whatever goes outside the box (a foot mid-stride) is cut off.
        spans = sorted(span for _, _, span in anchors)
        k = a.shoulders * a.scale / spans[len(spans) // 2]
    else:
        k = min(min((W / 2) / max(sx, p.width - sx), (H / 2) / max(cy, p.height - cy))
                for p, (sx, cy, _) in zip(parts, anchors))
    for name, part, (sx, cy, _) in zip(names, parts, anchors):
        sub = part.resize((max(1, round(part.width * k)), max(1, round(part.height * k))), Image.LANCZOS)
        res = Image.new('RGBA', (W, H))
        res.paste(sub, (round(W / 2 - sx * k), round(H / 2 - cy * k)), sub)
        save(res, name, a, f'(scale {k:.3f}, shoulders at {sx}/{part.width})')


if __name__ == '__main__':
    main()
