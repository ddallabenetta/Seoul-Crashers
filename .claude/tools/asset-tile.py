#!/usr/bin/env python3
"""Makes a generated texture tileable and turns it into a detail map for the ground.

The game's ground already has its colours (districts, day-night, wet): the texture
doesn't replace them, it blends over them in `overlay`. That's why it comes out in
greyscale with a mean of 128 — mid grey in overlay changes nothing, lighter lightens and
darker darkens — and with the contrast set by `--contrast`.

The models swear it's "seamless" and it never is: the edge is stitched by overlaying the
texture on itself shifted by half a side, with a mask that is 1 in the centre and 0 at
the edges.

  python3 .claude/tools/asset-tile.py asfalto.jpg --size 256 --contrast 38 --out assets/terreno/asfalto.png
"""
import argparse
import sys

try:
    import numpy as np
    from PIL import Image
except ImportError:
    sys.exit('Pillow and numpy are required: this is a tool, the page never loads it')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--size', type=int, default=256)
    ap.add_argument('--contrast', type=float, default=36, help='final standard deviation on 0-255')
    ap.add_argument('--crop', type=float, default=0.9, help='central share kept, the generated edges are the worst')
    ap.add_argument('--box', help='x0,y0,x1,y1 as fractions: crop there instead of the centre. '
                    'For grid textures (slabs, tiles) take the inside of one module, '
                    'and the code draws the joints: stitched, they would come out doubled')
    ap.add_argument('--soft', type=float, default=0,
                    help='compresses peaks (cracks, stains) beyond N times the contrast: '
                         'tones down the darkest details without killing the grain')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    im = Image.open(a.src).convert('L')
    if a.box:
        f = [float(v) for v in a.box.split(',')]
        im = im.crop((int(f[0] * im.width), int(f[1] * im.height), int(f[2] * im.width), int(f[3] * im.height)))
    else:
        s = int(min(im.size) * a.crop)
        x0, y0 = (im.width - s) // 2, (im.height - s) // 2
        im = im.crop((x0, y0, x0 + s, y0 + s))
    im = im.resize((a.size * 2, a.size * 2), Image.LANCZOS)
    t = np.asarray(im).astype(np.float32)

    n = t.shape[0]
    shifted = np.roll(np.roll(t, n // 2, 0), n // 2, 1)
    u = np.abs(np.linspace(-1, 1, n))
    edge = np.clip(1 - np.maximum.outer(u, u), 0, 1)
    w = np.clip(edge * 3, 0, 1)  # full in the centre, fades only in the outer quarter
    t = t * w + shifted * (1 - w)

    # Removes slow variations (the render's lighting) and keeps the detail.
    small = Image.fromarray(t.astype(np.uint8)).resize((8, 8), Image.BILINEAR).resize((n, n), Image.BICUBIC)
    t = t - np.asarray(small).astype(np.float32)
    t = (t - t.mean()) / max(t.std(), 1e-3) * a.contrast
    if a.soft:
        k = a.soft * a.contrast
        t = k * np.tanh(t / k)
    t = t + 128
    out = Image.fromarray(np.clip(t, 0, 255).astype(np.uint8), 'L').resize((a.size, a.size), Image.LANCZOS)
    out.save(a.out, optimize=True)
    print(f'{a.out}  {a.size}x{a.size}')


if __name__ == '__main__':
    main()
