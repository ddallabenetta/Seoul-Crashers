// Sound samples (audio rework). Same rule as the PNGs of the graphics rework: they're
// an addition to the procedural sounds, not a replacement. A name without a file, a file that doesn't
// arrive or `?procedurale` in the address leave `get` at `null`, and `audio.js`
// goes back to the old oscillators: the game is never left silent halfway through the rework.
import { SOUNDS } from '../../assets/audio/manifest.js';

export class SampleBank {
  constructor() {
    this.buffers = new Map();   // name → AudioBuffer
    this.failed = [];
    this.disabled = new URLSearchParams(globalThis.location?.search || '').has('procedurale');
    this.loading = null;
  }

  /**
   * Downloads and decodes the whole manifest. It starts when the context exists (at the
   * first gesture) and blocks nothing: a sound that arrives late is used from the
   * next frame, because every bed calls `get` on every pass.
   */
  load(ctx) {
    if (this.disabled || this.loading) return this.loading;
    const one = async ([name, entry]) => {
      try {
        const url = new URL(`../../assets/audio/${entry.src}`, import.meta.url).href;
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        const buf = await ctx.decodeAudioData(await res.arrayBuffer());
        this.buffers.set(name, buf);
      } catch {
        this.failed.push(name);
        console.warn(`missing sound: ${entry.src}`);
      }
    };
    this.loading = Promise.all(Object.entries(SOUNDS).map(one));
    return this.loading;
  }

  get(name) {
    return this.buffers.get(name) || null;
  }

  get stats() {
    return { disabled: this.disabled, caricati: this.buffers.size, mancanti: this.failed };
  }
}
