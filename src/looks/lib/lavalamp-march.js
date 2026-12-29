// The inside of the glass, worked out per pixel: a ray bent as it goes into the liquid is walked
// to the wax. The wax is a few balls with necks and two pools; the horns the music throws out of
// them (lavalamp-horns.js) are tapered rods with round ends, each run smoothly into its own body.
import { uniform, uniformArray, Break, Fn, If, Loop, abs, clamp, dot, float, int, length, max, min, mix, normalize, select, smoothstep, vec3, vec4 } from 'three/tsl';
import { HORNS, POOL_HORNS } from './lavalamp-horns.js';
import { GLASS } from './lavalamp-sizes.js';
import { TUNE } from './lavalamp-tune.js';
import { BLOBS, FOOT, TOP } from './lavalamp-wax.js';
import { taking } from './ridge-rays.js';

// Over how much two bodies of wax run into one another, and a droplet into one, in world units.
const MELD = 0.16;
const BEAD = 0.09;
// The most steps a ray takes, the share of the distance it trusts, and its least step.
const STEPS = 48;
const TRUST = 0.95;
const LEAST = 0.006;
// The wax keeps this far off the glass, and is pressed flat against it over this much.
const FILM = 0.022;
const PRESSED = 0.13;
// How much lower a pool's face is at the glass than in its middle, in world units.
const DOME = 0.1;

// The lesser of two distances, run together smoothly over `k`.
const meet = (a, b, k) => {
  const h = max(float(k).sub(abs(a.sub(b))), 0).div(k).toVar();
  return min(a, b).sub(h.mul(h).mul(h).mul(k).div(6));
};

export function createMarch(wax) {
  const heads = uniformArray(wax.heads, 'vec4');
  const tails = uniformArray(wax.tails, 'vec4');
  const reaches = uniformArray(wax.reaches, 'vec4');
  const tips = uniformArray(wax.horns.tips, 'vec4');
  const poolFeet = uniformArray(wax.horns.poolFeet, 'vec4');
  const poolTips = uniformArray(wax.horns.poolTips, 'vec4');
  const droplets = uniformArray(wax.horns.droplets, 'vec4');
  const foot = uniform(wax.pools.foot);
  const crown = uniform(wax.pools.crown);
  const poolReach = [uniform(0), uniform(0)];
  const poolCount = [uniform(0, 'int'), uniform(0, 'int')];
  const dropletCount = uniform(0, 'int');
  const soft = uniform(TUNE.soft);
  const thickFoot = uniform(TUNE.foot);

  const glassR = (y) => {
    let r = float(GLASS[0][1]);
    for (let i = 1; i < GLASS.length; i++) {
      const [y0, r0] = GLASS[i - 1];
      const [y1, r1] = GLASS[i];
      r = r.add(clamp(y.sub(y0).div(y1 - y0), 0, 1).mul(r1 - r0));
    }
    return r;
  };

  // A rod from the origin to `tip`, seen from `q`: `wide` its radius at its foot, less for one
  // so short that narrowing from that to its tip would leave a crease.
  const rod = (q, tip, wide) => {
    const long = max(dot(tip.xyz, tip.xyz), 1e-5).toVar();
    const s = clamp(dot(q, tip.xyz).div(long), 0, 1).toVar();
    return length(q.sub(tip.xyz.mul(s))).sub(mix(min(wide, tip.w.add(long.mul(1.5))), tip.w, s));
  };

  // The wax at `p`: its distance, and how far out of its own round body the point stands. A body
  // whose nearest possible point is too far off to touch what is already found is passed over
  // whole, horns and all, which changes nothing but the time it takes.
  const body = Fn(([p]) => {
    const d = float(9).toVar();
    const out = float(0).toVar();
    const wide = glassR(p.y).toVar();
    // Joins one more body on: `far` its distance, `bare` its distance without its horns.
    const join = (far, bare, k) => {
      const share = clamp(d.sub(far).div(k).mul(0.5).add(0.5), 0, 1);
      out.assign(mix(out, bare, share));
      d.assign(meet(d, far, k));
    };
    // The pools stand a little higher in the middle.
    const part = length(p.xz).div(wide).toVar();
    const dish = part.mul(part).mul(DOME).toVar();
    for (const side of [0, 1]) {
      const bare = (side ? crown.sub(p.y) : p.y.sub(foot)).add(dish).mul(0.94).toVar();
      const far = bare.toVar();
      const reach = poolReach[side];
      If(bare.sub(reach).lessThan(d.add(MELD)), () => {
        Loop({ start: int(0), end: poolCount[side], type: 'int', condition: '<', name: 'm' }, ({ m }) => {
          const tip = poolTips.element(m.add(side * POOL_HORNS)).toVar();
          const at = poolFeet.element(m.add(side * POOL_HORNS)).toVar();
          far.assign(meet(far, rod(p.sub(at.xyz), tip, at.w), soft));
        });
        join(far, bare, MELD);
      });
    }
    Loop(BLOBS, ({ i }) => {
      const a = heads.element(i);
      If(a.w.greaterThan(0), () => {
        const b = tails.element(i);
        const pa = p.sub(a.xyz).toVar();
        const ba = b.xyz.sub(a.xyz).toVar();
        const h = clamp(dot(pa, ba).div(max(dot(ba, ba), 1e-5)), 0, 1).toVar();
        // The neck narrows quickly from the head and then runs even.
        const bare = length(pa.sub(ba.mul(h))).sub(mix(a.w, b.w, smoothstep(0, 0.6, h))).toVar();
        const far = bare.toVar();
        // The horns are met only within the ball that holds them all.
        const held = reaches.element(i).toVar();
        const ball = length(pa).sub(a.w).sub(held.x).toVar();
        If(min(bare, ball).lessThan(d.add(MELD)), () => {
          If(ball.lessThan(min(d, bare).add(MELD)), () => {
            Loop({ start: int(0), end: int(held.y), type: 'int', condition: '<', name: 'j' }, ({ j }) => {
              const tip = tips.element(int(i).mul(HORNS).add(j)).toVar();
              far.assign(meet(far, rod(pa, tip, tip.w.mul(thickFoot)), soft));
            });
          });
          join(far, bare, MELD);
        });
      });
    });
    Loop({ start: int(0), end: dropletCount, type: 'int', condition: '<', name: 'k' }, ({ k }) => {
      const b = droplets.element(k).toVar();
      d.assign(meet(d, length(p.sub(b.xyz)).sub(b.w), BEAD));
    });
    // Against the glass it is pressed flat, and rounded off at the edge of where it touches.
    const wall = length(p.xz).sub(wide.sub(FILM)).toVar();
    return vec4(meet(d.negate(), wall.negate(), PRESSED).negate(), out, wall, 1);
  }).setLayout(taking('waxBody', 'vec4', { p: 'vec3' }));

  // Walks from `from` along `way`: how far to the wax, how near it came, and where that was.
  const walk = Fn(([start, way]) => {
    const t = float(0.004).toVar();
    const least = float(9).toVar();
    const leastAt = float(0).toVar();
    Loop(STEPS, () => {
      const p = start.add(way.mul(t)).toVar();
      // Out of the far side of the glass, or its ends.
      If(length(p.xz).greaterThan(glassR(p.y).add(0.01)).or(p.y.lessThan(FOOT - 0.02)).or(p.y.greaterThan(TOP + 0.02)), () => { Break(); });
      const d = body(p).x.toVar();
      If(d.lessThan(least), () => { least.assign(d); leastAt.assign(t); });
      If(d.lessThan(0.002), () => { Break(); });
      t.addAssign(max(d.mul(TRUST), LEAST));
    });
    return vec3(t, least, leastAt);
  }).setLayout(taking('waxWalk', 'vec3', { start: 'vec3', way: 'vec3' }));

  // What the light needs to know of the wax at `p`, looked at along `way`: which way it faces,
  // how much of it lies behind that point (0 for next to none) and how far out on a horn it is.
  // All of it is read in one loop, because the wax written out once for each reading makes a
  // shader so long that the shading costs four times what the walk does.
  const survey = (p, way) => {
    const n = vec3(0).toVar();
    const behind = float(0).toVar();
    const out = float(0).toVar();
    Loop({ start: int(0), end: int(7), type: 'int', condition: '<', name: 'look' }, ({ look }) => {
      const k = vec3(
        select(look.equal(0).or(look.equal(3)), 1, -1), select(look.greaterThan(1), 1, -1), select(look.equal(1).or(look.equal(3)), 1, -1),
      ).toVar();
      const round = look.lessThan(4);
      const deep = select(look.equal(4), 0.07, select(look.equal(5), 0.18, 0));
      const b = body(p.add(select(round, k.mul(0.009), way.mul(deep)))).toVar();
      If(round, () => { n.addAssign(k.mul(b.x)); })
        .ElseIf(look.lessThan(6), () => { behind.addAssign(clamp(b.x.negate(), 0, 0.2)); })
        .Else(() => { out.assign(b.y); });
    });
    return { n: normalize(n), behind, out };
  };

  // Hands on where the wax is now.
  function update() {
    foot.value = wax.pools.foot;
    crown.value = wax.pools.crown;
    poolReach.forEach((u, side) => { u.value = Math.max(wax.horns.poolReach[side], 0); });
    poolCount.forEach((u, side) => { u.value = wax.horns.counts.pools[side]; });
    dropletCount.value = wax.horns.counts.droplets;
    soft.value = TUNE.soft;
    thickFoot.value = TUNE.foot;
  }

  return { walk, survey, update };
}
