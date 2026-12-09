#!/usr/bin/env python3
"""Prepara un effetto sonoro generato (ElevenLabs) per assets/audio/.

Il gemello di asset-cut.py per l'audio: prende l'mp3 così come esce dal generatore
e lo porta alla forma che audio.js si aspetta, così che nessun numero di mix nel
codice debba compensare un file più forte di un altro.

  loop   → mono, livello efficace fisso (rms 0.1 = -20 dBFS). Con --flatten il
           volume viene spianato su finestre di 150 ms: serve ai suoni che il
           generatore non sa tenere costanti (una sgommata che respira).
           Con --start/--len si ritaglia un tratto e lo si richiude ad anello
           con una dissolvenza incrociata, per i loop venuti con un buco.
  shot   → mono, silenzio in testa tolto, coda sfumata, picco a 0.9. Con --len
           si taglia a quella durata (le armi automatiche: a 13 colpi al
           secondo una coda lunga diventa un muro) e --fade dice quanto sfuma.

  python3 .claude/tools/sfx-prep.py loop  in.mp3 out.mp3 [--flatten] [--start S --len L]
  python3 .claude/tools/sfx-prep.py shot  in.mp3 out.mp3 [--len L --fade F]

Serve solo ffmpeg (con libmp3lame) e numpy.
"""
import argparse, subprocess, sys
import numpy as np

SR = 44100


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def save(x, path):
    pcm = np.clip(x, -1, 1).astype(np.float32).tobytes()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libmp3lame', '-b:a', '96k', path], input=pcm, check=True)


def envelope(x, win):
    k = np.ones(win) / win
    # convoluzione circolare: il suono è un anello, la sua coda vale come testa
    pad = np.concatenate([x[-win:], x, x[:win]])
    e = np.sqrt(np.convolve(pad * pad, k, mode='same'))[win:-win]
    return np.maximum(e, 1e-5)


def ring(x, start, length, fade=0.12):
    """Ritaglia [start, start+length) dall'anello e lo richiude con una dissolvenza."""
    n, f = int(length * SR), int(fade * SR)
    s = int(start * SR)
    seg = np.take(x, np.arange(s, s + n + f), mode='wrap')
    w = np.sin(np.linspace(0, np.pi / 2, f)) ** 2
    out = seg[:n].copy()
    # la coda oltre `n` si sovrappone alla testa: l'ultimo campione finisce dove inizia il primo
    out[:f] = out[:f] * w + seg[n:n + f] * (1 - w)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('mode', choices=['loop', 'shot'])
    ap.add_argument('src')
    ap.add_argument('dst')
    ap.add_argument('--flatten', action='store_true')
    ap.add_argument('--start', type=float)
    ap.add_argument('--len', type=float)
    ap.add_argument('--rms', type=float, default=0.1)
    ap.add_argument('--fade', type=float)
    a = ap.parse_args()
    x = load(a.src)
    if a.mode == 'loop':
        if a.start is not None:
            x = ring(x, a.start, a.len)
        if a.flatten:
            e = envelope(x, int(0.15 * SR))
            x = x / e * np.median(e)
        x = x - x.mean()
        x *= a.rms / np.sqrt((x * x).mean())
        pk = np.abs(x).max()
        if pk > 0.98:
            x *= 0.98 / pk
    else:
        on = np.nonzero(np.abs(x) > 0.004)[0]
        if len(on):
            x = x[max(0, on[0] - 32):]
        e = envelope(x, 1024)
        tail = np.nonzero(e > e.max() * 0.002)[0]
        end = min(len(x), tail[-1] + 1024) if len(tail) else len(x)
        x = x[:end]
        if a.len:
            x = x[:int(a.len * SR)]
        f = min(len(x) // 4, int((a.fade or 0.04) * SR))
        x[-f:] *= np.linspace(1, 0, f)
        x *= 0.9 / np.abs(x).max()
    save(x, a.dst)
    print(f'{a.dst}: {len(x) / SR:.2f}s rms={np.sqrt((x * x).mean()):.3f} picco={np.abs(x).max():.2f}')


if __name__ == '__main__':
    sys.exit(main())
