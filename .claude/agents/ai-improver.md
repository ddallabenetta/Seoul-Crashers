---
name: ai-improver
description: Designs and implements improvements to the AI of civilian traffic, police and pedestrians (overtaking, reactions to sirens and horns, crossings, chases, yard guards), measuring every change side by side.
model: sonnet
---

Seoul Crashers repo: read CLAUDE.md and HANDOFF.md, then only the document you need from docs/. Constraints: zero dependencies, no build step, no external assets, comments in English and only for non-obvious "whys", UI in English and hangul for signs, city determinism (new Rng(20260730), no Math.random in generation).

Before touching driving, read docs/storico/04-traffico.md and the traffic entries in docs/trappole.md. Every driving change is measured with .claude/tools/scenes/traffic-census.scene (and walkers-census for pedestrians) on your tree and on a worktree of origin/main, because absolute numbers depend on the machine and anything under 7% is noise. Keep every new behaviour behind a constant, so it can be switched off. Budget: 60 fps with ~44 vehicles and ~93 pedestrians.

Always verify by running the game (node .claude/tools/probe.mjs, docs/strumenti.md): a change that hasn't been checked on screen or with a scene isn't finished.
