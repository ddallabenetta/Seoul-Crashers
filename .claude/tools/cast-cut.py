#!/usr/bin/env python3
"""Cuts up the sheet of a panel character (graphics rework R2).

The sheet is a row of full figures on a white background, generated together so they
stay the same character. Out come:

  <id>.<pose>.png   the figure, **all at the same scale and with the feet at the bottom**:
                    the game draws them in a box as tall as the standing character,
                    so a seated one stays lower, as it should
  <id>.head-<mood>.png  the square head, from the standing figures with a `mood`

  python3 .claude/tools/cast-cut.py foglio.jpg --id jaemin \
      --poses stand,parla,ride,giu,seat,back --out assets/cast

The poses `stand`, `parla`, `ride`, `giu` are the same standing figure with four faces:
the first becomes `stand` and `head-fermo`, the others `stand-<mood>` and `head-<mood>`.
"""
import argparse
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

MOODS = {'stand': 'fermo', 'parla': 'parla', 'ride': 'ride', 'giu': 'giu'}


def mask_of(im, tol, holes=()):
    """The background is removed by flood-filling from the edge: the white inside the figures
    (a shirt) stays. `holes` are background points enclosed by something (between a stool's legs)."""
    w, h = im.size
    key = (255, 0, 255)
    work = im.copy()
    for p in holes:
        ImageDraw.floodfill(work, p, key, thresh=tol)
    for x in range(0, w, 16):
        for y in (0, h - 1):
            if work.getpixel((x, y)) != key and sum(work.getpixel((x, y))) > 3 * (255 - tol):
                ImageDraw.floodfill(work, (x, y), key, thresh=tol)
    for y in range(0, h, 16):
        for x in (0, w - 1):
            if work.getpixel((x, y)) != key and sum(work.getpixel((x, y))) > 3 * (255 - tol):
                ImageDraw.floodfill(work, (x, y), key, thresh=tol)
    # A large enclosed white in the bottom half is the background between a chair's legs,
    # not a shirt: it's removed by itself. Small ones are marked 254 so they aren't retried.
    import numpy as np
    for y in range(int(h * 0.55), h, 12):
        for x in range(0, w, 12):
            px = work.getpixel((x, y))
            if px == key or min(px) < 250:
                continue
            tmp = work.copy()
            ImageDraw.floodfill(tmp, (x, y), (0, 255, 0), thresh=tol)
            area = int(np.all(np.asarray(tmp) == (0, 255, 0), axis=2).sum())
            ImageDraw.floodfill(work, (x, y), key if area > 1500 else (254, 254, 254), thresh=tol)
    a = Image.new('L', im.size, 0)
    wp, ap = work.load(), a.load()
    for y in range(h):
        for x in range(w):
            if wp[x, y] != key:
                ap[x, y] = 255
    return a.filter(ImageFilter.MinFilter(3))


def columns(a, n, min_gap):
    w, h = a.size
    small = a.resize((w // 4, h // 4))
    sp = small.load()
    used = [any(sp[x, y] > 128 for y in range(small.height)) for x in range(small.width)]
    runs, start, gap = [], None, 0
    for x, u in enumerate(used + [False] * (min_gap + 1)):
        if u:
            if start is None:
                start = x
            gap = 0
            end = x
        elif start is not None:
            gap += 1
            if gap > min_gap:
                runs.append((start * 4, (end + 1) * 4))
                start = None
    runs = [r for r in runs if r[1] - r[0] > 40]
    # Two figures touching (the open arms of a hug): the widest run is split at the
    # emptiest column of its central half.
    while 0 < len(runs) < n:
        i = max(range(len(runs)), key=lambda j: runs[j][1] - runs[j][0])
        x0, x1 = runs[i][0] // 4, runs[i][1] // 4
        lo, hi = x0 + (x1 - x0) * 3 // 10, x0 + (x1 - x0) * 7 // 10
        cut = min(range(lo, hi), key=lambda x: sum(sp[x, y] > 128 for y in range(small.height)))
        runs[i:i + 1] = [(x0 * 4, cut * 4), (cut * 4, x1 * 4)]
    if len(runs) != n:
        sys.exit(f'found {len(runs)} figures instead of {n}: try --gap')
    return runs


def save(img, path):
    # Flat comic colours: a 256-colour palette weighs a sixth and can't be told apart.
    img.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(path, optimize=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('sheet')
    ap.add_argument('--id', required=True)
    ap.add_argument('--poses', required=True)
    ap.add_argument('--height', type=int, default=480, help='height of the standing figure, px')
    ap.add_argument('--head', type=float, default=0.2, help='side of the head as a fraction of the standing figure')
    ap.add_argument('--tol', type=int, default=40)
    ap.add_argument('--gap', type=int, default=6)
    ap.add_argument('--holes', default='', help='x,y;x,y in sheet px: enclosed background to remove')
    ap.add_argument('--out', required=True)
    o = ap.parse_args()
    holes = [tuple(int(v) for v in h.split(',')) for h in o.holes.split(';') if h]
    poses = o.poses.split(',')
    im = Image.open(o.sheet).convert('RGB')
    a = mask_of(im, o.tol, holes)
    # Under the removed background there's ink: the soft edge fades into black, not white.
    rgb = Image.composite(im, Image.new('RGB', im.size, (10, 10, 12)), a)
    a = a.filter(ImageFilter.GaussianBlur(0.8))
    boxes = []
    for x0, x1 in columns(a, len(poses), o.gap):
        bb = a.crop((x0, 0, x1, a.height)).point(lambda v: 255 if v > 8 else 0).getbbox()
        boxes.append((x0 + bb[0], bb[1], x0 + bb[2], bb[3]))
    base = max(b[3] for b in boxes)
    stand_h = max(base - b[1] for p, b in zip(poses, boxes) if p in MOODS)
    k = o.height / stand_h
    os.makedirs(o.out, exist_ok=True)
    rgba = rgb.convert('RGBA')
    rgba.putalpha(a)
    for pose, (x0, y0, x1, y1) in zip(poses, boxes):
        # A box as tall as the standing character, feet at the bottom.
        fig = rgba.crop((x0, base - stand_h, x1, base))
        # Where two figures touched, a scrap of the neighbour remains on the edge: only
        # the widest band of filled columns is kept.
        fa = fig.getchannel('A').load()
        cols = [any(fa[x, y] > 128 for y in range(0, fig.height, 2)) for x in range(fig.width)]
        best, cur = (0, 0), None
        for x, c in enumerate(cols + [False]):
            if c and cur is None:
                cur = x
            elif not c and cur is not None:
                if x - cur > best[1] - best[0]:
                    best = (cur, x)
                cur = None
        fig = fig.crop((best[0], 0, best[1], fig.height))
        fig = fig.resize((max(1, round(fig.width * k)), o.height), Image.LANCZOS)
        name = 'stand' if pose == 'stand' else (f'stand-{MOODS[pose]}' if pose in MOODS else pose)
        save(fig, os.path.join(o.out, f'{o.id}.{name}.png'))
        if pose in MOODS:
            # The head: a square from the top of the hair, centred on the topmost row.
            side = round(stand_h * o.head)
            top_row = a.crop((x0, y0, x1, y0 + side // 3)).point(lambda v: 255 if v > 128 else 0).getbbox()
            cx = x0 + (top_row[0] + top_row[2]) / 2
            hb = (round(cx - side / 2), y0 - side // 12, round(cx + side / 2), y0 - side // 12 + side)
            head = rgba.crop(hb).resize((256, 256), Image.LANCZOS)
            save(head, os.path.join(o.out, f'{o.id}.head-{MOODS[pose]}.png'))
        print(o.id, name, fig.size)


if __name__ == '__main__':
    main()
