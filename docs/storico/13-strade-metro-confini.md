# Clear roads, a living metro and refined borders

> §5.24 of the project. Refines §5.23; general index and cross-reference map:
> [HANDOFF.md](../../HANDOFF.md).

### 5.24 — Visible geometry becomes gameplay geometry

The first physical metro used non-solid entrances and validated them around the centre of the road:
a totem could therefore cover a lane while counting as far from the axis. Some procedural volumes and
pieces of street furniture also spilled onto the tarmac. `roadclearance.js` introduces a single
rectangle-versus-carriageway test based on width and active segments; the generators use it at the
source and `regions.reindex` stays the common safety net. Every exit is now an 86×58 volume oriented to
the street front, indexed in `solidGrid`, kept apart from the other exits and paired with an arrival
point that is dry, clear and off the road.

The 1080×720 station is no longer empty: ten passengers follow deterministic paths between the
concourse, the ticket gates and the platform, while a shopkeeper stays at the kiosk. The kiosk is solid
and sells 김밥 and coffee for ₩2,500, restoring 22 HP and stamina. On the way out you return to the
clear point you came in from, not to the centre of the staircase, which is now solid.

The playable edge is now a shared responsibility. Four 64 px wide colliders stop the player,
pedestrians and vehicles from leaving the map; the renderer carries on off-field with sea or vegetation,
adds a green strip and guardrails on land edges, and builds a shoreline, rocks and foam on the regional
coasts. The map replaces the old black frame with a double geographic border and orientation ticks.

With the current seeds, after the common validation, Seoul has 842 buildings, 1,987 props, 234 blocks,
240 shops/658 businesses and a 306/479 graph; Busan 741 buildings, 1,456 props, 150 blocks, 140
shops/320 businesses and 177/300; Jeju 377 buildings, 1,376 props, 226 blocks, 129 shops/230
businesses and 294/425. The volumes removed were only procedural ones or intrusive furniture:
landmarks, shops and networks remain intact.

Final check: syntax and `git diff --check`; five seeds each for the standalone generators; connected
graphs; deterministic generation; zero ordinary buildings and zero solid props on the carriageway; 30/30
solid entrances off the road; 30/30 arrivals dry, clear and off the road; four edge colliders per
region. In the browser we tried entrances in Seoul, Busan and Jeju, buying at the kiosk, passenger
movement, Seoul's land edge, Jeju's east coast and the new map border, with no console errors.
