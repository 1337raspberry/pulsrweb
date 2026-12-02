// The ridge as one sheet of liquid metal, for line styles: a skin joins every row to the
// next, smooth across the joins, and mirrors a made-up studio (or the backdrop's picture,
// where there is one). The material follows the liquid metal of Adam Chernick's Codevember
// 2026 "Melt" (MIT): a room of lights brighter than white, a Fresnel tint, and a thin film
// of oil as a second finish.
import { DoubleSide, Group, InstancedMesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  abs, cameraPosition, cameraViewMatrix, clamp, cos, cross, dFdx, dFdy, dot, exp, float, instanceIndex, int, max, min, mix, modelWorldMatrix, normalize, positionGeometry, reflect, round,
  select, sin, smoothstep, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { BLUR, signal, smoothLevel } from './line-kit.js';
import { flatSheet, meshOver, rowsOver } from './metal-views.js';
import { swellAt } from './swell.js';

// As the ridge colours its rows: the share of a row's rise that reaches the last stop.
const GRADIENT_TOP = 0.6;
// In an apron: how many rows forward a point of level 1 reaches before it has sunk into
// the calm, and how many the lowest does.
export const APRON_REACH = 6;
export const APRON_LEAST = 0.75;
// The apron's rows nearest its front edge that always lie calm, so the sheet is level where
// it ends and meets whatever it lies on without a crease.
export const APRON_CALM = 4;
// The smoothing the sheet gives its levels, for the ridge's surface worked out in ordinary
// code (scene/surface.js): the blur along a row that `smoothLevel` applies, each row then
// averaged 1-2-1 with the rows either side, and the scene's apron and ebb honoured.
export const METAL_SURFACE = { blur: BLUR, across: true, apron: true };
// Where the key light stands, in the world, and the softbox, high over the far end.
export const KEY = [-0.3, 0.85, -0.45];
const BOX = [0, 0.95, -0.3];
// How bright the metal is in the deepest valleys, where the peaks round it shade it.
const VALLEY = 0.55;
// Below this level the sheet is calm metal, as the sea it lies on is, which mirrors more
// of what is round it than the coloured metal of the peaks.
const CALM = 0.04;
const CALM_SHEEN = 0.3;
const CALM_LIGHT = 0.6;
// The calm's sheen of the key light: how tight it is, and how bright.
const CALM_GLINT_POWER = 12;
const CALM_GLINT = 0.12;
// The calm sky's pale band: how far up from the horizon it reaches, as the upward part of a
// direction, and how strongly it lifts the background.
const SKY_BAND = 0.12;
const SKY_LIFT = 0.08;

// The studio the metal stands in, seen along the direction `d`: dark, with a glow along the
// horizon, a softbox overhead, a thin bar of light all the way round and two upright strips
// in the palette's colours. On a light background it is a white room with the same things
// in ink, so the metal still has something to show.
export const studio = (c, d) => {
  const [low, mid, high] = c.stops;
  const y = d.y;
  const heading = normalize(vec2(d.x, d.z).add(vec2(1e-4, 0)));
  const up = smoothstep(0, 0.8, y);
  const down = smoothstep(0, 0.35, y.negate());
  const glow = exp(y.sub(0.04).div(0.2).pow(2).negate());
  const dark = mix(mix(mix(c.background, mid, 0.3).mul(0.5), c.background.mul(0.12), down), c.background.mul(0.2), up)
    .add(mix(c.background, mid, 0.6).mul(glow.mul(0.55)));
  const pale = mix(mix(mix(c.background, vec3(1), 0.7), mix(c.background, c.ink, 0.75), down), mix(c.background, c.ink, 0.5), up);
  // A small hot face in a wide soft spill: flats that happen to face it show a pool of
  // light, as a mirror floor shows a lamp, instead of going white all over.
  const facing = dot(d, normalize(vec3(...BOX)));
  const box = smoothstep(0.972, 0.988, facing).add(smoothstep(0.86, 1, facing).pow(2).mul(0.07));
  // The bar: a hairline of light a little above the horizon.
  const bar = exp(y.sub(0.2).div(0.026).pow(2).negate());
  // The strips: upright, far off to the left and right of where the ridge runs to.
  const band = smoothstep(0.02, 0.1, y).mul(smoothstep(0.75, 0.5, y)).mul(smoothstep(0.1, -0.2, heading.y));
  const left = smoothstep(0.09, 0.03, abs(heading.x.add(0.62))).mul(band);
  const right = smoothstep(0.07, 0.02, abs(heading.x.sub(0.5))).mul(band);
  const key = mix(high, vec3(1), 0.75);
  const lights = key.mul(box.mul(5)).add(mix(low, high, heading.x.mul(0.5).add(0.5)).mul(bar.mul(4))).add(low.mul(left.mul(5))).add(high.mul(right.mul(4.5)));
  // In the white room the strips are broad dark flags, as a photographer stands black cards
  // round polished metal to give it edges.
  const flags = smoothstep(0.3, 0.1, abs(abs(heading.x).sub(0.6))).mul(smoothstep(-0.05, 0.08, y)).mul(smoothstep(0.9, 0.55, y));
  const card = mix(c.ink, mix(low, high, heading.x.mul(0.5).add(0.5)), 0.35).mul(0.55);
  const inked = mix(pale, card, clamp(bar.add(flags), 0, 1).mul(0.9)).add(vec3(box.mul(0.7)));
  return mix(dark.add(lights), inked, c.light);
};

// How far liquid metal leans as it swells: the peaks of the sheet, and a calm level of it,
// which is almost a mirror.
const RIPPLE = 0.02;
const CALM_RIPPLE = 0.005;

// How far the surface of liquid metal at the world point `world` leans as it ripples, more
// with the bass: added to its normal. `strength` is how far at the most. For the fragment
// stage.
export const ripple = (c, world, strength = RIPPLE) => {
  const swell = signal(c, 'bass').mul(0.7).add(0.3).mul(mix(1, 0.3, c.still));
  const lean = swellAt(vec2(world.x, world.z), c.time);
  return vec3(lean.x, 0, lean.y).mul(swell.mul(strength));
};

// The key light's glint along `bounce`, brighter on the beat; none on a light background.
const glintOf = (c, bounce) => dot(bounce, normalize(vec3(...KEY))).max(0).pow(90).mul(signal(c, 'beat').mul(1.2).add(1)).mul(c.light.oneMinus());

// How the metal answers: its own colour `tint` head on, white at a glance.
const bodyOf = (tint, ndv) => mix(mix(tint, vec3(1), 0.45), vec3(1), float(1).sub(ndv).pow(5));

// Calm liquid metal lying level at the world point `world`, as a sea of it is and as the
// sheet is wherever it lies flat on one: rippled, and a paler shade of the palette's
// lowest colour. `show({ n, bounce })` is what it mirrors, from its normal `n` and
// the way the eye's ray leaves it. `from` is where the eye is: the camera the picture is
// drawn for, unless a picture of the surroundings is being taken from somewhere else.
// `lean`, if given, tilts the surface further, as a ring passing through it does.
export function calmMetal(c, world, show, { from = c.camera.position, lean = null } = {}) {
  const eye = normalize(from.sub(world));
  const tilt = lean ? ripple(c, world, CALM_RIPPLE).add(lean) : ripple(c, world, CALM_RIPPLE);
  const n = normalize(vec3(0, 1, 0).add(tilt));
  const bounce = reflect(eye.negate(), n);
  const ndv = clamp(dot(n, eye), 0, 1);
  // On a light background it is darker and keeps its own colour, or it would mirror the
  // pale sky to white.
  const body = bodyOf(mix(c.stops[0], vec3(1), c.light.oneMinus().mul(CALM_SHEEN)), ndv).mul(mix(1, CALM_LIGHT, c.light));
  // The key light is a soft sheen on the calm rather than the sharp glint of the peaks: a
  // sharp one picks out each crest of the ripples, which repeat, as a lattice of sparks.
  const sheen = dot(bounce, normalize(vec3(...KEY))).max(0).pow(CALM_GLINT_POWER).mul(CALM_GLINT)
    .mul(signal(c, 'beat').mul(1.2).add(1)).mul(c.light.oneMinus());
  return show({ n, bounce }).mul(body).add(vec3(sheen));
}

// The sky over a calm sea of the metal, seen along the direction `d`: the palette's
// background, lifting to a pale band along the horizon. For whatever mirrors the sky from
// somewhere other than the camera, where a sky painted on the screen means nothing.
export const calmSky = (c, d) => {
  const pale = mix(mix(c.background, mix(c.stops[1], vec3(1), 0.5), SKY_LIFT), mix(c.background, vec3(1), 0.55), c.light);
  return mix(c.background, pale, exp(d.y.div(SKY_BAND).pow(2).negate()));
};

// How much of its height a row keeps under an ebb of `ebb` rows at the far end: 1 clear of
// the ebb, easing to 0 at the far end, so the furthest row drawn is level. As `ebbAt` in
// scene/surface.js, which the two must agree with: `depth` is the row's as `rowAt` has it,
// `shown` how many rows are drawn, `away` whether rows flow away from the camera.
const ebbOf = (depth, shown, away, ebb) => {
  const beyond = select(away, shown.sub(2).sub(depth), depth);
  const t = clamp(beyond.div(ebb), 0, 1);
  return t.mul(t).mul(float(3).sub(t.mul(2)));
};

// What a line style gives back to be the metal. `film` lays the film of oil over it.
//
// In a scene, `c.scene` may change the sheet (each is optional):
// - `apron`: how many rows' depth of calm metal lies in front of the live row, the live
//   row's peaks rounded off into it, so the ridge rises out of the sheet rather than ending
//   in a cut face. Only where the rows flow away from the camera.
// - `ebb`: how many rows at the far end ease down to level, so the sheet sinks into the
//   ground there instead of fading away.
// - `mirror({ n, room })`: what the sheet shows of its surroundings from its normal `n` and
//   what it would show otherwise, `room`; the sheet's `plain` material is then the same
//   sheet without it, and `reader(mesh, plain)` is told of each sheet that reads it. A
//   scene with a mirror is a sea of the same metal: where the sheet lies level it is the
//   sea's calm metal (`calmMetal`), and its rows sink into the sea rather than fade.
// - `shade(position)`: how dark, 0 to 1, things over it make a world point of the sheet.
// - `haze(colour)`: the sheet's colour as the air between shows it, far from the camera.
// - `sky(d)`: what the scene's sky shows along the direction `d`, from anywhere: what the
//   sheet mirrors, wherever it is not level enough to mirror what stands over it.
export function metalSkin(c, { film = false } = {}) {
  // The sheet may be put on in another view, for inspecting it (see metal-views.js).
  const view = c.inspect?.sheet ?? 'metal';
  if (view === 'lines') return {};
  const { apron = 0, ebb = 0, mirror = null, shade: shadow = null, reader = null, haze = null, sky = null } = c.scene ?? {};
  const last = c.points - 1;
  const A = apron;
  const away = c.u.flow.lessThan(0.5);
  // For a moment after a cut the ridge hides its newest history row: the sheet then runs
  // from the live row straight to the one after, and the hidden row's own strip folds away.
  const hidden = c.rowAt(int(1)).shown.not();
  const end = max(int(round(c.u.rows)).sub(1), 0);
  const nextOf = (k) => min(select(k.equal(0).and(hidden), int(2), k.add(1)), end);
  const prevOf = (k) => max(select(k.equal(2).and(hidden), int(0), k.sub(1)), 0);
  // The sheet's level at point `j` of row `k`: the row's own, smoothed along it and with
  // the rows either side, so neither the grain along a row nor the step from one row to
  // the next leaves a crease.
  // The sheet's own rows, counted from its front edge: the apron's first, `A` of them, each
  // the live row moved a row's depth further forward and sunk further, then the ridge's.
  // Flowing towards the camera the apron's strips fold away and the live row is the edge.
  const nextV = (v) => select(v.lessThan(A), v.add(1), nextOf(v.sub(A)).add(A));
  const before = (v) => (A ? select(away, max(v.sub(1), 0), int(A)) : max(v.sub(1), 0));
  const prevV = (v) => select(v.lessThanEqual(A), before(v), prevOf(max(v.sub(A), 0)).add(A));
  const rowOf = (v) => {
    const r = c.rowAt(max(v.sub(A), 0));
    return A ? { ...r, z: r.z.add(float(max(int(A).sub(v), 0)).mul(c.u.spacing)) } : r;
  };
  // In the apron each point of the live row has a rounded front of its own, reaching
  // further forward the higher it stands, so a peak is as steep in front as at its sides
  // and the rest of the apron lies calm.
  const along = (v, j) => {
    const level = smoothLevel(c, j, 1, c.rowAt(max(v.sub(A), 0)));
    if (!A) return level;
    const ahead = float(max(int(A).sub(v), 0));
    const t = clamp(ahead.div(min(level.mul(APRON_REACH).add(APRON_LEAST), Math.max(A - APRON_CALM, 1))), 0, 1);
    const front = t.mul(t).oneMinus();
    return level.mul(front).mul(front);
  };
  // How much of its height the sheet keeps at its row `v`, under the ebb.
  const drawn = max(round(c.u.rows), 1);
  const kept = (v) => ebbOf(rowOf(v).depth, drawn, away, ebb);
  const mixed = (v, j) => along(prevV(v), j).add(along(v, j).mul(2)).add(along(nextV(v), j)).div(4);
  const sheetLevel = (v, j) => (ebb > 0 ? mixed(v, j).mul(kept(v)) : mixed(v, j));
  const levelAt = (k, j) => sheetLevel(k.add(A), j);
  const point = (v, j) => {
    const r = rowOf(v);
    return c.place(c.alongAt(j), sheetLevel(v, j).mul(r.rise), r);
  };

  // Each instance joins row `k` (its top edge) to the next (its bottom edge). A vertex
  // takes its normal from its neighbours along its row and from the rows either side of
  // it, so the two strips that meet at a row agree there.
  const top = positionGeometry.y.greaterThan(0);
  const strip = int(instanceIndex);
  const gone = strip.equal(A + 1).and(hidden).or(strip.lessThan(A).and(away.not()));
  const k = select(top, strip, nextV(strip)).toVar();
  const i = c.index;
  const r = rowOf(k);
  const level = sheetLevel(k, i).toVar();
  const here = c.place(c.alongAt(i), level.mul(r.rise), r).toVar();
  const run = point(k, min(i.add(1), last)).sub(point(k, max(i.sub(1), 0)));
  const across = point(prevV(k), i).sub(point(nextV(k), i));
  const crossed = cross(across, run);
  // Where two rows stand in one place there is no slope to read: the shape's own up.
  const lifted = c.place(c.alongAt(i), level.mul(r.rise).add(0.05), r).sub(here);
  const normal = modelWorldMatrix.mul(vec4(select(crossed.length().lessThan(1e-7), lifted, crossed), 0)).xyz.normalize();
  const world = modelWorldMatrix.mul(vec4(here, 1)).xyz;

  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = select(gone, vec3(0), here);

  const vNormal = varying(normal);
  const vWorld = varying(world);
  // The point's level, how strongly its row is drawn, and how near and how far it is. A row
  // in the ebb sinks rather than fades: it is drawn more strongly the further it has sunk.
  const told = varying(vec4(level, ebb > 0 ? mix(1, r.fade, kept(k)) : r.fade, r.near, r.far));
  const age = varying(r.age);
  const height = told.x;
  const fade = told.y;
  const tint = c.tintOf({ t: clamp(height.div(GRADIENT_TOP), 0, 1), height, fade, age, near: told.z, far: told.w });

  // The surface at this pixel as an eye at `from` sees it: the sheet's normal, rippled a
  // little as liquid is, more with the bass, and turned to face the eye; what it mirrors,
  // and the metal it is.
  const seenFrom = (from) => {
    const eye = normalize(from.sub(vWorld));
    const leaning = normalize(normalize(vNormal).add(ripple(c, vWorld)));
    const n = select(dot(leaning, eye).lessThan(0), leaning.negate(), leaning);
    const ndv = clamp(dot(n, eye), 0, 1);
    const bounce = reflect(eye.negate(), n);

    // What it mirrors: under a scene's sky, the sky along the way the reflected ray leaves.
    // A backdrop's picture is otherwise read as a ball of the same metal would show it: the
    // way the ray leaves, as the camera sees it, picks the point of the picture. A little of
    // the studio's light stays on top, so the metal keeps its glints.
    const room = studio(c, bounce);
    const pictured = () => {
      const leaving = cameraViewMatrix.mul(vec4(bounce, 0)).xyz;
      return c.groundAt(vec2(leaving.x.mul(0.5).add(0.5), leaving.y.mul(-0.5).add(0.5)).clamp(0.002, 0.998));
    };
    // Metal deepens what it mirrors; a light picture is left as it is and shares the sheet
    // with the room's dark cards, or the whole would go white.
    const deepened = (shown) => mix(shown.mul(shown.mul(1.6).add(0.9)).add(room.mul(0.3)), mix(shown, room, 0.5), c.light);
    const seen = sky ? deepened(sky(bounce)) : c.groundAt ? deepened(pictured()) : room;
    const glint = glintOf(c, bounce);

    // How the metal answers: its own colour head on, white at a glance. Under the film of
    // oil the colour runs with the angle instead, and drifts slowly over the sheet.
    const edge = float(1).sub(ndv).pow(5);
    const body = bodyOf(tint, ndv);
    const phase = ndv.mul(2.6)
      .add(sin(vWorld.x.mul(1.3).add(vWorld.y.mul(1.9)).add(c.time.mul(0.2))).mul(0.45))
      .add(sin(vWorld.z.mul(1.7).sub(vWorld.y)).mul(0.3));
    const rainbow = vec3(cos(phase.mul(6.283)), cos(phase.add(0.33).mul(6.283)), cos(phase.add(0.67).mul(6.283))).mul(0.5).add(0.5);
    const oiled = mix(rainbow.mul(0.9).add(0.1), tint, 0.15).mul(mix(0.6, 1, edge));
    // Valleys sit in the shade of the peaks round them.
    const shade = mix(VALLEY, 1, smoothstep(0, 0.22, height));
    const metal = (shown) => shown.mul(film ? oiled : body).mul(shade).add(vec3(glint));
    return { n, seen, metal };
  };
  // Under things standing over it, the metal darkens.
  const darkened = (colour) => (shadow ? colour.mul(mix(1, 0.3, shadow(vWorld))) : colour);
  const { n, seen, metal } = seenFrom(c.camera.position);
  const viewed = (colour) => {
    if (view === 'grid') return meshOver(c, colour, { strip, apron: A });
    if (view === 'mesh') return meshOver(c, flatSheet(c, height), { strip, apron: A });
    return colour;
  };
  let plain = null;
  if (mirror) {
    // On a sea of metal the sheet is the sea wherever it lies level, and its rows do not fade
    // with age: they sink into the sea at the far end instead.
    // Where it is calm, it leans as the sheet does, so a ring passing over it shows.
    const lean = vec3(vNormal.x, 0, vNormal.z);
    const colourOf = (look, shown, show, from) => darkened(mix(calmMetal(c, vWorld, show, { from, lean }), look.metal(shown), smoothstep(0, CALM, height)));
    const sheet = colourOf({ metal }, mirror({ n, room: seen }), ({ n: level }) => mirror({ n: level, room: seen }), c.camera.position);
    material.colorNode = viewed(haze ? haze(sheet) : sheet);
    // The plain sheet is drawn for pictures of the surroundings, taken from wherever their
    // camera is; where it lies calm it shows the scene's sky, as the sea round it does.
    const there = seenFrom(cameraPosition);
    plain = new MeshBasicNodeMaterial({ side: DoubleSide });
    plain.positionNode = material.positionNode;
    plain.colorNode = colourOf(there, there.seen, sky ? ({ bounce }) => sky(bounce) : () => there.seen, cameraPosition);
    // The sheet is solid below its surface. Seen from under the sea's level, as its mirror
    // sees it, only faces turned towards the eye are drawn, not the surface's underside:
    // each face's own normal, from how the point moves across the pixel, turned upwards,
    // says which way it faces.
    const facing = cross(dFdx(vWorld), dFdy(vWorld));
    const outward = select(facing.y.lessThan(0), facing.negate(), facing);
    plain.opacityNode = select(dot(outward, cameraPosition.sub(vWorld)).lessThan(0), float(0), float(1));
    plain.alphaTest = 0.5;
  } else {
    material.colorNode = viewed(mix(c.ground, darkened(metal(seen)), fade));
  }

  // One sheet for each copy of the ridge the shape draws; the shape reads which it is placing.
  const sheets = new Group();
  for (let copy = 0; copy < c.copies; copy++) {
    const skin = new InstancedMesh(c.geometry, material, c.count + A);
    skin.frustumCulled = false;
    skin.userData.copy = copy;
    sheets.add(skin);
  }
  // Each sheet that reads the mirror is made known, to be drawn plain while it is captured.
  const unread = mirror && reader ? sheets.children.map((skin) => reader(skin, plain)) : [];

  // Under the sheet the rows' curtains still stand, their tops moved to meet it; the one at
  // the camera's end is the sheet's cut face, metal in shadow with the horizon's glow along
  // its top.
  const face = mix(c.tint, vec3(1), 0.45).mul(mix(c.background.mul(0.2), mix(c.background, c.stops[1], 0.5).mul(0.6), c.up.pow(6)).add(0.012));
  const paleFace = mix(mix(c.background, c.ink, 0.5), mix(c.background, vec3(1), 0.5), c.up.pow(6));
  const curtain = { colour: mix(c.ground, mix(face, paleFace, c.light), c.fade) };
  // The curtains stand inside the solid sheet, where only an eye under the ridge's floor,
  // as the sea's mirror has, would see them.
  if (mirror) {
    const floor = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).y;
    Object.assign(curtain, { opacity: select(cameraPosition.y.lessThan(floor), float(0), float(1)), transparent: false, alphaTest: 0.5 });
  }
  return {
    line: false,
    lift: (j) => levelAt(c.row.k, j).sub(c.row.heightAt(j)),
    curtain,
    extras: [...(view === 'rows' ? [rowsOver(c)] : []), {
      object: sheets,
      material,
      plain,
      setRows: (rows) => { for (const skin of sheets.children) skin.count = Math.max(rows - 1, 0) + A; },
      dispose: () => {
        for (const off of unread) off?.();
        for (const skin of sheets.children) skin.dispose();
        material.dispose();
        plain?.dispose();
      },
    }],
  };
}
