// Suoni registrati (rework audio). Il gemello di assets/manifest.js: ogni voce ha un
// ripiego procedurale in src/core/audio.js, e una voce tolta di qui fa tornare quello.
// `?procedurale` nell'indirizzo li spegne tutti per confrontare.
//
// Generati con ElevenLabs Sound Effects v3 e passati da .claude/tools/sfx-prep.py
// (mono, loop a rms 0.1, colpi a picco 0.9): i livelli si fanno in audio.js, non qui.
// `prompt` è quello usato, per rifarli uguali o cambiarne uno solo.
export const SOUNDS = {
  // A1 — motori. Due giri per famiglia, `low` al minimo e `high` a giri alti fissi:
  // audio.js li incrocia e li accelera col contagiri finto (§ rework-audio.md).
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

  // A1 — strada: gomme, sirene, il brusio del traffico.
  // La sgommata è un ritaglio di 2,2 s richiuso ad anello e spianato (--start 3.8
  // --len 2.2 --flatten): il generatore non tiene uno stridio costante, fa pause.
  skid: { src: 'veicoli/skid.mp3', prompt: 'Continuous car tire squeal during a long drift on asphalt, sustained high-pitched rubber screech at constant loudness with no pauses, no engine' },
  siren_wail: { src: 'veicoli/siren_wail.mp3', prompt: 'Police car electronic siren, steady rising and falling wail, close, no engine, no other sounds' },
  siren_yelp: { src: 'veicoli/siren_yelp.mp3', prompt: 'Police car electronic siren in fast yelp mode, rapid continuous warbling, close, no engine, no other sounds' },
  traffic: { src: 'veicoli/traffic.mp3', prompt: 'Busy city street traffic, cars passing at moderate distance, constant engine and tire hum, no horns, no voices' },

  // A1 — colpi.
  crash_light: { src: 'veicoli/crash_light.mp3', prompt: 'Car bumper bumping into another car at low speed, short dull metal and plastic thud, single impact' },
  crash_heavy: { src: 'veicoli/crash_heavy.mp3', prompt: 'Violent car crash, heavy sheet metal crunch and bending, single high-speed impact, no glass, no engine' },
  glass: { src: 'veicoli/glass.mp3', prompt: 'Car windshield glass shattering, sharp bright crack then tinkling shards falling on asphalt' },
  horn_car: { src: 'veicoli/horn_car.mp3', prompt: 'Single short car horn honk, compact car, nasal two-tone beep, close, no engine' },
  horn_heavy: { src: 'veicoli/horn_heavy.mp3', prompt: 'Single short bus air horn blast, deep loud brassy honk, close, no engine' },
  car_door: { src: 'veicoli/car_door.mp3', prompt: 'Car door closing, solid single thunk with latch click, close-mic, no engine' },

  // A2 — ambiente. Il letto della città incrocia quattro anelli (centro/campagna ×
  // giorno/notte) secondo l'urbanità del punto e i lampioni accesi.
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

  // A2 — tono di stanza dei locali: uno per famiglia di attività (ROOM_TONE in audio.js).
  room_shop: { src: 'ambiente/room_shop.mp3', prompt: 'Inside a small convenience store at night, steady hum of drink refrigerators and fluorescent lights, very quiet, no music, no speech' },
  room_food: { src: 'ambiente/room_food.mp3', prompt: 'Small busy restaurant interior, indistinct background chatter, clinking bowls and chopsticks, sizzling from the kitchen, no intelligible words, no music' },
  room_noraebang: { src: 'ambiente/room_noraebang.mp3', prompt: 'Muffled karaoke pop music heard through a wall from the next room, thumping bass, singing voice too muffled to understand' },
  room_pc: { src: 'ambiente/room_pc.mp3', prompt: 'Internet cafe interior, many people typing on mechanical keyboards and clicking mice, computer fans humming, no speech, no music' },
  room_quiet: { src: 'ambiente/room_quiet.mp3', prompt: 'Quiet empty indoor room tone, soft steady air conditioner hum, nothing else' },
};
