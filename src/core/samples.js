// Campioni sonori (rework audio). Stessa regola dei PNG del rework grafico: sono
// un'aggiunta al procedurale, non un ricambio. Un nome senza file, un file che non
// arriva o `?procedurale` nell'indirizzo lasciano `get` a `null`, e `audio.js`
// torna agli oscillatori di prima: il gioco non resta mai muto a metà rework.
import { SOUNDS } from '../../assets/audio/manifest.js';

export class SampleBank {
  constructor() {
    this.buffers = new Map();   // nome → AudioBuffer
    this.failed = [];
    this.disabled = new URLSearchParams(globalThis.location?.search || '').has('procedurale');
    this.loading = null;
  }

  /**
   * Scarica e decodifica tutto il manifesto. Parte quando il contesto esiste (al
   * primo gesto) e non blocca niente: un suono arrivato tardi viene usato dal
   * frame dopo, perché ogni letto chiede `get` a ogni giro.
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
        console.warn(`suono mancante: ${entry.src}`);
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
