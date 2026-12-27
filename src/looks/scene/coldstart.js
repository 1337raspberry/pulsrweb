// A field of tall square glass towers standing in dark mist, with a few cold points of light
// circling over it: a machine's idea of a landscape, from while it was still waking up. The
// towers are the ridge: one to each stretch of the row and to every few rows back, each as
// tall as the sound was there then, and lit from inside by it. The front ones stand at what
// is heard now. The towers either side of them are silent, and only catch the light.
//
// How the glass is worked out is in lib/towers.js, and how tall each tower is in
// lib/towers-field.js. What a scene takes is listed by slot, as in sea.js.
import { BackSide, BoxGeometry, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, GreaterDepth, Group, InstancedMesh, LessEqualDepth, Mesh, MeshBasicNodeMaterial, SphereGeometry, Vector3 } from 'three/webgpu';
import { Fn, abs, cross, exp, float, fwidth, instanceIndex, int, ivec2, length, max, mix, normalGeometry, normalize, positionGeometry, positionWorld, select, textureLoad, varying, vec3, vec4 } from 'three/tsl';
import { dither } from '../lib/backdrop-kit.js';
import { onFilm } from '../lib/hall.js';
import { ORBS, TRAIL } from '../lib/towers-orbs.js';
import { FOOT, towersOf } from '../lib/towers.js';

// How far past what it looks at the camera sees, in world units.
const SEEN = 160;
// An orb's disc and its trail's half width where it leaves it, in world units.
const DISC = 0.045;
const TRAIL_WIDE = 0.075;
// How bright a trail is, and how much of it shows through the glass it goes behind.
const TRAIL_LIGHT = 1;
const BEHIND = 0.28;
// How much of the usual dither is laid on: more of it shows as grain in the dark.
const DITHER = 0.3;

export default {
  name: 'coldstart',
  shapes: ['flat'],
  lines: ['monolith'],
  flows: ['away'],
  // Low over the field in front of the live towers, a little to one side.
  layout: { sleeve: false, azimuth: 8, tilt: 9, framing: 13, target: [0, 3.1, -3], reach: SEEN, orbit: { azimuth: [-32, 32], polar: [12, 86] } },
  build: (s) => {
    const field = towersOf(s);
    const { size, part, whole, ROWS, COLS, AHEAD, LIVE_ROW, GAP } = field;
    const eye = s.camera.position;
    const group = new Group();
    const made = [];
    // Light on a light palette is already as it should look, and film would only grey it.
    const finished = (colour) => mix(onFilm(colour), colour.clamp(0, 1), s.light).add(dither().mul(DITHER));

    // ---- the towers --------------------------------------------------------------------

    // One block to a cell, drawn nearest first, so that most of what is hidden is never
    // worked out. The live ones come where they stand, between the cells ahead and behind.
    const box = new BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5);
    const lines = ROWS + 1;
    const glass = new MeshBasicNodeMaterial();
    const at = int(instanceIndex);
    const col = float(at.mod(COLS));
    const line = float(at.div(COLS));
    const live = line.equal(AHEAD);
    const r = select(line.lessThan(AHEAD), float(AHEAD).sub(line), float(AHEAD + 1).sub(line));
    const cell = field.cellOfRow(r, live, line.lessThan(AHEAD));
    const tower = textureLoad(field.towers, ivec2(int(col), int(cell.row))).toVar();
    const x0 = col.sub(COLS / 2).add(GAP).add(cell.aside).mul(size);
    const shape = varying(vec4(x0, cell.far, max(cell.near, cell.far), tower.w));
    const own = varying(tower.rgb);
    const pick = varying(col.mul(0.7548).add(cell.row.mul(0.5698)).fract());
    const flat = varying(normalGeometry);
    const wide = size.mul(1 - 2 * GAP);
    // One still wholly behind the live towers is folded away.
    const out = cell.near.sub(cell.far).greaterThan(0.004);
    glass.positionNode = select(out, vec3(
      x0.add(positionGeometry.x.mul(wide)),
      mix(float(FOOT), tower.w, positionGeometry.y),
      mix(cell.far, cell.near, positionGeometry.z),
    ), vec3(0, FOOT, 0));
    glass.colorNode = Fn(() => {
      const p = positionWorld;
      const pixel = length(fwidth(p)).mul(0.6).max(0.0015).toVar();
      const seen = field.glassAt(p, normalize(flat), shape, own, eye, pixel, pick);
      return finished(field.throughMist(seen, eye, p));
    })();
    const towers = new InstancedMesh(box, glass, COLS * lines);
    towers.frustumCulled = false;
    group.add(towers);
    made.push(box, glass);

    // ---- what is behind them -----------------------------------------------------------

    const dome = new SphereGeometry(1, 32, 16);
    const air = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false });
    air.positionNode = positionGeometry.mul(SEEN * 0.9).add(eye);
    air.colorNode = Fn(() => {
      const d = normalize(positionWorld.sub(eye)).toVar();
      return finished(field.throughMist(field.skyAlong(d), eye, eye.add(d.mul(SEEN * 0.5))));
    })();
    const sky = new Mesh(dome, air);
    sky.frustumCulled = false;
    sky.renderOrder = 1;
    group.add(sky);
    made.push(dome, air);

    // ---- the orbs and their trails -----------------------------------------------------

    // A trail is a ribbon turned to the eye through the places its orb has been, and is drawn
    // twice: as it is, and once more, fainter, where glass stands in front of it.
    const ribbon = new BufferGeometry();
    const corners = [];
    const order = [];
    for (let k = 0; k < TRAIL; k++) {
      corners.push(k, -1, 0, k, 1, 0);
      if (k < TRAIL - 1) order.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    ribbon.setAttribute('position', new Float32BufferAttribute(corners, 3));
    ribbon.setIndex(order);
    made.push(ribbon);
    const placed = (k) => textureLoad(field.trails, ivec2(int(k.clamp(0, TRAIL - 1)), at));
    const along = positionGeometry.x;
    const here = placed(along).toVar();
    const ahead = placed(along.sub(1)).xyz;
    const after = placed(along.add(1)).xyz;
    const way = ahead.sub(after).add(vec3(1e-5, 0, 0));
    const toEye = eye.sub(here.xyz);
    const aside = normalize(cross(way, toEye));
    // Never thinner than about a pixel, only fainter.
    const least = length(toEye).mul(0.0011);
    const half = max(float(TRAIL_WIDE).mul(here.w.oneMinus().mul(0.8).add(0.2)), least);
    const told = varying(vec4(here.w, positionGeometry.y, float(TRAIL_WIDE).div(half).min(1), length(toEye)));
    const trailOf = (depthFunc, share) => {
      const material = new MeshBasicNodeMaterial({ transparent: true, side: DoubleSide, depthWrite: false, depthFunc });
      material.positionNode = here.xyz.add(aside.mul(half).mul(positionGeometry.y));
      // A bright thread with a soft skirt of light to either side of it.
      const off = abs(told.y);
      const round = exp(off.mul(off).mul(-22)).add(off.oneMinus().max(0).pow(2).mul(0.16)).min(1);
      material.opacityNode = told.x.oneMinus().pow(2.6).mul(round).mul(told.z).mul(exp(told.w.mul(-0.018))).mul(TRAIL_LIGHT * share);
      material.colorNode = mix(field.orbLight, s.stops[1], s.light);
      const mesh = new InstancedMesh(ribbon, material, ORBS);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      group.add(mesh);
      made.push(material);
      return mesh;
    };
    const ball = new SphereGeometry(DISC, 16, 12);
    const core = new MeshBasicNodeMaterial();
    core.positionNode = positionGeometry.add(field.orbs.element(at).xyz);
    core.colorNode = finished(mix(field.orbLight.mul(6), s.stops[1], s.light));
    const orbs = new InstancedMesh(ball, core, ORBS);
    orbs.frustumCulled = false;
    group.add(orbs);
    made.push(ball, core);
    const trails = [trailOf(LessEqualDepth, 1), trailOf(GreaterDepth, BEHIND)];

    return {
      object: group,
      ridge: { towers: true, light: { direction: new Vector3(0, 1, 0.3), colour: new Color(1, 1, 1) } },
      frame: (tick) => field.advance(tick),
      dispose() {
        towers.dispose();
        for (const mesh of [orbs, ...trails]) mesh.dispose();
        for (const thing of made) thing.dispose();
      },
    };
  },
};
