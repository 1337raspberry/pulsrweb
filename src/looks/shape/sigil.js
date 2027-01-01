// An emblem of polished chrome hanging in the air, mirrored left and right: long thorns and
// blades sweeping out of a machined core, each a stretch of the spectrum, the bass the great
// blades and the treble the barbs on them. A thorn stands out to its full length on the
// frame its stretch is heard, and draws back as it fades. What was just heard hangs behind
// as the emblem's outline as it was, one behind another, and the core's plates part on the
// beat over the lamp inside. It is the `sigil` preset's own shape, and stands on any backdrop.
//
// The curves are in lib/sigil-curves.js, the metal in lib/sigil-metal.js and the core in
// lib/sigil-core.js. Every thorn is laid out in the vertex shader from textures of its curve,
// and how the metal faces is worked out exactly at each pixel, since chrome shows any error.
import { BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, FloatType, InstancedMesh, LinearFilter, Mesh, MeshBasicNodeMaterial, NearestFilter, NodeMaterial, OrthographicCamera, PlaneGeometry, RGBAFormat, RedFormat, RenderTarget, Scene, Group } from 'three/webgpu';
import {
  Fn, If, abs, attribute, clamp, cos, cross, dot, exp, float, floor, fwidth, instanceIndex, int, ivec2, length, max, min, mix, modelWorldMatrix, normalWorld, normalize, positionGeometry, positionWorld,
  screenUV, select, sign, sin, smoothstep, texture, textureLoad, uniform, varying, varyingProperty, vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from '../lib/backdrop-kit.js';
import { gaussianBlur } from '../lib/blur.js';
import { BRUSHED, LAMP, RUBBER, coreGeometry } from '../lib/sigil-core.js';
import { DRAWS, KIND_TEXELS, SAMPLES, THORNS, curveOf, heardIn, kindTexels, pathTexels } from '../lib/sigil-curves.js';
import { createMarks } from '../lib/sigil-marks.js';
import { LAMPS, chromeOf } from '../lib/sigil-metal.js';

const COUNT = THORNS.length;
// The most outlines hung behind the emblem, and how many of the ridge's rows go to one.
const ECHOES = 15;
const ROWS_EACH = 4;
// How far apart they hang, in units of the spacing setting, and how much larger each is than
// the one before: not enough to make up for the distance, so that they close in as they go back.
const APART = 1.7;
const OPENING = 0.03;
// How much of the way out the height setting's own value (its preset's) takes the loudest.
const FULL_AT = 0.6;
// A stretch's recent loudest is forgotten over this many seconds, and never taken as less
// than LEAST (in the ridge's levels), so near silence does not stand the thorns out.
const FORGET = 5;
const LEAST = 0.12;
// How far the core's halves part on a beat, in units, and how soon they close, in seconds.
const PARTS = 0.2;
const CLOSES = 0.16;
// The narrowest picture, as its width over its height, that has room for the whole emblem, and
// the smallest the emblem is made to fit a narrower one, as a share of its size.
const WHOLE_FROM = 1.35;
const SMALLEST = 0.45;
// How much the core's plates bulge: how far a face leans for each unit from its middle.
const PROUD = 0.36;
// A blade's mesh: how many steps along it, and the points across one of its faces.
const STEPS = 84;
const ACROSS = [-1, -0.82, -0.45, 0, 0.45, 0.82, 1];
// Where a thorn stops swelling and starts to thin, how far to either side that is rounded off,
// as a share of what is left of it there.
const ROUNDED = 0.3;
// The least width a blade is drawn at, in pixels: a finer point fades out instead of thinning,
// so that it stays a line and does not break up into dots.
const FINEST = 1.5;
// An outline's steps along a thorn: so many for each unit of its length, within these.
const STEPS_A_UNIT = 13;
const FLAT_STEPS = [28, 110];
// An outline is drawn as a pen would: its line thins to nothing over this last share of a
// thorn, and over this first share of a barb, so that it grows out of the line it leaves.
// A barb is pointed at its root too, over its first POINTED, so that no blunt end shows.
// Nearer the core than FADES_IN the line is gone, and by FADED_IN, in units, it is whole.
const TAPERS = 0.3;
const LEAVES = 0.45;
const POINTED = 0.16;
const FADES_IN = 1.8;
const FADED_IN = 4.6;
// The line's width where it is heaviest, in pixels for a line width of 1, on the nearest
// outline and on the furthest.
const PEN = [1.5, 0.7];
// How dark the inside of the nearest outline is, as a share of what is behind them all.
const SHADE = 0.55;
// The emblem hangs loosely: how far it tips and turns to the side, in radians, how fast each
// of those comes and goes, in radians a second, and how far it nods on a beat and how soon.
const TURNS = [0.05, 0.085];
const TURNING = [0.26, 0.37];
const NODS = 0.035;
const NODS_IN = 0.05;
// How steep a face is at its ridge, as a share of its rise, and how it rounds off to its edge.
const CREST = 0.42;
const ROUND = 2.2;
// The line engraved down a heavy blade: how far out it runs, how wide and how steep.
const GROOVE_AT = 0.52;
const GROOVE_WIDE = 0.055;
const GROOVE_STEEP = 0.95;
// A cuff: how many ribs it has, how many steps round, and the half width of the blade its
// section is drawn for.
const CUFF_RIBS = 4;
const CUFF_ROUND = 48;
const CUFF_FOR = 0.6;
// The blurred picture of the emblem behind it: how tall it is drawn, in pixels, the blur's
// spread there, how much larger than the emblem it is, and how strongly it shows.
const GHOST_TALL = 200;
const GHOST_BLUR = 4;
const GHOST_SCALE = 1.6;
const GHOST = 0.38;
// How soon it follows the sound, in seconds.
const GHOST_FOLLOWS = 0.3;

const numbers = (data, width, height, format = RGBAFormat) => {
  const made = new DataTexture(data, width, height, format, FloatType);
  made.minFilter = NearestFilter;
  made.magFilter = NearestFilter;
  made.generateMipmaps = false;
  made.needsUpdate = true;
  return made;
};

// Every thorn on both sides as one mesh: `at` is the thorn's number, how far along it, how
// far across and which side of the emblem; `face` 1 for its front and -1 for its back.
// `stepsOf(i)` is how many steps thorn `i` has along it.
function thornsGeometry(stepsOf, across, faces) {
  const at = [];
  const face = [];
  const index = [];
  for (let i = 0; i < COUNT; i++) {
    const middle = !THORNS[i].on && THORNS[i].points.every(([x]) => x === 0);
    const steps = stepsOf(i);
    for (const side of middle ? [1] : [1, -1]) {
      for (const f of faces) {
        const first = face.length;
        for (let k = 0; k <= steps; k++) {
          const s = k / steps;
          for (const u of across) {
            at.push(i, s, u, side);
            face.push(f);
          }
        }
        const n = across.length;
        for (let k = 0; k < steps; k++) {
          for (let j = 0; j < n - 1; j++) {
            const a = first + k * n + j;
            index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
          }
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(face.length * 3), 3));
  geometry.setAttribute('at', new Float32BufferAttribute(at, 4));
  geometry.setAttribute('face', new Float32BufferAttribute(face, 1));
  geometry.setIndex(index);
  return geometry;
}

// Every cuff on both sides as one mesh: `at` as above, with the angle round it for how far
// across, and `form` how far along the blade from its middle and out from the blade it is,
// and how much it faces outwards and along.
function cuffsGeometry() {
  // Half its section, in units for a blade as wide as CUFF_FOR: a lip, ribs and a lip.
  const line = [[-0.3, 0], [-0.3, 0.09], [-0.22, 0.11], [-0.2, 0.03]];
  for (let k = 0; k < CUFF_RIBS; k++) {
    const x = -0.17 + k * (0.34 / CUFF_RIBS);
    line.push([x, 0.03], [x + 0.02, 0.085], [x + 0.05, 0.085], [x + 0.065, 0.03]);
  }
  line.push([0.2, 0.03], [0.22, 0.11], [0.3, 0.09], [0.3, 0]);
  const at = [];
  const form = [];
  const index = [];
  THORNS.forEach((t, i) => {
    const size = 0.36 + (0.42 * t.wide) / CUFF_FOR;
    const middle = !t.on && t.points.every(([x]) => x === 0);
    for (const s of t.cuffs) {
      for (const side of middle ? [1] : [1, -1]) {
        for (let k = 0; k + 1 < line.length; k++) {
          const [[x0, r0], [x1, r1]] = [line[k], line[k + 1]];
          const far = Math.hypot(x1 - x0, r1 - r0);
          const first = at.length / 4;
          for (let j = 0; j <= CUFF_ROUND; j++) {
            for (const [x, r] of [line[k], line[k + 1]]) {
              at.push(i, s, (j / CUFF_ROUND) * Math.PI * 2, side);
              form.push(x * size, r * size, (x1 - x0) / far, -(r1 - r0) / far);
            }
          }
          for (let j = 0; j < CUFF_ROUND; j++) {
            const a = first + j * 2;
            index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array((at.length / 4) * 3), 3));
  geometry.setAttribute('at', new Float32BufferAttribute(at, 4));
  geometry.setAttribute('form', new Float32BufferAttribute(form, 4));
  geometry.setIndex(index);
  return geometry;
}

export default {
  name: 'sigil',
  // The ridge and its line are not drawn: the emblem stands in for them.
  ridge: false,
  layout: { sleeve: false, azimuth: 9, tilt: 5, framing: 13.9, target: [0, -0.15, 0], orbit: { azimuth: [-60, 60], polar: [45, 125] } },
  // It fills an upright screen as it is.
  stays: true,
  // The rows are laid out as the plain ridge's are, though nothing of them shows.
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    const { u, light, stops } = c;
    const paths = numbers(pathTexels(), SAMPLES, COUNT * 2);
    const kinds = numbers(kindTexels(), KIND_TEXELS, COUNT);
    // How loud each thorn's stretch is: the first row now, one for each outline behind, and the
    // last as the ghost has it, which follows more slowly than the metal, as a far thing would.
    const heardData = new Float32Array(COUNT * (ECHOES + 2));
    const heard = numbers(heardData, COUNT, ECHOES + 2, RedFormat);
    const lampData = new Float32Array(LAMPS);
    const lamps = numbers(lampData, LAMPS, 1, RedFormat);
    const open = uniform(0);
    const phase = uniform(0);
    const shown = uniform(ECHOES);
    const reachOut = u.peak.div(FULL_AT);
    const reach = () => u.peak.value / FULL_AT;

    // ---- where a thorn is ----------------------------------------------------------------

    const kindOf = (i) => [0, 1, 2, 3].map((k) => textureLoad(kinds, ivec2(k, i)).toVar());
    // The curve of thorn `i` at `t`, 0 to 1 along it: through its points, along their directions.
    const curveAt = (i, t) => {
      const x = clamp(t, 0, 1).mul(SAMPLES - 1);
      const a = floor(x).min(SAMPLES - 2).toVar();
      const f = x.sub(a).toVar();
      const read = (o, row) => textureLoad(paths, ivec2(int(a).add(o), i.mul(2).add(row))).toVar();
      const [p0, p1, d0, d1] = [read(0, 0), read(1, 0), read(0, 1), read(1, 1)];
      const gap = d0.w.div(SAMPLES - 1);
      const f2 = f.mul(f).toVar();
      const f3 = f2.mul(f).toVar();
      const at = p0.xyz.mul(f3.mul(2).sub(f2.mul(3)).add(1)).add(p1.xyz.mul(f2.mul(3).sub(f3.mul(2))))
        .add(d0.xyz.mul(gap).mul(f3.sub(f2.mul(2)).add(f))).add(d1.xyz.mul(gap).mul(f3.sub(f2))).toVar();
      const along = p1.xyz.sub(p0.xyz).mul(f.sub(f2).mul(6)).div(gap)
        .add(d0.xyz.mul(f2.mul(3).sub(f.mul(4)).add(1))).add(d1.xyz.mul(f2.mul(3).sub(f.mul(2))));
      return { at, along: normalize(along).toVar(), bend: mix(p0.w, p1.w, f), long: d0.w };
    };
    const loudAt = (i, row) => textureLoad(heard, ivec2(i, row)).x.mul(reachOut).min(1.12);
    const outOf = (rest, loud) => mix(rest, 1, loud).min(1);
    const drawnTo = (s, out) => s.sub(float(1).sub(out).mul(s.pow(DRAWS)));
    // How wide a thorn is at `s` of the way along what stands out of it, as a share of its widest.
    const profile = (s, swell, root, point) => {
      const grown = smoothstep(0, swell, s).mul(float(1).sub(root)).add(root);
      // No more than 1, and rounded off where it gets there, or the edge would have a corner.
      const left = max(float(1).sub(s), 0).div(float(1).sub(swell)).toVar();
      const corner = max(float(ROUNDED).sub(abs(left.sub(1))), 0).div(ROUNDED);
      const thinned = left.min(1).sub(corner.mul(corner).mul(ROUNDED / 4));
      return grown.mul(thinned.pow(point));
    };

    // Thorn `i` at `s` along what stands out of it, by what row `row` of the levels heard:
    // its middle, the way it runs, how it bends, its half width and half thickness there and
    // how fast each changes along it, and its numbers.
    const thornAt = (i, s, row) => {
      const [k0, k1, k2, k3] = kindOf(i);
      const loud = loudAt(i, row).toVar();
      const out = outOf(k2.x, loud).toVar();
      const own = curveAt(i, drawnTo(s, out));
      // How fast it goes along its curve there, against how fast `s` does.
      const goes = max(float(1).sub(float(1).sub(out).mul(DRAWS).mul(s.pow(DRAWS - 1))), 0.05).toVar();
      const at = own.at;
      const along = own.along;
      at.z.addAssign(k2.y.mul(loud).mul(s.mul(s)));
      along.z.addAssign(k2.y.mul(loud).mul(s).mul(2).div(own.long.mul(goes)));
      const parent = int(k1.y);
      If(k1.y.greaterThanEqual(0), () => {
        // A barb: carried to where its root is on its parent, and turned to run with it.
        const p2 = textureLoad(kinds, ivec2(2, parent)).toVar();
        const theirs = loudAt(parent, row).toVar();
        const on = curveAt(parent, drawnTo(k1.z, outOf(p2.x, theirs)));
        const way = normalize(on.along.xy).toVar();
        const turned = (v) => vec3(v.x.mul(way.x).sub(v.y.mul(way.y)), v.x.mul(way.y).add(v.y.mul(way.x)), v.z);
        const raised = p2.y.mul(theirs).mul(k1.z.mul(k1.z));
        at.assign(on.at.add(turned(at)).add(vec3(0, 0, raised)));
        along.assign(turned(along));
      });
      along.assign(normalize(along));
      // Drawn in, a thorn is a little slighter too.
      const size = k0.x.mul(mix(0.78, 1, out));
      const wideAt = (x) => profile(x, k0.z, k0.w, k1.x).mul(size);
      const wide = wideAt(s).toVar();
      const e = 0.004;
      const thins = wideAt(s.add(e)).sub(wideAt(s.sub(e).max(0))).div(e * 2).div(own.long.mul(goes)).toVar();
      return { at, along, barb: k1.y.greaterThanEqual(0), bend: own.bend, wide, thins, thick: k0.y, loud, out, twist: k1.w, k2, k3, long: own.long };
    };

    const marks = attribute('at', 'vec4');
    const which = int(marks.x.add(0.5));
    // The halves part on the beat, and what is plugged into each goes with it.
    const parted = (side, middle) => side.mul(open).mul(PARTS).mul(float(1).sub(middle));

    // ---- the metal -----------------------------------------------------------------------

    // From the emblem's own space to the world, in which it hangs turned, and how large a pixel
    // is at the world point `p`, in units.
    const placed = (p) => modelWorldMatrix.mul(vec4(p, 1)).xyz;
    const faced = (n) => normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz);
    const pixelAt = (p) => length(c.camera.position.sub(p)).mul(2).mul(c.camera.projectionInverse.element(int(1)).y).div(c.resolution.y).mul(c.pixelRatio);

    const { metal, tinged, ember } = chromeOf(c, { lamps, open });
    const group = new Group();
    const made = [];
    const put = (geometry, material, order = 0) => {
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      group.add(mesh);
      made.push(geometry, material);
      return mesh;
    };

    const blades = new MeshBasicNodeMaterial({ side: DoubleSide });
    // What a pixel needs to work out how the metal faces there.
    const vMiddle = varyingProperty('vec4', 'vMiddle');
    const vAlong = varyingProperty('vec4', 'vAlong');
    const vAcross = varyingProperty('vec4', 'vAcross');
    const vForm = varyingProperty('vec4', 'vForm');
    const vKind = varyingProperty('vec4', 'vKind');
    // How much of the width it is drawn at a blade truly has.
    const vSolid = varyingProperty('float', 'vSolid');
    blades.positionNode = Fn(() => {
      const t = thornAt(which, marks.y, int(0));
      const side = marks.w;
      const ahead = normalize(vec3(0, 0, 1).sub(t.along.mul(t.along.z))).toVar();
      const beside = cross(ahead, t.along).toVar();
      const a = t.twist.mul(marks.y.sub(0.35)).toVar();
      const across = beside.mul(cos(a)).add(ahead.mul(sin(a))).toVar();
      const out = cross(t.along, across).toVar();
      const x = marks.z;
      const far = abs(x);
      const rise = float(1).sub(far.mul(CREST)).sub(far.pow(ROUND).mul(1 - CREST));
      const wide = max(t.wide, pixelAt(placed(t.at)).mul(FINEST / 2)).toVar();
      vSolid.assign(t.wide.div(wide));
      const p = t.at.add(across.mul(x).mul(wide)).add(out.mul(rise).mul(wide).mul(t.thick).mul(attribute('face', 'float'))).toVar();
      const flip = vec3(side, 1, 1);
      p.mulAssign(flip);
      p.x.addAssign(parted(side, t.k3.y));
      vMiddle.assign(vec4(p, x));
      vAlong.assign(vec4(t.along.mul(flip), marks.y));
      vAcross.assign(vec4(across.mul(flip), attribute('face', 'float')));
      vForm.assign(vec4(t.wide, t.thins, t.thick, t.bend.mul(cos(a))));
      vKind.assign(vec4(t.k2.z, t.k2.w, side, t.long.mul(t.out)));
      return p;
    })();
    blades.colorNode = Fn(() => {
      const p = vMiddle.xyz.toVar();
      const x = clamp(vMiddle.w, -1, 1).toVar();
      const along = normalize(vAlong.xyz).toVar();
      const s = vAlong.w.toVar();
      const across = normalize(vAcross.xyz.sub(along.mul(dot(vAcross.xyz, along)))).toVar();
      const face = sign(vAcross.w).toVar();
      const out = cross(along, across).mul(vKind.z).mul(face).toVar();
      const far = abs(x).toVar();
      const dx = fwidth(x).max(1e-4).toVar();
      const thick = vForm.z;
      const rise = float(1).sub(far.mul(CREST)).sub(far.pow(ROUND).mul(1 - CREST));
      // How far from the ridge down the middle, in pixels, no more than one either way.
      const way = clamp(x.div(dx), -1, 1);
      // On a blade a few pixels wide each pixel takes in a whole face or more, so there it is
      // shaded flatter and flatter, and what it mirrors stays one line along it.
      const fine = smoothstep(0.2, 0.9, dx).toVar();
      const falls = float(CREST).add(far.pow(ROUND - 1).mul(ROUND * (1 - CREST))).mul(fine.mul(0.8).oneMinus()).toVar();
      // The engraved line: down one wall and up the other, gone where it is too fine to see.
      const groove = vKind.x.mul(smoothstep(0.2, 0.5, dx.div(GROOVE_WIDE)).oneMinus()).mul(smoothstep(0.12, 0.2, s)).mul(smoothstep(0.6, 0.8, s).oneMinus()).toVar();
      const g = far.sub(GROOVE_AT).div(GROOVE_WIDE).toVar();
      const cut = exp(g.mul(g).negate()).toVar();
      const slope = falls.mul(thick).add(g.mul(cut).mul(GROOVE_STEEP).mul(groove).mul(2)).toVar();
      const leans = vForm.y.mul(thick).mul(rise.add(falls.mul(far))).div(max(float(1).sub(vForm.w.mul(x).mul(vForm.x)), 0.25));
      // How the face to one side of the ridge lies there, `to` 1 or -1.
      const lies = (to) => normalize(out.add(across.mul(slope).mul(to)).sub(along.mul(leans)));
      // Shut in towards the core, along the engraved line, and at a barb's root.
      const fromCore = length(p.xy);
      const shut = max(smoothstep(0.7, 2.5, fromCore).oneMinus().mul(0.8), max(cut.mul(groove).mul(0.55), smoothstep(0, 0.1, s).oneMinus().mul(0.6)));
      const even = lies(1);
      const film = smoothstep(0.1, 0.9, s).mul(0.5).add(0.4);
      // Both faces are worked out and each has its share of a pixel that the ridge runs
      // through, so that the ridge is a clean line however fine the blade.
      const [left, right] = [-1, 1].map((to) => metal({ p: placed(p), n: faced(lies(to)), even, shut, rough: fine.mul(0.12), film }));
      const seen = mix(left, right, clamp(x.div(dx), -0.5, 0.5).add(0.5));
      // The very ridge is a hair of worn metal, which catches light whichever way it lies.
      const worn = float(1).sub(abs(way)).toVar();
      const drawn = mix(seen, mix(tinged(0.3).mul(0.75), vec3(0.5), light).mul(shut.mul(0.8).oneMinus()), worn.mul(fine.mul(0.6).oneMinus()).mul(0.6));
      return mix(behind(), drawn, vSolid);
    })();
    put(thornsGeometry(() => STEPS, ACROSS, [1, -1]), blades);

    // The cuffs: ribbed sleeves clamped round the heavy blades, an oval a little larger than
    // the blade, going where it goes.
    const cuffs = new MeshBasicNodeMaterial({ side: DoubleSide });
    const vCuff = varyingProperty('vec4', 'vCuff');
    const vFaces = varyingProperty('vec3', 'vFaces');
    cuffs.positionNode = Fn(() => {
      const form = attribute('form', 'vec4');
      const t = thornAt(which, marks.y, int(0));
      const ahead = normalize(vec3(0, 0, 1).sub(t.along.mul(t.along.z))).toVar();
      const beside = cross(ahead, t.along).toVar();
      const a = t.twist.mul(marks.y.sub(0.35)).toVar();
      const across = beside.mul(cos(a)).add(ahead.mul(sin(a))).toVar();
      const out = cross(t.along, across).toVar();
      const wide = t.wide.mul(1.02).add(form.y);
      const thick = t.wide.mul(t.thick).mul(1.08).add(form.y);
      const [x, z] = [cos(marks.z), sin(marks.z)];
      const flip = vec3(marks.w, 1, 1);
      const p = t.at.add(across.mul(x.mul(wide))).add(out.mul(z.mul(thick))).add(t.along.mul(form.x)).mul(flip).toVar();
      p.x.addAssign(parted(marks.w, t.k3.y));
      const round = normalize(across.mul(x.div(wide)).add(out.mul(z.div(thick))));
      vFaces.assign(round.mul(form.z).add(t.along.mul(form.w)).mul(flip));
      vCuff.assign(vec4(p, form.y));
      return p;
    })();
    cuffs.colorNode = Fn(() => {
      const p = vCuff.xyz.toVar();
      // Down between the ribs it is dark.
      const low = smoothstep(0.02, 0.07, vCuff.w).oneMinus();
      return metal({ p: placed(p), n: faced(vFaces), shut: low.mul(0.7).add(smoothstep(0.6, 2.2, length(p.xy)).oneMinus().mul(0.35)), rough: float(0.05), film: float(0.15), shade: vec3(0.85) });
    })();
    put(cuffsGeometry(), cuffs);

    // ---- the core ------------------------------------------------------------------------

    const core = new MeshBasicNodeMaterial();
    const kind = attribute('made', 'vec2');
    const vMade = varying(kind.x);
    const vHalf = varying(kind.y);
    const inPlace = positionGeometry.add(vec3(parted(kind.y, float(0)), 0, 0));
    const vPlace = varying(inPlace);
    core.positionNode = inPlace;
    core.colorNode = Fn(() => {
      const p = vPlace;
      // The plates are pressed a little proud, each half of its own, so that a flat one still
      // shows the studio sliding over it.
      // They fold up to either side of the seam, so that the horizon lies across them as a V, and
      // the ones in front lie a little further back than the ones behind.
      const proud = vec3(p.x.sub(vHalf.mul(0.5)), p.y.add(0.55).sub(abs(p.x).mul(1.25)).sub(smoothstep(0.7, 0.72, p.z).mul(0.45)), 0).mul(max(normalWorld.z, 0)).mul(select(vMade.lessThan(0.5), float(PROUD), float(0)));
      const n = normalize(normalWorld.add(proud)).toVar();
      const is = (k) => abs(vMade.sub(k)).lessThan(0.5);
      const brushed = is(BRUSHED);
      const rubber = is(RUBBER);
      const off = length(p.xy).toVar();
      // The deeper in, the less light gets to it.
      const deep = smoothstep(0, 0.45, p.z).oneMinus().mul(smoothstep(0.9, 1.25, off).oneMinus());
      const shut = max(deep.mul(0.85), smoothstep(-0.3, 0.1, p.z).oneMinus().mul(0.4));
      const seen = metal({
        p: positionWorld, n, shut,
        rough: select(brushed, float(0.16), select(rubber, float(0.5), float(0.006))),
        film: select(brushed, float(0), float(0.3)),
        shade: select(brushed, vec3(0.62), select(rubber, vec3(0.1), vec3(0.95))),
      });
      const rays = sin(off.mul(60)).mul(0.12).add(0.88);
      const lamp = mix(ember, vec3(1, 0.85, 0.6), smoothstep(0, 0.6, off).oneMinus().mul(0.7)).mul(open.mul(1.9).add(0.12)).mul(rays);
      return select(is(LAMP), lamp, seen);
    })();
    put(coreGeometry(), core);

    // ---- behind it -----------------------------------------------------------------------

    // The emblem as a flat shape, `grow(t)` further out to either side of a thorn laid out as
    // `t`: for its outlines and for its blurred picture.
    const flatAt = (row, grow) => {
      const t = thornAt(which, marks.y, row);
      const beside = normalize(vec2(t.along.y.negate(), t.along.x));
      const p = t.at.add(vec3(beside.mul(marks.z).mul(t.wide.mul(select(t.barb, smoothstep(0, POINTED, marks.y), float(1))).add(grow(t))), 0)).toVar();
      p.x.assign(p.x.mul(marks.w));
      return p;
    };

    const ghostScene = new Scene();
    ghostScene.background = new Color(0);
    const ghostCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 40);
    ghostCamera.position.z = 20;
    const ghostTarget = new RenderTarget(320, GHOST_TALL, { depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false });
    const ghostMaterial = new MeshBasicNodeMaterial({ side: DoubleSide, depthTest: false, depthWrite: false });
    ghostMaterial.positionNode = Fn(() => flatAt(int(ECHOES + 1), () => float(0.02)))();
    ghostMaterial.colorNode = vec3(1);
    const flat = thornsGeometry((i) => Math.round(Math.min(Math.max(curveOf(i).length * STEPS_A_UNIT, FLAT_STEPS[0]), FLAT_STEPS[1])), [-1, 1], [1]);
    const ghostMesh = new Mesh(flat, ghostMaterial);
    ghostMesh.frustumCulled = false;
    ghostScene.add(ghostMesh);
    const blurred = gaussianBlur(texture(ghostTarget.texture), vec2(1, 1), GHOST_BLUR);
    const ghostAt = (at) => blurred.getTextureNode().sample(at).r;
    // The backdrop at this pixel: its picture, even where it would have a ridge fade into
    // something else.
    const under = c.groundAt ? c.groundAt(screenUV) : c.ground;
    // The ghost: a tint laid thinly over it on a dark background, a shadow on a light one.
    const haunt = mix(mix(stops[0], stops[1], 0.4), vec3(0), light);
    const thinly = () => ghostAt(screenUV).mul(GHOST).mul(mix(0.36, 0.62, light));
    const behind = Fn(() => mix(under, haunt, thinly()));
    const sheet = new NodeMaterial();
    sheet.side = DoubleSide;
    sheet.transparent = true;
    sheet.depthWrite = false;
    sheet.fog = false;
    sheet.lights = false;
    // As far off as anything can be, so that it only shows where nothing solid is.
    sheet.vertexNode = vec4(positionGeometry.xy, 0.99999, 1);
    sheet.colorNode = haunt;
    sheet.opacityNode = thinly();
    put(new PlaneGeometry(2, 2), sheet, -0.5);

    // The outlines: each a shape in the colour of what is behind, over the same shape a hair
    // larger in the line's colour, so that only the whole emblem's own edge is left, and
    // each hides what it covers of the ones behind it.
    const back = float(instanceIndex).add(phase).add(0.35);
    const echoed = (grow) => {
      const p = flatAt(int(instanceIndex).add(1), grow).toVar();
      const larger = back.mul(OPENING).add(1);
      return vec3(p.xy.mul(larger), back.mul(APART).mul(u.spacing.div(0.38)).negate().sub(0.5));
    };
    const age = varying(back.div(shown));
    // They lie in one plane, and the lines are pushed back in depth alone, to stay behind.
    const lineMaterial = new MeshBasicNodeMaterial({ side: DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 16 });
    const vInk = varyingProperty('float', 'vInk');
    lineMaterial.positionNode = Fn(() => {
      const px = pixelAt(vec3(0, 0, back.mul(APART).negate()));
      return echoed((t) => {
        const swells = smoothstep(0, TAPERS, float(1).sub(marks.y)).mul(select(t.barb, smoothstep(0, LEAVES, marks.y), float(1)));
        const weight = swells.mul(smoothstep(FADES_IN, FADED_IN, length(t.at.xy))).mul(mix(PEN[0], PEN[1], back.div(shown))).mul(u.lineWidth).toVar();
        // Never finer than a pixel: from there down it fades instead.
        vInk.assign(min(weight, 1));
        return px.mul(max(weight, 1));
      });
    })();
    const gone = smoothstep(0.15, 1, age).oneMinus().pow(1.4);
    const ink = mix(mix(stops[2], vec3(1), 0.25), stops[0], smoothstep(0, 0.6, age));
    // Inside they are darker the nearer they are, as things in a haze are, so that they go
    // back in steps.
    const inside = behind().mul(mix(float(1), mix(SHADE, 0.86, light), smoothstep(0, 0.9, age).oneMinus()));
    lineMaterial.colorNode = mix(inside, mix(ink, stops[0], light.mul(0.5)), gone.mul(mix(0.72, 0.75, light)).mul(vInk));
    const fillMaterial = new MeshBasicNodeMaterial({ side: DoubleSide });
    fillMaterial.positionNode = Fn(() => echoed(() => float(0)))();
    fillMaterial.colorNode = inside;
    const echoes = [lineMaterial, fillMaterial].map((material) => {
      const mesh = new InstancedMesh(flat, material, ECHOES);
      mesh.frustumCulled = false;
      group.add(mesh);
      made.push(material);
      return mesh;
    });
    made.push(flat, ghostMaterial);

    // ---- from frame to frame -------------------------------------------------------------

    const marked = createMarks(c);
    group.add(marked.object);
    const loudest = new Float32Array(COUNT).fill(LEAST);
    const now = new Float32Array(COUNT);
    let parting = 0;
    let nod = 0;
    let hung = 0;

    function listen(dt, ridge) {
      if (ridge) {
        const { axis, bands } = ridge;
        heardIn(ridge.grained, axis, bands, now);
        const kept = Math.exp(-Math.max(dt, 0) / FORGET);
        for (let i = 0; i < COUNT; i++) {
          loudest[i] = Math.max(now[i], loudest[i] * kept, LEAST);
          heardData[i] = now[i] / loudest[i];
          const slow = (ECHOES + 1) * COUNT + i;
          heardData[slow] += (heardData[i] - heardData[slow]) * (1 - Math.exp(-Math.max(dt, 0) / GHOST_FOLLOWS));
        }
        // An outline keeps to one row for as long as it is seen, so it goes back smoothly.
        const since = ridge.cuts % ROWS_EACH;
        phase.value = (since + ridge.phase) / ROWS_EACH;
        for (let e = 0; e < ECHOES; e++) {
          heardIn(ridge.historyRow(since + e * ROWS_EACH), axis, bands, now);
          for (let i = 0; i < COUNT; i++) heardData[(e + 1) * COUNT + i] = Math.min(now[i] / loudest[i], 1);
        }
        lampData.fill(0);
        for (let j = 0; j < axis.length; j++) {
          if (axis[j] < 0) continue;
          const lamp = Math.min(LAMPS - 1, Math.floor((axis[j] / bands) * LAMPS));
          lampData[lamp] = Math.max(lampData[lamp], Math.min(1, ridge.grained[j] * 1.1));
        }
        heard.needsUpdate = true;
        lamps.needsUpdate = true;
      }
      parting = Math.max(c.signals.beat.value, parting * Math.exp(-Math.max(dt, 0) / CLOSES));
      open.value = parting;
      // In a picture too narrow for it the emblem is made smaller.
      const { x, y } = c.resolution.value;
      const size = Math.min(1, Math.max(SMALLEST, x / Math.max(1, y) / WHOLE_FROM));
      group.scale.setScalar(size);
      hung += Math.max(dt, 0);
      nod = follow(nod, parting, Math.max(dt, 0), NODS_IN);
      group.rotation.set(Math.sin(hung * TURNING[0]) * TURNS[0] + nod * NODS, Math.sin(hung * TURNING[1]) * TURNS[1], 0);
      group.updateMatrixWorld();
      if (ridge) marked.frame(dt, ridge, (i) => heardData[i] * reach(), parting * PARTS, group.matrixWorld);
    }

    function drawGhost(renderer) {
      const { x, y } = c.resolution.value;
      const wide = Math.max(1, Math.round((GHOST_TALL * x) / Math.max(1, y)));
      if (ghostTarget.width !== wide) ghostTarget.setSize(wide, GHOST_TALL);
      const tall = 6.45 / GHOST_SCALE;
      ghostCamera.top = tall;
      ghostCamera.bottom = -tall;
      ghostCamera.right = (tall * x) / Math.max(1, y);
      ghostCamera.left = -ghostCamera.right;
      ghostCamera.updateProjectionMatrix();
      const before = renderer.getRenderTarget();
      const mrt = renderer.getMRT();
      renderer.setMRT(null);
      renderer.setRenderTarget(ghostTarget);
      renderer.render(ghostScene, ghostCamera);
      renderer.setRenderTarget(before);
      renderer.setMRT(mrt);
    }

    return [{
      object: group,
      setRows: (rows) => {
        shown.value = Math.max(1, Math.min(ECHOES, Math.round(rows / ROWS_EACH)));
        for (const mesh of echoes) mesh.count = shown.value;
      },
      frame: ({ renderer, dt }, ridge) => {
        listen(dt, ridge);
        if (renderer) drawGhost(renderer);
      },
      ready: ({ renderer }) => {
        if (renderer) drawGhost(renderer);
      },
      dispose: () => {
        for (const mesh of echoes) mesh.dispose();
        marked.dispose();
        for (const thing of made) thing.dispose();
        for (const each of [paths, kinds, heard, lamps, ghostTarget, blurred]) each.dispose();
      },
    }];
  },
};
