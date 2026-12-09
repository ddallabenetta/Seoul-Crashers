#!/usr/bin/env python3
"""Rende ripetibile una texture generata e la porta a mappa di dettaglio per il terreno.

Il terreno del gioco ha già i suoi colori (distretti, giorno-notte, bagnato): la texture
non li sostituisce, ci si fonde sopra in `overlay`. Per questo esce in scala di grigi con
la media a 128 — il grigio medio in overlay non cambia niente, il più chiaro schiarisce e
il più scuro scurisce — e con il contrasto fissato da `--contrast`.

I modelli giurano "seamless" e non lo è mai: il bordo si cuce sovrapponendo la texture a
sé stessa spostata di mezzo lato, con una maschera che vale 1 al centro e 0 sui bordi.

  python3 .claude/tools/asset-tile.py asfalto.jpg --size 256 --contrast 38 --out assets/terreno/asfalto.png
"""
import argparse
import sys

try:
    import numpy as np
    from PIL import Image
except ImportError:
    sys.exit('servono Pillow e numpy: è uno strumento, la pagina non lo carica')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('--size', type=int, default=256)
    ap.add_argument('--contrast', type=float, default=36, help='deviazione standard finale sui 0-255')
    ap.add_argument('--crop', type=float, default=0.9, help='quota centrale tenuta, i bordi generati sono i peggiori')
    ap.add_argument('--box', help='x0,y0,x1,y1 in frazioni: ritaglia lì invece che al centro. '
                    'Per le texture a griglia (lastre, piastrelle) si prende l\'interno di un modulo, '
                    'e i giunti li disegna il codice: cuciti, verrebbero doppi')
    ap.add_argument('--soft', type=float, default=0,
                    help='comprime i picchi (crepe, chiazze) oltre N volte il contrasto: '
                         'abbassa i dettagli più scuri senza spegnere la grana')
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
    w = np.clip(edge * 3, 0, 1)  # piena nel centro, sfuma solo nel quarto esterno
    t = t * w + shifted * (1 - w)

    # Toglie le variazioni lente (la luce del render) e tiene il dettaglio.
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
