// Seoul Crashers — bootstrap and game loop.
import { Loop } from './core/loop.js';
import { Input } from './core/input.js';
import { Rng } from './core/rng.js';
import { Events } from './core/events.js';
import { resolveMode } from './core/modes.js';
import { AudioSystem } from './core/audio.js';
import { Radio } from './core/radio.js';
import { KkachiSystem } from './core/kkachi.js';
import { TailSystem } from './core/tail.js';
import { CarrySystem } from './core/carry.js';
import { PassengerSystem } from './core/passenger.js';
import { DynamicGrid } from './core/spatial.js';
import { KMH, clamp, dist } from './core/math.js';
import { createRegion, REGION_IDS } from './world/regions.js';
import { buildMapTexture } from './world/maptexture.js';
import { RouteGuide } from './world/route.js';
import { MapTiles } from './world/maptiles.js';
import { Waypoints } from './world/waypoints.js';
import { DayCycle } from './world/daycycle.js';
import { Camera } from './render/camera.js';
import { Scene } from './render/scene.js';
import { Fx } from './render/fx.js';
import { preloadSprites, VEHICLE_TYPES } from './render/sprites.js';
import { loadAssets } from './render/assets.js';
import { Player } from './entities/player.js';
import { TrafficSystem } from './entities/traffic.js';
import { PedestrianSystem } from './entities/pedestrians.js';
import { LifeSystem } from './entities/life.js';
import { EncounterSystem } from './entities/encounters.js';
import { ActorSystem } from './entities/actors.js';
import { PickupSystem } from './entities/pickups.js';
import { ProjectileSystem } from './entities/projectiles.js';
import { WantedSystem } from './entities/wanted.js';
import { PoliceSystem } from './entities/police.js';
import { ArrestSequence } from './entities/arrest.js';
import { ShopSystem, won } from './entities/shops.js';
import { TurfSystem } from './entities/turfs.js';
import { autosave, tickAutosave } from './core/save.js';
import { InteriorScene } from './render/interiorscene.js';
import { MetroScene } from './render/metroscene.js';
import { Hud } from './ui/hud.js';
import { MapView } from './ui/mapview.js';
import { PauseMenu } from './ui/menu.js';
import { StartMenu } from './ui/startmenu.js';
import { ShopMenu } from './ui/shopmenu.js';
import { MetroSystem } from './ui/metro.js';
import { Cutscene } from './ui/cutscene.js';
import { Credits } from './ui/credits.js';
import { MobileControls } from './ui/mobilecontrols.js';
import { Dialogue } from './ui/dialogue.js';
import { drawRadioCall } from './ui/radiocall.js';
import { drawPassengerCall } from './ui/passengercall.js';
import { MissionSystem } from './core/missions.js';
import { INTRO, handoff } from './story/intro.js';
import { registerCampaign, beginCampaign } from './story/campaign.js';

const MAX_PIXELS = 2_900_000;
// Inside a building there's no traffic: the vehicle grid is rebuilt empty
// instead of adding a branch to every query.
const NO_VEHICLES = [];

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = new Camera();
    this.input = new Input(canvas);
    // The touch controls are a DOM adapter: when there's no coarse
    // pointer they stay invisible and don't change the desktop path.
    this.mobileControls = new MobileControls(this);
    this.rng = new Rng(20260730);
    // The bus: the world's events pass through here, and the missions and
    // Kkachi's table subscribe to it instead of rummaging through the game state every frame.
    this.events = new Events();
    // The panel player. Empty until someone hands it a sequence:
    // the first is the opening, and the missions use the same object.
    this.cutscene = new Cutscene();
    this.credits = new Credits();
    // The dialogue box: what the panels mustn't do, that is the
    // two lines spoken **in the place where things happen** (§5.29).
    this.dialogue = new Dialogue();
    this.time = 0;
    this.debug = false;
    // False while the start menu is on screen: the world runs anyway, the
    // player doesn't (§5.18).
    this.started = false;
    this.attractT = 0;
    // The weather has its own rng: drawing from `this.rng` would shift everything that
    // draws from it afterwards (traffic and pedestrian spawns) at every change of weather.
    this.dayCycle = new DayCycle(new Rng(20260731));
    this.trafficScale = 1;
    this.pedScale = 1;
    this._wasNight = this.dayCycle.isNight;
    this.vehicles = [];
    this.peds = [];
    this.markers = [];
    this.fx = new Fx();
    this.audio = new AudioSystem();
    // The radio is the only thing in the game that talks to the network, and it doesn't
    // until the player switches it on (§5.14).
    this.radio = new Radio(this.audio);
    // 까치, on `91.45`. It's a station on the dial above and a
    // predicate-driven line player: it doesn't know what it says (`story/kkachi.js`).
    this.kkachi = new KkachiSystem();
    this.stats = {
      distance: 0,
      topSpeed: 0,
      stolen: 0,
      crashes: 0,
      pedsHit: 0,
      kills: 0,
      deaths: 0,
      busted: 0,
      copsKilled: 0,
      maxWanted: 0,
      choppers: 0,
      blasts: 0,
      robberies: 0,
      visits: 0,
      districts: new Set(),
    };
    this._skidT = 0;
    this.hidden = !!document.hidden;
    this._resizeQueued = false;
    this._queueResize = () => {
      if (this._resizeQueued) return;
      this._resizeQueued = true;
      const apply = () => {
        this._resizeQueued = false;
        this.resize();
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
      else apply();
    };
    window.addEventListener('resize', this._queueResize);
    window.addEventListener('orientationchange', this._queueResize);
    window.visualViewport?.addEventListener('resize', this._queueResize);
    window.visualViewport?.addEventListener('scroll', this._queueResize);
    this.armAudio();
  }

  /**
   * Audio can't start before the user touches something: it's a browser
   * rule, not a choice. The context is created at the first key or the first click and
   * until then `AudioSystem` does nothing. The hidden tab must be suspended by hand:
   * the loop stops with `requestAnimationFrame`, the continuous beds don't.
   */
  armAudio() {
    const start = () => {
      this.audio.unlock();
    };
    // In the capture phase it also reaches the touch buttons, which stop propagation
    // so as not to turn into a click on the board underneath. It stays installed:
    // after returning from the background iOS may require another gesture to resume.
    window.addEventListener('pointerdown', start, { capture: true });
    window.addEventListener('keydown', start);
    document.addEventListener('visibilitychange', () => {
      this.hidden = !!document.hidden;
      this.input.clearAll();
      this.mobileControls?.clear();
      this.audio.setActive(!document.hidden);
    });
  }

  resize() {
    // visualViewport is reliable after rotation or after the mobile browser's bar
    // changes. It may report zero for an instant: window remains the fallback.
    const viewport = window.visualViewport;
    const w = Math.max(1, Math.round(viewport?.width || window.innerWidth || 1));
    const h = Math.max(1, Math.round(viewport?.height || window.innerHeight || 1));
    let s = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * s * s > MAX_PIXELS) s = Math.sqrt(MAX_PIXELS / (w * h));
    let pixelW = Math.max(1, Math.round(w * s));
    let pixelH = Math.max(1, Math.round(h * s));
    // Rounding can add a few pixels beyond the cap: we redo the
    // scale once, so the product of the two sides never exceeds it.
    if (pixelW * pixelH > MAX_PIXELS) {
      s *= Math.sqrt(MAX_PIXELS / (pixelW * pixelH));
      pixelW = Math.max(1, Math.floor(w * s));
      pixelH = Math.max(1, Math.floor(h * s));
    }
    this.canvas.width = pixelW;
    this.canvas.height = pixelH;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.camera.resize(w, h);
    this.camera.dpr = s;
    // Stops the crosshair from staying in the old orientation. On desktop too the
    // pointer goes back to the centre; the next movement takes control again immediately.
    this.input.recenterAim(w, h);
  }

  async boot(onProgress) {
    this.resize();
    await onProgress('Drawing the roads of Korea…', 0.05);
    this.city = createRegion();

    await onProgress('Painting the car bodies…', 0.45);
    await loadAssets();
    preloadSprites();

    await onProgress('Printing the tourist maps…', 0.72);
    this.mapTexture = buildMapTexture(this.city);
    this.mapTiles = new MapTiles(this.city, this.mapTexture);

    await onProgress('Switching on the traffic lights…', 0.88);
    this.scene = new Scene(this.city);
    this.player = new Player(this.city.spawn.x, this.city.spawn.y);
    this.player.district = this.city.districtAt(this.player.x, this.player.y);
    this.camera.snapTo(this.player.x, this.player.y);
    this.vehicleGrid = new DynamicGrid(this.city.w, this.city.h, 150);
    this.pedGrid = new DynamicGrid(this.city.w, this.city.h, 120);
    this.traffic = new TrafficSystem(this.city, this.rng, this.vehicles);
    this.pedSystem = new PedestrianSystem(this.city, this.rng, this.peds);
    // The horn is heard (§5.36): whoever sounds it announces it on the bus, and the
    // pedestrians' grid says who is close enough to turn round.
    this.on('honk', (v) => this.pedSystem.hearHonk(v, this));
    // Other people's lives: flights, shipping, countryside, gatherings and crime news.
    // It has its own rng — drawing from `this.rng` would shift traffic and pedestrian
    // streaming every time a plane takes off.
    this.life = new LifeSystem(this.city, new Rng(20260808));
    // The named characters. Their own rng, like `life`: someone appearing mustn't
    // shift traffic and pedestrian streaming.
    this.actors = new ActorSystem(new Rng(20260809));
    this.actors.attach(this);
    // Tailing and the object in hand: two mechanics that Act I asks for and that
    // come back later (M6, M9), so they live in the engine and not in a mission.
    this.tail = new TailSystem();
    this.carry = new CarrySystem();
    // Who talks in the car while you drive (M9): it isn't 까치 and it isn't a dialogue, see `core/passenger.js`.
    this.passenger = new PassengerSystem();
    // **Before the missions**, and it matters: when you die, what
    // you had in hand must hit the ground before the phase sets itself up again, or the
    // phase would look on the ground for something that's still in a corpse's hand.
    this.carry.attach(this);
    // The missions. The engine knows nothing about the plot: the plot is registered by
    // `story/campaign.js`, which is the only file that knows all twelve.
    this.missions = new MissionSystem();
    this.missions.attach(this);
    // The way to the blip. It isn't a world system: it moves
    // nothing and nobody queries it during a game frame — it's read only by
    // the minimap and the map, which are the two surfaces on which it exists.
    this.route = new RouteGuide(this.city);
    this.waypoints = new Waypoints();
    this.pickups = new PickupSystem(this.city, this.rng);
    this.projectiles = new ProjectileSystem();
    this.wanted = new WantedSystem();
    this.police = new PoliceSystem(this.city, this.rng);
    this.arrest = new ArrestSequence();
    this.shops = new ShopSystem(this.city);
    // The yards. It's the only system that rewrites a piece of generated data — the
    // owner of a territory — and the only piece of the world a game changes
    // permanently (§5.31).
    this.turfs = new TurfSystem(this.city);
    this.encounters = new EncounterSystem(this.city);
    this.interiorScene = new InteriorScene(this.scene);
    this.hud = new Hud(this.city, this.mapTiles);
    this.mapView = new MapView(this.city, this.mapTiles);
    this.menu = new PauseMenu(this.mapView);
    this.startMenu = new StartMenu();
    this.shopMenu = new ShopMenu();
    this.metro = new MetroSystem();
    this.metroScene = new MetroScene(this.scene);
    // After the HUD: the 병원 thread talks over it on the first awakening, and an
    // actor definition needs the shops already up.
    registerCampaign(this);

    // Fills the scene right away, so the player doesn't start in a deserted city.
    this.traffic.placeSpecialVehicles(this);
    this.traffic.prewarm(this, 72, 32);
    this.pedSystem.prewarm(this, 64);

    this.stats.districts.add(this.districtKey(this.player.district));

    await onProgress('Ready.', 1);
    this.loop = new Loop((dt) => this.update(dt), () => this.render());
    this.loop.start();
    // `?autostart` skips the start menu: it's like `probe.mjs` (§9), and the test
    // scenes find the game in the street, exactly as before the menu existed.
    const probe = new URLSearchParams(window.location.search);
    if (probe.has('autostart')) this.start(false);
    // Local test hook: puts the browser into repeatable scenes without distorting the
    // normal path entrance -> concourse -> ticket gates. Automated control
    // can press keys but can't hold them down to cross half the city.
    const regionProbe = probe.get('regiontest');
    if (REGION_IDS.includes(regionProbe)) {
      if (!this.started) this.start(false);
      this.travelTo(regionProbe, null, { silent: true });
    }
    const metroProbe = probe.get('metrotest');
    if (['entrance', 'kiosk', 'platform'].includes(metroProbe)) {
      if (!this.started) this.start(false);
      const station = this.city.transitStations?.[0];
      if (station && metroProbe === 'entrance') {
        this.player.x = station.arrivalX;
        this.player.y = station.arrivalY;
        this.player.district = this.city.districtAt(this.player.x, this.player.y);
        this.player.enterCooldown = 0;
        this.camera.snapTo(this.player.x, this.player.y);
      } else if (station && this.metro.enterStation(this, station)) {
        const target = metroProbe === 'kiosk' ? this.metro.floor.kiosk : this.metro.floor.trainDoor;
        this.player.x = target.x;
        this.player.y = target.y + (metroProbe === 'kiosk' ? 0 : -24);
        this.player.enterCooldown = 0;
        this.camera.snapTo(this.metro.floor.w / 2, this.metro.floor.h / 2);
      }
    }
    if (probe.get('edgetest') === 'east') {
      if (!this.started) this.start(false);
      let edgeX = this.city.w - 78;
      while (edgeX > 96 && this.city.isWater(edgeX, this.city.h * 0.5)) edgeX -= 32;
      this.player.x = edgeX;
      this.player.y = this.city.h * 0.5;
      this.player.district = this.city.districtAt(this.player.x, this.player.y);
      this.camera.snapTo(this.player.x, this.player.y);
    }
  }

  /**
   * Here we go. `loaded` says whether the world has already been rewritten from a
   * save: in that case we don't welcome someone who's *coming back*, and
   * above all we don't touch anything `save.apply` has just put
   * in place.
   */
  start(loaded) {
    this.started = true;
    this.startMenu.open = false;
    this.camera.setZoomTarget(1);
    this.camera.snapTo(this.player.x, this.player.y);
    this.autoT = undefined;
    this.audio.music?.sting('go');
    this.hud.showDistrict(this.player.district);
    if (loaded) return;
    if (this.mobileControls?.active) {
      this.hud.toast('Left stick: move · right stick: aim and shoot', 5);
      this.hud.toast('The glowing icon shows the available action', 6.5);
      this.hud.toast('The radio appears when you get in a vehicle', 8);
    } else {
      this.hud.toast('E to steal a car · M for the map', 5);
      this.hud.toast('Mouse to aim and shoot · 1-6 to pick a weapon', 6.5);
      this.hud.toast('E at a shop door to go in · F robs the till', 8);
      // That a radio exists is a control hint, not a Kkachi notice: rule 2
      // of the script forbids pointing *them* out, not saying where the dial is.
      this.hud.toast('R turns on the radio while you drive', 9.5);
    }
  }

  /**
   * Empties the world around the player. Used by loading a
   * save and by the new game, which have the same problem: what's
   * in the street now belongs to a game that in an instant will no longer exist.
   * Aircraft and boats stay where they are — they're born at boot and don't go
   * through streaming (§3), so nobody would recreate them.
   */
  clearWorld() {
    // `life` first: it holds references to vehicles and pedestrians about to vanish, and
    // a surviving event would keep giving orders to ghosts.
    this.life.clear(this);
    this.encounters.clear(this);
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.protect && v.moored) continue;
      // Freeing the parking bay is mandatory, or it stays taken by a
      // ghost for the rest of the game (§4).
      if (v.spot) v.spot.taken = false;
      this.vehicles.splice(i, 1);
    }
    // `gone` is for whoever holds references to pedestrians: without it, the police
    // would continue the hunt with officers who are no longer in any list.
    for (const p of this.peds) p.gone = true;
    this.peds.length = 0;
    // Actors aren't lost: what vanishes is their pedestrian, and the
    // definition (with the death, if they're dead) stays with `ActorSystem`.
    this.actors.clearPeds();
    this.arrest?.reset();
    this.police.standDown(this, true);
    this.projectiles.clear();
    this.fx.clear();
    this.pickups.reset();
    // The tailed vehicle was one of those just removed from the list: a tail
    // that survives the world chases a ghost.
    this.tail?.stop();
    this.passenger?.reset();
    // The route is drawn between two points that are about to stop meaning
    // anything (a loaded game, a train to Busan): it's redone on the first frame.
    this.route?.clear();
    this.waypoints?.clear();
  }

  /**
   * The train. Since §5.25 there's no longer a city to rebuild — Seoul, Busan and
   * Jeju are on the same map — so what's left is the jump between two stops and
   * what must be put back in place around the player: world emptied, camera
   * reattached, streaming repopulated where you arrive. `regionId` survives
   * because the saves and the metro network still pass it: here it only means
   * “the first stop in that area”.
   */
  travelTo(regionId, stationId = null, opts = {}) {
    const fromArea = this.areaAt(this.player.x, this.player.y);
    if (this.indoors) this.leaveInterior();
    if (!this.player.onFoot && this.player.vehicle) {
      const v = this.player.vehicle;
      v.driver = null;
      this.player.vehicle = null;
      this.player.onFoot = true;
    }
    this.clearWorld();

    const stations = this.city.transitStations || [];
    const station = stations.find((s) => s.id === stationId)
      || stations.find((s) => s.region === regionId)
      || stations[0];
    const target = station || this.city.spawn;
    this.player.x = station ? station.arrivalX : target.x;
    this.player.y = station ? station.arrivalY : target.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.enterCooldown = 0.5;
    this.player.district = this.city.districtAt(this.player.x, this.player.y);
    this.stats.districts.add(this.districtKey(this.player.district));
    this.camera.snapTo(this.player.x, this.player.y);
    this.vehicleGrid.rebuild(this.vehicles);
    this.pedGrid.rebuild(this.peds);
    this.traffic.prewarm(this, 44, 20);
    this.pedSystem.prewarm(this, 48);
    this.mapView.open = false;
    this.menu.open = false;
    this.metro.open = false;
    this.hud.showDistrict(this.player.district);
    if (opts.silent) return;
    const toArea = this.areaAt(this.player.x, this.player.y);
    if (toArea && toArea.id !== fromArea?.id) {
      // An intercity trip costs time: the train to Busan isn't a two-stop
      // metro ride, and the ferry to Jeju even less so.
      this.dayCycle.advance(toArea.id === 'jeju' || fromArea?.id === 'jeju' ? 2 : 1.25);
      this.hud.toast(`Arriving in ${toArea.hangul} ${toArea.name}`, 3.4);
    }
    if (station) this.hud.toast(`${station.hangul} · ${station.name}`, 2.4);
  }

  /** Which of the three cities a point is in (null = countryside or sea). */
  areaAt(x, y) {
    return this.city.areaAt ? this.city.areaAt(x, y) : null;
  }

  /**
   * The key with which a zone enters the statistics. District ids are
   * the same in all three cities — that's what keeps markets and
   * saves standing — so on their own they'd count Gangnam and Haeundae as one place.
   */
  districtKey(d) {
    const area = this.areaAt(this.player.x, this.player.y);
    return !area || area.id === 'seoul' ? d.id : `${area.id}:${d.id}`;
  }

  /**
   * From scratch, without reloading the page. The city has nothing to do with it: it's born from a fixed
   * seed and has never changed. What must be put back in place is everything else —
   * Jae-min, the clock, the wanted level, the statistics and the little the interiors
   * remember. Without this method “New game” after loading a
   * save carried on the loaded game, and “Quit to title” would have been
   * a disguised `location.reload()`.
   */
  newGame() {
    if (this.indoors) this.leaveInterior();
    this.clearWorld();
    this.player.reset(this.city.spawn.x, this.city.spawn.y);
    this.player.district = this.city.districtAt(this.player.x, this.player.y);
    this.wanted.reset();
    this.shops.reset();
    this.turfs.reset(this);
    this.actors.reset();
    this.missions.reset(this);
    this.kkachi.reset();
    this.tail.stop();
    this.carry.reset();
    this.passenger.reset();
    this.markers.length = 0;
    this.dayCycle.reset();
    this.radio.off(this);
    this.time = 0;
    this.attractT = 0;
    this.autoT = undefined;
    this.credits.active = false;
    Object.assign(this.stats, {
      distance: 0, topSpeed: 0, stolen: 0, crashes: 0, pedsHit: 0, kills: 0,
      deaths: 0, busted: 0, copsKilled: 0, maxWanted: 0, choppers: 0, blasts: 0,
      robberies: 0, visits: 0, districts: new Set([this.districtKey(this.player.district)]),
    });
    this.traffic.prewarm(this, 40, 18);
    this.pedSystem.prewarm(this, 40);
    // The grids are redone every frame, but the first one after the new game
    // arrives *after* the player's collisions: without this you can spawn
    // inside a car that has just been brought in (§4).
    this.vehicleGrid.rebuild(this.vehicles);
    this.pedGrid.rebuild(this.peds);
    this.camera.snapTo(this.player.x, this.player.y);
  }

  /**
   * Back to the title. It's a new game plus the start menu in front: the
   * difference from `newGame` is only who's watching, and in fact the attract mode
   * restarts exactly as at boot.
   */
  toTitle() {
    this.newGame();
    this.started = false;
    this.menu.open = false;
    this.mapView.open = false;
    this.shopMenu.open = false;
    this.startMenu.open = true;
    this.startMenu.focus = 'items';
    this.startMenu.tab = null;
    // The list of entries depends on what's in the browser, and in the meantime it may
    // have changed: whoever has just come through the pause menu has almost always
    // saved something.
    this.startMenu.refresh();
    // The theme comes back by itself: `music.direct` looks at `game.started` every frame.
  }

  // --- event bus ---------------------------------------------------------------
  on(name, fn) { return this.events.on(name, fn); }
  once(name, fn) { return this.events.once(name, fn); }
  off(name, fn) { this.events.off(name, fn); }
  emit(name, ...args) { this.events.emit(name, ...args); }

  /**
   * Which mode the game is running in (`core/modes.js`). It's resolved on every
   * read and it's a handful of predicates: whoever asks three times in a frame
   * pays nothing, and there's no extra state to keep aligned.
   */
  get mode() {
    return resolveMode(this);
  }

  /**
   * The world is stopped. It was a line of `update` with four `or`s in it; now it's
   * the mode that says so. Whoever reads this field hasn't changed, and one more
   * mode (a mission dialogue, a failure screen) is now one line in
   * `core/modes.js` instead of a fifth `or` here and a branch in each of them.
   */
  get paused() {
    return !this.mode.worldRuns;
  }

  /**
   * The opening, and what comes after (`story/intro.js`). `start` is called by the
   * cutscene when it ends — skipped or watched — so the handover
   * is a single one and not two.
   */
  playIntro() {
    this.cutscene.play(this, INTRO, 'intro', (game) => {
      game.start(false);
      handoff(game);
      // M1 starts from here (`02-cutscene-iniziale.md`, “the handover”):
      // the trigger is the same as Kkachi's — the engine switched on — and it lives in the mission.
      beginCampaign(game);
    });
  }


  // --- markers on the map ------------------------------------------------------
  //
  // `game.markers` already existed and was read by `hud.drawMinimap` and
  // `mapview.drawPanel`; what was missing was a way to **write** it. A
  // marker has an `id` because the normal case is moving it, not piling them up: the
  // decision taken with the user is **a single blip, on the current mission**.
  setMarker(id, x, y, opts = {}) {
    const mk = { id, x, y, ...opts };
    const i = this.markers.findIndex((m) => m.id === id);
    if (i >= 0) this.markers[i] = mk;
    else this.markers.push(mk);
    return mk;
  }

  clearMarker(id) {
    const i = this.markers.findIndex((m) => m.id === id);
    if (i >= 0) this.markers.splice(i, 1);
  }

  clearMarkers() {
    this.markers.length = 0;
  }

  /** True when the player is in an interior: a shop or a metro station. */
  get indoors() {
    return !!((this.shops && this.shops.active) || (this.metro && this.metro.inside));
  }

  /** Active floor plan shared by collisions, camera and the interior minimap. */
  get interiorFloor() {
    if (this.metro?.inside) return this.metro.floor;
    return this.shops?.floor || null;
  }

  /** Safely closes any interior without leaving local coordinates behind. */
  leaveInterior() {
    if (this.metro?.inside) this.metro.forceExit(this);
    if (this.shops?.active) this.shops.forceExit(this);
  }

  /** Game night: decided by the clock, and headlights, street lamps and signs follow from it. */
  get isNight() {
    return this.dayCycle.isNight;
  }

  /**
   * The playable rectangle and its solids: the city, or the plan of the floor
   * you've entered. Collisions on foot and weapon rays go through here and
   * don't need to know where the player is.
   */
  area() {
    if (this.indoors) {
      const f = this.interiorFloor;
      return { grid: f.grid, x0: 10, y0: 10, x1: f.w - 10, y1: f.h - 10 };
    }
    return { grid: this.city.solidGrid, x0: 40, y0: 40, x1: this.city.w - 40, y1: this.city.h - 40 };
  }

  // --- callbacks from the world ------------------------------------------------
  //
  // They stay methods, and the callers stay the same as before: `vehicle.js`, `player.js`,
  // `pedestrians.js`, `projectiles.js` and `shops.js` call `game.onSomething`
  // exactly as they did. What has changed is that each one ends with an
  // `emit`, so whoever wants to *observe* an event — a mission phase, a Kkachi
  // line — subscribes instead of having an `if` added in here.
  onDistrictChange(d) {
    this.hud.showDistrict(d);
    // **New before marking it**, and it isn't pedantry: whoever listens to the event
    // receives it when the zone is already on the list, and a Kkachi line saying “you've
    // never been here” would have no way of knowing any more.
    const key = this.districtKey(d);
    const first = !this.stats.districts.has(key);
    this.stats.districts.add(key);
    this.emit('districtChange', d, first);
  }

  onEnterVehicle(v) {
    this.stats.stolen++;
    v.protect = true;
    this.hud.toast(`${VEHICLE_TYPES[v.kind].label} acquired`, 1.8);
    // Stealing an empty car in an alley gets reported by nobody; snatching it from
    // someone's hands in front of a witness does, and from a patrol even
    // more so. **It's a condition of the wanted level, not of the event**: there was an
    // early `return` here, and since the `emit` is at the bottom, getting into an empty car
    // didn't send it to anyone. Getting into the father's saloon — which has been stationary and
    // empty all night — didn't start M1, while stealing one in motion did.
    let witness = false;
    if (v.occupiedTheft) {
      const cop = this.police.cops.some((p) => !p.dead && dist(p.x, p.y, v.x, v.y) < 420);
      witness = cop || this.pedGrid.queryCircle(v.x, v.y, 320).some((p) => !p.dead);
      if (cop) this.wanted.report('copTheft', this);
      else if (witness) this.wanted.report('theft', this);
    }
    // `witness` goes out together with the event because **who saw it is only known here**:
    // an instant later the pedestrians' grid is already a different one, and recomputing it elsewhere
    // would mean writing this rule a second time (§4).
    this.emit('enterVehicle', v, witness);
  }

  onExitVehicle(v) {
    v.protect = false;
    this.emit('exitVehicle', v);
  }

  onVehicleImpact(v, impact) {
    const isPlayer = v.driver === 'player';
    // Below 30 px/s it's a bumper scraping in a queue: making it sound
    // would fill the street with crunching metal at every traffic light.
    if (impact > 30) this.audio.impact(v.x, v.y, impact);
    if (impact > 90) {
      this.fx.addSparks(v.x, v.y, -v.vx, -v.vy, Math.min(14, impact / 22));
      if (isPlayer) {
        this.camera.addShake(Math.min(14, impact / 26));
        this.stats.crashes++;
      }
    }
    if (impact > 40) this.fx.addDust(v.x, v.y, v.vx, v.vy, 3);
    this.emit('vehicleImpact', v, impact);
  }

  onVehicleDestroyed(v) {
    this.fx.addExplosion(v.x, v.y);
    this.audio.explosion(v.x, v.y, 1.15);
    if (dist(v.x, v.y, this.player.x, this.player.y) < 900) {
      this.camera.addShake(18);
    }
    if (v.driver === 'player') {
      this.player.exitVehicle(this, true);
      this.player.damage(42, 0, 0, this);
    }
    // Shock wave: whoever is too close doesn't live to tell the tale.
    for (const p of this.pedGrid.queryCircle(v.x, v.y, 100)) {
      if (p.dead) continue;
      const d = dist(p.x, p.y, v.x, v.y) || 1;
      if (d > 100) continue;
      this.pedSystem.hurt(p, 130 - d, (p.x - v.x) / d, (p.y - v.y) / d, this, null, 300);
    }
    const pd = dist(this.player.x, this.player.y, v.x, v.y);
    if (this.player.onFoot && pd < 110) {
      this.player.damage(60 - pd * 0.3, (this.player.x - v.x) / (pd || 1), (this.player.y - v.y) / (pd || 1), this);
    }
    this.pedSystem.alarm(v.x, v.y, 700, this, null);
    // Blowing up a car is a crime only if you blew it up: traffic
    // pile-ups mustn't put dispatch on alert.
    if (v.lastAttacker === this.player) this.wanted.report('wreck', this);
    v.protect = false;
    this.emit('vehicleDestroyed', v);
  }

  /**
   * A land vehicle that ended up in the water. It isn't an explosion: it's a splash, the
   * wreck sinking and whoever was at the wheel drowning. The car must be removed from the list
   * right away, otherwise it stays floating at the bottom of the Han for the whole game.
   */
  onVehicleSunk(v) {
    this.fx.addSplash(v.x, v.y, 22, 1.6);
    this.audio.splash(v.x, v.y, 1.6);
    if (v.driver === 'player') {
      this.player.exitVehicle(this, true);
      this.hud.toast('You ended up in the water', 2.4);
      this.player.die(this);
    }
    v.dead = true;
    v.deadT = 24;      // streaming picks it up on the next round
    v.protect = false;
    // Removing the vehicle from the list doesn't free its parking bay: without
    // this, the space stays taken by a ghost for the rest of the game.
    if (v.spot) v.spot.taken = false;
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
    this.emit('vehicleSunk', v);
  }

  onPedKilled(p, v, speed, source) {
    this.stats.pedsHit++;
    if (source === this.player) this.stats.kills++;
    if (source === this.player || (v && v.driver === 'player')) {
      if (p.cop) {
        this.stats.copsKilled++;
        this.wanted.report('copKill', this);
      } else {
        this.wanted.report('kill', this);
      }
    }
    this.fx.addBlood(p.x, p.y, clamp(speed / 220, 0.5, 1.6));
    this.audio.bodyFall(p.x, p.y);
    // Run over, not shot: the scream is that of someone who saw the car
    // coming. Whoever dies from lead just falls.
    if (v && Math.random() < 0.6) this.audio.scream(p.x, p.y, p.voice, true);
    if (v) {
      this.fx.addDust(p.x, p.y, v.vx, v.vy, 3);
      if (v.driver === 'player') this.camera.addShake(6);
    }
    this.emit('pedKilled', p, v, source);
  }

  /**
   * Radio dial. It lives here and not in `player` because it's used in two places —
   * at the wheel and inside a venue — and in neither is it an action of the
   * character. Pressing it where nothing would be heard says so, instead of
   * opening a mute stream.
   */
  updateRadioKeys() {
    if (!this.input.wasPressed('KeyR') || this.paused) return;
    const shift = this.input.anyDown('ShiftLeft', 'ShiftRight');
    const inCar = !this.player.onFoot && this.player.vehicle;
    const inShop = this.indoors && this.shops.floor?.openNow && this.shops.floor?.biz.radio;
    if (!inCar && !inShop) {
      this.hud.toast('The radio is in the car (or in a venue that has one)', 1.8);
      return;
    }
    if (shift) {
      this.radio.off(this);
    } else {
      this.radio.next(this);
      // `inCar` because Kkachi lives in the engine: a 편의점's radio isn't theirs.
      this.emit('radioOn', !!inCar);
    }
  }

  onPlayerDeath() {
    this.stats.deaths++;
    this.camera.addShake(16);
    this.audio.playerDown();
    this.emit('playerDeath');
  }

  // --- combat ------------------------------------------------------------------
  damagePed(p, dmg, dx, dy, source, knock = 0) {
    this.pedSystem.hurt(p, dmg, dx, dy, this, source, knock);
  }

  damagePlayer(dmg, dx, dy) {
    this.player.damage(dmg, dx, dy, this);
  }

  damageVehicle(v, dmg, x, y, source) {
    this.fx.addSparks(x, y, -v.vx, -v.vy, 2);
    if (v.dead) return;
    if (source) v.lastAttacker = source;
    v.hp -= dmg;
    v.awake = true;
    if (v.hp <= 0) {
      v.dead = true;
      this.onVehicleDestroyed(v);
    }
  }

  /** A shot is heard: pedestrians within range react — those on the floor, if inside. */
  alarm(x, y, r, source) {
    if (this.shops?.active) this.shops.alarm(x, y, r, this, source);
    else if (this.metro?.inside) return;
    else this.pedSystem.alarm(x, y, r, this, source);
  }

  /** Waking up at the hospital of the nearest district, without an arsenal. */
  respawnPlayer() {
    const pl = this.player;
    // If you die inside a shop the stretcher arrives anyway: the interior is
    // closed before moving the player, or they'd stay in limbo with the
    // floor plan's coordinates.
    if (this.indoors) this.leaveInterior();
    let best = this.city.hospitals[0];
    let bestD = Infinity;
    for (const h of this.city.hospitals) {
      const d = dist(h.x, h.y, pl.x, pl.y);
      if (d < bestD) { bestD = d; best = h; }
    }
    pl.revive(best.x, best.y);
    pl.angle = Math.PI / 2;
    // On the ward the wanted level is cleared: it's the price already paid with death, and
    // waking up with four stars on you would be an inescapable sentence.
    this.wanted.reset();
    this.police.standDown(this, true);
    this.camera.snapTo(pl.x, pl.y);
    this.fx.clear();
    // Mines stay armed even after the death of whoever laid them: on waking
    // on the ward you'd find the neighbourhood mined and no way of knowing.
    this.projectiles.clear();
    pl.district = this.city.districtAt(pl.x, pl.y);
    this.hud.showDistrict(pl.district);
    // On the ward you pay: a quarter of your cash. It's the cost of death now that
    // money is useful for something, and it doesn't empty the pockets of someone who has just started.
    const bill = Math.round(pl.money * 0.25);
    pl.money -= bill;
    this.hud.toast(`${best.name} hospital: they patched you up, but your weapons are gone`, 4);
    if (bill > 0) this.hud.toast(`Hospital bill: ${won(bill)}`, 4);
    this.emit('respawn', best);
    // Leaving the hospital is a clean point: no stars, full HP, standing
    // in front of a door. If a defeat isn't saved here, the only way to
    // get back what you had before is to never reload.
    autosave(this, 'hospital');
  }

  /**
   * Arrested. It's the game's second defeat, and it must **cost
   * differently** from the first or you might as well die: the hospital takes a
   * quarter of your cash and puts you back on your feet straight away, the cell takes less
   * money (a fifth, the bail) but **six hours**. Losing a Seoul night
   * is a price the game already knows how to make felt — the light changes, the
   * weather changes, the venues close — and a new one wasn't needed.
   *
   * The arsenal is confiscated as on the ward: `revive` already does exactly that.
   */
  bustPlayer() {
    const pl = this.player;
    if (this.indoors) this.leaveInterior();
    // In the countryside and at the airport there are no police stations: there they take you
    // to the district hospital, which is the only public building there is.
    const places = this.city.stations.length ? this.city.stations : this.city.hospitals;
    let best = places[0];
    let bestD = Infinity;
    for (const s of places) {
      const d = dist(s.x, s.y, pl.x, pl.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    const bail = Math.round(pl.money * 0.2);
    pl.revive(best.x, best.y);
    pl.money -= bail;
    pl.angle = Math.PI / 2;
    this.stats.busted = (this.stats.busted || 0) + 1;
    this.wanted.reset();
    this.police.standDown(this, true);
    this.camera.snapTo(pl.x, pl.y);
    this.fx.clear();
    this.projectiles.clear();
    // Six hours in a cell: the clock must be *run*, not moved, or the weather
    // on release would be the one from when you went in (§5.11).
    this.dayCycle.advance(6);
    pl.district = this.city.districtAt(pl.x, pl.y);
    this.hud.showDistrict(pl.district);
    this.audio.playerDown();
    this.audio.music?.sting('busted');
    this.hud.toast(`Arrested — ${best.name} police station`, 4);
    this.hud.toast('Six hours inside, and they keep your weapons', 4);
    if (bail > 0) this.hud.toast(`Bail: ${won(bail)}`, 4);
    this.emit('busted', best);
    autosave(this, 'out of the cell');
  }

  // --- loop --------------------------------------------------------------------
  update(dt) {
    const input = this.input;
    this.mobileControls?.update(dt);
    // In the background nothing advances: neither world, nor title, nor automatic boards.
    // The first visible frame restarts from the same state and with no held inputs.
    if (this.hidden) {
      this.audio.update(dt, this);
      input.endFrame();
      return;
    }
    // The modes that take the whole frame (panels, title, dialogue) say for themselves
    // what they do in `core/modes.js`: there's no longer a branch here for each.
    const step = this.mode.step;
    if (step) {
      step(this, dt);
      return;
    }

    if (input.wasPressed('Escape')) {
      // `backOut` is the menu's audio panel: ESC in there goes back to the entries
      // instead of closing everything.
      if (this.mode.id === 'arrest') this.arrest.skip(this);
      else if (this.metro.open) this.metro.close(this);
      else if (this.shopMenu.open) this.shopMenu.close(this);
      else if (this.mapView.open) { this.mapView.open = false; this.audio.ui('close'); }
      else if (!this.menu.backOut()) { this.menu.toggle(); this.audio.ui(this.menu.open ? 'open' : 'close'); }
      else this.audio.ui('close');
    }
    // The city map isn't needed inside a shop: the coordinates are those
    // of the floor plan, and the dot would end up in a random corner of Seoul.
    if (input.wasPressed('KeyM') && !this.shopMenu.open && !this.metro.open && !this.indoors) {
      if (this.menu.open) this.menu.open = false;
      this.mapView.toggle();
      this.audio.ui(this.mapView.open ? 'open' : 'close');
    }
    if (input.wasPressed('F3')) this.debug = !this.debug;
    if (input.wasPressed('F4')) {
      this.hud.toast(this.audio.toggleMute() ? 'Audio: muted' : 'Audio: on', 1.6);
    }

    const canUseMetro = this.metro.open || (!this.menu.open && !this.mapView.open && !this.shopMenu.open && this.mode.playerRuns);
    const metroUsed = canUseMetro ? this.metro.update(dt, this) : false;
    this.updateRadioKeys();
    // Audio runs even when paused: the beds are lowered instead of switched off (a
    // hard cut sounds like a fault) and menu sounds stay at full volume.
    this.audio.update(dt, this);
    this.radio.update(dt, this);
    const cursor = this.mode.cursor;
    if (this.canvas.style.cursor !== cursor) this.canvas.style.cursor = cursor;

    if (this.paused || metroUsed) {
      this.menu.update(dt, this);
      this.mapView.update(dt, this);
      this.shopMenu.update(dt, this);
      this.hud.update(dt);
      input.endFrame();
      return;
    }

    this.time += dt;
    // The clock is the only system that runs even inside a shop. A clock
    // that stops is a clock the player stops believing in, and staying
    // in shelter waiting for daylight must be able to work.
    this.dayCycle.update(dt);
    this.trafficScale = this.dayCycle.trafficScale;
    this.pedScale = this.dayCycle.pedScale;
    if (this.dayCycle.isNight !== this._wasNight) this.switchLights();

    this.vehicleGrid.rebuild(this.indoors ? NO_VEHICLES : this.vehicles);
    this.pedGrid.rebuild(this.peds);

    const prevX = this.player.x;
    const prevY = this.player.y;

    // **Before the shops**, and not for elegance: a mission point and a door
    // can be on the same square metre, and whoever consumes the key first
    // raises `enterCooldown`, which is what makes the other give up. When the
    // player is there for the mission, the mission wins.
    // Before the missions: if the tail ends in this frame, the phase
    // listening to it knows now and not on the next round.
    // With handcuffs on (`mode.playerRuns` false) the player does nothing
    // of their own: no missions, no doors, no yards. The phase resumes from `busted`.
    const live = this.mode.playerRuns;
    if (live) {
      this.tail.update(dt, this);
      this.carry.update(dt, this);
      this.missions.update(dt, this);
    }
    // Right after, and before the shops: a phase that has just changed has already
    // moved the blip, and the route drawn in this frame is the one
    // to the new destination. Inside a building it stops by itself (`route.update`).
    this.waypoints.update(this);
    this.route.update(dt, this);
    // Then the yards, and **before the shops** for the same reason as the missions:
    // inside the same compound there are the gang's stall and the yard's envelope,
    // and whoever consumes the key first raises `enterCooldown`. The two keys are
    // different on purpose (`E` the stall, `F` the envelope), but the order stays the same.
    if (live) this.turfs.update(dt, this);
    // Encounters after the yards and before the shops: `F` is also the envelope key.
    if (live) this.encounters.update(dt, this);
    else this.encounters.actions.length = 0;
    // Then the shops run: they decide whether the frame takes place in the street or inside
    // a building, and the player must already be moving in the right space.
    if (this.metro.inside || !live) {
      this.shops.actions.length = 0;
      this.shops.near = null;
    } else {
      this.shops.update(dt, this);
    }
    if (live) this.player.update(dt, this);
    // Inside a building the city stops — traffic, pedestrians, pickups — and the
    // wanted level **stays frozen**: if it cooled down, the door would become the
    // hiding place §5.8 doesn't want. The police are the only exception: they keep
    // working, but on the door instead of the player (`police.siege`), because
    // coming out after a minute and finding the street as it was is the missing scene.
    if (!this.indoors) {
      // The wanted level reads the sighting computed by the police, the police write
      // the squad cars' throttle and steering: the physics of those vehicles is integrated by `traffic`,
      // which must run afterwards.
      // The stars freeze while the scene lasts: no cooling down halfway through.
      if (live) this.wanted.update(dt, this);
      this.police.update(dt, this);
      // Like the police: `life` writes the throttle and steering of the vehicles it pilots (planes,
      // boats, tractors, the getaway car and the neighbourhood squad cars), and the
      // physics is integrated by `traffic` — which therefore must run afterwards.
      this.life.update(dt, this);
      this.traffic.update(dt, this);
      this.pedSystem.update(dt, this);
      // After pedestrian streaming: `stream` has just removed from the list whoever was
      // too far away, and whoever has a name must be put back in place right away, not on the
      // next frame — or for one frame the counter is empty.
      this.actors.update(dt, this);
      this.pickups.update(dt, this);
    } else if (this.shops.active) {
      this.police.siege(dt, this);
    }
    // Explosives run inside too: a grenade in a 노래방 bounces off the
    // partitions and damages whoever is there. What it *can't* do is survive the
    // door, and in fact `shops` empties the list at every passage (mines included).
    this.projectiles.update(dt, this);
    this.fx.update(dt, this);
    // Kkachi looks at their table twice a second, and only while the world
    // runs: an open menu pauses the line, getting out of the car loses it
    // (rule 5). It sits down here because it moves nothing — it only reads.
    this.kkachi.update(dt, this);
    this.passenger.update(dt, this);
    // After the physics: the squad car has already moved its wheels and the player is inside it.
    this.arrest.update(dt, this);
    this.hud.update(dt);
    tickAutosave(dt, this);

    // Driving statistics. Going in and out of a door is a jump in coordinates,
    // not a kilometre travelled: during the cut nothing is counted.
    if (!this.indoors && this.shops.fade < 0.5 && live) {
      this.stats.distance += dist(prevX, prevY, this.player.x, this.player.y);
    }
    const sp = this.player.onFoot ? 0 : Math.abs(this.player.vehicle?.speed || 0);
    if (sp > this.stats.topSpeed) this.stats.topSpeed = sp;

    if (!this.indoors) this.emitSkids(dt);

    // With the sniper rifle scope the camera no longer stays on the
    // player: `player.cameraTarget` decides.
    this.camera.follow(this.player.cameraTarget(this), dt, this.player.onFoot ? 0.2 : 0.4);

    input.endFrame();
  }

  /**
   * Start menu: Seoul runs behind the title. Traffic, pedestrians and
   * effects run — that is, everything you can see — and the player stays still (they don't
   * respond to controls until the game starts) and so does **the clock**: ten minutes
   * spent reading the menu are ten hours of game time, and the game would start
   * at an hour decided by how long it took you to press Enter.
   *
   * The camera turns slowly around the starting point and doesn't move away: streaming
   * brings traffic in around the **player** (§3), and a camera that
   * ran off would frame empty streets with cars vanishing in view.
   */
  updateAttract(dt) {
    this.audio.update(dt, this);
    this.radio.update(dt, this);
    if (this.canvas.style.cursor !== 'default') this.canvas.style.cursor = 'default';
    this.startMenu.update(dt, this);
    if (this.started) { this.input.endFrame(); return; }

    this.vehicleGrid.rebuild(this.vehicles);
    this.pedGrid.rebuild(this.peds);
    // Even behind the title people live: a plane passing and a huddle
    // on the corner are half of what you see from here.
    this.life.update(dt, this);
    this.traffic.update(dt, this);
    this.pedSystem.update(dt, this);
    this.fx.update(dt, this);
    this.hud.update(dt);
    this.emitSkids(dt);

    this.attractT += dt;
    const a = this.attractT * 0.16;
    this.camera.setZoomTarget(0.92);
    this.camera.follow({
      x: this.player.x + Math.cos(a) * 250,
      y: this.player.y + Math.sin(a) * 170,
    }, dt, 0);
    this.input.endFrame();
  }

  /**
   * The end credits (`ui/credits.js`): the city lives as behind the title, and the hidden player is carried
   * along the camera's route so that streaming fills the streets it's looking at.
   */
  updateCredits(dt) {
    this.audio.update(dt, this);
    this.credits.update(dt, this);
    this.vehicleGrid.rebuild(this.vehicles);
    this.pedGrid.rebuild(this.peds);
    this.life.update(dt, this);
    this.traffic.update(dt, this);
    this.pedSystem.update(dt, this);
    this.fx.update(dt, this);
    this.hud.update(dt);
    this.emitSkids(dt);
    this.camera.follow({ x: this.player.x, y: this.player.y }, dt, 0);
    this.input.endFrame();
  }

  /**
   * Evening falls: the headlights of whatever is already in the street come on. It's done at the
   * change of phase and not every frame because `lightsOn` is also a choice of the
   * player (`player.updateDriving`), and rewriting it constantly would take it away from them.
   */
  switchLights() {
    this._wasNight = this.dayCycle.isNight;
    for (const v of this.vehicles) {
      if (v.driver !== 'player') v.lightsOn = this._wasNight;
    }
    const place = this.areaAt(this.player.x, this.player.y)?.name || 'Korea';
    this.hud.toast(this._wasNight ? `Night falls over ${place}` : `The sun rises over ${place}`, 3);
  }

  /** Tyre marks for vehicles skidding nearby. */
  emitSkids(dt) {
    this._skidT -= dt;
    if (this._skidT > 0) return;
    this._skidT = 0.035;
    for (const v of this.vehicles) {
      if (v.dead || v.slip < 42) continue;
      if (dist(v.x, v.y, this.player.x, this.player.y) > 800) continue;
      const spec = VEHICLE_TYPES[v.kind];
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      const bx = v.x - cos * spec.len * 0.3;
      const by = v.y - sin * spec.len * 0.3;
      const strength = clamp((v.slip - 42) / 160, 0, 1);
      for (const s of [-1, 1]) {
        this.fx.addSkid(
          bx - sin * spec.wid * 0.42 * s,
          by + cos * spec.wid * 0.42 * s,
          v.angle,
          strength
        );
      }
      if (strength > 0.5 && Math.random() < 0.4) {
        this.fx.addSmoke(bx, by, 1, 0.5);
      }
    }
    // Rims on the asphalt: whoever hit the spikes leaves a trail of sparks.
    for (const v of this.vehicles) {
      if (!v.flatTires || v.dead || Math.abs(v.speed) < 35) continue;
      if (dist(v.x, v.y, this.player.x, this.player.y) > 700) continue;
      const spec = VEHICLE_TYPES[v.kind];
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      this.fx.addSparks(v.x - cos * spec.len * 0.3, v.y - sin * spec.len * 0.3, -v.vx, -v.vy, 2);
    }
  }

  render() {
    const ctx = this.ctx;
    const mode = this.mode;
    // The tiles requested by the map in the last frame, within their time cap.
    this.mapTiles?.tick();
    if (mode.frame) {
      this.camera.applyUI(ctx);
      mode.frame(this, ctx);
      return;
    }
    if (this.metro.inside) this.metroScene.render(ctx, this);
    else if (this.indoors) this.interiorScene.render(ctx, this);
    else this.scene.render(ctx, this);
    this.camera.applyUI(ctx);
    if (mode.overlay) {
      mode.overlay(this, ctx);
      return;
    }
    // The open map covers the whole screen: there's no need to draw the HUD underneath, which
    // would also request the minimap's tiles. Only its notices remain.
    if (!this.mapView.open) this.hud.draw(ctx, this);
    this.arrest.draw(ctx, this);
    // Above the HUD and below the menus: it's something that happens in the street, not a
    // panel. The world keeps running while you read.
    drawRadioCall(ctx, this);
    drawPassengerCall(ctx, this);
    this.mapView.draw(ctx, this);
    if (this.mapView.open) this.hud.drawToasts(ctx, this);
    this.menu.draw(ctx, this);
    this.shopMenu.draw(ctx, this);
    this.metro.draw(ctx, this);
    // Last: the dialogue box sits above everything, HUD included.
    this.dialogue.draw(ctx, this);
  }
}

// --- startup -----------------------------------------------------------------
const canvas = document.getElementById('game');
const loading = document.getElementById('loading');
const loadingText = document.getElementById('loading-text');
const loadingBar = document.getElementById('loading-bar');

const game = new Game(canvas);
window.game = game; // handy for inspecting from the console

function progress(text, value) {
  loadingText.textContent = text;
  loadingBar.style.width = `${Math.round(value * 100)}%`;
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

game.boot(progress).then(() => {
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 700);
}).catch((err) => {
  loadingText.textContent = `Error: ${err.message}`;
  console.error(err);
});
