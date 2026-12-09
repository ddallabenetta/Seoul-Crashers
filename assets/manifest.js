// Asset disegnati fuori dal gioco (rework grafico). `key` è il prefisso della chiave
// di cache dello sprite che sostituiscono (vedi src/render/assets.js); `src` è
// relativo a questa cartella; `paint` è la vernice in grigio che il gioco tinge con
// il colore della carrozzeria. Una voce tolta di qui fa tornare il procedurale.
export const ASSETS = [
  // R1 — veicoli (Flux 3.1, carrozzeria generata verde lime e separata da asset-cut.py --paint)
  { key: 'veh:hatch:', src: 'veicoli/hatch.png', paint: 'veicoli/hatch.paint.png' },
  { key: 'veh:sedan:', src: 'veicoli/sedan.png', paint: 'veicoli/sedan.paint.png' },
  { key: 'veh:taxi:', src: 'veicoli/taxi.png', paint: 'veicoli/taxi.paint.png' },
  { key: 'veh:suv:', src: 'veicoli/suv.png', paint: 'veicoli/suv.paint.png' },
  { key: 'veh:sport:', src: 'veicoli/sport.png', paint: 'veicoli/sport.paint.png' },
  { key: 'veh:van:', src: 'veicoli/van.png', paint: 'veicoli/van.paint.png' },
  { key: 'veh:truck:', src: 'veicoli/truck.png', paint: 'veicoli/truck.paint.png' },
  { key: 'veh:bus:', src: 'veicoli/bus.png', paint: 'veicoli/bus.paint.png' },
  { key: 'veh:scooter:', src: 'veicoli/scooter.png', paint: 'veicoli/scooter.paint.png' },
  { key: 'veh:police:', src: 'veicoli/police.png', paint: 'veicoli/police.paint.png' },
  { key: 'veh:swat:', src: 'veicoli/swat.png', paint: 'veicoli/swat.paint.png' },
  { key: 'veh:tractor:', src: 'veicoli/tractor.png', paint: 'veicoli/tractor.paint.png' },
  { key: 'veh:heli:', src: 'veicoli/heli.png', paint: 'veicoli/heli.paint.png' },
  { key: 'veh:plane:', src: 'veicoli/plane.png', paint: 'veicoli/plane.paint.png' },
  { key: 'veh:boat:', src: 'veicoli/boat.png', paint: 'veicoli/boat.paint.png' },
  { key: 'veh:ferry:', src: 'veicoli/ferry.png', paint: 'veicoli/ferry.paint.png' },
  { key: 'veh:patrol:', src: 'veicoli/patrol.png', paint: 'veicoli/patrol.paint.png' },
];
