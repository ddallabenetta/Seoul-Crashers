# Parametri per la messa a punto

> §8 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../HANDOFF.md).

## 8. Parametri da conoscere per la messa a punto

| Cosa | Dove | Valore attuale |
| --- | --- | --- |
| Dimensioni delle regioni | `citygen.WORLD` · `busan` · `jeju` | Seoul 7200×7200 (margine 200) · Busan 6400×5600 · Jeju 5400×5400 |
| Regioni giocabili · seed | `regions.createRegion` · `busan.BUSAN_SEED` · `jeju.JEJU_SEED` | Seoul 20260730 · Busan 20260807 · Jeju 20260808 |
| Cache regionale | `main.regionCache` | geometria + texture, create alla prima visita |
| Fermate passeggeri | `city.transitStations` | Seoul 16 · Busan 7 · Jeju 7 |
| Ingresso metro · raggio d'uso | `regions.ENTRANCE_W/H` · `metro.ENTRANCE_REACH` | scala 86×58 px, ruotata col fronte stradale e solida · uso entro 72 px, solo a piedi |
| Interno metro · azione | `metro.buildStationFloor` · `ACTION_REACH` | 1080×720 px · uscita/tabellone entro 48 px (porta treno +14) |
| Folla e chiosco metro | `metro.buildPeople` · `KIOSK_PRICE` | 10 passeggeri mobili + 1 negoziante · 김밥 e caffè ₩2.500, +22 HP e stamina piena |
| Ricerca uscita libera | `regions.freeArrival` | anelli ogni 16 px, 16 direzioni, 56–144 px; ripiego fino a 168 px |
| Fascia di collisione del confine | `regions.BOUNDARY_DEPTH` | 64 px su tutti e quattro i lati |
| Tempo di viaggio interurbano | `main.travelTo` | Seoul↔Busan 1,25 h · ogni tratta con Jeju 2 h |
| Sagoma di Seoul | `districts.URBAN_BLOBS` | 12 macchie, raggio 0.11–0.195 della larghezza |
| Carta a tasselli | `maptiles.LEVELS` · `CACHE_MAX` · `FRAME_BUDGET_MS` | 0,05 · 0,16 · 0,4 · 1 px/px, tasselli da 256 · 180 in cache · 7 ms a frame |
| Mappa piena | `mapview.OPEN_SPAN` · `MAX_SCALE` · `HOLD_S` | 2600 px di mondo all'apertura · zoom massimo 1,7 · 0,55 s per mettere un punto su touch |
| Punti del navigatore | `waypoints.MAX_WAYPOINTS` · `REACHED` | 5 · si tolgono entro 90 px |
| Minimappa | `hud.MINIMAP_WORLD` · `MINIMAP_WORLD_FAST` | 1000 px di mondo da fermi · 1700 a tutta velocità |
| Acqua regionale | `ground.drawRegionalWater` · `maptexture.drawWaterMask` | campione ogni 12 px nei tile · griglia 240×240 sulla carta |
| Soglia città/campagna | `citygen.RURAL_U` | 0.26 (sotto: solo una arteria su due) |
| Strade bianche in campagna | `citygen.carveMesh` | 6% dei tratti non arteriali |
| Mare: limite di maglia / battigia | `districts.SEA.x1`, `citygen.QUAY_W`, `coastAt` | 0.185 · banchina 128 px · battigia fino a 560 px più a ovest |
| Piattaforme (aeroporto, porto) | `citygen.planPlatform` | campate fra arterie: 2 bande in y l'aeroporto, 1 il porto |
| Aeroporto e porto di Seoul (seed attuale) | `city.airport` / `city.port` | 563×1514 · 563×1293 px |
| Moli e ormeggi | `citygen`, sezione costa | 4 al porto + 6 sul Han · 14 imbarcazioni |
| Velivoli parcheggiati | `city.airSpots` | 3 turboelica + 3 elicotteri |
| Territori delle bande | `citygen.TURF_ANCHORS` | 6, su cortili e piazzali già esistenti |
| Passo della maglia | `districts.DISTRICTS[].grid.step` | 126–196 (Hongdae) … 330–480 (moli) |
| Superblocchi / disassamenti | `districts.DISTRICTS[].grid` | `superblock` 0.20→0.60, `jog` 0.08→0.62 |
| Isolato minimo ai lati di un dogleg | `citygen.planDoglegs` | `MIN_BLOCK` 62 |
| Campata larga fra due vie secondarie (§5.47) | `citygen.WIDE_SPAN` | 0.24, passo ×1.55–1.9 |
| Grana del quartiere: superblocchi su un asse solo (§5.47) | `citygen.GRAIN` | 0.85, rumore a 1700 px |
| Moltiplicatore dei disassamenti (§5.47) | `citygen.JOG_BOOST` | 1.9 (tetto 0.85): 9 disassamenti invece di 1 |
| Isolato composto: giardino, parcheggio o piazza (§5.47) | `citygen.COMPOSITE` | 0.36 sugli isolati urbani ≥ 230×230 |
| Impalcato dei ponti sul Han (§5.48) | `citygen.BRIDGE_DECK` / `BRIDGE_RAMP` / `BRIDGE_SIDE` | quota 30, rampa 300 px, scarpata 60 px |
| Ombreggiatura del rilievo (§5.48) | `ground.RELIEF_SLOPE` / `RELIEF_GAIN` / `RELIEF_HEIGHT` | 0.042 · 58 · 18 |
| Muro di contenimento (§5.48) | `ground.TERRACE_MIN` / `TERRACE_MAX_W` | dislivello 9 · spessore 6–12 px |
| Incontri: portata, frequenza dei fatti, ricompense, stella della rapina (§5.51) | `encounters.ENCOUNTER` | 46 px · ogni 40–80 s · scippo ₩20.000, panne ₩12.000, foto ₩3.000 · calore 12 |
| Temperamenti: quote, aggressività, distanza, sorpasso, clacson (§5.50) | `traffic.TEMPER` | calmo 22% · normale 63% · arrabbiato 15% |
| Bande di moto: frequenza, gregari, spaziatura (§5.50) | `traffic.GANG` | ogni 40–85 s · 4–6 gregari · 46 px |
| Gyeongbu curva: corda, anse, curvoni (§5.49) | `korea.CURVE_STEP` / `CURVE_WAVE` / `CURVE_TURN` | 120 px · 240 (×1,6 al controllo) · 1100 |
| Ritaglio che diventa parco | `citygen.generateCity` | lato < 64 px (sopra: fila di negozi) |
| Vicolo passante | `citygen.fillUrbanBlock` | isolati > 320 px, fessura 38–54 |
| Quota: pianura / rilievi | `citygen.makeElevation` | 34 + rumore ±31 / Namsan +110, Bukhansan +150 |
| Forza dell'ombreggiatura | `ground.RELIEF_SLOPE` / ampiezza | 0.062 / ±44 (mappa: 0.07 / ±58) |
| Gravità in pendenza | `vehicle.SLOPE_G` / `MAX_SLOPE` | 780 / 0.14 |
| Forza della parallasse | `camera.PROJ` | 880 (più basso = più estrusione) |
| Direzione/lunghezza ombre | `camera.SUN` | 0.5 / 0.66, scala 0.42 |
| Larghezza carreggiate | `citygen.genLines` | boulevard 144, strada 76 |
| Corsie | `roadgraph.laneOffset` | 18/54 (boulevard), 19 (strada) |
| Traffico attivo | `traffic.MAX_TRAFFIC` | 44 (× densità distretto) — vedi §5.10 |
| Auto in sosta | `traffic.MAX_PARKED` | 24 |
| Spazio libero da fermi | `traffic.GAP_STOP` | 13 px fra i paraurti |
| Distanza voluta / reattività | `traffic.senseAhead` | `13 + v × 0.16` px · guadagno 2.6 |
| Spazio preteso oltre l'incrocio | `traffic.boxBlocked` | mezza giunzione + tutta la carrozzeria + 13 |
| Cortesia massima all'incrocio | `traffic.driveAI` `ai.boxT` | 3,5 s, poi si entra lo stesso |
| Prenotazione dell'incrocio | `driveAI` (solo nodi senza semaforo) | scade dopo 0,6 s senza rinnovo |
| Fermo troppo a lungo → manovra | `driveAI` `ai.stallT` | 9 s (il rosso più lungo dura 7,7 s) |
| Ciclo del semaforo | `roadgraph.SIGNAL_CYCLE` / `YELLOW` | 15,5 s (verde 6,75 per asse, giallo 1) — misurato in §5.12: 19 s è peggio, 12 s è indistinguibile |
| Pedoni | `pedestrians.BASE_MAX` | 62 (× densità distretto) |
| Pendenza minima per una scalinata | `citygen.STAIR_GRADE` | 0.018 (→ 4 scalinate con la seed attuale) |
| Danno / cadenza delle armi | `weapons.WEAPONS` | pugni 15·0.34 · mazza 46·0.52 · katana 92·0.4 · pistola 27·0.22 · pompa 13×8·0.84 · SMG 15·0.075 · fucile 24·0.105 · sniper 145·1.35 · minigun 12·0.045 |
| File della barra armi (tasti 1-6) | `weapons.WEAPON_SLOTS` | mischia · pistola · pompa · SMG+fucile · sniper+minigun · esplosivi |
| Perforazione del sniper | `weapons.WEAPONS.sniper.pierce` | 2 bersagli oltre il primo (solo pedoni) |
| Mirino: ingrandimento e scostamento | `sniper.scope`, `player.SCOPE_LEAD/SCOPE_MAX` | 2.3 (zoom 1.12 → 0.49) · 0.5 con tetto 300 px |
| Malus di mira senza mirino | `player.attack` | dispersione × 9 |
| Minigun: spin-up e mobilità | `minigun.spinUp` / `heavy` | 0.8 s · velocità × 0.56 (niente scatto) |
| Esplosivi: raggio e danno | `weapons.WEAPONS` | granata 155 px · 190 · miccia 2.2 s; mina 140 px · 220; molotov pozza 78 px · 9.5 s · 26 dps |
| Danno d'esplosione in auto | `projectiles.explode` | × 0.45 (a piedi 1.0) |
| Volo di un lancio | `projectiles` `GRAV`/`THROW_Z` | 620 px/s² · 150 (gittata = distanza del cursore, max `spec.range`) |
| Volumi di fabbrica | `audio.DEFAULT_MIX` | master 0.7 · effetti 1 · ambiente 0.8 · **musica 0.7** · interfaccia 0.75 · radio 0.8 |
| Musica: passo e livello | `music.BPM` / `music.LEVEL` | tema 84 bpm a 0.85 · caccia 148 bpm a 0.5 (× 0.72–1 con le stelle) |
| Musica: anticipo e dissolvenza | `music.LOOKAHEAD` / `damp` in `update` | 0,25 s di note programmate · mezza vita 0,3 s (~1,9 s per cambiare pezzo) |
| Autosave: periodo e ritenta | `save.AUTO_EVERY` / `AUTO_RETRY` | 240 s · 20 s se il momento non è buono |
| Autosave: quando si rifiuta | `save.canAutosave` | stelle > 0 · HP ≤ 25 · morente · manette in corso |
| Regione nel salvataggio | `save.snapshot` / `apply` | `seoul` di default per gli slot storici; ripristino sincrono prima delle coordinate |
| Menu iniziale: giro di camera | `main.updateAttract` | raggio 250 × 170 px, un giro ogni ~40 s, zoom 0.92 |
| Innesco della mina | `projectiles.updateMines` | veicolo 32 px · piedi 18 px, si arma a 62 px da chi l'ha posata |
| Tick di danno del fuoco | `projectiles.FIRE_TICK` | 0.34 s |
| Magnetismo di mira | `weapons.ASSIST_WINDOW` / `ASSIST_BEND` | cono 0.17 rad / correzione max 0.09 rad |
| Peggioramento del drive-by | `player.driveBy` | dispersione × 2.4, cadenza × 1.5 |
| Teppista armato: gittata e cadenza | `pedestrians.GUN_RANGE`, case `hostile` | 330 px, un colpo ogni 0.5-1.3 s |
| Salute e tempo a terra | `player.maxHp` / `DEATH_TIME` | 100 / 2.8 s |
| Soglie delle stelle | `wanted.LEVEL_HEAT` | 10 · 24 · 52 · 92 · 145 |
| Peso dei reati | `wanted.CRIMES` | rissa 1.5 · sparo 3 · furto 6/12 · agente ferito 12 · veicolo 18 · morto 24 · agente ucciso 60 |
| Secondi invisibili per perdere una stella | `wanted.COOL_TIME` | 7 · 11 · 15 · 20 · 26 |
| Scarico dell'heat sotto la prima stella | `wanted.update` | 0.6 al secondo |
| Unità per livello | `police.TIERS` | 3 agenti → 2 volanti → speroni → blocchi+chiodi → SWAT+elicottero |
| Vista delle pattuglie | `police.SEE_FOOT` / `SEE_CAR` | 470 / 640 px (con linea di vista libera) |
| Tetti delle unità | `police.MAX_COPS`, `reinforce` | 10 (+6 dai posti di blocco) agenti, `tier.cars + 3` volanti |
| Gittata di fuoco della polizia | `police.COP_FIRE_RANGE` | 340 px |
| Riflettore e quota dell'elicottero | `police.BEAM_R` / `CHOPPER_Z` / `CHOPPER_HP` | 118 px / 210 / 260 |
| Gomme a terra | `vehicle` `flatTires` | velocità × 0.6, grip × 0.72, tiraggio `flatPull` |
| Ritmo di posa di blocchi e chiodi | `police.manageObstacles` | uno ogni 7 s, alternati |
| Raccolte a terra | `pickups` densità / `RESPAWN` | 0.4 per cortile (87 totali a Seoul) / 55 s |
| Densità delle vetrine | `citygen.placeShops` | `signDensity × 0.55` (240 negozi, 658 locali a Seoul), una porta ogni 80 px |
| Attività per edificio | `citygen.makeShop` | `1 + (h3d − 30) / 46`, massimo 4 |
| Taglia di un interno | `interiors.buildInterior` | footprint × 1.8, limitato a 300-470 × 260-390 |
| Muri e vani scala | `interiors` `WALL` / `STAIR_W×H` / `DOOR_W` | 12 · 58×78 · 54 |
| Raggio della porta e del bancone | `shops` `DOOR_REACH` / `DESK_REACH` | 34 px / 54 px |
| Denaro iniziale · cassa · conto della clinica | `player.money` · `interiors` · `main.respawnPlayer` | ₩60.000 · ₩20.000-90.000 · 25% dei contanti |
| Officina e cambio d'abito | `shops` `GARAGE_PRICE` / `OUTFIT_PRICE` | ₩30.000 · ₩40.000 (−1 stella) |
| Prezzi delle armi | `weapons.WEAPONS` `price`/`ammoPrice` | pistola 65k · pompa 145k · SMG 240k · fucile 380k · sniper 620k · minigun 1.25M |
| Ricompra del banco dei pegni | `shops.stockFor` case `pawn` | 45% del prezzo |
| Peso della rapina | `wanted.CRIMES.rob` | 22 (una stella) |
| Zoom dentro un interno | `shops.roomZoom` | fit del piano, limitato a 1.15-2.6 |
| Durata di un giorno · ora d'inizio | `daycycle.DAY_SECONDS` · `DayCycle` | 24 minuti reali (1 min di orologio al secondo) · si parte alle 8:24 |
| Colore e forza della luce, ora per ora | `daycycle.KEYS` | 11 chiavi: `amb`+`k` (tinta), `warm`+`w` (velo caldo), `sx`/`sy` (ombra), `sh` (opacità) |
| Accensione delle luci artificiali | `daycycle.lampsAt` | 0 fino alle 17, 1 dalle 19:30 alle 5; `isNight` = `lamps > 0.5` |
| Tinta del cielo coperto | `daycycle.SLATE` · `apply` | `#8e96a4`, pesata `cloudiness × 0.62` |
| Durata delle condizioni di tempo | `daycycle.WEATHERS[].hours` | sereno 7-22 h · nuvoloso 5-16 · pioggia 4-12 · temporale 2-6 (ore di gioco) |
| Transizione fra due condizioni | `daycycle.updateWeather` | 25 s |
| Asciugatura dell'asfalto | `daycycle.update` (`wet`) | misurato: bagnato in 4,4 s, asciutto in 30 s |
| Passo di rotazione del sole | `scene.SUN_STEP` / `SHADOW_K` | 0.055 (una tacca ogni 30-50 s reali) / 0.84 |
| Gocce disegnate col temporale | `scene.RAIN_DROPS` | 340 tratti in un path solo |
| Aderenza e frenata sul bagnato | `vehicle.updateVehicle` | grip × (1 − wet·0.17), freno × (1 − wet·0.14) |
| Vista della polizia col buio e la pioggia | `police.visionScale` | × (1 − lamps·0.26) × (1 − rain·0.20) |
| Popolamento per fascia oraria | `daycycle.trafficScale` / `pedScale` | punta serale ×1.15 · notte fonda ×0.34 e ×0.2 · pioggia −18% e −55% |
| Pedoni con l'ombrello | `pedestrians.createPed` | 62%, tinta fra 6 (`UMBRELLAS`) |
| Orari dei locali | `interiors.BUSINESSES[].open` | `[apre, chiude]`, `[0,24]` = sempre; 편의점 · 병원 · 주택 non chiudono mai |
| Tile terreno | `ground.TILE` / `MAX_TILES` | 512 px / 96 |
| Volo: salita, tetto, velocità di rotazione | `sprites.VEHICLE_TYPES` `climb`/`ceiling`/`rotate` | elicottero 130 · 400 · da fermo; turboelica 105 · 460 · 250 px/s |
| Atterraggio duro / effetto suolo | `vehicle.HARD_LANDING`, `updateAircraft` | oltre 150 px/s di caduta si rompe; con discesa comandata sotto i 60 px si smorza a 140 |
| Caduta in stallo | `vehicle.GRAV_AIR` | 210 px/s² (ala sotto `rotate × 0.8`) |
| Imbarcazioni: grip e velocità | `VEHICLE_TYPES.boat` / `.ferry` | 0.34 · 400 px/s ; 0.26 · 215 px/s |
| Spinta a riva di una barca | `vehicle.resolveMarine` | 190 px/s verso l'acqua, campionata a 46 px su 8 direzioni |
| Affondamento di un mezzo di terra | `vehicle.sink` | 0.75 s in acqua, poi `onVehicleSunk` |
| Guardie per territorio · raggio di spawn | `pedestrians.spawnTurf` | max 4 · almeno 300 px dal giocatore |
| Provocazione di una banda | `pedestrians.watchTurfs` | arma diversa dai pugni **oppure** ricercato ≥ 1 stella |
| **— arretrati (§5.12) —** | | |
| Commissariati | `citygen`, sezione «Commissariati» | uno per distretto urbano (4 con la seed attuale), a più di 420 px dall'ospedale |
| Raggio del commissariato per lo spawn | `police.STATION_REACH` | 1600 px (oltre, si ricade sull'anello) |
| Assedio: agenti attorno alla porta / volanti / rinforzi | `police.siegeCop` · `siegeCar` · `siege` | 60-220 px · in corsia, 52 px oltre la porta e una ogni 78 · uno ogni 1,4 s |
| Richiamo dell'equipaggio | `police.RECALL_FAR` / `RECALL_LOST` / `RECALL_R` / `RECALL_GIVEUP` / `BOARD_R` | 750 px · 5 s · 260 px · 12 s · 30 px |
| Motovedette | `police.MAX_BOATS` / `MARINE_LEVEL` · `sprites.VEHICLE_TYPES.patrol` | max 2 · da 3 stelle, solo in acqua o in barca · 104×34, 355 px/s, grip 0,33, 190 HP |
| Elicottero anticipato | `police.updateChopper` (`offT`) | 3 stelle se in volo o in barca (memoria 6 s), 5 negli altri casi |
| Granata della SWAT | `police.NADE_MIN` / `NADE_MAX` / `NADE_CD` / `NADE_GAP` | 200-430 px · 9 s per agente · 5 s per la squadra · max 1 in volo |
| Distanza di ingaggio a piedi | `police.copBehavior` | SWAT 190-320 px, divisa 120-240 px |
| Chiodi sul traffico civile | `police.SPIKE_WATCH` / `SPIKE_SLICE` | 700 px · 6 veicoli per frame a rotazione, 3 punti per carrozzeria |
| Peso di un lancio esplosivo | `wanted.CRIMES.blast` | 6 (due granate = una stella) |
| Riparo dei pedoni | `pedestrians.RAIN_SHELTER` / `SHELTER_REACH` / `SHELTER_MAX` / `RAIN_HURRY` | 0.35 · 340 px · 40 s · ×(1 + rain × 0.12) |
| Chi si ripara | `pedestrians.createPed` `shy` | 75% di chi non ha l'ombrello (≈28% del totale) |
| Pioggia che spegne le pozze / lava il sangue | `projectiles.RAIN_DOUSE` · `fx.WASH_RATE` | `1 + rain² × 3.6` (9,7 / 4,6 / 2,1 s) · 0.05 di opacità al secondo × rain |
| Propagazione del fuoco | `projectiles.MAX_FIRES` / `SPREAD_EVERY` / `SPREAD_LIFE` / `SPREAD_R` / `RAIN_STOP` | 22 pozze · 0,9 s · vita × 0.62 · raggio × 0.86 · rain 0.35 |
| Auto che incendia l'asfalto | `projectiles.updateFires` | sotto il 45% della lamiera, 50% per tick |
| Minigun: calore | `player.HEAT_TIME` / `HEAT_COOL` / `HEAT_OK` / `HEAT_GRACE` | 4,5 s di raffica (100 colpi) · 0.16/s · riparte a 0.35 · 0,35 s di respiro |
| Scivolata a piedi sul bagnato | `player.WET_SLIDE` | 0.6 (dimezzamento 0.055 → 0.088 s) |
| Mercato per distretto | `shops.MARKETS` · `MARKET_BASE` | 7 distretti × armi/munizioni/generi/auto + ricompra · ×1 e 45% il riferimento |
| Arrotondamento dei prezzi | `shops.roundPrice` | 100₩ sotto i 20k, 500₩ sopra |
| Valore di un mezzo · consegna | `shops.CAR_VALUE` · `vehiclePrice` · `SELL_REACH` | scooter 18k … sportiva 210k … turboelica 900k · `0.35 + 0.65 × hp/maxHp`, gomme ×0.88 · 108 px, fermo sotto 24 px/s |
| Sconto delle bande | `shops.GANG_GUNS` / `SMUGGLE` / `CHOP` / `FENCE_BONUS` / `FENCE_CAP` | 0.88 · 1.18 · 1.42 · +0.14 · tetto 0.56 (tiene la catena in perdita) |
| Raggio del banco di una banda | `shops.DEAL_REACH` | 54 px a piedi, 108 al volante (철마파) |
| Rimpiazzo del 거래책 | `pedestrians.DEALER_WAIT` · `canDeal` | 18 s se lo hai steso, subito se l'ha portato via lo streaming · recinto + 80 px |
| Allarme silenzioso | `shops.ALARM_DELAY` · `updateAlarm` | 17 s · `rob × 0.55` ≈ 12 di heat (22 + 12 = seconda stella) |
| Gente di passaggio, ora per ora | `interiors.RUSH` · `crowd()` | frazione di `biz.crowd` per fasce, 13 tipi di locale · `crowd + 2` posti |
| Varco sul retro | `interiors.BACK_W` · `shops.backDoorSpot` / `SIDE_SCAN` | 44 px all'estremo del muro di fondo · fuori 18-60 px, di lato fino a ±124 (61 negozi su 240) |
| Sonno | `shops.sleepTarget` · `sleep` · `daycycle.advance` | 06:30 o 20:00 · vietato da 3 stelle · passi di 5 s reali |
| Luce dalla porta di un interno | `interiorscene.drawDoorLight` | profondità `34 + 78 × (1 − lamps)` px |
| Raccolte in campagna e sui moli | `pickups.RURAL_TABLE` / `PIER_TABLE` / `placeRural` | 32% dei campi · 85% dei moli del porto, 30% degli scali sul Han (87 raccolte totali a Seoul) |
| Limite pixel canvas | `main.MAX_PIXELS` | 2.9 M (scala il DPR) |
| **— audio (§5.13) —** | | |
| Portata dell'ascolto · panorama stereo | `audio.HEAR` / `PAN_W` | 1500 px (oltre non si costruisce) · 760 px di scarto = tutto da un lato |
| Tetto delle voci brevi | `audio.MAX_VOICES` | 24 (mai superate 20 in un minuto di esplosioni) |
| Volumi di fabbrica | `audio.DEFAULT_MIX` · `localStorage` `seoul.audio` | master 0.7 · effetti 1 · ambiente 0.8 · interfaccia 0.75 |
| Timbro delle armi | `audio.GUN_TONE` · `gunTone(spec)` | 6 righe a mano; le altre armi lo ricavano da danno e cadenza |
| Fondo urbano · pioggia · vento · mare | `audio.updateBeds` | `0.014 + urbanAt × 0.042` · `rain × 0.085` (0.028 dentro) · `0.008 + wind × 0.038` · 0.05 sulla battigia |
| Motore | `audio.updateVehicles` | base `64/√massa`, 3,4 marce finte, `0.028 + rpm × 0.036` |
| Campioni dei veicoli (rework audio) | `audio.ENGINE` · `audio.SMP` | famiglia e `pitch` per mezzo · livelli per ramo: motore 0.36 (`× 0.55 + rpm × 0.55`, +0.15 col gas), traffico 1.6, sirena 2.5, rotore 2, gomme 1 |
| Incrocio dei due giri del motore | `audio.engineSamples` | giro basso `0.92 + (rpm−0.3) × 1.15`, alto `0.78 + (rpm−0.3) × 0.5`, incrocio fra rpm 0.42 e 0.78 a potenza costante |
| Campioni d'ambiente (rework audio A2) | `audio.SMP` · `ROOM_TONE` | città 2.8 (campagna ×1.6), pioggia 7.5 (dentro ×0.8), vento 1.2, mare 3 · tono di stanza 0.025-0.07 per tipo di locale, 0.02 la stanza vuota, ×0.55 con la radio · tuoni 0.5 / 0.4 / 0.24 |
| Campioni delle armi (rework audio A3) | `audio.GUN_SMP` · `SMP` · `MELEE_HIT` | per arma sopra `GUN_TONE.gain`: pistola 0.85, pompa 1, SMG 1, fucile 0.9, precisione 0.8 · `gun_far` × rimbombo² × 1.1 · minigun a letto 1.5, canne 2.6, fuoco 5 · esplosione lunga da `size` 0.85 (×0.85) |
| Voci di passaggio | `audio.PASS_VOICES` / `PASS_R` / `SMP.pass` | 3 auto entro 560 px, ognuna fino a 0.5 · Doppler ±8% |
| Sirena · rotore | `audio.updatePolice` | `0.022 + 0.04 × vicinanza`, ×1.6 max col numero · 0.06 (polizia) / 0.09 (il tuo) |
| Attenuazione in pausa | `audio.updateBeds` (`duck`) | 22% sui letti, interfaccia a volume pieno |
| Passo del giocatore | `audio.updateWalk` | uno ogni 34 px percorsi, sopra 18 px/s |
| **— radio (§5.14) —** | | |
| Directory delle stazioni | `radio.DIRECTORY` · `QUERY` | 3 mirror di radio-browser.info, `countrycode=KR`, per voti, timeout 6 s |
| Stazioni tenute | `radio.MAX_STATIONS` | 14 (su 80 chieste, dopo il filtro su codec e playlist) |
| Attesa prima di agganciare | `radio.TUNE_SETTLE` | 0,45 s (scorrere la manopola non apre cinque connessioni) |
| Stazione muta | `radio.STALL_LIMIT` | 11 s senza dati suonabili → marchiata `broken` e saltata |
| Volume | `audio.mix.radio` · `radio.contextGain` | 0.8 di fabbrica · pieno in auto, ×0.26 nel negozio, ×0.4 in pausa |
| Locali con la radio | `interiors.BUSINESSES[].radio` | 편의점 · 약국 · 옷가게 · 분식 · 술집 · 당구장 |
| Stazioni proprie | `localStorage` `seoul.radio.stations` | `[{name, url}]`, hanno la precedenza sull'elenco scaricato |
| **— salvataggio, arresto, lamiera (§5.15-5.17) —** | | |
| Slot di salvataggio · chiave | `save.SLOTS` · `localStorage` `seoul.save.N` | 3 · versione 1, seed 20260730 (una seed diversa viene rifiutata) |
| Peso di uno slot · costo di un caricamento | misurato | 0,7 kB · 2,7 ms (fps invariati) |
| Ripopolamento dopo un caricamento | `save.apply` | `prewarm(40, 18)` veicoli e 40 pedoni |
| Fermo: raggio, tempo, decadenza | `police.BUST_R` / `BUST_TIME` | 46 px · 1,4 s · si perde al doppio della velocità |
| Chi arresta e quando | `police.ARREST_LEVEL` / `BUST_HP` · `updateArrest` | fino a 3 stelle, solo `kind: 'cop'`, con arma da mischia in pugno **oppure** HP ≤ 25 — e **non** mentre la stai usando (§5.21) |
| Costo della cella | `main.bustPlayer` | 20% dei contanti (cauzione) · 6 ore di orologio · arsenale confiscato |
| Investimento a piedi: soglia, danno, cadenza | `player.RUNOVER_SPEED` / `RUNOVER_DMG` / `RUNOVER_GAP` | 70 px/s (21 km/h) · `(v − 70) × 0.3` · un urto ogni 0,5 s |
| **— secondo giro di arretrati (§5.21) —** | | |
| Pedone contro una lamiera ferma | `pedestrians.PED_R` / `CAR_LOOK` / `CAR_CLEAR` | raggio 6 px (il giocatore ha 7) · si guarda 66 px avanti · si passa 6 px larghi |
| Quali lamiere sono solide per un pedone | `pedestrians.updatePed` | solo `!v.driver` e ferme (< 12 px/s): in sosta, abbandonate, lasciate lì dal giocatore |
| Valvola anti-incastro dei pedoni | `pedestrians.STUCK_TIME` · `unstick` | 2,2 s sotto il 28% della velocità voluta, poi si cambia obiettivo |
| Spazi acustici | `audio.SPACES` | `open` 0,7 s a 0.07 · `street` 1,2 s a 0.17 · `alley` 1,0 s a 0.36 · `room` 0,4 s a 0.28 |
| Come si sceglie lo spazio | `audio.SPACE_EVERY` / `SPACE_NEAR` / `ALLEY_SIDES` | una lettura ogni 0,3 s · muri entro 115 px · vicolo da 3 lati su 4 |
| Coda misurata di uno sparo | `reverb-census.scene` | 192 · 248 · 457 · 632 ms (aperto · stanza · strada · vicolo) |
| Sparo lontano: portata e coda | `audio.FAR_RANGE` / `FAR_TAIL` | 900 px = massima trasformazione · fino a +0,6 s di coda; banda del crack −50%, picco −55% |
| Voci dei pedoni | `audio.VOICES` · `pedestrians.VOICE_MIX` | 4 timbri (f0, due formanti, raschio, tremolo) · peso per tipo di pedone |
| Generazioni dell'autosave | `save.AUTO_GENS` · `rotateAuto` | 3 (≈2 kB); la 0 tiene la chiave storica `seoul.save.auto` |
| Resistenza all'arresto con un'arma da mischia | `player.SWING_RESIST` | 1,4 s dopo ogni colpo (la mazza ha cadenza 0,52 s); i pugni non contano |
| Uscita di chi scappa da un negozio | `shops.spillOutside` | 30 px oltre la soglia, sfalsati di ±24 px · panico entro 300 px |
| Quanto cura il riposo | `shops.REST_CAP` / `REST_PER_HOUR` | fino al 70% della salute · 9 punti per ora dormita |
| Banchi dei pegni garantiti | `citygen.ensurePawnShops` | uno per distretto **che abbia edifici da vetrina** (6 su 7; manca soltanto Gimpo) |
| **— mappa unica della Corea (§5.25) —** | | |
| Dimensione del mondo | `korea.KOREA` | 16.800 × 24.000 px (le tre città conservano la loro taglia) |
| Origini delle tre città | `korea.AREAS` | Seoul `(0, 0)` · Busan `(9600, 10400)` · Jeju `(3200, 17800)` |
| Autostrada Gyeongbu: quota e carreggiata | `korea.EXPRESSWAY_Y` / `EXPRESSWAY_W` | `y = 9200` · 144 px (arteria, due corsie per senso) |
| Finestra d'innesto dell'autostrada | `korea.addExpressway` | Seoul `x` 3400-6200 · Busan `x` 1500-4600 (locali); un landmark sullo stub sposta l'innesto |
| Aree di servizio | `korea.addRestStops` | due, al 30% e al 68% del rettilineo · 600×220 px a 150 px dal bordo strada |
| Raccordo del rilievo ai bordi città | `korea.createKorea` | 560 px di miscelazione fra campo di campagna e campo regionale |
| Cavalcavia: impalcato, rampe, soglia di salita di lato, franco sotto (§5.53) | `overpass.DECK_Z` / `RAMP` / `EASE` / `STEP` / `PAD` | 40 px · 520 px con raccordi al 20% (pendenza massima ~9,6%, un trattore sale ancora) · 10 px · 26 px oltre mezza carreggiata |
| Due cose si toccano solo se… (§5.53) | `overpass.LEVEL_GAP` | le loro `lz` distano meno di 16 px |
| Sfumatura della campagna dipinta | `ground.drawCountryside` | celle da 128 px · 320 px di diradamento vicino a una città |
| Carta del mondo | `maptexture.MAP_W` / `MAP_H` | 1200 × 1714 px (conserva il rapporto della penisola) |
| Indice delle carreggiate | `korea.roadIndex` | `SpatialGrid` a 420 px; `roadclearance` lo usa se c'è |
| Griglie dinamiche | `main` · `DynamicGrid` | veicoli 150 px, pedoni 120 px — si svuotano per cella toccata, non riallocando |
| **— vita degli NPC (§5.26) —** | | |
| Tetti dei mezzi pilotati | `life.MAX_AIR` / `MAX_BOATS` | 2 velivoli · 3 imbarcazioni attorno al giocatore |
| Quote di crociera | `life.PLANE_Z` / `HELI_Z` | ala 300-400 px · rotore 165-235 px (chi decolla ci sale, non si ferma a 250) |
| Ogni quanto un volo e una barca | `life.airT` / `boatT` | 14-34 s · 6-16 s; il movimento d'aeroporto vince sul sorvolo (65%) se una pista è entro 3000 px |
| Tastatore di riva delle barche | `life.driveMarine` | `130 + 0.35 × v` px avanti alla prua — vedi la trappola: più lungo e il Han diventa un budello |
| Crociera e virata di una barca | `life.driveMarine` | 62% della velocità massima · 30% se lo scarto di prua supera 0,8 rad |
| Turno dei braccianti | `life.workHours` · `MAX_FARMERS` | 6:00-19:00 · 8 in tutto, max 3 per isolato rurale · 1 trattore |
| Raduni | `life.MAX_CROWDS` · `startCrowd` | 2 alla volta · 3-6 persone reclutate entro 300 px · durata 28-70 s · 40% file davanti a una vetrina |
| Chi parla, e ogni quanto | `life.chatter` | uno per volta, 1,1-2,2 s di nuvoletta, cambio ogni 1,6-3,4 s; suono solo entro 620 px e non più di uno ogni 1,5-4 s |
| Fatti di cronaca | `life.MAX_EVENTS` · `eventT` · `EVENT_MIN`/`EVENT_MAX` | 2 alla volta · uno ogni 26-55 s · fra 420 e 1200 px dal giocatore, fuori inquadratura |
| Durata di una rapina alla vetrina | `life.robTime` | 5-9 s; la volante parte 2 s dopo l'inizio del colpo, la fuga scade a 40 s |
| Dove aspetta l'auto della fuga | `life.getawaySpot` | stallo vero entro 340 px dalla vetrina, altrimenti un boulevard entro 340 px; si provano le sei vetrine più vicine |
| Chiamata alla polizia in una guerra fra bande | `life.updateWar` | dopo 7 s di fuoco; l'evento si scioglie 5 s dopo l'ultimo caduto (16 s se una volante è in arrivo) |
| Fine di un fatto | `life.updateEvents` | oltre 3000 px dal giocatore, oppure 150 s (60 dopo l'inizio di una fuga in auto) |
| Streaming di chi è dentro un fatto | `pedestrians.stream` | `ring.despawn × 1,8`: un rapinatore non svanisce a metà scena |
| Arresto di un NPC | `life.orderLawman` | sotto il 45% della salute, a meno di 30 px, per 1,4 s |

---
| **— impianto della campagna (§5.27) —** | | |
| Abbassamento dell'audio per modalità | `modes.MODES` | menu 0,22 · gioco 1 — e la radio ha il suo (`radioDuck`: menu 0,4), perché è la musica che ha scelto il giocatore |
| Versione del formato di salvataggio | `save.VERSION` | 2. Si alza quando cambia la **forma** dei dati, e ogni scalino vuole una riga in `MIGRATIONS` |
| Tetto delle migrazioni in fila | `save.migrate` | 32 scalini: è una rete contro una catena scritta male, non un limite di progetto |
| Raggio di comparsa di un attore | `actors.SPAWN_R` | 1400 px. L'anello di despawn dello streaming è più largo (`ring.despawn × 1,8`), e la differenza è l'isteresi che gli impedisce di lampeggiare |
| **— pannelli e cutscene (§5.28) —** | | |
| Modalità dei pannelli | `modes.MODES` (`cutscene`) | mondo 0,12 · radio 0 — là fuori non sta succedendo niente, e la radio non è di nessuno finché non sali in macchina |
| Rettangolo di una tavola | `panelkit.panelRect` | 16:9, largo al massimo 1180 px, 96 px d'aria ai lati e 150 in verticale |
| Stacco fra due pannelli | `cutscene.TRANS` | 0,26 s, nero pieno a metà corsa |
| Dissolvenza del salto | `cutscene.SKIP_FADE` | 0,6 s — più lunga di uno stacco apposta: si esce su nero, non con un taglio |
| Tema dell'apertura | `music.BPM.intro` · `LEVEL.intro` | 60 bpm · 0,62 (fra il tema del titolo, 0,85, e la caccia, 0,5) |
| Rilancio del tema sul titolo | pannello 28, campo `music` | ×1,35. Lo dichiara **il pannello**, non `music.js` |
| Griglia di una testa | `pixelkit.HEAD_UNITS` | 24×24 celle. Occhi alla riga 12, sopracciglia alla 11, bocca alla 17: le espressioni ci scrivono sopra |
| Altezza di una figura intera | `pixelkit.FIGURE_UNITS` | 50 celle (24 di testa + 26 di corpo) |
| Scala di un pixel-sprite | `pixelkit.unitScale` | **intera**, sempre: con una scala frazionaria alcuni quadrati escono di un pixel più larghi |
| Mezzo busto in un pannello che parla | `intro.bust` | finisce a `0,62` dell'altezza e ne occupa `0,46`: sopra il riquadro delle battute |
| Contorno chiaro delle figure | `pixelkit.RIM` | `#4d5768`, **sempre acceso**: senza, il cast sparisce nei fondi notturni |
| **— missioni, dialoghi e 병원 (§5.29) —** | | |
| Versione del formato di salvataggio | `save.VERSION` | 3 (dal 2 del §5.27): ci è entrata la campagna. Lo scalino `2 → 3` aggiunge un `story` vuoto, che è esattamente «la storia non era ancora cominciata» |
| Peso della storia nel salvataggio | `missions.snapshot` | ~122 byte a metà campagna: missione, fase, taccuino e tre elenchi |
| Modalità del dialogo | `modes.MODES` (`dialogue`) | mondo 0,4 · radio 0,5 — si abbassa **meno** di una cutscene, perché la città resta a schermo sotto il riquadro |
| Guardia sul primo tasto di un dialogo | `dialogue.update` | 0,25 s: senza, la `E` con cui si è aperto salta la prima battuta |
| Portata di un punto di missione | `missions.POINT_REACH` | 58 px, larga come la porta di un negozio (`shops.DOOR_REACH`): più stretta e si gira attorno all'obiettivo senza trovarlo |
| Pizzo di martedì | `m1.PIZZO_BILIARDO` · `m1.PIZZO_BAR` | 210.000 ₩ e 260.000 ₩. Messi in fila devono restare **molto meno di quello che serve**: è la battuta di Chun-sik |
| La cassetta del 철마파 | `m2.PREZZO_CASSETTA` | 120.000 ₩, e si paga solo se si hanno: senza soldi il capocortile la lascia andare, ed è la terza delle tre strade |
| Durata della rapina al banco | `m2` fase `rapina` | 3 s al cassetto, poi via. Chi vuole fermarli li ferma in quei tre secondi |
| Pannello del 병원 che si chiude da solo | `hospital.ward` (`hold`) | 7 s (11 e 13 per le scene lunghe): mai qualcosa da saltare a memoria |
| Risvegli con un pannello | `hospital` | il 1°, il 3°, il 10° e il primo dopo M12. Gli altri sono una riga in coda al messaggio dell'ospedale |
| Conto delle morti | `stats.deaths` | **non è un contatore nuovo**: è quello che il gioco tiene dal §5.15, e lo leggono sia il 병원 sia M12 |
| **— itinerario sulla carta (§5.30) —** | | |
| Ricalcolo dell'itinerario | `route.RECALC` · `MOVED` · `TARGET_MOVED` | 0,4 s · 45 px del giocatore · 12 px del blip. Un blip **nuovo** si traccia subito, senza aspettare `RECALC`: mezzo secondo di ritardo su un cambio di fase si vede |
| Costo di un percorso | `route.solve` | 0,26 ms nel caso peggiore (Seoul → Busan, 30 incroci) su 951 nodi e 1207 archi. Camminando: 23 ricalcoli e 2,7 ms in venti secondi |
| Punta sul bordo della minimappa | `hud._drawMinimap` (`pad`) | 16 px dentro il bordo: il ritaglio ha gli angoli arrotondati di raggio 9 e una punta appoggiata al vertice si taglia a metà |
| Spessore della linea di percorso | `hud.drawRoutePath` (`width`) | 3 px sulla minimappa · 3,4 × zoom (fino a 1,6) sulla carta piena; bordo scuro +2,6, tratteggio che scorre a `width × 9` px/s |
| Secondo punto di una fase sulla carta | `hud` · `mapview` | disegnato solo oltre i 60 px dal blip: il caso normale è che coincidano, e due rombi sovrapposti sono rumore |
| **— cortili persistenti (§5.31) —** | | |
| Versione del formato di salvataggio | `save.VERSION` | 4 (dal 3 del §5.29): ci sono entrati i cortili. Lo scalino `3 → 4` aggiunge una tabella vuota, che è esattamente «nessun cortile ha mai cambiato padrone» |
| Peso dei cortili nel salvataggio | `turfs.snapshot` | 92 byte con un cortile preso e una busta da riscuotere; **0 righe** in una partita che non ne ha mai toccato uno |
| Presa di un cortile | `turfs.TAKE_TIME` | 6 s **dentro il recinto** e sgombro. Uno dei loro ancora in piedi entro 60 px dal bordo fa tornare indietro la barra al doppio della velocità |
| Busta di un cortile | `turfs.POT_PER_HOUR` · `POT_CAP_HOURS` | ₩2.000 per **ora di gioco** (= un minuto vero), piegati da `MARKETS[distretto].goods`, con tetto a ₩40.000 — la taglia della cassa di un negozio, ma senza stelle addosso |
| Soglia sotto cui la busta si lascia lì | `turfs.POT_MIN` | ₩1.500: sotto, il suggerimento lo dice e `E` non paga |
| Prezzo di un cortile | `turfs.YARD_PRICE` | ₩320.000 × `goods` del quartiere, arrotondati a 5.000. Si ripaga in tre o quattro buste piene, ed è la via **senza morti** |
| Salto d'orologio che la busta non conta | `turfs.CLOCK_JUMP` | 26 ore: oltre non è tempo passato, è un caricamento o un viaggio in metro |
| Tasto della busta | `turfs.offerPot` | **`F`**, non `E`: `F` è già il tasto dei soldi, e `E` dentro il proprio recinto apre il banco della banda |
| **— 까치 sulla `91.45` (§5.32) —** | | |
| Versione del formato di salvataggio | `save.VERSION` | 5 (dal 4 del §5.31): ci sono entrate le chiamate radio. Lo scalino `4 → 5` aggiunge tre campi vuoti, che è esattamente «quella stazione non esisteva» |
| Peso di 까치 nel salvataggio | `kkachi.snapshot` | gli id delle chiamate andate più due interi. Le **ascoltate** sono una delle tre condizioni del finale C, le **perse** compaiono solo nei titoli di coda |
| Ogni quanto si guardano i predicati | `kkachi.POLL` | 0,5 s, e **solo mentre Kkachi può parlare**: fuori dall'auto la tabella non si valuta |
| Durata di una battuta a schermo | `kkachi.READ_BASE` · `READ_PER_CHAR` | 1,9 s + 42 ms per carattere, fra 2,4 e 9 s. Si tara sulla battuta **più lunga** del copione, non sulla più corta |
| Fruscio fra due battute · coda finale | `kkachi.GAP` · `TAIL` | 0,45 s · 1,1 s. Senza il primo, due righe di fila sembrano un pannello |
| Finestra della «salita in macchina» | `kkachi.BOARD_WINDOW` | 12 s da quando torna a poter parlare — cioè dalla portiera **o** dalla manopola: sono la stessa cosa e si contano una volta sola |
| Attesa fra due righe di servizio | `kkachi.SERVICE_REST` | 75 s, e ogni riga ha il suo `rest` (la cella 3600, il cortile 600, il motore acceso 240, la rete 1800) |
| Scadenza di una battuta della storia | `kkachi.DIRECT_LIFE` | 240 s. Scaduta non la dice nessuno: è la regola 2 del copione applicata alla trama |
| Livello del fruscio | `audio.updateBeds` (`beds.kkachi`) | 0,02 sotto una battuta · 0,05 nei silenzi, per `mix.radio`. Misurati: 0,016 e 0,04 contro 0,05 del fondo urbano e 0,04 del motore |
| Soglia del «pieno» | `story/kkachi.PIENO` | ₩60.000, che sono esattamente i contanti di partenza: la riga S11 esce alla prima spesa, non al primo minuto |
| Distanza oltre cui un cortile perso si racconta | `story/kkachi.LONTANO` | 1200 px: sotto l'hai visto succedere, e te l'ha già detto il cartello a terra |
| **— l'Atto I completo (§5.33) —** | | |
| Versione del formato di salvataggio | `save.VERSION` | 6 (dal 5 del §5.32): ci è entrato l'oggetto che si porta in mano. Lo scalino `5 → 6` aggiunge due campi vuoti, che è esattamente «non c'era niente da avere in mano» |
| Fascia del pedinamento | `tail.SPOT` · `tail.LOSE` | 132 px (tre auto in fila) e 620 px (due fanalini che diventano uno). In mezzo non succede niente, ed è dove il giocatore deve stare |
| Quanto ci mette a fallire | `tail.SPOT_TIME` · `tail.LOSE_TIME` | 4,5 s troppo vicino · 6 s troppo lontano, e si **rientra al doppio** (`tail.RECOVER` = 2): un semaforo perso non deve rovinare una scena da quattro minuti |
| Cosa ti fa notare oltre alla distanza | `tail.update` | fari accesi di notte ×0,7 · sirene addosso (2 stelle) ×1 · **averla urtata tu** ×1,4 — e solo entro 120 px, o vale il tamponamento di un estraneo |
| Raccolta dell'oggetto caduto | `carry.REACH` | 30 px, come una raccolta a terra (`pickups.REACH` è 26): ci si passa sopra camminando |
| Appuntamento e consegna di M3 | `m3.APPUNTAMENTO` · `CONSEGNA` · `RITIRO` | 03:20 · 04:00 · 04:06, con `FINESTRA` 0,6 h di anticipo concesso prima di far aspettare. Quaranta minuti di orologio sono poco più di un minuto vero (§5.11) |
| Dove scende il volume all'«abbassa» | `m3.ABBASSATO` | 0,12 su `mix.radio` e `mix.music`, e **non risale da solo**: se lo rialza il giocatore dal mixer |
| Caffè del 편의점 in M3 | `m3.CAFFE` | ₩1.200, lo stesso della battuta del commesso |
| Notte del molo 7 | `m4.APPUNTAMENTO` | 22:40. Chi arriva di giorno aspetta lì, come all'incrocio di Itaewon |
| L'agguato del porto | `m4.AGGUATO` · `m4.CADE` | sei uomini · Oh Se-jung cade dopo 16 s di sparatoria. La fase si chiude quando ne resta in piedi al più uno, o dopo 150 s |
| Stelle della fuga in barca | `m4` fase `barca` | portate a **tre** se non ci si è già arrivati: sono quelle che mettono in acqua le motovedette e in aria l'elicottero (§5.5), e da tre in su non ti ammanettano più (§5.16) |
| Camera dalla gru | `m4.ZOOM_GRU` · `m4.ZOOM_T` | 0,5 (il minimo consentito è 0,45) per 7 s, tenuta con `camera.holdZoom`: senza il blocco il giocatore la richiude nel frame dopo |
| Sorpasso e corsia | `traffic.OVERTAKE` · `LANE` | `true` · slide 1,1 corsie/s · obbligatorio entro 700 px · facoltativo oltre 200 px dall'incrocio, leader ≥ 75 px/s più lento, gap ≥ 180, 3 s fra due cambi · finestra di corsia 26 px (§5.34) |
| **— la strada reagisce (§5.36) —** | | |
| Cedere il passo alle sirene | `traffic.YIELD` | `on` spegne tutto, anche il sorpasso delle volanti. `range` 430 px dietro (contromano 70%) · `band` 60 px di scarto laterale · `hold` 1,4 s di cortesia · `slow` 100 px/s di tetto per chi cede · `bias` 7 px verso il cordolo sulle strade a corsia singola · `nodeR` 330 px e `nodeHold` 4 s per non ripartire da un incrocio verso la volante |
| Sorpasso della volante | `police.followRoads` | passa dalla corsia opposta (scarto `-2·laneOffset`, a 120 px/s) solo se la fascia è libera per `len/2 + 170 + 0,75·v` px; tetto 280 px/s mentre passa, altrimenti il vecchio freno a 60 |
| Reazioni dei pedoni | `pedestrians.PED_TUNE` | `react` (clacson e sirene) e `crossSmart` (attraversamenti) li spengono. `hornR` 240 px · `hornNear` 120 px · `sirenR` 320 px · `greenMargin` 1 s di rosso che deve avanzare oltre la traversata · `maxWait` 10 s oltre cui non si aspetta il verde |
| Passo svelto | `p.hurryT` | ×2,0 al posto di ×1,45 per 1,8 s dopo un clacson, 3 s dopo una sirena |
| **— vita negli isolati (§5.39) —** | | |
| Seme del passo | `blocklife.SALT` | `0x5eb1fe`, mescolato con la posizione del blocco: un rng per blocco, indipendente dall'ordine di visita e da quello principale |
| Peso delle tipologie di parco | `blocklife.PARK_TYPES[k].w` · `.min` | stagno 1 · campo 1,2 · 정자 0,9 · giochi 1,1 · mercato 0,8 · orti 1 · piazzale 0,8 · bosco 0,25; ogni vicino uguale entro 900 px divide il peso per `1 + 3n` |
| Temi della campagna | `blocklife.RURAL_THEMES` | pesi per regione (Jeju: frutteto 3,2; Busan: serre 2,2); 66% degli appezzamenti segue il tema, 20% un altro, 14% resta com'è |
| Zona vietata dei cortili di banda | `blocklife.makeCtx` | il centro, 56% per lato: lì si sgombra e si resta sei secondi |
| Arredo urbano | `blocklife.STREET_MIX` · passo 74 px | probabilità per candidato = deficit di densità rispetto a Seoul × 1,1 (max 0,9); Seoul ha deficit 0 |
| Insegne | `blocklife.addSigns` | probabilità = deficit di insegne per edificio × 1,5 (max 0,9); fino a 2 insegne sul palazzo con lato strada, 1 sugli altri |
| Testate e spuntoni | `korea.TESTATA_LUNGHEZZA` · `SPUNTONE_MIN` | asfalto oltre il nodo di un vicolo cieco = larghezza + 44 px (l'auto che inverte sborda) · apron dipinto di 44 px se la via finiva sul nodo · sotto 40 px di spuntone non si taglia (§5.38) |
| Terreno attorno alle città | `ground.GROUND_BLEND` · `GROUND_RIM` · `GROUND_N` | 80 px di sfumatura oltre il bordo; la rampa comincia 260 px dentro e arriva a prato 130 px dentro · 17 campioni per tile (§5.38) |
| Rilievo sul bordo | `ground.RELIEF_EDGE` · `RELIEF_EDGE_MIN` · `korea.EDGE_BLEND` | ombreggiatura al 10% sul bordo, piena a 800 px · raccordo di quota 1300 px (§5.38) |
| Foce del Han | `ground.BLEND_FOCE` · `SEA_X0` | 260 px di sfumatura fiume→mare · il mare occidentale si sfuma da x=-900 (§5.38) |


| Busan e Jeju (§5.41) | `busan.GRIDS` · `TERRACES` · `SEAM` · `HILLS` · `jeju.HALLA` · `JEJU_WORLD` | griglie a mano; terrazze di 22 px; mare d'ovest da y 1000 e d'est da y 2140; cono 300 px su 1500×600; isola 7200×4800 |
| Rete da tracciati | `netgen.staircase thr` · `carveBlocks minSize/steps` · `regionkit lotScale/gapScale` | thr ≥ 200 (arteria 230-250); 72 px e passate 200/100; 0,7-0,9 e 0,7 |
| Spiaggia | `ground SHORE_R` | 120 px di sabbia/basalto dalla riva |
| **— l'Atto II, prima metà (§5.40) —** | | |
| Quanti cortili chiede Pyo | `m5.CORTILI` | 3: due degli 흑사파 passano al 철마파 all'inizio della missione, più quello che Seoul ha già |
| Auto da smontare per cortile | `m5.AUTO_PER_CORTILE` | 3, ferme nel mezzo del recinto a 40 px una dall'altra; ne nasce una nuova per ogni rovinata o abbandonata finché non ne sono state **vendute** tre |
| Dove nascono le auto | `m5.RAGGIO_AUTO` | 900 px dal cortile: più vicino di così non si vedono nascere |
| Dove comincia la scena con Pyo · dove saluta il ragazzo | `m5.INGRESSO` · `m5.USCITA` | 170 px dal centro del cortile · 210 px |
| Morti nella fase dei cortili per cui Pyo se ne accorge | `m5.MORTI_PER_PYO` | 3: una riga in più al ritorno, nessun prezzo che sale |
| Appuntamento della torre | `m6.APPUNTAMENTO` · `FINESTRA` · `CHIUSURA_ORE` | 14:00, con 0,6 h di anticipo concesso, e **fino alle 17**: oltre l'ufficio non riceve e si aspetta il giorno dopo |
| Silenzio dopo la riga del 1992 | `m6.SILENZIO` | 3 s senza pannello, battuta né musica, prima dell'allarme |
| Dove comincia la fase della porta | `m6.ARRIVO` | 170 px dalla porta della torre |
| Sosta della berlina al 편의점 | `m6.SOSTA` | 3 s, poi riparte per la torre. Velocità del giro: 112 px/s (`avviaGiro`) |
| Fasce del pedinamento di M6 | `tail.SPOT` · `LOSE` | **quelle di §5.33**: 132 e 620 px. M6 non ne passa di proprie |
| Faldoni sul piano | `m6.DOCS` | sette, di cui tre inutili e uno solo che esce dopo l'atto di cessione; stanno ad almeno 60 px dalle scale e a 44 px l'uno dall'altro |
| Sparare dentro la torre | `m6.controllaTorre` | tre stelle **mentre si è dentro**: chiude l'archivio fino alle 14:00 del giorno dopo |
| Quanto vale la riga del 1992 per 까치 | `story/kkachi` `a2-riga` | 900 s di gioco dopo la lettura |
| Raggio della chiamata davanti a Pyo | `story/kkachi.davantiAlCortile` | 520 px dal centro del cortile del 황소파 |
| Raggio con cui Jo parla | `story/visite` | 56 px, come `joPoint` di M2 |
| Fruscio dei pannelli dell'Atto II | `r2-1.bed.kkachi` · `m6-7.bed.kkachi` | 0,03 · 0,03. Misurati sul master: rms 0,0048 e 0,0049 contro 0,0030 della cucina vuota di R2-2, che non ha letto |

| **— polizia e guardie (§5.44) —** | | |
| Volanti su percorso A* | `police.CHASE.on` | `true`; spento = greedy puro di prima |
| Quando la volante segue l'A* | `CHASE.near` · `stall` | oltre 520 px dal bersaglio (si spegne sotto 364) · o dopo 3,5 s senza avvicinarsi di 30 px |
| Ricalcolo del percorso | `CHASE.moved` · `every` · `perFrame` | bersaglio spostato di 160 px · 1 s ±20% · **un** calcolo per frame per tutta la polizia |
| Guardie che scortano | `pedestrians.GUARD_TUNE.escort` · `max` | `true` · 4 |
| Corona della scorta | `GUARD_TUNE.ringMin` · `ringStep` | 90 px dal giocatore, +14 px a guardia; ventaglio dietro di te a ±0,8 e ±1,6 rad |
| Fine della scorta | `GUARD_TUNE.leave` | a 70 px oltre il recinto (isteresi) |
| Un ostile «è nel cortile» · un agente è ostile | `GUARD_TUNE.foeMargin` · `copRange` | recinto +70 px · solo se ha il giocatore a meno di 340 px, ricercato, e non sta ammanettando |
| Ingaggio delle guardie | `GUARD_TUNE.hold` · `range` | 150 px · 330 px (`life.engage`) |
| Peso delle vie non arteriali per le volanti | `CHASE.side` | 1,6. A 1 (A* puro) Busan era più lenta del greedy; 2,5 e 4 non si separano da 1,6 nel rumore di sei prove |

| **— G1b: le sedie arancioni, Chun-sik, Dulchae (§5.46) —** | | |
| Dulchae già seduto · l'ora del narratore · l'imbarco | `terminale.DA` · `ORA` · `IMBARCO` | 02:30 · 03:31 (sedersi prima fa girare l'orologio fin lì) · 04:10 |
| I due posti | `terminale.FILA` · `SUO` · `MIO` | fila di mezzo · secondo e quinto posto: tre sedie di distanza |
| Passo di chi se ne va | `baseSpeed` di Dulchae (sala · cortile) | 52 · 58 px/s, cioè 31 · 35 al passo degli interni (0,6) |
| Dulchae colpibile | `hp` prima e dopo i pannelli di M8 | 9999 · 30 (come un pedone qualunque) |
| La Gyeongbu della chiamata 17 | `story/kkachi.sullaGyeongbu` | fuori dalle città, ±400 px dalla carreggiata, oltre l'uscita di Seoul |

| **— l'Atto III, M9 e M10 (§5.43) —** | | |
| Alba di M9 · finestra | `m9.ALBA` · `ALBA_DA`–`ALBA_A` | 05:10 · da 05:01 alle 09:00 (dopo, si aspetta il giorno dopo) |
| Nebbia della Gyeongbu | `m9.nebbia` | 0,82 alla prima area di servizio, zero a metà strada; `dayCycle.fog` segue a 0,35/s |
| Convoglio | `CONVOGLIO_X` · `_DAVANTI` · `_VEL` · `SUPERATO` | parte a x 9300 · 950 px davanti · 150 px/s · superato a 620 px |
| Blocco all'ingresso di Busan | `BLOCCO_RAGGIO` · stelle | 1500 px · quattro (heat 92) |
| Riga del passeggero | `passenger` `BASE` · `PER_CHAR` · `MIN`–`MAX` · `GAP` | 1,7 s + 0,04 s a carattere, fra 2,2 e 8 s · 0,5 s fra due righe |
| Ko riceve | `m10.KO_DA`–`KO_A` | 15:30–17:00 (si aspetta le 16:00) |
| Corsa in baia | `PARTENZA` · `RISATA_A` · `COLPO_DOPO` · `SOGLIA_SCAFO` | stelle a 380 px dal molo · risata a 1250 px dal ponte · colpo 3,2 s dopo · scafo mai sotto 22 |
| Rotta delle motovedette | `boatnav` `CELL` · `SIDE` · `PYLON_MARGIN` | griglia 96 px · acqua a 34 px dai quattro lati · piloni chiusi a 60 px; ricalcolo ogni 0,45–0,75 s |
| Gomma elastica delle motovedette | `v.pace` | 1 + (d − 520)/1600, fino a 1,3 |

| **— l'Atto II, seconda metà (§5.42) —** | | |
| Fascia del fermo di M7 | `m7.SERA` · mezzanotte | si può farsi arrestare dalle **20:00 alla mezzanotte**; prima si aspetta, dopo «il fermo è chiuso» e si riparte da domani sera. Con le sei ore del `bustPlayer` l'uscita cade fra le 02 e le 06 |
| L'ora dell'uscita · le nove | `m7.USCITA` · `M7.finish` | 06:10 (`10-continuita.md`: Byeon muore alle 06:40) · poi 09:00, perché il pannello 6 lo dice |
| Dove comincia l'attesa · dove comincia la chiusura | `m7.ARRIVO` · `m7.LONTANO` | 170 px dal commissariato · 130 px dal cancello |
| Ha-eun e la riga sola | `m7.ATTESA_HAEUN` | 45 s da liberi nella fase dell'arresto; il numero di ore è quello vero (1-4) |
| La cella | `interiors.cells` | 138 px di cella sopra la sbarra, due celle da 174 px, divisorio e fronte solidi; `shop.w/h` 210×150 → pianta 378×270 |
| Quando parla la missione di M8 | `m8.MATTINA` · `BUSTA` · `BUSTA_A` | 11:00 (finestra 10:30-12) · 13:45 (finestra fino alle 15:30) |
| Soglie del pedinamento a piedi | `m8.SPOT` · `LOSE` | **62 e 360 px**, contro 132 e 620 di §5.33 (`tail.begin` le riceve) |
| In vista · tempo del pedinamento | `m8.IN_VISTA` · `PEDINA_TEMPO` | 320 px: comincia il pedinamento · 36 s, **e** a meno di 520 px dalla porta: l'altro si accorge lo stesso |
| Velocità di Dulchae | `m8.CAMMINA` · `CORRE` | 50 px/s (la folla va da 46 a 58) · 86 px/s: più del passo (74) e meno dello scatto (126) di Jae-min, che ha stamina per ~4,5 s |
| Quando sfugge | `m8.SFUGGITO` · `SFUGGITO_TEMPO` | oltre 470 px per 6,5 s: la fase riparte da `cerca` |
| La folla di M8 | `m8.PASSANTI` · `TEPPISTI` | 16 passanti e 4 in nero senza banda, sull'anello dell'isolato (rng degli attori, non quello dello streaming) |
| Stelle alla rottura | `m8.rottura` | `wanted.add(26 - heat)`: due stelle, con la radio che dà il nome |
| Il cortile cieco | `m8.cortile` | 200×170 → pianta 360×306, senza uscita sul retro; la sequenza parte 1,3 s dopo l'ingresso |
| Ricerca in quartiere | `places.findShop` `level` · `visible` | preferenza di piano (ripiega su qualunque) · distretto come lo legge l'HUD (`districtAt`) invece dell'etichetta di generazione |
| R3: la notte | `r3.NOTTE` · `NOTTE_DA` · `NOTTE_A` | si aspetta fino alle 23:00; vale dalle 22:30 alle 03:00 |
| Il quadrante di R3 | `r3-5.hold` | 5 s, con il fruscio a 0,04 |
| Fruscio dei pannelli di M7 e R3 | `m7-2.bed` · `m7-3.bed` · `r3-1…r3-5.bed` | 0,03 · 0,045 · 0,02 · 0,035 · 0,035 · 0,03 · 0,04. Misurati sul master: rms 0,0048 e 0,0070 (M7), da 0,0035 a 0,0063 (R3) contro 0,0023 del silenzio; picco massimo 0,025 |
| Sette secondi in banchina | `metro.insideT` (evento `metroDwell`) | 7 s dalla discesa: scatta la seconda metà della chiamata 13 |
| Raggio della chiamata 13 · della 16 | `story/kkachi.vicinoAllaMetro` · `a2-funerale` | 380 px da una scala di Seoul · 260 px dalla sala dell'ospedale di Hongdae |
| La mezzanotte senza stelle | `story/kkachi.DIECI_MINUTI` · `BUCO` | 600 s di gioco guidando e senza stelle prima delle 05:00; un buco di oltre 20 s fra due valutazioni azzera il conto |
