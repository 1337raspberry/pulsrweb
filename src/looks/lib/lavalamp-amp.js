// The amplifier beside the lava lamp: a valve amplifier with a brushed face, wooden ends and
// two live level meters, the left channel's and the right's, and on top of it four glowing
// valves in front of two transformer cans. Each valve glows with a quarter of the spectrum.
import {
  CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicNodeMaterial, PlaneGeometry, TorusGeometry, Vector2,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  abs, atan, clamp, dot, exp, float, length, max, mix, normalize, normalLocal, normalWorld, positionLocal, smoothstep, texture, uniform, vec2, vec3,
} from 'three/tsl';
import { onFilm } from './hall.js';
import { lettering, shadeOf } from './lavalamp-badge.js';
import { ASPECT, dial, paperOf, scaleSheet } from './lavalamp-dial.js';
import { REST, createChannels, swing } from './lavalamp-needles.js';
import { AMP, DROP } from './lavalamp-sizes.js';
import { SOCKET, VALVES, createValveState, createValves } from './lavalamp-valves.js';
import { mx_noise_float } from './noise.js';

const { at: AT, turn: TURN } = AMP;
const [WIDE, HIGH, DEEP] = AMP.size;

// The case stands on feet this high; its wooden ends are this thick, and keep this much of
// their own colour under a coloured light.
const FEET = 0.12;
const END = 0.17;
const WOOD_KEEPS = 0.72;
// The face, and the parts on it, from the amplifier's own middle.
const FACE = DEEP / 2;
const METER = { high: 0.9, y: 0.96, x: [-1.22, 0.36] };
const KNOB = { x: 1.62, y: 0.94, r: 0.3 };
const SMALL = { x: [-0.26, 0.09, 0.44], y: 0.29, r: 0.09 };
const SWITCHES = [0.77, 1.0];
// The name stands under the first meter: its middle, how much of the face its shade is worked
// out for, and the strip of glass it is cut out of where it is lit from behind.
const NAME = { x: METER.x[0], y: 0.288, round: [1.8, 0.4] };
// The way the volume knob points, in radians from upright.
const VOLUME = 0.9;

// The cans: the middle of each on the top, and its size.
const CANS = [
  { at: [-0.95, -0.98], size: [1.35, 0.95, 0.95] },
  { at: [0.95, -0.98], size: [1.35, 0.95, 0.95] },
];

// Its shape as the light meets it, for shadows: the case, then the cans.
const onTable = ([x, z]) => [AT[0] + x * Math.cos(TURN) + z * Math.sin(TURN), AT[2] - x * Math.sin(TURN) + z * Math.cos(TURN)];
export const ampSolids = [
  { at: [AT[0], HIGH / 2 + 0.02, AT[2]], half: [WIDE / 2, HIGH / 2 - 0.02, DEEP / 2], turn: TURN },
  ...CANS.map(({ at, size }) => {
    const [x, z] = onTable(at);
    return { at: [x, HIGH + size[1] / 2, z], half: size.map((s) => s / 2), turn: TURN };
  }),
];

// A drop throws the needles at the far pin this hard (scales a second), the second a little
// after the first, and they hang there for so many seconds, driven at this place on the scale.
const SLAM = { kick: [26, 22.9], hold: 0.45, at: 1.5 };

// What the amplifier keeps from frame to frame, apart from how it is drawn: its needles and
// its valves' glows, and what they were lately given.
export const createAmpState = () => ({
  channels: createChannels(),
  needles: [0, 1].map(() => ({ at: REST, speed: 0 })),
  valves: createValveState(),
});

const box = (w, h, d, x, y, z, bevel = 0.03) => new RoundedBoxGeometry(w, h, d, 2, Math.min(bevel, w / 2.1, h / 2.1, d / 2.1)).translate(x, y, z);
// Turned to stand out of the face at `x`, `y`.
const facing = (geometry, x, y, z) => geometry.rotateX(Math.PI / 2).translate(x, y, z);
const lathe = (points, around = 40) => new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), around);
// Geometries put together have to have the same attributes, and an index each.
function plain(geometry) {
  const out = geometry.index ? geometry : mergeVertices(geometry);
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  return out;
}
const together = (list) => mergeGeometries(list.map(plain));

// The amplifier for the look being built with the context `c`, lit by `light`
// (lavalamp-light.js), with what it keeps in `state`. Gives back `{ group, frame, dispose }`.
export function createAmp(c, light, state) {
  const group = new Group();
  group.position.set(...AT);
  group.rotation.y = TURN;
  const { day } = light;
  const p = positionLocal;
  const made = [];
  const put = (geometry, material, order = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    group.add(mesh);
    made.push(geometry, material);
    return mesh;
  };

  // Where the two needles stand, and how bright the bulbs behind the dials are.
  const needles = state.needles.map(({ at }) => uniform(at));
  const bulbs = uniform(0.6);
  // The pilot lamp's colour.
  const brightest = (colour) => max(max(colour.r, max(colour.g, colour.b)), 0.05);
  const jewel = c.stops[0].div(brightest(c.stops[0]));

  // The valves, and their light on the case near them.
  const valves = createValves(c, light, state.valves, { high: HIGH, put });
  const warmth = valves.falls;

  // ---- the case ------------------------------------------------------------------------

  const inner = WIDE - END * 2;
  // Ends of walnut, the grain running front to back.
  const walnut = light.material(() => {
    const wander = mx_noise_float(vec3(p.z.mul(0.5), p.y.mul(2.2), p.x.sign().mul(3)));
    const rings = mx_noise_float(vec3(p.z.mul(0.35), p.y.mul(6).add(wander.mul(1.9)), p.x.sign().mul(5)));
    const pores = mx_noise_float(vec3(p.z.mul(2), p.y.mul(48), p.x.mul(20)));
    const tone = mix(vec3(0.085, 0.042, 0.024), vec3(0.22, 0.12, 0.066), smoothstep(-0.5, 0.5, rings)).mul(pores.mul(0.2).add(1));
    return { albedo: tone.mul(mix(1, 1.5, day)), normal: normalWorld, gloss: 0.045, blur: 0.25, shadows: [], keeps: WOOD_KEEPS };
  });
  put(together([-1, 1].map((side) => box(END, HIGH - 0.06, DEEP + 0.06, side * (WIDE - END) / 2, (HIGH + 0.06) / 2, 0, 0.04))), walnut);

  // The name, and the shade it throws about itself.
  const name = lettering();
  const shade = shadeOf(name, ...NAME.round);
  const shaded = texture(shade, p.xy.sub(vec2(NAME.x, NAME.y)).div(vec2(...NAME.round)).add(0.5)).r;

  // How far a point of the face is outside the meter at `x`.
  const offMeter = (x) => length(max(abs(p.xy.sub(vec2(x, METER.y))).sub(vec2(METER.high * ASPECT / 2, METER.high / 2)), 0));
  const offRound = (x, y, r) => max(length(p.xy.sub(vec2(x, y))).sub(r), 0);
  // The face, brushed along its length: streaks that tilt each line of it a little.
  const face = light.material(() => {
    const line = mx_noise_float(vec3(p.x.mul(0.5), p.y.mul(150), 1.3)).add(mx_noise_float(vec3(p.x.mul(1.7), p.y.mul(61), 6.1)).mul(0.7)).toVar();
    // Each thing on it sits in a slight shade of its own, and the dials spill light round them.
    let open = float(1);
    let spill = float(0);
    for (const x of METER.x) {
      const out = offMeter(x).toVar();
      open = open.mul(exp(out.mul(-14)).mul(0.5).oneMinus());
      spill = spill.add(exp(out.mul(-7)));
    }
    open = open.mul(exp(offRound(KNOB.x, KNOB.y - 0.03, KNOB.r).mul(-11)).mul(0.6).oneMinus());
    for (const x of SMALL.x) open = open.mul(exp(offRound(x, SMALL.y - 0.015, SMALL.r).mul(-20)).mul(0.55).oneMinus());
    open = open.mul(shaded.mul(0.9).oneMinus());
    // The volume knob's scale: eleven dots over three quarters of a turn.
    const from = p.xy.sub(vec2(KNOB.x, KNOB.y));
    const each = (Math.PI * 1.5) / 10;
    const cell = atan(from.x, from.y).div(each).round().clamp(-5, 5).mul(each);
    const spot = smoothstep(0.012, 0.02, length(from.sub(vec2(cell.sin(), cell.cos()).mul(KNOB.r + 0.075)))).oneMinus();
    const albedo = mix(vec3(0.62, 0.59, 0.54), vec3(0.06), spot.mul(0.85)).mul(line.mul(0.07).add(1)).toVar();
    return {
      albedo, normal: normalize(normalWorld.add(vec3(0, line.mul(0.045), 0))), metal: 0.8, blur: 0.55, open, shadows: [],
      plus: c.stops[2].mul(spill).mul(bulbs).mul(0.05).mul(albedo),
    };
  });
  put(box(inner, HIGH - FEET, 0.1, 0, (HIGH + FEET) / 2, FACE - 0.05, 0.02), face);

  // Knobs, bezels and switches: bright turned metal.
  const knob = (x, y, r, deep) => facing(lathe([
    [r * 1.04, 0], [r * 1.04, 0.02], [r, 0.035], [r * 0.97, deep - 0.025], [r * 0.92, deep], [r * 0.6, deep - 0.006], [0, deep - 0.006],
  ]), x, y, FACE);
  const bezel = (x) => {
    const w = METER.high * ASPECT;
    const h = METER.high;
    const t = 0.055;
    const d = 0.09;
    const z = FACE + d / 2 - 0.01;
    return [
      ...[1, -1].map((s) => box(w + t * 2, t, d, x, METER.y + (s * (h + t)) / 2, z, 0.02)),
      ...[1, -1].map((s) => box(t, h + t, d, x + (s * (w + t)) / 2, METER.y, z, 0.02)),
    ];
  };
  const bright = light.material(() => {
    // A dark line on the volume knob, for where it points.
    const from = p.xy.sub(vec2(KNOB.x, KNOB.y));
    const along = from.x.mul(Math.sin(VOLUME)).add(from.y.mul(Math.cos(VOLUME)));
    const side = abs(from.x.mul(Math.cos(VOLUME)).sub(from.y.mul(Math.sin(VOLUME))));
    const mark = smoothstep(0.012, 0.02, side).oneMinus().mul(smoothstep(0.1, 0.12, along)).mul(smoothstep(0.25, 0.27, along).oneMinus()).mul(smoothstep(FACE + 0.15, FACE + 0.17, p.z));
    return { albedo: mix(vec3(0.74, 0.7, 0.63), vec3(0.03), mark), normal: normalWorld, metal: 1, blur: 0.3, shadows: [], plus: warmth.mul(0.12) };
  });
  const switches = SWITCHES.flatMap((x) => [
    facing(new CylinderGeometry(0.075, 0.075, 0.03, 24), x, SMALL.y, FACE + 0.015),
    new CylinderGeometry(0.036, 0.02, 0.2, 16).rotateX(Math.PI / 2 - 0.5).translate(x, SMALL.y + 0.04, FACE + 0.1),
  ]);
  put(together([
    ...METER.x.flatMap(bezel), knob(KNOB.x, KNOB.y, KNOB.r, 0.24), ...SMALL.x.map((x) => knob(x, SMALL.y, SMALL.r, 0.15)), ...switches,
    // The rings of the valves' sockets.
    ...VALVES.x.map((x) => new TorusGeometry(0.284, 0.014, 10, 40).rotateX(Math.PI / 2).translate(x, HIGH + SOCKET * 0.72, VALVES.z)),
    // The pilot lamp's ring, and a thin trim along the front of the top.
    new TorusGeometry(0.06, 0.018, 12, 28).translate(KNOB.x, SMALL.y, FACE + 0.01),
    box(inner, 0.03, 0.05, 0, HIGH + 0.01, FACE - 0.06, 0.012),
  ]), bright);
  const pilot = new MeshBasicNodeMaterial();
  pilot.colorNode = onFilm(jewel.mul(bulbs).mul(2.2));
  put(facing(lathe([[0.052, 0], [0.045, 0.03], [0.025, 0.05], [0, 0.056]], 20), KNOB.x, SMALL.y, FACE + 0.005), pilot);

  // The name, in polished gold. It shows the dial over it, and the window as a line of light along
  // its turns.
  const gold = light.material(() => {
    const { vivid } = paperOf(c.stops[2]);
    const n = normalWorld;
    const facingOf = (x, y, z, sharp) => clamp(dot(n, normalize(vec3(x, y, z))), 0, 1).pow(sharp);
    const catches = light.moon.mul(mix(5, 1.6, day)).add(light.sky).mul(facingOf(-0.45, 0.5, 0.75, 7))
      .add(vivid.mul(bulbs).mul(clamp(n.y.sub(0.1), 0, 1)).mul(0.75));
    // It has a room of its own to show too, lit warm whatever the palette, or a cold one would
    // turn it green: a soft light in front, a sharp one over it, and dark between them.
    const soft = facingOf(0.1, 0.25, 1, 5).mul(0.3);
    const sharp = facingOf(-0.2, 0.62, 0.76, 26).mul(1.5);
    const shown = vec3(1, 0.9, 0.76).mul(soft.add(sharp)).mul(mix(bulbs.mul(0.55).add(0.35), 0.45, day));
    const albedo = vec3(1, 0.7, 0.3);
    return { albedo, normal: n, metal: 1, gloss: 0.1, blur: 0.22, shadows: [], plus: warmth.mul(0.12).add(catches).add(shown).mul(albedo) };
  });
  put(name.translate(NAME.x, NAME.y, FACE), gold);

  // The top, the cans, the feet and the sockets: dark enamel.
  const enamel = light.material(() => {
    const onTop = smoothstep(0.7, 0.95, normalLocal.y).mul(smoothstep(HIGH + 0.01, HIGH + 0.05, p.y).oneMinus());
    let open = float(1);
    for (const { at: [x, z], size } of CANS) {
      const out = length(max(abs(p.xz.sub(vec2(x, z))).sub(vec2(size[0] / 2, size[2] / 2)), 0));
      open = open.mul(mix(1, exp(out.mul(-6)).mul(0.7).oneMinus(), onTop));
    }
    const fleck = mx_noise_float(p.mul(34)).mul(0.12).add(1);
    return {
      albedo: mix(vec3(0.045), vec3(0.075), day).mul(fleck), normal: normalWorld, open, gloss: 0.06, blur: 0.32, shadows: ampSolids.slice(1),
      plus: warmth.mul(vec3(1, 0.8, 0.7)).mul(0.05),
    };
  });
  const cans = CANS.flatMap(({ at: [x, z], size: [w, h, d] }) => [box(w, h, d, x, HIGH + h / 2, z, 0.09), box(w + 0.1, 0.05, d + 0.1, x, HIGH + 0.03, z, 0.02)]);
  const feet = [-1, 1].flatMap((x) => [-1, 1].map((z) => new CylinderGeometry(0.17, 0.14, FEET + 0.04, 24).translate(x * (WIDE / 2 - 0.5), (FEET + 0.04) / 2, z * (DEEP / 2 - 0.4))));
  const sockets = VALVES.x.map((x) => lathe([[0.33, 0], [0.33, 0.035], [0.3, 0.05], [0.285, 0.05], [0.275, SOCKET - 0.01], [0.26, SOCKET], [0, SOCKET]]).translate(x, HIGH, VALVES.z));
  put(together([box(inner, HIGH - FEET - 0.02, DEEP - 0.1, 0, (HIGH + FEET) / 2, -0.05, 0.02), ...cans, ...feet, ...sockets]), enamel);

  // ---- the meters ----------------------------------------------------------------------

  const sheet = scaleSheet();
  METER.x.forEach((x, i) => {
    const paper = new MeshBasicNodeMaterial();
    paper.colorNode = onFilm(dial(light, { sheet, place: needles[i], bulbs, tint: c.stops[2], n: normalWorld }));
    put(new PlaneGeometry(METER.high * ASPECT, METER.high).translate(x, METER.y, FACE + 0.012), paper);
  });

  // ---- how it moves --------------------------------------------------------------------

  // `heard` says whether any sound is arriving, and `since` is the seconds since the last drop.
  function frame({ dt, heard, since }, ridge) {
    const { level, beat } = c.signals;
    const places = state.channels.read(heard ? ridge.raw : null, dt);
    state.needles.forEach((needle, i) => {
      if (since === 0) needle.speed = SLAM.kick[i];
      swing(needle, since < SLAM.hold ? SLAM.at : places[i], dt);
      needles[i].value = needle.at;
    });
    valves.frame({ dt, since, clear: DROP.clear }, ridge);
    bulbs.value = 0.62 + 0.13 * level.value + 0.5 * Math.exp(-since * 3);
  }

  return {
    group, frame,
    dispose() {
      for (const thing of made) thing.dispose();
      sheet.dispose();
      shade.dispose();
    },
  };
}
