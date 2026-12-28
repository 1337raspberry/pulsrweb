// The plan of a round shelter, seen from right above: ring inside ring of walls, tiled floors, and
// in every wall a door to each stretch of the spectrum, bass at the foot and treble at the head,
// the same on both sides. In the middle each stretch's bar stands out at once as far as it is
// loud, and the light of it falls outwards along the floors. A loud moment travels out through the
// rings and shuts the doors it meets: they stand white, or hot where it was loudest, with the light
// on their near side and the dark behind them. A drop shuts every door in the plan from the
// outside in, holds them, and throws them all open at once.
import { DataTexture, FloatType, Group, NearestFilter, RGFormat } from 'three/webgpu';
import { Fn, If, PI, abs, atan, cos, float, floor, fract, int, ivec2, length, max, min, mix, sin, smoothstep, step, textureLoad, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { cover, createFigures, createStill, rim, tonesOf } from '../print/duty-room.js';
import { BARS, CORE, DROP, HOT, RINGS, SECTORS, START, WALLS, createPlan } from '../print/bulkhead-plan.js';

const LEAN = 0.04; // how much further out a wall's top is seen than its foot, as a share of the way out
const JAMB = 0.13; // the share of a wall that stands even where its door is open
const TILE = 0.0178; // the floor's tiles, in heights
const SPILL = 0.55; // how far out the light from the middle falls by about two thirds, in heights
const WIDE = 0.95; // the narrowest page the plan is drawn in full size for, its width over its height
const NEAR = 0.006; // how far inside a wall's foot its edge may still colour a pixel, in heights
const SHADE = 0.08; // how far out the dark behind it is drawn
const HALL = 0.021; // a passage with this much floor in sight has its rooms' names on it, in heights
const REST = 0.12; // the light left on the floors when nothing sounds
const ROUND = 9; // seconds the watchman's lamp takes from foot to head, in silence
const NAMES = ['SUB', 'BASS', 'LOW', 'WARM', 'BODY', 'VOICE', 'BITE', 'EDGE', 'SHEEN', 'HISS', 'AIR', 'DUST'];
const ROOMS = [
  'BASS PIT', 'PYLON', 'HEXACORPS', 'QUIET ROOM', 'CABLESTAY', 'PPE ENCLAVE', 'ECHO TANK', 'BOILER', 'INFIRMARY', 'SCALAR', 'BUNKS 1-40', 'FATE',
  'ELSEWHILE', 'HUM', 'SOLITARY HOUSING', 'ANNEX 3', 'WAITING', 'FANS', 'LAUNDRY', 'KITCHEN', 'PUMPS', 'REST', 'FIRST AID', 'VERBOTEN',
];

export default {
  name: 'bulkhead',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const paper = c.light.value > 0.5;
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(SECTORS, { keeps: 2 });
    const plan = createPlan();
    const tones = tonesOf(c, { lit: 1.06 });
    const [size, flood] = [uniform(1), uniform(0)];
    const lights = uniformArray(new Array(SECTORS).fill(0), 'float');
    const levels = uniformArray(new Array(SECTORS).fill(0), 'float');
    // A row to a wall: how far each door is shut, and how loud what shut it was.
    const data = new Float32Array(SECTORS * RINGS * 2);
    const doors = new DataTexture(data, SECTORS, RINGS, RGFormat, FloatType);
    doors.minFilter = NearestFilter;
    doors.magFilter = NearestFilter;

    // Red is on the floors, green is cut out of the two signs and blue is the signs themselves.
    const still = createStill(c, page, (pen, half, aspect) => {
      const k = Math.min(1, aspect / WIDE);
      let n = 0;
      WALLS.forEach((wall, ring) => {
        if (!ring) return; // that is where the live bars stand
        const clear = WALLS[ring - 1].to * (1 + LEAN); // where the wall before it stops hiding the floor
        if (wall.from - clear < HALL) return;
        const far = ((wall.from + clear) / 2) * k;
        for (let i = 0; i < SECTORS * 2; i++) {
          if ((i + ring) % 2) continue;
          const turn = ((i + 0.5) / SECTORS) * Math.PI - Math.PI / 2; // the way out, from the right, the other way round to a clock
          const upper = Math.sin(turn) > 0;
          const [x, y] = [Math.cos(turn) * far, Math.sin(turn) * far];
          const along = turn + (upper ? -1 : 1) * (Math.PI / 2);
          const deep = 0.0102 * k;
          pen.ink(0).text(ROOMS[n % ROOMS.length], { x: x + Math.sin(along) * deep * 0.5, y: y - Math.cos(along) * deep * 0.5, size: deep, face: 'tiny', align: 'center', turn: along });
          n += 1;
        }
      });
      const sign = (x, y, wide, high, title, under) => {
        const cut = 0.012;
        pen.wipe(x - 0.004, y - 0.004, wide + 0.008, high + 0.008);
        pen.ink(2).shape([[x + cut, y], [x + wide - cut, y], [x + wide, y + cut], [x + wide, y + high - cut], [x + wide - cut, y + high], [x + cut, y + high], [x, y + high - cut], [x, y + cut]]);
        pen.ink(1).text(title, { x: x + 0.016, y: y + high - 0.049, size: 0.034, most: wide - 0.032 });
        pen.text(under, { x: x + 0.016, y: y + 0.014, size: 0.0092, face: 'tiny', most: wide - 0.032 });
      };
      sign(-half + 0.022, 0.398, 0.34, 0.08, 'SHELTER 19: OVERVIEW', 'AUTOMATIC CONTAINMENT SYSTEMS ARE LIVE');
      sign(half - 0.272, -0.478, 0.25, 0.08, 'YOU ARE HERE', 'DO NOT FORGET YOUR METHYLSCOPE');
    });

    group.add(page.sheet((at) => Fn(() => {
      const p = at.div(size).toVar();
      const px = page.px.div(size).toVar();
      const words = still.at(at).toVar();

      // The sector a point is in, from the foot to the head, and where in it the point lies.
      const angle = atan(abs(p.x), p.y.negate()).div(PI).mul(SECTORS).clamp(0, SECTORS - 0.001).toVar();
      const sector = floor(angle).toVar();
      const turn = angle.sub(sector).sub(0.5).mul(PI).div(SECTORS).toVar();
      const far = length(p).toVar();
      const r = far.mul(cos(turn)).toVar(); // walls are straight: the way out to the sector's own side
      const side = r.mul(Math.tan(Math.PI / SECTORS / 2)).toVar(); // half that side's length
      const lie = abs(far.mul(sin(turn))).toVar();
      const light = lights.element(int(sector)).toVar();

      // The light goes straight out from the middle, so whatever door stands on a point's own line
      // nearer the middle keeps it off.
      const beam = float(1).toVar();
      const seen = WALLS.map((wall, k) => {
        const [door, open, leaf, before] = [vec2(0).toVar(), float(0).toVar(), float(0).toVar(), float(0).toVar()];
        If(r.greaterThan(wall.from - NEAR), () => {
          door.assign(textureLoad(doors, ivec2(int(sector), k)).xy);
          open.assign(side.mul(door.x.oneMinus()).mul(1 - JAMB)); // half of the doorway that is open
          leaf.assign(cover(open.sub(lie), px));
          before.assign(beam);
          const soft = max(r.sub(wall.to), 0).mul(0.12).add(px); // a shadow's edge gets softer on its way
          const keeps = smoothstep(open.sub(soft), open.add(soft), lie).oneMinus();
          beam.mulAssign(mix(float(1), max(keeps, door.x.oneMinus().mul(0.12)), step(wall.to, r)));
        });
        return { ...wall, door, open, leaf, before };
      });

      // The floors: tiles, lit from the middle.
      const joint = min(abs(fract(p.x.div(TILE)).sub(0.5)), abs(fract(p.y.div(TILE)).sub(0.5))).mul(TILE);
      const falls = max(r.sub(CORE), 0).div(SPILL).negate().exp().toVar();
      const lit = beam.mul(max(light.mul(falls), flood)).toVar();
      // Cold while there is little of it, hot when the sector is loud, white when all is thrown open.
      const shine = mix(mix(tones.calm, tones.hot, smoothstep(0.14, 0.42, light)), tones.main, smoothstep(0, 0.35, flood)).toVar();
      const tiles = cover(joint.sub(px.mul(0.5)), px);
      const colour = tones.ground.toVar();
      const over = (tone, amount) => colour.assign(mix(colour, tone, amount));
      over(tones.calm, float(paper ? 0.1 : 0.075).add(tiles.mul(paper ? 0.16 : 0.085)));
      over(shine, lit.mul(tiles.mul(-0.4).add(1)).mul(paper ? 0.6 : 0.8).min(1));
      over(mix(tones.calm, tones.main, lit), words.x.mul(0.85));

      // The walls, the outermost first: a nearer one's top is seen over the foot of the next.
      for (let k = RINGS - 1; k >= 0; k--) {
        const { from, to, door, open, leaf, before } = seen[k];
        const [low, high] = [from * (1 + LEAN), to * (1 + LEAN)];
        const thick = to - from;
        const shut = smoothstep(0.88, 0.96, door.x).toVar();
        If(r.greaterThan(from - NEAR).and(r.lessThan(high + SHADE)), () => {
          // The dark at its far foot.
          over(paper ? tones.note : vec3(0), leaf.mul(step(high, r)).mul(max(r.sub(high), 0).div(0.016).negate().exp()).mul(paper ? 0.32 : 0.62));
          // Its near face, with the light on it.
          const face = cover(max(float(from).sub(r), r.sub(low)), px).mul(leaf);
          const glow = before.mul(light).mul(falls).toVar();
          const faceTone = paper ? mix(mix(tones.main, tones.note, 0.55), shine, glow.mul(0.9)) : mix(mix(tones.ground, tones.calm, 0.24), shine.mul(1.15), glow.mul(1.5).min(1));
          over(faceTone, face);
          // Its top: plain where the door stands open, enamel where it is shut, hot where it was loudest.
          const d = max(max(float(low).sub(r), r.sub(high)), open.sub(lie)).toVar();
          const top = cover(d, px).toVar();
          const hot = step(HOT, door.y).mul(shut);
          const enamel = mix(mix(tones.ground, tones.calm, paper ? 0.62 : 0.46), tones.main, smoothstep(0.1, 0.9, door.x)).toVar();
          over(mix(enamel, tones.hot, hot), top);
          over(tones.ground, rim(d.add(0.0032), px.mul(1.1), px).mul(shut).mul(thick > 0.03 ? 0.75 : 0));
          // Where the leaves of a shut door meet, and their bolts.
          over(tones.ground, top.mul(shut).mul(cover(lie.sub(0.0011), px)));
          if (thick > 0.03) {
            const bolt = length(vec2(lie.sub(side.mul(0.72)), r.sub((low + high) / 2))).sub(thick * 0.085);
            over(tones.ground, top.mul(shut).mul(cover(bolt, px)));
          }
          // While a door moves its edge is striped.
          const moving = door.x.mul(door.x.oneMinus()).mul(4).clamp(0, 1);
          const stripes = cover(abs(fract(r.sub(lie).mul(85)).sub(0.5)).sub(0.25).div(85), px);
          over(tones.hot, top.mul(stripes).mul(cover(lie.sub(open).sub(0.014), px)).mul(step(0.25, moving)));
        });
      }

      // The middle: the live bars, and round them the first wall's foot.
      const level = levels.element(int(sector)).toVar();
      const tip = level.mul(BARS).mul(c.u.peak.div(0.6)).min(BARS).add(CORE).toVar();
      const bar = max(max(r.sub(tip), float(CORE + 0.006).sub(r)), lie.sub(side).add(0.002)).toVar();
      const cut = cover(abs(fract(r.sub(CORE).div(0.0115)).sub(0.5)).sub(0.42).mul(0.0115), px);
      const inside = step(r, START);
      over(tones.ground, inside.mul(paper ? 0.35 : 0.62).mul(flood.oneMinus()));
      if (!paper) colour.addAssign(tones.hot.mul(bar.max(0).div(0.014).negate().exp()).mul(0.4).mul(level).mul(inside));
      over(mix(tones.hot, tones.main, step(tip.sub(0.0115), r)), cover(bar, px).mul(cut));
      over(tones.main, rim(r.sub(START - 0.003), 0.0028, px));
      const hub = r.sub(CORE).toVar();
      over(tones.main, cover(hub, px));
      over(tones.ground, rim(hub.add(0.005), 0.0016, px));

      over(tones.main, words.z);
      over(tones.ground, words.y);
      return colour;
    })()));

    const figures = createFigures(c, page, 160, {
      order: 5, tones, faces: { tight: { face: 'tight', cap: 120, glyphs: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' }, tiny: { face: 'tiny', cap: 40 } },
    });
    group.add(figures.mesh);

    let dropped = false;
    let walked = 0; // how far round the watchman is
    let lamp = 0;
    return [{
      object: group,
      frame: ({ dt }, ridge) => {
        const aspect = c.resolution.value.x / Math.max(c.resolution.value.y, 1);
        const k = Math.min(1, aspect / WIDE);
        size.value = k;
        page.frame();
        still.frame();
        ears.update(ridge, dt);
        const quiet = c.signals.silence.value > 0.5;
        const fell = c.signals.drop.value > 0.6;
        const state = plan.update({ dt, heard: ears.now, drop: fell && !dropped, speed: Math.max(0.15, c.u.speed.value / 60), reach: Math.hypot(aspect, 1) / 2 / k });
        dropped = fell;
        flood.value = state.flood;
        walked = (walked + dt / ROUND) % 1;
        lamp += ((quiet ? 1 : 0) - lamp) * (1 - Math.exp(-dt / 0.8));
        for (let i = 0; i < SECTORS; i++) {
          const by = Math.exp(-(((walked * (SECTORS + 4) - 2 - i) / 1.1) ** 2)) * lamp * 0.14;
          lights.array[i] = state.light[i] * (1 - REST) + REST + by;
          levels.array[i] = ears.now[i];
        }
        for (let i = 0; i < SECTORS * RINGS; i++) { data[i * 2] = state.shut[i]; data[i * 2 + 1] = state.heat[i]; }
        doors.needsUpdate = true;

        figures.begin(k);
        const thrown = state.drop !== null && state.drop >= DROP.over + DROP.stays;
        const word = thrown ? 'ALL CLEAR' : state.drop !== null ? 'STAND BACK' : quiet ? 'ALL OPEN' : null;
        figures.text(String(state.count).padStart(3, '0'), { x: 0, y: -0.016, size: 0.056, face: 'tight', align: 'center', tone: 4 });
        if (word) figures.text(word, { x: 0, y: -0.037, size: 0.0105, face: 'tiny', align: 'center', tone: 4 });
        for (let i = 0; i < SECTORS; i++) for (const way of [-1, 1]) {
          const turn = ((i + 0.5) / SECTORS) * Math.PI;
          const far = START - 0.02;
          figures.text(NAMES[i], { x: way * Math.sin(turn) * far, y: -Math.cos(turn) * far - 0.0042, size: 0.0085, face: 'tiny', align: 'center', tone: 3 });
        }
        figures.end();
      },
      dispose: () => { page.dispose(); ears.dispose(); still.dispose(); figures.dispose(); doors.dispose(); },
    }];
  },
};
