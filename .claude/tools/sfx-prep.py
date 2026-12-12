#!/usr/bin/env python3
"""Prepares a generated sound effect (ElevenLabs) for assets/audio/.

The audio twin of asset-cut.py: it takes the mp3 as it comes out of the generator
and brings it to the shape audio.js expects, so that no mix number in the code has
to compensate for one file being louder than another.

  loop   → mono, fixed effective level (rms 0.1 = -20 dBFS). With --flatten the
           volume is evened out over 150 ms windows: for sounds the generator
           can't keep steady (a tyre screech that breathes).
           With --start/--len a stretch is cut out and closed into a ring
           with a crossfade, for loops that came out with a gap.
  shot   → mono, leading silence removed, tail faded, peak at 0.9. With --len
           it's cut to that duration (automatic weapons: at 13 rounds per
           second a long tail becomes a wall) and --fade says how long it fades.

  python3 .claude/tools/sfx-prep.py loop  in.mp3 out.mp3 [--flatten] [--start S --len L]
  python3 .claude/tools/sfx-prep.py shot  in.mp3 out.mp3 [--len L --fade F]

Only ffmpeg (with libmp3lame) and numpy are needed.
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
    # circular convolution: the sound is a ring, its tail counts as its head
    pad = np.concatenate([x[-win:], x, x[:win]])
    e = np.sqrt(np.convolve(pad * pad, k, mode='same'))[win:-win]
    return np.maximum(e, 1e-5)


def ring(x, start, length, fade=0.12):
    """Cuts [start, start+length) out of the ring and closes it again with a crossfade."""
    n, f = int(length * SR), int(fade * SR)
    s = int(start * SR)
    seg = np.take(x, np.arange(s, s + n + f), mode='wrap')
    w = np.sin(np.linspace(0, np.pi / 2, f)) ** 2
    out = seg[:n].copy()
    # the tail beyond `n` overlaps the head: the last sample ends where the first begins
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
    print(f'{a.dst}: {len(x) / SR:.2f}s rms={np.sqrt((x * x).mean()):.3f} peak={np.abs(x).max():.2f}')


if __name__ == '__main__':
    sys.exit(main())
