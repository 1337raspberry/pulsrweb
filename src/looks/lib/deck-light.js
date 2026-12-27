// The light in the minidisc deck (see scene/minidisc.js): its display, drawn once a frame into
// a picture of its own that everything else is lit by and mirrors, the lamp over the tray, the
// laser, and how each kind of surface answers them. The picture has its smaller copies
// (mipmaps), which are what it looks like out of focus: a rough metal, a lens focused nearer
// and the light falling on the plate all read it that way.
import { CanvasTexture, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, MeshBasicNodeMaterial, NoColorSpace, QuadMesh, RGBAFormat, RenderTarget, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Fn, If, Loop, abs, attribute, clamp, cross, dot, exp, float, floor, fract, fwidth, int, length, log2, max, min, mix, modelWorldMatrix, normalize, positionGeometry, reflect, select, smoothstep, sqrt, texture, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl';
import { BARS, FIGURES, GLASS, MAP, PITCH, STRIP, heightsOf, softened, spectral } from './deck-works.js';
import { BOARDS, LEVEL, SIDE } from './deck-parts.js';
import { onFilm } from './hall.js';
import { mx_noise_float } from './noise.js';
import { taking } from './ridge-rays.js';

export { onFilm };

// The display's picture, in pixels.
const PICTURE = [768, 204];
// How bright a lit segment is, an unlit one, and the glass between them.
const LIT = 7;
const UNLIT = 0.035;
// How much of what the display gives off reaches the parts, by eye.
const LAMP_GIVES = 0.62;
const DARK = 0.006;
// The colour a display of this kind glows in, whatever the palette: zinc oxide in a vacuum
// gives off blue-green. The palette's lowest colour is mixed into it by this much.
const PHOSPHOR = [0.1, 1, 0.72];
const DYED = 0.6;
// What the laser shines: a red diode.
export const LASER = [1, 0.045, 0.02];
// The lamp over the tray, by night, at rest.
const LAMP_REST = 1.5;
// The small cool lamp to the right of the mechanism, as beside a camera close to a thing: where
// it stands, how much it gives a matt surface and how bright a metal shows it.
const SIDELAMP = { at: [21, 13, 9], gives: 0.66, shows: 0.6 };
// It falls in a pool about the drive: the pool's middle in x and z, and how wide it is.
const POOL = { at: [10.5, 2], wide: 11 };
// How wide a metal spreads a lamp along its scratches and across them, at the least: the
// lamp's own size is in it.
const ALONG = 0.075;
const ACROSS = 0.36;
// A second long lamp, thin and far off, that only the disc's grooves show: they break it into
// colours across the front, where the disc is bare. This is how far it is towards the back, as
// a share of the way to it. Any wider and its colours would run together into white. It goes by the sound, as the lamp
// over the tray does, but more so.
const FRONTBAR = 0.52;
// By day the light is a tall window to the left, this bright, and a pale room.
const WINDOW = 5;
// The grating: the orders of colour that are summed and how much of the light goes to each,
// and the wavelengths, in nanometres.
const ORDERS = [[1, 1], [-1, 1], [2, 0.45], [-2, 0.45]];
const WAVES = [420, 460, 500, 540, 580, 620, 665];
// How blurred the display is as the grooves break it up, as one of its picture's smaller
// copies: enough that one wavelength's display runs into the next one's.
const RAINBOW_BLUR = 4.2;
// How far a surface looks towards the display for what stands in its light: how many looks,
// the first and how much further each is than the last, and how soft the shade is.
const SHADE_LOOKS = 9;
const SHADE_FIRST = 0.16;
const SHADE_GROWS = 1.52;
const SHADE_SOFT = 4.5;

// The words on the display, and those printed on the boards. Drawn as the page's own
// lettering, one kind of thing to a channel: red what is always lit, green what is lit by a
// beat, blue what is lit when it is loud.
function legends() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1024, 270];
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / GLASS.wide;
  const word = (text, x, y, size, colour, weight = 700) => {
    g.fillStyle = colour;
    g.font = `${weight} ${size * scale}px "Helvetica Neue", Arial, sans-serif`;
    g.fillText(text, x * scale, canvas.height - y * scale);
  };
  word('TRACK', 1.3, 4.85, 0.55, '#f00');
  word('ELAPSED', 18.95, 4.0, 0.55, '#f00');
  word('BEAT', 18.95, 5.2, 0.6, '#0f0');
  word('LOUD', 21.6, 5.2, 0.6, '#00f');
  word('L O W', 6.75, 0.35, 0.42, '#f00');
  word('H I G H', 16.5, 0.35, 0.42, '#f00');
  g.strokeStyle = '#600';
  g.lineWidth = 0.06 * scale;
  g.strokeRect(6.35 * scale, canvas.height - 5.95 * scale, 12.0 * scale, 5.8 * scale);
  const drawn = new CanvasTexture(canvas);
  drawn.colorSpace = NoColorSpace;
  return drawn;
}

// The boards' print: red the copper tracks under the lacquer, green the white lettering, blue
// the bare tinned pads. `AREAS` is where each board is on it, in pixels from the top left: x, y
// and the width; its height follows, so that nothing is stretched.
const PRINT = [2048, 1536];
const AREAS = [[BOARDS.main, 0, 0, 1020], [BOARDS.rear, 0, 1290, 2048], [BOARDS.side, 1060, 0, 900]];
function boardPrint(random) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = PRINT;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, ...PRINT);
  g.globalCompositeOperation = 'lighter';
  for (const [board, left, top, w] of AREAS) {
    const [[x0, x1], [z0, z1]] = board;
    const unit = w / (x1 - x0);
    const h = (z1 - z0) * unit;
    const px = (x) => (x - x0) * unit + left;
    const pz = (z) => (z - z0) * unit + top;
    g.save();
    g.beginPath();
    g.rect(left, top, w, h);
    g.clip();
    // Tracks in bundles, turning by eighths, each ending in a via.
    for (let bundle = 0; bundle < (board === BOARDS.side ? 9 : 30); bundle++) {
      let x = x0 + random() * (x1 - x0);
      let z = z0 + random() * (z1 - z0);
      const lines = 2 + Math.floor(random() * 6);
      let turn = Math.floor(random() * 4) * 2;
      const points = [[x, z, turn]];
      for (let leg = 0; leg < 4; leg++) {
        const far = 0.8 + random() * 3.2;
        x += Math.cos((turn * Math.PI) / 4) * far;
        z += Math.sin((turn * Math.PI) / 4) * far;
        turn += random() < 0.5 ? 1 : -1;
        points.push([x, z, turn]);
      }
      for (let i = 0; i < lines; i++) {
        const off = i * 0.13;
        g.strokeStyle = '#600';
        g.lineWidth = 0.055 * unit;
        g.lineJoin = 'round';
        g.beginPath();
        points.forEach(([u, v], n) => g[n ? 'lineTo' : 'moveTo'](px(u + off), pz(v + off * (n % 2 ? 1 : -1))));
        g.stroke();
        for (const [u, v, n] of [[...points[0].slice(0, 2), 0], [...points[4].slice(0, 2), 4]]) {
          g.fillStyle = '#00f';
          g.beginPath();
          g.arc(px(u + off), pz(v + off * (n % 2 ? 1 : -1)), 0.075 * unit, 0, 7);
          g.fill();
        }
      }
    }
    for (let i = 0; i < (board === BOARDS.side ? 24 : 90); i++) {
      g.fillStyle = '#00f';
      g.beginPath();
      g.arc(px(x0 + random() * (x1 - x0)), pz(z0 + random() * (z1 - z0)), 0.06 * unit, 0, 7);
      g.fill();
    }
    g.fillStyle = '#0f0';
    const word = (text, x, z, size) => {
      g.font = `600 ${size * unit}px "Helvetica Neue", Arial, sans-serif`;
      g.fillText(text, px(x), pz(z));
    };
    if (board === BOARDS.main) {
      word('DO NOT LOOK INTO THIS', -12.2, 6.9, 0.5);
      word('TP7  PROBABLY GROUND', -12.4, 1.2, 0.34);
      word('IC4', -6.3, -0.6, 0.4);
      word('THE BIG ONE', -10.1, -5.0, 0.36);
      word('IC9', -7.9, 5.1, 0.36);
      word('R47 LOAD BEARING', -7.6, 7.6, 0.32);
      word('MD-64  REV. 3 (FINAL) (2)', -12.3, 8.4, 0.4);
    } else if (board === BOARDS.side) {
      word('M2  SULKS WHEN COLD', 13.5, -5.5, 0.3);
      word('L7', 17.4, -8.0, 0.34);
      word('MORE', 14.55, -4.75, 0.26);
      word('LESS', 14.55, -4.4, 0.26);
      word('J3  EVERYTHING ELSE', 14.8, -3.62, 0.26);
      word('C5', 14.6, -7.6, 0.3);
      word('IC12', 15.9, -6.1, 0.28);
    } else {
      word('IC21', 7.4, -12.4, 0.42);
      word('GLASS THIS SIDE UP', -3.2, -12.15, 0.4);
      word('L1  HUMS', 14.6, -12.2, 0.4);
      word('C18', -9.4, -12.2, 0.38);
    }
    g.strokeStyle = '#0f0';
    g.lineWidth = 0.05 * unit;
    for (let i = 0; i < (board === BOARDS.side ? 5 : 26); i++) g.strokeRect(px(x0 + random() * (x1 - x0)), pz(z0 + random() * (z1 - z0)), 0.55 * unit, 0.34 * unit);
    g.restore();
  }
  const drawn = new CanvasTexture(canvas);
  drawn.colorSpace = NoColorSpace;
  drawn.anisotropy = 8;
  return drawn;
}

const pure = (c) => c.div(max(c.r, max(c.g, c.b)).max(1e-3));
const luma = (c) => dot(c, vec3(0.3, 0.55, 0.15));

// The deck's light for one look, with `still` the parts that never move, whose shade on one
// another is worked out here once.
export function createDeckLight(s, { still, random }) {
  const { stops, background, camera } = s;
  const day = s.light.value > 0.5;
  const made = [];
  const keep = (thing) => {
    made.push(thing);
    return thing;
  };

  // ---- the display -------------------------------------------------------------------------

  const bars = uniformArray(Array.from({ length: BARS.count }, () => new Vector2()), 'vec2');
  const shows = uniformArray(Array.from({ length: FIGURES.length }, () => 0), 'float');
  const beat = uniform(0);
  const loud = uniform(0);
  const lamp = uniform(LAMP_REST);
  const laser = uniform(1);
  // Where the laser's point is on the disc.
  const spot = uniform(new Vector3(6, 0, 1));
  const words = keep(legends());
  const glow = mix(vec3(...PHOSPHOR), pure(stops[0]), DYED);
  const box = (p, half, soft) => {
    const q = abs(p).sub(half);
    return smoothstep(soft.negate(), soft, max(q.x, q.y)).oneMinus();
  };
  const paintGlass = Fn(() => {
    const p = uv().mul(vec2(GLASS.wide, GLASS.high)).toVar();
    const soft = float(GLASS.wide / PICTURE[0] * 0.8);
    const lit = float(0).toVar();
    const there = float(0).toVar();
    // The bars: which one this is in, and which of its segments.
    const b = p.x.sub(BARS.left).div(BARS.step).toVar();
    const r = p.y.sub(BARS.low).div(BARS.rise).toVar();
    If(b.greaterThanEqual(0).and(b.lessThan(BARS.count)).and(r.greaterThanEqual(0)).and(r.lessThan(BARS.rows)), () => {
      const now = bars.element(int(floor(b))).toVar();
      const row = floor(r).toVar();
      const cell = vec2(fract(b).sub(0.5).mul(BARS.step), fract(r).sub(0.5).mul(BARS.rise));
      const shape = box(cell, vec2(BARS.wide / 2, BARS.tall / 2), soft).toVar();
      const height = now.x.mul(BARS.rows);
      const peak = floor(now.y.mul(BARS.rows).sub(0.01));
      there.assign(shape);
      const holds = select(row.equal(peak).and(now.y.greaterThan(0.02)), float(1), float(0));
      lit.assign(shape.mul(max(clamp(height.sub(row), 0, 1), holds)));
    });
    // The figures, leaning a little, as such figures do.
    FIGURES.forEach(({ x, y, wide, high }, i) => {
      const q = vec2(p.x.sub(x).sub(p.y.sub(y).mul(0.12)), p.y.sub(y)).toVar();
      If(q.x.greaterThan(-0.1).and(q.x.lessThan(wide + 0.1)).and(q.y.greaterThan(-0.1)).and(q.y.lessThan(high + 0.1)), () => {
        const t = 0.13 * (high / 2.4) + 0.03;
        const across = [wide / 2, wide / 2 - t * 0.9];
        const segments = [
          [wide / 2, high - t / 2, 0], [wide - t / 2, high * 0.75, 1], [wide - t / 2, high * 0.25, 1], [wide / 2, t / 2, 0],
          [t / 2, high * 0.25, 1], [t / 2, high * 0.75, 1], [wide / 2, high / 2, 0],
        ];
        const bits = shows.element(int(i));
        segments.forEach(([sx, sy, upright], n) => {
          const shape = box(q.sub(vec2(sx, sy)), upright ? vec2(t / 2, high / 4 - t * 0.62) : vec2(across[1], t / 2), soft);
          const on = floor(bits.div(2 ** n)).mod(2);
          there.assign(max(there, shape));
          lit.assign(max(lit, shape.mul(on)));
        });
      });
    });
    // The colon between minutes and seconds.
    for (const y of [2.1, 2.9]) lit.assign(max(lit, box(p.sub(vec2(21.75, y)), vec2(0.09, 0.09), soft)));
    const word = texture(words, uv()).rgb;
    lit.assign(max(lit, word.r.mul(0.42)));
    lit.assign(max(lit, word.g.mul(beat.mul(0.95).add(0.05))));
    there.assign(max(there, max(word.r, word.g)));
    if (day) {
      // By day it is dark ink on a pale grey-green glass, lit by the room.
      const paper = vec3(0.36, 0.42, 0.33);
      const inked = mix(paper, vec3(0.035, 0.045, 0.05), lit.mul(0.94).add(there.mul(0.045)));
      return vec4(mix(inked, vec3(0.6, 0.05, 0.03), word.b.mul(loud)), 1);
    }
    // The fine wires that heat it, and the mesh before the segments.
    const wires = smoothstep(0.0, 0.02, abs(fract(p.y.div(1.1)).sub(0.5)).mul(1.1)).oneMinus().mul(0.03);
    const mesh = fract(p.mul(9)).sub(0.5).abs();
    const net = smoothstep(0.4, 0.5, max(mesh.x, mesh.y)).mul(-0.22).add(1);
    const light = glow.mul(lit.mul(LIT).add(there.mul(UNLIT))).mul(net).add(glow.mul(DARK)).add(vec3(1, 0.35, 0.1).mul(wires));
    return vec4(light.add(vec3(1, 0.12, 0.04).mul(word.b).mul(loud.mul(6).add(0.05))), 1);
  });
  const picture = keep(new RenderTarget(...PICTURE, { type: HalfFloatType, depthBuffer: false, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true }));
  const painting = keep(new MeshBasicNodeMaterial());
  painting.colorNode = paintGlass();
  const quad = new QuadMesh(painting);
  const lod = (wide) => clamp(log2(wide.mul(PICTURE[0] / GLASS.wide).max(1)), 0, 9);
  const glassAt = (at, wide) => texture(picture.texture, at).level(lod(wide)).rgb;

  const middle = vec3(...GLASS.at);
  const faces = vec3(0, Math.sin(GLASS.lean), Math.cos(GLASS.lean));
  const upward = vec3(0, Math.cos(GLASS.lean), -Math.sin(GLASS.lean));

  // What a ray from `o` along `d` that spreads by `parts` for each unit sees of the display.
  const glassAlong = Fn(([o, d, parts]) => {
    const down = dot(d, faces).toVar();
    const far = dot(middle.sub(o), faces).div(min(down, -1e-3)).toVar();
    const hit = o.add(d.mul(far)).sub(middle).toVar();
    const at = vec2(hit.x.div(GLASS.wide), dot(hit, upward).div(GLASS.high)).toVar();
    const wide = parts.mul(far).max(0.01).toVar();
    // The picture ends at the glass's edge, as softly as it is blurred.
    const edge = vec2(wide.div(GLASS.wide), wide.div(GLASS.high)).mul(0.6).add(0.002);
    const inside = smoothstep(edge.negate(), edge, vec2(0.5).sub(abs(at)));
    const seen = glassAt(clamp(at.add(0.5), 0.002, 0.998), wide).mul(inside.x).mul(inside.y);
    return select(down.lessThan(-1e-3).and(far.greaterThan(0)), seen, vec3(0));
  }).setLayout(taking('glassAlong', 'vec3', { o: 'vec3', d: 'vec3', parts: 'float' }));

  // ---- the lamp, and the room --------------------------------------------------------------

  const white = day ? vec3(1, 0.97, 0.92) : mix(vec3(0.86, 0.93, 1), pure(stops[1]), 0.12);
  // The room as something shiny shows it: next to nothing at night but the long lamp over
  // the tray and a little warmth from the front; by day a window, a white card and the dark
  // gap between them, which is what makes metal look like metal.
  const warm = pure(stops[2]);
  const stripAlong = Fn(([o, d, parts]) => {
    const over = float(STRIP.at[1]).sub(o.y).div(max(d.y, 1e-3)).toVar();
    const hit = o.xz.add(d.xz.mul(over)).sub(vec2(STRIP.at[0], STRIP.at[2])).toVar();
    const wide = parts.mul(over).add(0.03).toVar();
    const inside = smoothstep(wide.negate(), wide, vec2(...STRIP.half).sub(abs(hit)));
    return select(d.y.greaterThan(1e-3), inside.x.mul(inside.y).mul(min(float(STRIP.half[1]).div(wide), 1).mul(0.9).add(0.1)), float(0));
  }).setLayout(taking('stripAlong', 'float', { o: 'vec3', d: 'vec3', parts: 'float' }));
  const paneAlong = (d, parts) => smoothstep(float(0.86).sub(parts), float(0.9).add(parts), dot(d, normalize(vec3(-0.72, 0.6, 0.3))));
  const roomAlong = Fn(([o, d, parts]) => {
    if (day) {
      const pale = mix(background.mul(0.75), vec3(0.95), smoothstep(-0.2, 0.7, d.y));
      const gap = smoothstep(0.02, 0.2, d.y).mul(smoothstep(0.3, 0.5, d.y).oneMinus()).mul(0.55);
      return pale.mul(gap.oneMinus()).add(white.mul(paneAlong(d, parts)).mul(WINDOW));
    }
    const strip = stripAlong(o, d, parts);
    const dim = mix(background.mul(0.05), background.mul(0.22).add(0.004), smoothstep(-0.1, 0.9, d.y));
    const ember = max(dot(d, normalize(vec3(0.72, 0.42, 0.55))), 0).pow(14).mul(0.34);
    return dim.add(white.mul(strip).mul(lamp).mul(4.2)).add(warm.mul(ember));
  }).setLayout(taking('roomAlong', 'vec3', { o: 'vec3', d: 'vec3', parts: 'float' }));

  const seenAlong = (o, d, parts) => glassAlong(o, d, parts).mul(day ? 0.9 : 1).add(roomAlong(o, d, parts));

  // ---- what falls on a surface ---------------------------------------------------------------

  // The heights of what never moves, and those heights averaged over two reaches.
  const floor0 = heightsOf(still.attributes.position.array, LEVEL.floor, 1.4);
  const near = softened(floor0, 4);
  const wideOf = softened(floor0, 14);
  const texels = new Uint16Array(MAP.size * MAP.size * 4);
  for (let i = 0; i < floor0.length; i++) {
    texels[i * 4] = DataUtils.toHalfFloat(floor0[i]);
    texels[i * 4 + 1] = DataUtils.toHalfFloat(near[i]);
    texels[i * 4 + 2] = DataUtils.toHalfFloat(wideOf[i]);
    texels[i * 4 + 3] = DataUtils.toHalfFloat(1);
  }
  const heights = keep(new DataTexture(texels, MAP.size, MAP.size, RGBAFormat, HalfFloatType));
  heights.magFilter = LinearFilter;
  heights.minFilter = LinearFilter;
  heights.needsUpdate = true;
  const over = (at) => texture(heights, at.sub(vec2(...MAP.from)).div(MAP.across), 0);

  // How much of the light from the world point `lampAt` gets past the parts to `p`.
  const pastParts = Fn(([p, lampAt]) => {
    const way = lampAt.sub(p).toVar();
    const flat = length(way.xz).max(1e-3).toVar();
    const d = way.div(flat).toVar();
    const left = float(1).toVar();
    const t = float(SHADE_FIRST).toVar();
    Loop({ start: int(0), end: int(SHADE_LOOKS), type: 'int', condition: '<', name: 'look' }, () => {
      const q = p.add(d.mul(t)).toVar();
      const clear = q.y.sub(over(q.xz).x);
      left.assign(min(left, clamp(clear.mul(SHADE_SOFT).div(t.add(0.25)).add(1), 0, 1)));
      t.mulAssign(SHADE_GROWS);
    });
    return left.mul(left);
  }).setLayout(taking('pastParts', 'float', { p: 'vec3', lampAt: 'vec3' }));
  // How open the place is to the light from all round.
  const openAt = (p) => {
    const h = over(p.xz);
    const a = clamp(h.y.sub(p.y).add(0.02).div(0.55), 0, 1);
    const b = clamp(h.z.sub(p.y).div(1.6), 0, 1);
    return a.mul(0.6).oneMinus().mul(b.mul(0.7).oneMinus());
  };

  // The display's light where it stands as a lamp: four lamps side by side, each its share of
  // the glass as bright as that part of it is lit.
  const lamps = uniform(new Vector4());
  const fromGlass = (p, n, wrap = 0) => {
    if (day) return vec3(0);
    let sum = float(0);
    [lamps.x, lamps.y, lamps.z, lamps.w].forEach((lit, i) => {
      const at = vec3(GLASS.at[0] + ((i + 0.5) / 4 - 0.5) * GLASS.wide, GLASS.at[1] - 0.6, GLASS.at[2]);
      const way = at.sub(p);
      const square = dot(way, way);
      const d = way.div(sqrt(square));
      const given = max(dot(n, d).add(wrap), 0).div(1 + wrap).mul(max(dot(d, faces).negate(), 0));
      sum = sum.add(lit.mul(given).div(square.add(6)));
    });
    return glow.mul(sum);
  };
  // Sets them from the bars' `levels`, 0 to 1 each: how much of its share of the glass is lit.
  // The first and the last stand behind the figures, which are lit much the same all the time.
  const FIGURED = 0.13;
  const BARRED = (BARS.rows * BARS.tall * BARS.wide) / (BARS.step * GLASS.high);
  const light = (levels) => {
    const share = [FIGURED, 0.02, 0.02, FIGURED];
    levels.forEach((level, i) => {
      const x = BARS.left + (i + 0.5) * BARS.step;
      const which = Math.min(Math.floor((x / GLASS.wide) * 4), 3);
      share[which] += (level * BARRED * BARS.step) / (GLASS.wide / 4);
    });
    lamps.value.fromArray(share).multiplyScalar(LIT * (GLASS.wide / 4) * GLASS.high * LAMP_GIVES);
  };
  const key = normalize(vec3(-0.7, 0.52, 0.34));
  // By day `past` is how much of the window's own light gets there.
  const fromRoom = (p, n, past = float(1)) => {
    if (day) return white.mul(max(dot(n, key), 0).mul(0.95)).mul(past).add(vec3(0.94, 0.97, 1).mul(n.y.mul(0.16).add(0.36)));
    const way = vec3(...STRIP.at).sub(p);
    const d = normalize(way);
    return white.mul(lamp).mul(max(dot(n, d), 0)).mul(0.17).add(background.mul(n.y.mul(0.2).add(0.35))).add(warm.mul(max(dot(n, normalize(vec3(0.72, 0.42, 0.55))), 0)).mul(0.03));
  };
  // The laser's own point, which lights what is near it from under the disc.
  const fromLaser = (p, n) => {
    const way = spot.sub(vec3(0, 0.55, 0)).sub(p);
    const square = dot(way, way);
    // A point as small as this lights only what is close to it.
    return vec3(...LASER).mul(laser).mul(max(dot(n, way.div(sqrt(square.add(1e-3)))).mul(0.7).add(0.3), 0)).div(square.mul(square).mul(0.45).add(square).add(0.35)).mul(day ? 0.9 : 1.9);
  };

  // How much a surface mirrors, `head` being what it does seen head on.
  const mirrors = (head, facing) => head.add(vec3(1).sub(head).mul(float(1).sub(clamp(facing, 0, 1)).pow(5)));

  // ---- the parts -------------------------------------------------------------------------------

  const print = keep(boardPrint(random));
  const printAt = (p) => {
    const [main, rear, side] = AREAS.map(([[[x0, x1], [z0]], left, top, w]) => {
      const unit = w / (x1 - x0);
      return vec2(p.x.sub(x0).mul(unit).add(left).div(PRINT[0]), p.z.sub(z0).mul(unit).add(top).div(PRINT[1]).oneMinus());
    });
    const at = select(p.x.greaterThan(BOARDS.side[0][0] - 0.1).and(p.y.lessThan(SIDE + 0.1)), side,
      select(p.z.lessThan(BOARDS.rear[1][1] + 0.1).and(p.y.greaterThan(-2.4)), rear, main));
    return texture(print, at).level(0.4);
  };

  // How a lamp towards `l` shows in a metal scratched along `t`, all three of length 1: spread
  // by `a` along the scratches and by `b` across them, as fine grooves throw it in a fan.
  const glint = Fn(([n, v, l, t, a, b]) => {
    const h = normalize(l.add(v)).toVar();
    const nh = dot(n, h).max(0.02).toVar();
    const lie = normalize(t.sub(n.mul(dot(n, t)))).toVar();
    const x = dot(h, lie).div(a);
    const y = dot(h, cross(n, lie)).div(b);
    const d = x.mul(x).add(y.mul(y)).add(nh.mul(nh)).toVar();
    return float(1).div(a.mul(b).mul(d).mul(d).mul(Math.PI)).mul(max(dot(n, l), 0)).min(40);
  }).setLayout(taking('glint', 'float', { n: 'vec3', v: 'vec3', l: 'vec3', t: 'vec3', a: 'float', b: 'float' }));

  // The one material of every solid part: `p` the point, `normal` the way it faces, `past(p)`
  // the colour of what the ridge lets through of the window's light, by day.
  const partAt = ({ p, normal, past }) => {
    const paint = attribute('paint', 'vec4').toVar();
    const finish = attribute('finish', 'vec4').toVar();
    const q = positionGeometry.toVar();
    const metal = paint.w;
    const base = paint.rgb.toVar();
    const toEye = normalize(camera.position.sub(p)).toVar();
    const n = normalize(normal).toVar();
    n.assign(normalize(n.add(toEye.mul(max(float(0.02).sub(dot(n, toEye)), 0)))));
    const rough = finish.x.toVar();
    const kind = finish.y;
    const wide = length(fwidth(q)).max(1e-4).toVar();
    // The way its scratches run, and how wide they throw a lamp's light across them.
    const run = vec3(1, 0, 0).toVar();
    const spread = rough.mul(rough).add(ALONG).toVar();
    const fan = spread.toVar();
    const turning = length(fwidth(n)).mul(0.6).toVar();
    // Brushed metal: long fine scratches, each leaning the surface a little across its length.
    // Too fine to see, they only roughen it.
    const fineness = smoothstep(0.006, 0.03, wide).oneMinus().toVar();
    If(kind.greaterThan(0.5).and(kind.lessThan(1.5)), () => {
      const scratch = mx_noise_float(vec2(q.x.mul(0.5), q.z.mul(26))).add(mx_noise_float(vec2(q.x.mul(1.3).add(7), q.z.mul(61))).mul(0.7)).toVar();
      n.assign(normalize(n.add(vec3(0, 0, scratch.mul(0.045).mul(fineness.mul(0.94).add(0.06))))));
      base.mulAssign(scratch.mul(0.1).mul(fineness.mul(0.8).add(0.2)).add(1));
      fan.assign(ACROSS);
    });
    If(kind.greaterThan(1.5).and(kind.lessThan(2.5)), () => {
      const out = q.xz.sub(finish.zw).toVar();
      const r = length(out).toVar();
      const groove = mx_noise_float(vec2(r.mul(24), 0.5)).add(mx_noise_float(vec2(r.mul(63), 3.5)).mul(0.6)).toVar();
      n.assign(normalize(n.add(vec3(out.x, 0, out.y).div(r.max(1e-3)).mul(groove).mul(fineness).mul(0.028))));
      base.mulAssign(groove.mul(0.06).mul(fineness).add(1));
      run.assign(vec3(out.y.negate(), 0, out.x).div(r.max(1e-3)));
      fan.assign(ACROSS);
    });
    // Moulded plastic: a fine grain, faces sunk a little where they are thick behind, and the
    // raised line where the two halves of the mould met.
    If(kind.greaterThan(3.5), () => {
      const off = q.y.sub(finish.z).toVar();
      const line = max(wide, 0.014).toVar();
      const upright = smoothstep(0.2, 0.6, abs(n.y)).oneMinus();
      const seam = off.div(line).mul(exp(off.div(line).pow(2).negate())).mul(upright).mul(smoothstep(0.02, 0.05, wide).oneMinus());
      const sunk = vec2(mx_noise_float(q.mul(1.7)), mx_noise_float(q.mul(1.7).add(9))).mul(0.05);
      const grain = vec2(mx_noise_float(q.mul(31)), mx_noise_float(q.mul(31).add(5))).mul(0.05).mul(fineness);
      n.assign(normalize(n.add(vec3(sunk.x.add(grain.x), seam.mul(0.9), sunk.y.add(grain.y)))));
    });
    const shine = metal.toVar();
    If(kind.greaterThan(2.5).and(kind.lessThan(3.5)).and(n.y.greaterThan(0.5)), () => {
      const drawn = printAt(q).rgb.toVar();
      base.assign(mix(base, base.mul(2.1).add(vec3(0.004, 0.02, 0.008)), drawn.r));
      base.assign(mix(base, vec3(0.6, 0.62, 0.58), drawn.g.mul(0.85)));
      base.assign(mix(base, vec3(0.75, 0.72, 0.66), drawn.b));
      shine.assign(drawn.b);
      n.assign(normalize(n.add(vec3(drawn.r, 0, drawn.r).mul(0.02))));
    });
    const open = openAt(p).toVar();
    // The disc and its cartridge keep the lamp's light off what is under them.
    const under = mix(0.55, 1, smoothstep(9.5, 12.5, length(p.xz)).max(smoothstep(-0.6, 0, p.y)));
    const from = p.add(n.mul(0.06)).toVar();
    const shade = pastParts(from, day ? p.add(key.mul(20)) : vec3(p.x.mul(0.35).add(GLASS.at[0] * 0.65), 3.2, GLASS.at[2])).toVar();
    // The lamp to one side, or by day the window, with the shadows it throws.
    const cool = vec3(0.7, 0.86, 1);
    const toLamp = (day ? key : normalize(vec3(...SIDELAMP.at).sub(p))).toVar();
    const reach = (day ? white.mul(past(p)).mul(shade) : cool.mul(exp(length(p.xz.sub(vec2(...POOL.at))).div(POOL.wide).pow(2).negate()).mul(0.94).add(0.06)).mul(pastParts(from, vec3(...SIDELAMP.at))).mul(mix(0.6, 1, under))).toVar();
    const matt = day
      ? fromRoom(p, n, past(p).mul(shade)).mul(open).mul(under)
      : fromGlass(p, n).mul(shade).add(fromRoom(p, n).mul(open).mul(under)).add(reach.mul(max(dot(n, toLamp), 0)).mul(SIDELAMP.gives));
    const lit = matt.add(fromLaser(p, n)).toVar();
    const bounce = normalize(reflect(toEye.negate(), n)).toVar();
    const head = mix(vec3(0.045), base, shine);
    const answer = mirrors(head, dot(n, toEye)).mul(mix(1, 0.6, rough));
    const seen = seenAlong(p, bounce, rough.mul(rough).mul(1.6).add(0.006).add(length(fwidth(bounce)).mul(0.7)).min(1.5)).mul(mix(0.25, 1, shade)).mul(mix(0.5, 1, open));
    // A metal scatters a little of what it mirrors, more the rougher it is.
    const flash = glint(n, toEye, toLamp, normalize(modelWorldMatrix.mul(vec4(run, 0)).xyz), spread.add(turning).min(0.8), fan.add(turning).min(0.8));
    return base.mul(lit).mul(mix(1, 0.28, shine)).add(seen.mul(answer)).add(base.mul(shine).mul(fromLaser(p, bounce)).mul(0.35))
      .add(reach.mul(flash).mul(mirrors(head, dot(n, toEye))).mul(day ? 0.1 : SIDELAMP.shows));
  };

  // ---- the disc's rainbow -----------------------------------------------------------------------

  // Every wavelength's own colour, scaled so that all of them together are white.
  const colours = WAVES.map(spectral);
  const sums = [0, 1, 2].map((k) => colours.reduce((sum, c) => sum + c[k], 0));
  const waves = uniformArray(WAVES.map((nm) => nm / PITCH), 'float');
  const hues = uniformArray(colours.map((c) => new Color(c[0] / sums[0], c[1] / sums[1], c[2] / sums[2])), 'color');
  const orders = uniformArray(ORDERS.map(([order, share]) => new Vector2(order, share)), 'vec2');

  // What the grooves throw to the eye. They run round the disc, so light is turned only across
  // them: light of the wavelength w leaves along `toEye` if it came in where
  // d (sin a + sin b) = n w, d the grooves' pitch and n a whole number. So for each colour and
  // each n there is one way to look along for it, and what is there is seen in that colour.
  // `n` is the way the surface faces, `outward` the way straight out from the disc's middle.
  // `many` is how many of the orders to sum, the brightest first.
  const rainbow = Fn(([p, n, outward, toEye, many]) => {
    const along = normalize(vec3(outward.z.negate(), 0, outward.x)).toVar();
    const g = normalize(outward.sub(n.mul(dot(outward, n)))).toVar();
    const t = normalize(along.sub(n.mul(dot(along, n))).sub(g.mul(dot(along, g)))).toVar();
    const across = dot(toEye, g).toVar();
    const beside = dot(toEye, t).toVar();
    const sum = vec3(0).toVar();
    // How bright what lights the grooves is along a ray: the lamps alone. The even light of
    // the room comes from every side, so its colours fall over one another and make white
    // again. By day a thin bar of the window is taken, as its whole width would do the
    // same. It is asked for many times a pixel, so it is as plain as it can be made: how far
    // the display and the lamp are is worked out once, and one blur does for all.
    const toGlass = dot(middle.sub(p), faces).toVar();
    const toStrip = float(STRIP.at[1]).sub(p.y).toVar();
    const inGlass = vec2(p.x.sub(GLASS.at[0]).div(GLASS.wide), dot(p.sub(middle), upward).div(GLASS.high)).add(0.5).toVar();
    const overStrip = p.xz.sub(vec2(STRIP.at[0], STRIP.at[2])).toVar();
    const bright = (d) => {
      const bar = smoothstep(0.018, 0.05, abs(dot(d, vec3(0, FRONTBAR, Math.sqrt(1 - FRONTBAR ** 2))))).oneMinus().mul(smoothstep(0.06, 0.34, abs(d.x.add(0.16))).oneMinus()).mul(max(d.y.sign(), 0));
      if (day) return bar.mul(WINDOW * 0.4);
      const far = toGlass.div(dot(d, faces).min(-1e-3));
      const at = inGlass.add(vec2(d.x.div(GLASS.wide), dot(d, upward).div(GLASS.high)).mul(far));
      const edge = smoothstep(0.47, 0.52, abs(at.sub(0.5))).oneMinus();
      const glass = luma(texture(picture.texture, at).level(RAINBOW_BLUR).rgb).mul(edge.x).mul(edge.y);
      const above = overStrip.add(d.xz.mul(toStrip.div(d.y.max(0.02))));
      const strip = smoothstep(vec2(STRIP.half[0] - 0.5, STRIP.half[1] - 0.5), vec2(STRIP.half[0] + 0.5, STRIP.half[1] + 0.5), abs(above)).oneMinus();
      return select(dot(d, faces).lessThan(-1e-3), glass, float(0)).add(strip.x.mul(strip.y).mul(lamp).mul(3.2)).add(bar.mul(lamp.mul(lamp)).mul(0.27));
    };
    Loop({ start: int(0), end: many, type: 'int', condition: '<', name: 'order' }, ({ order }) => {
      const each = orders.element(order).toVar();
      Loop({ start: int(0), end: int(WAVES.length), type: 'int', condition: '<', name: 'wave' }, ({ wave }) => {
        const sine = waves.element(wave).mul(each.x).sub(across).toVar();
        const left = float(1).sub(sine.mul(sine)).sub(beside.mul(beside)).toVar();
        If(left.greaterThan(0.002), () => {
          const way = g.mul(sine).sub(t.mul(beside)).add(n.mul(sqrt(left)));
          sum.addAssign(hues.element(wave).mul(bright(way)).mul(each.y));
        });
      });
    });
    return sum;
  }).setLayout(taking('rainbowOf', 'vec3', { p: 'vec3', n: 'vec3', outward: 'vec3', toEye: 'vec3', many: 'int' }));

  return {
    day, glow, warm, white, beat, loud, lamp, laser, spot, bars, shows, faces, middle, pure, luma,
    glassAt, glassAlong, roomAlong, seenAlong, fromGlass, fromRoom, fromLaser, mirrors, partAt, rainbow, key,
    shine: light,
    // Draws the display's picture, before anything that reads it.
    draw(renderer) {
      if (!renderer) return;
      const target = renderer.getRenderTarget();
      const mrt = renderer.getMRT();
      renderer.setMRT(null);
      renderer.setRenderTarget(picture);
      quad.render(renderer);
      renderer.setRenderTarget(target);
      renderer.setMRT(mrt);
    },
    dispose() {
      for (const thing of made) thing.dispose();
    },
  };
}
