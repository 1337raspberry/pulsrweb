// The lava lamp's metal cap: at rest on the glass, trembling as a drop comes near, blown off on the
// drop, tumbling, and back on the glass by DROP.cap[1] with a small rattle.
import { DoubleSide, Group, LatheGeometry, Mesh, MeshBasicNodeMaterial, Vector2 } from 'three/webgpu';
import {
  Fn, abs, clamp, cameraPosition, dot, exp, faceDirection, float, length, max, min, mix, normalize, normalWorld, positionLocal, positionWorld, pow, reflect, select, smoothstep, varying, vec3,
} from 'three/tsl';
import { onFilm } from './hall.js';
import { TEAK, box } from './lavalamp-light.js';
import { AMP, CAP, DROP, TABLE } from './lavalamp-sizes.js';
import { mx_noise_float } from './noise.js';

// How fast it is thrown up and how fast it falls in the end, in units a second, and how high over
// the glass it is taken to be while it is out of the picture.
const THROWN = 21;
const FALLS = 14;
const HIGH = 9;
// How far it is thrown towards the eye and to the side, in units.
const ASIDE = [0.75, 0, 1.5];
// The clink: how high it hops on landing, how long that takes in seconds, how far it tips in
// radians, how fast the rattle runs round and how soon it dies away in seconds.
const HOP = 0.16;
const HOP_FOR = 0.2;
const TIPS = 0.16;
const RATTLE = 34;
const DIES = 0.17;
// The trembling just before a drop, at its most: how far the cap tips in radians, how fast it does
// so and how fast it goes round, in radians a second, and how high the steam lifts it, in units.
const SHAKES = 0.17;
const SHAKE = [38, 13];
const LIFTS = 0.045;

// The cap for the look being built with the context `c`, lit by the lamp's `light`, `{ glow, colour }`.
export function createCap(c, light) {
  const [[foot, wide], [top, narrow]] = CAP;
  const tall = top - foot;

  // Spun from one sheet: a thin rolled lip, a straight side, a tight shoulder and a flat top, then
  // back down its inside. Heights are from the lip. Each stretch is a sheet of its own, so that the
  // corners between them are crisp.
  const side = (y) => wide + (narrow - wide) * (y / tall);
  const sheets = [
    [[0.012, wide - 0.03], [0.001, wide - 0.012], [0.004, wide - 0.001], [0.014, wide + 0.004], [0.024, wide]],
    [[0.024, side(0.024) - 0.004], [tall - 0.022, side(tall - 0.022) - 0.004]],
    Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * (Math.PI / 2); return [tall - 0.022 + Math.sin(a) * 0.022, side(tall) - 0.026 + Math.cos(a) * 0.022]; }),
    [[tall, side(tall) - 0.026], [tall + 0.004, 0.0001]],
    [[tall - 0.02, 0.0001], [tall - 0.02, side(tall) - 0.03], [0.012, wide - 0.03]],
  ];

  const { glow, colour: thrown } = light;
  // What polished metal shows from `p` along `r`: the walls the lamp lights, with its pool of light
  // on the ceiling, a window and a door ajar, the valves' glow, and the table under it all.
  const mirrors = (p, r) => {
    const cast = thrown.mul(glow);
    const day = c.light;
    const flat = max(length(r.xz), 1e-3);
    const turn = r.x.div(flat).toVar();
    const ahead = select(r.z.greaterThan(0), 1, 0);
    const cool = vec3(0.8, 0.88, 1);
    const wall = cast.mul(smoothstep(-0.3, 1, r.z.negate()).mul(0.22).add(0.02)).mul(exp(abs(r.y).mul(-1.3))).toVar();
    wall.addAssign(mix(vec3(0.012), c.background.mul(0.3).add(0.05), day));
    wall.addAssign(cast.mul(smoothstep(0.45, 1, r.y)).mul(0.16));
    // Between the uprights it is dark, which is what makes them read as metal.
    const pane = box(turn, -0.86, -0.6, 0.012).mul(smoothstep(0.008, 0.02, abs(turn.add(0.745)))).mul(smoothstep(0.01, 0.03, abs(r.y.sub(0.36))));
    wall.addAssign(mix(cool, thrown, 0.15).mul(pane).mul(box(r.y, -0.15, 0.78, 0.05)).mul(ahead).mul(mix(0.75, 2.1, day)));
    const strips = box(turn, 0.6, 0.67, 0.008).mul(0.85).add(box(turn, 0.24, 0.52, 0.12).mul(0.1)).add(box(turn, 0.9, 1.1, 0.03).mul(0.16)).mul(ahead);
    wall.addAssign(mix(cool, thrown, 0.35).mul(strips).mul(mix(0.6, 1.4, day)).mul(smoothstep(-0.4, -0.1, r.y)));
    // The valves, low on the left.
    wall.addAssign(vec3(1, 0.42, 0.12).mul(exp(r.y.add(0.42).mul(5).pow2().negate())).mul(exp(turn.add(0.93).mul(7).pow2().negate())).mul(0.5));
    // The table and the amplifier's top, seen when it is thrown.
    const down = min(r.y, -1e-3).toVar();
    const hit = p.xz.add(r.xz.mul(p.y.div(down.negate()))).toVar();
    const on = box(hit.x, TABLE.x[0], TABLE.x[1], 0.05).mul(box(hit.y, TABLE.z[0], TABLE.z[1], 0.05));
    const far = dot(hit, hit);
    const ground = TEAK.mul(cast.mul(float(5).div(far.add(3))).add(mix(vec3(0.03, 0.035, 0.05), vec3(0.7), day))).mul(on)
      .mul(select(hit.x.lessThan(AMP.at[0] + AMP.size[0] / 2), 0.45, 1)).add(cast.mul(0.02).add(0.006));
    return mix(wall, ground, smoothstep(-0.5, -0.35, r.y).oneMinus());
  };
  // `inside` is 1 for the hollow of it, which mirrors little but the light that comes up into it.
  const metal = (inside) => {
    const made = new MeshBasicNodeMaterial({ side: DoubleSide });
    made.colorNode = Fn(() => {
      const at = varying(positionLocal).toVar();
      const p = positionWorld.toVar();
      const n = normalize(normalWorld).mul(faceDirection).toVar();
      const look = normalize(p.sub(cameraPosition)).toVar();
      // Spun metal is never quite true: the faintest rings, which break the long reflections.
      const ripple = mx_noise_float(vec3(at.y.mul(7), at.x.mul(0.8), at.z.mul(0.8))).mul(0.014);
      const back = reflect(look, normalize(n.add(vec3(0, ripple, 0)))).toVar();
      const graze = pow(clamp(dot(n, look).add(1), 0, 1), 5);
      const seen = mirrors(p, back).mul(mix(vec3(0.72, 0.74, 0.78), vec3(1), graze)).mul(inside ? 0.12 : 1.25).toVar();
      // The bulb's light: a line at the seam from the glass under it, up inside it, and the open neck
      // shining in whatever part of it looks that way once it is off.
      const from = vec3(0, foot - 0.1, 0).sub(p).toVar();
      const far = max(length(from), 0.05).toVar();
      const shone = pow(clamp(dot(back, from.div(far)), 0, 1), 10).mul(1.6).add(inside ? clamp(dot(n, from.div(far)).mul(0.6).add(0.4), 0, 1).mul(1.7).mul(smoothstep(0.02, 0.3, at.y).mul(0.6).oneMinus()) : 0).div(far.mul(far).mul(0.35).add(1));
      const seam = exp(at.y.mul(-60)).mul(1.1).add(exp(at.y.mul(-14)).mul(0.16)).mul(smoothstep(0.35, 1.1, far).oneMinus());
      seen.addAssign(thrown.mul(glow).mul(inside ? shone : shone.mul(smoothstep(0.2, 0.9, far)).add(seam)));
      return onFilm(seen);
    })();
    return made;
  };
  const [outer, hollow] = [metal(0), metal(1)];

  const group = new Group();
  const cap = new Group();
  for (const sheet of sheets) cap.add(new Mesh(new LatheGeometry(sheet.map(([y, r]) => new Vector2(r, y)), 128), sheet === sheets.at(-1) ? hollow : outer));
  // It turns about its own middle as it flies.
  const middle = new Group();
  cap.position.y = -tall / 2;
  middle.add(cap);
  group.add(middle);

  let seconds = 0;
  // Tips it by `a` towards the way `round`, and stands it on whichever edge is lowest.
  function tip(a, round, lift = 0) {
    middle.rotation.set(Math.cos(round) * a, 0, Math.sin(round) * a);
    middle.position.set(0, foot + tall / 2 + Math.sin(Math.abs(a)) * wide * 0.92 + lift, 0);
  }
  // `t` is the seconds since the last drop and `near` how close the next seems, 0 to 1.
  function frame({ dt, t, near }) {
    seconds += dt;
    const [, lands] = DROP.cap;
    // The goo is out from under it on the very frame of the drop, so it goes then too.
    if (t < lands) {
      const slowing = 1.15;
      const up = foot + 1.5 + (THROWN / slowing) * (1 - Math.exp(-t * slowing));
      const left = lands - t;
      const down = foot + FALLS * left;
      // Coming down it swings in over the neck, still turning, and is level as it lands.
      const falling = left < HIGH / FALLS;
      if (falling) {
        const s = left / (HIGH / FALLS);
        middle.position.set(0.5 * Math.sin(s * 3.2) * s, down + tall / 2, 0.55 * s);
        middle.rotation.set(s * 5.2 + 0.1, seconds * 2, s * -2.6 + 0.12);
      } else {
        const out = 1 - Math.exp(-t * 2.4);
        middle.position.set(ASIDE[0] * out, up + tall / 2, ASIDE[2] * out);
        middle.rotation.set(t * 11 + 0.25, t * 2, t * -6.5 - 0.2);
      }
      middle.visible = falling || up < foot + 14;
      return;
    }
    middle.visible = true;
    const after = t - lands;
    if (after < 1.6) {
      // One hop, then it rattles round on its lip and lies still.
      const hop = after < HOP_FOR ? HOP * 4 * (after / HOP_FOR) * (1 - after / HOP_FOR) : 0;
      const second = after > HOP_FOR && after < HOP_FOR * 1.55 ? HOP * 0.9 * ((after - HOP_FOR) / (HOP_FOR * 0.55)) * (1 - (after - HOP_FOR) / (HOP_FOR * 0.55)) : 0;
      tip(TIPS * Math.exp(-after / DIES), 0.7 + after * RATTLE * (1 + after), hop + second);
      return;
    }
    // At rest; as the music nears a drop it trembles like the lid of a boiling pan, tipping on one
    // edge and then another, and whatever hits lifts it clear.
    const shake = near ** 1.6;
    const hit = Math.max(c.signals.beat.value, c.signals.hit.value);
    const a = shake * SHAKES * (0.45 + 0.55 * Math.abs(Math.sin(seconds * SHAKE[0]))) * (0.7 + 0.3 * hit);
    tip(a, seconds * SHAKE[1] + 1.3 * Math.sin(seconds * 9.7), shake * LIFTS * (0.75 * hit + 0.25 * Math.abs(Math.sin(seconds * 27))));
  }
  return { group, frame };
}
