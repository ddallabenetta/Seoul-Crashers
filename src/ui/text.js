// Multi-line text.
//
// Until the panels the game had never needed it: HUD, menus and price lists
// write one line at a time and shorten it with an ellipsis when it doesn't fit
// (`shopmenu.js`). Panels are **text only**, and the decision taken with
// the user says that if a line doesn't fit the line gets cut, **the font size
// is not reduced** — that is: fixed size, automatic wrapping, and whoever writes
// the script sees at once when they have overdone it.
//
// Wrapping is greedy on spaces, with a way out for a single piece wider
// than the column (an address, a number plate, a hangul word without spaces): that
// one is broken by character, because a line spilling out of the panel is worse than a
// broken word.

/**
 * The lines `text` splits into within `maxW`. Line breaks written by hand in the
 * script are respected: in panel text they separate the lines, and joining them
 * would be a directing mistake, not a layout one.
 */
export function wrapLines(ctx, text, maxW) {
  maxW = Math.max(1, maxW);
  const out = [];
  for (const para of String(text).split('\n')) {
    if (!para) { out.push(''); continue; }
    let line = '';
    for (const word of para.split(' ')) {
      const probe = line ? `${line} ${word}` : word;
      if (ctx.measureText(probe).width <= maxW) { line = probe; continue; }
      if (line) { out.push(line); line = ''; }
      // The word on its own overflows the column: break it by character.
      if (ctx.measureText(word).width > maxW) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxW && chunk) { out.push(chunk); chunk = ''; }
          chunk += ch;
        }
        line = chunk;
      } else {
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

/**
 * Writes a paragraph and returns **how tall it is**: whoever lays out a panel
 * places the next line without having to redo the sums by hand.
 * `y` is the baseline of the first line.
 */
export function drawParagraph(ctx, text, x, y, maxW, opts = {}) {
  maxW = Math.max(1, maxW);
  const { lineHeight = 20, align = 'left', maxLines = 0 } = opts;
  let lines = wrapLines(ctx, text, maxW);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = ellipsize(ctx, `${lines[maxLines - 1]}…`, maxW);
  }
  const prev = ctx.textAlign;
  ctx.textAlign = align;
  const ax = align === 'center' ? x + maxW / 2 : align === 'right' ? x + maxW : x;
  lines.forEach((l, i) => ctx.fillText(l, ax, y + i * lineHeight));
  ctx.textAlign = prev;
  return lines.length * lineHeight;
}

/** How tall it would be, without drawing: used to centre a block. */
export function measureParagraph(ctx, text, maxW, lineHeight = 20) {
  return wrapLines(ctx, text, Math.max(1, maxW)).length * lineHeight;
}

/** A single line shortened with an ellipsis. */
export function ellipsize(ctx, text, maxW) {
  maxW = Math.max(1, maxW);
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}
