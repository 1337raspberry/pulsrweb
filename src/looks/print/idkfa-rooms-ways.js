// The ways between the big rooms of the corridor game's level: corridors straight, bent and
// stepped. Each is laid out with what idkfa-mason.js gives (`k`) and says where its way out is.
import { DEEP } from './idkfa-mason.js';

const SIDES = [-1, 1];

// A corridor in bays, with a beam over each joint. A bay may swell out with slanting walls, and
// has lamps in its walls, one overhead, a panel worth looking at or something behind the wall.
// Either its beams come down one after another, or its door posts shoot up, or the sound stands
// in its walls.
export function hall(k) {
  const { dress } = k;
  const half = Math.max(k.pick([64, 80, 96]), k.enter.wide / 2);
  const bays = k.pick([3, 4, 4]);
  const ceil = k.pick([128, 136, 152]);
  const path = k.chance(0.5);
  const moves = k.pick(['beams', 'posts', 'walls']);
  const order = k.pick([['walls', 'over', 'alcove', 'walls'], ['over', 'alcove', 'walls', 'over'], ['alcove', 'over', 'walls', 'alcove']]);
  k.way([0, 0]);
  for (let i = 0; i < bays; i++) {
    const from = i * 192;
    const wide = i % 2 === (half < 96 ? 1 : 0) ? half + 32 : half;
    for (const x of [from, from + 176]) {
      const falls = moves === 'beams' && x > from;
      const joint = k.floor([x, -half, x + 16, half], { ceil: falls ? ceil - 4 : 104, wall: dress.trim, hang: falls ? k.piston : undefined, ceilTex: dress.ceil2, light: dress.light - 0.16 });
      if (falls) k.press(joint, 0.05, i * 0.09);
      if ((moves === 'posts' || (moves === 'walls' && order[i % order.length] === 'alcove')) && x > from) {
        for (const side of SIDES) k.ram(joint, [x, side * (half - 22), x + 16, side * half], { band: side > 0 ? 0.05 : 0.45, back: i * 0.09, high: 96 });
      }
      if (path) k.cut(joint, [x, -32, x + 16, 32], { floorTex: dress.floor2 });
    }
    const [a, b] = [from + 16, from + 176];
    const bay = wide === half ? k.floor([a, -half, b, half], { ceil, light: dress.light - 0.12 })
      : k.floor([[a, -half], [a + 32, -wide], [b - 32, -wide], [b, -half], [b, half], [b - 32, wide], [a + 32, wide], [a, half]], { ceil: ceil + 8, light: dress.light - 0.12 });
    const what = order[i % order.length];
    if (what === 'over') {
      const lamp = k.lampOver(bay, [from + 64, -64, from + 128, 64], { band: 0.35 + 0.1 * i, back: i * 0.06 });
      if (path) k.cut(lamp, [from + 64, -32, from + 128, 32], { floorTex: dress.floor2 });
      const shown = moves === 'walls' ? k.pick(SIDES) : 0;
      for (const side of SIDES) {
        if (side === shown) k.spectrum([from + 48, side * wide], [from + 144, side * wide], side * 24, { back: i * 0.06, hangs: k.chance(0.4) });
        else k.face([from + 32 + 16, side * wide], [b - 32, side * wide], { mid: k.accent(), centred: true });
      }
    } else if (path) k.cut(bay, [a, -32, b, 32], { floorTex: dress.floor2 });
    if (what === 'walls') {
      for (const side of SIDES) {
        if (moves === 'walls') k.spectrum([from + 56, side * wide], [from + 136, side * wide], side * 24, { count: 5, from: side > 0 ? 0 : 0.5, to: side > 0 ? 0.5 : 1, back: i * 0.06 });
        else k.lampIn([from + 64, side * wide], [from + 128, side * wide], side * 12, { band: 0.6, back: i * 0.06, floor: 16, ceil: 112 });
      }
      if (!path) k.cut(bay, [from + 64, -half, from + 128, half], { light: dress.light + 0.12, answers: 0.45, band: 0.6, back: i * 0.06 });
    }
    if (what === 'alcove') {
      const side = k.pick(SIDES);
      const deep = 64;
      const room = k.recess([from + 48, side * wide], [from + 144, side * wide], side * deep, { ceil: 112, ends: dress.trim, mid: k.accent(), light: 1, answers: 0.85, band: 0.25, floor: 8 });
      k.cut(room, [from + 64, side * (wide + 16), from + 128, side * (wide + deep)], { ceil: 120, ceilTex: dress.glow });
      k.spot(from + 96, side * (wide + 28));
      k.closet([from + 64, -side * wide], [from + 128, -side * wide], -side, {});
    } else k.spot(from + 128, half - 40);
  }
  const end = bays * 192;
  k.floor([end, -half, end + 64, half], { ceil, light: dress.light + 0.05 });
  k.goods(end - 96, k.pick([-24, 24]));
  k.way([end, 0]);
  return k.exit(end + 64 + DEEP, 0, 0, { beside: half - 64 });
}

// A long straight one whose lamps go off into the distance, each hearing the music a little later
// than the one before, so that every sound runs away down it. Every other dark length
// between them comes down as it passes, and the rest have blocks that shoot up at their sides.
export function run(k) {
  const { dress } = k;
  const half = Math.max(64, k.enter.wide / 2);
  const lamps = k.pick([7, 8]);
  const band = k.pick([0.06, 0.12, 0.45]);
  const over = k.chance(0.65);
  const odd = k.pick([0, 1]);
  for (let i = 0; i < lamps; i++) {
    const from = i * 128;
    const back = (i / (lamps - 1)) * 0.8;
    const falls = i % 2 === odd;
    const dark = k.floor([from, -half, from + 64, half], { ceil: falls ? 144 : 120, hang: falls ? k.piston : undefined, light: dress.light - 0.2, ceilTex: dress.ceil2 });
    if (falls) k.press(dark, band, back);
    else for (const s of SIDES) k.ram(dark, [from + 20, s * (half - 20), from + 44, s * half], { band, back, high: 100 });
    // The lit length swells a little to either side; its whole ceiling is the lamp, or its walls are.
    const [a, b, side] = [from + 64, from + 128, half + 16];
    k.floor([[a, -half], [a + 16, -side], [b - 16, -side], [b, -half], [b, half], [b - 16, side], [a + 16, side], [a, half]], {
      ceil: 128, light: 0.95, answers: 0.85, band, back, floorTex: dress.floor2, ceilTex: over ? dress.glow : dress.ceil, top: dress.trim,
    });
    for (const s of SIDES) k.face([a + 16, s * side], [b - 16, s * side], { mid: over && i % 2 ? dress.wall2 : dress.strip, centred: true });
    if (i > 1 && i % 2 === 0) k.spot(from + 88, k.pick(SIDES) * 40);
  }
  const end = lamps * 128;
  k.way([0, 0], [end, 0]);
  k.goods(end - 64, 0);
  // It ends in a small bright room, and as often as not a turn.
  const mid = end + 128;
  const hall = k.floor([[end, -half], [end + 64, -128], [end + 192, -128], [end + 256, -64], [end + 256, 64], [end + 192, 128], [end + 64, 128], [end, half]], { ceil: 168, light: dress.light + 0.12, answers: 0.5, band: 0.1 });
  k.lampOver(hall, [mid - 64, -64, mid, 64], { band });
  for (const s of SIDES) k.ram(hall, [end + 200, s * 68, end + 224, s * 92], { band: s > 0 ? 0.1 : 0.5, high: 148 });
  k.spot(mid + 72, -40);
  k.spot(mid, -88);
  if (k.chance(0.5)) {
    k.recess([end + 256, -64], [end + 256, 64], -24, { mid: k.accent(), ends: dress.trim, ceil: 144, light: 1, answers: 0.85, band: 0.7 });
    k.way([mid - 48, 0], [mid, 48], [mid, 128]);
    return k.exit(mid, 128 + DEEP, 1);
  }
  return k.exit(end + 256 + DEEP, 0);
}

// A corridor that goes off at a slant, comes straight and slants back, with a lamp in the wall
// that faces whoever comes round each bend. A length of every stretch comes down from overhead, and
// the straights have the sound standing in the wall.
export function zigzag(k) {
  const { dress } = k;
  const half = Math.max(80, k.enter.wide / 2);
  const swing = k.pick([128, 192]);
  const again = k.chance(0.5);
  const line = [[0, 0], [128, 0], [128 + swing, swing], [256 + swing, swing], [256 + swing * 2, 0]];
  if (again) line.push([384 + swing * 2, 0], [384 + swing * 3, swing], [448 + swing * 3, swing]);
  else line.push([384 + swing * 2, 0]);
  const ceils = [128, 144, 120, 160, 128, 144, 128];
  k.way(...line);
  for (let i = 0; i < line.length - 1; i++) {
    const [[x0, y0], [x1, y1]] = [line[i], line[i + 1]];
    const slant = y0 !== y1;
    // Each stretch in two or three lengths of light and dark.
    const parts = slant ? 3 : 2;
    for (let j = 0; j < parts; j++) {
      const [s, t] = [j / parts, (j + 1) / parts];
      const [xs, xt] = [x0 + (x1 - x0) * s, x0 + (x1 - x0) * t];
      const [ys, yt] = [y0 + (y1 - y0) * s, y0 + (y1 - y0) * t];
      const lit = slant ? j === 1 : j === 0;
      const falls = slant ? j === 1 : i > 0 && j === 0;
      const outline = [[xs, ys - half], [xt, yt - half], [xt, yt + half], [xs, ys + half]];
      const piece = k.floor(outline, {
        ceil: falls ? 144 : ceils[i], hang: falls ? k.piston : undefined, light: lit ? dress.light + 0.15 : dress.light - 0.18, answers: lit ? 0.8 : 0.4,
        band: 0.12 + 0.14 * i, back: i * 0.09, ceilTex: slant && j === 1 ? dress.ceil2 : dress.ceil, floorTex: lit ? dress.floor2 : dress.floor,
      });
      if (falls) k.press(piece, slant ? 0.08 : 0.5, i * 0.06);
      if (slant && j === 1) {
        // The two walls of a slant: the one that is seen on coming in has the lamp.
        const rises = y1 > y0;
        for (const side of SIDES) {
          const [a, b] = [[xs, ys + side * half], [xt, yt + side * half]];
          if ((side < 0) === rises) k.lampIn(a, b, side * 12, { band: 0.2 + 0.15 * i, floor: 16, ceil: 104 });
          else k.face(a, b, { mid: k.accent(), centred: true });
        }
      }
      if (!slant && j === 0 && x1 - x0 >= 128) k.spectrum([x0 + 24, y0 - half], [x0 + 104, y0 - half], -24, { count: 5, back: i * 0.06, hangs: i % 4 === 2 });
      if (piece && !slant && i > 0 && j === 0) k.spot((xs + xt) / 2, ys + (i % 4 === 2 ? 44 : -44));
    }
  }
  const [x, y] = line.at(-1);
  k.closet([256 + swing - 96, swing + half], [256 + swing - 32, swing + half], 1);
  k.goods(192 + swing, swing);
  return k.exit(x + DEEP, y, 0, { beside: 16 });
}

// A corner, its outer side cut off at a slant with something lit in it.
export function corner(k) {
  const { dress } = k;
  const half = 96;
  const across = k.pick([256, 320, 384]);
  const up = k.pick([256, 320]);
  const ceil = k.pick([128, 144, 160]);
  const arm = across - half - 32;
  // In along x.
  for (const [from, to, lit] of [[0, arm * 0.45, 0], [arm * 0.45, arm, 1]]) {
    const piece = k.floor([from, -half, to, half], { ceil: ceil - (lit ? 0 : 16), light: dress.light + (lit ? 0.05 : -0.18), answers: lit ? 0.6 : 0.4, ceilTex: lit ? dress.ceil : dress.ceil2 });
    if (lit) {
      // A row of blocks along its foot.
      const count = Math.floor((to - from) / 28);
      for (let i = 0; i < count; i++) k.ram(piece, [from + 4 + i * 28, -half, from + 28 + i * 28, -half + 24], { band: i / Math.max(1, count - 1), high: ceil - 24, front: i % 2 ? k.piston : dress.block });
    }
  }
  k.face([arm * 0.45, half], [arm, half], { mid: k.accent(), centred: true });
  k.lampIn([arm * 0.1, half], [arm * 0.1 + 32, half], 8, { band: 0.7 });
  k.lampIn([arm * 0.1, -half], [arm * 0.1 + 32, -half], -8, { band: 0.7 });
  // The corner itself.
  const [x0, x1] = [arm, across + half];
  const top = half + 32;
  const bend = k.floor([[x0, -half], [x1 - 112, -half], [x1, -half + 112], [x1, top], [across - half, top], [x0, half]], { ceil: ceil + 32, light: dress.light + 0.1, answers: 0.35, band: 0.1 });
  k.lampOver(bend, [across - 64, -64, across, 64], { band: 0.2 });
  const [a, b] = [[x1 - 96, -half + 16], [x1 - 16, -half + 96]];
  k.spectrum(a, b, -24, { ceil: ceil - 8, hangs: k.chance(0.4) });
  k.spot(across + 40, -24);
  k.spot(across - 40, -56);
  // And away to the left.
  const end = top + up;
  const last = k.floor([across - half, top, across + half, end], { ceil, light: dress.light - 0.12 });
  const press = k.cut(last, [across - half, top + 64, across + half, top + 128], { lift: -4, hang: k.piston, light: dress.light + 0.18, answers: 0.85, band: 0.45, ceilTex: dress.ceil2 });
  k.press(press, 0.05);
  for (const side of SIDES) k.lampIn([across + side * half, top + 80], [across + side * half, top + 112], -side * 8, { band: 0.45 });
  k.closet([across + half, top + 144], [across + half, top + 208], -1);
  k.goods(across, top + 96);
  k.way([0, 0], [across - 96, 0], [across, 96], [across, end]);
  return k.exit(across, end + DEEP, 1, { beside: half - 64 });
}

// A low way in that comes out in a tall hall with light falling from high up in its walls, and
// great rams standing where it might have had pillars.
export function crawl(k) {
  const { dress } = k;
  const low = 76;
  const near = Math.max(64, k.enter.wide / 2);
  k.way([0, 0]);
  for (let i = 0; i < 4; i++) {
    const from = i * 64;
    const lit = i % 2 === 1;
    k.floor([from, -near, from + 64, near], { ceil: low - (lit ? 0 : 8), light: lit ? 0.8 : 0.55, answers: lit ? 0.85 : 0.4, band: 0.08, back: 0.2 - i * 0.05, wall: lit ? dress.wall2 : dress.wall, ceilTex: dress.ceil2 });
    if (lit) for (const side of SIDES) k.spectrum([from + 4, side * near], [from + 60, side * near], side * 16, { count: 4, ceil: 64, from: side > 0 ? 0 : 0.55, to: side > 0 ? 0.45 : 1, back: 0.2 - i * 0.05 });
  }
  const [x0, x1] = [256, 832];
  const half = 256;
  const tall = 272;
  const cut = 80;
  const main = k.floor([[x0, -half + cut], [x0 + cut, -half], [x1 - cut, -half], [x1, -half + cut], [x1, half - cut], [x1 - cut, half], [x0 + cut, half], [x0, half - cut]], { ceil: tall, light: dress.light - 0.05 });
  // Bars of light across the floor, from the high windows.
  for (let i = 0; i < 3; i++) {
    const at = x0 + 128 + i * 128;
    k.cut(main, [[at, -half], [at + 64, -half], [at + 64, half], [at, half]], { light: 1, answers: 0.85, band: 0.2 + i * 0.3, back: i * 0.08, floorTex: dress.floor2 });
    for (const side of SIDES) {
      k.recess([at, side * half], [at + 64, side * half], side * 32, { floor: 152, ceil: 248, mid: dress.strip, ends: dress.trim, light: 1, answers: 0.85, band: 0.2 + i * 0.3, back: i * 0.08 });
      if (i !== 1) k.face([at - 64, side * half], [at, side * half], { mid: k.accent(), centred: true });
    }
    if (i < 2) for (const side of SIDES) k.ram(main, [at + 80, side * 152 - 20, at + 120, side * 152 + 20], { band: (side > 0 ? 0 : 0.4) + i * 0.2, low: 40, high: 232 });
  }
  for (const side of SIDES) {
    k.closet([x0 + cut + 8, side * half], [x0 + cut + 40, side * half], side);
    k.ram(main, [x1 - 76, side * 124 - 16, x1 - 44, side * 124 + 16], { band: side > 0 ? 0.1 : 0.7, high: 190, front: dress.block });
    k.spot(x1 - 144, side * 128);
  }
  k.spot(x0 + 160, -110);
  k.spot(x0 + 288, 130);
  const aside = k.pick([-64, 0, 64]);
  k.goods(x0 + 288, 40);
  k.way([x0 + 288, 0], [x1 - 48, aside], [x1, aside]);
  return k.exit(x1 + DEEP, aside, 0, { beside: half - cut - 64 - Math.abs(aside), lamps: true, tall: 120 });
}

// A flight of steps between two high ledges, up or down, each step lit by its own stretch of the
// sound, with a post at either end of it that stands as high. Its foot is a low landing and its
// head a tall one.
export function stairs(k) {
  const { dress } = k;
  const up = k.lean > 0;
  const steps = k.pick([6, 8, 8]);
  const rise = 16;
  const total = steps * rise;
  const to = up ? total : -total;
  const [x0, half, wide] = [192, 96, 208];
  const roof = (up ? total : 0) + 160;
  const from = k.floor([[0, -half], [32, -128], [x0, -128], [x0, 128], [32, 128], [0, half]], { ceil: up ? 128 : roof - 24, light: dress.light });
  k.lampOver(from, [64, -64, 128, 64], { band: 0.2 });
  const shown = k.pick(SIDES);
  k.face([48, -shown * 128], [176, -shown * 128], { mid: k.accent(), centred: true });
  k.spectrum([56, shown * 128], [152, shown * 128], shown * 24, { ceil: up ? 104 : 120 });
  for (const side of SIDES) k.ram(from, [x0 - 28, side * 100, x0 - 4, side * 124], { band: side > 0 ? 0.05 : 0.5 });
  const run = 40;
  for (let i = 0; i < steps; i++) {
    const x = x0 + i * run;
    const floor = up ? (i + 1) * rise : -(i + 1) * rise;
    k.floor([x, -half, x + run, half], { floor, ceil: roof, light: dress.light + (i % 2 ? -0.1 : 0.12), answers: 0.85, band: i / (steps - 1), floorTex: dress.floor2 });
  }
  const x1 = x0 + steps * run;
  const x2 = x1 + 256;
  const ledge = up ? to : 0;
  const landing = k.floor([[x1, -half], [x1, -wide], [x2 - 64, -wide], [x2, -wide + 64], [x2, wide - 64], [x2 - 64, wide], [x1, wide], [x1, half]], { floor: to, ceil: roof, light: dress.light + 0.05 });
  k.lampOver(landing, [Math.ceil(x1 / 64) * 64 + 64, -64, Math.ceil(x1 / 64) * 64 + 128, 64], { lift: 16, band: 0.1 });
  for (const side of SIDES) {
    // The ledges, level with the high end.
    const [y0, y1] = [side * half, side * wide];
    const walk = k.floor([x0, y0, x1, y1], { floor: ledge, ceil: roof - 24, light: dress.light - 0.15, front: dress.wall2, wall: dress.wall });
    for (let i = 0; i < steps; i++) k.ram(walk, [x0 + i * run + 8, y0, x0 + i * run + 32, side * (half + 20)], { band: i / (steps - 1), high: 100, front: i % 2 ? k.piston : dress.block });
    k.ram(landing, [x2 - 56, side * 128, x2 - 24, side * 160], { band: side > 0 ? 0.05 : 0.5, high: 136 });
    for (let i = 0; i < 2; i++) {
      const x = x0 + 40 + i * 128;
      k.lampIn([x, y1], [x + 48, y1], side * 12, { floor: ledge + 24, ceil: ledge + 104, band: 0.5 + 0.4 * i });
      k.spot(x + 72, side * (half + 48), 'ledge');
    }
    k.face([x1 + 32, y1], [x2 - 80, y1], { mid: k.accent(), centred: true });
  }
  k.spot(x1 + 160, 96);
  k.spot(x1 + 176, -96);
  k.goods(x1 + 96, 0);
  k.way([0, 0], [x2, 0]);
  const over = Math.ceil((x2 + DEEP) / 64) * 64;
  if (over - DEEP > x2) k.floor([x2, -wide + 64, over - DEEP, wide - 64], { floor: to, ceil: roof - 24, light: dress.light - 0.1 });
  return k.exit(over, 0, 0, { z: to, beside: wide - 128, lamps: true });
}

// A gallery with windows down one side, onto the open: the light falls through them in slanting
// patches across the floor. What stands outside is thrown about by the music, and so are blocks
// along the wall across from it.
export function windows(k) {
  const { dress } = k;
  const half = 96;
  const bays = k.pick([3, 4]);
  const long = bays * 192 + 64;
  const ceil = 136;
  const main = k.floor([0, -half, long, half], { ceil, light: dress.light - 0.12 });
  const [sill, head, thick] = [36, 116, 24];
  for (let i = 0; i < bays; i++) {
    const x = 64 + i * 192;
    k.recess([x, half], [x + 128, half], thick, { floor: sill, ceil: head, ends: dress.trim, front: dress.wall, light: 0.9, floorTex: dress.floor2 });
    k.face([x, half], [x + 128, half], { shade: 0 });
    // The patch of light under it.
    k.cut(main, [[x, half], [x + 128, half], [x + 192, -48], [x + 64, -48]], { light: dress.light + 0.2, answers: 0.35, band: 0.3 + i * 0.2, back: i * 0.1 });
    // And across from it.
    const [a, b] = [[x + 32, -half], [x + 96, -half]];
    if (i % 2 === 0) {
      k.closet(a, b, -1, { panel: dress.wall2 });
      for (const at of [x - 8, x + 112]) k.ram(main, [at, -half, at + 24, -half + 24], { band: i ? 0.6 : 0.05, back: at > x ? 0.08 : 0, high: 112 });
    } else k.spectrum([x + 16, -half], [x + 112, -half], -24, {});
    k.face([x + 128, -half], [x + 192, -half], { mid: k.accent(), centred: true });
    if (i > 0) k.spot(x - 24, 56);
    k.spot(x + 64, -56);
  }
  // Outside: rough ground, a bank round it, something built at the far end.
  const y = half + thick;
  const ground = -40;
  const sky = { floor: ground, ceil: 260, sky: dress.sky, floorTex: dress.ground, wall: dress.house, light: 0.8, band: 0.05 };
  const [w, e, far] = [-160, long + 160, y + 480];
  const yard = k.floor([[w, y], [e, y], [e + 64, y + 224], [e - 128, far], [w + 192, far - 32], [w - 64, y + 256]], sky);
  const high = (n) => ground + n;
  k.bank([e, y], [e + 64, y + 224], high(200), dress.house, -1);
  k.bank([e + 64, y + 224], [e - 128, far], high(k.pick([96, 128])), dress.bank, -1);
  const hill = k.pick([72, 104]);
  k.heave(k.bank([e - 128, far], [w + 192, far - 32], high(hill), dress.bank, -1), 0.3, high(hill), high(hill + 48), 0.05);
  k.bank([w + 192, far - 32], [w - 64, y + 256], high(120), dress.bank, -1);
  k.bank([w - 64, y + 256], [w, y], high(168), dress.house, -1);
  k.heave(k.block(yard, [160, y + 200, 288, y + 296], high(110), dress.house), 0.05, high(110), high(230));
  k.heave(k.block(yard, [[352, y + 184], [432, y + 168], [464, y + 232], [400, y + 280]], high(56), dress.bank), 0.45, high(56), high(170));
  k.heave(k.block(yard, [16, y + 232, 80, y + 296], high(72), k.piston), 0.75, high(72), high(210));
  k.heave(k.block(yard, [496, y + 280, 560, y + 344], high(72), k.piston), 0.2, high(72), high(220));
  for (const [tx, ty] of [[96, 170], [320, 130], [530, 220], [40, 360]]) k.thing(dress.biome === 'crypt' || dress.biome === 'yard' ? 'deadtree' : k.pick(['stump', 'deadtree']), tx, y + ty);
  k.goods(256, 0);
  k.way([0, 0], [long, 0]);
  return k.exit(long + DEEP, 0, 0, { beside: half - 64 });
}
