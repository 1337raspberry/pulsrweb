// The lava lamp: its chrome foot, the glass and what is in it. The cap is a part of its own
// (lavalamp-cap.js). It is what lights the room: how brightly it glows and the colour of what it
// throws are the uniforms the room reads.
import { Color, Group, LatheGeometry, Mesh, MeshBasicNodeMaterial, Vector2 } from 'three/webgpu';
import { Fn, If, abs, cameraPosition, clamp, dot, exp, float, length, max, min, mix, normalLocal, normalize, positionLocal, pow, reflect, refract, select, smoothstep, uniform, varying, vec3, fwidth } from 'three/tsl';
import { onFilm } from './hall.js';
import { TEAK, box } from './lavalamp-light.js';
import { createMarch } from './lavalamp-march.js';
import { AMP, BASE, DROP, GLASS, TABLE } from './lavalamp-sizes.js';
import { TUNE } from './lavalamp-tune.js';
import { FOOT, TOP } from './lavalamp-wax.js';
import { mx_noise_float } from './noise.js';

// The bulb: seconds to rise to a kick and to fall away from one.
const QUICK = 0.018;
const FALLS = 0.12;
// The liquid bends light a little less than water does, which would draw every blob out sideways
// until its horns had no room left in the glass.
const WATER = 1 / 1.2;
// The glass is white with light for this long into a drop, in seconds, and the least and the most
// the lamp glows.
const FADES = 0.32;
// How long the bulb stays brighter for it, with the same meaning.
const AFTERGLOW = 0.9;
const GLOWS = [0.05, 2];
const WHITE = new Color(1, 1, 1);

// The lamp for the look being built with the context `c`, with `wax` (lavalamp-wax.js) in it.
// `light` is `{ glow, colour }`, the uniforms it writes. The glow is 1 at the loudest beat and
// up to 2 on a drop.
export function createLamp(c, wax, light) {
  const m = createMarch(wax);
  const group = new Group();

  const { glow, colour: thrown } = light;
  // The white-out on a drop, and how much the liquid is lit when there is no wax in it.
  const white = uniform(0);
  // How much brighter a beat makes the wax.
  const pulse = uniform(0);
  const [low, middle, high] = c.stops;
  // A palette may be one colour three times over: the liquid is told from the wax by how much
  // light it holds, not by its colour alone.
  const waxHot = high;
  const waxCool = middle;
  const alike = clamp(length(high.sub(low)).mul(1.6), 0, 1).oneMinus();
  const liquid = pow(low, vec3(1.7)).mul(alike.mul(0.75).oneMinus());
  // Light that has come a long way through wax is deeper in colour: `deep` is 0 for none of it.
  const deepened = (colour, deep) => pow(max(colour, 1e-3), vec3(deep.mul(1.5).add(1.3)));

  // How much of the bulb's light reaches a height.
  const reach = (y) => {
    const up = max(y.sub(FOOT), 0).div(0.85);
    return float(1).div(up.mul(up).add(1));
  };

  // A tall window of four panes to the left of the eye, as a mirror shows it, by the way looked.
  const windowAt = (way) => {
    const side = way.x.div(max(way.z.abs(), 0.05)).toVar();
    const up = way.y.div(max(length(way.xz), 0.05)).toVar();
    const pane = box(side, -3.0, -1.05, 0.12).mul(box(up, -0.7, 1.7, 0.08));
    return pane.mul(smoothstep(0.015, 0.04, abs(up.sub(0.3)))).mul(select(way.z.greaterThan(0), 1, 0));
  };

  const glassMaterial = new MeshBasicNodeMaterial();
  glassMaterial.colorNode = Fn(() => {
    const at = varying(positionLocal).toVar();
    const n = normalize(varying(normalLocal)).toVar();
    const look = normalize(at.sub(cameraPosition)).toVar();
    const facing = clamp(dot(n, look).negate(), 0, 1).toVar();
    // A pixel's width in world units.
    const pixel = max(fwidth(at.y), length(fwidth(at)).mul(0.5)).toVar();
    const way = refract(look, n, float(WATER)).toVar();
    const found = m.walk(at, way).toVar();
    const thin = pixel.mul(1.2);
    const t = select(found.y.lessThan(0.0025), found.x, found.z).toVar();
    const cover = smoothstep(0.002, thin.add(0.002), found.y).oneMinus().toVar();
    const p = at.add(way.mul(t)).toVar();

    // The liquid: lit from below, brightest over the bulb, and deeper in colour with depth.
    const lit = reach(at.y).mul(glow).toVar();
    const middleOf = clamp(facing, 0, 1);
    const clear = liquid.mul(lit).mul(mix(0.07, 0.3, middleOf)).toVar();
    clear.addAssign(mix(liquid, low, alike.mul(0.5).oneMinus().mul(0.6)).mul(glow).mul(exp(max(at.y.sub(FOOT), 0).mul(-3))).mul(middleOf).mul(0.9));

    // By day the room shows through it too.
    clear.assign(mix(clear, c.background.mul(mix(low, vec3(1), 0.25)).mul(0.9), c.light.mul(middleOf.mul(0.45))));
    const seen = clear.toVar();
    If(cover.greaterThan(0.001), () => {
      const seenOf = m.survey(p, way);
      const nw = seenOf.n.toVar();
      const standsOut = seenOf.out;
      // How far out on a horn this is, 0 on the body to 1 at a long one's tip.
      const outward = clamp(standsOut.div(0.3), 0, 1).toVar();
      const up = clamp(p.y.sub(FOOT).div(TOP - FOOT), 0, 1).toVar();
      const l = reach(p.y).mul(glow).toVar();
      // From the bulb, wrapped well round, for wax lets light in.
      const toBulb = normalize(vec3(0, FOOT - 0.2, 0).sub(p)).toVar();
      const wrap = dot(nw, toBulb).mul(0.5).add(0.5).toVar();
      const facingEye = clamp(dot(nw, way).negate(), 0, 1).toVar();
      const edge = facingEye.oneMinus().toVar();
      // How much wax the light behind this point comes through: the less, the more it glows.
      const through = exp(seenOf.behind.mul(-7)).toVar();
      const base = mix(waxHot, waxCool, smoothstep(0.25, 0.95, up)).toVar();
      // Mostly one plain strong colour, lit from inside; the bulb under it, the light round its
      // edges and the shade between two horns only model it.
      const even = glow.mul(0.2).add(0.1).add(pulse).mul(mix(1, 0.72, up)).toVar();
      const shone = even.mul(facingEye.mul(0.4).add(0.72)).add(l.mul(wrap.mul(wrap).mul(0.9))).add(through.mul(l).mul(0.3)).add(edge.mul(edge).mul(l).mul(0.3)).toVar();
      const deep = clamp(wrap.oneMinus().mul(0.5).add(up.mul(0.2)).sub(through.mul(0.25)).sub(pulse.mul(0.35)), 0, 1).toVar();
      const solid = deepened(base, deep).mul(shone).mul(1.5).toVar();
      solid.mulAssign(outward.mul(0.35).add(0.93));
      // In one colour alone the shape has to be told by shade.
      solid.mulAssign(mix(1, wrap.mul(0.5).add(facingEye.mul(0.2)).add(0.32), alike));
      // The room's window, soft on the wax's shoulder.
      const mirror = reflect(way, nw).toVar();
      const shine = pow(clamp(dot(mirror, normalize(vec3(-0.75, 0.55, 0.5))), 0, 1), 26).mul(0.16);
      solid.addAssign(mix(base, vec3(1), 0.6).mul(shine));
      // The film pales strong light: the wax is given more of its own colour to make up for it.
      solid.assign(max(mix(vec3(dot(solid, vec3(0.2126, 0.7152, 0.0722))), solid, 1.3), 0));
      // Liquid between the eye and the wax.
      const veil = exp(t.mul(-0.3));
      seen.assign(mix(clear, mix(clear, solid, veil), cover));
    });

    // On the glass itself: a window, a bright rim, and the white-out.
    const back = reflect(look, n).toVar();
    const rim = pow(facing.oneMinus(), 4).toVar();
    const room = mix(vec3(0.02), vec3(0.75), c.light).add(mix(liquid, vec3(1), 0.5).mul(0.35));
    seen.addAssign(room.mul(windowAt(back)).mul(rim.mul(0.8).add(0.12)));
    seen.addAssign(thrown.mul(rim).mul(glow.mul(0.35).add(0.05)));
    seen.assign(mix(seen, mix(thrown, vec3(1), white.mul(0.85)).mul(7), white));
    return onFilm(seen);
  })();
  const outline = (points, inset = 0) => points.map(([y, r]) => new Vector2(r - inset, y));
  // The glass is rounded where its lines meet: a few points round each corner.
  const rounded = [];
  GLASS.forEach(([y, r], i) => {
    if (i === 0 || i === GLASS.length - 1) { rounded.push([y, r]); return; }
    const [ya, ra] = GLASS[i - 1];
    const [yb, rb] = GLASS[i + 1];
    for (let k = 0; k <= 6; k++) {
      const s = k / 6;
      const near = 0.4;
      const a = [y + (ya - y) * near * (1 - s), r + (ra - r) * near * (1 - s)];
      const b = [y + (yb - y) * Math.min(near, 0.2 / (yb - y)) * s, r + (rb - r) * Math.min(near, 0.2 / (yb - y)) * s];
      rounded.push([a[0] * (1 - s) + b[0] * s, a[1] * (1 - s) + b[1] * s]);
    }
  });
  const glass = new Mesh(new LatheGeometry(outline(rounded), 96), glassMaterial);
  group.add(glass);

  // ---- the foot: polished chrome, which is nothing but what it mirrors ----------------------
  const amp = { x: AMP.at[0] + AMP.size[0] / 2, z: [AMP.at[2] - AMP.size[2] / 2, AMP.at[2] + AMP.size[2] / 2], y: AMP.size[1] };
  // What is seen from `p` along `r`: the lit table, the amplifier's side and its valves over it,
  // the window, a door ajar on the right, and the walls.
  const mirrored = (p, r) => {
    const cast = thrown.mul(glow);
    const day = c.light;
    const turn = r.x.div(max(length(r.xz), 1e-3)).toVar();
    // The walls: the lamp lights the ones behind it, and they fade upwards.
    const wall = cast.mul(smoothstep(-0.2, 1, r.z.negate()).mul(0.2).add(0.018)).mul(exp(max(r.y, 0).mul(-1.6))).toVar();
    wall.addAssign(mix(vec3(0.012), c.background.mul(0.6).add(0.12), day));
    // The door ajar: one narrow upright strip, with a softer one beside it.
    const ahead = select(r.z.greaterThan(0), 1, 0);
    const strips = box(turn, 0.62, 0.68, 0.008).mul(0.75).add(box(turn, 0.3, 0.55, 0.12).mul(0.07)).mul(ahead);
    wall.addAssign(mix(vec3(0.8, 0.86, 1), thrown, 0.35).mul(strips).mul(mix(0.55, 1.4, day)).mul(smoothstep(-0.45, -0.2, r.y)));
    wall.addAssign(mix(vec3(0.8, 0.88, 1), liquid, 0.25).mul(windowAt(r)).mul(mix(0.8, 2, day)));
    const seen = wall.toVar();
    // The table, brightest close by the lamp but for the foot's own shade; past its edge, dark.
    const down = min(r.y, -1e-3).toVar();
    const t = max(p.y, 0.001).div(down.negate()).toVar();
    const hit = p.add(r.mul(t)).toVar();
    const far = length(hit.xz).toVar();
    const onTable = box(hit.x, TABLE.x[0], TABLE.x[1], 0.05).mul(box(hit.z, TABLE.z[0], TABLE.z[1], 0.05));
    const lit = cast.mul(smoothstep(0.75, 1.9, far)).mul(float(5).div(far.mul(far).add(3))).add(mix(vec3(0.03, 0.035, 0.05), vec3(0.7), day));
    const grain = mx_noise_float(vec3(hit.x.mul(1.2), 3, hit.z.mul(9))).mul(0.3).add(0.9);
    const ground = TEAK.mul(lit).mul(grain).mul(onTable).add(cast.mul(0.022).add(0.006));
    seen.assign(mix(seen, ground, smoothstep(-0.012, 0.0, r.y).oneMinus()));
    // The amplifier's side, and a row of warm valves standing over it.
    const left = min(r.x, -1e-3).toVar();
    const s = float(amp.x).sub(p.x).div(left).toVar();
    const side = p.add(r.mul(s)).toVar();
    const isSide = box(side.y, 0, amp.y, 0.02).mul(box(side.z, amp.z[0], amp.z[1], 0.02)).mul(select(r.x.lessThan(-1e-3).and(s.greaterThan(0)), 1, 0));
    seen.assign(mix(seen, TEAK.mul(cast.mul(0.75).add(0.03)).mul(smoothstep(0, 0.5, side.y).mul(0.6).add(0.4)), isSide));
    const valves = exp(side.y.sub(2.0).mul(2.2).pow2().negate()).mul(exp(side.z.add(1.2).mul(1.1).pow2().negate())).mul(select(r.x.lessThan(-1e-3), 1, 0));
    seen.addAssign(vec3(1, 0.42, 0.12).mul(valves).mul(0.5).mul(isSide.oneMinus()));
    return seen;
  };
  const metal = new MeshBasicNodeMaterial();
  metal.colorNode = Fn(() => {
    const at = varying(positionLocal).toVar();
    const n = normalize(varying(normalLocal)).toVar();
    const look = normalize(at.sub(cameraPosition)).toVar();
    // Spun metal is never quite true: the faintest rings, which break the long reflections.
    const ripple = mx_noise_float(vec3(at.y.mul(7), at.x.mul(0.8), at.z.mul(0.8))).mul(0.012);
    const back = reflect(look, normalize(n.add(vec3(0, ripple, 0)))).toVar();
    const graze = pow(clamp(dot(n, look).add(1), 0, 1), 5);
    const seen = mirrored(at, back).mul(mix(vec3(0.72, 0.74, 0.78), vec3(1), graze)).mul(1.25).toVar();
    // The bulb: a bright line at the seam under the glass, and its light down the collar.
    const under = float(FOOT).sub(at.y).toVar();
    seen.addAssign(thrown.mul(glow).mul(exp(under.mul(-14)).mul(0.22).add(exp(under.mul(-120)).mul(1.6))));
    // The crease at the waist and the gap over the table are dark.
    seen.mulAssign(smoothstep(0.0, 0.03, abs(at.y.sub(BASE[2][0]))).mul(0.5).add(0.5));
    seen.mulAssign(smoothstep(0.03, 0.055, at.y).mul(0.92).add(0.08));
    return onFilm(seen);
  })();
  // Each straight stretch is a sheet of its own, so that the corners between them are crisp.
  const [[, heel], [lipTop, ankle], [waist, narrow], [neck, wide]] = BASE;
  const sheets = [
    [[0, heel - 0.05], [0.035, heel - 0.05]],
    [[0.035, heel - 0.05], [0.036, heel - 0.006]],
    [[0.036, heel - 0.006], [0.044, heel], [lipTop - 0.008, ankle + 0.002], [lipTop, ankle - 0.008]],
    [[lipTop, ankle - 0.022], [waist, narrow]],
    [[waist, narrow], [neck - 0.02, wide - 0.004]],
    [[neck - 0.02, wide - 0.004], [neck - 0.006, wide], [neck, wide - 0.006], [neck, GLASS[0][1] - 0.012]],
  ];
  for (const sheet of sheets) group.add(new Mesh(new LatheGeometry(outline(sheet), 128), metal));

  // The bulb as it follows the music, before what a drop adds, and the time it shivers by.
  let bulb = 0;
  let seconds = 0;
  // `since` is the seconds since the last drop, `near` how close the next seems, `pace` how fast
  // the wax drifts, and `music` what it follows (see lavalamp-horns.js).
  function frame({ dt, since, near, pace, music }) {
    seconds += dt;
    const s = music.signals;
    // The sound's level under everything, the bass and the beat over it.
    const want = TUNE.bulb + TUNE.bulbLevel * s.level.value ** 2 + TUNE.bulbBass * s.bass.value ** 2 + TUNE.bulbBeat * s.beat.value;
    bulb += (want - bulb) * (1 - Math.exp(-dt / (want > bulb ? QUICK : FALLS)));
    // It climbs and shivers as a drop comes near.
    const shiver = near * near * (0.16 * Math.sin(seconds * 61) + 0.1 * Math.sin(seconds * 97));
    let bright = bulb * (1 + 0.45 * near) + 0.35 * near + shiver;
    // A drop: white, then a strong light in an empty glass that settles as the wax comes back.
    white.value = since < DROP.white ? 1 : Math.exp(-(((since - DROP.white) / FADES) ** 1.4));
    bright += 0.6 * Math.exp(-since / AFTERGLOW);
    pulse.value = TUNE.glow * s.beat.value ** 1.3 * Math.min(music.strength, 1.5);
    glow.value = Math.min(Math.max(bright, GLOWS[0]), GLOWS[1]);
    thrown.value.copy(high.value).lerp(low.value, 0.25).lerp(WHITE, 0.12);
    wax.update(dt, { pace, since, near, music });
    m.update();
  }
  return { group, frame };
}
