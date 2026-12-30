// Rooms of the corridor game's level that belong to one biome only.
import { DEEP, octagon, rect } from './idkfa-mason.js';

const SIDES = [-1, 1];

// The machine hall: a wall of screens at the far end, desks of instruments before it, and the
// way out to one side. The desks are blocks that play.
export function control(k) {
  const { dress } = k;
  const { walls, flats } = dress;
  const [long, half, tall] = [640, 320, 192];
  const main = k.floor([[0, -192], [96, -half], [512, -half], [long, -192], [long, 192], [512, half], [96, half], [0, 192]], { ceil: 144, light: dress.light - 0.1 });
  const well = k.cut(main, octagon(320, 0, 224, 128), { ceil: tall, floor: -16, floorTex: dress.floor2, light: dress.light, band: 0.15 });
  for (const [i, x] of [192, 384].entries()) k.lampOver(well, [x, -128, x + 64, 128], { band: 0.15 + 0.5 * i });
  // The screens.
  k.recess([long, -160], [long, 160], -24, { floor: 24, ceil: 136, wall: walls.screens, ends: dress.trim, light: 0.9, answers: 0.5, band: 0.6 });
  for (const side of SIDES) {
    k.recess([528, side * 304], [624, side * 208], side * 24, { floor: 24, ceil: 136, mid: walls.computer, ends: dress.trim, light: 0.85, answers: 0.5, band: 0.8 });
    if (side < 0) k.spectrum([196, side * half], [276, side * half], side * 24, { count: 5 });
    k.face([96, side * half], [192, side * half], { mid: walls.computer, centred: true });
    k.closet([side < 0 ? 288 : 440, side * half], [side < 0 ? 352 : 500, side * half], side);
    k.spot(500, side * 220);
    k.spot(150, side * 230);
  }
  // Desks: a step, a face of small lamps, a lit top.
  for (let i = 0; i < 4; i++) k.ram(well, rect(464, -128 + i * 28, 496, -100 + i * 28), { band: i / 7, high: 118, front: dress.block });
  for (let i = 0; i < 3; i++) k.ram(well, rect(464, 28 + i * 28, 496, 56 + i * 28), { band: (i + 4) / 6, high: 118, front: dress.block });
  for (const x of [212, 404]) k.ram(main, rect(x, half - 32, x + 24, half - 4), { band: x === 212 ? 0.05 : 0.6, high: 136 });
  for (const side of SIDES) k.ram(main, rect(72, side * 120, 96, side * 144), { band: side > 0 ? 0.1 : 0.4, high: 136 });
  for (const shape of [[[208, -176], [304, -208], [312, -184], [216, -152]]]) {
    k.cut(well, shape, { floor: 24, front: walls.computer, floorTex: flats.floorgrate, brighter: 0.2 });
  }
  k.spot(532, -70);
  k.spot(380, -160);
  k.goods(260, 40);
  k.way([0, 0], [224, 0], [320, 96], [320, half]);
  return k.exit(320, half + DEEP, 1, { beside: 32 });
}

// A church of a kind: a high middle that steps down to dark sides, columns, most of which come and
// go, and an apse with a great relief over the way out.
export function nave(k) {
  const { dress } = k;
  const { walls } = dress;
  const long = 1088;
  const half = 288;
  const main = k.floor([0, -half, 960, half], { ceil: 136, light: dress.light - 0.14 });
  const inner = k.cut(main, [64, -160, 960, 160], { ceil: 224, light: dress.light, band: 0.1 });
  const crown = k.cut(inner, [64, -96, 960, 96], { ceil: 304, light: dress.light + 0.06, band: 0.1 });
  k.cut(crown, [64, -48, 960, 48], { floorTex: dress.floor2, brighter: 0.08 });
  for (let i = 0; i < 4; i++) {
    const x = 160 + i * 208;
    for (const side of SIDES) {
      if (i === 1) k.solid(inner, octagon(x, side * 128, 28), walls.stonecarved);
      else k.ram(inner, octagon(x, side * 128, 28), { band: (side > 0 ? 0 : 0.4) + i * 0.15, low: 40, high: 212, front: walls.stonecarved });
      const at = [x + 72, x + 136];
      if (i < 3) {
        k.recess([at[0], side * half], [at[1], side * half], side * 32, { floor: 24, ceil: 120, mid: i === 1 ? walls.marblerelief : walls.marbleskull, ends: dress.trim, light: 1, answers: 0.85, band: 0.2 + i * 0.3, back: i * 0.12 });
        k.cut(main, [at[0], side * 168, at[1], side * half], { light: dress.light + 0.15, answers: 0.85, band: 0.2 + i * 0.3, back: i * 0.12 });
        k.spot(x + 104, side * 210);
      }
      k.thing(i % 2 ? 'candelabra' : 'torchlow-0', x + 48, side * 128);
    }
  }
  for (const side of SIDES) {
    k.ram(inner, octagon(900, side * 124, 20), { band: side > 0 ? 0.05 : 0.5, high: 190 });
    k.spectrum([60, side * half], [156, side * half], side * 24, { floor: 16, ceil: 120 });
  }
  k.closet([384, half], [432, half], 1);
  k.closet([832, -half], [896, -half], -1);
  // The apse, up two steps.
  const step = k.floor([960, -160, 992, 160], { floor: 12, ceil: 304, light: dress.light + 0.2, answers: 0.5, band: 0.1 });
  k.cut(step, [960, -48, 992, 48], { floorTex: dress.floor2 });
  const apse = k.floor([[992, -160], [long, -64], [long, 64], [992, 160]], { floor: 24, ceil: 304, light: dress.light + 0.32, answers: 0.85, band: 0.1, wall: walls.marble });
  for (const side of SIDES) k.face([992, side * 160], [long, side * 64], { mid: walls.marblerelief, centred: true });
  if (apse) k.thing('candelabra', 1016, 104);
  k.thing('candelabra', 1016, -104);
  k.spot(1030, 40);
  k.spot(900, -40);
  k.spot(720, 60);
  k.goods(480, 30);
  k.goods(530, -30);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { z: 24, tall: 104, head: walls.marblerelief });
}

// The inside of something: no straight lines, ribs across it that close one after another as it
// swallows, a floor that is wet.
export function gullet(k) {
  const { dress } = k;
  const { walls, flats } = dress;
  const count = 9;
  const wall = walls.flesh;
  const wide = [Math.max(64, k.enter.wide / 2), 128, 96, 168, 120, 192, 136, 176, 104, 64];
  const swing = [0, 0, 24, 48, 40, 8, -32, -40, -16, 0];
  const ceil = [140, 148, 140, 176, 148, 192, 152, 180, 144];
  const run = 112;
  for (let i = 0; i < count; i++) {
    const [a, b] = [i * run, (i + 1) * run];
    const outline = (from, to) => {
      const at = (x) => { const t = (x - a) / run; return [swing[i] + (swing[i + 1] - swing[i]) * t, wide[i] + (wide[i + 1] - wide[i]) * t]; };
      const [[m0, w0], [m1, w1]] = [at(from), at(to)];
      return [[from, m0 - w0], [to, m1 - w1], [to, m1 + w1], [from, m0 + w0]];
    };
    // The rib, then the hollow after it.
    const rib = k.floor(outline(a, a + 16), { ceil: Math.max(132, ceil[i] - 12), wall: walls.fleshribs, hang: walls.fleshribs, ceilTex: flats.fleshfloor, floorTex: flats.fleshfloor, light: dress.light - 0.12 });
    k.press(rib, 0.06, i * 0.07);
    const lit = i % 2 === 1;
    const hollow = k.floor(outline(a + 16, b), { ceil: ceil[i], wall, ceilTex: flats.fleshfloor, floorTex: flats.fleshfloor, light: lit ? 0.95 : dress.light - 0.05, answers: lit ? 0.85 : 0.4, band: 0.08 + i * 0.05, back: i * 0.07 });
    if (i > 0 && i < count - 1) {
      const m = (swing[i] + swing[i + 1]) / 2;
      const [r, s] = [k.some(20, 34), k.some(24, 44)];
      k.cut(hollow, [[a + 28, m - r], [a + 52, m - s - 10], [a + 80, m - s], [a + 100, m - 8], [a + 92, m + r], [a + 62, m + s], [a + 34, m + r - 4]], { floor: -6, floorTex: flats.blood0, front: wall });
      if (!lit) {
        const w = Math.min(wide[i], wide[i + 1]) - 24;
        for (const side of SIDES) k.ram(hollow, octagon(a + 64, m + side * w, 16), { band: 0.3 + i * 0.08, high: 92, front: walls.fleshribs, floorTex: flats.fleshfloor });
      } else {
        const w = Math.min(wide[i], wide[i + 1]) - 36;
        k.spot(a + 70, m + w);
        k.spot(a + 70, m - w);
      }
    }
  }
  for (let i = 0; i <= count; i++) k.way([i * run, swing[i]]);
  k.thing('hanging', 392, 90);
  k.thing('hanging', 616, -100);
  k.thing('remains', 420, -40);
  k.thing('skulls', 640, 90);
  k.goods(560, 8);
  const end = count * run;
  k.floor([end, -64, 1088 - DEEP, 64], { wall, ceil: 128, light: dress.light, floorTex: flats.fleshfloor });
  return k.exit(1088, 0, 0, { wall });
}

// Tanks standing either side of the way, whose slime leaps out of them, with pipes across overhead
// that come down.
export function pumps(k) {
  const { dress } = k;
  const { walls, flats } = dress;
  const [long, half, tall] = [832, 352, 200];
  const main = k.floor([[0, -128], [96, -half], [long - 96, -half], [long, -128], [long, 128], [long - 96, half], [96, half], [0, 128]], { ceil: tall, light: dress.light - 0.1 });
  const way = k.cut(main, [0, -64, long, 64], { floorTex: flats.floorgrate });
  for (const [i, x] of [192, 416, 640].entries()) {
    for (const side of SIDES) {
      // A tank: a rim to look over, and what is in it.
      const at = [x, side * 200];
      const rim = k.cut(main, octagon(...at, 88), { floor: 32, front: walls.hazard, floorTex: flats.hazardfloor, brighter: 0.1 });
      const pool = k.cut(rim, octagon(...at, 72), { floor: 12, floorTex: flats.slime0, wall: dress.pitside, ceil: tall + 40, light: 1, answers: 0.85, band: 0.1 + i * 0.3, ceilTex: dress.glow, low: walls.support });
      k.ram(pool, octagon(...at, 40), { band: (side > 0 ? 0 : 0.35) + i * 0.3, low: 2, high: 168, floorTex: flats.slime0, front: walls.slimefall });
      if (i !== 1) k.recess([x - 32, side * half], [x + 32, side * half], side * 16, { floor: 0, ceil: 160, mid: walls.slimefall, ends: dress.trim, light: 1, answers: 0.85, band: 0.1 });
      else k.closet([x - 32, side * half], [x + 32, side * half], side);
      k.face([x + 64, side * half], [x + 128, side * half], { mid: walls.pipes, centred: true });
      k.spot(x + 112, side * 150);
    }
    // Pipes over the way.
    for (const dx of [-24, 8]) k.press(k.beam(way, [x + dx, -64, x + dx + 16, 64], { ceil: 168, hang: walls.pipes, ceilTex: dress.ceil2 }), dx < 0 ? 0.08 : 0.5, i * 0.06);
  }
  for (const x of [64, 256, 512, 704]) k.lampOver(way, [x, -64, x + 64, 64], { band: 0.6, back: x / 2000 });
  k.stand(110, 200);
  k.stand(120, -180);
  k.stand(750, 200);
  k.goods(420, 20);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { beside: 64, lamps: false, tall: 120 });
}
