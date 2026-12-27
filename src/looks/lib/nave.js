// The ruined nave as light sees it: what falls on any point of it, what hangs in its air, and
// what is seen from any point along any direction, so that the water and the ridge mirror all
// of it from where they stand.
//
// Nearly all the light comes through the rose window (see nave-glass.js), and it is worked
// out exactly. The light behind the window is far off, so from any point the way back to it
// crosses the glass in just one place, and the colour of the glass there is the colour that
// arrives, blurred by how far it has come. Every surface, and every look into the air, finds
// itself in the window's picture that way, in one read, and nothing trails the sound. The
// window also glows of itself, and the pool of colour it throws on the floor lights the
// stones over it: each is taken as an upper and a lower lamp, whose colours are the picture's
// smallest copies.
import { Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, atan, clamp, cos, dot, exp, float, floor, fract, int, length, log2, max, min, mix, normalize, pow, reflect, select, sign, sin, smoothstep, sqrt, step, texture, uniformArray, vec2, vec3 } from 'three/tsl';
import { hash21 } from './backdrop-kit.js';
import { createRose, MARGIN, THROWS, onGlass } from './nave-glass.js';
import { BAY_COUNT, COURSE, CROWN, FALLS, LANCETS, NAVE, ROSE, pierAt } from './nave-plan.js';
import { mx_noise_float } from './noise.js';
import { NOWHERE, createRidgeRays, taking } from './ridge-rays.js';

// The way to the light behind the window, and how steeply it falls on level ground.
const L = new Vector3(-FALLS.x, FALLS.y, -1).normalize();
// How strong the thrown light is over the glass's own, by night and by day.
const THROWN = [13, 28];
// How strong lightning is, thrown the same way, and the blur of the shadows it draws, in
// world units: it is gone too soon to soften.
const STRUCK = 42;
const STRUCK_SOFT = 0.16;
// How far the thrown picture blurs for each unit it goes, and the size of a texel of the
// window's picture, in world units.
const SOFT = 0.0062;
const TEXEL = (ROSE.radius * 2 * MARGIN) / 512;
// The smallest copies of the picture, for the lamps: two texels a side.
const HALVES = 8;
// The moon by night, or the sky's brightest part by day: the way to it, over the broken wall.
const MOON = new Vector3(0.66, 0.7, 0.05).normalize();
// How much of the light in the air a unit of it throws our way, how many looks along the
// line of sight, and how much of what is behind it a unit hides.
const DUST = [0.00085, 0.0006];
const LOOKS = 9;
// The least a beam is blurred, in world units.
const BEAM = 0.45;
const HIDES = [0.0032, 0.0014];
// How brightly the lancets show what was heard when the rows beside them were cut, with
// nothing playing and at the most, and how quickly they fall, in seconds.
const LANCET = [0.3, 1.5];
// How brightly the window's edge lights the wall round it.
const SPILLED = [3.2, 5];
// How much of the light on the floor comes back off it to the stone beside it.
const BOUNCED = [0.11, 0.09];
const LANCET_FALLS = 0.12;
// Most times a ray is followed off the ridge before it is taken to meet the stone.
const BOUNCES = 2;
const FAINT = 0.03;
// The picture's own film: how bright it is exposed, by night and by day.
const EXPOSED = [1.55, 1.1];

const FAR = 1e4;

function createNave(shared) {
  const { light: day, stops, background, time } = shared;
  const night = day.oneMinus();
  const flat = Math.hypot(L.x, L.z);
  const rays = createRidgeRays(shared.ridge, { sun: { way: [L.x / flat, L.z / flat], rises: L.y / flat, wide: 0.012 } });
  const rose = createRose(shared);
  const either = ([a, b]) => mix(float(a), float(b), day);
  const toLight = vec3(L.x, L.y, L.z);
  const toMoon = vec3(MOON.x, MOON.y, MOON.z);

  const lancets = uniformArray(Array.from({ length: BAY_COUNT * 2 }, () => new Vector3()), 'vec3');
  const heard = new Float32Array(BAY_COUNT * 2);

  // Strong light keeps its colour as it nears the film's brightest, and only then goes white.
  const onFilm = Fn(([light]) => {
    const c = max(light, 0).mul(either(EXPOSED)).toVar();
    const most = max(c.r, max(c.g, c.b)).max(1e-4).toVar();
    // Each colour held under 1 by itself, and all of them held together in their own hue.
    const apart = c.div(c.mul(0.62).add(1)).mul(1.12);
    const together = c.mul(float(1).sub(exp(most.mul(-1.05)))).div(most);
    const film = mix(together, apart, 0.4).toVar();
    // A little more depth to the shadows.
    return max(film.mul(film.mul(0.45).add(0.68)), 0);
  }).setLayout(taking('naveFilm', 'vec3', { light: 'vec3' }));

  // The window's picture at the point `q` of it (shares of its radius), blurred over `wide`
  // world units.
  const windowAt = (q, wide) => texture(rose.shining.texture, onGlass(q)).level(clamp(log2(max(wide, 1e-3).div(TEXEL)), 0, 7)).rgb
    .mul(smoothstep(1, MARGIN, max(abs(q.x), abs(q.y))).oneMinus());
  // The same of what it throws, and beside the colour how much the stone lets by.
  const castAll = (q, wide) => texture(rose.cast.texture, onGlass(q)).level(clamp(log2(max(wide, 1e-3).div((TEXEL * 512) / THROWS)), 0, 7))
    .mul(smoothstep(1, MARGIN, max(abs(q.x), abs(q.y))).oneMinus());
  const castAt = (q, wide) => castAll(q, wide).rgb;
  const WHITE = vec3(0.8, 0.88, 1);
  // Lightning through it: white, with the shadow of the stone bars, which are as deep as they
  // are wide and so throw a broader shadow than they look.
  // Only looked up while there is any.
  const struckAt = Fn(([q, wide]) => {
    const light = vec3(0).toVar();
    If(rose.bolt.greaterThan(0.004), () => {
      const open = texture(rose.drawn.texture, onGlass(q)).level(clamp(log2(max(wide, STRUCK_SOFT).div(TEXEL / 4)), 0, 9)).a;
      light.assign(WHITE.mul(smoothstep(0.5, 0.97, open)).mul(rose.bolt.mul(STRUCK)).mul(step(max(abs(q.x), abs(q.y)), MARGIN)));
    });
    return light;
  });
  // The two lamps the window makes: the colour of its upper half and of its lower.
  const upper = texture(rose.shining.texture, vec2(0.25, 0.75)).level(HALVES).rgb.add(texture(rose.shining.texture, vec2(0.75, 0.75)).level(HALVES).rgb).mul(0.5);
  const lower = texture(rose.shining.texture, vec2(0.25, 0.25)).level(HALVES).rgb.add(texture(rose.shining.texture, vec2(0.75, 0.25)).level(HALVES).rgb).mul(0.5);

  // The colour of the whole window at once.
  const whole = upper.add(lower).mul(0.5);
  // Where the light that reaches `p` came through the window.
  const crossing = (p) => {
    const back = p.z.sub(NAVE.west);
    return vec2(p.x.sub(back.mul(FALLS.x)).sub(ROSE.x), p.y.add(back.mul(FALLS.y)).sub(ROSE.y)).div(ROSE.radius);
  };
  // The light thrown on the point `p`, as it would fall on a surface facing it, for a look
  // `wide` across there. Walls keep it out of the aisles.
  // `strike` is the share of any lightning it takes. `thrownIn` is the same with softer lightning, for what is looked up many times over.
  const within = (p) => smoothstep(NAVE.half + 0.1, NAVE.half + 1.5, abs(p.x)).oneMinus().mul(smoothstep(0, 1.5, p.z.sub(NAVE.west)));
  const blurred = (p, wide) => max(p.z.sub(NAVE.west).max(0).mul(SOFT), wide);
  const thrown = (p, wide = float(0), strike = 1) => castAt(crossing(p), blurred(p, wide)).mul(either(THROWN)).add(struckAt(crossing(p), wide).mul(strike)).mul(within(p));
  const lit = (c) => c.rgb.mul(either(THROWN)).add(WHITE.mul(c.a.mul(rose.bolt).mul(STRUCK)));
  const thrownIn = (p, wide = float(0)) => lit(castAll(crossing(p), blurred(p, wide)).toVar()).mul(within(p));

  // The moon over the broken wall: how much of it reaches `p`.
  const moonOn = (p) => {
    const t = float(NAVE.half).sub(p.x).max(0).div(MOON.x);
    const over = p.y.add(t.mul(MOON.y));
    const z = p.z.add(t.mul(MOON.z));
    const ragged = mx_noise_float(vec2(z.mul(0.45), 3.7)).mul(2.6).add(cos(z.add(14).mul(0.24)).mul(3.2));
    return smoothstep(20.6, 21.1, over.sub(ragged)).mul(smoothstep(-33, -32, z)).mul(smoothstep(7, 8, z).oneMinus()).mul(smoothstep(37, 40, over).oneMinus());
  };
  const moonlight = mix(vec3(1.25, 1.85, 2.9), vec3(3.4, 3.2, 2.75), day);

  // The sky along `d`, seen through what has fallen: torn cloud lit by the moon, or by day a
  // bright high haze.
  const sky = Fn(([d]) => {
    const at = d.xz.div(max(d.y, 0.08)).toVar();
    const drift = time.mul(0.012);
    const cloud = mx_noise_float(vec3(at.x.mul(1.1).add(drift), at.y.mul(1.1), 0.7)).add(mx_noise_float(vec3(at.x.mul(2.7).add(drift.mul(1.7)), at.y.mul(2.7), 5.1)).mul(0.5)).add(mx_noise_float(vec3(at.mul(6.3), 2.2)).mul(0.22)).toVar();
    const lit = smoothstep(-0.5, 0.75, cloud);
    const about = max(dot(d, toMoon), 0);
    const dark = mix(background.mul(0.35), vec3(0.012, 0.02, 0.036), 0.6);
    const byNight = mix(dark, mix(vec3(0.07, 0.1, 0.15), stops[0].mul(0.12), 0.35), lit).mul(about.pow(5).mul(9).add(4.5));
    const byDay = mix(vec3(0.62, 0.78, 0.98), vec3(1.25, 1.22, 1.15), lit).mul(1.05);
    return mix(byNight, byDay, day).add(vec3(0.62, 0.72, 1).mul(rose.bolt).mul(lit.mul(1.1).add(0.35)));
  }).setLayout(taking('naveSky', 'vec3', { d: 'vec3' }));

  // The light on a surface at `p` that faces `n`, from everything but what is thrown: the
  // window's own glow, the pool of colour on the floor, the lancets, the moon and the sky.
  const glowOn = Fn(([p, n]) => {
    const light = vec3(0).toVar();
    const lamp = (at, facing, area, colour, wrap) => {
      const to = at.sub(p).toVar();
      const square = dot(to, to).toVar();
      const way = to.div(sqrt(square).max(0.01)).toVar();
      const here = dot(n, way).add(wrap).div(1 + wrap).max(0);
      const there = dot(way, facing).negate().max(0);
      light.addAssign(colour.mul(here).mul(there).mul(area).div(square.add(area * 0.35)));
    };
    const half = (Math.PI * ROSE.radius ** 2) / 2;
    const out = vec3(0, -0.12, 1).normalize();
    // Out in the aisles only what comes round the piers.
    const aside = smoothstep(NAVE.half, NAVE.half + 3, abs(p.x)).mul(0.8).oneMinus().toVar();
    lamp(vec3(ROSE.x, ROSE.y + 5, NAVE.west + 0.5), out, half, upper.mul(mix(float(15), float(8), day)).mul(aside), 0.2);
    lamp(vec3(ROSE.x, ROSE.y - 5, NAVE.west + 0.5), out, half, lower.mul(mix(float(15), float(8), day)).mul(aside), 0.2);
    // The floor gives back what is thrown on it: the lower half lands far down the nave.
    const spot = (y) => { const back = y / FALLS.y; return vec3(ROSE.x + back * FALLS.x, 0, NAVE.west + back); };
    const given = either(THROWN).mul(L.y).mul(mix(float(0.34), float(0.36), day));
    lamp(spot(ROSE.y + 5), vec3(0, 1, 0), half * 1.6, upper.mul(given).mul(aside), 0.3);
    lamp(spot(ROSE.y - 5), vec3(0, 1, 0), half * 1.6, lower.mul(given).mul(aside), 0.3);
    // The lancets of the bay, on what stands near them.
    const bay = clamp(floor(float(NAVE.first).sub(p.z).div(NAVE.bay)), 0, BAY_COUNT - 1).toVar();
    const left = p.x.lessThan(0).toVar();
    const mine = lancets.element(int(bay).add(select(left, int(0), int(BAY_COUNT)))).toVar();
    const middle = float(NAVE.first).sub(bay.add(0.5).mul(NAVE.bay));
    lamp(vec3(select(left, float(-NAVE.aisle), float(NAVE.aisle)), 6, middle), vec3(select(left, float(1), float(-1)), 0, 0), 17, mine.mul(1.1), 0.2);
    // The open sky over the fallen vault, and what little gets about everywhere.
    const under = smoothstep(-40, -28, p.z).mul(smoothstep(-2, 9, p.z).oneMinus()).mul(aside);
    const fromSky = n.y.mul(0.45).add(n.x.mul(0.25)).add(0.5).max(0);
    light.addAssign(mix(vec3(0.03, 0.042, 0.068), vec3(2.5, 2.55, 2.6), day).mul(under.mul(1.3).add(mix(float(1.5), float(0.42), day))).mul(fromSky));
    // Each petal's light spills over the frame and the wall round the window.
    const round = p.xy.sub(vec2(ROSE.x, ROSE.y)).div(ROSE.radius).toVar();
    const past = length(round).max(0.01).toVar();
    light.addAssign(castAt(round.div(past).mul(0.82), float(1.6)).mul(exp(past.sub(0.95).max(0).mul(-3.2))).mul(exp(p.z.sub(NAVE.west).max(0).mul(-0.35))).mul(either(SPILLED)));
    // The colours on the floor near by, given back to the stone over them.
    const near = vec3(p.x.mul(0.8), 0, p.z);
    light.addAssign(castAt(crossing(near), float(3)).mul(either(THROWN)).mul(either(BOUNCED)).mul(aside).mul(exp(p.y.mul(-0.16))).mul(n.y.negate().mul(0.4).add(0.6)));
    // The lit dust glows on everything round it, most on what faces the light.
    light.addAssign(mix(vec3(dot(whole, vec3(0.3, 0.5, 0.2))).mul(vec3(0.7, 0.85, 1.25)), whole, 0.5).mul(mix(float(3.4), float(2.2), day)).mul(aside).mul(dot(n, vec3(0.1, 0.25, -0.35)).add(0.6)).mul(exp(p.y.mul(-0.03))));
    light.addAssign(vec3(0.6, 0.7, 1).mul(rose.bolt).mul(under.mul(0.4).add(0.14)).mul(fromSky));
    return light;
  }).setLayout(taking('naveGlowOn', 'vec3', { p: 'vec3', n: 'vec3' }));

  // All the light on a surface at `p` facing `n`, whose hollows are open by `open`.
  const lightOn = (p, n, open = float(1), wide = float(0)) => {
    // Rough stone catches a little even where the light only grazes it.
    const facing = max(dot(n, toLight).add(0.4).div(1.4), 0).mul(mix(float(3.4), float(1.7), day));
    const moon = moonOn(p).mul(max(dot(n, toMoon), 0)).mul(moonlight).mul(open);
    return glowOn(p, n).mul(open).add(thrown(p, wide).mul(facing).mul(mix(float(0.35), float(1), open))).add(moon);
  };

  // Damp stone shines at a slant: the window as a blurred mirror in it, seen along `bounce`
  // from `p`, `rough` across for each unit it goes.
  const sheen = (p, bounce, rough) => {
    const t = float(NAVE.west).sub(p.z).div(min(bounce.z, -0.02));
    const at = p.xy.add(bounce.xy.mul(t)).sub(vec2(ROSE.x, ROSE.y)).div(ROSE.radius);
    return windowAt(at, t.mul(rough)).mul(1.5).mul(smoothstep(-0.02, 0.02, bounce.z.negate())).mul(smoothstep(NAVE.half + 0.2, NAVE.half + 1.4, abs(p.x)).oneMinus());
  };

  // ---- the nave in plain shapes, for what is seen in the water and the ridge ---------------

  const pale = mix(vec3(0.36, 0.35, 0.35), vec3(0.8, 0.735, 0.62), day);
  const smoothBox = (x, half, w) => clamp(half.add(w).sub(abs(x)).div(w.mul(2)), 0, 1);

  // The glass of a lancet lit as `lamp` is, at `at` (across from its middle, up from its
  // sill), to a look `w` across: panels of ruby, blue and gold on the lamp's own ground,
  // small diamonds in lead, going over to plain colour where they are too fine to make out.
  const lancetGlass = (lamp, at, bay, w) => {
    const strong = max(lamp.r, max(lamp.g, lamp.b)).toVar();
    const turned = vec2(at.x.mul(1.5).add(at.y), at.x.mul(1.5).sub(at.y)).div(0.62).toVar();
    const fine = smoothstep(0.08, 0.4, w).oneMinus().toVar();
    const chance = mix(float(0.5), hash21(floor(turned).add(bay.mul(17))), fine).toVar();
    const up = at.y.div(1.45).toVar();
    const pick = floor(up).add(bay.mul(3)).mod(3).toVar();
    const jewel = select(pick.lessThan(0.5), vec3(0.95, 0.03, 0.05), select(pick.lessThan(1.5), vec3(0.03, 0.12, 1), vec3(1, 0.55, 0.06)));
    const round = length(vec2(at.x, fract(up).sub(0.5).mul(1.45))).toVar();
    const medal = smoothstep(float(0.56).sub(w.min(0.4)), w.min(0.4).add(0.58), round).oneMinus();
    const edge = step(0.7, abs(at.x)).mul(fine);
    const ground = mix(lamp, vec3(0.05, 0.14, 1).mul(strong), 0.35);
    const colour = mix(mix(ground, jewel.mul(strong), medal), jewel.zxy.mul(strong), edge.mul(0.8));
    const cell = abs(fract(turned.add(0.5)).sub(0.5));
    const lead = smoothstep(w.mul(1.2).add(0.03), w.mul(2.4).add(0.055), min(cell.x, cell.y)).oneMinus().mul(clamp(float(0.05).div(w.max(1e-3)), 0, 1));
    return colour.mul(chance.mul(0.8).add(0.55)).mul(lead.mul(0.93).oneMinus()).mul(exp(at.y.sub(3).mul(0.3).pow(2).negate()).mul(0.6).add(0.5));
  };

  // What the nave shows from `o` along `along`, to a ray `spread` wide a unit on: its end
  // wall with the window, the arcades, the vault with its hole, and level water.
  const naveAlong = Fn(([o, along, spread]) => {
    const d = select(abs(along).lessThan(vec3(1e-5)), vec3(1e-5), along).toVar();
    const side = sign(d.x).toVar();
    const t = select(d.z.lessThan(0), float(NAVE.west + 1.5), float(NAVE.near)).sub(o.z).div(d.z).max(0).toVar();
    // 0 the end, 1 an arcade, 2 the vault, 3 the water, 4 the aisle's wall, 5 the open sky.
    const part = float(0).toVar();
    const n = vec3(0, 0, select(d.z.lessThan(0), float(1), float(-1))).toVar();
    const open = float(1).toVar();
    const wall = side.mul(NAVE.half).sub(o.x).div(d.x).max(0).toVar();
    // The vault as a barrel half as high again as it is wide.
    const q = vec2(o.x.div(NAVE.half), o.y.sub(NAVE.spring).div(CROWN - NAVE.spring)).toVar();
    const r = vec2(d.x.div(NAVE.half), d.y.div(CROWN - NAVE.spring)).toVar();
    const rr = dot(r, r);
    const qr = dot(q, r);
    const up = qr.negate().add(sqrt(max(qr.mul(qr).sub(rr.mul(dot(q, q).sub(1))), 0))).div(rr).toVar();
    const down = select(d.y.lessThan(0), o.y.negate().div(d.y), float(FAR)).max(0).toVar();
    If(down.lessThan(t), () => { t.assign(down); part.assign(3); });
    If(o.y.add(d.y.mul(up)).greaterThan(NAVE.spring).and(up.lessThan(t)), () => {
      const p = o.add(d.mul(up)).toVar();
      const gone = smoothstep(-34, -30, p.z).mul(smoothstep(3, 8, p.z).oneMinus()).toVar();
      const edge = float(14).sub(gone.mul(23.5)).add(mx_noise_float(p.zx.mul(0.6)).mul(2));
      const z = fract(p.z.sub(NAVE.first).div(NAVE.bay).add(0.5)).sub(0.5).abs().mul(NAVE.bay).toVar();
      If(p.x.lessThan(edge).or(z.lessThan(0.3).and(p.z.lessThan(-25)).and(p.z.greaterThan(-15))), () => {
        t.assign(up);
        part.assign(2);
        n.assign(normalize(vec3(p.x.negate(), p.y.sub(NAVE.spring).negate().mul(0.4), 0)));
        open.assign(smoothstep(0.3, 0.7, z).mul(0.5).add(0.5));
      }).Else(() => { t.assign(FAR); part.assign(5); });
    }).ElseIf(wall.lessThan(t), () => {
      const p = o.add(d.mul(wall)).toVar();
      const u = fract(float(NAVE.first).sub(p.z).div(NAVE.bay)).sub(0.5).mul(NAVE.bay).toVar();
      const over = p.y.sub(NAVE.arch).toVar();
      const reach = abs(u).add(NAVE.clear).toVar();
      const arch = sqrt(max(float(4 * NAVE.clear ** 2).sub(reach.mul(reach)), 0));
      const inOpening = abs(u).lessThan(NAVE.clear).and(over.lessThan(arch)).toVar();
      const broken = side.greaterThan(0).and(p.z.greaterThan(-31)).and(p.z.lessThan(0)).and(p.y.greaterThan(cos(p.z.add(14).mul(0.24)).mul(3.2).add(20.5).add(mx_noise_float(p.zy.mul(vec2(0.5, 0))).mul(2)))).toVar();
      If(broken, () => { t.assign(FAR); part.assign(5); }).ElseIf(inOpening, () => {
        // The arch is as deep as the wall is thick, so at a slant its far edge shuts out the aisle.
        const deep = side.mul(NAVE.half + NAVE.thick).sub(o.x).div(d.x).toVar();
        const past = fract(float(NAVE.first).sub(o.z.add(d.z.mul(deep))).div(NAVE.bay)).sub(0.5).mul(NAVE.bay).abs().toVar();
        const beyond = side.mul(NAVE.aisle).sub(o.x).div(d.x).toVar();
        If(past.greaterThan(NAVE.clear), () => { t.assign(wall); part.assign(1); n.assign(vec3(0, 0, sign(d.z).negate())); }).ElseIf(beyond.lessThan(t), () => { t.assign(beyond); part.assign(4); n.assign(vec3(side.negate(), 0, 0)); });
        open.assign(0.6);
      }).Else(() => {
        t.assign(wall);
        part.assign(1);
        // A pier's face turns as a bundle of shafts does.
        const about = select(over.lessThan(0), clamp(abs(u).sub(NAVE.bay / 2).div(1.4), -1, 1), float(0)).mul(sign(u)).toVar();
        const fluted = sin(u.mul(12)).mul(0.6).mul(select(over.lessThan(0), float(1), float(0)));
        n.assign(normalize(vec3(side.negate(), 0, about.add(fluted))));
        open.assign(mix(0.6, 1, smoothstep(0.1, 0.5, abs(over.sub(arch)))));
      });
    });
    const seen = vec3(0).toVar();
    If(part.greaterThan(4.5), () => { seen.assign(sky(d)); }).Else(() => {
      const p = o.add(d.mul(t)).toVar();
      const w = spread.mul(t).add(0.02).toVar();
      If(part.greaterThan(2.5).and(part.lessThan(3.5)), () => {
        // Water seen in water: the bed, dimly, and the window over it.
        const bounce = vec3(d.x, d.y.negate(), d.z);
        seen.assign(thrownIn(p, w).mul(L.y).mul(pale).mul(0.09).add(sheen(p, bounce, spread.add(0.02)).mul(0.3)));
      }).Else(() => {
        const block = hash21(floor(vec2(p.z.add(p.x).div(1.15), p.y.div(COURSE)))).mul(0.3).add(0.85);
        const stone = pale.mul(block).mul(mix(0.55, 1, smoothstep(0, 2.2, p.y)));
        seen.assign(stone.mul(lightOn(p, n, open, w)).div(Math.PI));
        If(part.lessThan(0.5).and(d.z.lessThan(0)), () => {
          const at = p.xy.sub(vec2(ROSE.x, ROSE.y)).div(ROSE.radius).toVar();
          const off = length(at).toVar();
          const edge = w.div(ROSE.radius);
          seen.assign(mix(seen, windowAt(at, w).mul(2.6), smoothstep(float(1).sub(edge), edge.add(1), off).oneMinus()));
          // Its frame, in rings.
          seen.mulAssign(smoothstep(0, 0.06, abs(off.sub(1.08))).mul(0.5).add(0.5));
        });
        // Behind the camera three tall empty windows stand open to the sky: they are what the
        // near side of anything wet or glassy has to mirror.
        If(part.lessThan(0.5).and(d.z.greaterThan(0)), () => {
          const u = p.x.sub(clamp(floor(p.x.div(6.4).add(0.5)), -1, 1).mul(6.4)).toVar();
          const pane = smoothBox(u, float(1.9), w).mul(smoothBox(p.y.sub(13), float(9).sub(u.mul(u).mul(0.9)), w)).mul(smoothstep(0.06, 0.12, abs(u)).max(smoothstep(0.1, 0.4, w)));
          seen.assign(mix(seen, mix(vec3(0.34, 0.44, 0.66), vec3(1.5, 1.5, 1.45), day).add(rose.bolt.mul(0.8)), pane));
        });
        If(part.greaterThan(3.5), () => {
          const z = float(NAVE.first).sub(p.z).div(NAVE.bay).toVar();
          const u = fract(z.mul(LANCETS)).sub(0.5).mul(NAVE.bay / LANCETS).toVar();
          const bay = clamp(floor(z), 0, BAY_COUNT - 1);
          const inside = smoothBox(u, float(0.88), w).mul(smoothBox(p.y.sub(6), float(3.6).sub(u.mul(u).mul(1.4)), w));
          const lamp = lancets.element(int(bay).add(select(p.x.lessThan(0), int(0), int(BAY_COUNT)))).toVar();
          // Dimmer the further off and the more slantwise it is seen.
          const slant = abs(d.x).mul(1.3).min(1);
          seen.assign(mix(seen, lancetGlass(lamp, vec2(u, p.y.sub(2.6)), bay.add(select(p.x.lessThan(0), float(0), float(BAY_COUNT))), w).mul(slant).mul(exp(t.mul(-0.022))), inside));
        });
      });
    });
    return seen;
  }).setLayout(taking('naveAlong', 'vec3', { o: 'vec3', along: 'vec3', spread: 'float' }));

  // ---- the air ---------------------------------------------------------------------------

  // What is seen through the air from `eye` to `p`, where the colour `colour` is: the dust in
  // the light thrown through the window, and the window's own glow round it. A line of sight
  // crosses the window's picture in a straight line, so only the stretch of it that is in the
  // light is looked along.
  // Each pixel looks at places of its own between its neighbours', by `jitter` (0 to 1), so
  // that so few looks show no steps.
  const throughAir = Fn(([colour, eye, p, jitter]) => {
    const to = p.sub(eye).toVar();
    const reach = to.length().max(1e-3).toVar();
    const from = crossing(eye).toVar();
    const way = crossing(p).sub(from).toVar();
    const a = dot(way, way).max(1e-6).toVar();
    const b = dot(from, way).toVar();
    const inside = b.mul(b).sub(a.mul(dot(from, from).sub(0.92))).toVar();
    const glow = vec3(0).toVar();
    const struck = float(0).toVar();
    const strong = float(0).toVar();
    If(inside.greaterThan(0), () => {
      const root = sqrt(inside);
      const start = clamp(b.negate().sub(root).div(a), 0, 1).toVar();
      const end = clamp(b.negate().add(root).div(a), 0, 1).toVar();
      const long = end.sub(start).toVar();
      Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<', name: 'look' }, ({ look }) => {
        const s = start.add(long.mul(float(look).add(jitter.mul(0.26).add(0.37)).div(LOOKS))).toVar();
        const at = eye.add(to.mul(s)).toVar();
        // Thicker where it has gathered low over the water.
        const thick = exp(at.y.mul(-0.055)).mul(1.5).add(0.45);
        // Blurred only as far as the light has come, so that neighbouring petals stay apart. A
        // line of sight crosses several: the strongest gives the beam its colour, or they would
        // all come out one mauve.
        const q = from.add(way.mul(s)).toVar();
        const seen = castAll(q, at.z.sub(NAVE.west).max(0).mul(SOFT).add(BEAM)).toVar();
        const light = seen.rgb.mul(thick).mul(smoothstep(0, 16, at.z.sub(NAVE.west)).mul(0.8).add(0.2)).toVar();
        const most = max(light.r, max(light.g, light.b)).toVar();
        glow.addAssign(light.mul(most.mul(most)));
        strong.addAssign(most);
        struck.addAssign(seen.a.mul(thick));
      });
      const most = max(glow.r, max(glow.g, glow.b)).max(1e-9);
      glow.assign(glow.div(most).pow(vec3(1.9)).mul(strong).mul(either(THROWN)).add(WHITE.mul(struck.mul(rose.bolt).mul(STRUCK * 0.35))));
      glow.mulAssign(long.mul(reach).div(LOOKS).mul(either(DUST)));
      // It comes down in rays: every line of sight crosses the window from the same point, and
      // the way it crosses is the ray it lies along. They drift as the dust does.
      const ray = atan(way.x, way.y.negate()).mul(3).toVar();
      const streaks = mx_noise_float(vec2(ray.mul(6), time.mul(0.05))).mul(0.5).add(mx_noise_float(vec2(ray.mul(19), time.mul(0.09).add(5))).mul(0.42)).toVar();
      const drift = mx_noise_float(vec3(p.x.mul(0.12), p.y.mul(0.16).sub(time.mul(0.05)), time.mul(0.04).add(p.z.mul(0.05)))).mul(0.3);
      glow.mulAssign(streaks.add(drift).add(1).max(0.1));
    });
    // The window's glare, spread over the air round it.
    const d = to.div(reach);
    const t = float(NAVE.west).sub(eye.z).div(min(d.z, -0.05));
    const past = eye.xy.add(d.xy.mul(t)).sub(vec2(ROSE.x, ROSE.y)).div(ROSE.radius).toVar();
    const glare = windowAt(past.mul(0.8), float(3.5)).mul(0.1).add(upper.add(lower).mul(exp(dot(past, past).mul(-0.55))).mul(0.07));
    const mist = mix(vec3(0.006, 0.01, 0.018), vec3(0.5, 0.53, 0.56), day);
    const kept = exp(reach.mul(either(HIDES)).negate());
    return colour.mul(kept).add(mist.mul(kept.oneMinus())).add(glow).add(glare.mul(smoothstep(8, 60, reach)).mul(night.mul(0.7).add(0.3)));
  }).setLayout(taking('throughNaveAir', 'vec3', { colour: 'vec3', eye: 'vec3', p: 'vec3', jitter: 'float' }));

  // ---- the ridge, and rays through it all --------------------------------------------------

  const fresnel = (head, ndv) => float(head).add(float(1).sub(head).mul(float(1).sub(clamp(ndv, 0, 1)).pow(5)));
  // The glass's own colour at `level`, up the palette's stops as the ridge's rows are. A
  // palette with no light in it leaves the glass clear.
  const tintAt = (level) => {
    // Each colour holds for a while before it gives way, as the mixtures between are dull.
    const share = clamp(level.div(0.6), 0, 1).mul(2).toVar();
    const t = floor(share).add(smoothstep(0.1, 0.9, fract(share))).toVar();
    const c = mix(mix(stops[0], stops[1], clamp(t, 0, 1)), stops[2], clamp(t.sub(1), 0, 1)).toVar();
    const most = max(c.r, max(c.g, c.b));
    return mix(vec3(0.75, 0.85, 0.95), c.div(most.max(1e-3)).pow(vec3(1.5)), smoothstep(0.02, 0.12, most));
  };
  // What the glass of the ridge gives out at `p`, seen from outside where no ray goes in.
  const lumen = (p, level) => thrownIn(p, float(0.4)).mul(mix(vec3(1), tintAt(level), 0.4)).mul(smoothstep(0, 0.5, level).mul(0.05).add(0.006)).mul(smoothstep(0.1, 3, p.y));

  // What is seen from `from` along `way`, to a ray `wide` across a unit on: the ridge, which
  // mirrors in its turn, the balls, and the nave.
  const glimpse = Fn(([from, way, wide]) => {
    const o = vec3(from).toVar();
    const d = vec3(way).toVar();
    const spread = float(wide).toVar();
    const seen = vec3(0).toVar();
    const left = float(1).toVar();
    Loop({ start: int(0), end: int(BOUNCES), type: 'int', condition: '<', name: 'bounce' }, () => {
      const ball = rays.meetBalls(o, d).toVar();
      const level = select(d.y.lessThan(-1e-4), o.y.negate().div(d.y), float(NOWHERE)).toVar();
      const ridge = rays.march(o, d, min(ball.x, level.add(0.2))).toVar();
      const n = vec3(0, 1, 0).toVar();
      const p = vec3(0).toVar();
      If(ridge.lessThan(NOWHERE), () => {
        p.assign(o.add(d.mul(ridge)));
        const s = rays.surfaceAt(p).toVar();
        n.assign(normalize(vec3(s.y.negate(), 1, s.z.negate())));
        seen.addAssign(lumen(p, s.w).mul(left));
      }).ElseIf(ball.x.lessThan(level), () => {
        p.assign(o.add(d.mul(ball.x)));
        n.assign(normalize(p.sub(rays.places.element(int(ball.y)).xyz)));
        const paint = rays.paints.element(int(ball.y));
        seen.addAssign(paint.rgb.mul(lightOn(p, n)).div(Math.PI).mul(paint.w.oneMinus()).mul(left));
      }).Else(() => { Break(); });
      left.mulAssign(select(ball.x.lessThan(ridge), float(0.6), fresnel(0.05, dot(n, d).negate())));
      spread.addAssign(spread.mul(4).add(0.01));
      d.assign(normalize(reflect(d, n)));
      o.assign(p.add(n.mul(0.03)));
      If(left.lessThan(FAINT), () => { Break(); });
    });
    If(left.greaterThan(FAINT), () => { seen.addAssign(naveAlong(o, d, spread).mul(left)); });
    return seen;
  }).setLayout(taking('glimpseOfNave', 'vec3', { start: 'vec3', way: 'vec3', wide: 'float' }));

  // What the petal of a band gives off just now: `share` is how far along the row's music the
  // band lies, the bass at 0. Read half way out and near the eye, as quiet bands light only there.
  const petalOf = (share) => {
    const angle = clamp(share, 0.03, 0.97).oneMinus().mul(Math.PI).toVar();
    const way = vec2(sin(angle), cos(angle)).toVar();
    return castAt(way.mul(0.72), float(0.55)).add(castAt(way.mul(0.32), float(0.4)));
  };

  // ---- each frame ------------------------------------------------------------------------

  let last = null;
  const colour = new Vector3();
  // Sets the lights by the music. Asked twice for one moment it does nothing the second time.
  function lightUp(tick) {
    rose.shine(tick);
    if (last === tick.seconds) return;
    last = tick.seconds;
    const { ridge } = shared;
    const marks = ridge.marks.image.data;
    const size = marks.length / (ridge.capacity + 1);
    const fall = Math.exp(-Math.max(tick.dt, 0) / LANCET_FALLS);
    // Each bay's lancets show what was heard when the rows beside them were cut, the bass on
    // the left and the treble on the right: the sound goes down the nave with the ridge.
    for (let i = 0; i < BAY_COUNT * 2; i++) {
      const right = i >= BAY_COUNT;
      const z = pierAt(i % BAY_COUNT) - NAVE.bay / 2;
      const back = Math.min(Math.max(Math.round(-z / ridge.u.spacing.value - ridge.phase.value + 1), 0), ridge.capacity - 1);
      const row = back === 0 ? 0 : ((ridge.newest.value - (back - 1) + ridge.capacity) % ridge.capacity) + 1;
      const loud = marks[row * size + (right ? 3 : 1)] * 0.8 + marks[row * size + 2] * 0.2;
      heard[i] = Math.max(loud ** 3, heard[i] * fall);
      const { r, g, b } = stops[right ? 2 : 0].value;
      const most = Math.max(r, g, b);
      // A palette with no light in it takes the glass's own pale green.
      if (most < 0.03) colour.set(0.7, 0.9, 0.75);
      else colour.set((r / most) ** 1.5, (g / most) ** 1.5, (b / most) ** 1.5);
      const { value: noon } = day;
      lancets.array[i].copy(colour).multiplyScalar(LANCET[0] + noon * 0.5 + heard[i] * LANCET[1]);
    }
  }

  return { rays, rose, lancetGlass, windowAt, crossing, thrown, thrownIn, moonOn, moonlight, sky, whole, glowOn, lightOn, sheen, naveAlong, throughAir, glimpse, fresnel, tintAt, lumen, petalOf, lancets, onFilm, pale, toLight, toMoon, lightUp, either };
}

// The nave is kept for as long as the page is open: things in the scene outlive a change of
// look, and read it whichever look is on. `s` is any part of a look's shared context.
let nave = null;
export const naveOf = (s) => {
  nave ??= createNave(s);
  return nave;
};
