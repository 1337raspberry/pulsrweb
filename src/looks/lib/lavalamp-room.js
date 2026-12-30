// The lava lamp's room: two walls meeting behind a sideboard, two posters on one of them
// (lavalamp-poster.js, lavalamp-star-poster.js), the floor, and the amplifier (lavalamp-amp.js) on the
// sideboard beside the lamp.
import { BoxGeometry, Group, LatheGeometry, Mesh, PlaneGeometry, Vector2 } from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abs, exp, float, fract, length, max, mix, normalWorld, positionWorld, smoothstep, vec2, vec3 } from 'three/tsl';
import { ampSolids, createAmp } from './lavalamp-amp.js';
import { createLight } from './lavalamp-light.js';
import { createPoster } from './lavalamp-poster.js';
import { BASE, CORNER, TABLE } from './lavalamp-sizes.js';
import { createStarPoster } from './lavalamp-star-poster.js';
import { mx_noise_float } from './noise.js';

// The floor's height, how tall the walls are, how far they and the floor run, and the height
// and thickness of the board along their foot.
const FLOOR = -6.6;
const TALL = 26;
const LONG = 40;
const SKIRTING = [0.9, 0.14];
// The sideboard: how thick its top is, how deep its body, and how far that stands in.
const TOP = 0.3;
const BODY = 4.4;
const INSET = 0.22;
const DOORS = 4;
// How much of its own colour the teak keeps under a coloured light.
const TEAK_KEEPS = 0.72;
// The sideboard's back edge is a little way off the wall, so its shadow falls in the gap.
const WIDTH = TABLE.x[1] - TABLE.x[0];
const DEPTH = TABLE.z[1] - TABLE.z[0];
const MIDDLE = [(TABLE.x[0] + TABLE.x[1]) / 2, (TABLE.z[0] + TABLE.z[1]) / 2];
// How soon the flash of a drop is gone from the room, in turns of e a second.
const FLASH_FADES = 5.5;

// The room for the look being built with the context `c`, lit by `lamp` (`{ glow, colour }`,
// which the lamp writes), with what its amplifier keeps in `state`. Gives back `{ group, frame,
// dispose }`.
export function createRoom(c, lamp, state) {
  const group = new Group();
  const table = { at: [MIDDLE[0], -(TOP + BODY) / 2, MIDDLE[1]], half: [WIDTH / 2, (TOP + BODY) / 2, DEPTH / 2] };
  const light = createLight(c, lamp, ampSolids);
  const { day } = light;
  const p = positionWorld;
  const made = new Set();
  const put = (geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    made.add(geometry).add(material);
    return mesh;
  };

  // ---- the walls and the floor ---------------------------------------------------------

  const { background } = c;
  const tint = background.div(max(background.r.max(background.g).max(background.b), 0.01));
  const paint = mix(vec3(0.3), vec3(0.62, 0.61, 0.59), day).mul(mix(vec3(1), tint, mix(0.45, 0.6, day)));
  const posters = [createPoster(c, light), createStarPoster(c, light)];
  group.add(...posters.map((poster) => poster.group));
  const wall = light.material(() => {
    // Rolled paint: a fine tooth, and a slow unevenness that shows where light grazes.
    const flat = vec2(p.x.add(p.z), p.y);
    const tooth = mx_noise_float(vec3(flat.mul(9), 2.1)).mul(0.035).add(mx_noise_float(vec3(flat.mul(0.6), 5.2)).mul(0.07));
    // Darker into the corner, close behind the sideboard, and close to the floor.
    const nook = exp(max(abs(p.x.sub(CORNER[0])), p.z.sub(CORNER[1])).mul(-1.1)).mul(0.42);
    const under = smoothstep(-1.2, 0.35, p.y).mul(0.55).add(0.45);
    return { albedo: paint.mul(tooth.add(1)).mul(posters[0].shade.mul(posters[1].shade)), normal: normalWorld, open: nook.oneMinus().mul(under), shadows: [...ampSolids, table], caustic: true, gloss: 0, blur: 0.8, plus: posters[0].wash.add(posters[1].wash) };
  });
  // The side wall is drawn only from inside the room, so that a camera swung or knocked out
  // through it still looks in. The back wall and the floor run on past the corner, unseen from
  // inside, for there to be something behind where the side wall was.
  put(new PlaneGeometry(LONG * 2, TALL), wall, CORNER[0], FLOOR + TALL / 2, CORNER[1]);
  put(new PlaneGeometry(LONG, TALL).rotateY(-Math.PI / 2), wall, CORNER[0], FLOOR + TALL / 2, CORNER[1] + LONG / 2);
  const boards = light.material(() => {
    const plank = fract(p.z.mul(0.55));
    const gap = smoothstep(0.0, 0.03, plank).mul(smoothstep(0.97, 1, plank).oneMinus()).mul(0.5).add(0.5);
    const grain = mx_noise_float(vec3(p.x.mul(0.5), p.z.mul(7), 1.4)).mul(0.25).add(1);
    return { albedo: vec3(0.1, 0.062, 0.04).mul(mix(1, 2.6, day)).mul(grain).mul(gap), normal: normalWorld, shadows: [table], gloss: 0.03, blur: 0.4, open: 0.6, keeps: TEAK_KEEPS };
  });
  put(new PlaneGeometry(LONG * 2, LONG).rotateX(-Math.PI / 2), boards, CORNER[0], FLOOR, CORNER[1] + LONG / 2);
  // A skirting board along both walls: its face and its top.
  const skirting = light.material(() => ({ albedo: paint.mul(0.8), normal: normalWorld, shadows: [table], gloss: 0.03, blur: 0.4, open: 0.6 }));
  const [high, thick] = SKIRTING;
  const board = (long) => mergeGeometries([new PlaneGeometry(long, high).translate(0, high / 2, thick), new PlaneGeometry(long, thick).rotateX(-Math.PI / 2).translate(0, high, thick / 2)]);
  put(board(LONG * 2), skirting, CORNER[0], FLOOR, CORNER[1]);
  put(board(LONG).rotateY(-Math.PI / 2), skirting, CORNER[0], FLOOR, CORNER[1] + LONG / 2);

  // ---- the sideboard -------------------------------------------------------------------

  // Teak, its grain running along x; `cross` is how far across the grain a point is.
  const teak = (cross) => {
    const wander = mx_noise_float(vec3(p.x.mul(0.35), cross.mul(1.6), 3.7));
    const rings = mx_noise_float(vec3(p.x.mul(0.22), cross.mul(5.5).add(wander.mul(1.7)), 0.4));
    const pores = mx_noise_float(vec3(p.x.mul(1.6), cross.mul(42), 8.8));
    const tone = mix(vec3(0.12, 0.066, 0.038), vec3(0.27, 0.165, 0.098), smoothstep(-0.5, 0.55, rings));
    return tone.mul(pores.mul(0.16).add(1)).mul(mix(1, 1.5, day));
  };
  const top = light.material(() => {
    // What stands on it presses a dark line under itself: the lamp's foot, and the amplifier.
    const foot = exp(max(length(p.xz).sub(BASE[0][1]), 0).mul(-7)).mul(0.75);
    const { at, half, turn } = ampSolids[0];
    const x = p.x.sub(at[0]);
    const z = p.z.sub(at[2]);
    const own = vec2(x.mul(Math.cos(turn)).sub(z.mul(Math.sin(turn))), x.mul(Math.sin(turn)).add(z.mul(Math.cos(turn))));
    const out = length(max(abs(own).sub(vec2(half[0] - 0.12, half[2] - 0.12)), 0));
    const open = foot.oneMinus().mul(exp(out.mul(-3.6)).mul(0.88).oneMinus());
    return { albedo: teak(p.z), normal: normalWorld, open, gloss: 0.1, blur: 0.11, keeps: TEAK_KEEPS };
  });
  put(new RoundedBoxGeometry(WIDTH, TOP, DEPTH, 3, 0.07), top, MIDDLE[0], -TOP / 2, MIDDLE[1]);
  const front = light.material(() => {
    const at = p.x.sub(TABLE.x[0] + INSET);
    const door = (WIDTH - INSET * 2) / DOORS;
    const cell = fract(at.div(door)).sub(0.5).abs().mul(door);
    // The gaps between the doors, a rail along the top, and the top's own shadow over all.
    const gap = smoothstep(door / 2 - 0.035, door / 2 - 0.015, cell).oneMinus();
    const rail = smoothstep(0.02, 0.04, abs(p.y.add(TOP + 0.42)));
    const shade = smoothstep(-1.5, -TOP, p.y).mul(0.65).oneMinus();
    return {
      albedo: teak(p.y.add(at.div(door).floor().mul(3.1))).mul(gap.mul(rail).mul(0.85).add(0.15)), normal: normalWorld, open: shade, shadows: [], gloss: 0.04, blur: 0.3, keeps: TEAK_KEEPS,
    };
  });
  put(new BoxGeometry(WIDTH - INSET * 2, BODY, DEPTH - INSET * 2), front, MIDDLE[0], -TOP - BODY / 2, MIDDLE[1]);
  const legs = [];
  for (const x of [TABLE.x[0] + 0.8, TABLE.x[1] - 0.8]) {
    for (const z of [TABLE.z[0] + 0.7, TABLE.z[1] - 0.7]) {
      legs.push(new LatheGeometry([new Vector2(0.08, 0), new Vector2(0.17, -FLOOR - TOP - BODY)], 16).translate(x, FLOOR, z));
    }
  }
  put(mergeGeometries(legs), front);

  const amp = createAmp(c, light, state);
  group.add(amp.group);

  return {
    group,
    // `told` is `{ dt, heard, since }`: the frame's length, whether any sound is arriving, and
    // the seconds since the last drop.
    frame(told, ridge) {
      light.flash.value = Math.exp(-told.since * FLASH_FADES);
      amp.frame(told, ridge);
      for (const poster of posters) poster.frame();
    },
    dispose() {
      amp.dispose();
      for (const poster of posters) poster.dispose();
      for (const thing of made) thing.dispose();
    },
  };
}
