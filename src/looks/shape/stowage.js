// A container yard seen from a corner in flat colours, with one low sun that throws hard
// shadows. The front row, at the loading edge, is the sound now, bass at the left and each box
// as tall as its band is loud; belts carry what was heard away from it, as boxes and as stacks
// of containers. A crane goes to and fro over it all. On a drop it lets go of its load, and
// the shock throws the whole yard into the air.
import { Color, DataTexture, FloatType, Group, NearestFilter, RedFormat, Vector2 } from 'three/webgpu';
import { Fn, If, abs, clamp, float, floor, fract, int, ivec2, max, min, mix, mod, select, step, texture, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { APRON, FACES, FINE, JOBS, LIDS, ROW, WIDE, paintApron, paintContainers } from '../print/stowage-paint.js';
import { BANDS, BAY, CELL, SPANS, UNIT, lanesOf, loadAt, stackOf, thrown } from '../print/stowage-yard.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

// Rows of boxes kept, and how many of the ridge's cuts go into one at a `rows` setting of ROWS.
const KEPT = 24;
const CUTS = 5;
const ROWS = 120;
// The tallest a box stands, in heights, at a `peak` setting of PEAK, and how much more a loud
// band stands out than a quiet one.
const TALLEST = 0.4;
const PEAK = 0.6;
const GREED = 1.35;
// The share of its plot left bare round a box, at a `spacing` setting of SPACING.
const BARE = 0.13;
const SPACING = 0.38;
// Where the belts begin behind the loading edge, in plots.
const BEGINS = 1.1;
// Every so many rows is in the third colour.
const MARKED = 8;
// How wide a picture the yard is drawn for; in a wider or narrower one it is scaled, within
// these limits. And where the bass end of the loading edge is, from the picture's left edge
// and its middle, in heights: lower in a tall picture, which would be half bare ground.
const SHAPED = 1.54;
const SCALES = [0.6, 1.5];
const CORNER = [-0.1, 0.27];
const TALL_CORNER = 0.06;
// Which way the sun is: how far along `a` and `b` a shadow falls for each height above it.
const SUN = [0.45, 0.6];
// Plots a shadow is looked for in, on its way to the sun.
const STEPS = 7;
// The crane: how wide its beam is, from where to where along `b`, how thick and how far above
// the tallest box; its load's near and far side; seconds of the sound's clock to and fro.
const BEAM = { wide: 0.032, from: -0.56, to: 2.4, thick: 0.035, over: 0.07 };
const LOAD = [-0.53, -0.53 + CELL * 2];
const TO_AND_FRO = 26;
// The flat tones, as shares of the dark mixed in: a lid, a side in the sun and a side out of
// it, and what a shadow adds.
const SUNNY = 0.45;
const SHADY = 0.9;
const SHADOW = 0.72;
// How much darker than a dark ground its shadows are, and the least light (0 to 1) a colour
// must have to be shaded.
const DEEPER = 0.55;
const DIMMEST = 0.015;
const ACROSS = Math.sqrt(3) / 2;

// What a box is, as the shader is told it.
const [BOX, LIVE, MARK, BROAD, LONG, METAL, CABLE] = [0, 1, 2, 3, 4, 5, 6];

export default {
  name: 'stowage',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 256 });
    const dot = page.px.div(c.pixelRatio);
    const scale = uniform(1);
    const corner = uniform(new Vector2());
    const fine = dot.div(scale);
    const inside = (d) => clamp(float(0.5).sub(d.div(fine)), 0, 1);
    // The yard's own inks, set each frame from the palette's: see `mixInks`.
    const [boxInk, liveInk, stackInk, dark, hatchInk] = Array.from({ length: 5 }, () => uniform(new Color()));

    const paint = sheetOf((ctx) => paintContainers(ctx));
    paint.fit(WIDE, ROW * (JOBS.length + 1));
    const apron = sheetOf((ctx, w) => paintApron(ctx, w));
    apron.fit(BANDS * CELL * FINE, APRON * FINE);

    // How tall every plot stands, for shadows: a row of the texture for the loading edge, then
    // one for each row on the belts.
    const heights = new Float32Array(BANDS * (KEPT + 1));
    const tops = new DataTexture(heights, BANDS, KEPT + 1, RedFormat, FloatType);
    tops.magFilter = NearestFilter;
    tops.minFilter = NearestFilter;
    tops.needsUpdate = true;
    // How far the newest row on the belts has gone, in plots.
    const gone = uniform(0);
    const beamAt = uniform(0);
    const beamHigh = uniform(1);
    const loadLow = uniform(0);

    // 1 where something stands between a point of the yard and the sun. The way there is
    // followed from plot to plot; `row` counts the ground before the edge (-1), the edge (0),
    // the bare strip behind it (1) and then the rows on the belts.
    const blocked = (a, b, z) => {
      const [run, up] = [SUN[0] / CELL, SUN[1] / CELL];
      const x = a.div(CELL).toVar();
      const y = b.div(CELL).toVar();
      const first = gone.add(BEGINS).toVar();
      const band = floor(x).toVar();
      const row = select(y.lessThan(0), float(-1), select(y.lessThan(1), float(0), select(y.lessThan(first), float(1), floor(y.sub(first)).add(2)))).toVar();
      const hit = float(0).toVar();
      for (let i = 0; i < STEPS; i++) {
        const ends = select(row.lessThan(0), float(0), select(row.lessThan(1), float(1), first.add(row.sub(1))));
        const toBand = band.add(1).sub(x).div(run);
        const toRow = ends.sub(y).div(up);
        const at = min(toBand, toRow).toVar();
        const over = step(toRow, toBand).toVar();
        band.addAssign(over.oneMinus());
        row.addAssign(over);
        const stands = step(0, band).mul(step(band, BANDS - 1)).mul(step(0, row)).mul(step(abs(row.sub(1)), 0.5).oneMinus()).mul(step(row, KEPT));
        const line = select(row.lessThan(1), float(0), row.sub(1));
        const tall = textureLoad(tops, ivec2(int(clamp(band, 0, BANDS - 1)), int(clamp(line, 0, KEPT)))).x;
        hit.assign(max(hit, stands.mul(step(z.add(at).add(0.004), tall))));
      }
      // The crane's beam, and the load that hangs from it.
      const rise = beamHigh.sub(z);
      const under = step(abs(a.add(rise.mul(SUN[0])).sub(beamAt)), BEAM.wide / 2).mul(step(BEAM.from, b.add(rise.mul(SUN[1]))));
      const half = CELL * 2;
      const enters = max(max(loadLow.sub(z), 0), max(beamAt.sub(half).sub(a).div(SUN[0]), float(LOAD[0]).sub(b).div(SUN[1])));
      const leaves = min(loadLow.add(UNIT).sub(z), min(beamAt.add(half).sub(a).div(SUN[0]), float(LOAD[1]).sub(b).div(SUN[1])));
      return max(hit, max(under, step(enters, leaves.sub(1e-3))));
    };

    // The same smoothed at its edges: read at two places in the pixel. `apart` is how far from
    // its middle they are along a, b and z on the face that is drawn. Worked out only where
    // `asked` is above 0, because it is most of what the picture costs.
    const shaded = Fn(([a, b, z, apart, asked]) => {
      const dim = float(0).toVar();
      If(asked.greaterThan(0), () => {
        dim.assign(blocked(a.add(apart.x), b.add(apart.y), z.add(apart.z)).add(blocked(a.sub(apart.x), b.sub(apart.y), z.sub(apart.z))).mul(0.5));
      });
      return dim;
    });
    const LEVEL = vec3(-0.106, 0.394, 0).mul(fine);
    const UPRIGHT = vec3(0, 0.289, 0.106).mul(fine);

    // The ground: belts behind the loading edge, and the painted apron before it.
    group.add(page.sheet((p) => {
      const at = p.sub(corner).div(scale);
      const x = at.x.div(ACROSS);
      const a = x.sub(at.y.mul(2)).mul(0.5).toVar();
      const b = x.add(at.y.mul(2)).mul(0.5).toVar();
      const ground = mix(c.background, c.ink, mix(0.015, 0.0, c.light));
      const belt = mix(c.background, c.ink, mix(0.06, 0.12, c.light));
      const lane = abs(fract(a.div(CELL)).sub(0.5));
      const slat = abs(fract(b.div(CELL).sub(gone).mul(3)).sub(0.5)).sub(0.42).div(3).mul(CELL);
      const belts = mix(ground, mix(belt, ground, inside(slat)), inside(lane.sub(0.4).mul(CELL)));
      const uv = vec2(a.div(BANDS * CELL), b.div(APRON).add(1));
      const print = texture(apron.texture, clamp(uv, 0.001, 0.999)).mul(step(0, uv.x)).mul(step(uv.x, 1)).mul(step(0, uv.y));
      const front = mix(mix(ground, c.ink, print.g), c.stops[0], print.r);
      return mix(mix(front, belts, step(CELL, b)), dark, shaded(a, b, float(0), LEVEL, float(1)).mul(SHADOW));
    }));

    // Boxes, each drawn as the three of its faces that are seen. a: how wide, deep and tall it
    // is and how high off the ground; b: its corner on the ground, what it is, and which paint.
    const draws = (q) => {
      const [w, d, h, z0] = [q.a.x, q.a.y, q.a.z, q.a.w];
      const kind = q.b.z;
      const is = (n) => step(abs(kind.sub(n)), 0.5);
      const [x, y] = [
        q.from.x.div(scale).div(ACROSS).add(w.add(d).mul(0.5)).toVar(),
        q.from.y.div(scale).add(d.mul(0.5).add(h).sub(w.mul(0.5)).mul(0.5)).toVar(),
      ];
      // On the lid, on the side that faces the edge and on the side that faces the sun.
      const lid = vec2(x.sub(y.sub(h).mul(2)).mul(0.5), x.add(y.sub(h).mul(2)).mul(0.5)).toVar();
      const near = vec2(x, y.add(x.mul(0.5))).toVar();
      const far = vec2(x.sub(w), y.sub(x.mul(0.5).sub(w))).toVar();
      const onLid = max(x.mul(-0.5), x.mul(0.5).sub(w)).add(h).sub(y).toVar();
      const isLid = step(onLid, 0).toVar();
      const isNear = step(x, w).mul(isLid.oneMinus()).toVar();
      const isFar = isLid.add(isNear).oneMinus().toVar();
      const out = max(
        max(abs(x.sub(w.add(d).mul(0.5))).sub(w.add(d).mul(0.5)).mul(ACROSS), max(x.mul(-0.5), x.mul(0.5).sub(w)).sub(y).mul(ACROSS)),
        y.sub(min(x.mul(0.5), d.sub(x.mul(0.5))).add(h)).mul(ACROSS),
      );

      // The paint of a container, a face of the sheet to each of its own.
      const long = is(LONG);
      const deep = mix(SPANS.broad.deep, SPANS.long.deep, long).mul(CELL);
      const back = (v) => d.sub(v).div(deep).oneMinus();
      const level = (z) => floor(clamp(z, 0, h.sub(1e-4)).div(UNIT)).toVar();
      const jobAt = (face, u, v, stacked) => {
        const [from, to] = [mix(face[0][0], face[1][0], long), mix(face[0][1], face[1][1], long)];
        const line = float(JOBS.length).sub(mod(q.b.w.add(stacked), JOBS.length));
        return texture(paint.texture, vec2(mix(from, to, clamp(u, 0.004, 0.996)), line.add(clamp(v, 0.01, 0.99)).div(JOBS.length + 1)));
      };
      const { side, end, roof } = FACES;
      const [nearUp, farUp, top] = [level(near.y), level(far.y), level(h)];
      const across = lid.x.div(w);
      const paintLid = jobAt([roof, roof], mix(across, back(lid.y), long), mix(back(lid.y), across.oneMinus(), long), top);
      const paintNear = jobAt([side, end], near.x.div(w), near.y.div(UNIT).sub(nearUp), nearUp);
      const paintFar = jobAt([end, side], back(far.x), far.y.div(UNIT).sub(farUp), farUp);
      const boxed = is(BROAD).add(long).toVar();
      const painted = paintLid.mul(isLid).add(paintNear.mul(isNear)).add(paintFar.mul(isFar)).mul(boxed).toVar();
      const stacked = mod(top.mul(isLid).add(nearUp.mul(isNear)).add(farUp.mul(isFar)), 2).mul(boxed);
      // A mark on the lid of some of the boxes.
      const icon = texture(paint.texture, vec2(clamp(q.b.w, 0, LIDS.length - 1).add(clamp(across, 0.02, 0.98)).div(LIDS.length), clamp(lid.y.div(d), 0.02, 0.98).div(JOBS.length + 1))).r
        .mul(isLid).mul(boxed.oneMinus()).mul(is(LIVE).oneMinus()).mul(step(-0.5, q.b.w));

      const metal = is(METAL).add(is(CABLE)).toVar();
      const own = mix(mix(boxInk, liveInk, is(LIVE).add(metal).min(1)), stackInk, is(MARK).add(boxed).min(1)).toVar();
      const body = mix(own, mix(dark, own, 0.16), stacked);
      const print = mix(dark, own, stacked);
      // A slanting hatch on the front of the live boxes, once there is front enough for it.
      const slanted = near.y.sub(near.x.mul(0.9)).mul(30);
      const hatch = clamp(abs(fract(slanted).sub(0.5)).sub(0.25).div(fine.mul(40)).add(0.5), 0, 1).mul(step(0.02, h));
      const plain = mix(body, print, max(painted.r, icon));
      const shade = mix(plain, dark, painted.b.mul(0.35)).toVar();
      const a = q.b.x.add(lid.x.mul(isLid)).add(near.x.mul(isNear)).add(w.mul(isFar));
      const b = q.b.y.add(lid.y.mul(isLid)).add(far.x.mul(isFar));
      const z = z0.add(h.mul(isLid)).add(near.y.mul(isNear)).add(far.y.mul(isFar));
      const unlit = shaded(a, b, z, mix(UPRIGHT, LEVEL, isLid), is(LIVE).add(metal).add(isNear).oneMinus().mul(inside(out))).toVar();
      const lidded = mix(shade, dark, unlit.mul(SHADOW));
      const sunny = mix(shade, dark, max(unlit.mul(SHADOW + 0.12), SUNNY));
      const shady = mix(mix(shade, dark, mix(SHADY, 0.62, boxed)), mix(hatchInk, own, hatch.max(is(CABLE))), is(LIVE).add(metal).min(1));
      const colour = lidded.mul(isLid).add(sunny.mul(isFar)).add(shady.mul(isNear));
      // A dark line where two faces meet, and between one container and the next above it.
      const thin = c.ridge.u.lineWidth.mul(0.0009).max(fine.mul(0.8));
      const seam = abs(onLid).min(abs(x.sub(w)).add(isLid)).sub(thin);
      return vec4(mix(colour, dark, inside(seam).mul(0.9)), inside(out));
    };
    const yard = page.marks(BANDS * (KEPT + 1), { order: 2, colour: draws });
    const crane = page.marks(4, { order: 3, colour: draws });
    // Under what is in the air, its place on the ground.
    const holes = page.marks(BANDS * KEPT, {
      order: 1,
      colour: (q) => {
        const [w, d] = [q.a.x, q.a.y];
        const x = q.from.x.div(scale).div(ACROSS).add(w.add(d).mul(0.5));
        const y = q.from.y.div(scale).mul(2).add(d.sub(w).mul(0.5));
        const [a, b] = [x.sub(y).mul(0.5), x.add(y).mul(0.5)];
        return vec4(dark, inside(max(abs(a.sub(w.mul(0.5))).sub(w.mul(0.5)), abs(b.sub(d.mul(0.5))).sub(d.mul(0.5)))).mul(SHADOW));
      },
    });
    group.add(holes.mesh, yard.mesh, crane.mesh);

    // A colour is shaded towards the darkest there is: on a dark palette the ground, darker
    // still, and on a light one the ink, taken down to nearly black. A stop with no light in it cannot be shaded, so boxes
    // of that colour are bare paper instead, shaded with it, and only the live row keeps it.
    const bright = ({ value: { r, g, b } }) => r * 0.2126 + g * 0.7152 + b * 0.0722;
    const mixInks = () => {
      const [first, second, third] = c.stops;
      const bare = c.light.value > 0.5 && bright(first) < DIMMEST;
      if (bare) dark.value.copy(first.value);
      else if (c.light.value > 0.5) dark.value.copy(c.ink.value).multiplyScalar(Math.min(1, DIMMEST / Math.max(bright(c.ink), 1e-4)));
      else dark.value.copy(c.background.value).multiplyScalar(DEEPER);
      boxInk.value.copy((bare ? c.background : first).value);
      stackInk.value.copy((bright(third) < DIMMEST && c.light.value > 0.5 ? c.background : third).value);
      liveInk.value.copy(second.value);
      hatchInk.value.copy(bright(second) < DIMMEST ? c.background.value : dark.value);
    };

    const levels = new Float32Array(BANDS * KEPT);
    let fitted = 0;

    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        mixInks();
        const { u } = c.ridge;
        const aspect = c.resolution.value.x / c.resolution.value.y;
        if (fitted !== aspect) {
          fitted = aspect;
          scale.value = Math.min(Math.max(aspect / SHAPED, SCALES[0]), SCALES[1]);
          corner.value.set(-aspect / 2 + CORNER[0] * scale.value, aspect < 1 ? TALL_CORNER : CORNER[1]);
        }
        const k = scale.value;
        const reach = (u.peak.value / PEAK) * TALLEST;
        const tall = (level) => Math.min(level, 1) ** GREED * reach + 0.005;
        const each = Math.min(Math.max(Math.round((CUTS * u.rows.value) / ROWS), 1), 10);
        const cuts = ears.cuts.value;
        const phase = ears.phase.value;
        const newest = Math.floor(cuts / each);
        const into = cuts - newest * each;
        gone.value = (into + phase) / each;

        // How loud each box on the belts was: the loudest of the cuts that went into it.
        for (let row = 0; row < KEPT; row++) {
          for (let band = 0; band < BANDS; band++) {
            let level = 0;
            for (let j = 0; j < each; j++) {
              const back = into + (row - 1) * each + 1 + j;
              if (back >= 0) level = Math.max(level, ears.was(band, phase + back));
            }
            levels[row * BANDS + band] = level;
          }
        }

        // A box with its corner on the ground at a, b.
        const set = (marks, i, a, b, w, d, h, z0, kind, job) => marks.set(i, {
          x: corner.value.x + k * ACROSS * (a + b + (w + d) / 2),
          y: corner.value.y + k * ((b - a) / 2 + z0 + (d / 2 + h - w / 2) / 2),
          w: k * (w + d) * ACROSS + 0.006, h: k * ((w + d) / 2 + h) + 0.006,
          a: [w, d, h, z0], b: [a, b, kind, job],
        });
        const { drop, clock } = c.signals;
        const since = drop.value > 0.02 ? -1.2 * Math.log(Math.min(drop.value, 1)) : 1e3;
        const swing = (clock.value / TO_AND_FRO) * Math.PI * 2;
        const long = BANDS * CELL;
        beamAt.value = long / 2 - Math.cos(swing) * (long / 2 - CELL * 2);
        beamHigh.value = reach + BEAM.over;
        loadLow.value = loadAt(since);
        const landed = (LOAD[0] + LOAD[1]) / 2;

        const bare = Math.min(BARE * (u.spacing.value / SPACING), 0.6) * CELL;
        let n = 0;
        let lifted = 0;
        heights.fill(0);
        const oldest = newest - KEPT + 1;
        // The furthest bay first and the bass before the treble, because each box covers what
        // stands behind it.
        for (let bay = Math.floor(oldest / BAY); bay <= Math.floor(newest / BAY); bay++) {
          for (const { band, wide, deep, kind } of lanesOf(bay)) {
            for (let from = 0; from < BAY; from += deep) {
              const [last, begun] = [Math.min(bay * BAY + from + deep - 1, newest), Math.max(bay * BAY + from, oldest)];
              if (last < begun) continue;
              let level = 0;
              for (let row = newest - last; row <= newest - begun; row++) {
                for (let i = 0; i < wide; i++) level = Math.max(level, levels[row * BANDS + band + i]);
              }
              const h = kind === 'box' ? tall(level) : stackOf(tall(level)) * UNIT;
              for (let row = newest - last; row <= newest - begun; row++) {
                for (let i = 0; i < wide; i++) heights[(row + 1) * BANDS + band + i] = h;
              }
              const near = (newest - last + gone.value + BEGINS) * CELL;
              const far = (newest - begun + 1 + gone.value + BEGINS) * CELL;
              // One still coming on to the belts is only as deep as what is out.
              const start = last === newest && kind !== 'box' && begun + deep - 1 > newest ? BEGINS * CELL : near;
              const [a, b] = [band * CELL + bare / 2, start + bare / 2];
              const [w, d] = [wide * CELL - bare, far - start - bare];
              const away = Math.hypot(a + w / 2 - beamAt.value, b + d / 2 - landed);
              const chance = (Math.imul(bay * 31 + from * 7 + band, 2654435761) >>> 16) / 65536;
              const z0 = thrown(since, away) * (0.55 + chance * 0.9);
              const lid = kind === 'box' && chance > 0.8 ? Math.floor((chance - 0.8) * 5 * LIDS.length) : -1;
              const look = kind === 'box' ? ((bay * BAY + from) % MARKED === 0 ? MARK : BOX) : kind === 'broad' ? BROAD : LONG;
              set(yard, n++, a, b, w, d, h, z0, look, kind === 'box' ? lid : Math.floor(chance * JOBS.length));
              if (z0 > 0.002) {
                holes.set(lifted++, {
                  x: corner.value.x + k * ACROSS * (a + b + (w + d) / 2), y: corner.value.y + (k * (b - a + (d - w) / 2)) / 2,
                  w: k * (w + d) * ACROSS, h: (k * (w + d)) / 2, a: [w, d, 0, 0],
                });
              }
            }
          }
        }
        for (let band = 0; band < BANDS; band++) {
          const h = tall(ears.now[band]);
          heights[band] = h;
          set(yard, n++, band * CELL + bare / 2, bare / 2, CELL - bare, CELL - bare, h, 0, LIVE, -1);
        }
        yard.count(n);
        holes.count(lifted);
        tops.needsUpdate = true;

        const [low, high] = [loadLow.value, beamHigh.value];
        const left = beamAt.value - CELL * 2;
        set(crane, 0, left, LOAD[0], CELL * 4, LOAD[1] - LOAD[0], UNIT, low, BROAD, 0);
        for (const i of [0, 1]) set(crane, 1 + i, beamAt.value + (i ? 0.12 : -0.12), landed, 0.005, 0.005, high - low - UNIT, low + UNIT, CABLE, -1);
        set(crane, 3, beamAt.value - BEAM.wide / 2, BEAM.from, BEAM.wide, BEAM.to - BEAM.from, BEAM.thick, high, METAL, -1);
        crane.count(4);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        paint.dispose();
        apron.dispose();
        tops.dispose();
      },
    }];
  },
};
