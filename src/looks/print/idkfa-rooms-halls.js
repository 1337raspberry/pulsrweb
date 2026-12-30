// The big rooms indoors of the corridor game's level, those that come up in most biomes.
import { DEEP, octagon } from './idkfa-mason.js';

const SIDES = [-1, 1];

// Two rows of blocks that stand as high as the music is loud, a stretch of the sound to each,
// the bass nearest: either up out of the floor or down from the ceiling.
export function bars(k) {
  const { dress } = k;
  const hangs = k.chance(0.35);
  // Now and then each stretch of the sound has its own colour of light.
  const dyed = k.chance(0.35);
  const count = 7;
  const long = 128 + count * 128;
  const [half, tall] = [256, hangs ? 176 : 208];
  const main = k.floor([[0, -128], [64, -half], [long, -half], [long, half], [64, half], [0, 128]], { ceil: tall, light: dress.light - 0.1 });
  const way = k.cut(main, [64, -64, long, 64], { floorTex: dress.floor2, lift: 32, light: dress.light, ceilTex: dress.ceil2 });
  for (let i = 0; i < count; i++) {
    const x = 96 + i * 128;
    const band = i / (count - 1);
    if (i % 2 === 1) k.lampOver(way, [Math.round(x / 64) * 64, -64, Math.round(x / 64) * 64 + 64, 64], { band: 0.1, back: i * 0.05 });
    for (const side of SIDES) {
      const [y0, y1] = [side * 104, side * half];
      const cell = k.cut(main, [x, y0, x + 128, y1], { light: 0.92, answers: 0.85, band, tint: dyed ? 1 + Math.min(2, Math.floor(band * 3)) : 0 });
      const block = k.cut(cell, [x + 24, side * 128, x + 88, side * 192], hangs
        ? { ceil: tall - 8, hang: dress.block, ceilTex: dress.top, light: 1, answers: 0.85, band }
        : { floor: 8, front: dress.block, floorTex: dress.top, light: 1, answers: 0.85, band });
      if (hangs) k.mover(block, band, tall - 12, 48, 'ceil');
      else k.mover(block, band, 10, 172);
      k.face([x, side * half], [x + 112, side * half], { mid: i % 3 === 1 ? k.accent() : dress.wall, centred: true });
      k.face([x + 112, side * half], [x + 128, side * half], { mid: dress.trim, u: 0 });
    }
    if (i % 2 === 0) k.spot(x + 108, k.pick(SIDES) * 84);
  }
  k.spot(long - 40, -96);
  k.spot(long - 40, 96);
  k.goods(long / 2, 32);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { beside: half - 64, wide: 128, tall: 128 });
}

// A nave with a row of pillars down either side, which rise and fall in turn, and low dark aisles
// behind them.
export function pillars(k) {
  const { dress } = k;
  const count = k.pick([3, 4]);
  const long = count * 192 + 64;
  const half = 320;
  const [low, high] = [128, k.pick([208, 240])];
  const main = k.floor([[0, -192], [96, -half], [long, -half], [long, half], [96, half], [0, 192]], { ceil: low, light: dress.light - 0.16 });
  const nave = k.cut(main, [64, -128, long, 128], { ceil: high, light: dress.light + 0.08, floorTex: dress.floor2, band: 0.1 });
  for (let i = 0; i < count; i++) {
    const x = 128 + i * 192;
    if (i % 2 === 0 || count === 3) k.lampOver(nave, [x, -64, x + 64, 64], { lift: 24, band: 0.15 + i * 0.2, back: i * 0.08 });
    for (const side of SIDES) {
      if (i < count - 1) {
        const [shape, band] = [octagon(x + 128, side * 168, 30), (side > 0 ? 0 : 0.4) + i * 0.25];
        if (i % 2) k.hammer(main, shape, { band, back: i * 0.05, low: 36, hang: dress.block });
        else k.ram(main, shape, { band, back: i * 0.05, high: 124 });
      }
      // Behind, between the pillars, a lit hollow.
      const at = [[x, side * half], [x + 64, side * half]];
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
        k.recess(...at, side * 48, { ceil: 112, floor: 8, mid: k.accent(), ends: dress.trim, light: 1, answers: 0.85, band: 0.3 + 0.2 * i });
        k.cut(main, [x, side * 208, x + 64, side * half], { light: dress.light, answers: 0.5, band: 0.3 + 0.2 * i });
        k.spot(x + 32, side * 256);
      } else {
        k.closet(...at, side);
        k.spot(x + 32, side * 216);
      }
      k.face([x + 96, side * half], [x + 160, side * half], { mid: dress.wall2, centred: true });
    }
  }
  for (const side of SIDES) {
    k.ram(main, [long - 64, side * 148 - 16, long - 32, side * 148 + 16], { band: side > 0 ? 0.05 : 0.5, high: 122 });
    k.lamp(long - 48, side * 100);
  }
  k.goods(320, -48);
  k.goods(352, 56);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { beside: half - 64, tall: 120 });
}

// A walkway over a channel of something nobody should fall into, which pours out of the walls and
// has posts that shoot up out of it.
export function channel(k) {
  const { dress } = k;
  const half = 320;
  const long = 896;
  const down = -40;
  const bend = k.pick([64, 96]);
  const tall = 192;
  const pit = k.floor([0, -half, long, half], { floor: down, ceil: tall, floorTex: dress.pit, wall: dress.wall, light: 0.85, answers: 0.5, band: 0.06, step: dress.pitside, low: dress.pitside });
  // The walkway, with a kink in it.
  const [p, q, r, s] = [288, 288 + bend, 544, 544 + bend];
  const line = [[0, 0], [p, 0], [q, bend], [r, bend], [s, 0], [long, 0]];
  const wide = 64;
  for (let i = 0; i < line.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [line[i], line[i + 1]];
    const half = i ? wide : Math.max(wide, k.enter.wide / 2);
    k.cut(pit, [[x0, y0 - half], [x1, y1 - half], [x1, y1 + half], [x0, y0 + half]], {
      floor: 0, ceil: tall - 40, floorTex: dress.floor2, ceilTex: dress.ceil2, front: dress.trim, light: dress.light + (i % 2 ? 0.14 : -0.06), band: 0.4, hang: dress.trim,
    });
  }
  k.way(...line);
  const posts = [[96, 144], [96, -144], [224, 144], [224, -144], [352, -128], [480, -128], [608, 172], [608, -144], [736, 144], [736, -144], [848, 128], [848, -128]];
  posts.forEach(([x, y], i) => k.ram(pit, octagon(x, y, 22), { band: (i % 5) / 4, back: (i >> 1) * 0.03, low: 20, high: 150, front: i % 3 ? k.piston : dress.block, floorTex: dress.floor2 }));
  for (const side of SIDES) {
    const edge = 224;
    for (const [from, to, i] of [[0, 192, 0], [256, 448, 1], [512, 704, 2], [768, long, 3]]) {
      const ledge = k.cut(pit, [from, side * edge, to, side * half], { floor: 16, ceil: 144, floorTex: dress.floor, front: dress.pitside, light: dress.light - 0.06, hang: dress.wall });
      const mid = (from + to) / 2;
      if (i === 1 || i === 2) {
        k.lampIn([mid - 32, side * half], [mid + 32, side * half], side * 12, { floor: 32, ceil: 120, band: 0.4 + i * 0.2 });
        k.cut(ledge, [mid - 48, side * edge, mid + 48, side * half], { light: 1, answers: 0.55, band: 0.4 + i * 0.2 });
        k.spot(mid + 64, side * 268, 'ledge');
        k.spot(mid - 64, side * 268, 'ledge');
      } else k.face([mid - 64, side * half], [mid + 64, side * half], { mid: k.accent(), centred: true });
    }
    // Where it pours in, between the ledges.
    for (const x of [192, 448, 704]) k.recess([x, side * half], [x + 64, side * half], side * 16, { floor: down, ceil: 144, floorTex: dress.pit, mid: dress.fall, ends: dress.trim, light: 1, answers: 0.85, band: 0.06 });
  }
  k.spot(long - 60, 34);
  k.goods(q + 64, bend);
  return k.exit(long + DEEP, 0, 0, { beside: half - 64 });
}

// A round room of eight sides. Either it steps down to a lit middle, or the middle is a pit with
// a column of the music in it and the way goes round. Its posts move either way.
export function round(k) {
  const { dress } = k;
  const [reach, half] = [320, 128];
  const mid = reach;
  const turns = k.chance(0.5);
  const pool = !turns && k.chance(0.6);
  const main = k.floor(octagon(mid, 0, reach, half), { ceil: 144, light: dress.light - 0.08 });
  if (pool) {
    const rim = k.cut(main, octagon(mid, 0, 144, 60), { floor: 8, ceil: 176, floorTex: dress.floor2, front: dress.trim, light: dress.light + 0.1, answers: 0.5, band: 0.1 });
    const pit = k.cut(rim, octagon(mid, 0, 120, 50), { floor: -40, ceil: 240, floorTex: dress.pit, wall: dress.pitside, low: dress.pitside, light: 1, answers: 0.85, band: 0.06, top: dress.wall2 });
    const post = k.cut(pit, octagon(mid, 0, 40, 16), { floor: 0, front: dress.block, floorTex: dress.top, ceil: 248, ceilTex: dress.glow, light: 1, answers: 0.85 });
    k.mover(post, 0.05, 0, 150);
    k.way([0, 0], [64, 0], [128, -112], [mid - 90, -222], [mid + 90, -222], [mid * 2 - 128, -112], [mid * 2 - 64, 0]);
    k.goods(mid, -222);
  } else {
    const ring = k.cut(main, octagon(mid, 0, 208, 86), { floor: -8, ceil: 176, floorTex: dress.floor2, light: dress.light, band: 0.3 });
    const pit = k.cut(ring, octagon(mid, 0, 144, 60), { floor: -16, ceil: 224, floorTex: dress.floor, light: dress.light + 0.15, answers: 0.5, band: 0.2, top: dress.wall2 });
    k.lampOver(pit, [mid - 64, -64, mid + 64, 64], { lift: 8, band: 0.1, floorTex: dress.floor2, answers: 0.85 });
    if (turns) k.way([0, 0], [mid - 64, 0], [mid, 64], [mid, reach]);
    else k.way([0, 0], [mid * 2, 0]);
    k.goods(mid, 0);
  }
  // Something in each of the slanting sides.
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  corners.forEach(([sx, sy], i) => {
    const a = [mid + sx * (half + 40), sy * (reach - 40)];
    const b = [mid + sx * (reach - 40), sy * (half + 40)];
    const side = sx * sy > 0 ? 1 : -1;
    if (i % 2 === 0 || sx > 0) {
      k.recess(a, b, side * 64, { floor: 16, ceil: 120, mid: k.accent(), ends: dress.trim, light: 1, answers: 0.85, band: 0.25 * i + 0.1 });
      const c = [mid + sx * 262, sy * 262];
      k.spot(...c, 'floor');
    } else k.closet([mid + sx * (half + 64), sy * (reach - 64)], [mid + sx * (reach - 64), sy * (half + 64)], side);
    k.ram(main, octagon(mid + sx * 200, sy * 200, 22), { band: i / 3, high: 138, front: i % 2 ? k.piston : dress.block });
    k.spot(mid + sx * 160, sy * 250);
  });
  if (!turns) {
    for (const side of SIDES) k.spectrum([mid - 80, side * reach], [mid + 80, side * reach], side * 24, { count: 8, ceil: 128 });
    return k.exit(mid * 2 + DEEP, 0, 0, { beside: half - 64 });
  }
  k.recess([mid * 2, -96], [mid * 2, 96], -32, { mid: k.accent(), ends: dress.trim, ceil: 128, light: 1, answers: 0.85, band: 0.6 });
  k.spectrum([mid - 80, -reach], [mid + 80, -reach], -24, { count: 8, ceil: 128 });
  return k.exit(mid, reach + DEEP, 1, { beside: half - 64 });
}

// Stacks of goods with a way winding between them, and strips of light overhead. Two stacks
// in three jump to the music.
export function store(k) {
  const { dress } = k;
  const [long, half, tall] = [832, 320, 208];
  const main = k.floor([[0, -128], [0, -192], [64, -half], [long, -half], [long, half], [64, half], [0, 192], [0, 128]], { ceil: tall, light: dress.light - 0.1 });
  const aside = k.pick([0, -64]);
  const line = [[0, 0], [192, 0], [288, 96], [448, 96], [576, -64], [704, -64], [long - 32, aside], [long, aside]];
  k.way(...line);
  // Each stack: its corner, how many crates wide and deep, and how high.
  const stacks = [
    [128, 128, 1, 1, 64], [192, 192, 1, 2, 128], [128, 256, 1, 1, 128], [320, 192, 2, 1, 64], [384, 256, 2, 1, 128],
    [256, -128, 2, 1, 64], [256, -256, 2, 2, 128], [128, -256, 1, 2, 64], [384, -64, 1, 1, 64],
    [448, -256, 1, 1, 64], [512, 64, 2, 2, 128], [640, 64, 1, 1, 64], [576, 256, 1, 1, 64],
    [576, -256, 2, 1, 128], [704, 192, 2, 2, 128], [704, -256, 1, 1, 64],
  ];
  const [small, big] = dress.goods;
  for (const [i, [x, y, w, d, high]] of stacks.entries()) {
    const front = high >= 128 ? big : small;
    if (i % 3 !== 1) {
      k.ram(main, [x, y, x + w * 64, y + d * 64], { band: (i % 7) / 6, low: high * 0.6, high: high * 1.45, front, floorTex: dress.goodsTop, light: Math.min(1, dress.light), answers: 0.5 });
      continue;
    }
    if (k.chance(0.12)) continue;
    k.cut(main, [x, y, x + w * 64, y + d * 64], { floor: high, front, floorTex: dress.goodsTop, brighter: 0.05 });
    if (high === 64 && k.chance(0.4)) k.spot(x + 32, y + 32, 'ledge');
  }
  // Light, where there is room between the stacks.
  for (const [i, [x, y]] of [[192, -64], [320, 0], [448, 0], [640, -128]].entries()) {
    k.lampOver(main, [x, y, x + (i === 2 ? 64 : 64), y + (i === 0 || i === 3 ? 128 : 128)], { lift: 8, band: 0.2 * i + 0.1, back: i * 0.08, light: 0.95 });
  }
  for (const side of SIDES) {
    k.face([448, side * half], [576, side * half], { mid: k.accent(), centred: true });
    k.lampIn([80, side * half], [112, side * half], side * 8, { band: 0.6 });
  }
  for (const y of [aside + 104, aside - 104]) k.ram(main, [long - 36, y - 16, long - 4, y + 16], { band: y > aside ? 0.05 : 0.5, high: 172 });
  k.spot(230, -96);
  k.spot(480, 170);
  k.spot(540, -160);
  k.spot(780, 96);
  k.spot(790, -140);
  k.goods(368, 96);
  return k.exit(long + DEEP, aside, 0, { beside: half - 128 });
}

// A tall hall with a raised walk down each side for others to shoot from, steps up to them, and a
// row of rams before each.
export function balcony(k) {
  const { dress } = k;
  const [long, half, edge, high, tall] = [832, 320, 208, 72, 248];
  const main = k.floor([[0, -128], [48, -edge], [long, -edge], [long, edge], [48, edge], [0, 128]], { ceil: tall, light: dress.light - 0.04 });
  const path = k.cut(main, [64, -64, long, 64], { floorTex: dress.floor2, lift: 16, ceilTex: dress.ceil2 });
  for (const [i, x] of [128, 384, 640].entries()) k.lampOver(path, [x, -64, x + 64, 64], { lift: 24, band: 0.1 + 0.3 * i, back: i * 0.1 });
  for (const side of SIDES) {
    // Three steps up at the near end or the far one, then the walk.
    const near = side > 0;
    const steps = [0, 1, 2].map((i) => (near ? 48 + i * 32 : long - (i + 1) * 32));
    steps.forEach((x, i) => k.floor([x, side * edge, x + 32, side * half], { floor: (i + 1) * 18, ceil: 200, light: dress.light + 0.1, answers: 0.5, band: 0.8 }));
    const [a, b] = near ? [144, long] : [48, long - 96];
    const walk = k.floor([a, side * edge, b, side * half], { floor: high, ceil: 200, light: dress.light - 0.12, front: dress.wall2, floorTex: dress.floor });
    for (let x = a; x < b - 16; x += 128) k.face([x, side * edge], [x + 16, side * edge], { low: dress.trim, u: 0 });
    const count = 4;
    for (let i = 0; i < count; i++) {
      const x = a + 40 + i * 168;
      if (i % 2 === (near ? 0 : 1)) {
        k.recess([x, side * half], [x + 64, side * half], side * 16, { floor: high + 16, ceil: high + 104, mid: dress.strip, ends: dress.trim, light: 1, answers: 0.85, band: 0.25 * i });
        k.cut(walk, [x - 16, side * edge, x + 80, side * half], { light: dress.light + 0.2, answers: 0.85, band: 0.25 * i });
      } else k.closet([x, side * half], [x + 64, side * half], side, { floor: high, panel: k.accent() });
      k.spot(x + 100, side * 256, 'ledge');
    }
    // Something in the wall under the walk.
    k.face([384 - 32, side * edge], [384 + 96, side * edge], { low: k.accent(), centred: true, v: 0 });
    k.spot(480, side * 136);
    [176, 288, 536, 656].forEach((x, i) => k.ram(main, [x, side * 172, x + 28, side * 200], { band: (side > 0 ? i : 3 - i) / 3, back: i * 0.04, high: 168, front: i % 2 ? k.piston : dress.block }));
    k.ram(main, [long - 40, side * 168 - 16, long - 8, side * 168 + 16], { band: 0.05, high: 236 });
  }
  k.spot(620, 90);
  k.goods(420, 0);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { beside: edge - 64, tall: 128, lamps: true });
}
