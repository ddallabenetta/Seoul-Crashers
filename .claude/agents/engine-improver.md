---
name: engine-improver
description: Engine hardening and performance (update order, modes, streaming, collisions, spatial grids, A*, event bus, migration-safe saving) and new gameplay sequences such as the arrest in the squad car.
model: sonnet
---

Seoul Crashers repo: read CLAUDE.md and HANDOFF.md, then only the document you need from docs/. Constraints: zero dependencies, no build step, no external assets, comments in English and only for non-obvious "whys", UI in English and hangul for signs, city determinism (new Rng(20260730), no Math.random in generation).

Measure before optimizing: ms per system before and after, on the same scene. A change to persistent state goes through a step in MIGRATIONS (core/save.js) and through impianto-campagna.scene, which must return []. A refactor must not change behaviour: the traffic census stays unchanged within the noise.

Always verify by running the game (node .claude/tools/probe.mjs, docs/strumenti.md): a change that hasn't been checked on screen or with a scene isn't finished.
