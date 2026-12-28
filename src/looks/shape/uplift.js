// Flying. Glass ribbons stream away over a sea of cloud, a ribbon to each stretch of the
// sound, bass on the left. At the near edge they lie side by side, each as wide and as high as
// its band is loud on the frame it is heard, and lit from inside when it is loud. What was heard
// runs away along them, and further off they wind round one another, lift, and climb into
// the sun. Two decks of cloud go by below and one overhead, each at its own speed, and the
// horizon banks from one side to the other every couple of bars. Two jets cross the sky, whose
// vapour is as thick as the top end was when they laid it.
//
// On a drop the view climbs into the cloud, in a long swell of light, and comes out over it
// where the sky is a deeper blue, and sinks back over the next few bars. On a dark palette it
// is night: the sun is a moon, and through the gaps in the cloud are the lights of a city, which
// go by the sound.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Mesh } from 'three/webgpu';
import {
  Fn, abs, atan, attribute, clamp, cos, cross, dot, exp, float, floor, fract, int, length, max, min, mix, normalize, pow, reflect, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { letter, measure } from '../print/lettering.js';
import { mx_fractal_noise_float, mx_noise_float } from '../lib/noise.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';

const RIBBONS = 11;
// How many steps a ribbon is drawn in along its length and across it.
const ALONG = 260;
const ACROSS = 6;
// The most rows of the past that are kept, and how many a ribbon is long at the look's own setting.
const KEEPS = 300;
const LONG = 250;

// Lengths on the picture are in its heights. Away from it they are in units of their own, and
// a thing `z` units off is drawn 1 / z as large. The horizon's height on the picture, and the
// sun's place.
const HORIZON = 0.02;
const SUN = [0.47, 0.33];
// How high the view flies over the ribbons and over the two decks of cloud, and how far the
// third is overhead.
const OVER = 0.72;
const DECKS = [5.2, 2.1];
const CEILING = 1.5;
// The nearest a ribbon comes, how much room each has, and how many rows there are to a unit.
const NEAR = 1.3;
const LANE = 0.255;
const ROWS = 6.5;
// Half a ribbon's width in silence and how much a loud band adds, as a share of its lane, and how
// far a loud band lifts it.
const WIDTH = [0.045, 0.43];
const LIFTS = 0.3;
// Between which distances the ribbons leave their lanes and wind, how far from their middle,
// and how fast they turn on the way; and between which they bear away to the side, and climb.
const WINDS = [2.3, 8.5];
const COIL = 1.35;
const TURNS = 0.24;
// How much of the way round the coil they are spread, in half turns.
const SPREAD = 1.75;
const BEARS = [3, 15];
const CLIMBS = [9, 27];
// How fast the view flies, in units a second: idle, for the level, and for a drop.
const FLIES = [2.6, 4.2, 11];
// How far it banks, in radians, over how many beats it goes from side to side, and how many
// seconds it takes to roll over.
const BANK = 0.17;
const BANK_BEATS = 8;
const ROLLS = 1.1;
// A drop, in seconds: how long the cloud takes to close in, to hold, and to clear, and how long
// the view then stays up before it sinks, over so many more.
const CLOUDED = [0.42, 0.35, 1.5];
const STAYS = [7, 6];
// The settings' values in the look's own preset, against which others are measured.
const OWN = { peak: 0.6, lineWidth: 1.25, spacing: 0.38, rows: 78 };
const WIDE = 1.54;
const WORD = 'UPLIFT';

// The great word, `w` by `h` pixels.
function lettering(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  const set = { face: 'wide', weight: 0.225 };
  const size = Math.min((w * 0.9) / measure(WORD, { ...set, size: 1 }), h * 0.7);
  letter(ctx, WORD, { ...set, x: w * 0.47, y: h * 0.84, size, align: 'centre', lean: 0.24 });
}

// The small print, `w` by `h` pixels, the size of the picture.
function smallPrint(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = '#fff';
  const side = h * 0.034;
  const hair = Math.max(1, h / 982);
  const tight = w < h * 1.1;
  const set = (text, x, y, size, more = {}) => letter(ctx, text, { x, y: h * y, size: h * size, face: 'tight', track: 0.09, ...more });
  // A mark: a wing in a ring.
  const [x, y, r] = [side + h * 0.021, h * 0.055, h * 0.021];
  ctx.lineWidth = hair * 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x - r * (0.62 - i * 0.16), y + r * (0.42 - i * 0.34));
    ctx.lineTo(x + r * 0.66, y - r * (0.1 + i * 0.2));
    ctx.lineTo(x - r * (0.4 - i * 0.16), y + r * (0.62 - i * 0.34));
    ctx.fill();
  }
  set('FROZEN AMETHYST', side + h * 0.054, 0.0505, 0.0125);
  set('WINDOW SEAT / SIDE ONE', side + h * 0.054, 0.0685, 0.0095);
  if (!tight) {
    set('SEATBELT SIGN IS OFF', w * 0.36, 0.0505, 0.0095);
    set('PLEASE ENGAGE THRUST', w * 0.36, 0.0655, 0.0095);
    set('VECTORING EXPECTED', w * 0.56, 0.0505, 0.0095);
    set('LIFT UNASSURED', w * 0.56, 0.0655, 0.0095);
  }
  set('STEREO', w - side, 0.0505, 0.0125, { align: 'right' });
  set('45 / 33', w - side, 0.0685, 0.0095, { align: 'right' });
  ctx.fillRect(side, h * 0.09, w - side * 2, hair);
  // A scale along the rule, and crosses down either side.
  for (let i = 0; i <= 60; i++) ctx.fillRect(side + ((w - side * 2 - hair) * i) / 60, h * 0.09, hair, h * (i % 10 ? 0.005 : 0.011));
  for (const [u, v] of [[side, 0.5], [w - side, 0.5]]) {
    ctx.fillRect(u - h * 0.008, h * v, h * 0.016, hair);
    ctx.fillRect(u, h * v - h * 0.008, hair, h * 0.016);
  }
}

// The ribbons' strips: for each corner, how far across it is (-1 to 1), how far along
// (0 to 1), and which ribbon's.
function strips() {
  const place = [];
  const index = [];
  for (let i = 0; i < RIBBONS; i++) {
    const first = i * (ALONG + 1) * (ACROSS + 1);
    for (let j = 0; j <= ALONG; j++) {
      for (let k = 0; k <= ACROSS; k++) {
        place.push((k / ACROSS) * 2 - 1, j / ALONG, i);
        if (j === ALONG || k === ACROSS) continue;
        const at = first + j * (ACROSS + 1) + k;
        index.push(at, at + 1, at + ACROSS + 1, at + 1, at + ACROSS + 2, at + ACROSS + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3));
  geometry.setIndex(index);
  return geometry;
}

const ease = (x) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

export default {
  name: 'uplift',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(RIBBONS, { keeps: KEEPS });
    const bank = uniform(0);
    const lift = uniform(0);
    const flown = uniform(0);
    const fits = uniform(1);
    const tall = uniform(1);
    const broad = uniform(1);
    const roomy = uniform(1);
    const long = uniform(LONG);
    // How thick the cloud is about the view, and how far up over it all it has come.
    const clouded = uniform(0);
    const high = uniform(0);
    // How far the sun's light has run along the word, and how strongly the ribbons all glow.
    const caught = uniform(0);
    const glows = uniform(0);

    const night = c.light.oneMinus();
    const [pane, hot, sunlit] = c.stops;
    // A night sky is no lighter than this, however light its colour in the palette is.
    const NIGHT_SKY = 0.09;
    const zenith = pane.mul(mix(1, float(NIGHT_SKY).div(pane.dot(vec3(0.21, 0.72, 0.07)).max(NIGHT_SKY)), night));
    // A blue sky is cyan half way down it; any other goes straight from the one to the other.
    const isBlue = smoothstep(0.15, 0.6, zenith.z.sub(zenith.x)).mul(smoothstep(0.5, 0.8, c.background.z)).mul(c.light);
    const middle = mix(mix(zenith, c.background, 0.42), mix(zenith, vec3(0.08, 0.7, 1), 0.72), isBlue);
    const bright = mix(sunlit, vec3(1), 0.45);
    const lit = mix(mix(bright, c.background, 0.25), mix(c.background, middle, 0.75).add(bright.mul(0.05)), night);
    const shaded = mix(mix(middle, c.background, 0.42), c.background.mul(0.8).add(zenith.mul(0.06)), night);

    // A point on the picture as the banking view has it, and back again.
    const banked = (p) => {
      const [k, s] = [cos(bank), sin(bank)];
      return vec2(p.x.mul(k).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(k)).sub(lift));
    };
    const onPicture = (q) => {
      const [k, s] = [cos(bank), sin(bank)];
      const y = q.y.add(lift);
      return vec2(q.x.mul(k).add(y.mul(s)), y.mul(k).sub(q.x.mul(s)));
    };
    const bend = (z) => sin(z.mul(0.1).sub(flown.mul(0.018))).mul(z).mul(0.1);
    // The sky's colour at a height over the horizon, with nothing in it.
    const skyAt = (up) => {
      const deep = mix(zenith.mul(0.85), zenith.mul(zenith).mul(0.42).add(zenith.mul(0.06)), high);
      return mix(mix(c.background, middle, smoothstep(0, mix(0.2, 0.12, high), up)), deep, smoothstep(0.06, 0.48, up));
    };
    const sunFrom = (q) => length(q.sub(vec2(SUN[0], SUN[1]).mul(vec2(fits, 1))));

    // ---- the lettering -----------------------------------------------------------------
    const word = sheetOf(lettering);
    const wordAt = texture(word.texture);
    const small = sheetOf(smallPrint, { mipmaps: false });
    const smallAt = texture(small.texture);

    // ---- the sky, the cloud and the city -------------------------------------------------
    // One deck of cloud over a flat sheet `off` away from the view, `under` below the horizon or,
    // for the one overhead, above it: how thick, and how much of the light it catches.
    const deck = (q, under, off, { size, gaps, soft, octaves, drift = 0 }) => {
      const z = off.div(max(under, 1e-3)).min(400).toVar();
      const at = vec2(q.x.mul(z).sub(bend(z)).add(drift), z.add(flown)).mul(size).toVar();
      const here = mx_fractal_noise_float(at, octaves).toVar();
      const there = mx_fractal_noise_float(at.add(vec2(0.11, 0.13)), 2);
      return { thick: smoothstep(gaps - soft, gaps + soft, here), catches: clamp(here.sub(there).mul(1.5).add(0.5), 0, 1), z };
    };
    const heavens = Fn(([p]) => {
      const q = banked(p).toVar();
      const up = q.y.sub(HORIZON).toVar();
      const sun = sunFrom(q).toVar();
      const loud = c.signals.level.mul(0.5).add(0.75);

      let above = skyAt(up.max(0));
      const veil = deck(q, up, float(CEILING), { size: 0.62, gaps: 0.16, soft: 0.34, octaves: 4 });
      above = mix(above, mix(lit, bright, night.oneMinus().mul(0.6)), veil.thick.mul(veil.catches.mul(0.5).add(0.3)).mul(smoothstep(0.05, 0.22, up)).mul(smoothstep(0.3, 0.42, up).mul(0.8).oneMinus()).mul(high.mul(0.75).oneMinus()));
      above = above.add(sunlit.mul(exp(sun.mul(-6)).mul(0.42).add(exp(sun.mul(-26)).mul(0.6))).mul(loud).mul(mix(1, 0.4, night)));
      above = above.add(bright.mul(smoothstep(0.034, 0.038, sun).oneMinus()).mul(mix(2.2, 1, night)));

      // The jets: a trail lies along a long curve, and drifts wider the older it is.
      [[0, 0], [0.036, -0.03]].forEach(([behind, below], i) => {
        const head = fract(c.time.mul(0.047)).mul(2.6).sub(1.05).sub(behind).mul(page.aspect.mul(0.62));
        const back = head.sub(q.x).toVar();
        const lies = float(0.17 + below).add(pow(q.x.add(0.9).max(0), 2).mul(0.062));
        const across = q.y.sub(lies).toVar();
        const was = ears.at(0.72 + i * 0.2, back.mul(95).clamp(0, KEEPS - 2)).toVar();
        const wide = was.mul(0.0085).add(0.0011).mul(smoothstep(0, 0.9, back).mul(1.7).add(0.5)).toVar();
        const ragged = mx_noise_float(vec2(q.x.mul(24), across.mul(90).add(i * 7))).mul(0.42).add(1);
        const vapour = smoothstep(0, 1, abs(across).div(wide.mul(ragged))).oneMinus().mul(smoothstep(0.004, 0.016, back)).mul(exp(back.max(0).mul(-1.1)));
        above = mix(above, bright, vapour.mul(0.85));
        // A swept wing and a body, a few pixels long.
        const body = abs(across).sub(0.0011).max(abs(back).sub(0.0085));
        const wing = abs(across).sub(back.mul(0.9).add(0.0032).clamp(0, 0.0074)).max(back.sub(0.0055));
        above = mix(above, mix(c.ink, bright, night.max(high)), smoothstep(page.px.negate().mul(0.6), page.px.mul(0.6), min(body, wing)).oneMinus());
      });

      // The word, cast in glass: its edges are found from how the light falls away across them.
      const at = vec2(q.x.div(page.aspect).add(0.5), q.y.sub(HORIZON + 0.045).div(fits.min(1).mul(0.34))).toVar();
      const inWord = step(0, at.x).mul(step(at.x, 1)).mul(step(0, at.y)).mul(step(at.y, 1));
      const soft = (dx, dy) => wordAt.sample(at.add(vec2(dx, dy))).level(3).x;
      const slope = vec2(soft(0.0036, 0).sub(soft(-0.0036, 0)), soft(0, 0.022).sub(soft(0, -0.022))).toVar();
      const steep = smoothstep(0.08, 0.75, length(slope)).toVar();
      const cast = wordAt.sample(at).x.mul(inWord).toVar();
      const through = skyAt(up.add(slope.y.mul(0.2)).max(0));
      const toSun = normalize(vec2(SUN[0], SUN[1]).mul(vec2(fits, 1)).sub(q));
      const catches = max(dot(normalize(slope.negate().add(1e-4)), toSun), 0);
      const shelf = smoothstep(0.445, 0.455, at.y);
      const run = exp(abs(at.x.add(at.y.mul(0.09)).sub(caught)).mul(-17));
      const glass = mix(mix(through, bright, mix(mix(0.42, 0.9, shelf), mix(0.16, 0.42, shelf), night)), mix(middle, zenith, 0.85), steep.mul(catches.oneMinus()).mul(0.95).min(1))
        .add(sunlit.mul(steep.mul(catches.pow(3)).mul(exp(sun.mul(-1.6)).mul(1.8).add(0.35)))).add(bright.mul(run).mul(steep.mul(1.2).add(0.22)));
      above = mix(above, glass, cast.mul(0.95));

      // Under the horizon: the city or the sea, and two decks of cloud over it.
      const under = up.negate().toVar();
      const deeper = high.mul(1.1).add(1).toVar();
      const low = deck(q, under, deeper.mul(DECKS[0]), { size: 0.27, gaps: -0.06, soft: 0.2, octaves: 4 });
      const mid = deck(q, under, deeper.mul(DECKS[1]), { size: 0.42, gaps: 0.27, soft: 0.17, octaves: 4, drift: 40 });
      const ground = low.z.mul(1.25).toVar();
      const street = vec2(q.x.mul(ground).sub(bend(ground)), ground.add(flown)).mul(vec2(3.2, 2.1)).toVar();
      const block = floor(street);
      const which = fract(sin(block.dot(vec2(12.99, 78.23)).mod(6.2831)).mul(4375.85)).toVar();
      const lamp = length(fract(street).sub(0.5).add(vec2(which.sub(0.5).mul(0.5), fract(which.mul(17)).sub(0.5).mul(0.5))));
      const town = smoothstep(-0.12, 0.3, mx_noise_float(block.mul(0.11)));
      const lights = exp(lamp.mul(lamp).mul(-34)).mul(step(0.32, which)).mul(town).mul(ears.heard(which).mul(2.4).add(0.35));
      const city = c.background.mul(0.45).add(mix(hot, sunlit, step(0.55, fract(which.mul(7)))).mul(lights).mul(night));
      const sea = mix(mix(middle, zenith, 0.38), city, night);
      let below = mix(sea, mix(shaded, lit, low.catches.mul(0.75).add(low.thick.mul(0.25))), low.thick);
      below = below.mul(mid.thick.mul(0.12).oneMinus());
      below = mix(below, mix(mix(shaded, lit, 0.45), bright.mul(mix(1, 0.3, night)), mid.catches), mid.thick.mul(0.9));
      // It fades into the horizon, and shines under the sun.
      const haze = exp(under.mul(-9)).max(smoothstep(0.065, 0.2, under).oneMinus());
      const path = exp(abs(q.x.sub(fits.mul(SUN[0]))).mul(-5)).mul(exp(under.mul(-3.5)));
      below = mix(below, c.background, haze.mul(mix(1, 0.97, night))).add(sunlit.mul(path).mul(mix(0.3, 0.12, night)));
      return mix(above, below, smoothstep(-0.0012, 0.0012, under));
    });
    group.add(page.sheet((p) => heavens(p)));

    // ---- the ribbons -------------------------------------------------------------------
    const geometry = strips();
    const corner = attribute('position', 'vec3');
    const [side, along, mine] = [corner.x, corner.y, corner.z];
    // Where a ribbon's middle is `z` away, and which way across it lies there.
    const pathOf = (z, level) => {
      const winds = smoothstep(WINDS[0], WINDS[1], z);
      // Each leaves its lane for the nearest side of the coil, the left of it for the left.
      const turn = mine.mul((Math.PI * SPREAD) / (RIBBONS - 1)).add(Math.PI).add(z.sub(WINDS[0]).max(0).mul(TURNS)).add(sin(flown.mul(0.05)).mul(0.5));
      const coil = float(COIL).mul(sin(z.mul(0.37).add(mine.mul(1.7)).sub(flown.mul(0.03))).mul(0.2).add(1)).mul(z.mul(0.03).add(0.75));
      const climbs = z.mul(smoothstep(CLIMBS[0], CLIMBS[1], z));
      const bears = z.mul(smoothstep(BEARS[0], BEARS[1], z));
      const lane = mine.sub((RIBBONS - 1) / 2).mul(LANE).mul(fits).mul(roomy);
      const x = mix(lane, cos(turn).mul(coil), winds).add(bend(z).mul(0.7).mul(smoothstep(NEAR, 5, z))).add(bears.mul(fits.mul(SUN[0])));
      const y = mix(level.mul(LIFTS).mul(tall), sin(turn).mul(coil).mul(0.8).add(0.12), winds).sub(OVER).add(climbs.mul(SUN[1] - HORIZON));
      return { at: vec3(x, y, z), across: normalize(mix(vec3(1, 0, 0), vec3(sin(turn).negate(), cos(turn), 0), winds)), winds };
    };
    const gone = along.mul(along).mul(long).toVar();
    // The live edge as it is heard; behind it the rows evened out, so that a hit swells the glass.
    const levelAt = (back) => {
      const read = (by) => ears.stepAt(int(mine.add(0.5)), back.add(by).clamp(0, KEEPS - 3));
      const evened = read(0).mul(0.4).add(read(1.8).mul(0.2)).add(read(-1.8).mul(0.2)).add(read(3.6).mul(0.1)).add(read(-3.6).mul(0.1));
      return mix(read(0), evened, smoothstep(0, 5, back));
    };
    // How far it stands up out of its lane goes by more of the past than its width does, so the
    // end of a ribbon that is struck curls up and does not fold.
    const raisedAt = (back) => {
      let sum = float(0);
      for (const by of [-15, -10, -5, 0, 5, 10, 15]) sum = sum.add(ears.stepAt(int(mine.add(0.5)), back.add(by).clamp(0, KEEPS - 3)).mul((20 - Math.abs(by)) / 80));
      return mix(ears.stepAt(int(mine.add(0.5)), float(0)), sum, smoothstep(0, 13, back));
    };
    const level = levelAt(gone).toVar();
    const z = gone.div(ROWS).add(NEAR).toVar();
    const here = pathOf(z, raisedAt(gone));
    const next = pathOf(z.add(0.3), raisedAt(gone.add(0.3 * ROWS)));
    const half = level.mul(WIDTH[1]).mul(tall.min(1.1)).add(WIDTH[0]).mul(broad).mul(LANE).mul(fits).mul(roomy).mul(here.winds.mul(1.6).add(1));
    const point = here.at.add(here.across.mul(half).mul(side)).toVar();
    const facing = normalize(cross(next.at.sub(here.at), here.across));
    const drawn = (at) => onPicture(vec2(at.x.div(at.z), at.y.div(at.z).add(HORIZON)));

    const told = varying(vec4(side, level, gone, here.winds));
    const normal = varying(facing);
    const seen = varying(point);
    const glassy = page.plain({ depthTest: true, depthWrite: true, side: 2 });
    glassy.vertexNode = vec4(page.onPage(drawn(point)).xy, clamp(point.z.div(90), 0.001, 0.999), 1);
    glassy.fragmentNode = Fn(() => {
      const [u, loud, back, wound] = [told.x, told.y, told.z, told.w];
      const ray = normalize(vec3(seen.x.div(seen.z), seen.y.div(seen.z), 1)).toVar();
      const flat = normalize(normal).toVar();
      const n = normalize(flat.mul(dot(flat, ray).sign().negate()).add(vec3(u.mul(0.45), 0, 0).mul(wound.oneMinus()))).toVar();
      const mirrored = reflect(ray, n).toVar();
      const rim = smoothstep(0.8, 0.93, abs(u)).toVar();
      const inner = smoothstep(0.6, 0.78, abs(u)).mul(rim.oneMinus());
      const edge = float(1).sub(abs(dot(n, ray))).pow(3);
      const toSun = normalize(vec3(fits.mul(SUN[0]), SUN[1] - HORIZON, 1));
      const glint = max(dot(mirrored, toSun), 0).pow(38).add(max(dot(mirrored, toSun), 0).pow(6).mul(0.16));
      const sky = skyAt(mirrored.y.mul(0.55).clamp(0, 1));
      const body = mix(mix(pane, middle, 0.3), sky, edge.mul(0.5).add(mix(0.12, 0.3, night)));
      let out = mix(body, pane.mul(0.5), inner.mul(0.55));
      // Lit from inside, hottest in the middle and at the edge that is heard now.
      const now = exp(back.mul(-0.05));
      const glow = smoothstep(0.42, 0.95, loud).mul(now.mul(0.75).add(0.3)).add(glows.mul(0.55)).toVar();
      const core = exp(u.mul(u).mul(-3.2));
      out = mix(out, hot.mul(1.15), clamp(glow.mul(core).mul(1.35), 0, 1));
      out = out.add(mix(hot, vec3(1), 0.45).mul(glow).mul(exp(u.mul(u).mul(-26))).mul(0.4));
      out = mix(out, bright, rim.mul(mix(0.92, 0.62, night))).add(sunlit.mul(glint).mul(0.7));
      const far = smoothstep(9, 38, seen.z);
      const end = smoothstep(0.86, 1, back.div(long)).oneMinus();
      return vec4(mix(out, mix(c.background, middle, 0.5), far.mul(0.45)), mix(0.96, 0.5, far).mul(end));
    })();
    const ribbons = new Mesh(geometry, glassy);
    ribbons.frustumCulled = false;
    ribbons.renderOrder = 2;

    // Their shade on the cloud under them.
    const dark = page.plain({ side: 2 });
    const fallen = vec3(point.x.add(0.5), float(-DECKS[1] * 0.92), point.z.add(1.1));
    dark.vertexNode = page.onPage(drawn(fallen));
    const faint = varying(smoothstep(3, 13, z).oneMinus().mul(high.oneMinus()));
    const from = varying(side);
    dark.fragmentNode = vec4(shaded.mul(0.6), smoothstep(0.3, 1, abs(from)).oneMinus().mul(faint).mul(0.3));
    const shade = new Mesh(geometry, dark);
    shade.frustumCulled = false;
    shade.renderOrder = 1;
    group.add(ribbons, shade);

    // ---- the air in between ------------------------------------------------------------
    // Cloud torn past the view, straight out from where the flight is headed: thin wisps at any
    // time, and on a drop great billows that close in. `x` round, `y` out, `z` how far out.
    const outward = (q) => {
      const out = q.sub(vec2(0, HORIZON));
      const far = length(out).max(1e-3);
      return vec3(atan(out.y, out.x), far.log(), far);
    };
    const billows = (p, { size, speed, thins }) => {
      const q = banked(p).toVar();
      const out = outward(q).toVar();
      // Round in a ring, so that there is no seam where the angle starts again.
      const past = vec3(cos(out.x).mul(size), sin(out.x).mul(size), out.y.mul(size).sub(flown.mul(speed)));
      const torn = mx_fractal_noise_float(past, 4).toVar();
      const inner = mx_noise_float(past.mul(1.7).add(vec3(0.3, -0.35, 0.2)));
      const near = sunFrom(q).toVar();
      const colour = mix(mix(shaded, lit, 0.35), mix(lit, bright, exp(near.mul(-2)).mul(0.8).add(0.15)), clamp(torn.sub(inner).mul(0.7).add(0.55), 0, 1)).add(sunlit.mul(exp(near.mul(-3.4)).mul(0.4)));
      const thick = smoothstep(clouded.mul(-1.6).add(0.85), clouded.mul(-1.6).add(1.5), torn.mul(0.6).add(0.3));
      const wisp = smoothstep(0.24, 0.8, torn).mul(smoothstep(0.42, 1, out.z)).mul(thins);
      return vec4(colour, max(wisp, thick.mul(thins).mul(step(0.001, clouded))));
    };
    // Most of it lies behind the ribbons, which burn through it, and a little in front.
    group.add(page.sheet((p) => {
      const cloud = billows(p, { size: 1.5, speed: 0.16, thins: 1 }).toVar();
      return vec4(cloud.rgb, cloud.w.mul(mix(0.35, 0.97, smoothstep(0, 0.3, clouded))));
    }, { order: 1.5, transparent: true }));
    group.add(page.sheet((p) => {
      const cloud = billows(p, { size: 1.1, speed: 0.24, thins: 0.45 }).toVar();
      const print = smallAt.sample(vec2(p.x.div(page.aspect).add(0.5), p.y.add(0.5))).x.toVar();
      const inked = mix(vec3(1), c.ink, smoothstep(0.35, 0.8, clouded).mul(c.light));
      return vec4(mix(cloud.rgb, inked, print), max(cloud.w, print));
    }, { order: 3, transparent: true }));
    // Light: streaks of it going by, and the sun again in the lens.
    group.add(page.sheet((p) => {
      const out = outward(banked(p)).toVar();
      const ray = out.x.mul(34).toVar();
      const own = fract(sin(floor(ray).mul(91.7)).mul(437.55)).toVar();
      const dash = fract(out.y.mul(0.7).sub(flown.mul(0.11)).add(own)).toVar();
      const streak = smoothstep(0.18, 0.5, abs(fract(ray).sub(0.5))).oneMinus().mul(step(0.62, fract(own.mul(13)))).mul(smoothstep(0, 0.16, dash)).mul(smoothstep(0.16, 0.2, dash).oneMinus());
      let light = bright.mul(streak).mul(smoothstep(0.26, 0.95, out.z)).mul(c.signals.level.mul(0.3).add(0.14));
      const sun = onPicture(vec2(SUN[0], SUN[1]).mul(vec2(fits, 1)));
      const seenSun = c.signals.level.mul(0.6).add(0.6).mul(clouded.mul(0.7).oneMinus());
      // Ghosts of it, on the line through the picture's middle.
      [[-0.32, 0.038, 0.11], [-0.55, 0.085, 0.07], [-0.95, 0.15, 0.05], [0.42, 0.02, 0.16]].forEach(([to, size, strong], i) => {
        const d = length(p.sub(sun.mul(to))).toVar();
        const tint = mix(bright, [hot, middle, sunlit, middle][i], 0.4);
        light = light.add(tint.mul(smoothstep(size - 0.003, size, d).oneMinus().mul(smoothstep(0, size, d).pow(3).mul(0.8).add(0.2))).mul(strong).mul(seenSun));
      });
      light = light.add(sunlit.mul(exp(abs(p.y.sub(sun.y)).mul(-210)).mul(exp(abs(p.x.sub(sun.x)).mul(-2.6))).mul(0.5).mul(seenSun)));
      return vec4(light, 1);
    }, { order: 4, transparent: true, material: { blending: AdditiveBlending } }));

    // ---- from frame to frame -------------------------------------------------------------
    let sinceDrop = 99;
    let last = 0;
    let sweep = 9;
    let beats = 0;
    return [{
      object: group,
      frame: ({ dt, seconds }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        const { level, drop, beats: counted, beat } = c.signals;
        const [w, h] = [c.resolution.value.x, c.resolution.value.y];
        word.fit(2048, 460);
        small.fit(w, h);
        fits.value = Math.min(Math.max(w / h / WIDE, 0.42), 1.4);
        tall.value = Math.min(c.u.peak.value / OWN.peak, 1.8);
        broad.value = Math.min(Math.max(c.u.lineWidth.value / OWN.lineWidth, 0.4), 1.3);
        roomy.value = Math.min(Math.max(c.u.spacing.value / OWN.spacing, 0.6), 2);
        long.value = Math.min(Math.max((c.u.rows.value / OWN.rows) * LONG, 60), KEEPS - 10);

        if (drop.value > 0.9 && last <= 0.9) sinceDrop = 0;
        last = drop.value;
        sinceDrop += dt;
        const [closes, holds, clears] = CLOUDED;
        clouded.value = ease(sinceDrop / closes) * (1 - ease((sinceDrop - closes - holds) / clears));
        high.value = ease((sinceDrop - closes * 0.6) / holds) * (1 - ease((sinceDrop - closes - holds - clears - STAYS[0]) / STAYS[1]));
        glows.value = drop.value ** 2;

        const surge = Math.exp(-sinceDrop / 1.6);
        flown.value = (flown.value + dt * (FLIES[0] + FLIES[1] * level.value + FLIES[2] * surge)) % 6000;
        const way = Math.floor(counted.value / BANK_BEATS) % 2 ? -1 : 1;
        const leans = way * BANK * Math.min((WIDE * h) / w, 1) * (0.45 + 0.55 * level.value) + Math.sin(seconds * 0.37) * 0.035;
        bank.value += (leans + page.slide.value.x * 0.12 - bank.value) * (1 - Math.exp(-dt / ROLLS));
        lift.value = Math.sin(seconds * 0.31) * 0.012 - beat.value * 0.004 - clouded.value * 0.1 - page.slide.value.y * 0.12;
        // The sun runs along the word at the start of every bar.
        if (Math.floor(counted.value / 4) !== beats) [beats, sweep] = [Math.floor(counted.value / 4), 0];
        sweep += dt;
        caught.value = sweep * 1.5 - 0.15;
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        word.dispose();
        small.dispose();
        geometry.dispose();
        glassy.dispose();
        dark.dispose();
      },
    }];
  },
};
