// A wall covered in stickers, one slapped on at every onset: how hard it was sets the size and
// where in the spectrum it was sets the place. The live spectrum is a sticker too, foil, die-cut
// to its own outline across the middle, and the ones before it slide out from under it, each
// still the shape it was heard in. A lamp sweeps over all of it on the beat. On a drop the whole
// layer is torn off the wall, down to the poster under it, and it all begins again.
//
// The stickers are in print/slaps-wall.js and what is printed on them in print/slaps-prints.js.
import { DataTexture, FloatType, Group, NearestFilter, RedFormat, Vector2 } from 'three/webgpu';
import { abs, clamp, dot, float, floor, fract, int, ivec2, length, max, min, mix, mod, select, smoothstep, texture, textureLoad, uniform, vec2, vec3 } from 'three/tsl';
import { chance } from '../print/label-chance.js';
import { LAID, chamfered, ink, inside, over } from '../print/label-kit.js';
import { FLAT, createEars, createPage } from '../print/print.js';
import { CUT, createPrints, createStrips } from '../print/slaps-prints.js';
import { FRESH, KEPT, createWall } from '../print/slaps-wall.js';

// Stretches of the spectrum listened to for onsets, how far one has to rise, as a share of its
// recent loudest, and the least time between two slaps of one, in seconds.
const EARS = 9;
const RISES = 0.24;
const REST = 0.17;
// How many bands the die-cut outline has a step for, and how much of a step is level.
const CUTS = 30;
const LEVEL = 0.28;
// The outlines still seen under the live one: the most there are, how many of the sound's rows
// apart, and how far each has slid from the one over it, in heights, at the spacing setting
// SPACED. PEAK is the height setting the reach is given for.
const PAST = 6;
const APART = 9;
const SLID = [0.013, -0.047];
const SPACED = 0.38;
const PEAK = 0.6;
// How far the loudest band reaches up from the middle line and down from it, how thick the
// outline is in silence, and where the middle line is, all in heights.
const UP = 0.33;
const DOWN = 0.2;
const THIN = 0.021;
const MIDDLE = 0.035;
// The share of the picture's width the outline takes.
const WIDE = 0.93;
// The printed strips' half height along the middle, and where the warning strip lies in from
// the edge, in heights.
const NUMBERS = 0.0155;
const WARNING = [0.021, 0.05];
// How long a sweep of the lamp takes and how soon its light sinks, in seconds.
const SWEEPS = 0.3;
const FADES = 0.32;
// How long the wall takes to come off, in seconds, and how many stickers go up straight after.
const TEARS = 1.05;
const REBUILT = 16;
// With no drop for this many slaps the layer comes off by itself, on a beat, before the wall is
// so full that nothing on it can be told apart.
const FULL = 330;

// Which colours go together on a sticker: its face and three inks, by number (0 paper, 1 to 3
// the palette's, 4 black).
const SCHEMES = {
  any: [[0, 4, 1, 0], [1, 0, 4, 0], [2, 4, 1, 0], [3, 0, 2, 4], [4, 0, 2, 1], [4, 2, 1, 0], [0, 1, 4, 0], [2, 4, 3, 0], [1, 4, 2, 0], [4, 1, 0, 2], [0, 3, 1, 0], [0, 4, 3, 0]],
  badge: [[0, 1, 4, 0], [0, 3, 4, 0], [0, 4, 1, 0]],
  plain: [[0, 4, 1, 0], [0, 4, 3, 0], [2, 4, 4, 0]],
  dark: [[4, 0, 1, 0], [4, 0, 2, 4]],
  tape: [[2, 4, 4, 0], [2, 4, 4, 0], [1, 0, 0, 4]],
  paper: [[0, 4, 1, 0]],
  foil: [[0, 4, 4, 4]],
};
// Where a slapped sticker goes up the wall: over the outline or under it, seldom behind it.
const PLACES = [[0.27, 0.5], [0.27, 0.5], [-0.5, -0.27], [-0.5, -0.27], [-0.27, 0.27]];

export default {
  name: 'slaps',
  says: {
    'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE THE LOW END BEFORE OPENING. STAND TO ONE SIDE.': 'THIS PANEL IS UNDER PRESSURE AT ALL TIMES. RELEASE BEFORE OPENING. STAND TO ONE SIDE.',
    'THE FADERS': 'CONTROL SURFACES',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(CUTS, { keeps: 96 });
    const prints = createPrints();
    const strips = createStrips(CUTS);
    const fine = page.px.div(c.pixelRatio);
    const lamp = uniform(new Vector2(0, 0.25));
    const shine = uniform(0);
    const quiet = uniform(0);
    const wall = createWall(c, { prints, strips, lamp, shine, quiet });
    const { black, paper, stops, foil } = wall;
    group.add(...wall.group);

    // How tall each outline stands at each cut: a row for the live one and one for each before.
    const tallest = new Float32Array(CUTS * (PAST + 1));
    const outlines = new DataTexture(tallest, CUTS, PAST + 1, RedFormat, FloatType);
    outlines.minFilter = NearestFilter;
    outlines.magFilter = NearestFilter;
    outlines.needsUpdate = true;
    const slid = uniform(0);
    const cutting = uniform(0);
    const reach = uniform(1);
    const spread = uniform(1);

    // The picture's width in heights, and the rows setting.
    let wide = 1.5;
    let rows = 60;

    const stripAt = (name, x, up) => {
      const [foot, head] = strips.strip(name);
      return texture(strips.texture, vec2(x, mix(foot, head, clamp(up, 0, 1)))).a;
    };

    // The outlines, `live` or before it: a mark each, the oldest drawn first, a = [how many
    // before the live one, how far the mark's own middle stands over its middle line, 1 for the
    // oldest, 0].
    const ROOM = 0.05;
    const outline = (most, live) => page.marks(most, {
      order: live ? 4 : 3, depth: -0.5, material: LAID,
      // The live one stays where it is; each before it has slid as long as it has been cut.
      move: (m) => ({ at: live ? m.at : m.at.add(vec2(...SLID).mul(m.a.x.sub(1).add(slid)).mul(spread)) }),
      colour: (q) => {
        const wide = page.aspect.mul(WIDE).toVar();
        const cell = wide.div(CUTS).toVar();
        const k = floor(q.a.x.add(0.5)).toVar();
        const at = q.from.add(vec2(0, q.a.y)).toVar();
        const x = at.x.div(wide).add(0.5).toVar();
        const along = x.mul(CUTS).sub(0.5).toVar();
        const i = floor(along.add(0.5)).toVar();
        const side = select(at.y.greaterThan(0), UP, DOWN).mul(reach).toVar();
        const tall = (n) => textureLoad(outlines, ivec2(int(n.clamp(0, CUTS - 1)), int(k))).x.mul(side).add(THIN).toVar();
        // Cut in straight lines: level for part of a band, then a slope to the next.
        const [before, here, after] = [tall(i.sub(1)), tall(i), tall(i.add(1))];
        const from = vec2(along.sub(i).mul(cell), abs(at.y)).toVar();
        const corners = [[LEVEL - 1.56, before], [LEVEL - 1, before], [-LEVEL, here], [LEVEL, here], [1 - LEVEL, after], [1.56 - LEVEL, after]].map(([n, y]) => vec2(cell.mul(n), y));
        const edge = corners.slice(1).map((end, n) => apart(from, corners[n], end)).reduce((a, b) => min(a, b));
        const off = along.sub(i).toVar();
        const slope = 1 - LEVEL * 2;
        const f = select(off.lessThan(0), mix(before, here, clamp(off.add(1 - LEVEL).div(slope), 0, 1)), mix(here, after, clamp(off.sub(LEVEL).div(slope), 0, 1))).toVar();
        const d = max(edge.mul(select(from.y.lessThan(f), -1, 1)), chamfered(at, vec2(wide.mul(0.5), 1), 0)).toVar();
        // The oldest is pulled away from one end.
        const left = live ? float(1) : select(q.a.z.greaterThan(0.5), smoothstep(-0.003, 0.003, slid.oneMinus().sub(x)), 1);
        const shade = smoothstep(-0.004, live ? 0.05 : 0.022, d).oneMinus().mul(live ? 0.55 : 0.42);

        // Each keeps its colour and its print as it slides, by when it was cut.
        const serial = mod(cutting.sub(k).add(24), 12).toVar();
        const hue = mod(serial, 3);
        const print = mod(serial, 4);
        const colour = live ? foil(at.add(vec2(0, MIDDLE)), float(0.2)) : select(hue.lessThan(0.5), stops[0], select(hue.lessThan(1.5), stops[1], stops[2]));
        const body = mix(paper, colour, inside(d.add(0.0085), fine));
        const line = inside(abs(d.add(0.0125)).sub(page.px.mul(0.55).mul(c.u.lineWidth)), fine);
        // A strip of warnings that lies along the edge and is stretched wherever it leaps.
        const down = f.sub(from.y).toVar();
        const up = clamp(down.sub(WARNING[0]).div(WARNING[1] - WARNING[0]), 0, 1);
        const strip = inside(abs(down.sub((WARNING[0] + WARNING[1]) / 2)).sub((WARNING[1] - WARNING[0]) / 2), fine).mul(inside(d.add(0.0165), fine)).mul(inside(float(NUMBERS + 0.004).sub(from.y), fine)).toVar();
        const lettering = stripAt('caution', at.x.div((WARNING[1] - WARNING[0]) * 32).add(live ? 0 : 0.3), select(at.y.greaterThan(0), up.oneMinus(), up));
        let whole;
        if (live) {
          const banded = inside(from.y.sub(NUMBERS), fine).mul(inside(d.add(0.0085), fine)).toVar();
          // Every band's number, or every third from the second on where there is no room for them all.
          const each = select(cell.greaterThan(0.027), 1, 3);
          const begins = select(cell.greaterThan(0.027), 0, 1);
          const n = floor(along.sub(begins).div(each).add(0.5)).mul(each).add(begins).toVar();
          const number = stripAt('numbers', n.add(0.5).add(along.sub(n).mul(cell).mul((CUTS * 64) / (NUMBERS * 2 * 2048)).clamp(-0.5, 0.5)).div(CUTS), at.y.div(NUMBERS * 2).add(0.5)).mul(select(abs(along.sub(n)).mul(cell).lessThan(0.013), 1, 0));
          // Bars that stand up out of the numbers as far as the band does.
          const bar = floor(at.x.mul(210)).toVar();
          const coded = fract(bar.mul(0.7548).add(floor(bar.mul(0.31)).mul(0.317)));
          const bars = select(coded.greaterThan(0.52), 1, 0).mul(inside(float(WARNING[1] + 0.009).sub(down), fine)).mul(inside(float(NUMBERS + 0.009).sub(from.y), fine)).mul(select(fract(i.add(0.5).div(10)).greaterThan(0.62), 1, 0));
          whole = mix(body, black, max(line, bars));
          whole = mix(whole, mix(stops[1], black, lettering), strip);
          whole = mix(whole, mix(black, stops[1], number), banded);
        } else {
          const stripes = inside(abs(fract(at.x.add(at.y).mul(26)).sub(0.5)).sub(0.25).div(26 * 1.414), fine);
          const spot = fract(at.mul(74).add(vec2(floor(at.y.mul(74)).mul(0.5), 0))).sub(0.5);
          const dots = inside(length(spot).sub(clamp(down.mul(2.6), 0.05, 0.46)).div(74), fine);
          const words = smoothstep(0.42, 0.58, stripAt('words', at.x.div(0.135 * (2048 / 288)).add(serial.mul(0.13)), at.y.add(0.12).div(0.135)));
          const said = words.mul(inside(abs(at.y.add(0.0525)).sub(0.0675), fine));
          const marked = select(print.lessThan(0.5), stripes, select(print.lessThan(1.5), dots, select(print.lessThan(2.5), said, strip.mul(lettering.oneMinus()))));
          whole = mix(body, black, max(line, marked.mul(inside(d.add(0.0165), fine)))).mul(quiet.mul(-0.22).add(1));
        }
        return over(ink(vec3(0), shade.mul(left)), ink(whole, inside(d, fine).mul(left)));
      },
    });
    const past = outline(PAST, false);
    const live = outline(1, true);
    group.add(past.mesh, live.mesh);
    function layOutlines() {
      const [up, down] = [UP, DOWN].map((far) => far * reach.value + THIN + ROOM);
      const box = { x: 0, y: MIDDLE + (up - down) / 2, w: wide * WIDE + ROOM * 2, h: up + down };
      const shown = Math.max(1, Math.min(PAST, Math.round(rows / 10)));
      for (let i = 0; i < shown; i++) past.set(i, { ...box, a: [shown - i, (up - down) / 2, i ? 0 : 1, 0] });
      past.count(shown);
      live.set(0, { ...box, a: [0, (up - down) / 2, 0, 0] });
      live.count(1);
    }

    // ---- from here on ordinary code ----------------------------------------------------------

    const pickable = prints.names.flatMap((name) => Array(Math.round((prints.get(name).often ?? 1) * 5)).fill(name));
    let count = 0;
    // A sticker of a size (its height were it square, in heights) at a place on the wall. The
    // same count gives the same sticker, so that the first wall is always the same.
    function sticker(size, x, y, turn = 0.5) {
      const n = count++;
      const print = prints.get(pickable[Math.floor(chance(n, 1) * pickable.length)]);
      const long = print.w / print.h;
      const h = (size * (print.large ?? 1) * (print.cut === 'tape' ? 1.7 : 1)) / Math.sqrt(long) ** 1.1;
      const foiled = print.foil || (chance(n, 5) < 0.12 && !print.scheme);
      const schemes = SCHEMES[foiled ? 'foil' : print.scheme ?? 'any'];
      const colours = schemes[Math.floor(chance(n, 3) * schemes.length)];
      const worn = chance(n, 4) < 0.2 ? 1 + Math.floor(chance(n, 6) * 3) : 0;
      return {
        x, y, w: h * long, h, turn: (chance(n, 7) - 0.5) * turn, a: print.rect,
        b: [colours.reduce((sum, one, i) => sum + one * 8 ** i, 0), CUT[print.cut] + (foiled ? 16 : 0) + worn * 32, -99, chance(n, 8)],
      };
    }
    const somewhere = (n, wider = 1) => [(chance(n, 21) - 0.5) * wide * wider, (((n * 0.61803) % 1) - 0.5) * wider];
    // A wall to begin with: the huge ones at the bottom, then smaller and smaller.
    function covered(huge, middling, small) {
      const all = [];
      for (let i = 0; i < huge; i++) all.push(sticker(0.42 + chance(i, 31) * 0.2, ...somewhere(count, 0.95), 0.6));
      for (let i = 0; i < middling; i++) all.push(sticker(0.14 + chance(i, 32) * 0.12, ...somewhere(count, 1.05)));
      for (let i = 0; i < small; i++) all.push(sticker(0.045 + chance(i, 33) ** 2 * 0.09, ...somewhere(count, 1.05), 0.8));
      return all;
    }
    // One for an onset: `ear` of EARS, `strength` 0 to 1.
    function hit(ear, strength) {
      const n = count;
      hits++;
      const [low, high] = PLACES[Math.floor(chance(n, 12) * PLACES.length)];
      // Every so often a loud one is huge.
      const huge = strength > 0.8 && hits % 13 === 0;
      const size = huge ? 0.4 : (0.05 + 0.19 * strength ** 2 * (0.35 + chance(n, 16))) * (1.25 - ear / 14);
      return sticker(size, ((ear + chance(n, 13)) / EARS - 0.5) * wide * 1.02, low + (high - low) * chance(n, 14));
    }

    // How many onsets since the wall was last bare.
    let hits = 0;
    const was = new Float32Array(EARS);
    const rested = new Float32Array(EARS);
    let last = 0;
    let beats = 0;
    let [from, to, swept] = [-0.4, 0.4, 9];
    let tearing = -1;
    let owed = 0;
    let since = 0;

    function listen(dt) {
      for (let e = 0; e < EARS; e++) {
        let level = 0;
        for (let i = Math.floor((e * CUTS) / EARS); i < Math.floor(((e + 1) * CUTS) / EARS); i++) level = Math.max(level, ears.now[i]);
        rested[e] += dt;
        if (level - was[e] > RISES && rested[e] > REST && !wall.tearing) {
          rested[e] = 0;
          wall.slap(hit(e, level), level);
        }
        was[e] = level > was[e] ? level : was[e] + (level - was[e]) * (1 - Math.exp(-dt / 0.08));
      }
    }

    function shineOn(dt) {
      const { beats: counted, beat, level, centroid } = c.signals;
      swept += dt;
      if (counted.value !== beats) {
        beats = counted.value;
        from = lamp.value.x;
        // From side to side, further when it is louder.
        to = (beats % 2 ? 1 : -1) * wide * (0.24 + 0.24 * (level.value || 0));
        swept = 0;
      }
      const share = Math.min(1, swept / SWEEPS);
      lamp.value.set(from + (to - from) * (1 - (1 - share) ** 3) + Math.sin(wall.clock.value * 0.4) * 0.02, 0.12 + (centroid.value || 0) * 0.3);
      shine.value = Math.max(shine.value * Math.exp(-dt / FADES), beat.value * 0.9);
      quiet.value += ((level.value || 0) ** 1.5 - quiet.value) * (1 - Math.exp(-dt / 0.16));
    }

    function cutOut(ridge) {
      const cut = ridge.cuts % APART;
      slid.value = (cut + ridge.phase) / APART;
      cutting.value = Math.floor(ridge.cuts / APART) % 12;
      for (let k = 0; k <= PAST; k++) {
        // An outline keeps to one row for as long as it is seen, so its shape holds still.
        const back = k ? (k - 1) * APART + cut + ridge.phase : 0;
        for (let i = 0; i < CUTS; i++) tallest[k * CUTS + i] = ears.was(i, back) ** 1.35;
      }
      outlines.needsUpdate = true;
    }

    function drop(dt) {
      const full = hits > FULL && c.signals.beat.value > 0.9;
      if ((c.signals.drop.value > 0.95 || full) && tearing < 0) {
        tearing = 0;
        hits = 0;
        wall.tear(covered(0, 3, 9));
      }
      since += dt;
      if (tearing >= 0) {
        tearing += dt / TEARS;
        wall.tornTo(Math.min(1, tearing) ** 1.4);
        if (tearing >= 1) {
          tearing = -1;
          owed = REBUILT;
        }
      } else if (owed > 0 && since > 0.06) {
        // The wall is covered again in a hurry.
        since = 0;
        owed--;
        wall.slap(sticker(0.12 + chance(count, 15) * 0.2, ...somewhere(count)), 0.7);
      }
    }

    return [{
      object: group,
      setRows: (n) => { rows = n; },
      frame: ({ renderer, dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
        if (aspect !== last) {
          last = aspect;
          wide = aspect;
          count = 0;
          wall.begin(covered(6, Math.round(17 * aspect), Math.round(74 * aspect)).slice(-(KEPT + FRESH)));
        }
        reach.value = c.u.peak.value / PEAK;
        spread.value = c.u.spacing.value / SPACED;
        layOutlines();
        if (ridge) cutOut(ridge);
        shineOn(dt);
        listen(dt);
        drop(dt);
        wall.frame(renderer, dt);
      },
      ready: ({ renderer }) => wall.frame(renderer, 0),
      dispose: () => {
        for (const each of [page, ears, prints, strips, wall, outlines]) each.dispose();
      },
    }];
  },
};

// How far `p` is from the line between two points.
const apart = (p, a, b) => {
  const [to, by] = [p.sub(a), b.sub(a)];
  return length(to.sub(by.mul(clamp(dot(to, by).div(dot(by, by).max(1e-9)), 0, 1))));
};
