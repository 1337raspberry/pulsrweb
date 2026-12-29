// The amplifier's four power valves: clear glass with a dark silvery patch inside the top, a tall
// grey plate that hides the heater, and pale discs of mica that hold it above and below. The heat
// is seen only where it gets out, at the two ends of the plate, and on the inside of the glass
// and the plate's face there is a patchy blue glow, which in a real valve moves with the signal.
import {
  AdditiveBlending, BufferAttribute, CustomBlending, CylinderGeometry, DoubleSide, LatheGeometry, MeshBasicNodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, TorusGeometry,
  TubeGeometry, CatmullRomCurve3, Vector2, Vector3, Vector4,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs, attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dot, exp, float, length, max, mix, modelWorldMatrix, normalize, normalLocal, normalWorld,
  positionLocal, positionWorld, reflect, smoothstep, uniform, uv, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { follow } from './backdrop-kit.js';
import { onFilm } from './hall.js';
import { mx_noise_float } from './noise.js';

// Where they stand on the amplifier's top, and how far each is turned in its socket, in radians.
export const VALVES = { x: [-1.35, -0.45, 0.45, 1.35], z: 0.12 };
const TURNS = [0.28, -0.12, 0.42, -0.34];
// The socket's height, and everything above it measured from its top: the glass's radius, where
// its straight side starts and ends and how high it is; the two mica discs and their radius; and
// the plate between them.
export const SOCKET = 0.17;
const GLASS = { r: 0.28, from: 0.09, to: 0.93, top: 1.2 };
const MICA = { r: 0.236, low: 0.215, high: 0.885 };
const PLATE = { low: 0.245, high: 0.858, wide: 0.2, deep: 0.105 };
// Where the heat gets out, `[height, strength]`: over the plate, and above and below the lower disc.
const HOT = [[0.94, 1], [0.275, 0.7], [0.165, 0.8]];
// The silvery patch starts this high.
const SILVER = 1.01;

// What each valve hears, as shares of the row of bands: from, to.
const HEARD = [[0, 0.12], [0.12, 0.35], [0.35, 0.62], [0.62, 1]];
// The orange heat: how soon it rises and falls, in seconds, what is there with nothing playing,
// and what a valve's own stretch, the level and a drop add to it.
const HEAT = { warms: 0.35, cools: 0.9, rest: 0.55, heard: 0.3, level: 0.25, drop: 0.9 };
// The blue: the same, and what a rise in its stretch and the beat add to it.
const BLUE = { warms: 0.012, cools: 0.13, rest: 0.05, heard: 0.22, rise: 1.9, beat: [0.35, 0.12, 0.12, 0.12], drop: 2.4 };
// A stretch's recent loudest is forgotten over this many seconds, and is never taken as less
// than LEAST (in the ridge's levels). A level is a rise until it has stood for about RISEN seconds.
const FORGET = 8;
const LEAST = 0.25;
const RISEN = 0.16;

// What the valves keep from frame to frame, apart from how they are drawn.
export const createValveState = () => ({
  heats: [0, 0, 0, 0],
  blues: [0, 0, 0, 0],
  evened: [0, 0, 0, 0],
  loudest: [LEAST, LEAST, LEAST, LEAST],
});

// What a corner of the works is made of.
const STEEL = 0;
const METAL = 1;
const PALE = 2;
const HEATER = 3;

const lathe = (points, around, ...sweep) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), around, ...sweep);
const box = (w, h, d, x, y, z, bevel = 0.008) => new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
const wire = (r, ...points) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 10, r, 6);
// A strip of metal bent round the middle: its radius, foot and top, and where it starts and how
// far round it goes, in radians.
const bent = (r, low, high, from, sweep) => lathe([[r, low], [r, high], [r - 0.009, high], [r - 0.009, low], [r, low]], 14, from, sweep);
// Geometries put together have to have the same attributes, and an index each.
function plain(geometry) {
  const out = geometry.index ? geometry : mergeVertices(geometry);
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  return out;
}

// Everything inside the glass, as `[what it is made of, its geometry]`.
function works() {
  const { low, high, wide, deep } = PLATE;
  const tall = high - low;
  const middle = (low + high) / 2;
  const disc = (y) => lathe([[0, y - 0.006], [MICA.r - 0.004, y - 0.006], [MICA.r, y - 0.003], [MICA.r, y + 0.003], [MICA.r - 0.004, y + 0.006], [0, y + 0.006]], 40);
  return [
    // The plate: a flattened box, wings out to its sides, and the crimped seam down its front.
    [STEEL, box(0.25, tall, deep * 2, 0, middle, 0, 0.04)],
    [STEEL, box(wide * 2, tall - 0.02, 0.022, 0, middle, 0, 0.006)],
    ...[-1, 1].flatMap((s) => [
      [STEEL, box(0.014, tall - 0.01, 0.075, s * wide, middle, 0, 0.005)],
      [STEEL, box(0.018, tall, 0.034, s * 0.021, middle, deep + 0.004, 0.005)],
      [STEEL, box(0.018, tall, 0.034, s * 0.021, middle, -deep - 0.004, 0.005)],
    ]),
    [PALE, disc(MICA.low)], [PALE, disc(MICA.high)],
    // On the upper disc: the bent strips round the hot top of the works, the ends of the rods,
    // and the springs that hold the disc off the glass.
    [METAL, bent(0.07, MICA.high, 1.0, 0.5, 2.3)], [METAL, bent(0.062, MICA.high, 0.985, 3.4, 2.2)],
    ...[-0.15, 0.15].map((x) => [METAL, new CylinderGeometry(0.011, 0.011, 0.075, 8).translate(x, MICA.high + 0.035, 0.02)]),
    [METAL, box(0.04, 0.022, 0.03, 0.1, MICA.high + 0.016, 0.1)], [METAL, box(0.03, 0.026, 0.02, -0.11, MICA.high + 0.018, 0.12)],
    ...[1.45, 3.2, 4.85].map((turn) => [METAL, box(0.075, 0.1, 0.008, 0, 0, 0, 0.003).rotateX(0.16).translate(0, MICA.high + 0.005, MICA.r + 0.01).rotateY(turn)]),
    // Under the lower one: the wires fanning in from the pins, and the bare end of the heater.
    ...[0.2, 1.15, 2.2, 3.3, 4.2, 5.3].map((turn, i) => {
      const [x, z] = [Math.sin(turn), Math.cos(turn)];
      const near = 0.07 + 0.035 * (i % 3);
      return [METAL, wire(0.0075, [x * 0.17, -0.02, z * 0.17], [x * 0.172, 0.05, z * 0.172], [x * (near + 0.03), 0.12 + 0.01 * (i % 2), z * (near + 0.03)], [x * near, MICA.low, z * near])];
    }),
    [HEATER, wire(0.0095, [-0.021, 0.1, 0.03], [-0.02, 0.17, 0.03], [-0.012, 0.194, 0.03], [0, 0.2, 0.03], [0.012, 0.194, 0.03], [0.02, 0.17, 0.03], [0.021, 0.1, 0.03])],
    [HEATER, new CylinderGeometry(0.02, 0.02, 0.026, 12).translate(0, 0.904, 0)],
  ];
}

// The valves for the look being built with the context `c`, lit by `light` (lavalamp-light.js),
// on a top `high` above the table, with what they keep in `state` and drawn with `put(geometry,
// material, order)`. Gives back `{ frame, falls }`: `falls` is the light of all four at a place
// on the amplifier, and `frame` takes `clear`, the seconds after a drop when it is over.
export function createValves(c, light, state, { high, put }) {
  const { day } = light;
  const p = positionLocal;
  // How strong the two glows of each are: the orange, about 0.5 to 2, and the blue, 0 to about 3.
  const heat = uniform(new Vector4());
  const blue = uniform(new Vector4());
  // Their own orange and blue, leaning to the palette's warmest end and its coldest.
  const vivid = (colour) => colour.div(max(max(colour.r, max(colour.g, colour.b)), 0.05));
  const ember = mix(vec3(1, 0.24, 0.025), vivid(c.stops[2]).mul(vec3(1, 0.4, 0.2)), 0.3);
  const violet = mix(vec3(0.012, 0.05, 1), vivid(c.stops[0]).mul(vec3(0.25, 0.3, 1)), 0.12);
  const hottest = vec3(1, 0.5, 0.12);
  // The blue is added after film is made of the rest, because film pales a strong blue to lilac.
  const deep = (x) => violet.mul(exp(x.mul(-1.4)).oneMinus());

  const foot = high + SOCKET;
  // One mesh for each stuff they are made of, each corner knowing which valve it is of.
  const each = (make) => mergeGeometries(VALVES.x.map((x, i) => {
    const geometry = make(TURNS[i]).translate(x, foot, VALVES.z);
    const which = new Float32Array(geometry.attributes.position.count * 4);
    for (let k = i; k < which.length; k += 4) which[k] = 1;
    geometry.setAttribute('ofValve', new BufferAttribute(which, 4));
    return geometry;
  }));
  const ofValve = attribute('ofValve', 'vec4');
  // Of the valve a point is of: how strong its orange and its blue are, where it stands, and a
  // number of its own.
  const here = () => varying(vec4(dot(ofValve, heat), dot(ofValve, blue), dot(ofValve, vec4(...VALVES.x)), dot(ofValve, vec4(1.3, 5.1, 9.7, 14.2))));
  const near = (x, k) => exp(x.mul(x).mul(-k));
  // How thick the blue is at a height: most of it under the upper disc, some over the lower one.
  const gathers = (y) => near(max(float(MICA.high - 0.06).sub(y), 0), 17).add(near(max(y.sub(MICA.low + 0.05), 0), 70).mul(0.55))
    .mul(smoothstep(MICA.low - 0.03, MICA.low + 0.03, y)).mul(smoothstep(MICA.high, MICA.high + 0.1, y).oneMinus());

  // ---- the works -----------------------------------------------------------------------

  let clouds;
  const inside = light.material(() => {
    const at = here();
    const own = varying(attribute('own', 'vec4'));
    const from = p.sub(vec3(at.z, foot, VALVES.z)).toVar();
    const steel = smoothstep(0.4, 0.6, own.w).oneMinus();
    const pale = smoothstep(1.4, 1.6, own.w).mul(smoothstep(2.4, 2.6, own.w).oneMinus());
    const heater = smoothstep(2.4, 2.6, own.w);
    // The orange light out of the plate's two ends, on what is about them.
    let glow = float(0);
    for (const [y, strong] of HOT) {
      const to = vec3(0, y, 0.01).sub(from);
      const far = dot(to, to).toVar();
      glow = glow.add(clamp(dot(normalLocal, to.div(far.sqrt())).mul(0.8).add(0.2), 0, 1).mul(strong).div(far.mul(60).add(0.3)));
    }
    // On the plate itself: a line of it at each end, and slits of it in the seam.
    const end = max(exp(float(PLATE.high).sub(own.y).mul(-70)), exp(own.y.sub(PLATE.low).mul(-55)).mul(0.8));
    const slits = smoothstep(0.004, 0.009, abs(own.x)).oneMinus().mul(smoothstep(PLATE.deep - 0.02, PLATE.deep, own.z)).mul(smoothstep(0.15, 0.4, mx_noise_float(vec3(own.y.mul(7), at.w, 0.5))));
    const leaks = steel.mul(end.mul(near(own.x, 45)).mul(0.9).add(slits.mul(0.5)));
    // The blue on the plate's face, a torn cloud hanging from its upper end.
    const cloud = mx_noise_float(vec3(own.x.mul(7), own.y.mul(5), at.w.add(c.time.mul(0.09)))).add(mx_noise_float(vec3(own.x.mul(17), own.y.mul(11), at.w.add(3))).mul(0.4)).toVar();
    const torn = smoothstep(float(0.25).sub(at.y.mul(0.3)), float(1.05).sub(at.y.mul(0.25)), cloud.add(gathers(own.y).mul(0.8)));
    clouds = steel.mul(torn).mul(gathers(own.y)).mul(at.y).mul(near(own.x.add(at.w.sin().mul(0.1)), 30)).mul(1.5).add(pale.mul(at.y).mul(0.12));
    const grain = mx_noise_float(vec3(own.x.mul(60), own.y.mul(3), own.z.mul(60))).mul(0.12).add(1);
    const albedo = mix(mix(vec3(0.2, 0.19, 0.18), vec3(0.026, 0.025, 0.028), steel), vec3(0.5, 0.45, 0.38), pale).mul(grain);
    return {
      albedo, normal: normalWorld, gloss: 0.06, blur: 0.3, shadows: [],
      plus: ember.mul(at.x).mul(glow.mul(mix(mix(1.7, 0.07, steel), 3, pale)).add(leaks.mul(3)).add(heater.mul(3.2)))
        .add(hottest.mul(heater).mul(at.x).mul(1.6)),
    };
  });
  inside.colorNode = inside.colorNode.add(deep(clouds));
  put(each((turn) => mergeGeometries(works().map(([stuff, geometry]) => {
    const out = plain(geometry);
    const { position } = out.attributes;
    const own = new Float32Array(position.count * 4);
    for (let k = 0; k < position.count; k++) own.set([position.getX(k), position.getY(k), position.getZ(k), stuff], k * 4);
    out.setAttribute('own', new BufferAttribute(own, 4));
    return out;
  })).rotateY(turn)), inside);

  // ---- the glass -----------------------------------------------------------------------

  const outline = [[GLASS.r * 0.84, 0], [GLASS.r * 0.93, 0.025], [GLASS.r * 0.985, 0.06], [GLASS.r, GLASS.from], [GLASS.r, (GLASS.from + GLASS.to) / 2], [GLASS.r, GLASS.to]];
  // The dome, a little squarer in the shoulder than a half ball.
  for (let i = 1; i <= 16; i++) {
    const turn = (i / 16) * (Math.PI / 2);
    outline.push([GLASS.r * Math.max(Math.cos(turn), 0) ** 0.86, GLASS.to + (GLASS.top - GLASS.to) * Math.sin(turn) ** 0.94]);
  }
  // It adds what it shows and hides only what `opacityNode` says.
  const glass = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  {
    const at = here();
    const n = normalize(normalWorld).toVar();
    const v = normalize(cameraPosition.sub(positionWorld)).toVar();
    const y = p.y.sub(foot).toVar();
    // Where across the valve a point is, from -1 at its left edge to 1 at its right.
    const across = dot(n, normalize(cross(vec3(0, 1, 0), v))).toVar();
    const out = abs(across);
    const rim = float(1).sub(clamp(dot(n, v), 0, 1)).toVar();
    const edge = rim.pow(4);
    const round = vec3(p.x.sub(at.z), y, p.z.sub(VALVES.z));
    // Reflections drawn out down the straight side: the lamp's, narrow and bright on the right,
    // and the window's on the left, each with a fainter band beside it.
    const wavers = mx_noise_float(vec3(y.mul(2.6), at.w, 2.2)).mul(0.012);
    const stripe = (x, wide, soft) => smoothstep(wide, wide + soft, abs(across.sub(x).add(wavers))).oneMinus();
    const runs = smoothstep(0.1, 0.17, y).mul(smoothstep(0.9, 1.02, y).oneMinus());
    const thrown = light.colour.mul(light.power);
    const window = light.moon.mul(3).add(light.sky.mul(2));
    const bright = thrown.mul(stripe(0.63, 0.012, 0.02).mul(0.42).add(stripe(0.72, 0.05, 0.03).mul(0.07)))
      .add(window.mul(stripe(-0.66, 0.02, 0.025).mul(0.6).add(stripe(-0.56, 0.04, 0.04).mul(0.16)))).mul(runs);
    const seen = light.shown(positionWorld, reflect(v.negate(), n), 0.1);
    // The blue on the inside of the glass, seen best beside the plate, in patches that spread as
    // it grows stronger.
    const patch = mx_noise_float(vec3(round.x.mul(3.2), y.mul(3.4), round.z.mul(3.2).add(at.w).add(c.time.mul(0.07)))).toVar();
    const wide = smoothstep(float(0.1).sub(at.y.mul(0.45)), float(0.6).sub(at.y.mul(0.3)), patch.add(gathers(y).mul(0.45)));
    const beside = smoothstep(0.62, 0.86, out).mul(smoothstep(0.97, 1, out).mul(0.5).oneMinus()).add(0.05);
    const lit = wide.mul(gathers(y)).mul(beside).mul(at.y).mul(0.85);
    // The orange, caught in the glass about the two ends of the plate.
    const warm = near(y.sub(0.95), 90).mul(0.12).mul(edge.mul(5).add(0.25)).add(near(y.sub(0.13), 90).mul(0.16).mul(edge.mul(4).add(0.5))).mul(at.x);
    // The silvery patch, thin and torn at its lower edge.
    const silver = smoothstep(SILVER, SILVER + 0.06, y.add(mx_noise_float(round.mul(9).add(at.w)).mul(0.04))).mul(0.93).toVar();
    const lip = near(y.sub(SILVER + 0.02), 900).mul(0.12).add(smoothstep(SILVER, GLASS.top, y).oneMinus().mul(0.035));
    // It mirrors the room darkly, with the window and the lamp as two soft spots on the dome.
    const spot = (from, tight) => clamp(dot(n, normalize(from.add(v))), 0, 1).pow(tight);
    const spots = window.mul(spot(vec3(-0.62, 0.42, 0.78), 70).mul(0.75)).add(thrown.mul(spot(normalize(vec3(0, 3, 0).sub(positionWorld)).add(vec3(0, 0.5, 0)), 60).mul(0.3)));
    const mirrored = window.mul(0.3).add(thrown.mul(0.05)).mul(smoothstep(0.35, 1.05, n.y).mul(1.05).add(0.1)).mul(mix(1, 0.3, day)).add(spots).add(edge.mul(window).mul(0.35)).add(ember.mul(at.x).mul(lip));
    const clear = seen.mul(edge.mul(0.7).add(0.05)).add(bright).add(spots.mul(0.5)).add(ember.mul(warm)).add(thrown.mul(0.07).add(window.mul(0.12)).mul(edge));
    glass.colorNode = onFilm(mix(clear, mirrored, silver)).add(deep(lit.add(lip.mul(at.y).mul(0.4))));
    glass.opacityNode = clamp(max(silver.mul(0.93), edge.mul(mix(0.35, 0.5, day)).add(0.03)), 0, 1);
  }
  put(each(() => plain(lathe(outline, 44))), glass, 3);

  // ---- the glow about each ---------------------------------------------------------------

  // A soft card that faces the eye: orange at the two ends of the plate, and blue about the upper
  // part. It is gone by where the card would cut into the top of the case.
  const [WIDE, TALL] = [2.4, 2.6];
  const halo = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  {
    const at = here();
    const centre = cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(dot(ofValve, vec4(...VALVES.x)), foot + 0.6, VALVES.z, 1)));
    const card = positionLocal.xy.sub(vec2(dot(ofValve, vec4(...VALVES.x)), foot));
    halo.vertexNode = cameraProjectionMatrix.mul(vec4(centre.xy.add(card), centre.z.add(0.32), 1));
    const from = uv().sub(0.5).mul(vec2(WIDE, TALL)).toVar();
    const about = (y, wide) => { const d = length(from.sub(vec2(0, y))).div(wide); return smoothstep(0, 1, d.oneMinus()).pow(2.5); };
    const above = smoothstep(-0.72, -0.35, from.y);
    // Less of it before the valve itself, whose plate is to stay dark.
    const clearOf = mix(0.25, 1, smoothstep(GLASS.r * 0.7, GLASS.r * 1.5, abs(from.x)));
    const orange = about(0.34, 0.36).mul(0.3).add(about(-0.42, 0.34).mul(0.3)).add(about(0.05, 1.15).mul(above).mul(clearOf).mul(0.07));
    halo.colorNode = ember.mul(orange).mul(at.x).add(violet.mul(about(0.12, 0.95)).mul(above).mul(clearOf).mul(at.y).mul(0.12)).mul(mix(1, 0.4, day));
  }
  put(each(() => plain(new PlaneGeometry(WIDE, TALL))), halo, 4).frustumCulled = false;

  // ---- how it moves ----------------------------------------------------------------------

  function frame({ dt, since, clear }, { levels }) {
    const { level, beat } = c.signals;
    // All at once on a drop, and gone by the time the last of the goo is.
    const flood = Math.max(1 - since / clear, 0) ** 2;
    HEARD.forEach(([from, to], i) => {
      let most = 0;
      for (let k = Math.floor(from * levels.length); k < to * levels.length; k++) most = Math.max(most, levels[k]);
      state.loudest[i] = Math.max(most, state.loudest[i] * Math.exp(-dt / FORGET), LEAST);
      const share = most / state.loudest[i];
      const rise = Math.max(share - state.evened[i], 0);
      state.evened[i] = follow(state.evened[i], share, dt, RISEN);
      const warm = HEAT.rest + HEAT.heard * share * share + HEAT.level * level.value + HEAT.drop * flood;
      state.heats[i] = follow(state.heats[i], warm, dt, warm > state.heats[i] ? HEAT.warms : HEAT.cools);
      const cold = BLUE.rest + BLUE.heard * share * share + BLUE.rise * rise + BLUE.beat[i] * beat.value + BLUE.drop * flood;
      state.blues[i] = follow(state.blues[i], cold, dt, cold > state.blues[i] ? BLUE.warms : BLUE.cools);
    });
    heat.value.fromArray(state.heats);
    blue.value.fromArray(state.blues);
  }

  let falls = vec3(0);
  VALVES.x.forEach((x, i) => {
    const to = vec3(x, high + 0.6, VALVES.z).sub(p);
    const share = 'xyzw'[i];
    falls = falls.add(ember.mul(heat[share]).add(violet.mul(blue[share]).mul(0.55)).div(dot(to, to).mul(5).add(0.55)));
  });

  return { frame, falls: falls.mul(0.5) };
}
