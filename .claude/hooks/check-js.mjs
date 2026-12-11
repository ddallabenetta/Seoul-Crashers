#!/usr/bin/env node
// PostToolUse hook on Write/Edit: two checks that cost 40 ms and save a whole
// browser round trip.
//
// 1. **Syntax.** The game has no build step: nobody notices a syntax error until the
//    page starts, and there it shows up as a "stuck loading screen", which is the
//    most expensive symptom to diagnose.
// 2. **Generation determinism.** Touching the files that generate the city can shift
//    the order in which the rng is consumed: the tested Seoul changes completely, and
//    the building/block counts no longer add up. It isn't an error — sometimes it's
//    intended — but you need to know *while* you do it, not three changes later.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Files whose changes can redraw the city (see CLAUDE.md, "Determinism").
const GEN_FILES = ['world/citygen.js', 'world/districts.js', 'world/roadgraph.js'];

let raw = '';
process.stdin.on('data', (c) => { raw += c; });
process.stdin.on('end', () => {
  let file = '';
  try {
    const input = JSON.parse(raw || '{}');
    file = input.tool_response?.filePath || input.tool_input?.file_path || '';
  } catch {
    process.exit(0); // unreadable payload: not a reason to block anyone
  }
  if (!file.endsWith('.js') && !file.endsWith('.mjs')) process.exit(0);

  try {
    // From stdin as a module, not `--check file`: without a package.json a `.js` is read
    // as a script, and the check misses errors only a module raises — a `const`
    // declared twice in the same method got through, and the game no longer started.
    const src = file.endsWith('.js') ? ['--check', '--input-type=module'] : ['--check', file];
    execFileSync(process.execPath, src, { stdio: 'pipe', input: file.endsWith('.js') ? readFileSync(file) : undefined });
  } catch (err) {
    const msg = (err.stderr || Buffer.from('')).toString().split('\n').slice(0, 12).join('\n');
    console.error(`Syntax error in ${file} — the game wouldn't start:\n${msg}`);
    process.exit(2); // block and send the message back to the model
  }

  const notes = [];
  if (GEN_FILES.some((g) => file.endsWith(g))) {
    notes.push(
      'You touched city generation: if you added, removed or moved a '
      + 'call to `rng.*`, the tested Seoul changes completely. Check with '
      + '`node .claude/tools/probe.mjs --eval "game.city.stats"` — expected '
      + 'buildings 418, props 1299, blocks 122, nodes 196, edges 279, doglegs 4, stairs 3 '
      + '(shops 114, venues 325, garages 7, turfs 6 have their own rng and don\'t follow the city).'
    );
  }
  if (file.endsWith('render/ground.js') || file.endsWith('world/citygen.js')) {
    notes.push('If you changed how the terrain is drawn, invalidate the tile cache: `game.scene.ground.tiles.clear()`.');
  }
  // `Math.random()` in generation would break the seed's determinism.
  if (GEN_FILES.some((g) => file.endsWith(g))) {
    try {
      const src = readFileSync(file, 'utf8');
      if (/Math\.random\(/.test(src)) {
        notes.push('Warning: `Math.random()` in a generation file. Generation only uses `rng` (the seed must always produce the same city).');
      }
    } catch { /* already reported elsewhere */ }
  }

  if (notes.length) {
    process.stdout.write(JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: notes.join('\n') },
      suppressOutput: true,
    }));
  }
  process.exit(0);
});
