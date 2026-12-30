// The walls of the corridor game on which something is seen to move with the music: tubes and cut
// signs lit from the foot up, a dial, plungers in glass, a leaded window, a choir of stone faces, a
// furnace, a wall of eyes, and a screen on which the last few seconds go by. Each maker gives
// `{ texture, frame(heard) }`; `heard` has `parts` and `bounce` too (idkfa-textures-bounce.js).
//
// What matters in each stands in the middle 96 columns, since a wall may show no more than that.
import { chance, clamp, cloud, createSheet, lumps, rampOf } from './idkfa-paint.js';
import { createRelief, masonry } from './idkfa-relief.js';
import { ink } from './idkfa-palette.js';
import { lightstrip } from './idkfa-textures-base.js';
import { fleshwall, runes } from './idkfa-textures-pit.js';

// How high a rising light stands above the foot of the wall, in rows: at rest, and at full sound.
// Most are let into niches that show rows 24 to 104 and no others.
const RESTS = 27;
const FULL = 92;

const copy = ({ w, h, data }) => ({ w, h, data: data.slice() });
// Puts columns `x` to `x + w`, rows `y` to `y + tall`, of the picture `from` on `to`.
function lay(to, from, x, y, w, tall) {
  for (let i = x; i < x + w; i++) {
    const at = i * to.h + y;
    to.data.set(from.data.subarray(at, at + tall), at);
  }
}
function fill({ h, data }, x, y, w, tall, colour) {
  for (let i = x; i < x + w; i++) data.fill(colour, i * h + y, i * h + y + tall);
}

// ---- lit from the foot up ----------------------------------------------------------------------

// `dark` and `lit` are two pictures of one wall, and the wall is the lit one up to a height that
// bounces. `cap`, if there is one, is { x, w, tall, colour }: a bright end to the light.
function rising({ dark, lit, cap = null }) {
  const texture = copy(dark);
  const { w, h } = texture;
  let was = h;
  return {
    texture,
    frame({ bounce }) {
      const top = Math.max(3, Math.round(h - RESTS - bounce * (FULL - RESTS)));
      if (top === was) return;
      const tall = cap ? cap.tall : 0;
      if (top < was) lay(texture, lit, 0, top, w, Math.min(h, was + tall) - top);
      else {
        lay(texture, dark, 0, was, w, top - was);
        if (cap) lay(texture, lit, 0, top, w, Math.min(tall, h - top));
      }
      if (cap) {
        for (let x = cap.x; x < cap.x + cap.w; x++) {
          for (let y = top; y < Math.min(h, top + tall); y++) if (lit.data[x * h + y] !== dark.data[x * h + y]) texture.data[x * h + y] = cap.colour;
        }
      }
      was = top;
    },
  };
}

export const createLightstrip = () => rising({ ...lightstrip(), cap: { x: 22, w: 20, tall: 5, colour: ink('mid', 1) } });
export const createRunes = () => rising({ dark: runes(false), lit: runes(true) });

// ---- the dial ------------------------------------------------------------------------------------

const DIAL = { x: 64, y: 56, r: 44 };
// Where the needle points at rest and at full sound, in radians round from straight up.
const LEFT = -2.1;
const RIGHT = 1.75;
// The needle's spring, and how soon it comes to rest: it swings a little past where it is going.
const SPRING = 1500;
const DRAG = 32;
// The longest step it is worked out in, in seconds.
const FINE = 1 / 120;

function dialStill() {
  const s = createSheet(128, 128, 'brown', 0.42);
  s.vary(cloud(128, 128, 3, 3, 701, 3), 0.08).bevel(0, 0, 128, 128, 2, 0.2);
  // A pipe comes up to it from the foot, and one runs along behind.
  for (const [x, y, w, h, up] of [[0, 104, 128, 14, false], [54, 96, 20, 32, true]]) {
    s.shade(x, y + h, w, up ? 0 : 3, -0.16);
    s.each(x, y, w, h, (k, i, j) => {
      const t = up ? (i + 0.5) / w : (j + 0.5) / h;
      s.ramp[k] = rampOf('grey');
      s.tone[k] = 0.16 + 0.5 * Math.exp(-(((t - 0.3) / 0.26) ** 2));
    });
  }
  for (const x of [14, 100]) s.box(x, 101, 12, 20, 'grey', 0.4).bevel(x, 101, 12, 20, 2, 0.2);
  s.box(50, 104, 28, 8, 'grey', 0.44).bevel(50, 104, 28, 8, 2, 0.2);
  for (const [x, y] of [[6, 6], [118, 6], [6, 90], [118, 90]]) s.bolt(x, y, 4, 0.22);
  const { x: cx, y: cy, r } = DIAL;
  s.all((k, x, y) => {
    const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
    const far = Math.hypot(dx, dy);
    if (far > r + 9) return;
    const slope = (-dx * 0.6 - dy * 0.8) / (far || 1);
    if (far > r + 6) { if (dx + dy > 0) s.tone[k] -= 0.16; return; }
    if (far > r - 1) {
      // A brass ring, round in section.
      const across = (far - r - 2.5) / 3.6;
      s.ramp[k] = rampOf('gold');
      s.tone[k] = 0.46 + slope * -across * 0.5 + (1 - across * across) * 0.12 + slope * 0.12;
      return;
    }
    s.ramp[k] = rampOf('grey');
    s.tone[k] = 0.86 - (far > r - 4 ? 0.28 * (slope > 0 ? 1.4 : 0.5) : 0) - (dy > 0 ? dy * 0.0025 : 0);
    // The marks: ten short ones, and a red band over the last of them.
    const angle = Math.atan2(dx, -dy);
    if (angle < LEFT - 0.06 || angle > RIGHT + 0.06) return;
    const share = (angle - LEFT) / (RIGHT - LEFT);
    const nearest = Math.round(share * 8) / 8;
    const off = Math.abs(share - nearest) * (RIGHT - LEFT) * far;
    if (share > 0.74 && far > r - 13 && far < r - 6) { s.ramp[k] = rampOf('red'); s.tone[k] = 0.52; }
    if (off < 1.5 && far > r - 16 && far < r - 5) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.06; }
  });
  s.run(20, 60, 40, 3, 'rust', 0.1, 1).run(108, 62, 44, 3, 'rust', 0.1, 2).run(64, 106, 20, 6, 'rust', 0.1, 3);
  s.grime(24, 0.14, cloud(128, 128, 9, 3, 703, 2));
  return s.grit(0.02, 704, 0.006).done();
}

export function createGauges() {
  const still = dialStill();
  const texture = copy(still);
  const { x: cx, y: cy, r } = DIAL;
  const { h, data } = texture;
  const [black, soft, red, hub, shine] = [ink('grey', 0.02), ink('grey', 0.55), ink('red', 0.42), ink('grey', 0.12), ink('grey', 0.7)];
  let angle = LEFT;
  let speed = 0;
  let shown = null;
  let was = null;
  return {
    texture,
    frame({ bounce, seconds }) {
      const dt = was === null ? 0 : clamp(seconds - was, 0, 0.1);
      was = seconds;
      const to = LEFT + (RIGHT - LEFT) * Math.min(1.05, bounce);
      for (let left = dt; left > 1e-6; left -= FINE) {
        const step = Math.min(FINE, left);
        speed += ((to - angle) * SPRING - speed * DRAG) * step;
        angle += speed * step;
      }
      if (shown !== null && Math.abs(angle - shown) < 0.012) return;
      shown = angle;
      const reach = r - 3;
      lay(texture, still, cx - reach, cy - reach, reach * 2, reach * 2);
      const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
      for (let x = -reach; x < reach; x++) {
        for (let y = -reach; y < reach; y++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const on = px * sin + py * cos;
          const off = Math.abs(px * cos - py * sin);
          const far = px * px + py * py;
          const at = (cx + x) * h + cy + y;
          if (far < 49) data[at] = px + py < -3 && far > 9 ? shine : hub;
          else if (on > -12 && on < reach - 5) {
            const wide = on < 0 ? 3.4 : 3.6 - (on / reach) * 2;
            if (off < wide) data[at] = on > reach * 0.55 ? red : black;
            // Its shadow on the face.
            else if (off < wide + 1.6 && px * cos - py * sin > 0 === cos > 0) data[at] = soft;
          }
        }
      }
    },
  };
}

// ---- plungers in glass ---------------------------------------------------------------------------

const TUBES = { x: 19, step: 24, count: 4, wide: 18, top: 12, foot: 112, head: 12 };
const TUBE_LAMPS = ['bass', 'mid', 'mid', 'treble'];
// Which two stretches of the sound each tube goes by.
const TUBE_PARTS = [[0, 1], [2, 3], [4, 5], [6, 7]];

function plungersStill() {
  const s = createSheet(128, 128, 'steel', 0.5);
  s.vary(cloud(128, 128, 3, 3, 711, 3), 0.06).bevel(0, 0, 128, 128, 2, 0.18);
  s.box(12, 5, 104, 114, 'grey', 0.2).bevel(12, 5, 104, 114, 3, -0.2);
  for (const y of [5, 112]) {
    s.box(10, y - 1, 108, 8, 'grey', 0.5).bevel(10, y - 1, 108, 8, 2, 0.2);
    for (let i = 0; i < 5; i++) s.bolt(14 + i * 24, y + 1, 3, 0.22);
  }
  const { x: from, step, count, wide, top, foot } = TUBES;
  for (let n = 0; n < count; n++) {
    const x = from + n * step;
    s.box(x - 1, top, wide + 2, foot - top, 'steel', 0.06);
    s.box(x + 3, top, 1, foot - top, 'steel', 0.3).box(x + wide - 2, top, 1, foot - top, 'steel', 0.18);
    // The rod that the head hangs from.
    s.box(x + (wide >> 1) - 2, top, 4, foot - top, 'grey', 0.46).box(x + (wide >> 1) - 1, top, 1, foot - top, 'grey', 0.8).box(x + (wide >> 1) + 1, top, 1, foot - top, 'grey', 0.22);
  }
  for (const [x, y] of [[4, 5], [121, 5], [4, 62], [121, 62], [4, 119], [121, 119]]) s.bolt(x, y, 2);
  s.run(6, 66, 34, 2, 'rust', 0.1, 1).run(122, 8, 40, 2, 'rust', 0.1, 2);
  s.grime(14, 0.12, cloud(128, 128, 9, 3, 713, 2), 'brown', 3);
  return s.grit(0.02, 714, 0.006).done();
}

export function createPlungers() {
  const still = plungersStill();
  const texture = copy(still);
  const { h, data } = texture;
  const { x: from, step, count, wide, top, foot, head } = TUBES;
  // The head, a collar over a drum, by column and row, and the liquid under it by column.
  const drum = Uint8Array.from({ length: wide * head }, (_, k) => {
    const [i, j] = [Math.floor(k / head), k % head];
    const round = 0.22 + 0.66 * Math.exp(-((((i + 0.5) / wide - 0.3) / 0.22) ** 2));
    return ink('grey', j === 0 ? round + 0.16 : j === 4 || j === 8 ? 0.04 : j === head - 1 ? 0.02 : round - (j > 8 ? 0.1 : 0));
  });
  const liquid = TUBE_LAMPS.map((lamp) => Uint8Array.from({ length: wide }, (_, i) => ink(lamp, 0.5 + 0.5 * Math.exp(-((((i + 0.5) / wide - 0.32) / 0.3) ** 2)))));
  const at = new Int16Array(count).fill(-1);
  const room = foot - top - head - 8;
  return {
    texture,
    frame({ parts }) {
      for (let n = 0; n < count; n++) {
        const [a, b] = TUBE_PARTS[n];
        const y = foot - 6 - head - Math.round(Math.max(parts[a], parts[b]) * room);
        const before = at[n];
        if (y === before) continue;
        at[n] = y;
        const x = from + n * step;
        for (let i = 0; i < wide; i++) {
          const c = (x + i) * h;
          if (before >= 0 && y > before) data.set(still.data.subarray(c + before, c + y), c + before);
          data.set(drum.subarray(i * head, (i + 1) * head), c + y);
          const under = y + head;
          const till = before < 0 ? foot : Math.max(under, Math.min(foot, before + head));
          data.fill(liquid[n][i], c + under, c + till);
        }
      }
    },
  };
}

// ---- the window ----------------------------------------------------------------------------------

// Its panes: seven across, each lit in turn from the foot up by its own stretch of the sound.
const PANES = { x: 15, y: 116, wide: 14, tall: 13, across: 7, up: 8 };
const GLASS = ['bass', 'treble', 'mid', 'bass', 'mid', 'treble'];

const inArch = (x, y) => {
  // Two arcs that meet in a point.
  const off = Math.abs(x - 64);
  return y >= 56 ? off < 49 : Math.hypot(off + 34, (y - 56) * 1.13) < 83;
};

function windowPictures() {
  const s = createSheet(128, 128, 'olive', 0.5);
  masonry(s, [[0, 0, 40, 26], [40, 0, 48, 26], [88, 0, 40, 26], [0, 26, 14, 34], [114, 26, 14, 34], [0, 60, 14, 30], [114, 60, 14, 30], [0, 90, 14, 26], [114, 90, 14, 26], [14, 26, 100, 90], [0, 116, 64, 12], [64, 116, 64, 12]], 721, { differ: 0.1 });
  const { x: x0, y: y0, wide, tall, across, up } = PANES;
  const panes = [];
  for (let i = 0; i < across; i++) panes.push([]);
  s.all((k, x, y) => {
    if (y >= y0 + 1 || !inArch(x, y)) return;
    const edge = !inArch(x - 3, y) || !inArch(x + 3, y) || !inArch(x, y - 3) || y > y0 - 2;
    if (edge) {
      s.ramp[k] = rampOf('olive');
      s.tone[k] = !inArch(x - 2, y) || !inArch(x, y - 2) ? 0.16 : 0.68;
      return;
    }
    const [i, j] = [Math.floor((x - x0) / wide), Math.floor((y0 - 2 - y) / tall)];
    const [u, v] = [(x - x0) - i * wide, (y0 - 2 - y) - j * tall];
    // The leads: a square net with a smaller diamond at each crossing left dark.
    if (i < 0 || i >= across || u < 1 || v < 1 || (u === 1 && v === 1)) { s.ramp[k] = rampOf('grey'); s.tone[k] = 0.02; return; }
    panes[i].push([k, Math.min(up - 1, j), u, v]);
    s.ramp[k] = rampOf('steel');
    s.tone[k] = 0.1;
  });
  s.grime(12, 0.14, cloud(128, 128, 9, 3, 723, 2), 'olive', 3);
  const dark = s.grit(0.025, 724, 0.01).done();
  const lit = copy(dark);
  panes.forEach((list, i) => {
    for (const [k, j, u, v] of list) {
      const lamp = GLASS[(i * 2 + j * 5 + (chance(i, j, 725) < 0.35 ? 1 : 0)) % GLASS.length];
      const near = Math.hypot(u - 6, v - 8) / 9;
      lit.data[k] = ink(lamp, 0.98 - near * 0.34 + (chance(u >> 1, v + j * 20, 726) - 0.5) * 0.12);
      dark.data[k] = ink(lamp, 0.14 + (u + v > 17 ? 0.09 : 0) - (chance(u, v + j * 20, 727) < 0.12 ? 0.1 : 0));
    }
  });
  return { dark, lit };
}

export function createStainedglass() {
  const { dark, lit } = windowPictures();
  const texture = copy(dark);
  const { x: x0, y: y0, wide, tall, across, up } = PANES;
  const on = new Int8Array(across);
  return {
    texture,
    frame({ parts }) {
      for (let i = 0; i < across; i++) {
        // The bass in the middle and the highest at either side, as the arch is.
        const n = Math.min(parts.length - 1, Math.abs(i - 3) * 2);
        const now = Math.round(Math.max(parts[n], parts[n + 1] ?? 0) * (up - 1)) + 1;
        if (now === on[i]) continue;
        const [low, high] = [Math.min(now, on[i]), Math.max(now, on[i])];
        const top = Math.max(0, y0 - 1 - high * tall);
        lay(texture, now > on[i] ? lit : dark, x0 + i * wide, top, wide, y0 - 1 - low * tall - top);
        on[i] = now;
      }
    },
  };
}

// ---- the choir -----------------------------------------------------------------------------------

// Four faces cut in stone, which sing. The lower jaw of each is a piece of the picture that is moved
// down, and what is behind it glows.
const FACES = [[32, 32], [96, 32], [32, 96], [96, 96]];
const FACE_PARTS = [[0, 1], [4, 5], [6, 7], [2, 3]];
const JAW = { x: -13, y: 12, wide: 26, tall: 11, opens: 9 };

function choirStill() {
  const s = createSheet(128, 128, 'olive', 0.52);
  const r = createRelief(128, 128);
  s.all((k, x, y) => { r.high[k] = Math.min(x & 63, y & 63, 63 - (x & 63), 63 - (y & 63), 3); });
  for (const [cx, cy] of FACES) {
    // A hollow, and the head in it: brow, sunk eyes, a long nose, cheeks, and the jaw.
    s.each(cx - 28, cy - 29, 56, 58, (k, i, j) => {
      if (Math.hypot((i - 27.5) / 26, (j - 28.5) / 28.5) < 1) { r.high[k] = 0; s.tone[k] -= 0.3; }
    });
    r.dome(cx - 0.5, cy - 4, 18, 23, 13, { flat: 1.5 });
    r.dome(cx - 0.5, cy + 12, 14, 14, 11, { flat: 1.8 });
    r.pair([[cx + 3, cy - 9, 2.4], [cx + 9, cy - 11, 3], [cx + 15, cy - 7, 2]], 1.2, 11, cx - 0.5);
    for (const side of [-1, 1]) r.dome(cx - 0.5 + side * 7.5, cy - 4.5, 5, 3.8, 11, { sunk: true, flat: 1.6 });
    r.limb([[cx - 0.5, cy - 9, 2.4], [cx - 0.5, cy + 4, 3.4]], 1.6, 11);
    r.pair([[cx + 12, cy + 1, 3.4], [cx + 9, cy + 9, 2]], 1, 9, cx - 0.5);
    r.limb([[cx - 8, cy + 14, 2.4], [cx + 7, cy + 14, 2.4]], 1.1, 9.5);
  }
  for (let k = 0; k < r.high.length; k++) if (r.high[k] > 4) s.tone[k] += 0.12;
  r.rough(cloud(128, 128, 16, 16, 731, 2), 1.2).onto(s, { light: 0.32, steep: 0.55, hollow: 0.04, reach: 3 });
  s.patch(cloud(128, 128, 14, 2, 732, 3), 0.56, 0.8, -0.12);
  s.grime(20, 0.12, cloud(128, 128, 9, 3, 733, 2), 'olive', 3);
  return s.grit(0.03, 734, 0.012).done();
}

export function createChoir() {
  const still = choirStill();
  const texture = copy(still);
  const { h, data } = texture;
  const open = new Int8Array(4).fill(-1);
  return {
    texture,
    frame({ parts }) {
      FACES.forEach(([cx, cy], n) => {
        const [a, b] = FACE_PARTS[n];
        const down = Math.round(Math.max(parts[a], parts[b]) * JAW.opens);
        if (down === open[n]) return;
        open[n] = down;
        const eyes = ink('bass', 0.16 + (down / JAW.opens) * 0.84);
        for (const side of [-9, 6]) for (let i = 0; i < 3; i++) data.fill(eyes, (cx + side + i) * h + cy - 5, (cx + side + i) * h + cy - 3);
        const y = cy + JAW.y;
        for (let i = 0; i < JAW.wide; i++) {
          const x = cx + JAW.x + i;
          const c = x * h + y;
          // The corners of the mouth stay shut: it opens as a round.
          const off = Math.abs(i - (JAW.wide - 1) / 2) / (JAW.wide / 2);
          const gap = Math.round(down * Math.sqrt(Math.max(0, 1 - off ** 3)));
          data.set(still.data.subarray(c, c + JAW.tall + JAW.opens), c);
          if (gap === 0) continue;
          data.set(still.data.subarray(c, c + JAW.tall), c + gap);
          for (let j = 0; j < gap; j++) data[c + j] = off > 0.86 || j === 0 ? ink('bass', 0.1) : ink('bass', 0.45 + (j / JAW.opens) * 0.55);
        }
      });
    },
  };
}

// ---- the furnace ---------------------------------------------------------------------------------

const FIRE = { x: 14, y: 14, wide: 100, tall: 92, bars: 5 };
const FIRE_STEP = 1 / 20;

function furnaceStill() {
  const s = createSheet(128, 128, 'grey', 0.26);
  s.vary(cloud(128, 128, 4, 4, 741, 3), 0.07).bevel(0, 0, 128, 128, 3, 0.18);
  s.shade(6, 6, 116, 108, 0.07).bevel(6, 6, 116, 108, 3, 0.2);
  for (let i = 0; i < 6; i++) for (const y of [8, 108]) s.bolt(9 + i * 21.4 | 0, y, 3, 0.2);
  for (let y = 24; y < 104; y += 20) for (const x of [8, 116]) s.bolt(x, y, 3, 0.2);
  s.box(FIRE.x, FIRE.y, FIRE.wide, FIRE.tall, 'red', 0.02);
  // The grille stands before the fire: `front` is what of it hides the fire.
  const front = new Uint8Array(128 * 128);
  const iron = (x, y, w, h) => s.box(x, y, w, h, 'grey', 0.16).bevel(x, y, w, h, 1, 0.14).each(x, y, w, h, (k) => { front[k] = 1; });
  for (let i = 1; i < FIRE.bars; i++) iron(FIRE.x + i * 20 - 2, FIRE.y, 4, FIRE.tall);
  for (const y of [44, 76]) iron(FIRE.x, y, FIRE.wide, 4);
  s.run(30, 114, 14, 4, 'rust', 0.1, 1).run(96, 114, 14, 4, 'rust', 0.1, 2);
  s.grime(14, 0.14, cloud(128, 128, 9, 3, 743, 2), 'red', 3);
  return { still: s.grit(0.025, 744, 0.01).done(), front };
}

export function createFurnace() {
  const { still: texture, front } = furnaceStill();
  const { h, data } = texture;
  const { x: x0, y: y0, wide, tall, bars } = FIRE;
  const rough = lumps(64, 128, 8, 10, 745);
  const heat = Uint8Array.from({ length: 64 }, (_, i) => {
    const v = i / 63;
    return v < 0.14 ? ink('red', 0.02 + v * 0.8) : v < 0.4 ? ink('fire', (v - 0.14) * 1.5) : ink('bass', 0.45 + (v - 0.4) * 0.92);
  });
  // How far across its own bay each column is, 0 in the middle to 1 at the grille.
  const aside = Float32Array.from({ length: wide }, (_, i) => Math.abs(((i % 20) - 9.5) / 10));
  const stands = new Float32Array(bars);
  let was = -1;
  return {
    texture,
    frame({ parts, seconds }) {
      const n = Math.floor(Math.max(0, seconds) / FIRE_STEP);
      for (let i = 0; i < bars; i++) stands[i] = Math.max(stands[i], parts[i], i === bars - 1 ? Math.max(parts[5], parts[6], parts[7]) : 0);
      if (n === was) return;
      was = n;
      for (let i = 0; i < wide; i++) {
        const c = (x0 + i) * h + y0;
        const up = (0.16 + stands[Math.floor(i / 20)] * 0.84) * tall * (1 - aside[i] ** 2 * 0.3);
        const lick = ((i * 3 + (n >> 1)) & 63) * 128;
        for (let j = 0; j < tall; j++) {
          if (front[c + j]) continue;
          const high = tall - j;
          const v = clamp(Math.min(0.72, (up - high) / (up * 0.6 + 6)) + (rough[lick + ((j + n * 6) & 127)] - 0.5) * 0.7 + 0.08);
          data[c + j] = heat[high > up + 9 ? 0 : (v * 63) | 0];
        }
      }
      stands.fill(0);
    },
  };
}

// ---- the eyes ------------------------------------------------------------------------------------

// Each: its middle, how wide and tall it is wide open, and the stretch of the sound that opens it.
const EYES = [[64, 60, 25, 19, 0], [28, 28, 15, 11, 3], [101, 27, 14, 11, 5], [27, 98, 14, 11, 6], [100, 97, 16, 12, 2]];

function eyesStill() {
  const { s, r } = fleshwall();
  for (const [cx, cy, w, h] of EYES) {
    s.each(cx - w - 7, cy - h - 7, w * 2 + 14, h * 2 + 14, (k, i, j) => {
      const d = Math.hypot((i - w - 6.5) / (w + 6), (j - h - 6.5) / (h + 6));
      if (d < 1) r.high[k] = 10 * Math.sqrt(1 - d ** 3) + (Math.abs(j - h - 6.5) < 1 && Math.abs(i - w - 6.5) < w ? -6 : 0);
    });
  }
  r.onto(s, { light: 0.3, steep: 0.6, hollow: 0.04, reach: 3 });
  s.patch(cloud(128, 128, 12, 3, 752, 3), 0.62, 0.8, -0.08, 'red', 4);
  return s.grit(0.025, 753, 0.01).done();
}

export function createEyes() {
  const still = eyesStill();
  const texture = copy(still);
  const { h, data } = texture;
  const [white, veined, dim, lid, black] = [ink('grey', 0.94), ink('pink', 0.8), ink('grey', 0.6), ink('red', 0.12), ink('grey', 0)];
  const shown = new Int16Array(EYES.length).fill(-1);
  return {
    texture,
    frame({ parts, seconds }) {
      // They all look about together, a little way at a time.
      const look = Math.round(Math.sin(Math.floor(seconds * 1.5) * 2.4) * 2);
      EYES.forEach(([cx, cy, w, tall, part], n) => {
        const wide = Math.round(Math.max(parts[part], parts[Math.min(7, part + 1)]) * tall);
        const now = wide * 8 + look + 2;
        if (now === shown[n]) return;
        shown[n] = now;
        lay(texture, still, cx - w, cy - tall, w * 2, tall * 2);
        if (wide < 2) return;
        const iris = tall * 0.68;
        for (let i = -w; i < w; i++) {
          const up = wide * Math.sqrt(1 - ((i + 0.5) / w) ** 2);
          const from = Math.round(-up);
          const till = Math.round(up);
          for (let j = from; j < till; j++) {
            const at = (cx + i) * h + cy + j;
            const dx = i + 0.5 - look * (w / 9);
            const d = Math.hypot(dx, j + 0.5);
            if (j === from || j === till - 1) data[at] = lid;
            else if (Math.abs(dx) < iris * 0.24 && d < iris * 0.86) data[at] = black;
            else if (d < iris) data[at] = d > iris - 1.6 ? ink('bass', 0.3) : ink('bass', 1 - (d / iris) * 0.4);
            else data[at] = j < from + 3 ? dim : chance(i, j, 754) < 0.12 + (Math.abs(i) / w) * 0.2 ? veined : white;
          }
        }
      });
    },
  };
}

// ---- the last few seconds ------------------------------------------------------------------------

const WATERFALL = { x: 14, y: 12, across: 25, down: 18, size: 4 };
const WATER_STEP = 1 / 14;

function waterfallStill() {
  const s = createSheet(128, 128, 'grey', 0.34);
  s.vary(cloud(128, 128, 4, 4, 761, 3), 0.06).bevel(0, 0, 128, 128, 2, 0.15);
  s.box(4, 3, 120, 90, 'steel', 0.55).bevel(4, 3, 120, 90, 3, 0.2);
  s.box(11, 9, 106, 78, 'steel', 0.24).bevel(11, 9, 106, 78, 3, -0.2);
  // A row of heavy switches under it.
  s.box(8, 98, 112, 22, 'steel', 0.4).bevel(8, 98, 112, 22, 2, 0.17);
  for (let i = 0; i < 6; i++) {
    const x = 14 + i * 18;
    s.box(x, 102, 10, 14, 'grey', 0.12).box(x + 2, i % 3 ? 103 : 108, 6, 7, 'grey', 0.62).bevel(x + 2, i % 3 ? 103 : 108, 6, 7, 1, 0.22);
  }
  for (const x of [6, 119]) for (const y of [6, 86]) s.bolt(x, y, 2);
  s.run(8, 93, 28, 2, 'rust', 0.08, 1).run(119, 93, 30, 2, 'rust', 0.08, 2);
  s.grime(18, 0.12, cloud(128, 128, 10, 3, 763, 2), 'brown', 6);
  s.box(WATERFALL.x, WATERFALL.y, WATERFALL.across * WATERFALL.size, WATERFALL.down * WATERFALL.size, 'steel', 0);
  return s.grit(0.02, 762, 0.006).done();
}

export function createWaterfall() {
  const texture = waterfallStill();
  const { h, data } = texture;
  const { x, y, across, down, size } = WATERFALL;
  const dark = ink('steel', 0);
  fill(texture, x, y, across * size, down * size, dark);
  let was = -1;
  const most = new Float32Array(down);
  return {
    texture,
    frame({ bands, parts, seconds }) {
      const n = Math.floor(Math.max(0, seconds) / WATER_STEP);
      // Dim where a stretch of the sound only goes on as it was, so that what moves stands out.
      for (let j = 0; j < down; j++) most[j] = Math.max(most[j], bands[Math.floor((j * bands.length) / down)] * (0.3 + 0.8 * parts[Math.floor((j * parts.length) / down)]));
      if (n === was) return;
      was = n;
      // Everything goes one cell to the left, and the newest is written at the right.
      for (let i = x; i < x + (across - 1) * size; i++) data.set(data.subarray((i + size) * h + y, (i + size) * h + y + down * size), i * h + y);
      for (let j = 0; j < down; j++) {
        const v = clamp((most[j] - 0.1) * 1.2);
        const lamp = j < down * 0.34 ? 'bass' : j < down * 0.68 ? 'mid' : 'treble';
        fill(texture, x + (across - 1) * size, y + (down - 1 - j) * size, size, size - 1, v < 0.06 ? dark : ink(lamp, 0.12 + v * 0.88));
        fill(texture, x + (across - 1) * size, y + (down - j) * size - 1, size, 1, dark);
      }
      most.fill(0);
    },
  };
}
