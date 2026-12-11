# Parameters for tuning

> §8 of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

## 8. Parameters to know for tuning

| What | Where | Current value |
| --- | --- | --- |
| Region sizes | `citygen.WORLD` · `busan` · `jeju` | Seoul 7200×7200 (margin 200) · Busan 6400×5600 · Jeju 5400×5400 |
| Playable regions · seed | `regions.createRegion` · `busan.BUSAN_SEED` · `jeju.JEJU_SEED` | Seoul 20260730 · Busan 20260807 · Jeju 20260808 |
| Regional cache | `main.regionCache` | geometry + texture, created on the first visit |
| Passenger stations | `city.transitStations` | Seoul 16 · Busan 7 · Jeju 7 |
| Metro entrance · use radius | `regions.ENTRANCE_W/H` · `metro.ENTRANCE_REACH` | 86×58 px stairway, rotated with the street front and solid · usable within 72 px, on foot only |
| Metro interior · action | `metro.buildStationFloor` · `ACTION_REACH` | 1080×720 px · exit/board within 48 px (train door +14) |
| Metro crowd and kiosk | `metro.buildPeople` · `KIOSK_PRICE` | 10 moving passengers + 1 shopkeeper · 김밥 and coffee ₩2,500, +22 HP and full stamina |
| Search for a free exit | `regions.freeArrival` | rings every 16 px, 16 directions, 56–144 px; fallback up to 168 px |
| Border collision band | `regions.BOUNDARY_DEPTH` | 64 px on all four sides |
| Intercity travel time | `main.travelTo` | Seoul↔Busan 1.25 h · every route involving Jeju 2 h |
| Seoul's outline | `districts.URBAN_BLOBS` | 12 blobs, radius 0.11–0.195 of the width |
| Tiled map | `maptiles.LEVELS` · `CACHE_MAX` · `FRAME_BUDGET_MS` | 0.05 · 0.16 · 0.4 · 1 px/px, 256 tiles · 180 cached · 7 ms per frame |
| Full map | `mapview.OPEN_SPAN` · `MAX_SCALE` · `HOLD_S` | 2600 world px on opening · maximum zoom 1.7 · 0.55 s to place a waypoint on touch |
| Navigator waypoints | `waypoints.MAX_WAYPOINTS` · `REACHED` | 5 · removed within 90 px |
| Minimap | `hud.MINIMAP_WORLD` · `MINIMAP_WORLD_FAST` | 1000 world px when stopped · 1700 at full speed |
| Regional water | `ground.drawRegionalWater` · `maptexture.drawWaterMask` | a sample every 12 px in the tiles · 240×240 grid on the map |
| City/countryside threshold | `citygen.RURAL_U` | 0.26 (below: only one arterial road in two) |
| Dirt roads in the countryside | `citygen.carveMesh` | 6% of non-arterial stretches |
| Sea: grid limit / shoreline | `districts.SEA.x1`, `citygen.QUAY_W`, `coastAt` | 0.185 · quay 128 px · shoreline up to 560 px further west |
| Platforms (airport, port) | `citygen.planPlatform` | spans between arterials: 2 bands in y for the airport, 1 for the port |
| Seoul's airport and port (current seed) | `city.airport` / `city.port` | 563×1514 · 563×1293 px |
| Piers and moorings | `citygen`, coast section | 4 at the port + 6 on the Han · 14 boats |
| Parked aircraft | `city.airSpots` | 3 turboprops + 3 helicopters |
| Gang territories | `citygen.TURF_ANCHORS` | 6, on existing yards and lots |
| Grid spacing | `districts.DISTRICTS[].grid.step` | 126–196 (Hongdae) … 330–480 (docks) |
| Superblocks / offsets | `districts.DISTRICTS[].grid` | `superblock` 0.20→0.60, `jog` 0.08→0.62 |
| Minimum block beside a dogleg | `citygen.planDoglegs` | `MIN_BLOCK` 62 |
| Wide span between two minor streets (§5.47) | `citygen.WIDE_SPAN` | 0.24, spacing ×1.55–1.9 |
| Neighbourhood grain: superblocks on one axis only (§5.47) | `citygen.GRAIN` | 0.85, noise at 1700 px |
| Offset multiplier (§5.47) | `citygen.JOG_BOOST` | 1.9 (cap 0.85): 9 offsets instead of 1 |
| Compound block: garden, car park or square (§5.47) | `citygen.COMPOSITE` | 0.36 on urban blocks ≥ 230×230 |
| Han bridge decks (§5.48) | `citygen.BRIDGE_DECK` / `BRIDGE_RAMP` / `BRIDGE_SIDE` | height 30, ramp 300 px, embankment 60 px |
| Relief shading (§5.48) | `ground.RELIEF_SLOPE` / `RELIEF_GAIN` / `RELIEF_HEIGHT` | 0.042 · 58 · 18 |
| Retaining wall (§5.48) | `ground.TERRACE_MIN` / `TERRACE_MAX_W` | height difference 9 · thickness 6–12 px |
| Encounters: reach, frequency of events, rewards, robbery star (§5.51) | `encounters.ENCOUNTER` | 46 px · every 40–80 s · bag snatching ₩20,000, breakdown ₩12,000, photo ₩3,000 · heat 12 |
| Temperaments: shares, aggression, distance, overtaking, horn (§5.50) | `traffic.TEMPER` | calm 22% · normal 63% · angry 15% |
| Motorcycle gangs: frequency, followers, spacing (§5.50) | `traffic.GANG` | every 40–85 s · 4–6 followers · 46 px |
| Curving Gyeongbu: chord, loops, sweeping bends (§5.49) | `korea.CURVE_STEP` / `CURVE_WAVE` / `CURVE_TURN` | 120 px · 240 (×1.6 at the control point) · 1100 |
| Leftover cut that becomes a park | `citygen.generateCity` | side < 64 px (above: a row of shops) |
| Through alley | `citygen.fillUrbanBlock` | blocks > 320 px, gap 38–54 |
| Height: plain / hills | `citygen.makeElevation` | 34 + noise ±31 / Namsan +110, Bukhansan +150 |
| Shading strength | `ground.RELIEF_SLOPE` / amplitude | 0.062 / ±44 (map: 0.07 / ±58) |
| Gravity on slopes | `vehicle.SLOPE_G` / `MAX_SLOPE` | 780 / 0.14 |
| Parallax strength | `camera.PROJ` | 880 (lower = more extrusion) |
| Shadow direction/length | `camera.SUN` | 0.5 / 0.66, scale 0.42 |
| Carriageway width | `citygen.genLines` | boulevard 144, street 76 |
| Lanes | `roadgraph.laneOffset` | 18/54 (boulevard), 19 (street) |
| Active traffic | `traffic.MAX_TRAFFIC` | 44 (× district density) — see §5.10 |
| Parked cars | `traffic.MAX_PARKED` | 24 |
| Clear space when stopped | `traffic.GAP_STOP` | 13 px between bumpers |
| Desired distance / responsiveness | `traffic.senseAhead` | `13 + v × 0.16` px · gain 2.6 |
| Space required beyond the junction | `traffic.boxBlocked` | half the junction + the whole body + 13 |
| Maximum courtesy at a junction | `traffic.driveAI` `ai.boxT` | 3.5 s, then it goes in anyway |
| Junction booking | `driveAI` (only nodes without lights) | expires after 0.6 s without renewal |
| Stopped too long → manoeuvre | `driveAI` `ai.stallT` | 9 s (the longest red lasts 7.7 s) |
| Traffic light cycle | `roadgraph.SIGNAL_CYCLE` / `YELLOW` | 15.5 s (green 6.75 per axis, amber 1) — measured in §5.12: 19 s is worse, 12 s is indistinguishable |
| Pedestrians | `pedestrians.BASE_MAX` | 62 (× district density) |
| Minimum slope for a stairway | `citygen.STAIR_GRADE` | 0.018 (→ 4 stairways with the current seed) |
| Weapon damage / rate of fire | `weapons.WEAPONS` | fists 15·0.34 · bat 46·0.52 · katana 92·0.4 · pistol 27·0.22 · shotgun 13×8·0.84 · SMG 15·0.075 · rifle 24·0.105 · sniper 145·1.35 · minigun 12·0.045 |
| Weapon bar rows (keys 1-6) | `weapons.WEAPON_SLOTS` | melee · pistol · shotgun · SMG+rifle · sniper+minigun · explosives |
| Sniper piercing | `weapons.WEAPONS.sniper.pierce` | 2 targets beyond the first (pedestrians only) |
| Scope: magnification and offset | `sniper.scope`, `player.SCOPE_LEAD/SCOPE_MAX` | 2.3 (zoom 1.12 → 0.49) · 0.5 capped at 300 px |
| Aim penalty without the scope | `player.attack` | spread × 9 |
| Minigun: spin-up and mobility | `minigun.spinUp` / `heavy` | 0.8 s · speed × 0.56 (no sprint) |
| Explosives: radius and damage | `weapons.WEAPONS` | grenade 155 px · 190 · fuse 2.2 s; mine 140 px · 220; molotov pool 78 px · 9.5 s · 26 dps |
| Explosion damage in a car | `projectiles.explode` | × 0.45 (on foot 1.0) |
| Flight of a throw | `projectiles` `GRAV`/`THROW_Z` | 620 px/s² · 150 (range = cursor distance, max `spec.range`) |
| Factory volumes | `audio.DEFAULT_MIX` | master 0.7 · effects 1 · ambience 0.8 · **music 0.7** · interface 0.75 · radio 0.8 |
| Music: tempo and level | `music.BPM` / `music.LEVEL` | theme 84 bpm at 0.85 · chase 148 bpm at 0.5 (× 0.72–1 with the stars) |
| Music: look-ahead and fade | `music.LOOKAHEAD` / `damp` in `update` | 0.25 s of scheduled notes · half-life 0.3 s (~1.9 s to change track) |
| Autosave: period and retry | `save.AUTO_EVERY` / `AUTO_RETRY` | 240 s · 20 s if the moment isn't good |
| Autosave: when it refuses | `save.canAutosave` | stars > 0 · HP ≤ 25 · dying · handcuffing in progress |
| Region in the save | `save.snapshot` / `apply` | `seoul` by default for older slots; restored synchronously before the coordinates |
| Title menu: camera orbit | `main.updateAttract` | radius 250 × 170 px, one orbit every ~40 s, zoom 0.92 |
| Mine trigger | `projectiles.updateMines` | vehicle 32 px · feet 18 px, arms at 62 px from whoever laid it |
| Fire damage tick | `projectiles.FIRE_TICK` | 0.34 s |
| Aim assist | `weapons.ASSIST_WINDOW` / `ASSIST_BEND` | cone 0.17 rad / max correction 0.09 rad |
| Drive-by penalty | `player.driveBy` | spread × 2.4, rate of fire × 1.5 |
| Armed thug: range and rate of fire | `pedestrians.GUN_RANGE`, `hostile` case | 330 px, one shot every 0.5-1.3 s |
| Health and time on the ground | `player.maxHp` / `DEATH_TIME` | 100 / 2.8 s |
| Star thresholds | `wanted.LEVEL_HEAT` | 10 · 24 · 52 · 92 · 145 |
| Weight of crimes | `wanted.CRIMES` | brawl 1.5 · shot 3 · theft 6/12 · officer wounded 12 · vehicle 18 · death 24 · officer killed 60 |
| Seconds unseen to lose a star | `wanted.COOL_TIME` | 7 · 11 · 15 · 20 · 26 |
| Heat drain below the first star | `wanted.update` | 0.6 per second |
| Units per level | `police.TIERS` | 3 officers → 2 squad cars → ramming → roadblocks+spikes → SWAT+helicopter |
| Patrol sight | `police.SEE_FOOT` / `SEE_CAR` | 470 / 640 px (with a clear line of sight) |
| Unit caps | `police.MAX_COPS`, `reinforce` | 10 (+6 from roadblocks) officers, `tier.cars + 3` squad cars |
| Police firing range | `police.COP_FIRE_RANGE` | 340 px |
| Helicopter searchlight and altitude | `police.BEAM_R` / `CHOPPER_Z` / `CHOPPER_HP` | 118 px / 210 / 260 |
| Flat tyres | `vehicle` `flatTires` | speed × 0.6, grip × 0.72, pull `flatPull` |
| Rate of laying roadblocks and spikes | `police.manageObstacles` | one every 7 s, alternating |
| Ground pickups | `pickups` density / `RESPAWN` | 0.4 per yard (87 in total in Seoul) / 55 s |
| Shopfront density | `citygen.placeShops` | `signDensity × 0.55` (240 shops, 658 venues in Seoul), a door every 80 px |
| Businesses per building | `citygen.makeShop` | `1 + (h3d − 30) / 46`, maximum 4 |
| Size of an interior | `interiors.buildInterior` | footprint × 1.8, limited to 300-470 × 260-390 |
| Walls and stairwells | `interiors` `WALL` / `STAIR_W×H` / `DOOR_W` | 12 · 58×78 · 54 |
| Door and counter radius | `shops` `DOOR_REACH` / `DESK_REACH` | 34 px / 54 px |
| Starting cash · till · clinic bill | `player.money` · `interiors` · `main.respawnPlayer` | ₩60,000 · ₩20,000-90,000 · 25% of cash |
| Body shop and change of clothes | `shops` `GARAGE_PRICE` / `OUTFIT_PRICE` | ₩30,000 · ₩40,000 (−1 star) |
| Weapon prices | `weapons.WEAPONS` `price`/`ammoPrice` | pistol 65k · shotgun 145k · SMG 240k · rifle 380k · sniper 620k · minigun 1.25M |
| Pawnshop buyback | `shops.stockFor` `pawn` case | 45% of the price |
| Weight of a robbery | `wanted.CRIMES.rob` | 22 (one star) |
| Zoom inside an interior | `shops.roomZoom` | fit to the floor, limited to 1.15-2.6 |
| Length of a day · start time | `daycycle.DAY_SECONDS` · `DayCycle` | 24 real minutes (1 clock minute per second) · starts at 8:24 |
| Light colour and strength, hour by hour | `daycycle.KEYS` | 11 keys: `amb`+`k` (tint), `warm`+`w` (warm veil), `sx`/`sy` (shadow), `sh` (opacity) |
| Artificial lights switching on | `daycycle.lampsAt` | 0 until 17:00, 1 from 19:30 to 5:00; `isNight` = `lamps > 0.5` |
| Overcast sky tint | `daycycle.SLATE` · `apply` | `#8e96a4`, weighted `cloudiness × 0.62` |
| Duration of weather conditions | `daycycle.WEATHERS[].hours` | clear 7-22 h · cloudy 5-16 · rain 4-12 · storm 2-6 (game hours) |
| Transition between two conditions | `daycycle.updateWeather` | 25 s |
| Tarmac drying | `daycycle.update` (`wet`) | measured: wet in 4.4 s, dry in 30 s |
| Sun rotation step | `scene.SUN_STEP` / `SHADOW_K` | 0.055 (one notch every 30-50 real s) / 0.84 |
| Drops drawn in a storm | `scene.RAIN_DROPS` | 340 strokes in a single path |
| Grip and braking in the wet | `vehicle.updateVehicle` | grip × (1 − wet·0.17), brake × (1 − wet·0.14) |
| Police sight in the dark and rain | `police.visionScale` | × (1 − lamps·0.26) × (1 − rain·0.20) |
| Population by time of day | `daycycle.trafficScale` / `pedScale` | evening peak ×1.15 · dead of night ×0.34 and ×0.2 · rain −18% and −55% |
| Pedestrians with umbrellas | `pedestrians.createPed` | 62%, tint among 6 (`UMBRELLAS`) |
| Venue opening hours | `interiors.BUSINESSES[].open` | `[opens, closes]`, `[0,24]` = always; 편의점 · 병원 · 주택 never close |
| Terrain tiles | `ground.TILE` / `MAX_TILES` | 512 px / 96 |
| Flight: climb, ceiling, rotation speed | `sprites.VEHICLE_TYPES` `climb`/`ceiling`/`rotate` | helicopter 130 · 400 · from standstill; turboprop 105 · 460 · 250 px/s |
| Hard landing / ground effect | `vehicle.HARD_LANDING`, `updateAircraft` | over 150 px/s of descent it breaks; with a commanded descent below 60 px it's damped to 140 |
| Stall drop | `vehicle.GRAV_AIR` | 210 px/s² (wings below `rotate × 0.8`) |
| Boats: grip and speed | `VEHICLE_TYPES.boat` / `.ferry` | 0.34 · 400 px/s ; 0.26 · 215 px/s |
| Boat pushed off the shore | `vehicle.resolveMarine` | 190 px/s towards the water, sampled at 46 px in 8 directions |
| A land vehicle sinking | `vehicle.sink` | 0.75 s in the water, then `onVehicleSunk` |
| Guards per territory · spawn radius | `pedestrians.spawnTurf` | max 4 · at least 300 px from the player |
| Provoking a gang | `pedestrians.watchTurfs` | a weapon other than fists **or** wanted ≥ 1 star |
| **— leftovers (§5.12) —** | | |
| Police stations | `citygen`, "Commissariati" section | one per urban district (4 with the current seed), more than 420 px from the hospital |
| Station radius for spawning | `police.STATION_REACH` | 1600 px (beyond, it falls back to the ring) |
| Siege: officers around the door / squad cars / reinforcements | `police.siegeCop` · `siegeCar` · `siege` | 60-220 px · in the lane, 52 px past the door and one every 78 · one every 1.4 s |
| Recalling the crew | `police.RECALL_FAR` / `RECALL_LOST` / `RECALL_R` / `RECALL_GIVEUP` / `BOARD_R` | 750 px · 5 s · 260 px · 12 s · 30 px |
| Patrol boats | `police.MAX_BOATS` / `MARINE_LEVEL` · `sprites.VEHICLE_TYPES.patrol` | max 2 · from 3 stars, only in the water or in a boat · 104×34, 355 px/s, grip 0.33, 190 HP |
| Early helicopter | `police.updateChopper` (`offT`) | 3 stars if flying or in a boat (6 s memory), 5 otherwise |
| SWAT grenade | `police.NADE_MIN` / `NADE_MAX` / `NADE_CD` / `NADE_GAP` | 200-430 px · 9 s per officer · 5 s per squad · max 1 in flight |
| Engagement distance on foot | `police.copBehavior` | SWAT 190-320 px, uniform 120-240 px |
| Spikes on civilian traffic | `police.SPIKE_WATCH` / `SPIKE_SLICE` | 700 px · 6 vehicles per frame in rotation, 3 points per body |
| Weight of an explosive throw | `wanted.CRIMES.blast` | 6 (two grenades = one star) |
| Pedestrians taking shelter | `pedestrians.RAIN_SHELTER` / `SHELTER_REACH` / `SHELTER_MAX` / `RAIN_HURRY` | 0.35 · 340 px · 40 s · ×(1 + rain × 0.12) |
| Who takes shelter | `pedestrians.createPed` `shy` | 75% of those without an umbrella (≈28% of the total) |
| Rain putting out pools / washing blood | `projectiles.RAIN_DOUSE` · `fx.WASH_RATE` | `1 + rain² × 3.6` (9.7 / 4.6 / 2.1 s) · 0.05 opacity per second × rain |
| Fire spreading | `projectiles.MAX_FIRES` / `SPREAD_EVERY` / `SPREAD_LIFE` / `SPREAD_R` / `RAIN_STOP` | 22 pools · 0.9 s · life × 0.62 · radius × 0.86 · rain 0.35 |
| A car setting the tarmac on fire | `projectiles.updateFires` | below 45% of its bodywork, 50% per tick |
| Minigun: heat | `player.HEAT_TIME` / `HEAT_COOL` / `HEAT_OK` / `HEAT_GRACE` | 4.5 s of burst (100 shots) · 0.16/s · restarts at 0.35 · 0.35 s of breathing room |
| Sliding on foot in the wet | `player.WET_SLIDE` | 0.6 (half-life 0.055 → 0.088 s) |
| Market per district | `shops.MARKETS` · `MARKET_BASE` | 7 districts × weapons/ammo/goods/cars + buyback · ×1 and 45% the reference |
| Price rounding | `shops.roundPrice` | ₩100 below 20k, ₩500 above |
| Value of a vehicle · delivery | `shops.CAR_VALUE` · `vehiclePrice` · `SELL_REACH` | scooter 18k … sports car 210k … turboprop 900k · `0.35 + 0.65 × hp/maxHp`, tyres ×0.88 · 108 px, stopped below 24 px/s |
| Gang discounts | `shops.GANG_GUNS` / `SMUGGLE` / `CHOP` / `FENCE_BONUS` / `FENCE_CAP` | 0.88 · 1.18 · 1.42 · +0.14 · cap 0.56 (keeps the chain at a loss) |
| A gang stall's radius | `shops.DEAL_REACH` | 54 px on foot, 108 at the wheel (철마파) |
| Replacing the 거래책 | `pedestrians.DEALER_WAIT` · `canDeal` | 18 s if you took him down, immediately if streaming took him away · fence + 80 px |
| Silent alarm | `shops.ALARM_DELAY` · `updateAlarm` | 17 s · `rob × 0.55` ≈ 12 heat (22 + 12 = second star) |
| Passing customers, hour by hour | `interiors.RUSH` · `crowd()` | a fraction of `biz.crowd` by time band, 13 types of venue · `crowd + 2` places |
| Back exit | `interiors.BACK_W` · `shops.backDoorSpot` / `SIDE_SCAN` | 44 px at the end of the back wall · outside 18-60 px, sideways up to ±124 (61 shops out of 240) |
| Sleep | `shops.sleepTarget` · `sleep` · `daycycle.advance` | 06:30 or 20:00 · forbidden from 3 stars · steps of 5 real s |
| Light from an interior's door | `interiorscene.drawDoorLight` | depth `34 + 78 × (1 − lamps)` px |
| Pickups in the countryside and on piers | `pickups.RURAL_TABLE` / `PIER_TABLE` / `placeRural` | 32% of fields · 85% of the port's piers, 30% of the Han landings (87 pickups in total in Seoul) |
| Canvas pixel limit | `main.MAX_PIXELS` | 2.9 M (scales the DPR) |
| **— audio (§5.13) —** | | |
| Hearing range · stereo panorama | `audio.HEAR` / `PAN_W` | 1500 px (nothing is built beyond) · 760 px of offset = all on one side |
| Short voice cap | `audio.MAX_VOICES` | 24 (never more than 20 in a minute of explosions) |
| Factory volumes | `audio.DEFAULT_MIX` · `localStorage` `seoul.audio` | master 0.7 · effects 1 · ambience 0.8 · interface 0.75 |
| Weapon timbre | `audio.GUN_TONE` · `gunTone(spec)` | 6 rows by hand; the other weapons derive it from damage and rate of fire |
| Urban background · rain · wind · sea | `audio.updateBeds` | `0.014 + urbanAt × 0.042` · `rain × 0.085` (0.028 indoors) · `0.008 + wind × 0.038` · 0.05 on the shoreline |
| Engine | `audio.updateVehicles` | base `64/√mass`, 3.4 fake gears, `0.028 + rpm × 0.036` |
| Vehicle samples (audio rework) | `audio.ENGINE` · `audio.SMP` | family and `pitch` per vehicle · levels per branch: engine 0.36 (`× 0.55 + rpm × 0.55`, +0.15 with throttle), traffic 1.6, siren 2.5, rotor 2, tyres 1 |
| Cross-fade of the two engine revs | `audio.engineSamples` | low rev `0.92 + (rpm−0.3) × 1.15`, high `0.78 + (rpm−0.3) × 0.5`, cross-fade between rpm 0.42 and 0.78 at constant power |
| Ambience samples (audio rework A2) | `audio.SMP` · `ROOM_TONE` | city 2.8 (countryside ×1.6), rain 7.5 (indoors ×0.8), wind 1.2, sea 3 · room tone 0.025-0.07 per type of venue, 0.02 the empty room, ×0.55 with the radio · thunder 0.5 / 0.4 / 0.24 |
| Weapon samples (audio rework A3) | `audio.GUN_SMP` · `SMP` · `MELEE_HIT` | per weapon on top of `GUN_TONE.gain`: pistol 0.85, shotgun 1, SMG 1, rifle 0.9, sniper 0.8 · `gun_far` × rumble² × 1.1 · minigun bed 1.5, barrels 2.6, fire 5 · long explosion from `size` 0.85 (×0.85) |
| Pass-by voices | `audio.PASS_VOICES` / `PASS_R` / `SMP.pass` | 3 cars within 560 px, each up to 0.5 · Doppler ±8% |
| Siren · rotor | `audio.updatePolice` | `0.022 + 0.04 × proximity`, ×1.6 max with the number · 0.06 (police) / 0.09 (yours) |
| Ducking during pause | `audio.updateBeds` (`duck`) | 22% on the beds, interface at full volume |
| Player footsteps | `audio.updateWalk` | one every 34 px travelled, above 18 px/s |
| **— radio (§5.14) —** | | |
| Station directory | `radio.DIRECTORY` · `QUERY` | 3 radio-browser.info mirrors, `countrycode=KR`, by votes, 6 s timeout |
| Stations kept | `radio.MAX_STATIONS` | 14 (out of 80 requested, after the codec and playlist filter) |
| Wait before connecting | `radio.TUNE_SETTLE` | 0.45 s (turning the dial doesn't open five connections) |
| Silent station | `radio.STALL_LIMIT` | 11 s without playable data → flagged `broken` and skipped |
| Volume | `audio.mix.radio` · `radio.contextGain` | 0.8 factory · full in the car, ×0.26 in a shop, ×0.4 paused |
| Venues with a radio | `interiors.BUSINESSES[].radio` | 편의점 · 약국 · 옷가게 · 분식 · 술집 · 당구장 |
| Your own stations | `localStorage` `seoul.radio.stations` | `[{name, url}]`, they take priority over the downloaded list |
| **— saving, arrest, bodywork (§5.15-5.17) —** | | |
| Save slots · key | `save.SLOTS` · `localStorage` `seoul.save.N` | 3 · version 1, seed 20260730 (a different seed is rejected) |
| Size of a slot · cost of a load | measured | 0.7 kB · 2.7 ms (fps unchanged) |
| Repopulating after a load | `save.apply` | `prewarm(40, 18)` vehicles and 40 pedestrians |
| Arrest: radius, time, decay | `police.BUST_R` / `BUST_TIME` | 46 px · 1.4 s · lost at twice the speed |
| Who arrests and when | `police.ARREST_LEVEL` / `BUST_HP` · `updateArrest` | up to 3 stars, only `kind: 'cop'`, with a melee weapon in hand **or** HP ≤ 25 — and **not** while you're using it (§5.21) |
| Cost of the cell | `main.bustPlayer` | 20% of cash (bail) · 6 clock hours · arsenal confiscated |
| Being run over on foot: threshold, damage, rate | `player.RUNOVER_SPEED` / `RUNOVER_DMG` / `RUNOVER_GAP` | 70 px/s (21 km/h) · `(v − 70) × 0.3` · one hit every 0.5 s |
| **— second round of leftovers (§5.21) —** | | |
| Pedestrian against a stationary body | `pedestrians.PED_R` / `CAR_LOOK` / `CAR_CLEAR` | radius 6 px (the player has 7) · looks 66 px ahead · passes 6 px wide |
| Which bodies are solid for a pedestrian | `pedestrians.updatePed` | only `!v.driver` and stopped (< 12 px/s): parked, abandoned, left there by the player |
| Pedestrian anti-jam valve | `pedestrians.STUCK_TIME` · `unstick` | 2.2 s below 28% of the desired speed, then the target changes |
| Acoustic spaces | `audio.SPACES` | `open` 0.7 s at 0.07 · `street` 1.2 s at 0.17 · `alley` 1.0 s at 0.36 · `room` 0.4 s at 0.28 |
| How the space is chosen | `audio.SPACE_EVERY` / `SPACE_NEAR` / `ALLEY_SIDES` | one reading every 0.3 s · walls within 115 px · alley on 3 sides out of 4 |
| Measured tail of a shot | `reverb-census.scene` | 192 · 248 · 457 · 632 ms (open · room · street · alley) |
| Distant shot: range and tail | `audio.FAR_RANGE` / `FAR_TAIL` | 900 px = maximum transformation · up to +0.6 s of tail; crack band −50%, peak −55% |
| Pedestrian voices | `audio.VOICES` · `pedestrians.VOICE_MIX` | 4 timbres (f0, two formants, rasp, tremolo) · weight per pedestrian type |
| Autosave generations | `save.AUTO_GENS` · `rotateAuto` | 3 (≈2 kB); 0 keeps the legacy key `seoul.save.auto` |
| Resisting arrest with a melee weapon | `player.SWING_RESIST` | 1.4 s after each hit (the bat's rate is 0.52 s); fists don't count |
| Exit of whoever flees a shop | `shops.spillOutside` | 30 px past the threshold, staggered by ±24 px · panic within 300 px |
| How much rest heals | `shops.REST_CAP` / `REST_PER_HOUR` | up to 70% of health · 9 points per hour slept |
| Guaranteed pawnshops | `citygen.ensurePawnShops` | one per district **that has shopfront buildings** (6 out of 7; only Gimpo is missing) |
| **— single map of Korea (§5.25) —** | | |
| World size | `korea.KOREA` | 16,800 × 24,000 px (the three cities keep their size) |
| Origins of the three cities | `korea.AREAS` | Seoul `(0, 0)` · Busan `(9600, 10400)` · Jeju `(3200, 17800)` |
| Gyeongbu expressway: position and carriageway | `korea.EXPRESSWAY_Y` / `EXPRESSWAY_W` | `y = 9200` · 144 px (arterial, two lanes each way) |
| Expressway junction window | `korea.addExpressway` | Seoul `x` 3400-6200 · Busan `x` 1500-4600 (local); a landmark on the stub moves the junction |
| Rest areas | `korea.addRestStops` | two, at 30% and 68% of the straight · 600×220 px, 150 px from the roadside |
| Relief blending at city edges | `korea.createKorea` | 560 px of blending between the countryside field and the regional field |
| Overpass: deck, ramps, sideways climbing threshold, clearance underneath (§5.53) | `overpass.DECK_Z` / `RAMP` / `EASE` / `STEP` / `PAD` | 40 px · 520 px with 20% transitions (maximum gradient ~9.6%, a tractor still climbs) · 10 px · 26 px beyond half the carriageway |
| Two things only touch if… (§5.53) | `overpass.LEVEL_GAP` | their `lz` are less than 16 px apart |
| Painted countryside fading | `ground.drawCountryside` | 128 px cells · 320 px of thinning near a city |
| World map | `maptexture.MAP_W` / `MAP_H` | 1200 × 1714 px (keeps the peninsula's ratio) |
| Carriageway index | `korea.roadIndex` | `SpatialGrid` at 420 px; `roadclearance` uses it if present |
| Dynamic grids | `main` · `DynamicGrid` | vehicles 150 px, pedestrians 120 px — emptied per touched cell, not reallocated |
| **— NPC life (§5.26) —** | | |
| Caps on piloted vehicles | `life.MAX_AIR` / `MAX_BOATS` | 2 aircraft · 3 boats around the player |
| Cruising altitudes | `life.PLANE_Z` / `HELI_Z` | wing 300-400 px · rotor 165-235 px (whoever takes off climbs there, doesn't stop at 250) |
| How often a flight and a boat | `life.airT` / `boatT` | 14-34 s · 6-16 s; airport movements win over fly-overs (65%) if a runway is within 3000 px |
| Boats' shore feeler | `life.driveMarine` | `130 + 0.35 × v` px ahead of the bow — see the pitfall: any longer and the Han becomes a gut |
| A boat's cruising and turning | `life.driveMarine` | 62% of top speed · 30% if the heading error exceeds 0.8 rad |
| Farm hands' shift | `life.workHours` · `MAX_FARMERS` | 6:00-19:00 · 8 in all, max 3 per rural block · 1 tractor |
| Gatherings | `life.MAX_CROWDS` · `startCrowd` | 2 at a time · 3-6 people recruited within 300 px · lasting 28-70 s · 40% queues in front of a shopfront |
| Who talks, and how often | `life.chatter` | one at a time, 1.1-2.2 s of speech bubble, changing every 1.6-3.4 s; sound only within 620 px and no more than one every 1.5-4 s |
| Street crime events | `life.MAX_EVENTS` · `eventT` · `EVENT_MIN`/`EVENT_MAX` | 2 at a time · one every 26-55 s · between 420 and 1200 px from the player, out of frame |
| Length of a shopfront robbery | `life.robTime` | 5-9 s; the squad car leaves 2 s after the robbery starts, the escape expires at 40 s |
| Where the getaway car waits | `life.getawaySpot` | a real bay within 340 px of the shopfront, otherwise a boulevard within 340 px; the six nearest shopfronts are tried |
| Calling the police in a gang war | `life.updateWar` | after 7 s of fire; the event dissolves 5 s after the last casualty (16 s if a squad car is on its way) |
| End of an event | `life.updateEvents` | beyond 3000 px from the player, or 150 s (60 after a car escape begins) |
| Streaming of whoever is inside an event | `pedestrians.stream` | `ring.despawn × 1.8`: a robber doesn't vanish mid-scene |
| Arrest of an NPC | `life.orderLawman` | below 45% health, within 30 px, for 1.4 s |

---
| **— campaign framework (§5.27) —** | | |
| Audio ducking per mode | `modes.MODES` | menu 0.22 · game 1 — and the radio has its own (`radioDuck`: menu 0.4), because it's the music the player chose |
| Save format version | `save.VERSION` | 2. It goes up when the **shape** of the data changes, and every step needs a row in `MIGRATIONS` |
| Cap on chained migrations | `save.migrate` | 32 steps: it's a safety net against a badly written chain, not a design limit |
| An actor's spawn radius | `actors.SPAWN_R` | 1400 px. Streaming's despawn ring is wider (`ring.despawn × 1.8`), and the difference is the hysteresis that stops it flickering |
| **— panels and cutscenes (§5.28) —** | | |
| Panel mode | `modes.MODES` (`cutscene`) | world 0.12 · radio 0 — nothing is happening out there, and the radio belongs to nobody until you get in a car |
| A sheet's rectangle | `panelkit.panelRect` | 16:9, at most 1180 px wide, 96 px of breathing room at the sides and 150 vertically |
| Cut between two panels | `cutscene.TRANS` | 0.26 s, full black halfway through |
| Skip fade | `cutscene.SKIP_FADE` | 0.6 s — deliberately longer than a cut: you leave on black, not with a jump |
| Opening theme | `music.BPM.intro` · `LEVEL.intro` | 60 bpm · 0.62 (between the title theme, 0.85, and the chase, 0.5) |
| Theme swell on the title | panel 28, `music` field | ×1.35. **The panel** declares it, not `music.js` |
| A head's grid | `pixelkit.HEAD_UNITS` | 24×24 cells. Eyes on row 12, eyebrows on 11, mouth on 17: expressions draw over them |
| Height of a full figure | `pixelkit.FIGURE_UNITS` | 50 cells (24 of head + 26 of body) |
| Scale of a pixel sprite | `pixelkit.unitScale` | **whole**, always: with a fractional scale some squares come out a pixel wider |
| Half bust in a speaking panel | `intro.bust` | ends at `0.62` of the height and takes up `0.46`: above the dialogue box |
| Light outline of the figures | `pixelkit.RIM` | `#4d5768`, **always on**: without it, the cast disappears into night backgrounds |
| **— missions, dialogue and 병원 (§5.29) —** | | |
| Save format version | `save.VERSION` | 3 (from 2 in §5.27): the campaign went in. The `2 → 3` step adds an empty `story`, which is exactly “the story hadn't started yet” |
| Weight of the story in the save | `missions.snapshot` | ~122 bytes halfway through the campaign: mission, phase, notebook and three lists |
| Dialogue mode | `modes.MODES` (`dialogue`) | world 0.4 · radio 0.5 — it ducks **less** than a cutscene, because the city stays on screen under the box |
| Guard on a dialogue's first key | `dialogue.update` | 0.25 s: without it, the `E` that opened it skips the first line |
| Reach of a mission point | `missions.POINT_REACH` | 58 px, as wide as a shop door (`shops.DOOR_REACH`): any narrower and you circle the objective without finding it |
| Tuesday's protection money | `m1.PIZZO_BILIARDO` · `m1.PIZZO_BAR` | ₩210,000 and ₩260,000. Put together they must stay **far below what's needed**: that's Chun-sik's line |
| The 철마파's box | `m2.PREZZO_CASSETTA` | ₩120,000, and you only pay if you have it: with no money the yard boss lets it go, and that's the third of the three ways |
| Length of the counter robbery | `m2` phase `rapina` | 3 s at the till, then off. Whoever wants to stop them does so in those three seconds |
| 병원 panel that closes by itself | `hospital.ward` (`hold`) | 7 s (11 and 13 for the long scenes): never something to skip by heart |
| Wakings with a panel | `hospital` | the 1st, the 3rd, the 10th and the first after M12. The others are a line at the end of the hospital's message |
| Death count | `stats.deaths` | **not a new counter**: it's the one the game has kept since §5.15, and both the 병원 and M12 read it |
| **— route on the map (§5.30) —** | | |
| Route recalculation | `route.RECALC` · `MOVED` · `TARGET_MOVED` | 0.4 s · 45 px of the player · 12 px of the blip. A **new** blip is plotted at once, without waiting for `RECALC`: half a second's delay on a phase change shows |
| Cost of a route | `route.solve` | 0.26 ms in the worst case (Seoul → Busan, 30 junctions) over 951 nodes and 1207 edges. Walking: 23 recalculations and 2.7 ms in twenty seconds |
| Arrow on the minimap's edge | `hud._drawMinimap` (`pad`) | 16 px inside the edge: the clip has rounded corners of radius 9, and an arrow resting on the corner gets cut in half |
| Thickness of the route line | `hud.drawRoutePath` (`width`) | 3 px on the minimap · 3.4 × zoom (up to 1.6) on the full map; dark border +2.6, dashes scrolling at `width × 9` px/s |
| A phase's second point on the map | `hud` · `mapview` | drawn only beyond 60 px from the blip: normally they coincide, and two overlapping diamonds are noise |
| **— persistent yards (§5.31) —** | | |
| Save format version | `save.VERSION` | 4 (from 3 in §5.29): the yards went in. The `3 → 4` step adds an empty table, which is exactly “no yard has ever changed hands” |
| Weight of the yards in the save | `turfs.snapshot` | 92 bytes with one yard taken and one envelope to collect; **0 rows** in a game that has never touched one |
| Taking a yard | `turfs.TAKE_TIME` | 6 s **inside the fence** with it clear. One of theirs still standing within 60 px of the edge pushes the bar back at twice the speed |
| A yard's envelope | `turfs.POT_PER_HOUR` · `POT_CAP_HOURS` | ₩2,000 per **game hour** (= one real minute), bent by `MARKETS[district].goods`, capped at ₩40,000 — the size of a shop's till, but without stars on your back |
| Threshold below which the envelope is left | `turfs.POT_MIN` | ₩1,500: below it, the hint says so and `E` doesn't pay |
| Price of a yard | `turfs.YARD_PRICE` | ₩320,000 × the neighbourhood's `goods`, rounded to 5,000. It pays for itself in three or four full envelopes, and it's the way **without deaths** |
| Clock jump the envelope doesn't count | `turfs.CLOCK_JUMP` | 26 hours: beyond that it isn't time passing, it's a load or a metro trip |
| Envelope key | `turfs.offerPot` | **`F`**, not `E`: `F` is already the money key, and `E` inside your own fence opens the gang's stall |
| **— 까치 on `91.45` (§5.32) —** | | |
| Save format version | `save.VERSION` | 5 (from 4 in §5.31): the radio calls went in. The `4 → 5` step adds three empty fields, which is exactly “that station didn't exist” |
| Weight of 까치 in the save | `kkachi.snapshot` | the ids of the calls aired plus two integers. The **heard** ones are one of the three conditions of ending C, the **missed** ones only appear in the credits |
| How often the predicates are checked | `kkachi.POLL` | 0.5 s, and **only while Kkachi can speak**: outside the car the table isn't evaluated |
| How long a line stays on screen | `kkachi.READ_BASE` · `READ_PER_CHAR` | 1.9 s + 42 ms per character, between 2.4 and 9 s. It's tuned on the **longest** line in the script, not the shortest |
| Static between two lines · final tail | `kkachi.GAP` · `TAIL` | 0.45 s · 1.1 s. Without the first, two lines in a row look like a panel |
| “Getting in the car” window | `kkachi.BOARD_WINDOW` | 12 s from when it can speak again — that is, from the car door **or** the dial: they're the same thing and count only once |
| Wait between two service lines | `kkachi.SERVICE_REST` | 75 s, and each line has its own `rest` (the cell 3600, the yard 600, the engine running 240, the net 1800) |
| Expiry of a story line | `kkachi.DIRECT_LIFE` | 240 s. Once expired nobody says it: it's rule 2 of the script applied to the plot |
| Static level | `audio.updateBeds` (`beds.kkachi`) | 0.02 under a line · 0.05 in the silences, times `mix.radio`. Measured: 0.016 and 0.04 against 0.05 for the urban background and 0.04 for the engine |
| “Full tank” threshold | `story/kkachi.PIENO` | ₩60,000, exactly the starting cash: line S11 comes out at the first purchase, not the first minute |
| Distance beyond which a lost yard is narrated | `story/kkachi.LONTANO` | 1200 px: closer than that you saw it happen, and the sign on the ground has already told you |
| **— the whole of Act I (§5.33) —** | | |
| Save format version | `save.VERSION` | 6 (from 5 in §5.32): the object you carry in your hands went in. The `5 → 6` step adds two empty fields, which is exactly “there was nothing to carry” |
| Tailing band | `tail.SPOT` · `tail.LOSE` | 132 px (three cars in a row) and 620 px (two tail lights becoming one). Nothing happens in between, and that's where the player has to stay |
| How long it takes to fail | `tail.SPOT_TIME` · `tail.LOSE_TIME` | 4.5 s too close · 6 s too far, and you **recover at double speed** (`tail.RECOVER` = 2): one missed light mustn't ruin a four-minute scene |
| What gets you noticed besides distance | `tail.update` | headlights on at night ×0.7 · sirens on you (2 stars) ×1 · **having bumped it yourself** ×1.4 — and only within 120 px, or a stranger's rear-ending would count |
| Picking up the dropped object | `carry.REACH` | 30 px, like a ground pickup (`pickups.REACH` is 26): you walk over it |
| M3 meeting and delivery | `m3.APPUNTAMENTO` · `CONSEGNA` · `RITIRO` | 03:20 · 04:00 · 04:06, with a `FINESTRA` of 0.6 h of allowed earliness before you're made to wait. Forty clock minutes are little more than one real minute (§5.11) |
| Where the volume drops on “turn it down” | `m3.ABBASSATO` | 0.12 on `mix.radio` and `mix.music`, and it **doesn't come back up by itself**: the player raises it from the mixer |
| 편의점 coffee in M3 | `m3.CAFFE` | ₩1,200, the same as in the clerk's line |
| Night at pier 7 | `m4.APPUNTAMENTO` | 22:40. Whoever arrives by day waits there, as at the Itaewon junction |
| The ambush at the port | `m4.AGGUATO` · `m4.CADE` | six men · Oh Se-jung falls after 16 s of shooting. The phase closes when at most one is left standing, or after 150 s |
| Stars for the boat escape | `m4` phase `barca` | raised to **three** if you aren't there already: they're what put the patrol boats in the water and the helicopter in the air (§5.5), and from three upwards they no longer handcuff you (§5.16) |
| Camera from the crane | `m4.ZOOM_GRU` · `m4.ZOOM_T` | 0.5 (the minimum allowed is 0.45) for 7 s, held with `camera.holdZoom`: without the lock the player closes it again the next frame |
| Overtaking and lanes | `traffic.OVERTAKE` · `LANE` | `true` · slide 1.1 lanes/s · mandatory within 700 px · optional beyond 200 px from the junction, leader ≥ 75 px/s slower, gap ≥ 180, 3 s between two changes · lane window 26 px (§5.34) |
| **— the street reacts (§5.36) —** | | |
| Giving way to sirens | `traffic.YIELD` | `on` turns everything off, including squad cars overtaking. `range` 430 px behind (oncoming 70%) · `band` 60 px of lateral offset · `hold` 1.4 s of courtesy · `slow` 100 px/s cap for whoever gives way · `bias` 7 px towards the kerb on single-lane streets · `nodeR` 330 px and `nodeHold` 4 s so as not to pull out of a junction towards the squad car |
| A squad car overtaking | `police.followRoads` | goes into the opposite lane (offset `-2·laneOffset`, at 120 px/s) only if the band is clear for `len/2 + 170 + 0.75·v` px; cap of 280 px/s while passing, otherwise the old brake at 60 |
| Pedestrian reactions | `pedestrians.PED_TUNE` | `react` (horns and sirens) and `crossSmart` (crossings) turn them off. `hornR` 240 px · `hornNear` 120 px · `sirenR` 320 px · `greenMargin` 1 s of red that must be left over after the crossing · `maxWait` 10 s beyond which nobody waits for green |
| Quick step | `p.hurryT` | ×2.0 instead of ×1.45 for 1.8 s after a horn, 3 s after a siren |
| **— life in the blocks (§5.39) —** | | |
| Pass seed | `blocklife.SALT` | `0x5eb1fe`, mixed with the block's position: one rng per block, independent of visiting order and of the main one |
| Weight of park types | `blocklife.PARK_TYPES[k].w` · `.min` | pond 1 · pitch 1.2 · 정자 0.9 · playground 1.1 · market 0.8 · allotments 1 · plaza 0.8 · woods 0.25; each identical neighbour within 900 px divides the weight by `1 + 3n` |
| Countryside themes | `blocklife.RURAL_THEMES` | weights per region (Jeju: orchard 3.2; Busan: greenhouses 2.2); 66% of plots follow the theme, 20% another, 14% stay as they are |
| No-go zone of gang yards | `blocklife.makeCtx` | the centre, 56% per side: that's where you clear and stay for six seconds |
| Street furniture | `blocklife.STREET_MIX` · 74 px step | probability per candidate = density deficit compared with Seoul × 1.1 (max 0.9); Seoul has a deficit of 0 |
| Signs | `blocklife.addSigns` | probability = sign deficit per building × 1.5 (max 0.9); up to 2 signs on the building facing the street, 1 on the others |
| Dead-end heads and stubs | `korea.TESTATA_LUNGHEZZA` · `SPUNTONE_MIN` | tarmac beyond a dead end's node = width + 44 px (a car turning round overhangs) · painted 44 px apron if the street ended on the node · below 40 px a stub isn't cut (§5.38) |
| Terrain around the cities | `ground.GROUND_BLEND` · `GROUND_RIM` · `GROUND_N` | 80 px of blending beyond the edge; the ramp starts 260 px inside and reaches grass 130 px inside · 17 samples per tile (§5.38) |
| Relief on the edge | `ground.RELIEF_EDGE` · `RELIEF_EDGE_MIN` · `korea.EDGE_BLEND` | shading at 10% on the edge, full at 800 px · height blending 1300 px (§5.38) |
| Han estuary | `ground.BLEND_FOCE` · `SEA_X0` | 260 px of river→sea blending · the western sea fades from x=-900 (§5.38) |


| Busan and Jeju (§5.41) | `busan.GRIDS` · `TERRACES` · `SEAM` · `HILLS` · `jeju.HALLA` · `JEJU_WORLD` | hand-made grids; 22 px terraces; western sea from y 1000 and eastern from y 2140; 300 px cone on 1500×600; island 7200×4800 |
| Network from traced lines | `netgen.staircase thr` · `carveBlocks minSize/steps` · `regionkit lotScale/gapScale` | thr ≥ 200 (arterial 230-250); 72 px and passes 200/100; 0.7-0.9 and 0.7 |
| Beach | `ground SHORE_R` | 120 px of sand/basalt from the shore |
| **— Act II, first half (§5.40) —** | | |
| How many yards Pyo asks for | `m5.CORTILI` | 3: two of the 흑사파's pass to the 철마파 at the start of the mission, plus the one Seoul already has |
| Cars to strip per yard | `m5.AUTO_PER_CORTILE` | 3, parked in the middle of the fence 40 px apart; a new one appears for each one wrecked or abandoned until three have been **sold** |
| Where the cars appear | `m5.RAGGIO_AUTO` | 900 px from the yard: any closer and you'd see them appear |
| Where the scene with Pyo starts · where the boy says goodbye | `m5.INGRESSO` · `m5.USCITA` | 170 px from the yard's centre · 210 px |
| Deaths in the yard phase for Pyo to notice | `m5.MORTI_PER_PYO` | 3: one extra line on the way back, no price going up |
| Meeting at the tower | `m6.APPUNTAMENTO` · `FINESTRA` · `CHIUSURA_ORE` | 14:00, with 0.6 h of allowed earliness, and **until 17:00**: after that the office isn't receiving and you wait for the next day |
| Silence after the 1992 line | `m6.SILENZIO` | 3 s with no panel, line or music, before the alarm |
| Where the door phase starts | `m6.ARRIVO` | 170 px from the tower's door |
| The saloon's stop at the 편의점 | `m6.SOSTA` | 3 s, then it sets off for the tower. Speed of the loop: 112 px/s (`avviaGiro`) |
| M6's tailing bands | `tail.SPOT` · `LOSE` | **those of §5.33**: 132 and 620 px. M6 doesn't pass its own |
| Files on the floor | `m6.DOCS` | seven, three of them useless and only one dated after the deed of transfer; they're at least 60 px from the stairs and 44 px from each other |
| Shooting inside the tower | `m6.controllaTorre` | three stars **while you're inside**: it closes the archive until 14:00 the next day |
| How much the 1992 line is worth to 까치 | `story/kkachi` `a2-riga` | 900 s of play after reading it |
| Radius of the call in front of Pyo | `story/kkachi.davantiAlCortile` | 520 px from the centre of the 황소파's yard |
| Radius within which Jo speaks | `story/visite` | 56 px, like M2's `joPoint` |
| Static on the Act II panels | `r2-1.bed.kkachi` · `m6-7.bed.kkachi` | 0.03 · 0.03. Measured on the master: rms 0.0048 and 0.0049 against 0.0030 for R2-2's empty kitchen, which has no bed |

| **— police and guards (§5.44) —** | | |
| Squad cars on an A* route | `police.CHASE.on` | `true`; off = the pure greedy from before |
| When the squad car follows A* | `CHASE.near` · `stall` | beyond 520 px from the target (it switches off below 364) · or after 3.5 s without getting 30 px closer |
| Route recalculation | `CHASE.moved` · `every` · `perFrame` | target moved by 160 px · 1 s ±20% · **one** calculation per frame for the whole police force |
| Guards escorting | `pedestrians.GUARD_TUNE.escort` · `max` | `true` · 4 |
| Escort ring | `GUARD_TUNE.ringMin` · `ringStep` | 90 px from the player, +14 px per guard; a fan behind you at ±0.8 and ±1.6 rad |
| End of the escort | `GUARD_TUNE.leave` | 70 px beyond the fence (hysteresis) |
| A hostile “is in the yard” · an officer is hostile | `GUARD_TUNE.foeMargin` · `copRange` | fence +70 px · only if the player is within 340 px, wanted, and not being handcuffed |
| Guards engaging | `GUARD_TUNE.hold` · `range` | 150 px · 330 px (`life.engage`) |
| Weight of non-arterial streets for squad cars | `CHASE.side` | 1.6. At 1 (pure A*) Busan was slower than greedy; 2.5 and 4 can't be told apart from 1.6 in the noise of six runs |

| **— G1b: the orange chairs, Chun-sik, Dulchae (§5.46) —** | | |
| Dulchae already seated · the narrator's hour · boarding | `terminale.DA` · `ORA` · `IMBARCO` | 02:30 · 03:31 (sitting down earlier winds the clock on to then) · 04:10 |
| The two seats | `terminale.FILA` · `SUO` · `MIO` | middle row · second and fifth seat: three chairs apart |
| Pace of whoever leaves | Dulchae's `baseSpeed` (hall · yard) | 52 · 58 px/s, i.e. 31 · 35 at the interiors' pace (0.6) |
| Dulchae can be hit | `hp` before and after M8's panels | 9999 · 30 (like any pedestrian) |
| Call 17's Gyeongbu | `story/kkachi.sullaGyeongbu` | outside the cities, ±400 px from the carriageway, beyond Seoul's exit |

| **— Act III, M9 and M10 (§5.43) —** | | |
| M9's dawn · window | `m9.ALBA` · `ALBA_DA`–`ALBA_A` | 05:10 · from 05:01 to 09:00 (after that, you wait for the next day) |
| Fog on the Gyeongbu | `m9.nebbia` | 0.82 at the first service area, zero halfway; `dayCycle.fog` follows at 0.35/s |
| Convoy | `CONVOGLIO_X` · `_DAVANTI` · `_VEL` · `SUPERATO` | leaves at x 9300 · 950 px ahead · 150 px/s · overtaken at 620 px |
| Roadblock at the entrance to Busan | `BLOCCO_RAGGIO` · stars | 1500 px · four (heat 92) |
| Passenger's line | `passenger` `BASE` · `PER_CHAR` · `MIN`–`MAX` · `GAP` | 1.7 s + 0.04 s per character, between 2.2 and 8 s · 0.5 s between two lines |
| Ko receives | `m10.KO_DA`–`KO_A` | 15:30–17:00 (he expects you at 16:00) |
| Race in the bay | `PARTENZA` · `RISATA_A` · `COLPO_DOPO` · `SOGLIA_SCAFO` | stars at 380 px from the pier · laughter at 1250 px from the bridge · shot 3.2 s later · hull never below 22 |
| Patrol boats' course | `boatnav` `CELL` · `SIDE` · `PYLON_MARGIN` | 96 px grid · water at 34 px on all four sides · pylons closed off at 60 px; recalculated every 0.45–0.75 s |
| Patrol boats' rubber-banding | `v.pace` | 1 + (d − 520)/1600, up to 1.3 |

| **— Act II, second half (§5.42) —** | | |
| M7's custody window | `m7.SERA` · midnight | you can get yourself arrested **from 20:00 to midnight**; before that you wait, after it “custody is closed” and you start again tomorrow evening. With `bustPlayer`'s six hours, release falls between 02:00 and 06:00 |
| Time of release · nine o'clock | `m7.USCITA` · `M7.finish` | 06:10 (`10-continuita.md`: Byeon dies at 06:40) · then 09:00, because panel 6 says so |
| Where the wait starts · where the closing starts | `m7.ARRIVO` · `m7.LONTANO` | 170 px from the police station · 130 px from the gate |
| Ha-eun and the single line | `m7.ATTESA_HAEUN` | 45 s free in the arrest phase; the number of hours is the real one (1-4) |
| The cell | `interiors.cells` | 138 px of cell above the bar, two cells of 174 px, solid partition and front; `shop.w/h` 210×150 → floor plan 378×270 |
| When M8's mission speaks | `m8.MATTINA` · `BUSTA` · `BUSTA_A` | 11:00 (window 10:30-12:00) · 13:45 (window until 15:30) |
| Thresholds for tailing on foot | `m8.SPOT` · `LOSE` | **62 and 360 px**, against 132 and 620 in §5.33 (`tail.begin` receives them) |
| In sight · tailing time | `m8.IN_VISTA` · `PEDINA_TEMPO` | 320 px: the tailing begins · 36 s, **and** within 520 px of the door: the other one notices anyway |
| Dulchae's speed | `m8.CAMMINA` · `CORRE` | 50 px/s (the crowd goes from 46 to 58) · 86 px/s: more than Jae-min's walk (74) and less than his sprint (126), for which he has stamina for ~4.5 s |
| When he slips away | `m8.SFUGGITO` · `SFUGGITO_TEMPO` | beyond 470 px for 6.5 s: the phase restarts from `cerca` |
| M8's crowd | `m8.PASSANTI` · `TEPPISTI` | 16 passers-by and 4 in black with no gang, on the block's ring (the actors' rng, not streaming's) |
| Stars at the break | `m8.rottura` | `wanted.add(26 - heat)`: two stars, with the radio giving the name |
| The blind courtyard | `m8.cortile` | 200×170 → floor plan 360×306, with no back exit; the sequence starts 1.3 s after entering |
| Search in a neighbourhood | `places.findShop` `level` · `visible` | floor preference (falls back to any) · district as the HUD reads it (`districtAt`) instead of the generation label |
| R3: the night | `r3.NOTTE` · `NOTTE_DA` · `NOTTE_A` | you wait until 23:00; it's valid from 22:30 to 03:00 |
| R3's dial | `r3-5.hold` | 5 s, with the static at 0.04 |
| Static on the M7 and R3 panels | `m7-2.bed` · `m7-3.bed` · `r3-1…r3-5.bed` | 0.03 · 0.045 · 0.02 · 0.035 · 0.035 · 0.03 · 0.04. Measured on the master: rms 0.0048 and 0.0070 (M7), from 0.0035 to 0.0063 (R3) against 0.0023 for silence; maximum peak 0.025 |
| Seven seconds on the platform | `metro.insideT` (`metroDwell` event) | 7 s from going down: the second half of call 13 triggers |
| Radius of call 13 · of call 16 | `story/kkachi.vicinoAllaMetro` · `a2-funerale` | 380 px from a Seoul stairway · 260 px from the funeral hall of Hongdae's hospital |
| Midnight without stars | `story/kkachi.DIECI_MINUTI` · `BUCO` | 600 s of play driving and without stars before 05:00; a gap of more than 20 s between two evaluations resets the count |
