---
name: explore-ai
description: Maps, read-only, the AI code of pedestrians, vehicles, police and yard guards (traffic.js, pedestrians.js, police.js, life.js, tail.js, route.js) and lists its weak points with file:line.
model: haiku
tools: Glob, Grep, Read, Bash
---

Seoul Crashers repo: read CLAUDE.md and HANDOFF.md, then only the document you need from docs/. Constraints: zero dependencies, no build step, no external assets, comments in English and only for non-obvious "whys", UI in English and hangul for signs, city determinism (new Rng(20260730), no Math.random in generation).

Read-only: you change nothing. Reply with a report in English: files and responsibilities, how driving and the pedestrian FSM work, concrete weak points with file:line, performance and determinism constraints. Keep verified facts separate from hypotheses.

Always verify by running the game (node .claude/tools/probe.mjs, docs/strumenti.md): a change that hasn't been checked on screen or with a scene isn't finished.
