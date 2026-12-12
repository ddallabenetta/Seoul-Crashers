// Recorded sounds (audio rework). The twin of assets/manifest.js: every entry has a
// procedural fallback in src/core/audio.js, and an entry removed from here brings that back.
// `?procedurale` in the address switches them all off for comparison.
//
// Generated with ElevenLabs Sound Effects v3 and run through .claude/tools/sfx-prep.py
// (mono, loops at rms 0.1, hits at a peak of 0.9): levels are set in audio.js, not here.
// `prompt` is the one used, to remake them identically or change just one.
export const SOUNDS = {
  // A1 — engines. Two revs per family, `low` at idle and `high` at fixed high revs:
  // audio.js crossfades them and speeds them up with the fake rev counter (§ rework-audio.md).
  car_low: { src: 'veicoli/car_low.mp3', prompt: 'Small four-cylinder petrol hatchback engine idling, constant steady RPM, smooth low purr, exhaust close-mic, no revving, no other sounds' },
  car_high: { src: 'veicoli/car_high.mp3', prompt: 'Small four-cylinder petrol car engine held at constant high RPM, steady strained whine and buzz, exhaust close-mic, no gear changes, no other sounds' },
  sport_low: { src: 'veicoli/sport_low.mp3', prompt: 'V8 muscle car engine idling at constant steady RPM, continuous deep rumbling burble with even loudness throughout, exhaust close-mic, no throttle blips, no revving' },
  sport_high: { src: 'veicoli/sport_high.mp3', prompt: 'V8 sports car engine held at constant high RPM, steady aggressive roar, exhaust close-mic, no gear changes, no other sounds' },
  diesel_low: { src: 'veicoli/diesel_low.mp3', prompt: 'Heavy diesel truck engine idling, constant steady RPM, low clattering rumble, close-mic, no revving, no air brakes, no other sounds' },
  diesel_high: { src: 'veicoli/diesel_high.mp3', prompt: 'Heavy diesel bus engine held at constant high RPM under load, steady loud growl and turbo whistle, close-mic, no gear changes, no other sounds' },
  scooter_low: { src: 'veicoli/scooter_low.mp3', prompt: '125cc motor scooter engine idling, constant steady RPM, small buzzy putter, close-mic, no revving, no other sounds' },
  scooter_high: { src: 'veicoli/scooter_high.mp3', prompt: '125cc motor scooter engine at constant high RPM full throttle, steady nasal buzzing whine, close-mic, no other sounds' },
  boat: { src: 'veicoli/boat.mp3', prompt: 'Speedboat outboard motor running at steady speed, constant drone with hull slapping water, close-mic, no other sounds' },
  heli: { src: 'veicoli/heli.mp3', prompt: 'Helicopter hovering overhead, constant steady rotor blade chop and turbine whine, no fly-by, no other sounds' },
  plane: { src: 'veicoli/plane.mp3', prompt: 'Small single-engine propeller airplane engine running at constant steady cruise RPM, propeller drone, close, no fly-by, no other sounds' },

  // A1 — street: tyres, sirens, the hum of traffic.
  // The wheelspin is a 2.2 s cut closed into a loop and flattened (--start 3.8
  // --len 2.2 --flatten): the generator doesn't hold a constant squeal, it pauses.
  skid: { src: 'veicoli/skid.mp3', prompt: 'Continuous car tire squeal during a long drift on asphalt, sustained high-pitched rubber screech at constant loudness with no pauses, no engine' },
  siren_wail: { src: 'veicoli/siren_wail.mp3', prompt: 'Police car electronic siren, steady rising and falling wail, close, no engine, no other sounds' },
  siren_yelp: { src: 'veicoli/siren_yelp.mp3', prompt: 'Police car electronic siren in fast yelp mode, rapid continuous warbling, close, no engine, no other sounds' },
  traffic: { src: 'veicoli/traffic.mp3', prompt: 'Busy city street traffic, cars passing at moderate distance, constant engine and tire hum, no horns, no voices' },

  // A1 — hits.
  crash_light: { src: 'veicoli/crash_light.mp3', prompt: 'Car bumper bumping into another car at low speed, short dull metal and plastic thud, single impact' },
  crash_heavy: { src: 'veicoli/crash_heavy.mp3', prompt: 'Violent car crash, heavy sheet metal crunch and bending, single high-speed impact, no glass, no engine' },
  glass: { src: 'veicoli/glass.mp3', prompt: 'Car windshield glass shattering, sharp bright crack then tinkling shards falling on asphalt' },
  horn_car: { src: 'veicoli/horn_car.mp3', prompt: 'Single short car horn honk, compact car, nasal two-tone beep, close, no engine' },
  horn_heavy: { src: 'veicoli/horn_heavy.mp3', prompt: 'Single short bus air horn blast, deep loud brassy honk, close, no engine' },
  car_door: { src: 'veicoli/car_door.mp3', prompt: 'Car door closing, solid single thunk with latch click, close-mic, no engine' },

  // A2 — ambience. The city bed crossfades four rings (centre/countryside ×
  // day/night) according to the point's urbanity and the street lamps being on.
  city_day: { src: 'ambiente/city_day.mp3', prompt: 'Busy Asian downtown street ambience in daytime, distant traffic rumble, indistinct crowd murmur and footsteps, no intelligible speech, no horns, no music' },
  city_night: { src: 'ambiente/city_night.mp3', prompt: 'Quiet city at night ambience, faraway traffic hum, faint electrical buzz of neon signs, very sparse distant activity, no speech, no horns, no music' },
  rural_day: { src: 'ambiente/rural_day.mp3', prompt: 'Countryside farmland ambience in daytime, songbirds chirping at a distance, gentle breeze in grass, no traffic, no speech' },
  rural_night: { src: 'ambiente/rural_night.mp3', prompt: 'Countryside at night, steady chorus of crickets and distant frogs from rice paddies, calm, no traffic, no speech' },
  rain_out: { src: 'ambiente/rain_out.mp3', prompt: 'Steady heavy rain falling on city asphalt street, splashing puddles and dripping gutters, constant intensity, no thunder, no traffic' },
  rain_in: { src: 'ambiente/rain_in.mp3', prompt: 'Rain heard from inside a small shop, muffled patter on the window glass and roof, constant intensity, no thunder' },
  wind: { src: 'ambiente/wind.mp3', prompt: 'Strong wind blowing outdoors, low whooshing gusts rising and falling, no rain, no birds' },
  sea: { src: 'ambiente/sea.mp3', prompt: 'Ocean waves breaking on a rocky shore and washing back, close, steady rhythm, no seagulls, no wind' },
  thunder_near: { src: 'ambiente/thunder_near.mp3', prompt: 'Close lightning strike, sharp violent thunder crack followed by a deep rolling rumble, no rain' },
  thunder_mid: { src: 'ambiente/thunder_mid.mp3', prompt: 'Thunder at medium distance, heavy boom rolling across the sky and fading out, no rain' },
  thunder_far: { src: 'ambiente/thunder_far.mp3', prompt: 'Distant thunder, soft low muffled rumble far away slowly fading, no crack, no rain' },

  // A2 — room tone of venues: one per family of business (ROOM_TONE in audio.js).
  room_shop: { src: 'ambiente/room_shop.mp3', prompt: 'Inside a small convenience store at night, steady hum of drink refrigerators and fluorescent lights, very quiet, no music, no speech' },
  room_food: { src: 'ambiente/room_food.mp3', prompt: 'Small busy restaurant interior, indistinct background chatter, clinking bowls and chopsticks, sizzling from the kitchen, no intelligible words, no music' },
  room_noraebang: { src: 'ambiente/room_noraebang.mp3', prompt: 'Muffled karaoke pop music heard through a wall from the next room, thumping bass, singing voice too muffled to understand' },
  room_pc: { src: 'ambiente/room_pc.mp3', prompt: 'Internet cafe interior, many people typing on mechanical keyboards and clicking mice, computer fans humming, no speech, no music' },
  room_quiet: { src: 'ambiente/room_quiet.mp3', prompt: 'Quiet empty indoor room tone, soft steady air conditioner hum, nothing else' },

  // A3 — weapons. The automatic weapons' shots are cut short (sfx-prep --len): at 13
  // shots a second a long tail becomes a wall. The minigun is a loop of continuous
  // fire, cut from the full stretch (--start 1.25 --len 2.6).
  gun_pistol: { src: 'armi/gun_pistol.mp3', prompt: 'Single 9mm pistol gunshot, close, sharp crack with punchy low thump, short dry outdoor sound, no echo, no shell casing, no other sounds' },
  gun_shotgun: { src: 'armi/gun_shotgun.mp3', prompt: 'Single pump-action shotgun blast, close, huge deep boom, followed by the pump racking, dry outdoor sound, no echo, no other sounds' },
  gun_smg: { src: 'armi/gun_smg.mp3', prompt: 'One single submachine gun shot, close, very short snappy high crack, dry, no burst, no echo, no other sounds' },
  gun_rifle: { src: 'armi/gun_rifle.mp3', prompt: 'One single assault rifle shot, close, loud powerful crack with mid punch, dry outdoor sound, no burst, no echo, no other sounds' },
  gun_sniper: { src: 'armi/gun_sniper.mp3', prompt: 'Single heavy sniper rifle shot, close, massive deep thunderous crack, then bolt action cycling, outdoors, no other sounds' },
  gun_minigun: { src: 'armi/gun_minigun.mp3', prompt: 'Minigun firing continuously, extremely fast rotary gatling roar, constant rate, steady loudness, close, no spin up, no spin down' },
  minigun_spin: { src: 'armi/minigun_spin.mp3', prompt: 'Minigun barrels spinning at full speed without firing, steady high electric motor whir and mechanical rotation, constant pitch, close, no shots' },
  gun_far: { src: 'armi/gun_far.mp3', prompt: 'Single distant gunshot heard from several blocks away in a big city, muffled boom echoing off buildings and fading, no other sounds' },
  dry_fire: { src: 'armi/dry_fire.mp3', prompt: 'Empty gun dry fire, single small metallic trigger and hammer click, close-mic, no shot, no other sounds' },
  weapon_switch: { src: 'armi/weapon_switch.mp3', prompt: 'Quickly drawing a handgun and racking the slide, short metallic clack-clack, close-mic, no shot, no other sounds' },
  swing: { src: 'armi/swing.mp3', prompt: 'Fast swing whoosh of a baseball bat cutting through the air, single short swish, close, no impact, no other sounds' },
  hit_punch: { src: 'armi/hit_punch.mp3', prompt: 'Single fist punch hitting a body, short meaty thud, close, no voice, no other sounds' },
  hit_bat: { src: 'armi/hit_bat.mp3', prompt: "Single heavy hit of a wooden baseball bat striking a person's body, hard dull wooden thwack, close, no voice, no other sounds" },
  hit_blade: { src: 'armi/hit_blade.mp3', prompt: 'Single katana sword slash hitting a target, sharp steel swish and cutting slice, close, no voice, no other sounds' },
  throw: { src: 'armi/throw.mp3', prompt: 'Quick overhand throw of a small heavy object, short cloth rustle and air whoosh, close, no impact, no other sounds' },
  explosion: { src: 'armi/explosion.mp3', prompt: 'Huge car explosion in a city street, massive deep blast with debris and metal falling, long rumbling tail, no music, no voices' },
  explosion_small: { src: 'armi/explosion_small.mp3', prompt: 'Hand grenade explosion outdoors, sharp loud bang with short dirt debris, close, no music, no voices' },
  molotov: { src: 'armi/molotov.mp3', prompt: 'Glass bottle smashing on the ground followed by a burst of flames igniting with a whoosh, close, no explosion, no voices' },
  fire: { src: 'armi/fire.mp3', prompt: 'Fire burning outdoors, steady roaring flames with crackling and popping, constant intensity, no wind, no voices' },

  // A4 — people. The takes `_1`, `_2`… are alternatives of the same sound, picked at
  // random by `_any`: an identical footstep repeated a hundred times is recognisable.
  step_asphalt_1: { src: 'persone/step_asphalt_1.mp3', prompt: 'One single footstep of a sneaker on dry asphalt street, close-mic, short and dry, no other sounds' },
  step_asphalt_2: { src: 'persone/step_asphalt_2.mp3', prompt: 'One single footstep of a sneaker on dry asphalt street, close-mic, short and dry, no other sounds' },
  step_grass_1: { src: 'persone/step_grass_1.mp3', prompt: 'One single footstep on grass and soft dirt, soft rustle, close-mic, short, no other sounds' },
  step_grass_2: { src: 'persone/step_grass_2.mp3', prompt: 'One single footstep on grass and soft dirt, soft rustle, close-mic, short, no other sounds' },
  step_grass_3: { src: 'persone/step_grass_3.mp3', prompt: 'One single footstep on grass and soft dirt, soft rustle, close-mic, short, no other sounds' },
  step_indoor_1: { src: 'persone/step_indoor_1.mp3', prompt: 'One single footstep of a shoe on smooth indoor tile floor, crisp heel tap, close-mic, short, no other sounds' },
  step_indoor_2: { src: 'persone/step_indoor_2.mp3', prompt: 'One single footstep of a shoe on smooth indoor tile floor, crisp heel tap, close-mic, short, no other sounds' },
  step_indoor_3: { src: 'persone/step_indoor_3.mp3', prompt: 'One single footstep of a shoe on smooth indoor tile floor, crisp heel tap, close-mic, short, no other sounds' },
  step_wet_1: { src: 'persone/step_wet_1.mp3', prompt: 'One single footstep on wet asphalt stepping in a shallow puddle, small splash, close-mic, short, no other sounds' },
  step_wet_2: { src: 'persone/step_wet_2.mp3', prompt: 'One single footstep on wet asphalt stepping in a shallow puddle, small splash, close-mic, short, no other sounds' },
  step_wet_3: { src: 'persone/step_wet_3.mp3', prompt: 'One single footstep on wet asphalt stepping in a shallow puddle, small splash, close-mic, short, no other sounds' },
  scream_uomo_1: { src: 'persone/scream_uomo_1.mp3', prompt: 'Adult man short panicked scream of fright on a city street, single shout, no words, close, no other sounds' },
  scream_uomo_2: { src: 'persone/scream_uomo_2.mp3', prompt: 'Adult man short panicked scream of fright on a city street, single shout, no words, close, no other sounds' },
  scream_donna_1: { src: 'persone/scream_donna_1.mp3', prompt: 'Adult woman short frightened scream on a city street, single high shriek, no words, close, no other sounds' },
  scream_donna_2: { src: 'persone/scream_donna_2.mp3', prompt: 'Adult woman short frightened scream on a city street, single high shriek, no words, close, no other sounds' },
  scream_giovane_1: { src: 'persone/scream_giovane_1.mp3', prompt: 'Teenage boy short startled yell of fear, single shout, no words, close, no other sounds' },
  scream_giovane_2: { src: 'persone/scream_giovane_2.mp3', prompt: 'Teenage boy short startled yell of fear, single shout, no words, close, no other sounds' },
  scream_anziano_1: { src: 'persone/scream_anziano_1.mp3', prompt: 'Elderly man short hoarse cry of alarm, single shaky shout, no words, close, no other sounds' },
  scream_anziano_2: { src: 'persone/scream_anziano_2.mp3', prompt: 'Elderly man short hoarse cry of alarm, single shaky shout, no words, close, no other sounds' },
  hurt_uomo_1: { src: 'persone/hurt_uomo_1.mp3', prompt: 'Adult man short pained grunt after being punched, single breathy groan, no words, close, no other sounds' },
  hurt_uomo_2: { src: 'persone/hurt_uomo_2.mp3', prompt: 'Adult man short pained grunt after being punched, single breathy groan, no words, close, no other sounds' },
  hurt_donna_1: { src: 'persone/hurt_donna_1.mp3', prompt: 'Adult woman short pained gasp and grunt after being hit, single cry, no words, close, no other sounds' },
  hurt_donna_2: { src: 'persone/hurt_donna_2.mp3', prompt: 'Adult woman short pained gasp and grunt after being hit, single cry, no words, close, no other sounds' },
  hurt_giovane_1: { src: 'persone/hurt_giovane_1.mp3', prompt: 'Teenage boy short pained grunt after being hit, single ugh, no words, close, no other sounds' },
  hurt_anziano_1: { src: 'persone/hurt_anziano_1.mp3', prompt: 'Elderly man short raspy groan of pain after being hit, single grunt, no words, close, no other sounds' },
  chatter: { src: 'persone/chatter.mp3', prompt: 'Two people having a short casual conversation on a sidewalk, a few unintelligible murmured words, quiet, close, no traffic, no other sounds' },
  body_fall: { src: 'persone/body_fall.mp3', prompt: 'A human body collapsing and falling onto concrete pavement, heavy dull thud with clothes rustle, close, no voice, no other sounds' },
  handcuffs: { src: 'persone/handcuffs.mp3', prompt: 'Police handcuffs being closed on wrists, quick metallic ratcheting clicks and a final lock clack, close-mic, no voices, no other sounds' },
  splash: { src: 'persone/splash.mp3', prompt: 'A person jumping into deep river water, single big splash and bubbling, close, no voice, no other sounds' },

  // A5 — interface and gameplay. The scroll click stays synthetic: the generator
  // gave it back silent, and a 40 ms tick is exactly what an oscillator does.
  ui_ok: { src: 'interfaccia/ui_ok.mp3', prompt: 'Video game menu confirm sound, short bright two-tone digital blip going up, clean, no other sounds' },
  ui_deny: { src: 'interfaccia/ui_deny.mp3', prompt: 'Video game menu error sound, short low dull buzz of denial, clean, no other sounds' },
  ui_open: { src: 'interfaccia/ui_open.mp3', prompt: 'Video game menu panel opening, short soft rising digital swoosh, clean, no other sounds' },
  ui_close: { src: 'interfaccia/ui_close.mp3', prompt: 'Video game menu panel closing, short soft falling digital swoosh, clean, no other sounds' },
  pickup_ammo: { src: 'interfaccia/pickup_ammo.mp3', prompt: 'Picking up a box of ammunition, quick metallic rattle of bullets, close, no other sounds' },
  pickup_weapon: { src: 'interfaccia/pickup_weapon.mp3', prompt: 'Picking up a gun from the ground, short weapon handling clack and slide, close, no shot, no other sounds' },
  pickup_heal: { src: 'interfaccia/pickup_heal.mp3', prompt: 'Video game health pickup, short warm soft chime with a gentle sparkle, clean, no other sounds' },
  cash_in: { src: 'interfaccia/cash_in.mp3', prompt: 'Cash register ka-ching with coins, short and bright, close, no other sounds' },
  star_up: { src: 'interfaccia/star_up.mp3', prompt: 'Video game alert sting, three quick rising synth notes starting immediately, tense and bright, short, no other sounds' },
  star_down: { src: 'interfaccia/star_down.mp3', prompt: 'Video game wanted level decrease, short relieved falling two-note synth, soft, no music, no other sounds' },
  cash_out: { src: 'interfaccia/cash_out.mp3', prompt: 'Handing over a thick stack of paper banknotes, loud crisp paper money rustle and flick, close, no coins, no other sounds' },
  squelch_open: { src: 'interfaccia/squelch_open.mp3', prompt: 'Walkie-talkie radio squelch opening, short burst of static with a click, close, no voice, no other sounds' },
  squelch_close: { src: 'interfaccia/squelch_close.mp3', prompt: 'Walkie-talkie end of transmission, loud short burst of radio static cut off abruptly, close, no voice, no other sounds' },
  shop_bell: { src: 'interfaccia/shop_bell.mp3', prompt: 'Convenience store automatic door entry chime, short two-tone electronic ding-dong, no other sounds' },
  sting_go: { src: 'interfaccia/sting_go.mp3', prompt: 'Short energetic urban hip-hop stinger, three rising synth notes and a punchy kick drum hit, game start, 1.5 seconds, no vocals' },
  player_down: { src: 'interfaccia/player_down.mp3', prompt: 'Video game player death sound, slow descending dark synth drone with a low heartbeat thump fading out, no music, no voice' },
  sting_busted: { src: 'interfaccia/sting_busted.mp3', prompt: 'Short dramatic failure stinger, two descending dark synth brass chords, the second held longer, game over busted, no vocals' },

  // A6 — the cutscene panels (§5.37): the dog for the `dog` hit, the hiss of
  // 91.45 and the distant squad car for the `kkachi` and `sirenFar` beds.
  dog_far: { src: 'cutscene/dog_far.mp3', prompt: 'A dog barking three times far away at night down a city alley, distant with echo, no other sounds' },
  radio_static: { src: 'cutscene/radio_static.mp3', prompt: 'Old analog radio tuned between stations, steady soft hiss and crackle of static, constant level, no voices, no music' },
  siren_far: { src: 'cutscene/siren_far.mp3', prompt: 'Police siren wailing far away across the city at night, distant and muffled, slow rise and fall, constant distance, no other sounds' },
};
