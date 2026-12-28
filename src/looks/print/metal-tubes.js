// Chrome tubes swept along curves, each as thick at every point as its own band of the sound
// was when that point's bit of sound set out from the root: a loud moment is a bulge that
// stands at the root at once and then runs down the tube. For the `tendrils` shape.
//
// The curves are laid out in ordinary code once a frame (they sway) into a texture, a tube to
// three rows: where its middle is and how thick, which way is across and how fast it swells,
// which way is along and how far. The rings round it are set out from that in the vertex
// shader, along with what is turned into the metal: the ribs of a hose, the necks between
// joints, the cuffs clamped round it. A pixel's normal is worked out from the same sums, so it
// is exact however far apart the rings are.
import {
  BufferGeometry, CatmullRomCurve3, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, FrontSide, LessDepth, Mesh, MeshBasicNodeMaterial, NearestFilter, NodeMaterial,
  RGBAFormat, Vector3,
} from 'three/webgpu';
import {
  Fn, abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, cross, dot, float, floor, fract, int, ivec2, length, max, min, mix, normalize, select,
  sign, sin, smoothstep, sqrt, step, texture, textureLoad, uniform, uniformArray, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';

// The most sections a tube is laid out in, and how long one is, in units.
const MOST = 220;
const SECTION = 0.075;
// How many units from the root always show the live sound whole, and how many units a row of
// the past is worth at the spacing setting's usual value.
export const LIVE = 1.5;
const ROW = 0.14;
const USUAL_SPACING = 0.38;
// Rows either side of a point that are run together, so that a bulge is round: how many are
// read, and how quickly they count for less.
const TAPS = 4;
const SOFTENS = 1.5;
// A tube is this share of its own thickness in silence, and swells by up to so much more at
// the peak setting's usual value.
const THIN = 0.66;
const SWELLS = 1.75;
const USUAL_PEAK = 0.6;
// What may be turned into a tube.
const PLAIN = 0;
export const HOSE = 1;
export const JOINT = 2;
// A joint's neck and the bevel beside it, as shares of the length from joint to joint.
const NECK = 0.045;
const BEVEL = 0.06;
// A cuff: half its length and its bevel, in units, how far it stands out as a share of the
// tube, and half the width of the lit seam round its middle.
const CUFF = 0.12;
const CUFF_BEVEL = 0.035;
const CUFF_OUT = 0.34;
const SEAM = 0.016;
// A drop sends a ring down every tube: how long after it (seconds), how fast (units a
// second), how long it is and how far it swells them.
const RING_AFTER = 0.14;
const RING_SPEED = 13;
const RING_LONG = 0.5;
const RING_SWELLS = 1.5;
// Tubes that only shoot out on a drop: how fast, how long they stay, how fast they go back
// in, and over how many units they come to a point.
const SHOOTS = 26;
const STAYS = 1.15;
const DRAWS_IN = 14;
const POINTED = 1.6;
// Where the plane the shadows fall on lies, and how far they are thrown over it, in units.
const SHADOW_Z = -11;
const THROWN = [0.75, -1.5];

// `tubes`, each:
//   points          where it goes, from the root
//   thick           [at the root, at the end], in units
//   band            its band; `twin: { band, at }` has it be `band` of its twin up to `at`
//   sways           how far its end sways, in units; none before `still` units along
//   round           corners to a ring
//   sort, from, to, pitch, depth    what is turned into it between two places along it
//   cuffs           up to two places along it with a cuff
//   tip             the share of it that comes to a point
//   shoots          only there after a drop, so many seconds after the others
//   ahead           how many units of travel lie behind its root
//
// `prints` are decals stuck round the great ones: `{ tube, s, long, round, rect }`, on tube
// number `tube` from `s` along for `long` units, over `round` of a turn (radians) where it
// faces the eye, `rect` being where it is in `sheet`. It reads away from the root, or towards
// it if `turned`. They stretch with the metal.
export function createTubes(c, tubes, { ears, metal, blurred = false, prints = [], sheet = null, ink = null }) {
  const count = tubes.length;
  const data = new Float32Array(MOST * count * 3 * 4);
  const held = new DataTexture(data, MOST, count * 3, RGBAFormat, FloatType);
  held.minFilter = held.magFilter = NearestFilter;
  held.needsUpdate = true;
  const row = uniform(ROW);

  const laid = tubes.map((tube, i) => {
    const path = pathOf(tube.points, tube.fine ? SECTION * 3 : SECTION);
    const beside = tube.points.at(-1).clone().sub(tube.points[0]).cross(new Vector3(0, 0, 1)).normalize();
    return { ahead: 0, still: 0, sways: 0.3, tip: 0, cuffs: [], sort: PLAIN, from: 0, to: 0, pitch: 1, depth: 0, seed: (tube.seed ?? i) * 2.39, ...tube, i, ...path, beside };
  });

  const geometry = ringsOf(laid);
  const vAt = varyingProperty('vec4', 'vTubeAt');
  const vOut = varyingProperty('vec4', 'vTubeOut');
  const vAlong = varyingProperty('vec4', 'vTubeAlong');
  const vForm = varyingProperty('vec4', 'vTubeForm');
  const vMore = varyingProperty('vec4', 'vTubeMore');
  const vThick = varyingProperty('float', 'vTubeThick');
  const vRound = varyingProperty('vec2', 'vTubeRound');
  // For each print, the angle at which its tube faces the eye.
  const faces = uniformArray(prints.length ? prints.map(() => 0) : [0], 'float');

  // What is turned into the metal `s` along: how much thicker it is there, how fast that
  // changes, and how deep in a groove it is.
  const turned = Fn(([s, form, more]) => {
    const within = smoothstep(form.x, form.x.add(0.12), s).mul(smoothstep(form.y.sub(0.12), form.y, s).oneMinus());
    const depth = form.w.mul(within).toVar();
    const place = fract(s.div(form.z)).toVar();
    // A hose's ribs are round, with a sharp line between each and the next.
    const x = place.mul(2).sub(1);
    const y = sqrt(max(float(1).sub(x.mul(x).mul(0.95)), 0.05)).toVar();
    const hose = vec3(depth.mul(y.oneMinus()).oneMinus(), depth.mul(x).mul(-1.9).div(y).div(form.z), smoothstep(0.24, 0.5, y).oneMinus().mul(within));
    // A joint: a straight neck with a round shoulder on either side.
    const e = min(place, place.oneMinus());
    const q = clamp(e.sub(NECK).div(BEVEL), 0, 1).oneMinus().toVar();
    const joint = vec3(depth.mul(q).mul(q).oneMinus(), select(q.lessThan(0.999), depth.mul(q).mul(2 / BEVEL).div(form.z), float(0)).mul(sign(float(0.5).sub(place))), step(e, NECK).mul(within));
    const out = select(more.x.lessThan(0.5), vec3(1, 0, 0), select(more.x.lessThan(1.5), hose, joint)).toVar();
    for (const at of [more.z, more.w]) {
      const off = s.sub(at).toVar();
      const h = clamp(float(CUFF + CUFF_BEVEL).sub(abs(off)).div(CUFF_BEVEL), 0, 1).toVar();
      const seam = step(abs(off), SEAM);
      out.x.addAssign(h.mul(CUFF_OUT).sub(seam.mul(0.12)));
      out.y.addAssign(select(h.greaterThan(0.001).and(h.lessThan(0.999)), sign(off).mul(-CUFF_OUT / CUFF_BEVEL * 0.55), float(0)));
      out.z.assign(max(out.z, seam));
    }
    return out;
  });

  const mark = attribute('position', 'vec3');
  const placed = () => {
    const from = floor(mark.x);
    const part = mark.x.sub(from);
    const which = int(mark.y.add(0.5)).mul(3);
    const read = (k) => mix(textureLoad(held, ivec2(int(from), which.add(k))), textureLoad(held, ivec2(int(from).add(1).min(MOST - 1), which.add(k))), part);
    const middle = read(0).toVar();
    const across = read(1).toVar();
    const along = read(2).toVar();
    const way = normalize(along.xyz).toVar();
    const side = normalize(across.xyz.sub(way.mul(dot(across.xyz, way)))).toVar();
    const out = side.mul(cos(mark.z)).add(cross(way, side).mul(sin(mark.z))).toVar();
    const form = attribute('form', 'vec4');
    const more = attribute('more', 'vec4');
    const cutIn = turned(along.w, form, more);
    // Never thinner than a pixel: from there down it fades instead. None at all where the
    // tube is not there.
    const pixel = length(middle.xyz.sub(cameraPosition)).mul(2).div(cameraProjectionMatrix.element(1).y.mul(c.resolution.y)).mul(c.pixelRatio);
    const thick = select(middle.w.lessThan(0.002), float(0), max(middle.w, pixel.mul(0.7))).toVar();
    const p = middle.xyz.add(out.mul(thick.mul(cutIn.x))).toVar();
    return { p, out, way, form, more, middle, across, along, thick };
  };

  const material = new MeshBasicNodeMaterial({ side: blurred ? FrontSide : DoubleSide, fog: false, transparent: blurred, depthWrite: !blurred, depthTest: !blurred });
  material.positionNode = Fn(() => {
    const t = placed();
    vOut.assign(vec4(t.out, clamp(t.middle.w.div(max(t.thick, 1e-4)), 0, 1)));
    vAlong.assign(vec4(t.way, t.across.w));
    vForm.assign(t.form);
    vMore.assign(t.more);
    vThick.assign(t.middle.w);
    vRound.assign(vec2(mark.z, mark.y));
    vAt.assign(vec4(t.p, t.along.w));
    return t.p;
  })();
  const seen = () => {
    const s = vAt.w.toVar();
    const cutIn = turned(s, vForm, vMore).toVar();
    const slope = vAlong.w.mul(cutIn.x).add(vThick.mul(cutIn.y));
    const n = normalize(normalize(vOut.xyz).sub(normalize(vAlong.xyz).mul(clamp(slope, -3, 3)))).toVar();
    const back = max(s.sub(LIVE), 0).div(row);
    return { p: vAt.xyz, n, s, back, band: vMore.y, groove: cutIn.z, share: vOut.w };
  };
  if (blurred) {
    // Out of focus: what it mirrors runs together, and its edges have no line.
    material.fragmentNode = Fn(() => {
      const t = seen();
      const facing = dot(t.n, normalize(cameraPosition.sub(t.p)));
      return vec4(metal({ ...t, rough: float(0.55) }), smoothstep(0.02, 0.62, facing).mul(0.96));
    })();
  } else {
    material.colorNode = Fn(() => {
      const t = seen();
      const out = metal(t).toVar();
      // Paint lies flat on the metal: it takes the softbox's light but mirrors little.
      const day = max(dot(t.n, normalize(vec3(-0.4, 0.75, 0.55))), 0).mul(0.85).add(0.2);
      prints.forEach(({ tube, s, long, round, turned: over, rect: [u0, v0, u1, v1] }, i) => {
        const x = over ? float(s + long).sub(t.s).div(long) : t.s.sub(s).div(long);
        const turn = fract(vRound.x.sub(faces.element(i)).div(Math.PI * 2).add(0.5)).sub(0.5).mul(Math.PI * 2);
        const y = over ? turn.div(round).add(0.5) : float(0.5).sub(turn.div(round));
        const on = step(0, x).mul(step(x, 1)).mul(step(0, y)).mul(step(y, 1)).mul(step(abs(vRound.y.sub(tube)), 0.5));
        const cover = texture(sheet, vec2(mix(float(u0), float(u1), x), mix(float(v0), float(v1), y))).a.mul(on);
        out.assign(mix(out, ink.mul(day), cover.mul(0.92)));
      });
      return out;
    })();
  }
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;

  // Its shadow, thrown flat on what is behind: laid all at one depth, so that where two
  // tubes' shadows cross it is no darker.
  const shadow = new NodeMaterial();
  Object.assign(shadow, { side: DoubleSide, transparent: true, fog: false, lights: false, depthFunc: LessDepth });
  shadow.vertexNode = Fn(() => {
    const { p } = placed();
    const way = p.sub(cameraPosition);
    const onto = cameraPosition.add(way.mul(float(SHADOW_Z).sub(cameraPosition.z).div(way.z)));
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(onto.x.add(THROWN[0]), onto.y.add(THROWN[1]), SHADOW_Z, 1));
  })();
  shadow.fragmentNode = vec4(c.background.mul(mix(0.1, 0.55, c.light)), mix(float(0.5), float(0.32), c.light));
  const cast = new Mesh(geometry, shadow);
  cast.frustumCulled = false;

  const at = new Vector3();
  const before = new Vector3();
  const along = new Vector3();
  const side = new Vector3();
  const thickness = new Float32Array(MOST);
  const { keeps } = ears;
  const soft = new Float32Array(ears.bands * keeps);
  const weights = Array.from({ length: TAPS * 2 + 1 }, (_, k) => Math.exp(-0.5 * ((k - TAPS) / SOFTENS) ** 2));
  const sum = weights.reduce((a, b) => a + b);

  // The past of every band, softened. What is heard now is shown whole; only what has set out
  // is softened.
  function soften() {
    for (let b = 0; b < ears.bands; b++) for (let m = 0; m < keeps; m++) {
      let level = 0;
      for (let k = -TAPS; k <= TAPS; k++) level += weights[k + TAPS] * ears.was(b, Math.max(0, Math.min(m + k, keeps - 2)));
      const eased = Math.min(1, m / TAPS);
      soft[b * keeps + m] = ears.was(b, m) * (1 - eased) + (level / sum) * eased;
    }
  }
  // The same between rows, with no corner in it, which would show as a crease in the metal.
  function heard(b, back) {
    const m = Math.max(0, Math.min(Math.round(back), keeps - 2));
    const t = Math.max(-0.5, Math.min(back - m, 0.5));
    const from = b * keeps + m;
    return 0.5 * (0.5 - t) ** 2 * soft[m ? from - 1 : from] + (0.75 - t * t) * soft[from] + 0.5 * (0.5 + t) ** 2 * soft[from + 1];
  }

  // `dropped` is how many seconds ago the last drop was, `shown` how many rows of the past
  // are to be seen, `narrow` how much closer together everything stands in a narrow picture, `eye` how far off
  // the eye is.
  function frame({ seconds, dropped, shown, narrow, eye = 8.66 }) {
    row.value = ROW * (c.u.spacing.value / USUAL_SPACING);
    const swells = SWELLS * (c.u.peak.value / USUAL_PEAK);
    const ring = (dropped - RING_AFTER) * RING_SPEED;
    soften();
    for (const { i, points, long, steps, beside, seed, band, twin, thick, sways, still, tip, shoots, ahead } of laid) {
      const length = long / (steps - 1);
      const since = dropped - (shoots ?? 0);
      const grown = shoots === undefined ? Infinity : since < 0 ? 0 : Math.min(since * SHOOTS, Math.max(0, long + POINTED - Math.max(0, since - STAYS) * DRAWS_IN));
      for (let j = 0; j < steps; j++) {
        const s = j * length;
        const t = j / (steps - 1);
        const back = (s + ahead - LIVE) / row.value;
        let level = heard(band, back);
        if (twin && s < twin.at + 0.9) {
          const own = Math.max(0, (s - twin.at) / 0.9);
          level = level * own + heard(twin.band, back) * (1 - own);
        }
        level *= Math.min(1, Math.max(0, (shown - back) / (shown * 0.25)));
        const pulse = Math.abs(s - ring) < RING_LONG * 3 ? RING_SWELLS * Math.exp(-(((s - ring) / RING_LONG) ** 2)) : 0;
        const from = 1 - tip;
        let ends = t > from ? Math.sqrt(Math.max(0, 1 - ((t - from) / tip) ** 2)) * (1 - 0.6 * ((t - from) / tip)) : 1;
        if (s > grown - POINTED) ends *= Math.max(0, (grown - s) / POINTED);
        thickness[j] = (thick[0] + (thick[1] - thick[0]) * t) * (THIN + swells * Math.max(level, 0) ** 1.5 + pulse) * ends;
      }
      const rows = [0, 1, 2].map((k) => (i * 3 + k) * MOST * 4);
      side.set(0, 0, 0);
      const wave = (j) => {
        const t = j / (steps - 1);
        const free = Math.min(1, Math.max(0, (j * length - still) / 3));
        return sways * t * free * (Math.sin(seconds * 0.31 + seed - t * 3.1) * 0.7 + Math.sin(seconds * 0.53 + seed * 1.7 - t * 6.3) * 0.3);
      };
      const place = (out, j) => {
        out.copy(points[j]).addScaledVector(beside, wave(j));
        out.x *= narrow;
        return out;
      };
      for (let j = 0; j < steps; j++) {
        const [a, b] = [Math.max(0, j - 1), Math.min(steps - 1, j + 1)];
        place(at, j);
        place(along, b).sub(place(before, a)).normalize();
        if (j === 0) side.set(Math.abs(along.z) < 0.8 ? 0 : 1, 0, Math.abs(along.z) < 0.8 ? 1 : 0);
        side.addScaledVector(along, -side.dot(along)).normalize();
        const k = j * 4;
        data.set([at.x, at.y, at.z, thickness[j]], rows[0] + k);
        data.set([side.x, side.y, side.z, (thickness[b] - thickness[a]) / ((b - a) * length)], rows[1] + k);
        data.set([along.x, along.y, along.z, j * length], rows[2] + k);
      }
    }
    prints.forEach(({ tube, s, long }, i) => {
      const { steps } = laid[tube];
      const k = (tube * 3 * MOST + Math.min(steps - 1, Math.round(((s + long / 2) / laid[tube].long) * (steps - 1)))) * 4;
      at.set(-data[k], -data[k + 1], eye - data[k + 2]);
      side.fromArray(data, k + MOST * 4);
      along.fromArray(data, k + MOST * 8);
      faces.array[i] = Math.atan2(at.dot(before.crossVectors(along, side)), at.dot(side));
    });
    held.needsUpdate = true;
  }

  // Where tube `i` is `s` units along, into `out`; gives back how thick it is there.
  function whereIs(i, s, out) {
    const { long, steps } = laid[i];
    const j = Math.min(steps - 1, Math.max(0, Math.round((s / long) * (steps - 1))));
    const k = (i * 3 * MOST + j) * 4;
    out.set(data[k], data[k + 1], data[k + 2]);
    return data[k + 3];
  }

  return {
    mesh, cast, frame, whereIs,
    // Units along a tube for each row of the past.
    row: () => row.value,
    dispose: () => { held.dispose(); geometry.dispose(); material.dispose(); shadow.dispose(); },
  };
}

// The way through some places, in even sections of about `section` units.
function pathOf(places, section) {
  const curve = new CatmullRomCurve3(places, false, 'centripetal');
  curve.arcLengthDivisions = Math.max(300, places.length * 12);
  const long = curve.getLength();
  const steps = Math.min(MOST, Math.max(24, Math.ceil(long / section)));
  return { points: curve.getSpacedPoints(steps - 1), long, steps };
}

// The rings of every tube in one mesh: a point is the section it lies at (a share of the way
// between two counts), its tube's number and its angle. Rings stand closer where something is
// turned into the metal.
function ringsOf(laid) {
  const position = [];
  const forms = [];
  const mores = [];
  const index = [];
  for (const { i, long, steps, round, sort, from, to, pitch, depth, cuffs, band } of laid) {
    const at = new Set();
    for (let j = 0; j < steps; j++) at.add((j / (steps - 1)) * long);
    if (sort !== PLAIN) {
      const within = sort === HOSE ? [0, 0.04, 0.12, 0.25, 0.5, 0.75, 0.88, 0.96] : [0, NECK * 0.98, NECK, NECK + BEVEL * 0.25, NECK + BEVEL * 0.6, NECK + BEVEL, 0.3, 0.5, 0.7, 1 - NECK - BEVEL, 1 - NECK - BEVEL * 0.6, 1 - NECK - BEVEL * 0.25, 1 - NECK, 1 - NECK * 0.98];
      for (let k = Math.floor(from / pitch); k * pitch < to; k++) for (const w of within) at.add((k + w) * pitch);
    }
    for (const cuff of cuffs) for (const w of [CUFF + CUFF_BEVEL, CUFF + CUFF_BEVEL / 2, CUFF, SEAM * 1.05, SEAM * 0.95]) at.add(cuff - w).add(cuff + w);
    const rings = [...at].filter((s) => s >= 0 && s <= long).sort((a, b) => a - b);
    const first = position.length / 3;
    for (const s of rings) for (let k = 0; k <= round; k++) {
      position.push((s / long) * (steps - 1), i, (k / round) * Math.PI * 2);
      forms.push(from, to, pitch, depth);
      mores.push(sort, band, cuffs[0] ?? -9, cuffs[1] ?? -9);
    }
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < round; k++) {
      const a = first + j * (round + 1) + k;
      const b = a + round + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('form', new Float32BufferAttribute(forms, 4));
  geometry.setAttribute('more', new Float32BufferAttribute(mores, 4));
  geometry.setIndex(index);
  return geometry;
}
