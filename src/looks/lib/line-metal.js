// The ridge as one sheet of liquid metal, for line styles: a skin joins every row to the
// next, smooth across the joins, and mirrors a made-up studio (or the backdrop's picture,
// where there is one). The material follows the liquid metal of Adam Chernick's Codevember
// 2026 "Melt" (MIT): a room of lights brighter than white, a Fresnel tint, and a thin film
// of oil as a second finish.
import { DoubleSide, Group, InstancedMesh, MeshBasicNodeMaterial } from 'three/webgpu';
import {
  abs, cameraViewMatrix, clamp, cos, cross, dot, exp, float, instanceIndex, int, max, min, mix, modelWorldMatrix, normalize, positionGeometry, reflect, round,
  select, sin, smoothstep, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { signal, smoothLevel } from './line-kit.js';

// As the ridge colours its rows: the share of a row's rise that reaches the last stop.
const GRADIENT_TOP = 0.6;
// In an apron: how many rows forward a point of level 1 reaches before it has sunk into
// the calm, and how many the lowest does.
export const APRON_REACH = 3.5;
export const APRON_LEAST = 0.75;
// Where the key light stands, in the world, and the softbox, high over the far end.
const KEY = [-0.3, 0.85, -0.45];
const BOX = [0, 0.95, -0.3];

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

// What a line style gives back to be the metal. `film` lays the film of oil over it.
// `apron` is how many rows' depth of calm metal lies in front of the live row, the live
// row's peaks rounded off into it, so the ridge rises out of the sheet rather than ending
// in a cut face. Only where the rows flow away from the camera. `mirror`, if given, makes
// what the sheet shows of its surroundings from its normal `n` and what it would show
// otherwise, `room`; the sheet's `plain` material is then the same sheet without it.
export function metalSkin(c, { film = false, apron = 0, mirror = null } = {}) {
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
  const nextV = (v) => select(v.lessThan(A), v.add(1), nextOf(v.sub(A)).add(A));
  const prevV = (v) => select(v.lessThanEqual(A), max(v.sub(1), 0), prevOf(max(v.sub(A), 0)).add(A));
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
    const t = clamp(ahead.div(min(level.mul(APRON_REACH).add(APRON_LEAST), A - 1)), 0, 1);
    const front = t.mul(t).oneMinus();
    return level.mul(front).mul(front);
  };
  const sheetLevel = (v, j) => along(prevV(v), j).add(along(v, j).mul(2)).add(along(nextV(v), j)).div(4);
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
  // The point's level, how strongly its row is drawn, and how near and how far it is.
  const told = varying(vec4(level, r.fade, r.near, r.far));
  const age = varying(r.age);
  const height = told.x;
  const fade = told.y;
  const tint = c.tintOf({ t: clamp(height.div(GRADIENT_TOP), 0, 1), height, fade, age, near: told.z, far: told.w });

  // The surface at this pixel: the sheet's normal, rippled a little as liquid is, more with
  // the bass, and turned to face the eye.
  const eye = normalize(c.camera.position.sub(vWorld));
  const swell = signal(c, 'bass').mul(0.7).add(0.3).mul(mix(1, 0.3, c.still));
  const ripple = vec3(
    sin(vWorld.x.mul(2.3).add(vWorld.z.mul(1.9)).add(c.time.mul(0.8))).add(sin(vWorld.x.mul(0.9).sub(c.time.mul(0.55)))),
    0,
    sin(vWorld.z.mul(2.7).sub(vWorld.x.mul(1.7)).sub(c.time.mul(0.7))).add(sin(vWorld.z.mul(1.1).add(c.time.mul(0.5)))),
  ).mul(swell.mul(0.022));
  const leaning = normalize(normalize(vNormal).add(ripple));
  const n = select(dot(leaning, eye).lessThan(0), leaning.negate(), leaning);
  const ndv = clamp(dot(n, eye), 0, 1);
  const bounce = reflect(eye.negate(), n);

  // What it mirrors. A backdrop's picture is read as a ball of the same metal would show
  // it: the way the reflected ray leaves, as the camera sees it, picks the point of the
  // picture; a little of the studio's light stays on top, so the metal keeps its glints.
  const room = studio(c, bounce);
  const pictured = () => {
    const leaving = cameraViewMatrix.mul(vec4(bounce, 0)).xyz;
    const at = vec2(leaving.x.mul(0.5).add(0.5), leaving.y.mul(-0.5).add(0.5)).clamp(0.002, 0.998);
    const seen = c.groundAt(at);
    // Metal deepens what it mirrors; a light picture is left as it is and shares the sheet
    // with the room's dark cards, or the whole would go white.
    return mix(seen.mul(seen.mul(1.6).add(0.9)).add(room.mul(0.3)), mix(seen, room, 0.5), c.light);
  };
  const seen = c.groundAt ? pictured() : room;
  const glint = dot(bounce, normalize(vec3(...KEY))).max(0).pow(90).mul(signal(c, 'beat').mul(1.2).add(1)).mul(c.light.oneMinus());

  // How the metal answers: its own colour head on, white at a glance. Under the film of
  // oil the colour runs with the angle instead, and drifts slowly over the sheet.
  const edge = float(1).sub(ndv).pow(5);
  const body = mix(mix(tint, vec3(1), 0.45), vec3(1), edge);
  const phase = ndv.mul(2.6)
    .add(sin(vWorld.x.mul(1.3).add(vWorld.y.mul(1.9)).add(c.time.mul(0.2))).mul(0.45))
    .add(sin(vWorld.z.mul(1.7).sub(vWorld.y)).mul(0.3));
  const rainbow = vec3(cos(phase.mul(6.283)), cos(phase.add(0.33).mul(6.283)), cos(phase.add(0.67).mul(6.283))).mul(0.5).add(0.5);
  const oiled = mix(rainbow.mul(0.9).add(0.1), tint, 0.15).mul(mix(0.6, 1, edge));
  // Valleys sit in the shade of the peaks round them.
  const shade = mix(0.55, 1, smoothstep(0, 0.22, height));
  const colourOf = (shown) => mix(c.ground, shown.mul(film ? oiled : body).mul(shade).add(vec3(glint)), fade);
  material.colorNode = colourOf(mirror ? mirror({ n, room: seen }) : seen);
  let plain = null;
  if (mirror) {
    plain = new MeshBasicNodeMaterial({ side: DoubleSide });
    plain.positionNode = material.positionNode;
    plain.colorNode = colourOf(seen);
  }

  // One sheet for each copy of the ridge the shape draws; the shape reads which it is placing.
  const sheets = new Group();
  for (let copy = 0; copy < c.copies; copy++) {
    const skin = new InstancedMesh(c.geometry, material, c.count + A);
    skin.frustumCulled = false;
    skin.userData.copy = copy;
    sheets.add(skin);
  }

  // Under the sheet the rows' curtains still stand, their tops moved to meet it; the one at
  // the camera's end is the sheet's cut face, metal in shadow with the horizon's glow along
  // its top.
  const face = mix(c.tint, vec3(1), 0.45).mul(mix(c.background.mul(0.2), mix(c.background, c.stops[1], 0.5).mul(0.6), c.up.pow(6)).add(0.012));
  const paleFace = mix(mix(c.background, c.ink, 0.5), mix(c.background, vec3(1), 0.5), c.up.pow(6));
  return {
    line: false,
    lift: (j) => levelAt(c.row.k, j).sub(c.row.heightAt(j)),
    curtain: { colour: mix(c.ground, mix(face, paleFace, c.light), c.fade) },
    extras: [{
      object: sheets,
      material,
      plain,
      setRows: (rows) => { for (const skin of sheets.children) skin.count = Math.max(rows - 1, 0) + A; },
      dispose: () => {
        material.dispose();
        plain?.dispose();
      },
    }],
  };
}
