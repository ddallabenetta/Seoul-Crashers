# Pitfalls already paid for

> §4 and §4bis of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

## 4. Pitfalls already paid for — do not reintroduce them

Each of these cost a session of diagnosis. They are all fixed; the comment in the code
explains the why in the right place.

| Symptom | Cause | Where |
| --- | --- | --- |
| The car accelerates extremely slowly (22 km/h after 3 s) | `speed` was reprojected from the velocity vector every frame: the grip lag was subtracted at every step | `vehicle.js`, `v._hit` guard |
| Cars piled up and spun at random at junctions | constant elastic bounce + high torque, summed over 9 pairs of circles | `applyImpact` (restitution as a function of the impact), resolving only the most interpenetrated pair |
| Half the traffic stopped with the throttle floored and "clear" | on changing edge `ai.s` wasn't reprojected: the waypoint ended up off the road and the car got stuck, and the recovery branch skipped car-following and anti-gridlock | `traffic.driveAI`, `projectS()` |
| Traffic that gradually freezes | junctions without lights had no right-of-way rules | `roadgraph` `claimAxis/claimT` + booking in `driveAI` |
| Cars that cut the corner and end up in the wall | cornering speed too high | `driveAI`, target 64 and look-ahead 175 px |
| Street furniture in the middle of the carriageway | `decorateBlockEdges` placed the props *outside* the block: the pavement is the **inner** band | `citygen.decorateBlockEdges` |
| Parked cars trapped | the perimeter yards were closed on four sides | alleys in `fillUrbanArea` + `collectParkingSpots` only accepts reachable areas |
| No visible signs | sizes calculated in texture space (anisotropic 64×160) instead of world pixels | `scene.drawBuilding`, sign block |
| Street lamp distorted into a stick | the sprite was stretched along the projection vector, lamp included | `scene.drawProp`, pole drawn by hand |
| Pedestrians run over in droves | they walked 10 px from the kerb and crossed without looking | `sidewalkPoint` (0.78 × SIDEWALK) + `crossingIsSafe` |
| Traffic that only appears far away | spawning on a circular ring over edges chosen at random across the whole city | `graph.edgesNear` + `outsideView` |
| One block = one single big box | the district's "textbook" lots (62–130 px) fit only once in a 130 px block | `fillUrbanArea`, helper `lot(span)` that scales lots to the block |
| Cars stopped at the lights rolling backwards | slope gravity applied even when stationary and without throttle | `updateVehicle`, guard `speed > 3 \|\| throttle` |
| Dead ends everywhere after the superblocks | a stretch ending where the cross street was removed: the AI makes U-turns there | `citygen.trimDeadEnds` + riverside roads promoted to arterials |
| Hillshade invisible on the tarmac | `soft-light` doesn't bite on very dark colours (#34373d) | `ground.drawRelief` uses `overlay`; the map, which is light, uses `soft-light` |
| Changes that "do nothing" | the browser's heuristic cache on ES modules (see §1) | change origin: `127.0.0.1` instead of `localhost` |
| Armed thug who never fires and advances in slow motion | he kept his firing distance even **without** a line of fire: he stood there aiming at a wall | `pedestrians` case `hostile`, `los` calculated every frame: without LOS he runs to close in |
| A sharp mouse tap doesn't fire automatic weapons | `mouse.down` is already back to false if click and release fall in the same frame | `player`, firing checks `mouse.pressed \|\| (auto && mouse.down)` |
| Four shots fired in the street never make a star | below the first star heat drained at 3/s: each shot evaporated before the next | `wanted.update`, decay at 0.6/s |
| Squad cars piling up until the game struggles | after unloading, the squad car stayed "alive" but didn't count as a unit in the chase, and another was born at every unloading | `police.reinforce`: cap on the **total**, not just active squad cars; `addCop` has its own |
| An empty squad car rams you | after `deployCrew` the car kept running its AI | `police.driveCar`, early exit on `v.deployed` |
| Invisible walls where a roadblock used to be | `SpatialGrid` had no removal: barriers stayed in the grid for ever | `SpatialGrid.removeRect` + `police.removeBlock` |
| Spikes never appeared in a chase | they were laid only after *all* the planned roadblocks were placed, and one every 7 s | `police.manageObstacles`, roadblocks and spikes alternate |
| The protagonist looks like a generic helmet | big head centred over an ellipse: from above only a dark dome was left | `getHeroSprite`: trapezoidal torso with broad shoulders, small head shifted forward, red stripe down the back |
| Police headlights blind you in broad daylight | `lightsOn = true` fixed on squad cars | `police.spawnCar`, `lightsOn = game.isNight` as for traffic |
| The weapon bar's icons look like empty boxes | weapons are drawn almost black (`#1a1c20`) on a dark panel | `getWeaponIcon` lightens them with `source-atop`, which tints the pixels already drawn and keeps the silhouette |
| The weapon bar ends up under the “E — get in…” hint | the hint is anchored at `h-62` | bar at `h - CH - 76` in `hud.drawWeaponBar` |
| **In a scripted test** the shot never hits | on foot `player.angle` is rewritten every frame towards the cursor: setting it is pointless | you aim by moving `game.input.mouse.x/y` (see §9) |
| **In a scripted test** the aim points elsewhere after a teleport | the camera arrives damped, so the world→screen conversion from an instant earlier no longer holds | `game.camera.snapTo(...)` and a tenth of a second's wait before aiming |
| **In a scripted test** a target that has just been teleported is immune | `pedGrid`/`vehicleGrid` are rebuilt every frame: the query still looks for it where it was | wait one frame after moving it |
| On the upper floors the businesses were empty rooms | the two stairwells take up the whole back wall: kitchen, fridges and racks were discarded one by one | `buildFloor` calculates `f.band` (free back wall) and `f.body` (room below the landings), and the floor plans only use those |
| `E` on a shop's threshold stole the car parked behind | two systems read the same key edge in the same frame | `shops.update` runs **before** `player.update` and publishes `shops.near`; the player skips getting into a car if it's set |
| The first item on the price list was bought by itself | `E` opens the panel and `E` buys: the key edge was still live | `ShopMenu.cooldown = 0.25` on opening |
| A grenade thrown indoors stayed hanging in mid-air | `projectiles.update` was in the branch skipped when inside | explosives always run; what changes is the `game.area()` they bounce on |
| The interior looked like a land-registry plan, tiny in the middle of the screen | zoom 1.12 and the camera following, as in the street | `roomZoom` (fit to the floor) + camera on the room's centre |
| “NaN rounds included” on the bat for sale | melee weapons have no `pickup` | `weaponItem` checks `spec.infinite` before multiplying |
| An aircraft in flight gets knocked down by nothing | `vehicleGrid` is flat: the first saloon passing *underneath* hits it full on | `resolveVehicleCollisions`, `if (o === v \|\| airborne(o)) continue` |
| The parked plane won't take off, and breaks | it was parked nose towards the tanks instead of towards the taxiway | `airSpots`, `angle: horiz ? -PI/2 : PI`; tower and tanks moved off the apron |
| The moored boat doesn't move for two seconds | nose towards land: `resolveMarine` pushes it back until it turns | `boatSpots`, `angle: Math.PI` (out to sea) |
| A row of trees in the middle of the sea | the Han River Park strips were born on every span, even west of the coast | `generateCity`, `if (x < city.quayX) continue` |
| A boat going up the coast hits nothing | the Han's embankment walls started at x=0 and continued over the water | embankments cut at `city.quayX`: at the estuary there's no embankment |
| The airport swallows half a province | one of the four border arterials had been switched off by the countryside thinning, and the merging of blocks no longer stopped | `carveMesh` step 5: the platform's edges are **switched back on** before emptying it |
| Landing cost a third of the fuselage | the commanded descent reached −286 px/s, well beyond `HARD_LANDING` | ground effect in `updateAircraft`: below 60 px with `climb < 0` the fall is damped |
| **In a scripted test** the aircraft doesn't move | `updateDriving` rewrites `throttle`/`steer`/`climb` from the input every frame | commands are given with `game.input.down.add('KeyW')` |
| **In a scripted test** the player dies as soon as he's teleported | he ended up in the water, and on foot in the water you drown | teleport him onto the pier, then `enterVehicle` |
| Half the traffic rear-ends itself at constant throttle, while calling itself `libero` | the safe distance was measured **between centres**: for a 78 px saloon braking began with the bumpers already touching | `traffic.senseAhead`, `gap = forward − (len + olen) / 2` |
| A queue stops by itself with nothing in front (stop-and-go waves) | the *desired* speed was multiplied by how much space was missing: whoever brakes too much makes the one behind brake harder, and the wave travels back up the line | `senseAhead` returns a speed **cap** (`lead + (gap − want) × 2.6`), not a factor |
| Two vehicles stopped **inside** the junction, each in front of the other | the node booking was released on changing edge: there the nose is on the new road but the tail is still in the middle, and the perpendicular axis sets off into it | `ai.clearing`, the booking is released at a distance from the node |
| Cars stopped on **green** | axis booking *and* traffic light on the same junction: two referees, and the one for the red axis hadn't released yet | the booking only applies where `!endNode.signal` |
| Nobody enters any junction any more | "don't enter unless you can exit" without a lane filter also counted traffic stopped in the opposite direction, 38 px to the side | `boxBlocked` projects onto the exit direction and discards anyone more than 34 px to the side |
| Everyone gives way to someone giving way to them | on a dense grid a junction's exit is already the queue for the next one: courtesy propagates backwards and never unwinds | `ai.boxT`: after 3.5 s you go in anyway |
| A stationary queue backs up and rear-ends itself | negative `throttle` at zero speed **is reverse**, not braking | `if (v.speed > 3) throttle = −1; else { throttle = 0; handbrake = true }` |
| The unjamming manoeuvre slams cars into buildings | they reversed without looking at what was behind | `startRecovery` checks vehicles **and** `solidGrid` behind; if it's blocked it forces its way through instead of reversing |
| Cars spawning inside a bus | the free space required at spawn was a fixed 88 px, and a bus is 158 long | `spawnTrafficNear`, `54 + len/2 + GAP_STOP` |
| Queues grow until they can no longer clear | with a real safe distance, 54 cars in the streaming ring exceed the capacity of the signalled junctions | `MAX_TRAFFIC` 54 → 44 (measured: at 48 the flow drops by 23%, at 44 by 6%) |
| The storm arrives backwards and ends with a jolt | `lerp(next, weather, blend)` instead of `lerp(weather, next, blend)`: at `blend = 0` it already returns the new condition, then for 25 s it goes back towards the old one | `daycycle.apply`, `blend` goes **from `weather` to `next`** |
| A stormy sunset is purple instead of leaden | cloudiness only raised the tint's strength, it didn't change its colour: it stayed the hour's | `daycycle.apply`, `amb` pulled towards `SLATE` as a function of `cloudiness` |
| `TypeError: … reading 'dayCycle'` for every pedestrian inside a shop | `interiorscene` calls `scene.drawPed` with three arguments, and `drawPed` had gained a fourth (`game`) for the rain | signature changed in only one place out of two: `scene.drawPed` is **shared** between street and interiors, like `drawPlayer` |
| People at a 분식 table open their umbrellas | `drawPed` is the same code inside and out, and it read `rain` without checking where it is | `game.indoors` guard in `drawPed` |
| The HUD clock is an emoji that changes from machine to machine | `weather.icon` used as a glyph | weather icons drawn with paths (`hud.drawWeatherIcon`), like all the rest of the graphics |
| The tarmac stays wet for minutes after forcing `clear` in a test | `setWeather` jumped to the new condition but left `wet` to dry by itself (0.0016/frame) | `setWeather` brings `wet` to 0 or 1 along with the rest |
| Besieging the door, the police vanish after a second | `prune` measures the distance from `player.x/y`, which inside a building is the floor plan: everything comes out beyond 2200 px | `police.focus`, which `prune`, the spawns and the helicopter all go through |
| A reinforcement officer appears among the 편의점 shelves | `addCop` did `game.peds.push`, and inside `game.peds` is the people on the floor | `police.addCop`: `game.indoors ? game.pedSystem.peds : game.peds` |
| Having emptied a till on the third floor, the patrols race to the north-west corner of the map | `wanted.add` recorded the floor plan's coordinates as the last known position | `wanted.add`: if you're inside it records `shops.active.shop` |
| Squad cars shoot out of the siege like rockets and skid | during the siege `x/y` are written by hand, but `speed`/`vx`/`vy` stay as before and `traffic.update` picks them up literally | `police.siegeCar` zeroes speed and controls, `endSiege` calls `snapToRoad` |
| One pedestrian in two is skipped in the frame in which an officer gets back into his car | `boardCop` is called from inside `pedSystem.update`'s `for…of this.peds` | `police._boarded`: the removal is deferred to the next frame's `prune` |
| Your wanted level cools with a patrol boat fifty metres off your stern | `computeSpotted` only looked at `cops` and `cars` | `police.computeSpotted`, a third pass over `this.boats` |
| SWAT almost never throws the grenade | the engagement distance (120-240 px) lies almost entirely below the minimum throwing threshold (200) | `police.copBehavior`, band of 190-320 px for SWAT |
| At five stars a grenade arrives every 2.5 s | “only one in flight” isn't a rate cap: with six SWAT officers the 2.2 s fuse becomes the period | `police.NADE_GAP`, a 5 s pause for the squad after each blast |
| A patrol boat gets stuck against a pier and doesn't set off again | in the water nobody passes by to move it, and there's no graph to re-attach to | `police.driveBoat`, anti-jam in reverse as for squad cars |
| The rain washes nothing however long you wait | `Fx` doesn't see the weather: `main` called `fx.update(dt)` and nothing else | `fx.update(dt, game)`; `drawDecals` instead keeps one argument, `interiorscene` uses it too |
| A big fire makes tracers and blood vanish in mid-flight | 22 pools × 26 particles/s fill 346 of `fx`'s 420 slots on their own | throttle of `26 × min(1, 10 / fires.length)` in `updateFires` |
| Fire piles up where it is instead of spreading | without a minimum distance the offspring are born inside the parent | `projectiles.canBurn`, minimum distance `0.72 × r` |
| Pedestrians taking shelter cost more than the rain itself | twenty standing against a wall redid the solids query every frame | `updatePed`, the anti-wall push applies to `shelter` only with `targetSpeed > 0` |
| A parking space stays taken for ever by a car that was sold or sank | removing a vehicle from `game.vehicles` doesn't free its bay | `shops.sellVehicle` and `main.onVehicleSunk`: `if (v.spot) v.spot.taken = false` |
| The clerk who ran away is back behind the counter on the next visit | `f.people` is no longer the same array as `f.staff`: the splice only removed from the copy | `shops.updateInside`, `drop(f.staff, p)` and `drop(f.crowd, p)` |
| A hole in the back wall that leads nowhere | the opening was made before knowing whether there was room for a foot behind the building | `buildInterior(shop, back)`, `back` decided once by `shops.backDoorSpot` |
| The weather after eight hours' sleep is that of eight hours earlier | `hour = x` moves the clock but doesn't run the Markov chain | `daycycle.advance`, 5 s steps with `apply()` inside the loop |
| A star arrives from nowhere after respawning in hospital | the silent alarm kept running during death, and death resets the wanted level | `shops.updateAlarm`, exit on `game.player.dying` |
| The 거래책 vanishes just when you need him | a car pulling up makes those around it flee, and a frightened guard stayed `walk` for ever | `updatePed` puts whoever has a `turf` back into `guard`; `canDeal` checks the fence, not the state |
| Two men marked as the contact in the same yard | the flag was written both by `spawnTurf` and by the replacement, and the player talked to the wrong one | only `refreshDealer` assigns it, and it turns off the previous one |
| A ground pickup inside a wall | nobody checked the spot: the guaranteed molotov in front of the safehouse had been walled in for three phases | `pickups.freeSpot` and `addNear` |
| **In a scripted test** a fire kills the stationary player | spreading fire walks ~60 px per generation and comes back at whoever started it | `pl.hp = 1e6` for the shot, or start it more than 300 px away |
| **In a scripted test** “I hold the mouse down” doesn't fire | setting `mouse.down = true` by hand doesn't raise `mouse.pressed`, and semi-automatics look at the edge | test with an `auto` weapon (SMG, minigun) |
| **In a scripted test** a gang's contact isn't there | guards spawn in batches and more than 300 px from the player: two seconds aren't enough | approach from **outside** the fence and wait seven |
| **In a scripted test** `player.attack(game)` blows up | the signature is `attack(game, spec)`: without spec it reads `.melee` of `undefined` | `attack(game, WEAPONS[id])` |
| The ambience drowns out the shots | pink noise is ~3× louder than white at equal gain, and the beds were tuned by eye: measured, the ambience had **the same rms as a pistol shot** | normalised pink buffer in `audio.makeNoise`, bed gains lowered by 3×, and `audio-census.scene` so it's not done by eye again |
| A closing door can't be heard | the sound was born **before** `camera.snapTo`, with the listener still inside the room: it came out at 2000 px and was discarded | `shops.stepOutside`, call at the end of the function |
| Turning the radio off turned it back on at the next station | detaching the source from an `<audio>` (`removeAttribute('src')` + `load()`) fires an `error`, and the handler read it as “silent station, move to the next” | `radio.fail`, immediate exit if the radio is off |
| The radio plays in a `MediaElementAudioSourceNode`… silently | a cross-origin source without CORS **taints** the node: the graph runs, the audio doesn't. It's the norm for broadcasters' Icecast servers | the radio does **not** go through WebAudio: `<audio>` and `el.volume` (§5.14) |
| A “broken” station that works in the broadcaster's app | it's HLS (`.m3u8`) or a playlist (`.pls`): `<audio>` can't read them, and without libraries there's no way | `radio.usable`, filter on extension and codec |
| **In a scripted test** the audio never plays | without a user gesture the context stays suspended, and suspended means the clock is stopped | `probe.mjs` passes `--autoplay-policy=no-user-gesture-required`; the scene calls `game.audio.unlock()` |
| **In a scripted test** the wanted level drops back to 0 by itself | the player standing still at the spawn gets run over, or at five stars SWAT kills him in ~8 s: death resets everything | put him on a pavement (`city.hospitals[i]`) and sample within 7 s |
| The player passes through cars and walks on them | `player.resolveCollisions` only queried `area.grid` (buildings, props, limits): vehicles were never in it, and in a top-down view the roof is drawn higher than the pavement | `player.resolveVehicleCollisions`, on the three circles of `collisionCircles` — **before** the walls, or a car pushes you into a shop window |
| Ejected from a car with a zero-length push | the player exactly on the vehicle's axis: the normal is `(0,0)` and the push doesn't exist | `resolveVehicleCollisions`, falling back on the perpendicular to the nose (from under a car you come out sideways) |
| **In a scripted test** the player doesn't respond to anything | the start menu is still on screen: `player.update` isn't called while `game.started` is false (§5.18) | `probe.mjs` opens the page with `?autostart=1`; by hand you call `game.start(false)` |
| **In a scripted test** the chase music cuts out by itself mid-bar | at five stars SWAT takes the player down, `player.dying` becomes true and the director removes the track | `pl.hp = 1e6` while measuring, as was already needed for the wanted level |
| A musical sting can't be heard exactly where it was needed | the track's bus is at zero (that's where the music falls silent): whatever goes through it comes out at zero volume | `music.stings`, a bus that never fades, separate from `music.bus` |
| The fleeing clerk walks for ever with a null `p.home` (`TypeError` every frame) | going out into the street reset `gone`, and the room removes from the roster **only** those with `gone` set: he stayed in two lists | `shops.updateInside`, `spillOutside` called **after** the splice, not where `gone` is set |
| Half of Seoul's pavements sound like an alley | the reverb chose the space by **counting** nearby buildings: any pavement has three within ninety pixels, but all on the same side | `audio.pickSpace` counts the **sides** walls come from (`ALLEY_SIDES`), not the buildings |
| The reverb changes room with an audible click | a `ConvolverNode`'s tail can't be replaced while signal is going through it | `audio.updateSpace`: the return is faded to zero and **only then** is `rev.buffer` changed — the same idiom as `music.direct` |
| Moving from a room to a warehouse doubles the volume instead of widening it | an impulse response's energy grows with its length | `audio.makeImpulse` normalises every tail to unit energy, and `rev.normalize = false` |
| A reverb that sounds like a spring instead of a room | the noise was filtered *after* being enveloped, not while it decays: the tail died away without losing brightness | `makeImpulse`, the one-pole low-pass is inside the per-sample loop |
| A reverb tail that sounds louder instead of wider | the same noise in both channels: in mono the tail collapses to the centre | `makeImpulse` generates the two channels separately, and staggers the early reflections |
| **In a scripted test** the measured tail lasts three seconds even in the middle of a field | a rear-end collision two blocks away and a horn end up on the same bus as the test shot | stop the world with `game.menu.open = true` (`game.paused` alone is recalculated every frame) and silence the beds by replacing `audio.updateBeds` |
| **In a scripted test** `shops.enter` doesn't go in and `active` stays null | the shutter is down at that hour, or the player is far from the door | teleport him to `shop.x/y`, enter during opening hours, and **move the clock afterwards** |
| **In a scripted test** the interior closes between one `await` and the next | `shops.update` runs every frame and can take the player out | the enter-climb-act sequence is done **synchronously**, like the snippet in §1 |
| The metro is drawn as a police station | `city.stations` seems the natural name, but in the historical project it contains the police stations | passenger stations live only in `city.transitStations`; don't rename the police field |
| A landmark is visible but you can walk through it | the regional adapters add buildings after `generateCity` has already built the grids | `regions.reindex` rebuilds `buildingGrid`, `solidGrid`, `propGrid` and `blockGrid` together after the adaptation |
| Arriving at COEX you spawn inside the shopping centre | the station's editorial coordinate coincides with the landmark, and `+24,+24` isn't enough to get out of a volume 266 px wide | stations are snapped to the road and get `arrivalX/Y` searched free in eight directions up to 120 px |
| Seoul's police keep spawning in Busan | `PoliceSystem`, `TrafficSystem`, `ShopSystem`, renderer, HUD and grids all hold a reference to the constructor's city | `Game.travelTo` rebuilds all the city-bound systems **together**; don't change only `game.city` |
| N Seoul Tower disappears with a valid seed | the park generated it only if a block fell within 45% of Namsan's radius; some grids produce none | `seoul_expansion` guarantees it by name and is idempotent if `citygen` has already placed it |
| Seoul's metro panel has overlapping rows | 17 destinations in one column shrink the row to 25 px, but title and detail use 39 | above nine options `MetroSystem.draw` uses two columns and calculates the height on the number of rows |
| Busan or Jeju still look like Seoul | `GroundRenderer` and `maptexture` only knew the Han and the western sea, so a new data topology wasn't enough | for non-Seoul regions both sample `city.isWater`; don't add another hardcoded geographical case |
| Busan is distorted on the map | a single scale derived from `city.w` only works for square worlds; Busan is 6400×5600 | `maptexture` keeps separate `kx` and `ky` for each geometry |
| The metro entrance is visible but spawns in the water, inside a landmark or on the lanes | the station's coordinate is editorial and can coincide with a junction, a building or the coast; measuring only the distance from the road's axis ignores half the carriageway | `regions.reindex` looks for a dry, free 86×58 stairway using `roadclearance.rectIntersectsRoad`, associates `station.entrance`, then looks for `arrivalX/Y` off the road around the stairway |
| A roof seems off the axis but still covers a lane | the graph describes the vehicles' path, not the tarmac rectangle; boulevards and streets have different widths | every placement check uses the active lines and their `width` via `roadclearance.js`, not just central nodes or edges |
| Leaving the metro you reappear inside the stairway | once the entrance became solid, saving its centre as the outside position turned a valid coordinate into a collision | `MetroSystem.enterStation` keeps the player's real position, already verified by the interaction |
| Entering the metro the player is ejected sideways | `entry` falls inside a pillar/furniture and the first collision frame corrects the starting point | every change to the 1080×720 floor plan must be checked with the player's radius: entrance, exit and train door free and the path connected |
| Overtaking worsens flow and stationary cars | wide optional changes (leader −40 px/s, no gap limit): everyone in the free lane and side by side at the junction. Mandatory changes alone cost nothing | `traffic.LANE.slower` · `noOptional` (§5.34) |
| `ai.lane` doesn't say where the car is | with `OVERTAKE` it's the *desired* lane; the physical one is `ai.laneF`, fractional, and `lanePoint`/`laneOffset` accept fractions | `traffic.laneLogic`, `roadgraph.laneOffset` |
| `walkers-census` gives `dentroLamiera` > 0 (2, 46, 144, 290…) always for a parked car | the **robbers spawned at ±26 px from the centre** of the getaway car, inside the bodywork; the shortest way out faced a wall and they stayed stuck between wall and metal for the whole robbery. Two defects in `pushOutOfCars` made it permanent: it only got out of the most interpenetrated circle (the three circles overlap, leaving 1-2 px in the neighbour) and **didn't remove the velocity against the bodywork**, so `stuckT` — which measures velocity, not displacement — never triggered | `life.besideCar`, `pedestrians.pushOutOfCars` (§5.36) |
| The pedestrian “runs on the spot” against a car and no valve triggers | `stuckT` compares the speed with the desired one, and the speed is never removed when a wall or bodywork pushes you back: any position push must come with zeroing the component against it | `pedestrians.pushOutOfCars` |
| Pedestrians stop halfway across an arterial and turn back | `startCrossing` aimed at a fixed 110 px: between two pavements a 76 px street is ~107, a 144 px arterial is ~175. Not finding a block within 40 px the pedestrian “went back to walking” in the middle of the carriageway | `pedestrians.planCrossing` walks along the normal to the first block beyond the road (§5.36) |
| A pedestrian sets off when the cars have green | `crossingIsSafe` only looked at fast cars *in front* and ignored the traffic light | `pedestrians.crossingVerdict` + `roadgraph.trafficRed` |
| Squad cars with sirens stay at 60 px/s behind a small car | `followRoads` braked for anyone in its own lane, and civilian traffic didn't know about sirens | overtaking from the opposite lane (`police.oppositeClear`) and civilian courtesy (`traffic.sirenWatch`), §5.36 |

General rule that emerged: **before blaming the AI, check the geometry.** Almost all the
"AI stalls" were problems of footprints, lanes or positioning.

---

**A guard in one of your yards turned hostile to *you* as soon as you fired in there.** `pedestrians.alarm` makes hostile
anyone with `fights` within half the radius of the shooter (and the gangster has it), and it didn't check whose yard it was:
under a burst the escort turned on you or ran away. Guards of a `held` yard are now excluded from the alarm (§5.44).

**A squad car's A* route doesn't start from its position but from the node *ahead*.** The squad car is on an edge and carries
on to its end: starting from the node behind would make it turn back, and starting from the one ahead without forbidding the
edge it's coming from produces a U-turn in the middle of the junction. `route.solve(…, avoid)` skips that edge only from the
starting node (§5.44).

**The police's greedy doesn't say “I'm stuck”: it says “I can see you and I can't get there”.** With a bay in between there's
a line of sight, the distance doesn't drop, and ramming (`tier.ram`) aims straight into the water. The signal is `ai.stallT`
(3.5 s without gaining 30 px), and while it lasts ramming is suspended (§5.44).

**The shortest A* isn't the fastest for a pursuer.** In Busan (`netgen` streets, §5.41) the shortest route goes through
winding little streets, and a civilian car stopped on an 80 px edge plugs the squad car for ten seconds: over six runs per
spot, pure A* arrived *after* the greedy that was there before. `route.solve(…, side)` weights non-arterial edges
(`CHASE.side`, §5.44). The sign was a squad car with `pathOn` on, `stallT` rising and zero speed, not a wrong route.

**A guard of your yard hit by an enemy ran away.** `hurt` sends anyone who can't react into `flee`, and the escort emptied at
the first hit: now it stays and fights back (§5.44). In scenes, a guard on the edge of the yard **dodges cars** like any
passer-by (2.4 s of `flee`): “they go back to their rounds” is checked by waiting, not in a single frame.

**In a scene, `respawnPlayer()` alone isn't a death.** The count (`stats.deaths`) is done by `onPlayerDeath()`, and the
missions that resume “from the last service area” (M9) read it: without it, the resume doesn't trigger and the test passes
for the wrong reason (§5.43).

**A load lost at sea stayed in the middle of the bay** (§5.43): `carry.fall` put it down where the player was. Now it falls on
the nearest dry spot (`carry.landNear`), for all missions.

**`cutscene-sheet`'s thumbnails lie about overlaps.** Scaled down, the panels' lines seem to overlap the narrator's box; at
full size (`cutscene-panel`) they don't. A defect seen in a thumbnail is confirmed on the single panel before fixing it
(§5.43).

## 4bis. Closed: traffic moved badly

**The user's report:** *“traffic often moves strangely and there are lots of accidents or
jams”*. **Fixed in §5.10**, where the full diagnosis and the measurements are. This section
stays as an example of method, because it's how the next problem of this kind should be
tackled.

**The defect wasn't in the AI: it was in the geometry** (which is the general rule of §4). The
safe distance was measured **between the centres** of the two vehicles instead of between the
bodies: for a 78 px saloon, braking began when the bumpers were already touching. Half the
collisions were rear-end collisions, and 78% of the vehicles involved declared themselves
`libero` an instant before rear-ending — they weren't braking because they saw nothing.

**What worked, as a method:**

1. **Measure before touching.** A census that classifies every collision (rear-end, side,
   head-on, against a solid), says how far it is from the nearest junction and what the
   vehicle said about itself (`ai.why`) at the moment of impact. It's
   `.claude/tools/scenes/traffic-census.scene`, and it has stayed in the repo.
2. **Look at the jam, not the code.** Three times out of three the diagnosis came from taking
   the camera to the biggest clump of stopped cars and reading the state of *every* vehicle in
   it — `stopDist`, the node's `claim`, `stallT`. The defect that came out of it (the junction
   booking released while the car is still in the middle of the junction) couldn't be seen in
   the source: it looked correct.
3. **Measure the flow, not how many are stopped.** “How many cars are stopped right now” is a
   snapshot that gets worse *precisely when the traffic improves*, because healthy cars stop at
   traffic lights. The right measure is how much road a vehicle covers per minute.
4. **Measure over several areas.** Any change to the driving shifts the trajectories and
   changes the scenario: on a single scene you end up tuning on a jam that forms or doesn't by
   chance. Over five areas the noise averages out.

---

## 4ter. Pitfalls of the single map (§5.25)

**Translating a region's `piers`, `river` or `coastAt` makes it blind.** The `isWater` of Seoul,
Busan and Jeju re-reads those fields *from `city`* on every call: if you move them into world
space, the function — which receives local coordinates — compares them with numbers six
thousand pixels further on and starts saying that the port is dry and the road is sea. They
must be left local, and the world gets copies. The same goes for `w`/`h`: Jeju's `districtAt`
uses them to normalise.

**An alias moved twice ends up somewhere else.** A block's yard is also one of its `yards`, a
gang's territory is the yard it's painted on, a body shop's door is the `doorPoint` that
generated the shop. A translation that goes through all the lists without remembering what it
has already seen doubles the offset on those objects. The `WeakSet` in `korea.shiftCity` is
there for that.

**`marks` must be translated together with `segments`.** They're the same coordinates along
the line, and the road-marking stretches have no tarmac of their own: they sit on top of the
segments'. Translating only one leaves a city's white lines, yellow lines and 버스 lettering
scattered over another's countryside and sea, **with not a pixel of road underneath** — and
the defect gives no error, because every single piece is formally valid.

**Seoul's impassable belt was the limit of *that* world.** `citygen` closes the map with four
solid volumes (`isBelt`) on the margins: when Seoul was the whole world they were the playable
edge, now they're an invisible wall between the capital and the countryside, and that's
exactly what this stage exists to remove. The symptom is a green band crossing the screen with
cars queued up against it. There is only one world limit, and it's set by `regions.reindex`'s
`boundaryColliders` at Korea's edges.

**Two carriageways that meet must overlap, not touch.** If the horizontal stretch starts on
the *axis* of the vertical one instead of on its outer edge, a quadrant of ground as big as a
quarter of a junction is left at the corner. And the connection must go onto an
**arterial**: a 144 px carriageway attached to a 76 px minor street gives the same step, with
the outer lane (offset 54) ending up off the tarmac as well.

**`l.on[j]` no longer means anything after the merge.** The index `j` identifies the *j*-th
perpendicular of the **same** grid: with three cities' lines in a single array it points to a
road in another province. Anyone who needs the stretches between two junctions must use
`l.marks`, precalculated while the indices were still good.

**District ids repeat in all three cities.** `gangnam` in Seoul and `gangnam` in Busan
(Haeundae) are the same id — it's what keeps markets, population mix and saves working.
Looking up a district by key therefore gives a Haeundae block Gangnam's colours: where the
right object is needed, use `b.districtRef`, which `korea.js` attaches knowing which city the
block is in, or `city.districtAt(x, y)`.

**A dynamic grid that is reallocated every frame stops being free.** `DynamicGrid.clear` built
a new `cols × rows` array: on Seoul that was 2,400 cells, on the unified world it's 28,000,
twice per frame. The frame rate fell by 60% without any game system having changed. Now only
the cells touched last time are emptied.

**A slot saved before the single map has coordinates from another map.** `3000/2000`
meant “Busan, Seomyeon” and in the new world it's a yard in Seoul. The `world` field
distinguishes the two formats: without it, loading succeeds and the player reappears in the
wrong place, which is the worst way to break.

**A city's rectangle is no longer a wall.** The boundary colliders are at the world's limits,
not at each city's: you leave Seoul by driving. Anyone who assumes the player is always inside
a region (`areaAt` can return `null`) must be fixed, not worked around.

**An NPC inside an event mustn't get scared.** Every shot calls `game.alarm`, and `alarm`
puts anyone within range to flight: without skipping those in the `errand` state (§5.26), the
first bullet of a robbery dissolved the robbery. The same goes for traffic — `p.panic` is
zeroed for anyone with a task, as already for the uniform — or a car passing close to a yard
would end a gang war.

**Whoever is hit by an NPC runs away; whoever is hit by you reacts.** They are two different
branches of `pedestrians.hurt` and must be kept in this order: first the player (which makes
them `hostile`), then `errand` (which writes `p.aggro` and stays in the event), then panic.
With them swapped, shooting a robber no longer made him come at you.

**A sensor twice as long doesn't see better, it sees all the time.** The boats' shore feeler
looks `130 + 0.35 × v` px ahead. At `170 + 0.55 × v` it found the other bank of the Han —
which is 300 px wide — practically always, and boats sailed at 54% of cruising speed avoiding
a bank they weren't about to touch. The same pitfall applies to any perception radius tuned
without looking at how wide the space it lives in is.

**A `life.js` vehicle must be removed by whoever owns it, not just from the list.** `protect = true`
saves it from traffic streaming, so if `life` doesn't remove it from `game.vehicles` it stays
there for the rest of the game. The opposite applies to the player: if he has taken it
(`driver === 'player'`), it isn't deleted and handbrake and throttle aren't written onto it —
one frame of the wheel jamming can be felt.

**`this.tmp` isn't a single place.** `lanePoint` writes into the object you pass it: whoever
uses it as scratch (`roadPointNear`) and whoever returns a point in it (`suspectPoint`) must
have two different objects, or the second finds itself with a lane's coordinates.

**A stationary body in the carriageway is a closed lane, and the queue reaches halfway across
the neighbourhood.** A robbery's getaway car (§5.26) spawned on any lane point: civilian
traffic brakes behind it (`senseAhead` doesn't know it will never move again) and within
twenty seconds the junction upstream is blocked. Now a **real bay** is looked for first among
those traffic already uses (`traffic.parkingSpots`, yards and alleys — off the carriageway by
construction), and only failing that does it fall back on a **boulevard**, where three lanes
remain. This applies to anything you want to leave standing in the street.

**“Everyone except mine” isn't the list of enemies.** In `life.foes` the set of targets
written by exclusion worked for the raider and the defender, and in a robbery — where one's
own group *is* `ev.crew` — it put the accomplice among the enemies: with a one-man crew,
himself. The source reads as correct because the wrong branch is the one that's **missing**.
The list must be written by role, not by difference, and whoever looks for a target excludes
himself.

**Whoever isn't afraid of cars gets run over.** Zeroing `p.panic` for those in `errand` is
mandatory (without it, traffic dissolves every event), but it also removes the only reflex a
pedestrian has in front of a car: a robber crossing two carriageways to reach the shop window
ends up under a saloon one time in three. The cure isn't to give him back his panic, it's to
**shorten the route**: the getaway car is searched for within 340 px of the shop, not 520.

**A state isn't a place, not even for a territory's guards.** `startWar` required
`state === 'guard'` and failed at random: a car pulling up is enough to send half the yard
into `flee`, and the return to the rounds takes a few seconds. It's the same lesson already
paid for by `canDeal` with the 거래책 (§3): you look at **where he is**, not how he feels.

**`paused` has become a computed property, and assigning it now throws an exception.** Since
§5.27 `game.paused` is derived from the mode (`core/modes.js`). ES modules run in strict mode,
so a leftover `this.paused = false` isn't a no-op: it's a `TypeError` that stops the frame.
There were four of them (constructor, `travelTo`, `toTitle`, `update`) and they've all been
removed; anyone who adds one out of habit only notices at run time.

**The width field of a road line is called `width`, not `w`.** Writing `l.w` gives
`undefined`, then `NaN` on the coordinates — and a vehicle created at `NaN` **raises
nothing**: it goes into the list, isn't visible, doesn't collide, and the tests that look for
it by distance answer “it isn't there” instead of “it's broken”. This applies to anything
placed on the edge of a carriageway.

**An actor who dies while you're far away must die all the same.** `ActorSystem` recreates a
character's pedestrian every time you come back: if death were on the **pedestrian** instead
of the definition, anyone you'd killed would be back behind their counter the second time
round. Death arrives from the bus (`pedKilled`) and lives on the definition. Same shape as the
problem `v.spot` had with parked cars: the state that matters doesn't belong to the object
that comes and goes.

**`idle` doesn't mean “stays still”, it means “has stopped for a moment”.** It's a pause with
a timer (`idleT`): it expires and the pedestrian starts walking again. A named character born
in `idle` wandered off after a second — and the test that discovered it was failing for the
*wrong* reason (it compared the coordinates after he'd already walked), so the first reading
was “fragile assertion” instead of “bug”. Whoever must stay where you put them goes into
**`post`** (§5.27), which goes back there if moved. The lesson is twofold: read what a state
really does before reusing it, and distrust a test that passes sometimes.

**A dark character on a dark background isn't “low contrast”: it's invisible.** Almost-black
hair plus an ink outline, in an alley at night, makes a hole in the sheet — and in the source
`#15121a` on `#171a21` reads perfectly well as “two different colours”. Since §5.28 hair is
never black and every figure has a **light rim, always on** (`pixelkit.RIM`), which works both
ways: it stands out from black and reads as an edge on grey. It's the same pitfall that had
cost half a sheet in the vector panels, turning up again on another framework.

**In a speaking panel, the text eats the middle third.** `speech` draws at the bottom and can
reach halfway up the sheet: a vertically centred character ends up **behind** their own line.
You don't find out by reading the panel's code, because there the figure is simply centred.
Since §5.28 there's `intro.bust()`, which keeps in one place where a half bust ends; whoever
positions a figure by hand in a panel with `speech` is about to repeat that mistake.

**A silhouette that doesn't reach the ground floats.** Poses drawn in cells must be referred
to the **bottom** of the frame, not the top: the kneeling silhouettes at the funeral occupied
rows 10-31 of 50 and stayed suspended twenty cells above the floor, reading as crates. Whoever
adds a low pose (seated, on the ground, bent over) starts from the bottom and works up.

**`imageSmoothingEnabled = false` isn't enough if the scale isn't whole.** Pixel art gets
ruined in two ways, and only one is visible straight away: interpolation, and the fact that
with a fractional scale some squares come out *n* wide and others *n+1*. `pixelkit.unitScale`
rounds down on purpose, and destinations are rounded to whole numbers. Be careful too when
judging a resized screenshot: a perfectly sharp panel looks blurred in a preview, and you check
it with `probe.mjs --zoom`.

**A numeric `id` that goes through JSON comes back a string, and a `Map` doesn't notice.**
`shops.sealed` is indexed on the shopfront's index in `city.shops`; `Object.fromEntries`
writes it as `"42"` and `new Map(Object.entries(...))` reads it back as a string, so
`isSealed(42)` answered **no** and the shutter with the appraisal seal reopened at the first
load. It doesn't show in any test that doesn't go through a save and back. Whoever serialises
a `Map` with numeric keys converts them back on restoring, always (§5.29).

**`shops.forceExit` doesn't move the player, and outside a shop the coordinates of a floor
plan are in the middle of the sea.** It just closes the interior: whoever calls it must put
the player somewhere, and that's what `stepOutside` does. Using it alone leaves Jae-min at
`(240, 310)`, that is in the north-west corner of the map, where `updateOnFoot` drowns him —
and the visible symptom is something else entirely (a mission phase that no longer responds,
because of `pl.dying`). This applies to test scripts as much as to the code (§5.29).

**Whoever goes out through a shop's door doesn't become “gone”: they become a city
pedestrian.** `spillOutside` sets `p.gone = false` again and passes them to
`game.pedSystem.peds` (§5.21). A scene waiting for someone to leave can't therefore look at
`gone`: it must look at whether they're still in `floor.people`. M2's robbery hung on exactly
this (§5.29).

**The counter drawn after the figure reaches up to its forehead.** In a panel, foreground
furniture must be drawn **after** the background and **before** the people standing behind it.
It doesn't show in the source, where the two calls seem independent: it shows on screen, and
the symptom is a character turning into a hat (§5.29).

**A shop floor is almost always closed, and a mission gets there at any hour.** The 당구장
opens at 15:00, the 술집 at 17:00, the 노래방 at 16:00: a phase that sends the player there at
eight in the morning finds a door that won't open and gets stuck. It isn't an edge case — it's
the normal case, because the player decides the time. You declare `shops.hold(shopId)` in the
mission's `prepare`, which is the opposite of `seal` and goes in the save like it (§5.29).

**A label resting on a blip squashed against the edge ends up outside the clip, or on top of
the blip itself.** The minimap has rounded corners and off-screen markers are clamped: the
distance written *under* the arrow, in a corner, either gets cut or covers it. It must be moved
**towards the centre** of the map and clamped too, and the arrow must be kept further in than
the corner's radius (§5.30). In the source the two calls look harmless: it only shows on
screen, and only with the destination in the right corner.

**A route drawn between two graph nodes starts backwards if the first node is behind you.**
The junction nearest the player may be the one just passed, and the one nearest the
destination may be beyond the door: the map shows two segments going back that look like a
pathfinding error, while A* is right. The two ends are trimmed by comparing distances
(`route.build`, §5.30).

**An `emit` at the end of a callback with an early `return` never fires in half the cases.**
`Game.onEnterVehicle` exited before the `emit` when the car was empty — the branch was there
so as not to report the theft of a parked car, which is a rule of the **wanted level**, not of
the event. Consequence: getting into the father's saloon, parked and empty in front of the
front door, didn't start M1, while stealing a moving one did. The condition must be nested,
and the `emit` stays the last line as in all the other callbacks (§5.27). It's worth rereading
them with this in mind every time one is added.

**A scene that sends the event by hand tests the listener, not the chain.**
`game.emit('enterVehicle', {})` in `missioni-run.scene` advanced the phase and passed with
flying colours, while in the game nobody sent that event. A fact of the world is tested **by
making it happen** — here by really getting into an empty car — or the assertion checks the
piece that didn't break.

**Whatever is painted on the ground lives in a cached tile, and doesn't change by itself.** The
tag of a yard that changes hands (§5.31) stays the old colour until the tile cache turns over —
that is, until you cross half the city and the 96 tiles run out. In the source the `claim`
looks complete: it only shows on screen, and only by going back two blocks. Whoever touches
the ground drawing throws away the tiles the rectangle touches (`ground.invalidateRect`), not
the whole cache — and this applies to anything `ground.js` draws depending on game state.

**“Of your gang” isn't “yours”, and confusing them gives away an income.** The 백호파's
territories are born from the seed, so tying the player's ownership to
`t.gang === 'baekho'` hands him five yards in the first minute of play — and contradicts Act I,
which is the story of a gang that *doesn't* obey him yet. Yours is what you've taken, and it
needs a field of its own (`t.held`, §5.31). The reverse applies too: a war between NPCs can
bring a yard to the 백호파 without you having been there, and that belongs to the gang.

**A time window that is never reset is a condition that is always false.** 까치's twelve
getting-in-the-car lines (§5.32) only apply within twelve seconds of Kkachi being able to speak
again, and the stopwatch started already expired: incremented every frame and never reset, it
wasn't “since he got in” but “since the game has been running”. Result: in the source the table
is complete, the twelve lines are written, and on screen **none** of them ever comes out, for
ever and without an error anywhere. The moment to reset isn't a bus event — the car door and the
dial are two doors to the same thing — but **the rising edge of the condition itself**
(`canSpeak` going from false to true), which is read in the `else` branch without subscribing
to anything.

**`drawParagraph` wants the baseline of the first line, not the top edge of the block.** Building
a box's height as “padding + header + text height” gives a box that looks right in the source
and has its last line hanging out of the bottom, along with everything you wanted to put under
it (§5.32: the static band ended up on the tarmac). The height only adds up by starting from
the baseline of the **last** line and adding descenders and margin — and it shows in a
screenshot cropped to the box, never in the code.

**An “arrived” state survives the phase that set it.** The car that collects the envelope in M3
arrives *in front of the convenience store*, so it has `ai.arrived` set: the next phase — the
tailing — found it already arrived **at the Gangnam tower** and ended in the frame it started.
On screen it looked as though the scene didn't exist, and in the source both phases are
correct. Whoever passes a vehicle (or any object with a state) from one phase to the next
**resets** it in `enter`, or also inherits the previous phase's conclusion.

**An ambush that spawns when the phase starts isn't there when you arrive.** The six men at
pier 7 spawned in `enter`: on dying, the phase re-entered, put six new ones around an empty
yard, and streaming took them away (`gone`) while the player was in a lane. On the way back the
gunfight ended **by itself** — the condition “at most one left standing” was true without him
having fired a shot. Whatever depends on the player's presence must be switched on when the
player is there, and paused when he moves away. This applies to all city scenes: streaming is
faster than you.

**“It has less health than before” doesn't mean “you did it”.** The tailing read
`v.hp < v.maxHp` as “you bumped it”, and civilian traffic rear-ends anyone (§5.10): a headless
test ended with “it saw you” while the player was standing still two hundred metres away. Damage
must be attributed, and the cheapest way is to look at **where you are** when it happens.

**The player rewrites the zoom every frame.** `player.update` always calls `setZoomTarget`
(speed, the rifle's scope), so a scene that wants to widen the camera for seven seconds sees it
close again the next frame — and in the source the scene's line is there, correct. It needs a
**lock** (`camera.holdZoom`), not a more insistent write.

**A figure on foot at the bottom of the panel is a figure that isn't there.** The dialogue box
(`panelkit.speech`) grows with the text and takes the bottom third of the sheet, the narrator
the top-left two fifths: a character drawn with `groundY` on the bottom edge ends up under the
gradient and disappears. Worse: with five voices the box **comes out of the panel** and the
first line ends up beyond the top edge. You look with `cutscene-panel.scene`, you don't guess —
and when it doesn't fit, you cut the line or split the sheet in two (§5.33).

**Inside a shop `police.update` doesn't run, and neither does any stopwatch that lives in it.**
The arrest bar (`arresting`/`bustT`) stayed frozen halfway while you were under cover, and
resumed from where it was on leaving (§5.35). This applies to any police state updated in
`update` and not in `siege`: whatever must stop counting when you go through a door must be
reset **in `siege`**.

**`followRoads` doesn't lead to a fixed destination.** At every junction it chooses the edge that
*brings it closest* to the target: it holds up in a chase (the target comes closer by itself)
but on a fixed point one squad car in two circled the block. To send it somewhere you pass the
**next node of an A\*** (`police.escortWaypoint`, recalculated only when it changes edge), not
the place (§5.35).

**A mode with `playerRuns: false` doesn't stop anything by itself.** Nobody reads
`mode.playerRuns` on their own: whoever wants the player stopped while the world runs must gate
`player.update` by hand **and every system that consumes keys** (shops, metro, yards,
missions) — in `main.update` this is done by `live` (§5.35). A key that stays live is a door
opening under the handcuffs.

**A scene that samples “every half second” with `floor(t/500) > tr.length` samples every tenth.**
The counter catches up until it reaches the clock, so after a pause (a phase starting) you seem
to see an officer walking at 8 px/s: it's an illusion of the script, not of the game.
**An addition at the end can move a mission.** M4 looks for the `crane` prop nearest the pier's
office: a new crane of the same type changes the target. §5.39's cranes are `harborcrane`.

**`queryRect` says “there's a building” and it isn't true.** It returns the *cells'* candidates,
not what overlaps: the exact test must be redone on the result (`blocklife.hasSolid`). And
counting solid props as “already taken” skips Jeju's fields (there are the yards' `ac_unit`s,
which are removed in the fields); a `turf` can cover a whole pier, so only its centre is
forbidden (§5.39).
**An area's `x1` is already outside the area.** `areaAt` is open on the right (`x < x1`), so
`districtAt(7200, y)` answers countryside: sampling Seoul's exact edge painted a green line one
sampling step wide. To read the edge's district you clamp to `x1 - 1` (§5.38).

**A smoothstep isn't a blend.** It starts with zero derivative: if the city descends by
0.09 px/px at the edge and the countryside continues it flat, the hillshade draws a light strip
and a dark wall. The height blend must continue the outgoing slope (`korea.elevationAt`, §5.38).

**One `createLinearGradient(left, …)` per tile is a chequered sea.** The gradient must be
anchored to a world x coordinate (`SEA_X0`), not to the edge of the tile being drawn (§5.38).

**Shortening a street isn't lengthening it.** `regions.reindex` discards buildings that touch
the `segments`: lengthening a segment to fit a dead-end head made buildings disappear. Heads are
painted (`ground.drawTestata`), not added to the carriageway (§5.38).


**Busan and Jeju: bridges, landmarks and steps (§5.41).** A bridge is land for `isWater` (cars
don't sink) but `isNavigable`/`underDeck` let boats pass between the pylons: whoever writes code for
boats uses `isNavigable`, not `isWater`, or a boat won't pass under the bridge. A landmark near the shore must be
reserved before `carveBlocks`, or `reindex` throws “Landmark on the carriageway”. A free-form route
cutting diagonally across a grid overlaps its streets: attach it to one of its lines (`exactEnd`).
`staircase` steps smaller than the sum of the half carriageways overlap the tarmacs.
**A scene's `teleport` leaves the shop, and the floor point doesn't appear.** A test that takes the
player to a file, to Jo or to a point on a floor plan with the same function it uses to take him into
the street **takes him out** (`shops.leave`): the hint isn't there and `p.run` runs anyway, so the
test says `true` about an action nobody would see. Inside, you change `pl.x/y` and call `camera.snapTo`
(§5.40, `atto-2.scene`).

**A `places.js` address doesn't have the door's normal.** `{ shop, id, level, x, y }`: `nx`/`ny`
are on `addr.shop`. `addr.nx` is `undefined` and `x + nx * 18` is `NaN`, which the teleport accepts
without complaining — and the player ends up where there's nothing (§5.40).

**A panels-only phase is called whatever you name it.** `panelPhase('m6-chiusura', …)` is the phase
`m6/m6-chiusura`, not `m6/chiusura`: a scene waiting for the “right” name stays stuck and the
`finoA` expires without saying why.

**A 까치 call that must come out in a test gets stolen by another.** The table is a priority list,
and all it takes is rain (`a1-pioggia`) or night for the call being tested not to start. To test a
single one, mark the others as `done` (§5.40).

**An actor definition born in a finished mission doesn't survive a load.** `prepare` only runs for
the current mission: Jo, defined by M2, was no longer there after a save and the counter went back to
an ordinary clerk. Whoever must be there **after** their mission redefines themselves in
`missions.afterRestore` (§5.40).

**`moored` + `protect` survives `clearWorld`.** A story car that must disappear with a load (the
three in M5's yard) is only `protect`: `moored` would make it stay in `game.vehicles` through every
new game and every reload.

**`figure(..., 'seat', { crop })` with a small `crop` is just a head.** The body starts at cell 24:
`crop: 26` for a seated child gives a floating face, `crop: 46` gives torso and legs. And below 60%
of the panel is the dialogue box (§5.33).

**`put()` silently discards whatever touches a piece of furniture already placed.** The partition
between M7's two cells disappeared because it was attached to the front's bar (`pad(o, 2)`
overlapping): on screen there was a single cell, and no error. Long pieces go first, and the second
stops two pixels short (§5.42).

**`shop.district` isn't the district the player reads.** The label generation stamps on a shopfront
and `districtAt` (the HUD's) diverge at the edges: the first “Myeongdong” door was in Hongdae.
Whoever sends the player to a neighbourhood and writes it on screen passes `visible: true` to
`findShop` (§5.42).

**`actors.restore` zeroes the `d.ped` of whoever was born during the load.** An interior actor
defined by the phase while `missions.restore` re-enters (Byeon) has the pedestrian on the floor but
`actors.get(id)` says `null`: a test looks at `floor.people`, not `actors.get` (§5.42).

**A `goto` pedestrian who arrives leaves `p.goto` as it is.** `goto.arrived` is how the mission knows
he has arrived: zeroing it on arrival (the first version did) means nobody ever sees it, and the phase
keeps waiting for a pedestrian who's standing still (§5.42).

**`shops.snapshot` ignores the cache's non-numeric keys.** The story's rooms live under `stage:<id>`
or under an invented id (`m7-cella`) and rebuild themselves: writing them into the save would mean
another floor plan for every shopfront (§5.42).

**An interior actor who has to walk gets stuck in the furniture.** `shops.updateNpc` goes straight
towards `home` and solids only push him, they don't make him turn. In M8's courtyard there's a crate
right between Dulchae and the door: he stayed stuck behind it, and the crate also acted as cover from
shots. Whoever has to cross a floor plan must be led **in stages** (`m8`, phase `fuori`) (§5.46).

**An actor's death goes away with `undefine`.** `actors.snapshot` only saves the definitions that
exist, so an occasion that removes its character once the scene is over also loses the fact that he
died. Whatever must survive goes into a story flag (`story/dulchae.js`) (§5.46).

**The effects generator doesn't hold a constant sound.** ElevenLabs with `loop: true` gives a loop that
closes cleanly, but *inside* it can do what it likes: the idling V8 had a rev at 1.6 s (peak 0.5 on a
0.04 floor), the wheelspin 1.6 s of silence in the middle. To the ear of someone who doesn't listen,
that is ours, it doesn't show: you look at the envelope before keeping it (audio rework).

```bash
python3 -c "import subprocess,numpy as n,sys; x=n.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-ac','1','-f','f32le','-'],capture_output=True).stdout,'f4'); w=4410; e=n.sqrt((x[:len(x)//w*w].reshape(-1,w)**2).mean(1)); print(' '.join(f'{v:.3f}' for v in e))" file.mp3
```

**The generator makes certain short hits silent.** A menu click and a 0.5 s mine beep came out at
peak 0.00, and `sfx-prep` would have “normalised” them into amplified background noise: the envelope
is checked **before** preparing. A hit where the sound arrives late (the star up at 0.8 s, inside a
1 s file) must be redone with “starting immediately” in the prompt (audio rework A5).

**Measuring a hit with the samples also requires disconnecting the pass-by voices** (`A._pass`): they
aren't beds, and the engines of nearby cars raised the floor by 0.005 rms only in the run with the
samples, that is exactly the difference being looked for (A4, `persone-census.scene`).

**ElevenLabs' free plan has a per-minute cap.** Launching twenty-one nodes of two takes each starts
twelve and refuses the others (`free_user`, nothing charged): launch in groups of 5-7 and wait for the
round to finish before the next (audio rework).

**A recorded sample weighs more than a synthetic one at the same rms.** A real metal impact lasts
1.6 s against the 0.3 of filtered noise, and a rear-end collision between two queued cars next to the
camera was enough to double the floor measured in the street. Frequent, small hits (bumpers, traffic
horns) must be kept well below the big ones: `impact` scales with `force^0.9`, not linearly (audio
rework).

**`node --check file.js` doesn't see all of a module's errors.** Without `package.json` a `.js` is
read as a script, and errors that only exist in modules get through: a `const` declared twice in the
same method gave `0` on the check and a page stuck on loading (the probe times out at boot, without
saying why). The `check-js.mjs` hook now passes the file on stdin with `--input-type=module`; by hand,
`node --check --input-type=module < file.js` (audio rework A3).

**A 14% ramp is a wall for slow vehicles** (§5.53). `vehicle.MAX_SLOPE` truncates the slope at 0.14 and
`SLOPE_G` 780 makes it 109 px/s² against: more than a tractor's acceleration (105). The first version
of the overpass (smoothstep, 420 px ramps) left them stopped halfway up with a queue behind. Whoever
designs a ramp or a pass should look at the `accel` of the slowest vehicle (`tractor`), not the
saloon's.

**An entity on the deck must be compared by `lz`, not by `level`** (§5.53). At the foot of the ramp,
whoever has already climbed (`level` 1, `lz` 2) and whoever is following still on the ground must
collide: filtering by level made them interpenetrate. `sameLevel` compares heights.

**Soft-light on a dark map turns it all white** (§5.55). The old texture's relief, laid in soft-light,
lightened streets and blocks like a fog: on the tiled map shadows and highlights are two separate veils.
And **with the map open the world is stopped**: `route.update` doesn't run, and the map calls it by
itself, or a point just placed stays without a route until it's closed.
