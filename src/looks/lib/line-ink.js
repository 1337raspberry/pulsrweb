// The ridge as the surface of a drawn sea, for line styles: the ridge's sheet (line-sheet.js)
// in drawn water (inkwater.js), and, where the scene lays a sea and land round it, those too,
// drawn by the same shader in the same style, so that nothing shows where the ridge ends and
// the sea begins. Off the crest of a wave that jumps up, drops of spray are thrown.
import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector4 } from 'three/webgpu';
import {
  attribute, cameraPosition, cameraProjectionMatrix, clamp, cameraViewMatrix, dot, exp, float, instancedDynamicBufferAttribute, length, mix, modelWorldMatrix, normalize, normalWorld, positionGeometry, positionWorld, select, smoothstep, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { SUN, cut, inkOf, inkwater } from './inkwater.js';
import { mx_noise_float } from './noise.js';
import { SHEET_SURFACE, sheetSkin } from './line-sheet.js';

// How many points apart the levels a point is smoothed with are along its row: the rows'
// peaks are rounded into swells.
export const INK_STEP = 3;
export const INK_SURFACE = { ...SHEET_SURFACE, step: INK_STEP };
// What marks out a crest, and water that has just risen (see `lively` in line-sheet.js):
// how far to either side a point is measured against, as a share of the row, and over how
// many rows.
const LIVELY = { apart: 0.045, rows: 3 };
// How far to either side of a point the crest it hangs from may be, as a share of the row,
// for a style whose foam hangs in a lip.
const PEAK = 0.07;
// How many points and rows apart the sheet's normals are taken from.
const ROUNDED = 3;
// How high a wave stands, in world units, when its crest hangs over as far as a style has it.
const CURLS_AT = 5.5;
// What the water keeps of its light right under a thing that is over it.
const SHADED = 0.62;

// The spray: how many drops there may be at once, how many are thrown for each second that
// a crest is rising at full tilt, how fast the live row's level has to rise to throw any, in
// levels a second, how fast the drops leave, and how they fall, in world units.
const DROPS = 220;
const THROWN = 150;
const RISING = 1.6;
const SPEED = 5.5;
const FALLS = 15;
const LIFE = 1.3;

// Drops thrown from the live row's crests: discs that face the camera.
function sprayOf(c, style) {
  const { tint, glow = 1 } = style.spray;
  // The ridge on its own is narrower than the lagoon's sea, and so are its drops.
  const size = style.spray.size * (c.scene ? 1 : 0.5);
  const spots = new InstancedBufferAttribute(new Float32Array(DROPS * 4), 4);
  spots.setUsage(DynamicDrawUsage);
  const spot = instancedDynamicBufferAttribute(spots, 'vec4');
  const geometry = new PlaneGeometry(2, 2);
  const material = new MeshBasicNodeMaterial();
  const middle = cameraViewMatrix.mul(modelWorldMatrix).mul(vec4(spot.xyz, 1));
  material.vertexNode = cameraProjectionMatrix.mul(middle.add(vec4(positionGeometry.xy.mul(spot.w), 0, 0)));
  const disc = varying(positionGeometry.xy);
  material.colorNode = inkOf(c, tint).mul(glow);
  material.opacityNode = cut(length(disc), 1).oneMinus();
  material.alphaTest = 0.5;
  const object = new InstancedMesh(geometry, material, DROPS);
  object.frustumCulled = false;
  const drops = Array.from({ length: DROPS }, () => ({ age: LIFE, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0 }));
  let next = 0;
  let owed = 0;
  let before = null;
  const { points } = c;
  return {
    object,
    material,
    frame({ dt }) {
      if (!(dt > 0)) return;
      const ridge = c.ridge;
      const levels = ridge.texture.image.data;
      const u = ridge.u;
      if (!before) before = levels.slice(0, points);
      if (u.flow.value < 0.5) {
        const rise = u.peak.value * ridge.HEIGHT;
        for (let i = 6; i < points - 6; i += 3) {
          const level = levels[i];
          const speed = (level - before[i]) / dt;
          const crest = level >= levels[i - 5] && level >= levels[i + 5];
          if (!crest || speed < RISING || level < 0.22) continue;
          owed = Math.min(owed + THROWN * dt * Math.min(speed / 8, 1) * level, 14);
          for (; owed >= 1; owed--) {
            const drop = drops[next];
            next = (next + 1) % DROPS;
            const spread = Math.random() - 0.5;
            const laid = c.scene?.layAt ?? ((x, z) => [x, z]);
            const [x, z] = laid((i / (points - 1) - 0.5 + spread * 0.03) * ridge.WIDTH * ridge.wide.value, 0);
            const up = SPEED * (0.35 + Math.random() * 0.65) * (0.6 + level);
            Object.assign(drop, {
              age: 0, x, y: level * rise * 0.93, z: z + 0.3, vx: spread * 7 + (Math.random() - 0.5) * 2, vy: up, vz: Math.random() * 2.6, size: size * (0.25 + Math.random() ** 3),
            });
          }
        }
      }
      before.set(levels.subarray(0, points));
      drops.forEach((drop, i) => {
        drop.age += dt;
        drop.vy -= FALLS * dt;
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        drop.z += drop.vz * dt;
        const left = Math.min(Math.max((1 - drop.age / LIFE) * 2.2, 0), 1);
        spots.setXYZW(i, drop.x, drop.y, drop.z, drop.y < 0 ? 0 : drop.size * left);
      });
      spots.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      object.dispose();
    },
  };
}

// The lamps a sea that gives light is to the land by it: where along the live row each
// stands, as a share of the row, how high over the water, in world units, how fast it
// follows the row's rising and how slowly it dies down, in seconds, and how bright it is.
const LAMPS = [0.12, 0.24, 0.36, 0.5, 0.64, 0.76, 0.88];
const LAMP_HIGH = 0.8;
const LAMP_RISES = 0.18;
const LAMP_DIES = 0.45;
const LAMP_BRIGHT = 2.2;
function lampsOf(c) {
  const lamps = LAMPS.map(() => uniform(new Vector4(0, LAMP_HIGH, 0, 0)));
  const settled = LAMPS.map(() => 0);
  return {
    // The light that falls at `world` on a face that looks along `n`.
    at: (world, n) => {
      let sum = float(0);
      for (const lamp of lamps) {
        const to = lamp.xyz.sub(world);
        const far = dot(to, to).add(0.6);
        sum = sum.add(lamp.w.mul(dot(n, to.div(far.sqrt())).mul(0.7).add(0.3).max(0)).div(far));
      }
      return sum.mul(LAMP_BRIGHT);
    },
    frame({ dt }) {
      if (!(dt > 0)) return;
      const { ridge, points } = c;
      const levels = ridge.texture.image.data;
      LAMPS.forEach((share, i) => {
        const level = levels[Math.round(share * (points - 1))];
        const rising = Math.min(Math.max(level - settled[i], 0) * 4, 1);
        settled[i] += (level - settled[i]) * (1 - Math.exp(-dt / LAMP_RISES));
        const lamp = lamps[i].value;
        lamp.w = Math.max(lamp.w * Math.exp(-dt / LAMP_DIES), rising);
        [lamp.x] = (c.scene?.layAt ?? ((x) => [x]))((share - 0.5) * ridge.WIDTH * ridge.wide.value, 0);
      });
    },
  };
}

// The land as it would be in daylight: its flat faces rounded off by the shape of its shore,
// with the grain of rock, sand and turf worked out from noise and lit softly. Trees keep
// their own faces.
const SHORE_STEP = 0.8;
const ROUND = 0.8;
function softLand(c, style, offLand) {
  const { coats, soft, wet = null } = style.land;
  const at = positionWorld;
  const face = normalize(normalWorld).toVar();
  const coat = attribute('coat', 'float');
  const tree = coat.greaterThan(2.5);
  // Which way the shore lies from here: the way a rounded side would face.
  const shore = (x, z) => offLand(at.add(vec3(x, 0, z)));
  const out = normalize(vec3(shore(SHORE_STEP, 0).sub(shore(-SHORE_STEP, 0)), 1e-3, shore(0, SHORE_STEP).sub(shore(0, -SHORE_STEP))));
  const level = face.y.clamp(0, 1);
  const rounded = normalize(mix(face, vec3(out.x.mul(level.mul(level).oneMinus().sqrt()), level, out.z.mul(level.mul(level).oneMinus().sqrt())), ROUND));
  // Each finer layer of grain goes before it is too small to draw.
  const away = length(at.sub(cameraPosition));
  const grain = (size) => {
    const p = at.mul(vec3(size, size * 1.9, size)).toVar();
    const here = mx_noise_float(p).toVar();
    const seen = smoothstep(180 / size, 420 / size, away).oneMinus();
    return { here: here.mul(seen), slope: vec3(mx_noise_float(p.add(vec3(0.35, 0, 0))), mx_noise_float(p.add(vec3(0, 0.35, 0))), mx_noise_float(p.add(vec3(0, 0, 0.35)))).sub(here).mul(seen) };
  };
  const [broad, mid, fine] = [grain(0.32), grain(1.1), grain(4.3)];
  const rough = broad.slope.mul(0.8).add(mid.slope.mul(0.75)).add(fine.slope.mul(0.5));
  const n = normalize(select(tree, face, rounded).sub(rough.mul(select(tree, 0.5, 1)))).toVar();
  const speck = broad.here.mul(0.45).add(mid.here.mul(0.35)).add(fine.here.mul(0.35)).toVar();
  const tone = coats.map(([lit, half]) => mix(inkOf(c, half), inkOf(c, lit), clamp(speck.mul(1.1).add(0.62), 0, 1)));
  // Turf and sand lie only where it is not too steep: elsewhere the rock shows through.
  // Rock is laid down in beds.
  const beds = mx_noise_float(vec2(at.y.mul(2.6).add(broad.here.mul(1.4)), 3)).mul(0.5).add(0.5);
  const rock = tone[0].mul(beds.mul(0.4).add(0.76));
  const lies = smoothstep(0.42, 0.62, face.y.add(speck.mul(0.55)));
  let colour = select(coat.lessThan(0.5), rock, mix(rock, select(coat.lessThan(1.5), tone[1], tone[2]), select(coat.lessThan(1.5), 1, lies)));
  if (soft.snow) colour = mix(colour, inkOf(c, soft.snow), smoothstep(0.4, 0.6, n.y.add(speck.mul(0.3))));
  colour = select(tree, select(coat.greaterThan(3.5), tone[4], tone[3]), colour);
  if (soft.snow) colour = mix(colour, inkOf(c, soft.snow), select(coat.greaterThan(2.5).and(coat.lessThan(3.5)), smoothstep(0.55, 0.75, n.y.add(speck.mul(0.4))), 0));
  const sunlit = dot(n, normalize(vec3(...SUN))).max(0);
  const lit = colour.mul(sunlit.mul(vec3(0.98, 0.93, 0.84)).add(n.y.mul(0.16).add(0.3).mul(vec3(0.82, 0.95, 1.12))));
  if (!wet) return lit;
  return lit.mul(mix(vec3(1), inkOf(c, wet).add(0.25), smoothstep(0.2, 0.5, at.y.add(speck.mul(0.3))).oneMinus().mul(select(coat.lessThan(0.5), 1, 0))));
}

// The land, in flat tones: a face is lit, half lit or in shade.
function landIn(c, style, offLand, lamps) {
  if (style.land.soft) return softLand(c, style, offLand);
  const { coats, wet = null } = style.land;
  const n = normalize(normalWorld);
  const facing = dot(n, normalize(vec3(...SUN)));
  const coat = attribute('coat', 'float');
  const tones = coats.map((tone) => {
    const [lit, half, dark] = tone.map((pair) => inkOf(c, pair));
    return select(facing.greaterThan(0.52), lit, select(facing.greaterThan(0.02), half, dark));
  });
  let colour = tones[0];
  tones.slice(1).forEach((tone, i) => { colour = select(coat.greaterThan(i + 0.5), tone, colour); });
  // Bare rock is darker where the sea has wet it.
  if (wet) colour = mix(colour, inkOf(c, wet), smoothstep(0.35, 0.42, positionWorld.y).oneMinus().mul(select(coat.lessThan(0.5), 0.6, 0)));
  if (lamps) {
    // By day the water stains the rock beside it; by night it lights it.
    const lamp = inkOf(c, style.glow.tint);
    const light = lamps.at(positionWorld, n).toVar();
    colour = mix(colour.add(lamp.mul(light).mul(0.6)), colour.mul(mix(vec3(1), lamp, light.clamp(0, 0.5))), c.light);
  }
  return colour;
}

// What a line style gives back to be a drawn sea, in the style `style`: inkwater.js's
// settings, and `land`, what the scene's land is painted in (`coats`, a lit, a half lit and a
// shaded colour for each of COATS in lagoon-land.js, `wet` for rock by the water, and `soft`,
// for land that is to look real, which may have `snow` on it), `spray` (`{ tint, size, glow }`)
// and `curl`, how far a tall wave's crest hangs over to one side, in world units.
//
// In a scene, `c.scene` may give, besides what it gives any sheet, `lagoon`: the sea round
// the ridge's sheet as a flat `sea` geometry, the `land` as another, each point's `coat`
// what it is made of, and `offLand(world)`, how far a point is from the land.
export function inkSkin(c, style) {
  const { haze = null, shade = null, sky = null, lagoon = null } = c.scene ?? {};
  const offLand = lagoon?.offLand ?? null;
  // Which pictures of its surroundings a material reads is found by walking its nodes, and
  // the walk does not see into the water's own function: so a style that mirrors the sky
  // reads it once in plain sight as well, and adds none of it.
  const mirrors = style.mirror && sky;
  const seen = (water, world) => {
    const colour = mirrors ? water.add(sky(vec3(0, 1, 0)).mul(0)) : water;
    const lit = shade ? colour.mul(mix(1, SHADED, shade(world))) : colour;
    return haze ? haze(lit) : lit;
  };
  // A wave that curls: its crest hangs over to the side, further the higher it stands.
  const curl = style.curl ?? 0;
  const bend = curl ? (point) => {
    const at = point.toVar();
    // Hardly at all low down, and all at once near the top.
    const over = at.y.max(0).div(CURLS_AT).min(1).pow(2.2).mul(curl);
    return vec3(at.x.add(over), at.y.sub(over.mul(0.22)), at.z.add(over.mul(0.7)));
  } : null;

  const skin = sheetSkin(c, ({ normal, world, unbent, fade, tint, ebb, moved }) => {
    const colour = seen(inkwater(c, style, { world, on: unbent, normal, stood: unbent.y, moved, tint, land: offLand?.(world) ?? null, sky }), world);
    return {
      colour: ebb > 0 ? colour : mix(c.ground, colour, fade),
      // While a picture of the surroundings is taken a style that mirrors them is plain.
      plain: mirrors ? { colour: inkOf(c, style.body) } : null,
      // In a scene the sheet has no cut face to hang a curtain from.
      curtain: lagoon ? false : { colour: mix(c.ground, inkOf(c, style.body), c.fade) },
    };
  }, { step: INK_STEP, lively: style.foam?.lip ? { ...LIVELY, peak: PEAK } : LIVELY, bend, round: ROUNDED });
  if (!skin.extras) return skin;

  const extras = [...skin.extras];
  if (style.spray) extras.push(sprayOf(c, style));
  if (lagoon) {
    const sea = new MeshBasicNodeMaterial();
    const world = positionWorld;
    sea.colorNode = seen(inkwater(c, style, { world, normal: vec3(0, 1, 0), land: offLand(world), sky }), world);
    // Where the ridge's sheet lies level it lies at the sea's own height, and wins.
    sea.polygonOffset = true;
    sea.polygonOffsetFactor = 4;
    sea.polygonOffsetUnits = 4;
    const ground = new MeshBasicNodeMaterial();
    const lamps = style.glow ? lampsOf(c) : null;
    const painted = landIn(c, style, offLand, lamps);
    ground.colorNode = haze ? haze(painted) : painted;
    const object = new Group();
    const land = new Mesh(lagoon.land, ground);
    const water = new Mesh(lagoon.sea, sea);
    // After the sheet and the land, which hide much of it.
    water.renderOrder = 1;
    for (const mesh of [land, water]) {
      mesh.frustumCulled = false;
      object.add(mesh);
    }
    const plain = mirrors ? new MeshBasicNodeMaterial() : null;
    if (plain) plain.colorNode = inkOf(c, style.body);
    const unread = plain && c.scene.reader ? c.scene.reader(water, plain) : null;
    extras.push({
      object,
      ...(lamps && { frame: lamps.frame }),
      dispose() {
        unread?.();
        plain?.dispose();
        sea.dispose();
        ground.dispose();
      },
    });
  }
  return { ...skin, extras };
}
