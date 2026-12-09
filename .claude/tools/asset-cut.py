#!/usr/bin/env python3
"""Ritaglia gli sprite da un foglio generato fuori dal gioco (Picsart) e li porta
alla misura dello sprite procedurale che sostituiscono.

Il foglio arriva su fondo bianco pieno con i soggetti in fila: il fondo si toglie
riempiendo dal bordo (i contorni a inchiostro chiudono la sagoma, quindi il bianco
dentro un parabrezza resta), i soggetti si separano sulle colonne vuote.

  python3 .claude/tools/asset-cut.py foglio.jpg --names sedan,taxi,police,scooter \
      --rotate 270 --size 78x32,78x32,82x34,44x17 --scale 4 --out assets/veicoli

`--rotate` porta il muso verso +x (il gioco disegna tutto con il davanti a est).
`--size` è la misura logica dello sprite: il PNG esce a `--scale` volte tanto e il
gioco lo riduce nel suo canvas, che è più nitido che ingrandire.
`--fit stretch` deforma fino al riquadro (la scatola di collisione è quella),
`--fit contain` tiene le proporzioni.
"""
import argparse
import os
import sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit('serve Pillow (python3 -m pip install pillow): è uno strumento, la pagina non lo carica')

KEY = (255, 0, 255)


def strip_background(img, tol):
    rgb = img.convert('RGB')
    w, h = rgb.size
    # Riempie da una cornice di semi, non dai soli angoli: un soggetto che tocca
    # un angolo lascerebbe il resto del fondo isolato.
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
    ap.add_argument('--size', required=True, help='WxH logici, uno per nome o uno per tutti')
    ap.add_argument('--rotate', type=int, default=0, help='gradi antiorari')
    ap.add_argument('--scale', type=int, default=4)
    ap.add_argument('--fit', choices=['stretch', 'contain'], default='stretch')
    ap.add_argument('--tol', type=int, default=48)
    ap.add_argument('--gap', type=int, default=12)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    names = a.names.split(',')
    sizes = [tuple(int(v) for v in s.split('x')) for s in a.size.split(',')]
    if len(sizes) == 1:
        sizes *= len(names)
    parts = split_columns(strip_background(Image.open(a.sheet), a.tol), a.gap)
    if len(parts) != len(names):
        sys.exit(f'trovati {len(parts)} soggetti, attesi {len(names)}: alza --gap o controlla il fondo')
    os.makedirs(a.out, exist_ok=True)
    for name, (w, h), part in zip(names, sizes, parts):
        if a.rotate:
            part = part.rotate(a.rotate, expand=True, resample=Image.BICUBIC)
            part = part.crop(part.getbbox())
        W, H = w * a.scale, h * a.scale
        if a.fit == 'stretch':
            res = part.resize((W, H), Image.LANCZOS)
        else:
            k = min(W / part.width, H / part.height)
            sub = part.resize((max(1, round(part.width * k)), max(1, round(part.height * k))), Image.LANCZOS)
            res = Image.new('RGBA', (W, H))
            res.paste(sub, ((W - sub.width) // 2, (H - sub.height) // 2))
        path = os.path.join(a.out, f'{name}.png')
        res.save(path, optimize=True)
        print(f'{path}  {W}x{H}  (sorgente {part.width}x{part.height})')


if __name__ == '__main__':
    main()
