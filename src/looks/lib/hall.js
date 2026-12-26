// The pool hall at night: a long basin between two rows of tiled piers, a white vault over
// it, windows glowing in the aisles and a wall of light tubes at the far end, one for each
// band of the sound. The room is worked out rather than drawn from a picture: `roomAlong`
// gives what is seen from any point along any direction, so that whatever mirrors the hall
// mirrors all of it from where it stands, and the walls themselves are painted by the same
// code. Its lamps are the music's, and what falls on every surface is worked out from them
// each frame (see hall-light.js).
//
// `glimpse` follows a ray through everything there is: the liquid as it stands this frame,
// the balls and ducks, and then the room, bouncing off what is polished on the way.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector3, Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, agxToneMapping, atan, clamp, dot, exp, float, floor, fract, int, length, max, min, mix, normalize, reflect, select, sign, smoothstep, sqrt, texture, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { ALONG, BAYS, BLOCKS, BAY_COUNT, ENDS, FIRST, HALL, LAMPS, MAP, NEAR_WINDOW, NEAR_WINDOWS, PARTS, SKYLIGHT, TUBE, TUBES, TUBE_LAMPS, WINDOW, lightHall } from './hall-light.js';
import { mx_noise_float } from './noise.js';
import { NOWHERE, createRidgeRays, taking } from './ridge-rays.js';
import { swellAt } from './swell.js';

// How many times a ray may bounce off the liquid and the balls before it is taken to meet
// the room: 1 shows the room in the liquid and in a ball, 2 the balls and the peaks in one
// another, 3 what those show in their turn.
export const BOUNCES = 3;
// How bright the finished picture is, before film is made of it.
const EXPOSURE = 1.35;
// Film's answer is soft; this much more contrast and colour is put back (a power, a share).
const PUNCH = 1.22;
const RICH = 1.25;

// The lamps, as how brightly each glows: the tubes at their loudest, a window with nothing
// playing and what the music adds, the strips along the beams, the lamps under the water,
// the skylight by night and by day.
const TUBE_GLOW = 26;
const TUBE_REST = 0.02;
const WINDOW_REST = 0.1;
const WINDOW_GLOW = 3.4;
const NEAR_REST = 0.3;
const NEAR_GLOW = 2.4;
const COVE_REST = 1.1;
const COVE_GLOW = 9;
const COVE_METAL = 1.7;
const WATER_REST = 0.04;
const WATER_GLOW = 0.3;
const SKY_NIGHT = 0.02;
const SKY_DAY = 5;
// How quickly a lamp dies away, in seconds. It comes on at once.
const LAMP_FALLS = 0.09;
// A tube's half width, and how far it stands off the wall.
const TUBE_HALF = 0.075;
// The haze in the hall's air: how much of a lamp's light a unit of it throws our way, and
// how much of what is behind it it takes.
const HAZE = 0.003;
const HAZE_TAKES = 0.0022;
// Tiles: the aisle walls' (along and up), the deck's, and the piers'.
const WALL_TILE = [0.6, 0.3];
const DECK_TILE = 0.75;
const PIER_TILE = [0.35, 0.35];
// A tile's joint, half its width in world units.
const JOINT = 0.014;

// A ray that spreads by this much for each unit it goes begins to blur what it shows, and by
// this much shows nothing but the light of that side of the hall.
const BLURS = [0.12, 0.6];
// A ray whose share of the picture is less than this is followed no further.
const FAINT = 0.025;
// How sharply the ridge is taken to bend where a ray meets it, in radians to a unit.
const RIDGE_BEND = 0.4;

const SPAN = HALL.near - HALL.far;
const FAR = 1e4;

// The film the picture is taken on: strong light rolls off to white as it does on film, and
// the result is in the renderer's own linear colour. For the last step of every material.
export const onFilm = Fn(([light]) => {
  const film = agxToneMapping(max(light, 0), float(EXPOSURE)).toVar();
  const punchy = film.pow(vec3(PUNCH)).toVar();
  const grey = dot(punchy, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(grey), punchy, RICH), 0);
});

// Where the starting block `i` stands.
export const blockAt = (i) => [(i - (BLOCKS.count - 1) / 2) * BLOCKS.step, HALL.deck + BLOCKS.half[1], BLOCKS.z];

function createHall(shared) {
  const rays = createRidgeRays(shared.ridge);
  const { light: day } = shared;

  // What the pool is filled with: 1 for metal, 0 for water.
  const metallic = uniform(1);

  // ---- the lamps -----------------------------------------------------------------------

  const tubes = uniformArray(Array.from({ length: TUBES }, () => new Vector4()), 'vec4');
  const windows = uniformArray(Array.from({ length: BAY_COUNT * 2 }, () => new Vector3()), 'vec3');
  const nears = uniformArray(Array.from({ length: NEAR_WINDOWS }, () => new Vector3()), 'vec3');
  const glows = uniformArray(Array.from({ length: TUBE_LAMPS }, () => new Vector3()), 'vec3');
  const cove = uniform(new Vector3());
  const under = uniform(new Vector3());
  const skylight = uniform(new Vector3());
  const probes = uniformArray(Array.from({ length: 12 }, () => new Vector3()), 'vec3');
  const lamps = new Float32Array(LAMPS * 3);
  const lit = new Float32Array(MAP.width * MAP.height * 4);
  const sides = new Float32Array(36);
  const map = new DataTexture(new Uint16Array(MAP.width * MAP.height * 4), MAP.width, MAP.height, RGBAFormat, HalfFloatType);
  map.magFilter = LinearFilter;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;

  const levels = new Float32Array(TUBES);
  const kept = new Float32Array(BAY_COUNT * 2 + NEAR_WINDOWS + 3);
  const colour = new Vector3();
  const stopAt = (t, into) => {
    const s = Math.min(Math.max(t, 0), 1) * 2;
    const [a, b] = s < 1 ? [shared.stops[0].value, shared.stops[1].value] : [shared.stops[1].value, shared.stops[2].value];
    const m = s < 1 ? s : s - 1;
    return into.set(a.r + (b.r - a.r) * m, a.g + (b.g - a.g) * m, a.b + (b.b - a.b) * m);
  };
  // A lamp's colour: the palette's at `t`, as a light of that colour, `white` of the way to white.
  const lampOf = (t, white, into) => {
    stopAt(t, into);
    const most = Math.max(into.x, into.y, into.z, 1e-3);
    return into.multiplyScalar((1 - white) / most).addScalar(white);
  };
  let last = null;

  // Sets every lamp by the music, and works out the light of the room. Asked twice for the
  // same moment it does nothing the second time.
  function lightUp({ seconds, dt }) {
    if (last === seconds) return;
    last = seconds;
    const { ridge, signals } = shared;
    const data = ridge.texture.image.data;
    const marks = ridge.marks.image.data;
    const size = marks.length / (ridge.capacity + 1);
    const fall = Math.exp(-Math.max(dt, 0) / LAMP_FALLS);
    const follow = (list, i, now) => { list[i] = Math.max(now, list[i] * fall); return list[i]; };
    const put = (lamp, by) => { lamps[lamp * 3] = colour.x * by; lamps[lamp * 3 + 1] = colour.y * by; lamps[lamp * 3 + 2] = colour.z * by; };

    // The tubes stand behind the parts of the ridge they are lit by: each the loudest of
    // its own stretch of the live row, in the row's place across the pool.
    const share = (ridge.WIDTH * ridge.wide.value) / (HALL.basin * 2);
    const fill = (TUBE_HALF * 2) / ((HALL.basin * 2) / TUBES);
    for (let g = 0; g < TUBE_LAMPS; g++) glows.array[g].set(0, 0, 0);
    for (let i = 0; i < TUBES; i++) {
      const from = (i / TUBES - 0.5) / share + 0.5;
      const to = ((i + 1) / TUBES - 0.5) / share + 0.5;
      let loud = 0;
      for (let j = Math.max(Math.floor(from * (ridge.points - 1)), 0); j <= Math.min(Math.ceil(to * (ridge.points - 1)), ridge.points - 1); j++) loud = Math.max(loud, data[j]);
      const level = Math.min(follow(levels, i, loud), 1.2);
      lampOf(i / (TUBES - 1), 0.3, colour);
      const bright = TUBE_REST + level ** 1.3 * TUBE_GLOW;
      tubes.array[i].set(colour.x * bright, colour.y * bright, colour.z * bright, Math.min(0.12 + level, 1));
      const g = Math.floor((i / TUBES) * TUBE_LAMPS);
      glows.array[g].addScaledVector(colour, bright * fill * Math.min(0.12 + level, 1) * (TUBE_LAMPS / TUBES));
    }
    for (let g = 0; g < TUBE_LAMPS; g++) {
      colour.copy(glows.array[g]);
      put(FIRST.tubes + g, 1);
    }
    // The windows down the aisles: each shows what was heard when the rows beside it were
    // cut, the bass down the left and the treble down the right, so the light goes down
    // the hall with the ridge. Those nearer than the live row show it as it is now.
    for (let i = 0; i < BAY_COUNT * 2; i++) {
      const right = i >= BAY_COUNT;
      const z = (BAYS.first + (i % BAY_COUNT)) * HALL.bay;
      const back = Math.min(Math.max(Math.round(-z / ridge.u.spacing.value - ridge.phase.value + 1), 0), ridge.capacity - 1);
      const row = back === 0 ? 0 : ((ridge.newest.value - (back - 1) + ridge.capacity) % ridge.capacity) + 1;
      const heard = marks[row * size + (right ? 3 : 1)] * 0.75 + marks[row * size + 2] * 0.25;
      const now = follow(kept, i, heard * heard);
      lampOf(right ? 1 : 0.5, 0.14, colour);
      const bright = WINDOW_REST + now * WINDOW_GLOW;
      windows.array[i].copy(colour).multiplyScalar(bright);
      put(FIRST.left + i, bright);
    }
    // The near wall's windows light the ridge from the front, with the live sound.
    for (let i = 0; i < NEAR_WINDOWS; i++) {
      const heard = [signals.bass, signals.mid, signals.level, signals.mid, signals.treble][i].value;
      const now = follow(kept, BAY_COUNT * 2 + i, heard * heard);
      lampOf(i / (NEAR_WINDOWS - 1), 0.55, colour);
      const bright = NEAR_REST + now * NEAR_GLOW;
      nears.array[i].copy(colour).multiplyScalar(bright);
      put(FIRST.near + i, bright);
    }
    const rest = BAY_COUNT * 2 + NEAR_WINDOWS;
    const beat = follow(kept, rest, signals.beat.value * signals.beat.value);
    lampOf(0.5, 0.5, colour);
    put(FIRST.cove, (COVE_REST + COVE_GLOW * (0.35 * signals.energy.value + 0.65 * beat)) * (metallic.value > 0.5 ? COVE_METAL : 1));
    cove.value.fromArray(lamps, FIRST.cove * 3);
    lampOf(0.1, 0.12, colour);
    const deep = follow(kept, rest + 1, signals.bass.value);
    // Metal lets nothing through, so its pool has no lamps in it: the strips make up for them.
    put(FIRST.water, metallic.value > 0.5 ? 0 : WATER_REST + WATER_GLOW * deep);
    under.value.fromArray(lamps, FIRST.water * 3);
    const { value: noon } = day;
    colour.set(0.55, 0.72, 1).lerp(new Vector3(1, 0.98, 0.94), noon);
    put(FIRST.sky, SKY_NIGHT + (SKY_DAY - SKY_NIGHT) * noon);
    skylight.value.fromArray(lamps, FIRST.sky * 3);

    lightHall(lamps, lit, sides);
    const { data: half } = map.image;
    for (let i = 0; i < half.length; i++) half[i] = DataUtils.toHalfFloat(Math.min(lit[i], 60000));
    map.needsUpdate = true;
    for (let i = 0; i < 12; i++) probes.array[i].fromArray(sides, i * 3);
  }

  // ---- the paint -----------------------------------------------------------------------

  // The walls' colours come from the palette but stay tiles: mostly white, a little of the
  // lowest stop, and a dark band of it along the foot.
  const [low, , high] = shared.stops;
  const white = mix(vec3(0.62, 0.64, 0.66), vec3(0.8), day);
  const glaze = mix(white, low, 0.22);
  const band = mix(low.mul(0.16).add(0.012), low.mul(0.4), day);
  const plaster = mix(white, vec3(0.78, 0.76, 0.73), 0.5);
  const slate = mix(vec3(0.16, 0.17, 0.185), vec3(0.42, 0.42, 0.42), day);
  const metal = vec3(0.03);

  const smoothBox = (x, half, w) => clamp(half.add(w).sub(abs(x)).div(w.mul(2)), 0, 1);
  // How much of a footprint `w` wide lies on a joint of tiles `size` big, at `p`.
  // What a tile's joint is filled with: the tile's own colour, in shade.
  const FILLED = 0.42;
  const joints = (p, size, w) => {
    const at = p.div(size).fract().sub(0.5).abs().mul(-1).add(0.5).mul(size);
    const line = (x) => clamp(float(JOINT).add(w).sub(x).div(w.mul(2)), 0, 1).mul(min(float(JOINT * 2).div(w), 1));
    return max(line(at.x), line(at.y));
  };
  // Each tile a touch lighter or darker than the next.
  const mottle = (p, size) => mx_noise_float(floor(p.div(size)).mul(vec2(3.17, 5.71)).add(0.37)).mul(0.5);

  const across = (part, s) => {
    const [from, count] = PARTS[part];
    return clamp(s.mul(count), 0.5, count - 0.5).add(from).div(MAP.height);
  };
  const back = (z) => clamp(float(HALL.near).sub(z).div(SPAN).mul(ALONG), 0.5, ALONG - 0.5).div(MAP.width);
  // The light on a point of each part of the hall, and in `w` the tubes' share of it.
  const lightOn = {
    side: (x, part, s, z) => texture(map, vec2(back(z), select(x.lessThan(0), across(`${part}Left`, s), across(`${part}Right`, s))), 0),
    vault: (s, z) => texture(map, vec2(back(z), across('vault', s)), 0),
    pool: (x, z) => texture(map, vec2(back(z), across('pool', x.div(HALL.basin * 2).add(0.5))), 0),
    end: (x, y, z) => texture(map, vec2(
      clamp(x.div(HALL.aisle * 2).add(0.5).mul(ENDS[0]), 0.5, ENDS[0] - 0.5).add(select(z.greaterThan(0), ALONG, ALONG + ENDS[0])).div(MAP.width),
      clamp(y.sub(HALL.deck).div(HALL.spring + HALL.rise - HALL.deck).mul(ENDS[1]), 0.5, ENDS[1] - 0.5).div(MAP.height),
    ), 0),
  };
  // The bright net the water throws on what is over it, 0 to about 3, at `p` on a surface.
  const net = (p) => {
    const t = shared.time.mul(0.35);
    const a = mx_noise_float(vec3(p.mul(0.55), t)).abs().oneMinus();
    const b = mx_noise_float(vec3(p.yx.mul(0.8).add(7.3), t.mul(1.3).add(4))).abs().oneMinus();
    return a.mul(b).pow(9).mul(2.6);
  };

  // Each part of the hall painted: what leaves the point `p` of it, `w` being how wide the
  // ray that looks at it is there.
  const paint = {
    wall(p, w) {
      const { half: long, low: foot, high: head } = WINDOW;
      const at = vec2(p.z, p.y.sub(HALL.deck));
      const light = lightOn.side(p.x, 'wall', at.y.div(HALL.lintel - HALL.deck), p.z);
      const dado = smoothstep(w.negate(), w, at.y.sub(1.35)).oneMinus();
      const rail = smoothBox(at.y.sub(1.42), float(0.05), w);
      const tone = mix(mix(glaze, band, dado), high.mul(0.5), rail).mul(mottle(at, vec2(...WALL_TILE)).mul(0.35).add(1));
      const tiled = tone.mul(mix(1, FILLED, joints(at, vec2(...WALL_TILE), w)));
      const matt = tiled.mul(light.rgb).div(Math.PI);
      // The window: panes of ribbed glass in a dark frame, brightest where the lamps are behind them.
      const n = floor(p.z.div(HALL.bay).add(0.5)).toVar();
      const u = p.z.sub(n.mul(HALL.bay)).toVar();
      const v = p.y.sub(foot).div(head - foot).toVar();
      const inside = smoothBox(u, float(long), w).mul(smoothBox(v.sub(0.5).mul(head - foot), float((head - foot) / 2), w));
      const framed = smoothBox(u, float(long + 0.16), w).mul(smoothBox(v.sub(0.5).mul(head - foot), float((head - foot) / 2 + 0.16), w));
      const pane = (long * 2) / 9;
      const bars = joints(vec2(u.add(long), v.mul(head - foot)), vec2(pane, (head - foot) / 7), w);
      const which = int(clamp(n.sub(BAYS.first), 0, BAY_COUNT - 1)).add(select(p.x.lessThan(0), int(0), int(BAY_COUNT)));
      const glow = windows.element(which).toVar();
      const behind = exp(v.sub(0.28).mul(3.1).pow(2).negate()).mul(0.75).add(0.45);
      const cell = mottle(vec2(u.add(long), v.mul(head - foot)), vec2(pane, (head - foot) / 7)).mul(0.6).add(1);
      const glass = glow.mul(behind).mul(cell).mul(mix(1, 0.12, bars));
      // Light spills over the tiles round it.
      const off = length(vec2(max(abs(u).sub(long), 0), max(abs(p.y.sub((foot + head) / 2)).sub((head - foot) / 2), 0)));
      const spill = tiled.mul(glow).mul(exp(off.mul(-1.7)).mul(0.22));
      return mix(mix(matt.add(spill), metal, framed), glass, inside);
    },
    ceiling(p) {
      const light = lightOn.side(p.x, 'wall', float(1), p.z);
      return plaster.mul(light.rgb).mul(0.8).div(Math.PI);
    },
    // A pier's face, `u` along it from its middle.
    pier(p, u, w) {
      const y = p.y.sub(HALL.deck).toVar();
      const light = lightOn.side(p.x, 'pier', y.div(HALL.spring - HALL.deck), p.z);
      const foot = smoothstep(w.negate(), w, y.sub(1.1)).oneMinus();
      const ring = smoothBox(y.sub(1.2), float(0.06), w).add(smoothBox(y.sub(6.55), float(0.06), w));
      const at = vec2(u, y);
      const tone = mix(mix(glaze, band, foot), high.mul(0.5), clamp(ring, 0, 1)).mul(mottle(at, vec2(...PIER_TILE)).mul(0.4).add(1));
      const edge = smoothstep(HALL.pierHalf * 0.6, HALL.pierHalf, abs(u)).mul(-0.12).add(1);
      return tone.mul(mix(1, FILLED, joints(at, vec2(...PIER_TILE), w))).mul(light.rgb).mul(edge).div(Math.PI);
    },
    beam(p, w) {
      const y = p.y.sub(HALL.lintel).div(HALL.spring - HALL.lintel);
      const light = lightOn.side(p.x, 'pier', float(1), p.z);
      const lines = smoothBox(y.sub(0.2), float(0.03), w).add(smoothBox(y.sub(0.8), float(0.03), w));
      // The strip lies on the beam, so only its glow over the top edge is seen.
      const strip = smoothstep(0.82, 1, y).pow(2).mul(0.25);
      return plaster.mul(light.rgb).mul(lines.mul(-0.4).add(1)).div(Math.PI).add(cove.mul(strip));
    },
    vault(p, w) {
      const a = atan(p.y.sub(HALL.spring).div(HALL.rise).max(1e-3), p.x.div(HALL.pier[0]));
      const s = a.div(Math.PI).oneMinus().toVar();
      const light = lightOn.vault(s, p.z).rgb.toVar();
      // Ribs over the piers, and coffers between.
      const z = p.z.div(HALL.bay).toVar();
      const toRib = z.sub(0.5).sub(floor(z)).abs().mul(HALL.bay);
      const rib = smoothBox(toRib, float(0.5), w);
      const ribEdge = smoothBox(toRib.sub(0.56), float(0.06), w);
      const panel = vec2(p.z.div(HALL.bay / 4), s.mul(14)).fract().sub(0.5).abs();
      const sunk = smoothstep(0.36, float(0.4).add(w.mul(0.2)), max(panel.x, panel.y));
      const tone = plaster.mul(mix(mix(0.84, 1, sunk), 1.05, rib)).mul(ribEdge.mul(-0.45).add(1));
      // The strip's own light, strongest just over the beam it lies on, and the water's net.
      const over = exp(s.min(s.oneMinus()).mul(-13)).mul(0.6);
      const lines = net(vec2(p.x, p.z)).mul(under).mul(1.1);
      const matt = tone.mul(light.add(cove.mul(over)).add(lines)).div(Math.PI);
      const glass = smoothBox(p.x, float(SKYLIGHT), w).mul(rib.oneMinus());
      const bars = joints(vec2(p.x.add(SKYLIGHT), p.z), vec2(1, 1.5), w);
      return mix(matt, skylight.mul(mix(1, 0.1, bars)).add(0.002), glass);
    },
    farWall(p, w) {
      const light = lightOn.end(p.x, p.y, float(-1)).rgb;
      const at = vec2(p.x, p.y.sub(HALL.deck));
      const tone = mix(band.mul(0.7), glaze.mul(0.4), day).mul(mottle(at, vec2(...WALL_TILE)).mul(0.5).add(1));
      const tiled = mix(tone, vec3(0.03), joints(at, vec2(...WALL_TILE), w).mul(0.6));
      const gap = (HALL.basin * 2) / TUBES;
      const n = p.x.add(HALL.basin).div(gap).toVar();
      const shine = vec3(0).toVar();
      const spill = vec3(0).toVar();
      // The tube nearest, and those either side of it, whose light is on the wall here too.
      for (const step of [-1, 0, 1]) {
        const i = floor(n).add(step);
        const tube = tubes.element(int(clamp(i, 0, TUBES - 1)));
        const there = select(i.greaterThanEqual(0).and(i.lessThan(TUBES)), float(1), float(0));
        const u = p.x.sub(i.add(0.5).mul(gap).sub(HALL.basin)).toVar();
        const head = mix(TUBE.low, TUBE.high, tube.w);
        const up = smoothstep(w.add(0.06).negate(), w.add(0.06), p.y.sub(TUBE.low)).mul(smoothstep(w.add(0.06).negate(), w.add(0.06), head.sub(p.y)));
        const cover = smoothBox(u, float(TUBE_HALF), w).mul(min(float(TUBE_HALF * 2).div(w.mul(2)), 1).max(0.0));
        shine.addAssign(tube.rgb.mul(cover).mul(up).mul(there));
        const beyond = max(max(p.y.sub(head), float(TUBE.low).sub(p.y)), 0);
        spill.addAssign(tube.rgb.mul(there).div(u.mul(u).add(beyond.mul(beyond)).add(0.09)).mul(0.035));
      }
      return tiled.mul(light.div(Math.PI).add(spill)).add(shine);
    },
    nearWall(p, w) {
      const light = lightOn.end(p.x, p.y, float(1)).rgb;
      const matt = glaze.mul(light).div(Math.PI);
      const n = clamp(floor(p.x.div(NEAR_WINDOW.step).add(NEAR_WINDOWS / 2)), 0, NEAR_WINDOWS - 1).toVar();
      const u = p.x.sub(n.sub((NEAR_WINDOWS - 1) / 2).mul(NEAR_WINDOW.step));
      const v = p.y.sub((NEAR_WINDOW.low + NEAR_WINDOW.high) / 2);
      const inside = smoothBox(u, float(NEAR_WINDOW.half), w).mul(smoothBox(v, float((NEAR_WINDOW.high - NEAR_WINDOW.low) / 2), w));
      const bars = joints(vec2(u.add(NEAR_WINDOW.half), v), vec2(NEAR_WINDOW.half * 2 / 3, 1.2), w.max(0.03));
      return mix(matt, nears.element(int(n)).mul(mix(1, 0.1, bars)), inside);
    },
    // The deck's colour, before any light: tiles, and pale stone round the basin's edge.
    deckTone(p, w) {
      const at = p.xz;
      const off = max(max(abs(p.x).sub(HALL.basin), p.z.sub(HALL.front)), float(HALL.back).sub(p.z));
      const stone = smoothstep(0.9, float(0.9).add(w), off).oneMinus();
      const tile = mix(slate.mul(mottle(at, vec2(DECK_TILE)).mul(0.5).add(1)), vec3(0.03), joints(at, vec2(DECK_TILE), w).mul(0.8));
      return mix(tile, white.mul(0.72).mul(joints(at, vec2(1.8), w).mul(-0.6).add(1)), stone);
    },
    deck(p, w) {
      const s = abs(p.x).sub(HALL.basin).div(HALL.aisle - HALL.basin);
      return paint.deckTone(p, w).mul(lightOn.side(p.x, 'deck', clamp(s, 0, 1), p.z).rgb).div(Math.PI);
    },
  };

  // What the bare hall shows from the point `o` along the direction `d`, to a ray `spread`
  // wide a unit on. A ray that comes down in the basin meets water, and shows the hall as
  // far above it instead.
  const roomAlong = Fn(([o, along, spread]) => {
    const H = HALL;
    const d = select(abs(along).lessThan(vec3(1e-5)), vec3(1e-5), along).toVar();
    const seen = vec3(0).toVar();
    const side = sign(d.x).toVar();
    // The end wall or the deck, whichever comes first.
    const end = select(d.z.lessThan(0), float(H.far), float(H.near)).sub(o.z).div(d.z).toVar();
    const floorAt = select(d.y.lessThan(0), float(H.deck).sub(o.y).div(d.y), float(FAR)).max(0).toVar();
    const t = min(end, floorAt).toVar();
    // Which part it is: 0 an end wall, 1 the deck, 2 the vault, 3 a beam, 4 a pier's front,
    // 5 a pier's side, 6 the aisle's wall, 7 the aisle's ceiling.
    const part = select(floorAt.lessThan(end), float(1), float(0)).toVar();
    // Past the arcade, if it gets that far.
    const arcade = side.mul(H.pier[0]).sub(o.x).div(d.x).max(0).toVar();
    // The vault, a stretched half round: where the ray leaves it.
    const q = vec2(o.x.div(H.pier[0]), o.y.sub(H.spring).div(H.rise)).toVar();
    const r = vec2(d.x.div(H.pier[0]), d.y.div(H.rise)).toVar();
    const rr = dot(r, r);
    const qr = dot(q, r);
    const up = qr.negate().add(sqrt(max(qr.mul(qr).sub(rr.mul(dot(q, q).sub(1))), 0))).div(rr).toVar();
    const high = o.y.add(d.y.mul(up)).greaterThan(H.spring).toVar();
    If(high.and(up.lessThan(t)), () => {
      t.assign(up);
      part.assign(2);
    }).ElseIf(arcade.lessThan(t), () => {
      const p = o.add(d.mul(arcade)).toVar();
      const z = p.z.div(H.bay).toVar();
      const inBay = z.sub(floor(z)).sub(0.5).mul(H.bay).toVar();
      If(p.y.greaterThan(H.lintel), () => {
        t.assign(arcade);
        part.assign(3);
      }).ElseIf(abs(inBay).lessThan(H.pierHalf), () => {
        t.assign(arcade);
        part.assign(4);
      }).Else(() => {
        // Into the aisle, unless a pier's side is in the way.
        const wall = side.mul(H.aisle).sub(o.x).div(d.x).toVar();
        const over = select(d.y.greaterThan(0), float(H.lintel).sub(o.y).div(d.y), float(FAR)).toVar();
        const through = side.mul(H.pier[1]).sub(o.x).div(d.x).toVar();
        const to = sign(d.z).mul(-H.pierHalf).sub(inBay).toVar();
        const face = arcade.add(select(to.mul(d.z).greaterThan(0), to, to.add(sign(d.z).mul(H.bay))).div(d.z)).toVar();
        If(face.lessThan(through).and(face.lessThan(t)), () => {
          t.assign(face);
          part.assign(5);
        }).Else(() => {
          If(wall.lessThan(t), () => {
            t.assign(wall);
            part.assign(6);
          });
          If(over.lessThan(t), () => {
            t.assign(over);
            part.assign(7);
          });
        });
      });
    });
    const p = o.add(d.mul(t)).toVar();
    const w = spread.mul(t).add(0.004).toVar();
    If(part.lessThan(0.5), () => {
      If(d.z.lessThan(0), () => { seen.assign(paint.farWall(p, w)); }).Else(() => { seen.assign(paint.nearWall(p, w)); });
    }).ElseIf(part.lessThan(1.5), () => {
      seen.assign(paint.deck(p, w));
    }).ElseIf(part.lessThan(2.5), () => {
      seen.assign(paint.vault(p, w));
    }).ElseIf(part.lessThan(3.5), () => {
      seen.assign(paint.beam(p, w));
    }).ElseIf(part.lessThan(5.5), () => {
      const z = p.z.div(H.bay);
      seen.assign(paint.pier(p, select(part.lessThan(4.5), z.sub(floor(z)).sub(0.5).mul(H.bay), abs(p.x).sub((H.pier[0] + H.pier[1]) / 2)), w));
    }).ElseIf(part.lessThan(6.5), () => {
      seen.assign(paint.wall(p, w));
    }).Else(() => {
      seen.assign(paint.ceiling(p));
    });
    return seen;
  }).setLayout(taking('hallAlong', 'vec3', { o: 'vec3', along: 'vec3', spread: 'float' }));

  // ---- light in the air ----------------------------------------------------------------

  // The light on something afloat at `p` that faces `n`: from the two places over the pool
  // where it is known on all six sides.
  const lightAt = Fn(([p, n]) => {
    const t = clamp(p.z.add(4).div(-36), 0, 1);
    const square = n.mul(n);
    const from = (first) => probes.element(select(n.x.greaterThan(0), int(first), int(first + 1))).mul(square.x)
      .add(probes.element(select(n.y.greaterThan(0), int(first + 2), int(first + 3))).mul(square.y))
      .add(probes.element(select(n.z.greaterThan(0), int(first + 4), int(first + 5))).mul(square.z));
    return mix(from(0), from(6), t);
  }).setLayout(taking('hallLightAt', 'vec3', { p: 'vec3', n: 'vec3' }));

  // What the hall shows along `d` from `p` to a ray too wide to make anything out: its light
  // from that side, gathered over half of all there is.
  const roomBlurred = (p, d) => lightAt(p, d).div(Math.PI);

  // The hall's air between the eye at `eye` and the point `p`: what is seen through it
  // `colour`, and the glow of the lamps in it, brighter where the line of sight passes near them.
  const throughAir = Fn(([colour, eye, p]) => {
    const to = p.sub(eye).toVar();
    const reach = to.length().toVar();
    const d = to.div(reach).toVar();
    const glow = vec3(0).toVar();
    Loop({ start: int(0), end: int(TUBE_LAMPS), type: 'int', condition: '<', name: 'lamp' }, ({ lamp }) => {
      // Each lamp as a point as high on the wall as the line of sight passes it.
      const x = float(lamp).add(0.5).div(TUBE_LAMPS).sub(0.5).mul(HALL.basin * 2);
      const passing = clamp(eye.y.add(d.y.mul(float(HALL.far).sub(eye.z).div(min(d.z, -0.05)))), TUBE.low, TUBE.low + 7);
      const at = vec3(x, passing, HALL.far + 0.5).sub(eye).toVar();
      const nearest = dot(at, d).toVar();
      const off = max(at.sub(d.mul(nearest)).length(), 0.35).toVar();
      glow.addAssign(glows.element(lamp).mul(atan(reach.sub(nearest).div(off)).add(atan(nearest.div(off)))).div(off));
    });
    return colour.mul(exp(reach.mul(-HAZE_TAKES))).add(glow.mul(HAZE * 26));
  }).setLayout(taking('throughHallAir', 'vec3', { colour: 'vec3', eye: 'vec3', p: 'vec3' }));

  // ---- the liquid, and rays through it all ---------------------------------------------

  // The colour of the liquid at `level`, up the palette's stops as the ridge's rows are.
  const { stops } = shared;
  const ramp = (level) => {
    const t = clamp(level.div(0.6), 0, 1).mul(2).toVar();
    return mix(mix(stops[0], stops[1], clamp(t, 0, 1)), stops[2], clamp(t.sub(1), 0, 1));
  };
  // How polished metal answers head on in the colour `tint`.
  const polish = (tint) => mix(tint, vec3(1), 0.4).mul(0.88);
  const fresnel = (head, ndv) => head.add(vec3(1).sub(head).mul(float(1).sub(clamp(ndv, 0, 1)).pow(5)));
  // How the liquid leans at `p` where it stands still: its swell, more with the bass.
  const swell = (p, strength) => {
    const lean = swellAt(p.xz, shared.time).mul(shared.signals.bass.mul(0.7).add(0.5)).mul(strength);
    return vec3(lean.x, 0, lean.y);
  };
  const inBasin = (p) => abs(p.x).lessThan(HALL.basin).and(p.z.lessThan(HALL.front)).and(p.z.greaterThan(HALL.back));
  // The water's own glow at `level`, over the point `p`.
  const lumen = (p, level) => {
    const tint = ramp(level);
    const lamps = under.mul(0.5).add(lightOn.pool(p.x, p.z).rgb.mul(0.1));
    return tint.mul(lamps).mul(mix(0.25, 1.1, smoothstep(0, 0.5, level)));
  };

  // The starting blocks: white stone with a dark top, lit by the hall.
  rays.listBoxes(Array.from({ length: BLOCKS.count }, (_, i) => ({ at: blockAt(i), half: BLOCKS.half })));
  const stone = (p, n) => mix(white, slate, smoothstep(0.5, 0.6, n.y)).mul(lightAt(p, n)).div(Math.PI);

  // What is seen from `from` along `way`, to a ray `wide` across a unit on: the ridge, the
  // balls and the level liquid, each mirroring the rest in its turn, and the room behind.
  // `counts` is how much of it the surface it is for will show, 0 to 1: a ray that counts
  // for little is not followed as far.
  const glimpse = Fn(([from, way, wide, counts]) => {
    const o = vec3(from).toVar();
    const d = vec3(way).toVar();
    const spread = float(wide).toVar();
    const seen = vec3(0).toVar();
    // Already too wide to make things out, off a mirror that bends sharply within a pixel.
    const first = smoothstep(BLURS[0], BLURS[1], spread).toVar();
    If(first.greaterThan(0), () => { seen.assign(roomBlurred(o, d).mul(first)); });
    const left = vec3(first.oneMinus()).toVar();
    // How far the ray has come.
    const gone = float(0).toVar();
    Loop({ start: int(0), end: int(BOUNCES + 1), type: 'int', condition: '<', name: 'bounce' }, ({ bounce }) => {
      const ball = rays.meetBalls(o, d).toVar();
      const level = select(d.y.lessThan(-1e-4), o.y.negate().div(d.y), float(NOWHERE)).toVar();
      const pool = o.add(d.mul(level)).toVar();
      const ridge = float(NOWHERE).toVar();
      const block = rays.meetBoxes(o, d).toVar();
      const ends = bounce.greaterThanEqual(int(BOUNCES)).toVar();
      If(ends.not(), () => { ridge.assign(rays.march(o, d, min(ball.x, level.add(0.2)))); });
      const n = vec3(0, 1, 0).toVar();
      const answer = vec3(1).toVar();
      const p = vec3(0).toVar();
      const height = float(0).toVar();
      const kind = float(0).toVar();
      If(block.w.lessThan(min(min(ball.x, ridge), level)), () => {
        seen.addAssign(left.mul(stone(o.add(d.mul(block.w)), block.xyz)));
        Break();
      });
      If(ridge.lessThan(NOWHERE), () => {
        kind.assign(1);
        p.assign(o.add(d.mul(ridge)));
        const s = rays.surfaceAt(p).toVar();
        n.assign(normalize(vec3(s.y.negate(), 1, s.z.negate())));
        height.assign(s.w);
      }).ElseIf(ball.x.lessThan(level).and(ends.not()), () => {
        kind.assign(2);
        p.assign(o.add(d.mul(ball.x)));
        n.assign(normalize(p.sub(rays.places.element(int(ball.y)).xyz)));
      }).ElseIf(level.lessThan(NOWHERE).and(inBasin(pool)), () => {
        kind.assign(1);
        p.assign(pool);
        n.assign(normalize(vec3(0, 1, 0).add(swell(p, 0.02))));
      });
      If(kind.lessThan(0.5), () => {
        seen.addAssign(left.mul(roomAlong(o, d, spread)));
        Break();
      });
      const ndv = dot(n, d).negate().max(0.0).toVar();
      gone.addAssign(length(p.sub(o)));
      If(kind.lessThan(1.5), () => {
        answer.assign(fresnel(mix(vec3(0.02), polish(ramp(height)), metallic), ndv));
        seen.addAssign(left.mul(lumen(p, height)).mul(metallic.oneMinus()));
      }).Else(() => {
        const paint = rays.paints.element(int(ball.y)).toVar();
        const matt = paint.rgb.mul(lightAt(p, n)).mul(rays.openAt(p)).div(Math.PI);
        seen.addAssign(left.mul(matt).mul(paint.w.oneMinus()));
        answer.assign(fresnel(mix(vec3(0.04), paint.rgb, paint.w), ndv));
      });
      left.mulAssign(answer);
      // A ray off a bent mirror opens out, by how far the mirror turns over the width of it.
      const wideHere = spread.mul(gone).toVar();
      const bend = select(kind.greaterThan(1.5), float(1).div(rays.places.element(int(ball.y.max(0))).w.max(0.1)), select(ridge.lessThan(NOWHERE), float(RIDGE_BEND), float(0.05)));
      spread.addAssign(wideHere.mul(bend).mul(2));
      // The wider it is the more it shows of the hall's light all together, and the less of
      // any one thing in it: the streaks a curved mirror would break fine detail into.
      const blurred = smoothstep(BLURS[0], BLURS[1], spread).toVar();
      // And what is left too faint to follow is that light and nothing else.
      const faint = max(left.x, max(left.y, left.z)).mul(blurred.oneMinus()).mul(counts).lessThan(FAINT).toVar();
      If(faint, () => { blurred.assign(1); });
      If(blurred.greaterThan(0), () => { seen.addAssign(left.mul(blurred).mul(roomBlurred(p, reflect(d, n)))); });
      If(faint, () => { Break(); });
      left.mulAssign(blurred.oneMinus());
      d.assign(normalize(reflect(d, n)));
      o.assign(p.add(n.mul(0.03)));

      // The last of it goes to the room, up from the water.
      If(bounce.equal(int(BOUNCES - 1)), () => { d.y.assign(abs(d.y)); });
    });
    return seen;
  }).setLayout(taking('glimpseOfHall', 'vec3', { start: 'vec3', way: 'vec3', wide: 'float', counts: 'float' }));

  function dispose() {
    rays.dispose();
    map.dispose();
  }

  return { rays, lightUp, paint, stone, lightOn, roomAlong, glimpse, lightAt, throughAir, metallic, ramp, polish, fresnel, swell, lumen, under, cove, net, dispose };
}

// The hall is kept for as long as the page is open: things in the scene outlive a change
// of look, and read it whichever look is on. `s` is any part of a look's shared context.
let hall = null;
export const hallOf = (s) => {
  hall ??= createHall(s);
  return hall;
};
