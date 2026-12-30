// The parts of the corridor game's level that are out of doors. What bounds them is lower than
// the sky is, so the mountains show over the top of it.
import { DEEP, octagon } from './idkfa-mason.js';

const SIDES = [-1, 1];
// How high the fronts of buildings stand, which is where the sky starts over a yard.
const FRONT = 208;

const open = (dress, look = {}) => ({ floor: 0, ceil: FRONT, sky: dress.sky, floorTex: dress.ground, wall: dress.bank, light: 0.86, band: 0.08, ...look });

// A yard between two buildings: banks round it, rocks to stand on, a path across. The rocks, the
// shed and some of the banks jump, and so do posts along the path.
export function yard(k) {
  const { dress } = k;
  const long = 1024 - DEEP;
  const west = [[0, 224], [96, 352], [352, 416], [640, 384], [832, 448], [long, 224]];
  const east = [[0, -224], [128, -384], [448, -352], [704, -448], [long, -224]];
  const main = k.floor([...east, ...[...west].reverse()], open(dress));
  k.face([0, -224], [0, 224], { mid: dress.house });
  k.face([long, -224], [long, 224], { mid: dress.house });
  const heights = [168, 112, 88, 136, 184];
  for (const [line, side] of [[west, 1], [east, -1]]) {
    for (let i = 0; i < line.length - 1; i++) {
      const end = i === 0 || i === line.length - 2;
      const high = heights[(i + (side > 0 ? 0 : 2)) % heights.length] + (end ? 40 : 0);
      const bank = k.bank(line[i], line[i + 1], end ? high : high * 0.7, dress.bank, side);
      if (!end) k.heave(bank, side > 0 ? 0.05 : 0.4, high * 0.7, high * 0.7 + 64, i * 0.04);
    }
  }
  // The path, its slabs lit in turn.
  const aside = k.pick([64, -64]);
  const line = [[0, 0], [256, 0], [416, 96], [608, 96], [768, aside], [long, aside]];
  k.way(...line);
  for (let i = 0; i < line.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [line[i], line[i + 1]];
    k.cut(main, [[x0, y0 - 56], [x1, y1 - 56], [x1, y1 + 56], [x0, y0 + 56]], { floorTex: dress.floor2, light: i % 2 ? 0.7 : 0.88, answers: 0.5, band: i / 5 });
  }
  // Ground that rises at the sides, in two steps.
  const rise = k.cut(main, [[352, -352 + 16], [448, -336], [688, -424], [768, -352], [704, -160], [512, -128], [352, -208]], { floor: 24, front: dress.bank, brighter: -0.08 });
  k.cut(rise, [[448, -312], [672, -384], [704, -336], [656, -208], [512, -192], [432, -240]], { floor: 56, front: dress.bank, brighter: 0.1 });
  k.spot(560, -270, 'ledge');
  k.spot(660, -300, 'ledge');
  k.heave(k.block(main, [[128, 208], [208, 184], [256, 240], [224, 304], [144, 288]], 48), 0.1, 48, 150);
  k.heave(k.block(main, [[512, 240], [576, 224], [608, 272], [560, 320]], 64), 0.5, 64, 190);
  [[168, 92], [168, -92], [336, -60], [512, 12], [512, 184], [688, -104], [892, 150], [892, -150]].forEach(([x, y], i) => {
    k.ram(main, octagon(x, y, 13), { band: (i % 4) / 3, back: i * 0.02, high: 124 });
  });
  // A shed, with a lamp by its door.
  k.heave(k.block(main, [704, 224, 832, 320], 100, dress.accents[0]), 0.25, 100, 168);
  k.face([736, 224], [768, 224], { low: dress.strip, centred: true, v: 28 });
  k.thing('deadtree', 330, 260);
  k.thing('deadtree', 180, -240);
  k.thing('deadtree', 870, -260);
  k.thing('stump', 420, 300);
  k.thing('stump', 300, -300);
  k.lamp(60, 104);
  k.lamp(60, -104);
  for (const [x, y] of [[380, -90], [460, 200], [800, 130], [860, -110], [640, 190]]) k.spot(x, y);
  k.closet([0, 128], [0, 192], 1, { wall: dress.house });
  k.goods(512, 96);
  k.goods(300, -60);
  return k.exit(long + DEEP, aside, 0, { beside: 96, tall: 128, wall: dress.wall, outside: true });
}

// A cutting through rock, winding, its sides now high and now low, and never still.
export function ravine(k) {
  const { dress } = k;
  const line = [[0, 0], [160, 0], [320, 144], [512, 144], [704, -32], [864, -32], [960, 0]];
  const [near, far] = [[96, 128, 144, 96, 128, 112, 96], [112, 160, 112, 144, 176, 128, 96]];
  const high = [208, 128, 88, 144, 104, 208];
  const low = [208, 96, 136, 80, 152, 208];
  k.way(...line);
  const grounds = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [line[i], line[i + 1]];
    const shape = [[x0, y0 - near[i]], [x1, y1 - near[i + 1]], [x1, y1 + far[i + 1]], [x0, y0 + far[i]]];
    const ground = k.floor(shape, open(dress, { light: i % 2 ? 0.62 : 0.86, band: i / 6 }));
    grounds.push(ground);
    const side = (a, b, tall, way, band) => {
      const bank = k.bank(a, b, tall > 160 ? tall : tall * 0.75, dress.bank, way);
      if (tall <= 160) k.heave(bank, band, tall * 0.75, tall * 0.75 + 76, i * 0.05);
    };
    side(shape[0], shape[1], low[i], -1, 0.05 + 0.15 * i);
    if (i !== 2) side(shape[3], shape[2], high[i], 1, 0.65 - 0.12 * i);
    else {
      // A shelf in the rock, wide enough to stand on.
      const back = [[x0 + 16, y0 + far[i] + 80], [x1 - 16, y1 + far[i + 1] + 80]];
      k.floor([shape[3], shape[2], back[1], back[0]], open(dress, { floor: 64, front: dress.bank }));
      k.bank(shape[3], back[0], 176);
      k.heave(k.bank(...back, 120), 0.1, 120, 196);
      k.bank(back[1], shape[2], 200);
    }
    if (i === 1 || i === 3) {
      const [mx, my, slope] = [(x0 + x1) / 2, (y0 + y1) / 2, (y1 - y0) / (x1 - x0)];
      const pool = [[-56, -40], [-16, -60], [44, -44], [60, 12], [24, 52], [-36, 44]].map(([x, y]) => [mx + x, my + x * slope + y]);
      k.cut(ground, pool, { floorTex: dress.pit, floor: -8, light: 1, answers: 0.85, band: 0.06, front: dress.bank });
    }
  }
  for (const [i, [x, y]] of [[112, 84], [96, -84], [352, 70], [496, 76], [620, 128], [812, 60], [800, -120], [908, -88]].entries()) {
    k.ram(grounds[Math.min(5, line.findIndex(([to]) => to > x) - 1)], octagon(x, y, 14), { band: (i % 4) / 3, high: 120, front: i % 2 ? k.piston : dress.bank });
  }
  k.spot(390, 304, 'ledge');
  k.spot(456, 312, 'ledge');
  for (const [x, y] of [[300, 40], [470, 70], [560, 180], [740, 60], [820, -110], [900, 40]]) k.spot(x, y);
  k.thing('deadtree', 540, 230);
  k.thing('stump', 250, -60);
  k.thing('deadtree', 760, 110);
  k.litter(660, -90);
  k.goods(420, 144);
  k.lamp(930, 70);
  k.lamp(930, -70);
  return k.exit(1024, 0, 0, { beside: 32, tall: 120, wall: dress.wall });
}

// A causeway over a lake, with rocks standing in it, some of which rise and sink with the music.
export function bridge(k) {
  const { dress } = k;
  const long = 1088 - DEEP;
  const half = 448;
  const down = -56;
  const lake = k.floor([[0, -160], [160, -half], [832, -half], [long, -160], [long, 160], [832, half], [160, half], [0, 160]], open(dress, { floor: down, floorTex: dress.pit, light: 0.82, answers: 0.85, band: 0.06, step: dress.pitside }));
  k.face([0, -160], [0, 160], { mid: dress.house });
  k.face([long, -160], [long, 160], { mid: dress.house });
  for (const side of SIDES) {
    k.bank([0, side * 160], [160, side * half], 160, dress.bank, side);
    k.bank([160, side * half], [480, side * half], side > 0 ? 40 : 88, dress.bank, side);
    k.bank([480, side * half], [832, side * half], side > 0 ? 104 : 24, dress.bank, side);
    k.bank([832, side * half], [long, side * 160], 176, dress.bank, side);
  }
  // The way over: broad slabs, stepping up to an island and down again.
  const slab = (shape, look) => k.cut(lake, shape, { floor: 0, floorTex: dress.floor, front: dress.pitside, light: 0.75, band: 0.4, ...look });
  const near = Math.max(64, k.enter.wide / 2);
  slab([0, -near, 256, near], {});
  slab([[256, -64], [352, 16], [352, 144], [256, 64]], { floor: 8, floorTex: dress.floor2, light: 0.88 });
  const isle = slab([[352, -32], [416, -96], [608, -96], [672, -32], [672, 144], [608, 208], [416, 208], [352, 144]], { floor: 16, floorTex: dress.ground, light: 0.7 });
  k.cut(isle, octagon(512, 64, 64), { floor: 24, floorTex: dress.top, light: 1, answers: 0.85, band: 0.1, front: dress.trim });
  slab([[672, 16], [768, -64], [768, 64], [672, 144]], { floor: 8, floorTex: dress.floor2, light: 0.88 });
  slab([768, -64, long, 64], {});
  k.way([0, 0], [256, 0], [352, 80], [672, 80], [768, 0], [long, 0]);
  for (const y of [0, 136]) k.ram(isle, octagon(640, y, 14), { band: y ? 0.5 : 0.05, high: 120 });
  // The rocks in the lake.
  const rocks = [[208, 200, 36], [288, 304, 44], [448, 320, 36], [608, 304, 48], [736, 216, 36], [240, -200, 40], [384, -256, 36], [544, -224, 44], [704, -272, 36], [832, -192, 40]];
  rocks.forEach(([x, y, r], i) => {
    const rock = k.cut(lake, octagon(x, y, r), { floor: down + 16, front: i % 2 ? dress.block : dress.pitside, floorTex: i % 2 ? dress.top : dress.ground, light: 1, answers: 0.85, band: i / 9 });
    k.mover(rock, (i % 5) / 4, down + 16, i % 2 ? 110 : 150);
  });
  k.spot(440, -40);
  k.spot(600, 160);
  k.spot(600, -40);
  k.spot(420, 170);
  k.spot(880, 36);
  k.lamp(400, -60);
  k.lamp(624, 176);
  k.goods(512, 64);
  return k.exit(long + DEEP, 0, 0, { beside: 96, tall: 120, outside: true });
}

// A walled court with a covered way through the middle of it, posts that jump and a roof whose ends
// come down.
export function fort(k) {
  const { dress } = k;
  const long = 1024 - DEEP;
  const tall = 176;
  const wood = dress.accents[0];
  const sky = open(dress, { ceil: tall, wall: dress.house });
  const [x0, x1] = [384, 640];
  for (const [a, b, i] of [[0, x0, 0], [x1, long, 1]]) {
    const wide = i ? 352 : 288;
    const court = k.floor([[a, -wide + 64], [a + 64, -wide], [b - 64, -wide], [b, -wide + 64], [b, wide - 64], [b - 64, wide], [a + 64, wide], [a, wide - 64]], sky);
    for (const side of SIDES) {
      k.bank([a, side * (wide - 64)], [a + 64, side * wide], 176, dress.house, side);
      k.heave(k.bank([a + 64, side * wide], [b - 64, side * wide], i ? 72 : 88, i ? dress.bank : wood, side), side > 0 ? 0.05 : 0.45, i ? 72 : 88, i ? 136 : 150);
      k.bank([b - 64, side * wide], [b, side * (wide - 64)], 176, dress.house, side);
      // Raised corners to stand on.
      k.cut(court, [a + 96, side * (wide - 80), b - 96, side * (wide - 8)], { floor: 48, front: wood, floorTex: dress.floor2, brighter: 0.05 });
      k.spot((a + b) / 2 - 40, side * (wide - 44), 'ledge');
      k.spot((a + b) / 2 + 40, side * 120);
      k.thing(k.pick(['deadtree', 'stump']), a + 60, side * (wide - 120));
    }
    for (const x of [a + 88, b - 96]) {
      for (const side of SIDES) k.ram(court, octagon(x, side * 88, 16), { band: (x === a + 88 ? 0.05 : 0.5) + (side > 0 ? 0 : 0.3), high: 148 });
    }
    k.cut(court, [a, -64, b, 64], { floorTex: dress.floor2, light: 0.88, answers: 0.5, band: 0.3 + i * 0.4 });
    k.face([a, -wide], [a, wide], { mid: i ? wood : dress.house });
    k.face([b, -wide], [b, wide], { mid: i ? dress.house : wood });
  }
  // The covered part: posts, a low roof, a hole in it.
  const roof = k.floor([x0, -224, x1, 224], { ceil: 136, floor: 8, light: dress.light - 0.2, floorTex: dress.floor2, wall: wood, top: wood });
  for (const x of [x0, x1]) {
    for (const side of SIDES) {
      k.solid(roof, [x === x0 ? x0 : x1 - 24, side * 96, x === x0 ? x0 + 24 : x1, side * 224], dress.wall);
      k.solid(roof, [x === x0 ? x0 + 88 : x1 - 112, side * 96, x === x0 ? x0 + 112 : x1 - 88, side * 120], dress.trim);
    }
  }
  k.cut(roof, [x0 + 64, -64, x1 - 64, 64], { ceil: tall, sky: dress.sky, light: 0.95, answers: 0.5, band: 0.12, floorTex: dress.ground });
  for (const x of [x0 + 24, x1 - 56]) k.press(k.cut(roof, [x, -64, x + 32, 64], { hang: k.piston, ceilTex: dress.ceil2 }), 0.08, x === x0 + 24 ? 0 : 0.1);
  for (const side of SIDES) {
    k.spectrum([x0 + 80, side * 224], [x0 + 176, side * 224], side * 24, { floor: 24, ceil: 112 });
    k.spot(x0 + 128, side * 170);
  }
  k.way([0, 0], [long, 0]);
  k.goods(x0 + 128, 24);
  k.goods(200, -30);
  return k.exit(long + DEEP, 0, 0, { beside: 160, tall: 120, wall: dress.wall, outside: true });
}
