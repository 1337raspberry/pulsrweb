// An indoor swimming pool at night, the basin filled with liquid metal or with deep water:
// the ridge rises out of it, and everything in the hall shows in everything else, worked out
// by following rays through the hall as it stands each frame (see hall.js). The hall's lamps
// are the music's: a wall of light tubes at the far end, one for each band of the sound,
// behind the part of the ridge that band raises, and windows down the aisles that light up
// with what was heard when the rows beside them were cut.
//
// What a scene takes is listed by slot, as in sea.js.
import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { Fn, If, Loop, abs, attribute, clamp, dot, exp, float, floor, fwidth, int, length, max, min, mix, normalLocal, normalWorld, normalize, positionWorld, reflect, refract, select, smoothstep, vec2, vec3 } from 'three/tsl';
import { BAYS, BLOCKS, HALL } from '../lib/hall-light.js';
import { blockAt, hallOf, onFilm } from '../lib/hall.js';
import { dither } from '../lib/backdrop-kit.js';
import { mx_noise_float } from '../lib/noise.js';

// Rows in front of the live row: four that always lie calm and two the live row's peaks
// ramp down over. Then the rows at the far end that sink into the pool.
const APRON = 6;
const EBB = 8;
const GROUND = 0;
// How far past what it looks at the camera sees, in world units: the length of the hall.
const SEEN = 130;
// How deep the basin's walls go under the water, in world units.
const DEEP = 3.4;
// How far things may drift from the ridge before the basin's sides stop them.
const BESIDE = 1.2;
// How far the liquid leans as it swells: long waves, and the fine ones on them, which are a
// smaller copy of the same, this many times over.
const SWELL = { metal: 0.011, water: 0.016 };
const FINE = { metal: 0.003, water: 0.01 };
const FINER = 5.3;
// Water: how much it bends light going in, and how it is looked through: this many looks
// along the way down, no further than this, in world units, and closer together near the top.
const BENDS = 1 / 1.33;
const DOWN_LOOKS = 9;
const DOWN_REACH = 15;
const DOWN_BUNCHED = 1.7;
// How soon it takes light away, a unit, in a colour it has none of and in its own; and how
// much of the light in it a unit of it throws our way.
const TAKES = [0.27, 0.028];
const THROWS = 0.052;
// The lamps in the basin's sides: how deep, how far apart (half a bay's), and how wide.
const LAMP_DEEP = 1.5;
const LAMP_EVERY = HALL.bay / 2;
const LAMP_WIDE = 0.34;
// The wet deck: how rough it is where it is only damp, and where water stands on it.
const DAMP = 0.16;
const STANDING = 0.004;
// Where the deck lies low enough for water to stand: from the first of these heights of its
// unevenness the edge of a puddle begins, and by the second it is all water.
const POOLED = [0.03, 0.09];
// A thing afloat is lit this much more than the hall's own light makes it, or the lamps
// behind it would leave it a shape against them.
const LIFTED = 1.5;
// How a ring's slope is read from its heights, in world units: a step this long.
const RING_STEP = 0.06;
// The least and the most a pixel's rays are taken to spread, a unit on.
const LEAST_SPREAD = 0.0008;
const MOST_SPREAD = 0.8;
// How much a bent face blurs what it mirrors, for each radian it turns in a unit, and the
// most of it: a curved mirror draws the small things in it out into stripes.
const BENT_SPREAD = { metal: 0.12, water: 0.035 };
const BENT_MOST = { metal: 0.2, water: 0.07 };
// The vault is drawn in this many flat strips.
const STRIPS = 64;

// A mesh of flat pieces, each four corners in order round it, seen from the side they run
// counter-clockwise from.
function facets(quads) {
  const at = [];
  for (const [a, b, c, d] of quads) at.push(...a, ...b, ...c, ...a, ...c, ...d);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3));
  return geometry;
}

// The hall's surfaces by the paint they take, each a list of quads facing into the hall.
function surfaces() {
  const { basin, front, back, deck, pier, aisle, lintel, spring, rise, near, far } = HALL;
  // The two sides are each other's mirror image, so the left's corners run the other way round.
  const both = (quad) => [quad, quad.map(([x, y, z]) => [-x, y, z]).reverse()];
  const top = spring + rise;
  const vault = [];
  const arch = (i) => [Math.cos((Math.PI * i) / STRIPS) * pier[0], spring + Math.sin((Math.PI * i) / STRIPS) * rise];
  for (let i = 0; i < STRIPS; i++) {
    const [x0, y0] = arch(i);
    const [x1, y1] = arch(i + 1);
    vault.push([[x0, y0, near], [x1, y1, near], [x1, y1, far], [x0, y0, far]]);
  }
  return {
    wall: both([[aisle, deck, near], [aisle, lintel, near], [aisle, lintel, far], [aisle, deck, far]]),
    ceiling: both([[pier[0], lintel, near], [pier[0], lintel, far], [aisle, lintel, far], [aisle, lintel, near]]),
    beam: both([[pier[0], lintel, near], [pier[0], spring, near], [pier[0], spring, far], [pier[0], lintel, far]]),
    vault,
    farWall: [[[-aisle, deck, far], [aisle, deck, far], [aisle, top, far], [-aisle, top, far]]],
    nearWall: [[[aisle, deck, near], [-aisle, deck, near], [-aisle, top, near], [aisle, top, near]]],
    deck: [
      ...both([[basin, deck, near], [aisle, deck, near], [aisle, deck, far], [basin, deck, far]]),
      [[-basin, deck, near], [basin, deck, near], [basin, deck, front], [-basin, deck, front]],
      [[-basin, deck, back], [basin, deck, back], [basin, deck, far], [-basin, deck, far]],
    ],
    side: [
      ...both([[basin, -DEEP, front], [basin, deck, front], [basin, deck, back], [basin, -DEEP, back]]),
      [[-basin, -DEEP, back], [basin, -DEEP, back], [basin, deck, back], [-basin, deck, back]],
    ],
  };
}

export default {
  name: 'natatorium',
  shapes: ['flat'],
  lines: ['poolwater'],
  objects: ['balls', 'ducks'],
  flows: ['away'],
  rules: {
    gravity: 26,
    liquid: true,
    ground: GROUND,
    bounds: ({ left, right }) => ({ minX: Math.max(left - BESIDE, -HALL.basin), maxX: Math.min(right + BESIDE, HALL.basin), minZ: HALL.back, maxZ: HALL.front }),
  },
  // Seen from over the end of the pool, a little to one side of the middle, with the wet
  // deck at the picture's foot and the tubes over the ridge at its head.
  layout: { sleeve: false, azimuth: 7, tilt: 8, framing: 18, target: [-0.3, 3.5, -5], reach: SEEN, orbit: { azimuth: [-34, 34], polar: [62, 87] } },
  // It fills an upright screen as it is.
  stays: true,
  build: (s) => {
    const { ripples, world } = s.more;
    const hall = hallOf(s);
    const { rays } = hall;
    const eye = s.camera.position;
    rays.follow({ apron: APRON });

    const finished = (light, p = positionWorld) => onFilm(hall.throughAir(light, eye, p)).add(dither());
    // How wide a pixel is on the surface it shows, and how wide a pixel's rays along `d` spread.
    const footprint = length(fwidth(positionWorld)).mul(0.5).max(0.002);
    const spreadOf = (d) => clamp(length(fwidth(d)).mul(0.6), LEAST_SPREAD, MOST_SPREAD);
    // How much further they spread off the ridge at `p`, for how sharply it bends there.
    const bentSpread = (p, kind) => rays.bentAt(p).mul(BENT_SPREAD[kind]).min(BENT_MOST[kind]);

    // ---- the liquid --------------------------------------------------------------------

    const ring = (x, z) => ripples.node(x, z);
    const ringLean = (p) => {
      const h = ring(p.x, p.z);
      return vec3(h.sub(ring(p.x.add(RING_STEP), p.z)), 0, h.sub(ring(p.x, p.z.add(RING_STEP)))).div(RING_STEP);
    };
    // The light in the water at `q`, from the lamps in the basin's sides, the nearest ahead
    // and behind on each side, and from the hall through the surface `under` it by `deep`.
    const lampGap = (z) => z.div(LAMP_EVERY).fract().sub(0.5).mul(LAMP_EVERY);
    const lightIn = (q, deep) => {
      const along = lampGap(q.z);
      const from = (side) => {
        const off = vec3(q.x.sub(side * HALL.basin), q.y.add(LAMP_DEEP), along);
        return float(3.4).div(dot(off, off).add(2.2));
      };
      const above = hall.lightOn.pool(q.x, q.z).rgb.mul(0.32).mul(exp(max(deep, 0).mul(-0.22)));
      return hall.under.mul(from(-1).add(from(1)).add(0.42).mul(6)).add(above);
    };
    // What is seen down through the water from `p` along `d`, in water of the colour `tint`:
    // the light it holds on the way, through this peak and any after it, and then the
    // basin's tiles, or the hall again where the way leads out of the water.
    const down = Fn(([p, d, tint, level]) => {
      const takes = mix(vec3(TAKES[0]), vec3(TAKES[1]), clamp(tint, 0, 1)).toVar();
      const toFloor = select(d.y.lessThan(0), p.y.add(DEEP).div(d.y.negate()), float(DOWN_REACH * 4));
      // How far off the wall at `low` or `high` is, whichever way it goes. Divided by how fast
      // it goes and never by nothing, on the side it goes to: got wrong, it ends at once and
      // leaves a black dot.
      const wallAt = (at, going, low, high) => select(going.greaterThan(0), float(high).sub(at), at.sub(low)).div(abs(going).max(1e-4));
      const toSide = wallAt(p.x, d.x, -HALL.basin, HALL.basin);
      const toEnd = wallAt(p.z, d.z, HALL.back, HALL.front);
      const end = min(min(toFloor, toSide), toEnd).max(0).toVar();
      const reach = min(end, DOWN_REACH).toVar();
      const held = vec3(0).toVar();
      const thick = float(0).toVar();
      const was = float(0).toVar();
      Loop({ start: int(1), end: int(DOWN_LOOKS + 1), type: 'int', condition: '<', name: 'down' }, ({ down: i }) => {
        const s = float(i).div(DOWN_LOOKS).pow(DOWN_BUNCHED).mul(reach).toVar();
        const q = p.add(d.mul(mix(was, s, 0.5))).toVar();
        const over = max(rays.heightAt(q), 0).sub(q.y).toVar();
        const wet = smoothstep(-0.08, 0.12, over).mul(s.sub(was)).toVar();
        thick.addAssign(wet);
        held.addAssign(lightIn(q, over).mul(exp(takes.mul(thick).negate())).mul(wet));
        was.assign(s);
      });
      const left = exp(takes.mul(thick.add(end.sub(reach)))).reciprocal().toVar();
      const at = p.add(d.mul(end)).toVar();
      const beyond = vec3(0).toVar();
      If(toFloor.lessThanEqual(end.add(1e-3)), () => {
        // Small pale tiles, with a dark line down the middle of each lane.
        const lane = abs(at.x.div(4.2).fract().sub(0.5)).mul(4.2);
        const line = smoothstep(0.24, 0.3, lane).mul(0.85).add(0.15);
        const tile = abs(at.xz.div(0.8).fract().sub(0.5));
        const grid = smoothstep(0.45, 0.48, tile.x.max(tile.y)).mul(-0.35).mul(exp(end.mul(-0.12))).add(1);
        beyond.assign(lightIn(at, float(DEEP)).mul(hall.net(at.xz.mul(1.1)).mul(1.5).add(0.45)).mul(line).mul(grid).mul(0.24));
      }).Else(() => {
        If(at.y.lessThan(0.1), () => {
          const off = vec2(lampGap(at.z), at.y.add(LAMP_DEEP)).length();
          const lamp = smoothstep(LAMP_WIDE, LAMP_WIDE + 0.08, off).oneMinus().mul(60).add(exp(off.mul(-1.6)).mul(5));
          beyond.assign(lightIn(at, at.y.negate()).mul(0.2).add(hall.under.mul(select(toSide.lessThanEqual(end.add(1e-3)), lamp, float(0)))));
        }).Else(() => {
          beyond.assign(hall.roomAlong(at, d, float(0.05)));
        });
      });
      const glows = mix(vec3(0.75), tint, 0.85).mul(smoothstep(0, 0.55, level).mul(2.2).add(1));
      return held.mul(THROWS).mul(glows).add(beyond.mul(left));
    });

    // The liquid at the world point `p`, whose surface faces `normal`, in the colour `tint`,
    // where the ridge's level is `level`.
    const liquidAt = (kind, { p, normal, tint, level = float(0) }) => {
      const toEye = normalize(eye.sub(p)).toVar();
      const lean = hall.swell(p, SWELL[kind]).add(hall.swell(p.mul(FINER), FINE[kind]));
      const leaning = normalize(normalize(normal).add(lean)).toVar();
      // A slope turned from the eye is seen edge on, never from behind.
      const facing = dot(leaning, toEye);
      const n = normalize(leaning.add(toEye.mul(max(float(0.02).sub(facing), 0)))).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const answer = hall.fresnel(vec3(0.021), dot(n, toEye)).toVar();
      const seen = hall.glimpse(p.add(n.mul(0.03)), bounce, spreadOf(bounce).add(bentSpread(p, kind)), kind === 'metal' ? float(1) : answer.x);
      if (kind === 'metal') return finished(seen.mul(hall.fresnel(hall.polish(tint), dot(n, toEye))), p);
      const inwards = normalize(refract(toEye.negate(), n, BENDS)).toVar();
      return finished(seen.mul(answer).add(down(p.sub(n.mul(0.02)), inwards, tint, level).mul(answer.oneMinus())), p);
    };

    // The calm: level, from side to side of the basin. The ridge's sheet lies at the same
    // height where it is calm, and wins there.
    const calm = new MeshBasicNodeMaterial({ polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
    const liquid = {
      fill(kind) {
        calm.colorNode = Fn(() => liquidAt(kind, { p: positionWorld, normal: vec3(0, 1, 0).add(ringLean(positionWorld)), tint: hall.ramp(float(0)) }))();
      },
      dress: (kind, { normal, world: p, tint, height }) => Fn(() => liquidAt(kind, { p, normal, tint, level: height }))(),
      pour(kind) { hall.metallic.value = kind === 'metal' ? 1 : 0; },
    };

    // ---- the hall ----------------------------------------------------------------------

    const { paint } = hall;
    const group = new Group();
    const made = [];
    const put = (geometry, colour, object = null) => {
      const material = new MeshBasicNodeMaterial();
      material.colorNode = colour;
      const mesh = object ?? new Mesh(geometry, material);
      mesh.material = material;
      mesh.frustumCulled = false;
      group.add(mesh);
      made.push(geometry, material);
      return mesh;
    };
    // Glazed tiles: their paint, and a gloss of the room on them. `n` is the way they face.
    const glazed = (matt, n, p, w) => {
      const toEye = normalize(eye.sub(p));
      // Each tile sits a hair out of true, so what they mirror breaks at the joints.
      const out = mx_noise_float(floor(p.div(vec3(0.9, 0.45, 0.9))).mul(3.71)).mul(0.012);
      const facing = normalize(n.add(out));
      const bounce = reflect(toEye.negate(), facing);
      const answer = hall.fresnel(vec3(0.045), dot(facing, toEye)).x;
      return matt.add(hall.roomAlong(p.add(n.mul(0.05)), bounce, spreadOf(bounce).add(0.02)).mul(answer).mul(0.8));
    };
    // How much of the tubes the ridge leaves in sight of a point.
    const tubesSeen = (p) => rays.seenOver(p, vec2(p.x.mul(0.4), HALL.far), float(1.5), float(11));

    // The wet deck. Water stands in the low places between the tiles and the drains, and
    // the rest is only damp: the one mirrors the hall, the other smears it.
    const wet = Fn(() => {
      const p = positionWorld;
      const tone = paint.deckTone(p, footprint).toVar();
      const spot = abs(p.x).sub(HALL.basin).div(HALL.aisle - HALL.basin);
      const light = hall.lightOn.side(p.x, 'deck', clamp(spot, 0, 1), p.z).toVar();
      const toEye = normalize(eye.sub(p)).toVar();
      const pooled = smoothstep(POOLED[0], POOLED[1], mx_noise_float(p.xz.mul(0.42)).add(mx_noise_float(p.xz.mul(1.5).add(11)).mul(0.22))).toVar();
      const rough = mix(DAMP, STANDING, pooled).toVar();
      const grain = vec2(mx_noise_float(p.xz.mul(9.1)), mx_noise_float(p.xz.mul(9.7).add(31))).mul(rough).mul(0.1);
      const n = normalize(vec3(grain.x, 1, grain.y).add(hall.swell(p, 0.004))).toVar();
      const bounce = normalize(reflect(toEye.negate(), n)).toVar();
      const answer = hall.fresnel(vec3(0.035), dot(n, toEye)).x.mul(mix(0.6, 1, pooled)).toVar();
      const seen = hall.glimpse(p.add(vec3(0, 0.02, 0)), bounce, spreadOf(bounce).max(rough.mul(0.5)), answer);
      const shade = mix(1, tubesSeen(p), light.w).mul(rays.underBalls(p, vec3(0, 1, 0)));
      // Wet stone is darker than dry.
      const matt = tone.mul(light.rgb).mul(shade).div(Math.PI).mul(mix(0.75, 0.5, pooled));
      return finished(matt.mul(answer.oneMinus()).add(seen.mul(answer)));
    });

    const parts = surfaces();
    const p = positionWorld;
    const inward = vec3(select(p.x.lessThan(0), float(1), float(-1)), 0, 0);
    put(facets(parts.wall), Fn(() => finished(glazed(paint.wall(p, footprint), inward, p)))());
    put(facets(parts.deck), wet());
    // The basin's own sides: tiles down to the water, and a pale lip over it.
    const side = () => mix(hall.ramp(float(0)).mul(0.3), vec3(0.6), smoothstep(0.24, 0.27, p.y)).mul(hall.lightOn.pool(p.x.mul(0.95), p.z).rgb).div(Math.PI);
    // What only has its paint is one mesh with one shader, which picks the paint by the part
    // it is on: each shader more takes the system a tenth of a second or so to compile.
    const painted = [
      [parts.vault, (w) => paint.vault(p, w)],
      [parts.farWall, (w) => paint.farWall(p, w)],
      [parts.nearWall, (w) => paint.nearWall(p, w)],
      [parts.beam, (w) => paint.beam(p, w)],
      [parts.ceiling, () => paint.ceiling(p)],
      [parts.side, side],
    ];
    const plain = facets(painted.flatMap(([quads]) => quads));
    plain.setAttribute('part', new Float32BufferAttribute(painted.flatMap(([quads], i) => Array(quads.length * 6).fill(i)), 1));
    put(plain, Fn(() => {
      const w = footprint.toVar();
      const on = attribute('part', 'float').toVar();
      const light = vec3(0).toVar();
      let picked = If(on.lessThan(0.5), () => { light.assign(painted[0][1](w)); });
      for (let i = 1; i < painted.length; i++) picked = picked.ElseIf(on.lessThan(i + 0.5), () => { light.assign(painted[i][1](w)); });
      return finished(light);
    })());

    const square = normalize(normalLocal);
    const count = (BAYS.last - BAYS.first + 2) * 2;
    const box = new BoxGeometry(HALL.pier[1] - HALL.pier[0], HALL.lintel - HALL.deck, HALL.pierHalf * 2);
    const piers = new InstancedMesh(box, undefined, count);
    const matrix = new Matrix4();
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      matrix.makeTranslation(side * (HALL.pier[0] + HALL.pier[1]) / 2, (HALL.lintel + HALL.deck) / 2, (BAYS.first - 0.5 + (i >> 1)) * HALL.bay);
      piers.setMatrixAt(i, matrix);
    }
    put(box, Fn(() => {
      const front = abs(square.x).greaterThan(0.5);
      const z = p.z.div(HALL.bay);
      const u = select(front, z.sub(floor(z)).sub(0.5).mul(HALL.bay), abs(p.x).sub((HALL.pier[0] + HALL.pier[1]) / 2));
      return finished(glazed(paint.pier(p, u, footprint), square, p));
    })(), piers);

    const block = new BoxGeometry(...BLOCKS.half.map((x) => x * 2));
    const blocks = new InstancedMesh(block, undefined, BLOCKS.count);
    for (let i = 0; i < BLOCKS.count; i++) blocks.setMatrixAt(i, matrix.makeTranslation(...blockAt(i)));
    put(block, finished(hall.stone(p, square)), blocks);

    const level = new PlaneGeometry(HALL.basin * 2, HALL.front - HALL.back);
    level.rotateX(-Math.PI / 2);
    const water = new Mesh(level, calm);
    water.position.set(0, GROUND, (HALL.front + HALL.back) / 2);
    water.frustumCulled = false;
    group.add(water);
    made.push(level, calm);

    // ---- the things in it --------------------------------------------------------------

    // The finish of a thing in the hall: chrome, or something matt under a gloss, lit by the
    // hall on all sides and mirroring what is round it.
    const coat = ({ colour, gloss = 0 }) => {
      const material = new MeshBasicNodeMaterial();
      material.colorNode = Fn(() => {
        const toEye = normalize(eye.sub(p)).toVar();
        const n = normalize(normalWorld).toVar();
        const bounce = normalize(reflect(toEye.negate(), n)).toVar();
        const head = mix(vec3(0.045), colour, gloss);
        const answer = hall.fresnel(head, dot(n, toEye)).toVar();
        const seen = hall.glimpse(p.add(n.mul(0.02)), bounce, spreadOf(bounce), max(answer.x, max(answer.y, answer.z))).toVar();
        // It lies in its own shade underneath, close over the liquid.
        const nested = mix(0.35, 1, smoothstep(-0.9, 0.5, n.y));
        const matt = colour.mul(hall.lightAt(p, n)).mul(rays.openAt(p)).mul(nested).div(Math.PI).mul(LIFTED);
        return finished(mix(matt, vec3(0), gloss).add(seen.mul(answer)));
      })();
      return { material, plain: material };
    };

    // The balls there are this frame, for rays to meet: a body that says what it looks like
    // (a duck's body and head) as that, and any other as a ball of chrome.
    const CHROME = [0.85, 0.85, 0.85];
    const at = new Vector3();
    const list = () => {
      const out = [];
      for (const body of world.bodies) {
        if (!body.live || body.sunk) continue;
        if (!body.seen) {
          out.push({ x: body.x, y: body.y, z: body.z, radius: body.radius * (body.shown ?? 1), colour: CHROME, metal: true });
          continue;
        }
        for (const [x, y, z, radius, colour] of body.seen.parts) {
          at.set(x, y, z).applyQuaternion(body.seen.turn);
          out.push({ x: body.x + at.x, y: body.y + at.y, z: body.z + at.z, radius, colour, metal: false });
        }
      }
      return out;
    };

    return {
      object: group,
      ridge: {
        apron: APRON,
        ebb: EBB,
        coat,
        // The sheet, as whatever the pool is filled with.
        liquid,
        survey: (sheet) => rays.survey({ ...sheet, dent: (along, row) => ring(along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide), row.z) }),
        // Rings where things land, as the world and the ridge's surface have them.
        dent: (along, row) => ring(along.sub(0.5).mul(s.ridge.WIDTH).mul(s.ridge.wide), row.z),
        light: { direction: new Vector3(0, 0.6, -0.8), colour: new Color(1, 1, 1) },
      },
      frame(tick) {
        rays.follow({ apron: APRON });
        rays.listBalls(list());
        hall.lightUp(tick);
      },
      dispose() {
        piers.dispose();
        blocks.dispose();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
