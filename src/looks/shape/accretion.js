// A black hole eating the music. The live row is the rim of the disk round it, leaping out of
// the plane; what was heard falls inward from there, turning faster as it goes, sinking and
// heating until it is over the edge. The disk is a sheet of fine glowing rings under a great
// many loose grains, and gravity bends the sight of it: its far side stands up over the
// shadow, its underside shows again as a thin arc beneath, and a hair of light hugs the black.
// Each kick sends a pulse out through it, the treble throws grains off the rim, and a drop
// lights a jet from either pole.
//
// It is geometry put where its light seems to come from (lib/bent-light.js), so the ridge and
// its line style are not drawn. Whatever picture the backdrop paints is bent round the hole;
// over a plain one it brings stars of its own.
//
// On a light background it is a drawing in ink of the same thing: rings ruled finer and heavier
// for light, dots crowded where it is brightest, as the disk was first plotted by hand.
import { BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DoubleSide, FloatType, InstancedBufferGeometry, InterpolationSamplingMode, InterpolationSamplingType, Mesh, NearestFilter, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RedFormat } from 'three/webgpu';
import { abs, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, dFdx, dFdy, dot, exp, float, floor, fract, fwidth, instanceIndex, int, ivec2, length, max, min, mix, normalize, positionGeometry, pow, select, sin, smoothstep, step, textureLoad, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { dither, follow, hash21, hash22 } from '../lib/backdrop-kit.js';
import { createBentLight } from '../lib/bent-light.js';
import { rayThrough } from '../lib/camera.js';
import { PLACES, createCrests } from '../lib/crests.js';
import { LAST_ORBIT, LOST, RIM, SKIRT, createInfall } from '../lib/infall.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';

// The sheet: how many points round, and how many rows of the skirt lie outside the live row.
const ROUND = 1200;
const SKIRT_ROWS = 12;
// Grains to each row, in the picture that comes straight and in the one that comes the long
// way round; and grains on the skirt.
const GRAINS = 2800;
const FEW = 450;
const SKIRT_GRAINS = 100000;
// Grains in the two jets.
const JET_GRAINS = 5000;
// How far a jet reaches from the hole, in world units.
const JET_REACH = 17;
// A grain's radius in world units, and the least it is drawn, in device pixels.
const GRAIN = 0.0085;
const LEAST_PIXELS = 0.75;
// How far towards the eye grains are taken to stand, so that the sheet they lie on does not
// hide them.
const OVER = 0.16;
// A pulse sets out from the middle on each kick: how fast it goes, in world units a second,
// how wide it is, and how long it takes to die down to a third, in seconds.
const PULSE_PACE = 17;
const PULSE_WIDE = 0.8;
const PULSE_LASTS = 0.7;
// How long a grain thrown off the rim is in flight, in seconds, and what pulls it back.
const FLIGHT = 1.3;
const PULL = 6.5;
// How far round matter is swept on its way up the skirt, in turns.
const SWEPT = 0.035;
// The texture along the rings repeats after this many rows.
const REPEATS = 4096;
// The least width of the picture, as a share of its height, that has room for the whole near rim.
const ROOMY = 1.3;
// How bright the disk is once nothing has been heard for a while, how loud a sound wakes it in
// full (a level, 0 to 1), and how long it takes to wake and to go dim, in seconds.
const ASLEEP = 0.3;
const WAKES_AT = 0.2;
const WAKING = 0.15;
const DOZING = 2.5;

// The sheet's grid: points are (step round, row from the skirt's foot inward), the rows laid
// from the inside out so that the near rim is painted over what it stands in front of.
function sheetGrid(rows) {
  const across = ROUND + 1;
  const place = new Float32Array(across * rows * 3);
  for (let j = 0, n = 0; j < rows; j++) for (let i = 0; i < across; i++, n += 3) { place[n] = i; place[n + 1] = j; }
  const index = new Uint32Array(ROUND * (rows - 1) * 6);
  let n = 0;
  for (let j = rows - 2; j >= 0; j--) {
    for (let i = 0; i < ROUND; i++) {
      const a = j * across + i;
      index[n++] = a; index[n++] = a + 1; index[n++] = a + across;
      index[n++] = a + 1; index[n++] = a + across + 1; index[n++] = a + across;
    }
  }
  const grid = new BufferGeometry();
  grid.setAttribute('position', new BufferAttribute(place, 3));
  grid.setIndex(new BufferAttribute(index, 1));
  return grid;
}

// The ridge's rows laid out round the disk with their peaks brought to a crest, kept in a
// texture in the order the ridge keeps its own. `follow` brings in what has been heard since.
function keptRows({ texture: heard, capacity }) {
  const { data: levels, width, height } = heard.image;
  const lay = createCrests(width);
  const data = new Float32Array(PLACES * height);
  const texture = new DataTexture(data, PLACES, height, RedFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  let cuts = -Infinity;
  let advances = -1;
  return {
    texture,
    follow(ridge) {
      if (ridge.cuts === cuts && ridge.advances === advances) return;
      lay(levels, 0, data, 0);
      const fresh = Math.min(Math.max(ridge.cuts - cuts, 0), capacity);
      for (let k = 0; k < fresh; k++) {
        const row = 1 + ((((ridge.head - 1 - k) % capacity) + capacity) % capacity);
        lay(levels, row * width, data, row * PLACES);
      }
      cuts = ridge.cuts;
      advances = ridge.advances;
      texture.needsUpdate = true;
    },
  };
}

const light = (material) => {
  material.side = DoubleSide;
  material.transparent = true;
  material.fog = false;
  material.lights = false;
  // Light is added to what is behind; what covers it says so in its alpha.
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  return material;
};

export default {
  name: 'accretion',
  // The ridge and its line are not drawn: the disk stands in for them.
  ridge: false,
  // From just over the disk's plane, close enough that its near rim runs off both sides.
  layout: { sleeve: false, tilt: 2.4, azimuth: 0, framing: 16, target: [1.1, 0.75, 0], orbit: { azimuth: 'free', polar: [2, 88] }, sway: { azimuth: 9, polar: 0.4, lifts: 10 } },
  // It fills an upright screen as it is.
  stays: true,
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    const { signals, stops, background, time, resolution, pixelRatio } = c;
    const { capacity, phase, u } = c.ridge;
    const paper = c.light.value > 0.5;
    const bent = createBentLight(cameraPosition);
    const rows = keptRows(c.ridge);
    // How far over the disk the eye stands, 0 from beside it to 1 from high above.
    const above = smoothstep(0.4, 0.8, normalize(cameraPosition).y);
    const fall = createInfall(c.ridge, rows.texture, above);
    // Rows cut so far and how far on the next is, wrapped where the texture repeats.
    const flowed = uniform(0);
    // How awake the disk is, 0 in a long silence to 1.
    const awake = uniform(1);
    const lamplight = mix(float(ASLEEP), float(1), awake);

    // ---- light -------------------------------------------------------------------------

    const pure = (colour) => colour.div(max(colour.r, max(colour.g, colour.b)).max(1e-3));
    // The palette from its first colour at the rim to its last near the hole, then white hot.
    // It is the light's strength that whitens it, so that what is hot and dim keeps its colour.
    const heated = (t, strength) => {
      const low = mix(pure(stops[0]), pure(stops[1]), smoothstep(0, 0.4, t));
      const high = mix(low, pure(stops[2]), smoothstep(0.35, 0.8, t));
      return mix(high, vec3(1, 0.97, 0.94), smoothstep(0.55, 1.7, strength).mul(0.85)).mul(strength);
    };
    // How hot the disk is that far out, 0 at the rim to 1 at its inner edge, and how bright.
    const heatAt = (r) => clamp(float(RIM).sub(r).div(RIM - LAST_ORBIT), 0, 1);
    const glowAt = (r) => {
      const heat = heatAt(r);
      return mix(float(0.05), float(1.05), pow(heat, 2)).mul(lamplight).mul(smoothstep(LOST, LAST_ORBIT - 0.2, r));
    };
    // The kicks still on their way out, as they are `r` from the hole.
    const pulseAt = (r) => {
      const one = (t) => {
        const off = r.sub(LOST).sub(t.mul(PULSE_PACE)).div(PULSE_WIDE);
        return exp(off.mul(off).negate()).mul(exp(t.div(-PULSE_LASTS)));
      };
      const { pings } = signals;
      return one(pings.x).add(one(pings.y)).add(one(pings.z));
    };

    // In a window taller than ROOMY the whole picture is drawn smaller, or the disk would run off
    // both sides with its peaks. For a fixed size (`fit`) the camera has stood back already,
    // except where a preset has sent it high over the disk.
    const narrow = min(resolution.x.div(resolution.y).div(ROOMY), 1).pow(0.7);
    const shrunk = mix(select(c.fit.x.lessThan(0.999), float(1), narrow), narrow, above).toVar();
    const toClip = (p) => cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p, 1)).mul(vec4(shrunk, shrunk, 1, 1));
    const NOWHERE = vec4(0, 0, 2, 1);

    // How much of a peak a level is, 0 to 1.
    const peakOf = (level) => smoothstep(0.03, 0.75, level);

    // ---- the sky, the shadow and the ring round it ---------------------------------------

    const sky = () => {
      const ray = rayThrough(uv().sub(0.5).div(shrunk).add(0.5), c.camera).toVar();
      const { gone, aside } = bent.past(ray);
      const way = gone.xyz.toVar();
      const outside = gone.w.toVar();
      const pixel = max(fwidth(outside), 1e-5).toVar();
      const clear = smoothstep(pixel.mul(-0.5), pixel.mul(0.7), outside);
      // Near the shadow the whole sky is squeezed into a hair, where stars would only flicker.
      // And a star right behind the hole would be drawn out into a hairline all the way round it.
      const behindIt = length(way.add(normalize(cameraPosition)));
      const calm = smoothstep(0.004, 0.03, outside).mul(smoothstep(0.03, 0.12, behindIt));
      const starsIn = (cells, share, size, seed) => {
        const p = way.mul(cells);
        const cell = floor(p);
        const some = hash22(cell.xy.add(cell.z.mul(17.3)).add(seed));
        const more = hash22(cell.zx.add(cell.y.mul(31.7)).add(seed + 9.1));
        const at = normalize(cell.add(0.2).add(vec3(some, more.x).mul(0.6)));
        const off = length(way.sub(at)).div(pixel.mul(pixelRatio).mul(size).mul(mix(0.7, 1.5, more.x)));
        const strong = pow(more.y, 5).mul(1.3).add(0.12);
        return exp(off.mul(off).negate()).mul(step(some.y.mul(more.x).fract(), share)).mul(strong);
      };
      const lit = starsIn(34, 0.3, 1.1, 3).add(starsIn(80, 0.3, 0.8, 41).mul(0.5)).mul(calm).toVar();
      // A band of faint dust across the sky, which is what shows how the sky is bent.
      const across = dot(way, normalize(vec3(0.35, 0.85, 0.3)));
      const cloud = mx_fractal_noise_float(way.mul(3.1).add(5), 3, 2.1, 0.55).mul(0.5).add(0.5);
      const dust = exp(across.mul(across).mul(-14)).mul(pow(cloud, 2.2)).toVar();

      // The ring: light that has been right round before it got away.
      const ringed = exp(max(outside, 0).div(pixel.mul(1.3).add(0.0007)).negate()).mul(clear);
      const turned = aside.dot(normalize(vec3(cameraPosition.z, 0, cameraPosition.x.negate())));
      const flare = signals.bass.mul(1.6).add(signals.beat.mul(1.4)).add(lamplight.mul(0.8));
      const soft = exp(max(outside, 0).mul(-15)).mul(0.045).mul(clear);

      let behind;
      if (c.groundAt) {
        // The backdrop's picture as it lies beyond the hole, folded back in where the bent
        // sight leaves the screen.
        const clip = c.camera.viewProjection.mul(vec4(way, 0)).toVar();
        const at = clip.xy.mul(shrunk).div(max(abs(clip.w), 0.05)).mul(0.5).add(0.5);
        const folded = abs(at.mul(0.5).sub(floor(at.mul(0.5).add(0.5))).mul(2));
        behind = c.groundAt(vec2(folded.x, folded.y.oneMinus()));
      } else if (paper) {
        behind = mix(background, stops[0], clamp(lit.mul(0.9), 0, 0.8));
      } else {
        behind = background.mul(0.16).add(mix(stops[0], stops[1], cloud).mul(dust).mul(0.09)).add(mix(vec3(1), stops[0], 0.25).mul(lit));
      }
      if (paper) {
        const from = outside.sub(pixel.mul(3)).div(pixel);
        const line = exp(from.mul(from).negate());
        return vec4(mix(mix(stops[0].mul(0.12), behind, clear), stops[0].mul(0.2), line.mul(0.8)), 1);
      }
      const hot = mix(pure(stops[2]), vec3(1), 0.6);
      const glow = hot.mul(ringed.mul(flare).mul(turned.mul(-0.45).add(1))).add(pure(stops[2]).mul(soft).mul(flare));
      return vec4(behind.mul(clear).add(glow).add(dither().mul(0.12)), 1);
    };
    const skyMaterial = light(new NodeMaterial());
    skyMaterial.depthTest = false;
    skyMaterial.depthWrite = false;
    skyMaterial.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
    skyMaterial.fragmentNode = sky();
    const screen = new PlaneGeometry(2, 2);

    // ---- the sheet ----------------------------------------------------------------------

    const grid = sheetGrid(capacity + 2 + SKIRT_ROWS);
    const sheetFor = (long) => {
      const turn = fall.gathered(positionGeometry.x.div(ROUND)).toVar();
      const k = int(positionGeometry.y.add(0.5)).sub(SKIRT_ROWS).toVar();
      const skirt = float(k).negate().div(SKIRT_ROWS).max(0).toVar();
      // Where row `at` stands here, and how high.
      const stand = (at, round) => {
        const x = float(at).negate().div(SKIRT_ROWS).max(0);
        const back = fall.depthOf(at).toVar();
        const r = fall.radiusAt(back);
        const level = fall.levelAt(round.sub(fall.woundAt(r).div(Math.PI * 2)), back);
        return { r: r.add(x.mul(SKIRT)), level, height: level.mul(fall.rise).mul(fall.keptAt(r)).mul(fall.skirtAt(x)) };
      };
      const here = stand(k, turn);
      const r = here.r.toVar();
      const height = here.height.toVar();
      const inner = stand(k.add(2), turn);
      const outer = stand(k.sub(2), turn);
      const d = 1.5 / ROUND;
      const slopeIn = outer.height.sub(inner.height).div(max(outer.r.sub(inner.r), 0.02));
      const slopeOn = stand(k, turn.add(d)).height.sub(stand(k, turn.sub(d)).height).div(r.mul(d * 4 * Math.PI));
      const p = fall.onDisk(r, turn, height).toVar();
      const depth = fall.depthOf(k);
      const from = turn.sub(fall.woundAt(min(r, RIM)).div(Math.PI * 2));
      // Light from right in front of the hole, gone the long way round, comes back to the eye
      // from every side of it at once: too thin to see, but the sheet would close over it.
      const front = dot(normalize(p), normalize(cameraPosition));
      const whole = long ? smoothstep(0.8, 0.93, front).oneMinus() : float(1);

      const material = light(new NodeMaterial());
      material.vertexNode = toClip(bent.seen(p, float(long)));
      // Read inside the triangle even where a pixel only catches its edge: near the shadow the
      // triangles are slivers, and what is read past them is far out.
      const handed = (node) => varying(node).setInterpolation(InterpolationSamplingType.PERSPECTIVE, InterpolationSamplingMode.CENTROID);
      const a = handed(vec4(r, height, here.level, skirt));
      const b = handed(vec3(from, fall.beamed(p, cameraPosition), depth));
      // Which row it is, for the lines, is read the ordinary way: where the arc is level two pixels
      // could be handed the same point, and a line would fill them both.
      const passing = varying(flowed.sub(depth).add(skirt.mul(SKIRT_ROWS)));
      // How squarely it faces the light of the inner disk: outward slopes have it behind them.
      const faces = handed(vec2(slopeIn, slopeOn));
      const mark = handed(vec2(textureLoad(c.ridge.marks, ivec2(1, fall.textureRow(k))).x, whole));
      material.fragmentNode = (() => {
        // Each is held to what it can be all the same: a power of less than nothing would be
        // drawn black.
        const far = clamp(a.x, LOST, RIM + SKIRT);
        const lift = clamp(a.z, 0, 2);
        const out = clamp(a.w, 0, 1);
        const beaming = clamp(b.y, 0.2, 5);
        const thick = max(length(vec2(dFdx(passing), dFdy(passing))), 1e-4).toVar();
        // Fine rings carried in with the rows and streaked along the way they turn.
        const round = b.x.mul(32);
        const fine = (rows, turns, seed, strength) => mx_noise_float(vec3(passing.mul(rows), round.mul(turns), seed)).mul(strength).mul(smoothstep(0.25, 0.7, thick.mul(rows)).oneMinus());
        const strands = fine(0.75, 1, 0.5, 0.75).add(fine(0.21875, 2, 7.5, 0.6)).add(fine(2.25, 2, 3.5, 0.45)).toVar();
        const threads = pow(clamp(strands.mul(0.62).add(0.5), 0, 1), 2.4).mul(2.6).toVar();
        // On the skirt the threads run up it instead, to the crest.
        const swept = round.add(out.mul(SWEPT * 32));
        const drawn = mx_noise_float(vec3(swept.mul(13), passing.mul(0.09375), 4.5)).mul(0.6).add(mx_noise_float(vec3(swept.mul(41), passing.mul(0.15625), 9.5)).mul(0.5));
        const upward = pow(clamp(drawn.mul(0.8).add(0.48), 0, 1), 2.6).mul(2.6);
        // And where it stands high, they hang down it from the crest.
        const hanging = mx_noise_float(vec3(round.mul(19), a.y.mul(0.55), 2.5)).mul(0.6).add(mx_noise_float(vec3(round.mul(57), a.y.mul(0.9), 6.5)).mul(0.55));
        const hung = pow(clamp(hanging.mul(0.85).add(0.46), 0, 1), 2.8).mul(3).toVar();
        // Every row is a thread of light of its own, wherever there is room to see it.
        const wire = (every, wide) => {
          const off = abs(fract(passing.div(every).sub(0.5)).sub(0.5)).mul(every).div(thick).div(pixelRatio);
          return smoothstep(wide * 0.5, wide * 0.5 + 1, off).oneMinus().mul(smoothstep(0.2, 0.55, thick.mul(pixelRatio).div(every)).oneMinus());
        };
        const wired = wire(1, 0.7).add(wire(4, 1.1).mul(0.7)).toVar();
        const grain = mix(threads, upward, smoothstep(0, 0.12, out)).toVar();
        const heat = heatAt(far).toVar();
        const kicked = pulseAt(far).toVar();
        const peak = smoothstep(0.03, 0.75, lift).toVar();
        const crest = smoothstep(0, 0.55, out).oneMinus().mul(exp(b.z.max(0).mul(-0.11))).toVar();
        // The skirt hides what lies beyond it at the rim and thins away to its foot, so that the arc
        // under the disk comes out from behind it by degrees. Under a peak it holds until it is below
        // the ground behind, whose edge would show through it as a straight line.
        const cover = smoothstep(LOST, LOST + 0.7, far).mul(mark.y).mul(smoothstep(mix(float(0.2), float(0.74), smoothstep(0, 0.3, lift)), 1, out).oneMinus());
        if (paper) {
          // A line to every other row; the image that came the long way has room for far fewer.
          const every = long ? 11 : 2;
          const lines = abs(fract(passing.div(every)).sub(0.5)).mul(every).div(thick);
          const heavy = mix(0.15, 1.1, clamp(glowAt(far).mul(beaming).mul(0.5).add(peak.mul(0.6)).add(kicked.mul(0.8)), 0, 1)).mul(pixelRatio);
          const ruled = smoothstep(heavy, heavy.add(1.2), lines).oneMinus().mul(smoothstep(0.3, 0.7, thick.mul(2 / every)).oneMinus());
          // Slopes turned from the light of the hole are hatched down their fall.
          const shade = smoothstep(0.05, 1.3, faces.x.negate()).mul(smoothstep(0.05, 0.3, lift));
          const strokes = mx_noise_float(vec3(round.mul(97), a.y.mul(0.7), 2.5)).add(mx_noise_float(vec3(round.mul(211), a.y.mul(1.1), 8.5)).mul(0.6));
          const hatched = smoothstep(0.62, 0.8, strokes.mul(0.7).add(0.26).add(shade.mul(0.36))).mul(shade.min(1)).mul(0.8);
          const inked = max(ruled.mul(smoothstep(0, 0.1, out).oneMinus()).mul(0.9), hatched);
          return vec4(mix(background, stops[0], inked).mul(cover), cover);
        }
        // The inner disk and the ring light what faces them, as the bass flares.
        const facing = clamp(faces.x.add(0.12).div(faces.x.mul(faces.x).add(faces.y.mul(faces.y)).add(1).sqrt()), 0, 1);
        const lamp = facing.mul(pow(float(LAST_ORBIT).div(far), 1.1)).mul(signals.bass.mul(1.6).add(signals.beat.mul(1.2)).add(lamplight.mul(0.35)));
        // From above there are no outlines to read the peaks by. There the disk is dim between them
        // and bright along them, so that they wind in as arms, and the light of the hole falls on the
        // slopes turned to it and leaves the others dark.
        const slope = faces.x.mul(1.5).div(faces.x.mul(faces.x).mul(2.25).add(faces.y.mul(faces.y)).add(1).sqrt());
        const relief = mix(float(0.14), float(2.4), smoothstep(0.02, 0.42, lift)).mul(slope.mul(0.95).add(0.85).max(0.06));
        const shown = mix(float(1), relief, varying(above).mul(smoothstep(0, 0.1, out).oneMinus()));
        const own = heated(heat.add(peak.mul(0.3)).add(kicked.mul(0.15)), glowAt(far).mul(grain.mul(0.9).add(0.1)).mul(kicked.mul(2.4).add(1)).mul(beaming).mul(shown));
        const flash = signals.beat.mul(0.9).mul(crest).add(1);
        const born = mark.x.mul(0.8).add(1);
        const woven = mix(grain, hung, smoothstep(0.15, 0.5, lift).mul(0.8));
        const raised = heated(peak.mul(0.62).add(heat.mul(0.6)).add(crest.mul(0.12)), peak.mul(woven.mul(0.8).add(0.05).add(wired.mul(1.2))).mul(mix(0.17, 0.6, crest)).mul(flash).mul(born).mul(beaming).mul(mix(float(1), shown, 0.5)));
        const lampLight = pure(mix(stops[2], stops[1], 0.25)).mul(lamp).mul(grain.mul(0.4).add(0.2).add(wired.mul(0.3))).mul(peak.mul(0.8).add(0.2));
        // The live row itself, white hot where it is loud.
        const live = smoothstep(0.7, 1.9, abs(passing.sub(flowed)).div(thick).div(pixelRatio)).oneMinus();
        const edge = heated(peak.mul(0.75).add(0.35), live.mul(peak.mul(1.7).add(0.12)).mul(flash).mul(beaming));
        const sum = own.add(raised).add(lampLight.mul(beaming)).add(edge);
        return vec4(sum.mul(cover), cover);
      })();
      material.alphaTest = 0.004;
      return material;
    };


    // ---- the grains -------------------------------------------------------------------

    // A grain drawn as a round spot, `size` its radius in world units, `glow` its colour. The
    // spot is held to a least size on the picture, and dimmed for what it is enlarged by.
    const spotted = (p, long, size, glow, seen = float(1)) => {
      const material = light(new NodeMaterial());
      const clip = toClip(bent.seen(p, float(long))).toVar();
      const unit = cameraProjectionMatrix.element(1).y.mul(shrunk).mul(resolution.y).mul(0.5).div(max(clip.w, 0.05));
      const wide = size.mul(unit).toVar();
      const drawn = clamp(wide, pixelRatio.mul(LEAST_PIXELS), pixelRatio.mul(3.5)).toVar();
      const share = min(wide.div(drawn), 1);
      const corner = positionGeometry.xy.mul(2);
      const moved = clip.xy.add(corner.mul(drawn.add(0.7)).mul(2).div(resolution).mul(clip.w));
      // Closer to the eye by OVER, in depth alone.
      const near = toClip(bent.seen(p, float(long)).add(normalize(cameraPosition.sub(p)).mul(OVER)));
      const z = near.z.div(near.w).mul(clip.w);
      material.vertexNode = select(seen.greaterThan(0.002).and(clip.w.greaterThan(0.3)), vec4(moved, z, clip.w), NOWHERE);
      const spot = varying(vec4(glow.mul(paper ? 1 : share.mul(share)), drawn));
      const off = length(uv().sub(0.5).mul(2)).toVar();
      // A dot of ink has an edge; a grain of light is brightest in the middle.
      const inside = paper
        ? smoothstep(spot.w.sub(0.7), spot.w.add(0.7), off.mul(spot.w.add(0.7))).oneMinus()
        : exp(off.mul(off).mul(-3.2)).sub(0.04).max(0).mul(1.5);
      const strength = varying(seen);
      material.fragmentNode = paper
        ? vec4(spot.rgb, 1).mul(inside.mul(strength))
        : vec4(spot.rgb.mul(inside).mul(strength), 0);
      material.depthWrite = false;
      return material;
    };

    const rowGrains = (each, long) => {
      const i = int(instanceIndex);
      const k = i.div(each).toVar();
      const m = i.mod(each).toVar();
      // A row's grains are its own for as long as it is there.
      const serial = floor(flowed).sub(float(k)).add(1).add(REPEATS).mod(REPEATS);
      const seed = hash21(vec2(float(m).mul(1.37).add(0.5), serial.mul(0.77))).toVar();
      const other = hash22(vec2(serial.mul(1.13).add(2.5), float(m).mul(0.91))).toVar();
      const last = hash21(vec2(float(m).mul(0.53).add(9), serial.mul(1.9).add(4))).toVar();
      const from = fall.gathered(float(m).add(seed).div(each));
      const d = fall.depthOf(k).add(other.x).toVar();
      const r = fall.radiusAt(d).toVar();
      const row = fall.textureRow(k);
      const level = fall.levelAt(from, d).toVar();
      const turn = from.add(fall.woundAt(r).div(Math.PI * 2));
      const kept = fall.keptAt(r);
      // Loose over the sheet, further off it where it stands high.
      const fluff = pow(other.y, 6).mul(0.55).mul(level.mul(1.4).add(0.12)).add(0.01);
      // A few are thrown off the crest as the treble hits, and a burst of them on a kick: up in an
      // arc, and back down further in towards the hole.
      const born = textureLoad(c.ridge.marks, ivec2(0, row)).w;
      const age = d.div(max(u.speed, 1));
      const kick = textureLoad(c.ridge.marks, ivec2(1, row)).x.toVar();
      const thrown = step(last, kick.mul(peakOf(level)).mul(0.3).add(0.05)).mul(step(age, FLIGHT)).toVar();
      const power = max(born.mul(born).mul(level.mul(2).add(0.35)), kick.mul(level).mul(2.4)).mul(fract(last.mul(977)).mul(2.6).add(0.8));
      const hop = max(power.mul(age).sub(age.mul(age).mul(PULL * 0.5)), 0).mul(thrown);
      const p = fall.onDisk(r.sub(hop.greaterThan(0).select(age.mul(fract(last.mul(431)).mul(2.4).sub(0.4)), 0)), turn, level.mul(fall.rise).mul(kept).add(fluff.mul(kept.add(0.15))).add(hop)).toVar();
      const heat = heatAt(r);
      const peak = peakOf(level);
      const fresh = exp(d.mul(-0.12));
      const kicked = pulseAt(r);
      const flying = thrown.mul(smoothstep(0.04, 0.3, hop)).mul(age.div(FLIGHT).oneMinus());
      const glint = pow(seed.mul(7.3).fract(), 3).mul(1.6).add(0.25);
      const bright = glowAt(r).mul(r.div(RIM)).mul(0.9).add(peak.mul(mix(0.35, 1.1, fresh))).add(0.05).mul(kicked.mul(2.2).add(1)).mul(glint).add(flying.mul(4)).mul(fall.beamed(p, cameraPosition));
      const size = float(GRAIN).mul(pow(fract(seed.mul(31.7)), 7).mul(2.4).add(0.75));
      // From above they gather along the arms, as the light of the sheet does.
      const gathers = mix(float(1), mix(float(0.12), float(1.7), smoothstep(0.03, 0.45, level)), above).toVar();
      if (paper) return spotted(p, long, size.mul(clamp(bright.mul(0.55), 0.25, 1.3)).mul(1.1), stops[0].mul(0.25), smoothstep(LOST, LOST + 0.5, r).mul(clamp(bright.mul(1.6), 0, 0.92)));
      const glow = heated(heat.add(peak.mul(0.45)).add(fresh.mul(peak).mul(0.25)).add(kicked.mul(0.2)).add(flying.mul(0.4)), bright.mul(gathers));
      return spotted(p, long, size, glow, smoothstep(LOST, LOST + 0.6, r));
    };

    // Grains on the skirt, drawn in from outside and up to the live crest.
    const skirtGrains = () => {
      const i = int(instanceIndex);
      const some = hash22(vec2(float(i).mul(0.618).fract().mul(811), float(i).mul(0.0137))).toVar();
      const more = hash22(vec2(float(i).mul(0.0113).add(3), float(i).mul(0.754).fract().mul(613))).toVar();
      const x = pow(fract(some.y.sub(time.mul(mix(0.25, 0.6, more.x)))), 1.5).toVar();
      const turn = fall.gathered(some.x).sub(x.mul(SWEPT));
      const level = fall.levelIn(turn, int(0)).toVar();
      const height = level.mul(fall.rise).mul(fall.skirtAt(x)).add(pow(more.y, 5).mul(0.3).mul(level.add(0.1)));
      const p = fall.onDisk(float(RIM).add(x.mul(SKIRT)), turn, height).toVar();
      const peak = peakOf(level);
      const nearly = pow(x.oneMinus(), 2.2);
      const bright = peak.mul(nearly.mul(1.5).add(0.12)).add(0.022).mul(signals.beat.mul(0.7).add(1)).mul(pow(more.x, 3).mul(1.8).add(0.25)).mul(fall.beamed(p, cameraPosition));
      const size = float(GRAIN).mul(pow(more.y, 8).mul(1.6).add(0.7));
      const there = smoothstep(0.7, 1, x).oneMinus();
      if (paper) return spotted(p, 0, size.mul(clamp(bright.mul(0.8), 0.3, 1.2)), stops[0].mul(0.25), there.mul(clamp(bright.mul(1.5), 0, 0.92)));
      return spotted(p, 0, size, heated(peak.mul(0.55).add(nearly.mul(peak).mul(0.35)), bright), there);
    };

    // The jets, lit while a drop lasts: a beam driven out along either pole, knotted where it
    // was driven harder, with grains wound round it. As the drop dies down it draws in to a thread
    // and its light deepens to the palette's own colour before it is gone.
    const lasting = clamp(signals.drop, 0, 1);
    const jetLit = lasting.mul(lasting).mul(lasting);
    const cooled = (colour) => pow(colour, lasting.oneMinus().mul(2.5).add(1));
    const jetWide = (far) => pow(far, 0.7).mul(0.1).add(0.03).mul(lasting.mul(0.88).add(0.12));
    const beam = () => {
      const x = positionGeometry.y.add(0.5).mul(2).sub(1).toVar();
      const far = abs(x).mul(JET_REACH).add(1.05).toVar();
      const across = normalize(vec3(cameraPosition.z, 0, cameraPosition.x.negate()));
      const side = positionGeometry.x.mul(2);
      const p = across.mul(side.mul(jetWide(far)).mul(3)).add(vec3(0, far.mul(select(x.lessThan(0), float(-1), float(1))), 0));
      const material = light(new NodeMaterial());
      material.vertexNode = select(signals.drop.greaterThan(0.01), toClip(bent.seen(p, float(0))), NOWHERE);
      const v = varying(vec3(side, far, step(x, 0).mul(3)));
      const gone = v.y.sub(1.05).div(JET_REACH);
      const knots = mx_noise_float(vec2(v.y.mul(0.9).sub(time.mul(9)), v.x.mul(0.7))).mul(0.5).add(0.5);
      const core = exp(v.x.mul(v.x).mul(-60));
      const sheath = exp(v.x.mul(v.x).mul(-7)).sub(0.001).max(0);
      const lit = jetLit.mul(gone.oneMinus().max(0).pow(1.6)).mul(smoothstep(1.1, 1.9, v.y.sub(v.z))).toVar();
      if (paper) {
        const ink = clamp(core.mul(1.2).add(sheath.mul(smoothstep(0.45, 0.6, knots)).mul(0.35)), 0, 1).mul(lit);
        material.fragmentNode = vec4(stops[0].mul(0.25).mul(ink), ink);
      } else {
        const strength = core.mul(1.7).add(sheath.mul(knots).mul(0.6)).mul(lit).mul(knots.mul(0.6).add(0.6));
        material.fragmentNode = vec4(mix(cooled(pure(mix(stops[0], stops[1], gone.min(1)))), vec3(1), core.mul(0.8).mul(jetLit)).mul(strength), 0);
      }
      material.depthWrite = false;
      return material;
    };
    const jetGrains = (() => {
      const some = hash22(vec2(float(instanceIndex).mul(0.37), 3.7)).toVar();
      const more = hash22(vec2(float(instanceIndex).mul(0.73), 11.3)).toVar();
      const x = fract(some.x.add(time.mul(1.3))).toVar();
      const up = step(0.5, more.x).mul(2).sub(1);
      const far = x.mul(15).add(1.3);
      const wide = jetWide(far).mul(some.y.mul(1.3));
      const angle = more.y.mul(Math.PI * 2).add(far.mul(1.1)).sub(time.mul(5));
      const p = vec3(sin(angle).mul(wide), far.mul(up), sin(angle.add(Math.PI / 2)).mul(wide));
      const lit = jetLit.mul(x.oneMinus()).mul(smoothstep(0, 0.06, x.sub(step(up, 0).mul(0.2))));
      const glow = paper ? stops[0].mul(0.25) : mix(cooled(pure(stops[0])), vec3(1), smoothstep(0, 0.8, x).oneMinus().mul(jetLit)).mul(lit.mul(1.8));
      return spotted(p, 0, float(GRAIN * 1.1), glow, lit);
    })();

    // ---- what is drawn -----------------------------------------------------------------

    const quad = new PlaneGeometry(1, 1);
    const made = [grid, screen, quad];
    const extras = [];
    const put = (geometry, material, order, { count = 0, setRows } = {}) => {
      let drawn = geometry;
      if (count) {
        drawn = new InstancedBufferGeometry();
        drawn.index = quad.index;
        for (const name of ['position', 'uv']) drawn.setAttribute(name, quad.getAttribute(name));
        drawn.instanceCount = count;
        made.push(drawn);
      }
      const mesh = new Mesh(drawn, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      made.push(material);
      extras.push({ object: mesh, setRows: setRows && ((rows) => setRows(drawn, rows)) });
      return mesh;
    };
    const showSheet = (geometry, rows) => {
      // The rows nearest the hole come first in the grid, those past the last shown among them.
      const all = capacity + 1 + SKIRT_ROWS;
      const shown = Math.min(all, Math.max(2, rows) - 1 + SKIRT_ROWS);
      geometry.setDrawRange((all - shown) * ROUND * 6, shown * ROUND * 6);
    };
    put(screen, skyMaterial, -0.5);
    put(grid, sheetFor(1), 1, { setRows: showSheet });
    put(quad, rowGrains(FEW, 1), 2, { count: FEW, setRows: (g, rows) => { g.instanceCount = FEW * rows; } });
    put(grid, sheetFor(0), 3, { setRows: showSheet });
    put(quad, rowGrains(GRAINS, 0), 4, { count: GRAINS, setRows: (g, rows) => { g.instanceCount = GRAINS * rows; } });
    put(quad, skirtGrains(), 4, { count: SKIRT_GRAINS });
    const shaft = new PlaneGeometry(1, 1, 1, 81);
    made.push(shaft);
    put(shaft, beam(), 5);
    put(quad, jetGrains, 5, { count: JET_GRAINS });

    const onFrame = ({ camera, dt = 0 }, ridge) => {
      if (camera) bent.stand(camera.position.length());
      if (!ridge) return;
      rows.follow(ridge);
      const loud = Math.min(ridge.peak / WAKES_AT, 1);
      awake.value = follow(awake.value, loud, dt, loud > awake.value ? WAKING : DOZING);
      flowed.value = (((ridge.cuts - 1) % REPEATS) + REPEATS) % REPEATS + ridge.phase;
    };
    extras[0].frame = onFrame;
    extras[0].dispose = () => {
      for (const thing of made) thing.dispose();
      bent.dispose();
      rows.texture.dispose();
    };
    return extras;
  },
};
