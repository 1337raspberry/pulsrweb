// The corridor game's renderer: walls, floors and figures drawn a column at a time into a
// picture of one byte a pixel, as the first person games of the early nineties did it, with no
// graphics card. Plain arithmetic, so it runs in the tests as it does in the page.
//
// The level is a set of sectors: patches of ground of any outline, each with one floor height,
// one ceiling height and one light. For every column of the picture a ray walks out from the
// eye through one sector after another, and each boundary it crosses closes off some of the
// column from the top (a lower ceiling) or from the bottom (a step up), until none is left. So
// nothing is drawn twice, and places that overlap on the map do no harm, since only what is
// joined is ever walked into.
//
// Heights and lengths are in the game's own units, one to a texture's pixel; an eye stands 41
// up. A map's x and y are seen from above with y away, angles run anticlockwise from x, and z
// is up.
import { CLEAR, LEVELS } from './idkfa-palette.js';

// The most sectors a ray walks through, and how near a thing may be and still be drawn.
const STEPS = 80;
const NEAR = 6;
// How much darker a thing is with distance: the steps of light lost in full dark, and those
// that being near gives back, as `NEARBY / (distance / 16 + 1)`.
const DARKEST = 60;
const NEARBY = 80;
const REACH = 160;
// A wall that runs along x is a step darker and one along y a step lighter, so that corners show.
const CONTRAST = 2;
// A figure is lit this much more than where it stands, 0 to 1, and as if it stood in no less than
// LEAST_LIT, or one in a dark corner would be no more than a hole in the picture.
const FIGURES_LIT = 0.1;
const LEAST_LIT = 0.42;

// The picture is `wide` by `high` bytes, and the view fills its first `view` rows. `focal` is
// how many pixels across one unit is at a distance of one unit.
export function createDraw() {
  let wide = 0;
  let high = 0;
  let view = 0;
  let middle = 0;
  let focal = 160;
  let picture = new Uint8Array(0);
  // By column: how far to the side it looks, and its angle in turns.
  let aside = new Float64Array(0);
  let angle = new Float64Array(0);
  // By row: how far off a floor one unit below the eye is there (or a ceiling above it).
  let far = new Float64Array(0);
  // Each column's walk, for the figures to be cut by: each boundary, how far it was, and what of
  // the column was still open past it (nothing, past a solid wall).
  let counts = new Uint8Array(0);
  let walkedTo = new Float32Array(0);
  let openTop = new Int16Array(0);
  let openFoot = new Int16Array(0);
  let walls = [];
  // The step of light at each brightness (0 to 63) and distance (in 16ths).
  const shades = new Uint8Array(64 * REACH);
  for (let b = 0; b < 64; b++) {
    for (let d = 0; d < REACH; d++) {
      const level = (1 - b / 63) * DARKEST - NEARBY / (d + 1);
      shades[b * REACH + d] = Math.max(0, Math.min(LEVELS - 1, Math.round(level)));
    }
  }
  let frame = 0;

  // `lens` is how many pixels a unit at a distance of one spans; by default that of a view 320
  // wide that takes in a quarter turn.
  function size(w, h, rows, lens = 160) {
    if (w === wide && h === high && rows === view && lens === focal) return false;
    [wide, high, view, focal] = [w, h, rows, lens];
    middle = Math.floor(view / 2);
    picture = new Uint8Array(w * h);
    aside = new Float64Array(w);
    angle = new Float64Array(w);
    for (let x = 0; x < w; x++) {
      aside[x] = (x + 0.5 - w / 2) / focal;
      angle[x] = Math.atan(aside[x]) / (Math.PI * 2);
    }
    far = new Float64Array(view);
    for (let y = 0; y < view; y++) far[y] = focal / Math.max(0.5, Math.abs(y + 0.5 - middle));
    counts = new Uint8Array(w);
    walkedTo = new Float32Array(w * STEPS);
    openTop = new Int16Array(w * STEPS);
    openFoot = new Int16Array(w * STEPS);
    walls = new Array(w * STEPS).fill(null);
    return true;
  }

  const brightness = (light) => {
    const b = Math.round(light * 63);
    return (b < 0 ? 0 : b > 63 ? 63 : b) * REACH;
  };

  // One column of a wall: rows `from` to `to`, of the texture's column at `u`. `top` is the
  // height the texture's first row hangs at.
  function wallColumn(x, from, to, texture, u, top, t, eyeZ, maps, table) {
    if (from > to) return;
    const { w, h, data } = texture;
    const step = t / focal;
    const column = (((Math.floor(u) % w) + w) % w) * h;
    // Heights fall as rows go down: the row's own height under the texture's top.
    let v = top - eyeZ + (from + 0.5 - middle) * step;
    v = ((v % h) + h) % h;
    let at = from * wide + x;
    for (let y = from; y <= to; y++) {
      picture[at] = maps[table + data[column + (v | 0)]];
      at += wide;
      v += step;
      while (v >= h) v -= h;
    }
  }

  // One column of a floor or a ceiling, `drop` units from the eye's height.
  function flatColumn(x, from, to, texture, drop, dx, dy, px, py, maps, tint, bright) {
    const { w, h, data } = texture;
    const mw = w - 1;
    const mh = h - 1;
    let at = from * wide + x;
    for (let y = from; y <= to; y++) {
      const d = drop * far[y];
      const fx = (px + dx * d) | 0;
      const fy = (py + dy * d) | 0;
      const e = (d * 0.0625) | 0;
      picture[at] = maps[tint + (shades[bright + (e < REACH ? e : REACH - 1)] << 8) + data[(fx & mw) * h + (fy & mh)]];
      at += wide;
    }
  }

  function skyColumn(x, from, to, sky, turn) {
    const { w, h, data } = sky;
    const u = Math.floor((turn - angle[x]) * w * (sky.turns ?? 4));
    const column = (((u % w) + w) % w) * h;
    // The sky's foot stands a little under the horizon, and its picture is as tall as the view.
    const step = h / (view * 0.64);
    let at = from * wide + x;
    for (let y = from; y <= to; y++) {
      const v = Math.min(h - 1, (y * step) | 0);
      picture[at] = data[column + v];
      at += wide;
    }
  }

  // Keeps boundary number `step` of column `x`, `s` away, with rows `top` to `foot` open past it.
  function keep(x, step, wall, s, top, foot) {
    const k = x * STEPS + step;
    walls[k] = wall;
    walkedTo[k] = s;
    openTop[k] = top;
    openFoot[k] = foot;
  }

  // Draws the level as seen from `eye`: { x, y, z, angle, sector }. `light` is laid over every
  // sector's own (a gun going off), and `maps` are the lighting tables.
  //
  // A sector is { walls, floor, ceil, floorTex, ceilTex, sky, lit, tint, shiftX, shiftY }: `lit`
  // is its light now, 0 to 1, and `tint` which of the light's colours it has. With a `sky` it
  // has no ceiling. A wall is { x1, y1, ex, ey, len, next, top, mid, low, u, v, shade }: it runs
  // from (x1, y1) by (ex, ey) with its sector on its right; `next` is the sector on its other
  // side, or null for a solid one.
  function world(eye, maps, light = 0) {
    frame += 1;
    const { x: px, y: py, z: eyeZ } = eye;
    const cos = Math.cos(eye.angle);
    const sin = Math.sin(eye.angle);
    const turn = eye.angle / (Math.PI * 2);
    // Floors are read from a corner near the eye, so that places far out on the map stay exact.
    const ox = px - Math.floor(px / 256) * 256 + 65536;
    const oy = py - Math.floor(py / 256) * 256 + 65536;
    for (let x = 0; x < wide; x++) {
      const dx = cos + sin * aside[x];
      const dy = sin - cos * aside[x];
      let sector = eye.sector;
      let top = 0;
      let foot = view - 1;
      let t = 0;
      let steps = 0;
      while (steps < STEPS) {
        sector.seen = frame;
        // The nearest boundary ahead: only those facing the ray can be left through.
        let wall = null;
        let best = Infinity;
        const round = sector.walls;
        for (let i = 0; i < round.length; i++) {
          const w = round[i];
          const under = dx * w.ey - dy * w.ex;
          if (under >= 0) continue;
          if (w.frame !== frame) {
            w.frame = frame;
            w.rx = w.x1 - px;
            w.ry = w.y1 - py;
            w.cross = w.rx * w.ey - w.ry * w.ex;
          }
          const s = w.cross / under;
          if (s >= best || s < t - 1e-5) continue;
          const along = (w.rx * dy - w.ry * dx) / under;
          if (along < -1e-7 || along > 1 + 1e-7) continue;
          best = s;
          wall = w;
        }
        if (wall === null) break;
        const s = Math.max(best, 0.05);
        const bright = brightness(sector.lit + light);
        const tint = sector.tint * LEVELS * 256;
        const scale = focal / s;

        // The ceiling and the floor, up to the boundary.
        const ceilAt = middle - (sector.ceil - eyeZ) * scale;
        const floorAt = middle - (sector.floor - eyeZ) * scale;
        let above = Math.ceil(ceilAt - 0.5);
        let below = Math.ceil(floorAt - 0.5) - 1;
        if (above > foot + 1) above = foot + 1;
        if (below < top - 1) below = top - 1;
        if (above > top) {
          if (sector.sky) skyColumn(x, top, above - 1, sector.sky, turn);
          else flatColumn(x, top, above - 1, sector.ceilTex, sector.ceil - eyeZ, dx, dy, ox, oy, maps, tint, bright);
          top = above;
        }
        if (below < foot) {
          flatColumn(x, below + 1, foot, sector.floorTex, eyeZ - sector.floor, dx, dy, ox + sector.shiftX, oy + sector.shiftY, maps, tint, bright);
          foot = below;
        }
        if (top > foot) {
          keep(x, steps++, wall, s, top, foot);
          break;
        }

        // The wall itself, or what shows of it round the way through.
        const e = (s * 0.0625) | 0;
        const wallBright = Math.max(0, Math.min(63 * REACH, bright + wall.shade * CONTRAST * REACH));
        const table = tint + (shades[wallBright + (e < REACH ? e : REACH - 1)] << 8);
        const u = ((wall.rx * dy - wall.ry * dx) / (dx * wall.ey - dy * wall.ex)) * wall.len + wall.u;
        const { next } = wall;
        if (next === null) {
          wallColumn(x, top, foot, wall.mid, u, sector.ceil + wall.v, s, eyeZ, maps, table);
          top = foot + 1;
          keep(x, steps++, wall, s, top, foot);
          break;
        }
        if (next.ceil < sector.ceil && !(next.sky && sector.sky)) {
          let edge = Math.ceil(middle - (next.ceil - eyeZ) * scale - 0.5);
          if (edge > foot + 1) edge = foot + 1;
          if (edge > top) {
            // It hangs from the far ceiling up, so a door carries its picture with it.
            wallColumn(x, top, edge - 1, wall.top, u, next.ceil + wall.top.h + wall.v, s, eyeZ, maps, table);
            top = edge;
          }
        }
        if (next.floor > sector.floor) {
          let edge = Math.ceil(middle - (next.floor - eyeZ) * scale - 0.5) - 1;
          if (edge < top - 1) edge = top - 1;
          if (edge < foot) {
            wallColumn(x, edge + 1, foot, wall.low, u, next.floor + wall.v, s, eyeZ, maps, table);
            foot = edge;
          }
        }
        keep(x, steps++, wall, s, top, foot);
        if (top > foot) break;
        t = s;
        sector = next;
      }
      counts[x] = steps;
      // A ray can slip exactly between two walls at their corner, or go round and round where
      // several sectors meet at one: what is left of its column takes after the one beside it, and
      // so do the figures in it.
      if (top <= foot && x > 0) {
        counts[x] = counts[x - 1];
        for (let i = 0; i < counts[x]; i++) {
          const k = (x - 1) * STEPS + i;
          keep(x, i, walls[k], walkedTo[k], openTop[k], openFoot[k]);
        }
      }
      for (let y = top, at = top * wide + x; y <= foot; y++, at += wide) picture[at] = x > 0 ? picture[at - 1] : 0;
    }
  }

  // Draws the figures, the furthest first. Each is { x, y, z, sector, sprite, flip, bright,
  // fuzz }: a sprite standing at a point, always facing the eye. A sprite is { w, h, ox, oy,
  // data }, kept a column at a time, with its foot's middle at (ox, oy). A `bright` one is not
  // darkened (a fireball), and a `fuzz` one only stirs what is behind it.
  const order = [];
  // Whether `wall` stands before `thing`. A figure is flat and always faces the eye, so its sides
  // stand out through a wall it is close to: one it is in front of leaves it whole, unless the
  // whole of that wall is nearer than it is.
  let asked = 0;
  function hides(wall, thing, eye, cos, sin) {
    if (wall.asked === asked) return wall.hides;
    wall.asked = asked;
    const { x1, y1, ex, ey } = wall;
    const start = (x1 - eye.x) * cos + (y1 - eye.y) * sin;
    wall.hides = (thing.x - x1) * ey - (thing.y - y1) * ex < 0 || Math.max(start, start + ex * cos + ey * sin) < thing.deep;
    return wall.hides;
  }
  function figures(eye, things, maps, light = 0) {
    const cos = Math.cos(eye.angle);
    const sin = Math.sin(eye.angle);
    order.length = 0;
    for (const thing of things) {
      if (!thing.sprite || thing.sector.seen !== frame) continue;
      const rx = thing.x - eye.x;
      const ry = thing.y - eye.y;
      const deep = rx * cos + ry * sin;
      if (deep < NEAR) continue;
      thing.deep = deep;
      thing.across = rx * sin - ry * cos;
      order.push(thing);
    }
    order.sort((a, b) => b.deep - a.deep);
    for (const thing of order) {
      const { sprite, deep, sector } = thing;
      asked += 1;
      const size = thing.scale ?? 1;
      const scale = (focal / deep) * size;
      const left = wide / 2 + (thing.across * focal) / deep - (thing.flip ? sprite.w - sprite.ox : sprite.ox) * scale;
      const head = middle - (thing.z - eye.z) * (focal / deep) - sprite.oy * scale;
      const x0 = Math.max(0, Math.ceil(left - 0.5));
      const x1 = Math.min(wide - 1, Math.ceil(left + sprite.w * scale - 0.5) - 1);
      if (x0 > x1) continue;
      const e = (deep * 0.0625) | 0;
      const table = thing.bright ? 0 : sector.tint * LEVELS * 256 + (shades[brightness(Math.max(LEAST_LIT, sector.lit) + FIGURES_LIT + light) + (e < REACH ? e : REACH - 1)] << 8);
      const step = 1 / scale;
      for (let x = x0; x <= x1; x++) {
        // What of the column is open at the figure's distance.
        let top = 0;
        let foot = view - 1;
        const at = x * STEPS;
        for (let k = 0; k < counts[x]; k++) {
          if (walkedTo[at + k] >= deep) break;
          if (!hides(walls[at + k], thing, eye, cos, sin)) continue;
          top = openTop[at + k];
          foot = openFoot[at + k];
        }
        const y0 = Math.max(top, Math.ceil(head - 0.5));
        const y1 = Math.min(foot, Math.ceil(head + sprite.h * scale - 0.5) - 1);
        if (y0 > y1) continue;
        let u = Math.floor((x + 0.5 - left) * step);
        u = u < 0 ? 0 : u >= sprite.w ? sprite.w - 1 : u;
        if (thing.flip) u = sprite.w - 1 - u;
        column(x, y0, y1, sprite, u, (y0 + 0.5 - head) * step, step, maps, table, thing.fuzz);
      }
    }
  }

  let stir = 0;
  function column(x, y0, y1, sprite, u, v, step, maps, table, fuzz) {
    const { data, h } = sprite;
    const from = u * h;
    let at = y0 * wide + x;
    for (let y = y0; y <= y1; y++) {
      const c = data[from + (v | 0)];
      if (c !== CLEAR) {
        if (fuzz) {
          stir = (stir * 73 + 41) & 1023;
          const over = stir & 1 ? -wide : wide;
          picture[at] = maps[6 * 256 + picture[y > 1 && y < view - 1 ? at + over : at]];
        } else picture[at] = maps[table + c];
      }
      at += wide;
      v += step;
      if (v >= h) break;
    }
  }

  // Lays a picture flat on the screen with its top left corner at (left, top), `times` as large,
  // clipped to rows before `foot`. `shade` is a step of light, 0 for its own colours.
  function stamp(sprite, left, top, { maps = null, tint = 0, shade = 0, foot = high, times = 1, flip = false } = {}) {
    const { w, h, data } = sprite;
    const table = maps ? (tint * LEVELS + shade) * 256 : 0;
    const x0 = Math.max(0, Math.round(left));
    const x1 = Math.min(wide, Math.round(left + w * times));
    const y0 = Math.max(0, Math.round(top));
    const y1 = Math.min(foot, Math.round(top + h * times));
    for (let x = x0; x < x1; x++) {
      let u = Math.min(w - 1, Math.floor((x - Math.round(left)) / times));
      if (flip) u = w - 1 - u;
      const from = u * h;
      for (let y = y0; y < y1; y++) {
        const c = data[from + Math.min(h - 1, Math.floor((y - Math.round(top)) / times))];
        if (c !== CLEAR) picture[y * wide + x] = maps ? maps[table + c] : c;
      }
    }
  }

  // The step of light a thing right at the eye has in a sector lit `lit`, for the gun in hand.
  const shadeAt = (lit) => shades[brightness(lit) + 2];

  return {
    size, world, figures, stamp, shadeAt,
    get picture() { return picture; },
    get wide() { return wide; },
    get high() { return high; },
    get view() { return view; },
    get middle() { return middle; },
    get focal() { return focal; },
  };
}
