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
`--fit contain` tiene le proporzioni; `--stretch-max 1.2` (con contain) concede fino
al 20% di deformazione prima di lasciare margine: i modelli disegnano le auto più tozze
del gioco, e un'auto corta quanto tre quarti della sua scatola si vede a ogni urto.

`--walk` è per i cicli di camminata (pedoni, protagonista): tutti i frame del foglio
escono alla **stessa scala** e con le **spalle** (la colonna più alta della sagoma, una
volta girata verso +x) nello stesso punto, al centro. Con il ritaglio normale il frame
col passo lungo, più grande, uscirebbe rimpicciolito e il personaggio pulserebbe.

`--paint` separa la vernice: il foglio va generato con la carrozzeria verde lime, e
accanto a `nome.png` esce `nome.paint.png`, la sola vernice in scala di grigi, che il
gioco moltiplica per il colore della carrozzeria. Il verde è la chiave perché nessun
veicolo ha altre parti verdi; i riflessi bianchi restano fuori dalla maschera e quindi
restano bianchi su qualsiasi colore.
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


def split_paint(img):
    import numpy as np
    a = np.asarray(img.convert('RGBA')).astype(np.float32)
    r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    # Vernice = il verde è il canale dominante e il pixel ha colore. Il JPEG sporca
    # di verde anche i bordi a inchiostro: lì la saturazione regge ma il valore è
    # basso, ed è giusto che il nero resti nero (il grigio scuro tinto resta scuro).
    green = (g >= mx - 1) & (g - np.maximum(r, b) > 6)
    mask = np.where(green, np.clip((sat - 0.12) / 0.18, 0, 1), 0) * (al / 255)
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    sel = lum[mask > 0.8]
    ref = np.percentile(sel, 85) if sel.size else 200
    # La vernice tinta è colore × grigio: il tono pieno deve stare vicino al bianco,
    # o ogni colore uscirebbe più scuro di quello chiesto.
    grey = np.clip(lum * (240 / max(ref, 1)), 0, 255)
    # Nella base il verde sparisce del tutto anche dove la maschera è parziale: un
    # alone verde attorno a un'auto rossa si vede più di un bordo grigio.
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
    """Soggetti come macchie separate, dall'alto in basso: per i fogli dove gli oggetti
    si sovrappongono sia in riga sia in colonna (armi di lunghezze diverse in pila)."""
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
    ap.add_argument('--size', required=True, help='WxH logici, uno per nome o uno per tutti')
    ap.add_argument('--rotate', type=int, default=0, help='gradi antiorari')
    ap.add_argument('--scale', type=int, default=4)
    ap.add_argument('--fit', choices=['stretch', 'contain'], default='stretch')
    ap.add_argument('--tol', type=int, default=48)
    ap.add_argument('--gap', type=int, default=12)
    ap.add_argument('--stretch-max', type=float, default=1.0)
    ap.add_argument('--paint', action='store_true')
    ap.add_argument('--rows', action='store_true', help='soggetti uno sopra l\'altro invece che in fila')
    ap.add_argument('--blobs', action='store_true', help='soggetti come macchie separate, dall\'alto in basso')
    ap.add_argument('--walk', action='store_true', help='frame di un ciclo: scala unica, spalle al centro')
    ap.add_argument('--shoulders', type=float, help='con --walk: larghezza delle spalle in px logici, uguale fra fogli diversi')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    names = a.names.split(',')
    sizes = [tuple(int(v) for v in s.split('x')) for s in a.size.split(',')]
    if len(sizes) == 1:
        sizes *= len(names)
    split = split_blobs if a.blobs else split_rows if a.rows else split_columns
    parts = split(strip_background(Image.open(a.sheet), a.tol), a.gap)
    if len(parts) != len(names):
        sys.exit(f'trovati {len(parts)} soggetti, attesi {len(names)}: alza --gap o controlla il fondo')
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
            # Il lato corto del riquadro comanda; l'altro può allungarsi fino a stretch_max.
            sx = min(kx, k * a.stretch_max)
            sy = min(ky, k * a.stretch_max)
            sub = part.resize((max(1, round(part.width * sx)), max(1, round(part.height * sy))), Image.LANCZOS)
            res = Image.new('RGBA', (W, H))
            res.paste(sub, ((W - sub.width) // 2, (H - sub.height) // 2))
        save(res, name, a, f'(sorgente {part.width}x{part.height}, rapporto {part.width / part.height:.2f})')


def save(res, name, a, note=''):
    path = os.path.join(a.out, f'{name}.png')
    if a.paint:
        res, paint = split_paint(res)
        paint.save(os.path.join(a.out, f'{name}.paint.png'), optimize=True)
    res.save(path, optimize=True)
    print(f'{path}  {res.width}x{res.height}  {note}')


def shoulders(part):
    """Colonna delle spalle e centro della sagoma su quella colonna."""
    import numpy as np
    al = np.asarray(part.getchannel('A')) > 16
    cols = al.sum(axis=0).astype(float)
    # Media mobile: una mano che sporge non deve vincere sulle spalle.
    k = max(3, part.width // 12)
    smooth = np.convolve(cols, np.ones(k) / k, mode='same')
    sx = int(smooth.argmax())
    ys = np.nonzero(al[:, sx])[0]
    return sx, (ys.min() + ys.max()) / 2, ys.max() - ys.min()


def walk(parts, names, sizes, a):
    W, H = sizes[0][0] * a.scale, sizes[0][1] * a.scale
    anchors = [shoulders(p) for p in parts]
    # La scala più piccola fra quelle che fanno stare ogni frame nel riquadro con le
    # spalle al centro: il passo lungo comanda, gli altri frame ci stanno larghi.
    if a.shoulders:
        # Pose diverse dello stesso personaggio vengono da fogli diversi, ognuno alla sua
        # scala: si allineano sulla mediana delle spalle, che non cambiano col passo.
        # Quel che esce dal riquadro (un piede in falcata) viene tagliato.
        spans = sorted(span for _, _, span in anchors)
        k = a.shoulders * a.scale / spans[len(spans) // 2]
    else:
        k = min(min((W / 2) / max(sx, p.width - sx), (H / 2) / max(cy, p.height - cy))
                for p, (sx, cy, _) in zip(parts, anchors))
    for name, part, (sx, cy, _) in zip(names, parts, anchors):
        sub = part.resize((max(1, round(part.width * k)), max(1, round(part.height * k))), Image.LANCZOS)
        res = Image.new('RGBA', (W, H))
        res.paste(sub, (round(W / 2 - sx * k), round(H / 2 - cy * k)), sub)
        save(res, name, a, f'(scala {k:.3f}, spalle a {sx}/{part.width})')


if __name__ == '__main__':
    main()
