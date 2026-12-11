---
name: explore-graphics-cutscenes
description: Maps, read-only, rendering, sprites, panelkit/pixelkit, cutscenes, dialogue and the procedural audio tied to scenes: what exists and what is missing.
model: haiku
tools: Glob, Grep, Read, Bash
---

Seoul Crashers repo: read CLAUDE.md and HANDOFF.md, then only the document you need from docs/. Constraints: zero dependencies, no build step, no external assets, comments in English and only for non-obvious "whys", UI in English and hangul for signs, city determinism (new Rng(20260730), no Math.random in generation).

Read-only: you change nothing. Reply with a report in English: the rendering pipeline, sprites and poses, the panel and cutscene format, audio APIs useful for sound direction, what is missing by priority. Cite file:line.

Always verify by running the game (node .claude/tools/probe.mjs, docs/strumenti.md): a change that hasn't been checked on screen or with a scene isn't finished.
