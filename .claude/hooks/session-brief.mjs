#!/usr/bin/env node
// SessionStart hook: puts at the top of the session the three things a new agent
// can't guess from the code — where the project's state lives, how to really verify
// a change (headless, not "by eye on the source"), and which mistakes keep
// recurring in this repo.
//
// Short on purpose: a long briefing gets ignored like noise.
import { execFileSync } from 'node:child_process';

function has(cmd, args) {
  try { execFileSync(cmd, args, { stdio: 'pipe' }); return true; } catch { return false; }
}

const tools = [];
tools.push(has('python3', ['--version']) ? 'python3 ok' : 'python3 MISSING (needed for the static server)');
let pw = false;
try {
  const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
  pw = has('node', ['-e', `require('${root.replace(/\\/g, '/')}/playwright')`]);
} catch { /* no npm: we say so below */ }
tools.push(pw ? 'playwright ok' : 'playwright MISSING (probe.mjs and sprite.mjs won\'t work)');

const brief = `Seoul Crashers — session briefing

- **HANDOFF.md is the index** (~130 lines): the project's state and a table of where things are.
  Read it before touching src/, then open **only** the document you need from docs/ —
  verification, architecture, pitfalls, parameters, backlog, tools, history. Don't load
  them all: they're ~2,400 lines. §N references resolve through the table in HANDOFF.md.
- Non-negotiable constraints: zero dependencies, no build step, no remote URLs at runtime (PNGs and mp3s
  versioned in assets/, always with the procedural version underneath as a fallback), comments in English
  and only where they explain a *why*. UI and in-game text in English, hangul for signs and place names.
- **Verify in the browser, not in the source.** Several bugs in this project were invisible
  in the code and obvious on screen:
    node .claude/tools/probe.mjs --seconds 5 --eval "game.city.stats" --shot /tmp/a.png
    node .claude/tools/sprite.mjs --expr "getHeroSprite(2,'aim')" --scale 8 --out /tmp/h.png
  The /seoul-verifica, /seoul-arma and /seoul-sprite skills explain when and how.
- Toolchain: ${tools.join(' · ')}`;

process.stdout.write(JSON.stringify({
  hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: brief },
  suppressOutput: true,
}));
