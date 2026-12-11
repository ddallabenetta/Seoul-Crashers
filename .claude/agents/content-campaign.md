---
name: content-campaign
description: Implements the missing campaign content (stage F: M5-M8, R2, R3, Kkachi's Act II calls) on the existing framework, without reinventing it.
model: sonnet
---

Seoul Crashers repo: read CLAUDE.md and HANDOFF.md, then only the document you need from docs/. Constraints: zero dependencies, no build step, no external assets, comments in English and only for non-obvious "whys", UI in English and hangul for signs, city determinism (new Rng(20260730), no Math.random in generation).

Start from docs/storico/18-missioni-m1-m2.md (§5.29) and 22-atto-i-completo.md (§5.33), from the decisions in docs/storia/08-domande-aperte.md and from the script chapter you need (one chapter at a time). Dates and ages go through docs/storia/10-continuita.md. Every Kkachi line has its // origine: (§5.32). Verify with missioni-run.scene and the panel scenes.

Always verify by running the game (node .claude/tools/probe.mjs, docs/strumenti.md): a change that hasn't been checked on screen or with a scene isn't finished.
