// THROWAWAY (a spike, not for release): the liquid metal sheet made physical. Rubber ducks
// float on it and are thrown about by the peaks; balls and a block are dropped on it from
// above, bounce, roll off the edge and are dropped again; whatever lands leaves a ring
// spreading over the metal. On the `flat` shape only.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, ConeGeometry, CubeCamera, CubeRenderTarget, Group, HalfFloatType, Mesh, MeshBasicNodeMaterial, Quaternion,
  SphereGeometry, Vector3, Vector4,
} from 'three/webgpu';
import {
  asin, atan, attribute, cos, cubeTexture, dot, exp, float, floor, length, max, mix, modelWorldMatrix, normalGeometry, normalize, positionGeometry, positionWorld,
  cameraViewMatrix, reflect, reflector, smoothstep, sqrt, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { metalSkin, studio } from '../lib/line-metal.js';
import { createSurface } from '../lib/spike-surface.js';

const DUCKS = 6;
const GRAVITY = 26;
// Rings on the metal: how many at once, how fast one spreads (world units a second), and
// how fast it dies away.
const RINGS = 6;
const RING_SPEED = 5;
const RING_FADE = 1.3;
// The key light, as the metal has it.
const KEY = [-0.3, 0.85, -0.45];
// The most the surface may throw something upwards with, in world units a second.
const TOSS = 15;
// How far a tilt of the metal moves what it mirrors, in screens.
const BEND = 0.12;
// The things on the metal mirror their surroundings from a picture of the scene taken in
// all six directions from over the middle of the sheet: its size in pixels a side, how
// high over the sheet it is taken from, and how far off what it shows is taken to be.
const CAPTURE = 256;
const CAPTURE_HEIGHT = 2.5;
const CAPTURE_ROOM = 9;
// Rows of calm metal in front of the live row. The whole sheet stands that far back, so
// its front edge is where the live row would have been.
const APRON = 4;

const YELLOW = [1, 0.6, 0.02];
const ORANGE = [1, 0.2, 0.01];
const BLACK = [0.02, 0.02, 0.03];

// One part of a model: a geometry squashed, turned and moved into place, in one colour.
function part(geometry, colour, { at = [0, 0, 0], scale = [1, 1, 1], tip = 0 } = {}) {
  geometry.scale(...scale);
  geometry.rotateX(tip);
  geometry.translate(...at);
  const colours = new Float32Array(geometry.attributes.position.count * 3);
  for (let i = 0; i < colours.length; i++) colours[i] = colour[i % 3];
  geometry.setAttribute('color', new BufferAttribute(colours, 3));
  return geometry;
}

function joined(parts) {
  const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const colour = new Float32Array(count * 3);
  const index = [];
  let from = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array, from * 3);
    normal.set(g.attributes.normal.array, from * 3);
    colour.set(g.attributes.color.array, from * 3);
    for (const i of g.index.array) index.push(i + from);
    from += g.attributes.position.count;
    g.dispose();
  }
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(position, 3));
  whole.setAttribute('normal', new BufferAttribute(normal, 3));
  whole.setAttribute('color', new BufferAttribute(colour, 3));
  whole.setIndex(index);
  return whole;
}

// A rubber duck about two and a half units long, facing +z, its waterline near y = 0.
const duckGeometry = () => joined([
  part(new SphereGeometry(1, 28, 18), YELLOW, { scale: [0.95, 0.72, 1.25] }),
  part(new ConeGeometry(0.42, 0.9, 16), YELLOW, { tip: -1.05, at: [0, 0.32, -1.05] }),
  part(new SphereGeometry(0.62, 24, 16), YELLOW, { at: [0, 0.98, 0.6] }),
  part(new SphereGeometry(1, 16, 10), ORANGE, { scale: [0.34, 0.12, 0.36], at: [0, 0.9, 1.2] }),
  part(new SphereGeometry(0.085, 10, 8), BLACK, { at: [0.27, 1.16, 1.07] }),
  part(new SphereGeometry(0.085, 10, 8), BLACK, { at: [-0.27, 1.16, 1.07] }),
  part(new SphereGeometry(1, 16, 10), YELLOW, { scale: [0.2, 0.42, 0.72], at: [0.9, 0.1, -0.1] }),
  part(new SphereGeometry(1, 16, 10), YELLOW, { scale: [0.2, 0.42, 0.72], at: [-0.9, 0.1, -0.1] }),
]);

export default {
  name: 'bathtime',
  build: (c) => {
    const surface = createSurface(c.ridge);
    const rings = Array.from({ length: RINGS }, () => uniform(new Vector4()));
    // How far the rings move the metal at a point of the world: each a crest and a trough
    // travelling out from where something landed.
    const ringsAt = (x, z) => {
      let sum = float(0);
      for (const ring of rings) {
        const d = length(vec2(x, z).sub(ring.xy));
        const off = d.sub(ring.z.mul(RING_SPEED));
        const pulse = cos(off.mul(2.6)).mul(exp(off.mul(off).mul(-0.7)));
        sum = sum.sub(pulse.mul(ring.w).mul(exp(ring.z.mul(-RING_FADE))).div(d.mul(0.25).add(1)));
      }
      return sum;
    };
    const ringsNow = (x, z) => {
      let sum = 0;
      for (const { value: ring } of rings) {
        if (ring.w === 0) continue;
        const d = Math.hypot(x - ring.x, z - ring.y);
        const off = d - ring.z * RING_SPEED;
        sum -= (Math.cos(off * 2.6) * Math.exp(-0.7 * off * off) * ring.w * Math.exp(-ring.z * RING_FADE)) / (d * 0.25 + 1);
      }
      return sum;
    };
    let nextRing = 0;
    const ring = (x, z, strength) => {
      rings[nextRing].value.set(x, z, 0, strength);
      nextRing = (nextRing + 1) % RINGS;
    };

    // The metal, with the rings added to its heights.
    const back = c.u.spacing.mul(APRON);
    const dent = (along, row) => ringsAt(along.sub(0.5).mul(c.WIDTH), row.z.sub(back));
    // The metal mirrors what stands on it and falls over it: the scene drawn again from
    // under the sheet's level, looked up where each pixel is on screen, moved by how the
    // metal leans there. Where nothing is mirrored the studio shows, as before.
    const reflection = reflector({ resolutionScale: 0.5 });
    reflection.target.rotateX(-Math.PI / 2);
    const mirror = ({ n, room }) => {
      const lean = cameraViewMatrix.mul(vec4(n.x, 0, n.z, 0)).xy;
      reflection.uvNode = reflection.uvNode.add(vec2(lean.x.negate(), lean.y).mul(BEND));
      const there = smoothstep(0.02, 0.1, length(reflection.rgb.sub(c.background))).mul(smoothstep(0.45, 0.9, n.y));
      return mix(room, reflection.rgb.add(room.mul(0.2)), there);
    };
    const metal = metalSkin({ ...c, place: (along, height, row = c.row) => c.place(along, height.add(dent(along, row)), row).sub(vec3(0, 0, back)) }, { apron: APRON, mirror });

    // Where each thing is, for the metal to darken under it: x, y, z and its radius.
    const spots = [];
    const sheet = metal.extras[0].object.children[0].material;
    const plain = sheet.colorNode;
    const shaded = () => {
      let dark = float(0);
      for (const spot of spots) {
        const d = length(positionWorld.xz.sub(spot.xz));
        const above = spot.y.sub(positionWorld.y).sub(spot.w);
        dark = max(dark, smoothstep(spot.w.mul(2), spot.w.mul(0.5), d).mul(smoothstep(5, 0, above)));
      }
      return mix(plain, plain.mul(0.3), dark.mul(0.5));
    };

    // What a thing shows of its surroundings along `bounce`: the studio, or with `captured`
    // the scene as the capture has it, the studio showing through where that is empty.
    const capture = new CubeRenderTarget(CAPTURE, { type: HalfFloatType });
    const captureCamera = new CubeCamera(0.2, 200, capture);
    const middle = uniform(new Vector3());
    const around = (bounce, captured) => {
      const room = studio(c, bounce);
      if (!captured) return room;
      // The capture is taken from one place; where the ray from this pixel meets a ball
      // round that place is where to look in it.
      const from = positionWorld.sub(middle);
      const b = dot(from, bounce);
      const reach = b.negate().add(sqrt(max(b.mul(b).sub(dot(from, from).sub(CAPTURE_ROOM ** 2)), 0)));
      const shot = cubeTexture(capture.texture, from.add(bounce.mul(reach))).rgb;
      return mix(room, shot.add(room.mul(0.15)), smoothstep(0.02, 0.1, length(shot.sub(c.background))));
    };
    // How a thing's surface stands to the eye and the light.
    const seen = () => {
      const n = normalize(varying(modelWorldMatrix.mul(vec4(normalGeometry, 0)).xyz));
      const eye = normalize(c.camera.position.sub(positionWorld));
      return { n, bounce: reflect(eye.negate(), n), ndv: dot(n, eye).clamp(0, 1) };
    };
    // Shiny plastic in the colour `base`.
    const glossy = (base, captured) => {
      const s = seen();
      const key = normalize(vec3(...KEY));
      const facing = dot(s.n, key).mul(0.5).add(0.5);
      const sheen = float(1).sub(s.ndv).pow(4).mul(0.6).add(0.08);
      const spark = dot(s.bounce, key).max(0).pow(50).mul(0.9);
      return base.mul(mix(0.3, 1.05, facing.mul(facing))).add(around(s.bounce, captured).mul(sheen)).add(vec3(spark));
    };
    const material = (colour) => {
      const m = new MeshBasicNodeMaterial();
      m.colorNode = colour;
      return m;
    };
    // Each material twice: as it is seen, and as the capture is taken, when nothing may
    // look into the capture it is being drawn into.
    const made = (captured) => ({
      duck: material(glossy(attribute('color', 'vec3'), captured)),
      chrome: material((() => {
        const s = seen();
        return around(s.bounce, captured).mul(mix(vec3(0.85), vec3(1), float(1).sub(s.ndv).pow(5))).add(dot(s.bounce, normalize(vec3(...KEY))).max(0).pow(90));
      })()),
      checks: material((() => {
        const p = normalize(positionGeometry);
        const u = atan(p.z, p.x).div(Math.PI).mul(4).add(8);
        const v = asin(p.y.clamp(-1, 1)).div(Math.PI).mul(4).add(8);
        return glossy(mix(vec3(0.92), c.stops[0], floor(u).add(floor(v)).mod(2)), captured);
      })()),
      ball: material(glossy(c.stops[2], captured)),
      block: material(glossy(c.stops[1], captured)),
    });
    const materials = made(true);
    const plains = made(false);
    const geometries = { duck: duckGeometry(), ball: new SphereGeometry(1, 40, 24), block: new BoxGeometry(1.5, 1.5, 1.5) };

    const group = new Group();
    group.add(reflection.target);
    const bodies = [];
    const add = (kind, geometry, look, size, radius, more = {}) => {
      const mesh = new Mesh(geometry, materials[look]);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.scale.setScalar(size);
      group.add(mesh);
      const spot = uniform(new Vector4(0, 1000, 0, 1));
      spots.push(spot);
      bodies.push({
        kind, mesh, spot, size, look, r: radius, mass: radius ** 3 * (kind === 'duck' ? 0.4 : 1),
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new Quaternion(), spin: new Vector3(),
        alive: false, wait: 0, age: 0, leaving: 0, seenAt: null, afloat: false, yaw: 0, turn: 0,
        home: (Math.random() - 0.5) * 5, berth: 0.08 + Math.random() * 0.3, ...more,
      });
    };
    for (let i = 0; i < DUCKS; i++) {
      const size = i === 0 ? 0.85 : 0.42 + Math.random() * 0.2;
      add('duck', geometries.duck, 'duck', size, size * 0.85, { wait: 0.3 + i * 0.35 });
    }
    add('drop', geometries.ball, 'chrome', 0.8, 0.8);
    add('drop', geometries.ball, 'checks', 0.7, 0.7);
    add('drop', geometries.ball, 'ball', 0.55, 0.55);
    add('drop', geometries.block, 'block', 0.7, 0.85);
    add('drop', geometries.ball, 'checks', 1.05, 1.05);
    add('drop', geometries.ball, 'chrome', 0.5, 0.5);
    sheet.colorNode = shaded();

    const height = (x, z) => {
      const h = surface.heightAt(x, z);
      return h === null ? null : h + ringsNow(x, z);
    };
    const turned = new Quaternion();
    const upright = new Quaternion();
    const axis = new Vector3();
    const UP = new Vector3(0, 1, 0);
    let sinceDrop = 0;
    // Where the loudest band stands across the sheet, followed slowly.
    let loudest = 0;

    // Lets `b` go from above the nearer part of the sheet.
    const drop = (b, from) => {
      const [near, far] = surface.reach();
      b.x = (Math.random() - 0.5) * (surface.WIDTH - 7);
      b.z = near + (far - near) * (0.08 + Math.random() * 0.5);
      b.y = (height(b.x, b.z) ?? 0) + from;
      b.vx = (Math.random() - 0.5) * 2;
      b.vz = (Math.random() - 0.5) * 2;
      b.vy = -2;
      b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(4);
      b.q.identity();
      b.yaw = Math.random() * Math.PI * 2;
      b.turn = (Math.random() - 0.5) * 0.8;
      b.alive = true;
      b.age = 0;
      b.leaving = 0;
      b.seenAt = null;
      b.afloat = false;
    };

    const move = (b, dt) => {
      const hs = height(b.x, b.z);
      const on = hs !== null;
      let gx = 0;
      let gz = 0;
      if (on) {
        const e = 0.3;
        gx = ((height(b.x + e, b.z) ?? hs) - (height(b.x - e, b.z) ?? hs)) / (2 * e);
        gz = ((height(b.x, b.z + e) ?? hs) - (height(b.x, b.z - e) ?? hs)) / (2 * e);
      }
      const slope = Math.hypot(gx, 1, gz);
      const nx = -gx / slope;
      const ny = 1 / slope;
      const nz = -gz / slope;
      // How fast the surface under it is coming up.
      const rose = on && b.seenAt !== null ? Math.min(Math.max((hs - b.seenAt) / dt, -TOSS), TOSS) : 0;
      b.seenAt = on ? hs : null;
      b.vy -= GRAVITY * dt;

      if (b.kind === 'duck') {
        const was = b.afloat;
        const sunk = on ? hs + b.r * 0.3 - b.y : -1;
        b.afloat = sunk > -0.15;
        if (b.afloat) {
          // Held up by the metal and carried by it, and sliding down its slopes.
          b.vy += (sunk * 240 - (b.vy - rose) * 16) * dt;
          b.vx += (-gx * 16 - b.vx * 1.4) * dt;
          b.vz += (-gz * 16 - b.vz * 1.4) * dt;
          // A slow current draws it back to where the loudest band is, each duck to a
          // place of its own beside it, so it is never left in the calm for long.
          // Its place is behind the live row, never in the calm strip in front of it.
          const [front, end] = surface.reach();
          const live = front - c.u.spacing.value * APRON;
          b.vx += (loudest + b.home - b.x) * 1.1 * dt;
          b.vz += (live + (end - live) * b.berth - b.z) * 1.3 * dt;
          const floor = hs - b.r * 0.3;
          if (b.y < floor) {
            b.y = floor;
            if (b.vy < rose) b.vy = rose;
          }
          if (!was && b.vy < -5) ring(b.x, b.z, Math.min(-b.vy * 0.02 * b.r, 0.35));
          b.spin.multiplyScalar(Math.exp(-6 * dt));
        } else if (was && b.vy > 5) {
          // Thrown: it tumbles until it lands.
          const way = Math.random() * Math.PI * 2;
          b.spin.set(Math.cos(way), 0, Math.sin(way)).multiplyScalar(b.vy * 0.45);
        }
        // Kept in the bath.
        const [near, far] = surface.reach();
        const wide = surface.WIDTH / 2 - 1.3;
        if (Math.abs(b.x) > wide) b.vx -= Math.sign(b.x) * (Math.abs(b.x) - wide) * 60 * dt;
        const front = near - 0.9;
        const back = near + (far - near) * 0.62;
        if (b.z > front) b.vz -= (b.z - front) * 60 * dt;
        if (b.z < back) b.vz += (back - b.z) * 60 * dt;
      } else {
        const sunk = on ? hs + b.r - b.y : -1;
        if (sunk > 0) {
          const vn = b.vx * nx + (b.vy - rose) * ny + b.vz * nz;
          if (vn < 0) {
            const kick = -(1 + (vn < -2 ? 0.55 : 0)) * vn;
            b.vx += kick * nx;
            b.vy += kick * ny;
            b.vz += kick * nz;
            if (vn < -5) ring(b.x, b.z, Math.min(-vn * 0.03 * b.r, 0.6));
          }
          b.y += sunk * 0.8;
          const rub = Math.exp(-0.5 * dt);
          b.vx *= rub;
          b.vz *= rub;
          // It rolls the way it goes.
          b.spin.set(ny * b.vz - nz * b.vy, nz * b.vx - nx * b.vz, nx * b.vy - ny * b.vx).divideScalar(b.r);
        }
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      if (b.kind === 'duck' && b.afloat) {
        // It rights itself, leans with the slope and turns to face the way it drifts.
        if (Math.hypot(b.vx, b.vz) > 0.7) {
          let to = Math.atan2(b.vx, b.vz) - b.yaw;
          to = Math.atan2(Math.sin(to), Math.cos(to));
          b.yaw += to * Math.min(2.5 * dt, 1);
        } else b.yaw += b.turn * dt;
        axis.set(-gx * 0.7, 1, -gz * 0.7).normalize();
        upright.setFromUnitVectors(UP, axis).multiply(turned.setFromAxisAngle(UP, b.yaw));
        b.q.slerp(upright, 1 - Math.exp(-9 * dt));
      } else {
        const turn = b.spin.length() * dt;
        if (turn > 1e-5) b.q.premultiply(turned.setFromAxisAngle(axis.copy(b.spin).normalize(), turn));
      }
    };

    const knock = (a, b) => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const d = Math.hypot(dx, dy, dz);
      const reach = a.r + b.r;
      if (d >= reach || d < 1e-4) return;
      const nx = dx / d;
      const ny = dy / d;
      const nz = dz / d;
      const share = a.mass / (a.mass + b.mass);
      const over = reach - d;
      a.x -= nx * over * (1 - share);
      a.y -= ny * over * (1 - share);
      a.z -= nz * over * (1 - share);
      b.x += nx * over * share;
      b.y += ny * over * share;
      b.z += nz * over * share;
      const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
      if (vn >= 0) return;
      const push = (-1.5 * vn) / (1 / a.mass + 1 / b.mass);
      a.vx -= (push / a.mass) * nx;
      a.vy -= (push / a.mass) * ny;
      a.vz -= (push / a.mass) * nz;
      b.vx += (push / b.mass) * nx;
      b.vy += (push / b.mass) * ny;
      b.vz += (push / b.mass) * nz;
    };

    // Takes the capture: the scene as it stood last frame, with every material that would
    // look into the capture changed for its twin that does not.
    const sheets = metal.extras[0];
    const take = () => {
      const stage = globalThis.pulsr?.stage;
      let top = group;
      while (top.parent) top = top.parent;
      if (!stage || top !== stage.scene) return;
      const [near, far] = surface.reach();
      middle.value.set(0, CAPTURE_HEIGHT, near + (far - near) * 0.3);
      captureCamera.position.copy(middle.value);
      for (const skin of sheets.object.children) skin.material = sheets.plain;
      for (const b of bodies) b.mesh.material = plains[b.look];
      captureCamera.update(stage.renderer, stage.scene);
      for (const skin of sheets.object.children) skin.material = sheets.material;
      for (const b of bodies) b.mesh.material = materials[b.look];
    };

    const frame = ({ dt, values, shared }) => {
      const step = Math.min(dt, 1 / 30);
      if (!(step > 0)) return;
      take();
      surface.update(!!values?.rising, APRON, c.u.spacing.value * APRON);
      for (const { value } of rings) if (value.w !== 0) {
        value.z += step;
        if (value.z > 6) value.w = 0;
      }

      // Ducks come back a moment after they are lost. Something is dropped on a beat, or
      // after a while without one; the one that has been down longest makes room for it.
      const drops = bodies.filter((b) => b.kind === 'drop');
      sinceDrop += step;
      const beat = shared?.signals.beat.value ?? 0;
      const peakAt = ((shared?.signals.peakAt.value ?? 0.5) - 0.5) * surface.WIDTH * 0.7;
      loudest += (peakAt - loudest) * Math.min(step * 0.8, 1);
      if (sinceDrop > 0.6 && (beat > 0.8 || sinceDrop > 2.4)) {
        sinceDrop = 0;
        const spare = drops.find((b) => !b.alive);
        if (spare) drop(spare, 9 + Math.random() * 5);
        else {
          const oldest = drops.filter((b) => !b.leaving && b.age > 7).sort((a, b) => b.age - a.age)[0];
          if (oldest) oldest.leaving = 1e-3;
        }
      }
      for (const b of bodies) {
        if (!b.alive) {
          if (b.kind !== 'duck') continue;
          b.wait -= step;
          if (b.wait <= 0) drop(b, 3 + Math.random() * 4);
          continue;
        }
        b.age += step;
        move(b, step);
        if (b.leaving) b.leaving += step * 2.5;
        if (b.y < -9 || b.leaving >= 1) {
          b.alive = false;
          b.wait = 1;
        }
      }
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) if (bodies[i].alive && bodies[j].alive) knock(bodies[i], bodies[j]);
      }
      for (const b of bodies) {
        b.mesh.visible = b.alive;
        if (!b.alive) {
          b.spot.value.set(0, 1000, 0, 1);
          continue;
        }
        const size = b.size * (1 - Math.min(b.leaving, 1));
        b.mesh.position.set(b.x, b.y, b.z);
        b.mesh.quaternion.copy(b.q);
        b.mesh.scale.setScalar(Math.max(size, 1e-3));
        b.spot.value.set(b.x, b.y, b.z, Math.max(b.r * (1 - b.leaving), 0.05));
      }
    };

    return {
      ...metal,
      // The sheet hides what is behind it by itself, and the rows' curtains would stand in
      // front of it where it has moved back.
      curtain: false,
      extras: [
        ...metal.extras,
        {
          object: group,
          frame,
          dispose: () => {
            for (const g of Object.values(geometries)) g.dispose();
            for (const m of [...Object.values(materials), ...Object.values(plains)]) m.dispose();
            capture.dispose();
            reflection.dispose();
          },
        },
      ],
    };
  },
};
