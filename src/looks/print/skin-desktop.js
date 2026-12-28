// The desktop the media player of `skinned` lies on: a wallpaper, a few icons, a bar along the
// bottom, and the player's own list of tracks half off the edge. Drawn on a canvas, once for a
// size of picture. All places are in heights of the picture, as in print/print.js.
import { letter } from './lettering.js';
import { cut, pen } from './metal-hud.js';
import { randomFrom } from '../lib/random.js';

// The bar's height.
const BAR = 0.036;
// The tracks, in the order they are in the list.
export const ROWS = [
  ['UNTITLED (FINAL)', '3:41'], ['UNTITLED (FINAL 2)', '3:41'], ['SOUND OF A FRIDGE', '58:20'], ['TRACK 04', '4:04'], ['BASS TEST FOR CAR', '2:12'],
  ['DO NOT DELETE', '0:03'], ['JINGLE (LONG)', '11:09'], ['MY BAND DEMO', '6:66'], ['RAIN (LOUD)', '9:58'], ['UNTITLED (REAL FINAL)', '3:40'],
];
// The list: how far its left edge is from the right of the picture, its top, its width, how
// high its head and each row are.
const [FROM, TOP, WIDE, HEAD, EACH] = [0.31, 0.462, 0.36, 0.03, 0.0168];
export const LIST = {
  row: (half, i) => ({ x: half - FROM + WIDE / 2, y: TOP - HEAD - 0.012 - (i + 0.5) * EACH, w: WIDE - 0.016, h: EACH }),
};

const hexOf = (uniform) => `#${uniform.value.getHexString()}`;

// Chrome, as a picture of chrome: each curve filled over and over, thinner and a little further
// towards the light, in the shades a polished bar has from its dark edge to its highlight.
// `shadeAt(x)` gives the colour `x` of the way across, 0 at the edge to 1 at the highlight.
const COATS = 18;
function chromeSwirl(ctx, w, h, shadeAt) {
  const random = randomFrom(29);
  const [cx, cy] = [w * 0.7, h * 0.3];
  const shades = Array.from({ length: COATS }, (_, k) => shadeAt(k / (COATS - 1)));
  const curves = Array.from({ length: 40 }, (_, i) => {
    const big = i > 27;
    const turns = (random() > 0.35 ? 1 : -1) * (0.7 + random() * 1.6);
    const from = random() * Math.PI * 2;
    const far = h * (big ? 1.5 + random() * 0.7 : 0.5 + random());
    const points = Array.from({ length: 49 }, (__, k) => {
      const t = k / 48;
      const a = from + turns * t ** 0.8;
      const r = far * (0.02 + t ** 1.25);
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });
    return { thick: h * (big ? 0.025 + random() * 0.045 : 0.0016 + random() ** 2 * 0.01), points };
  }).sort((p, q) => p.thick - q.thick);
  for (const { thick, points } of curves) {
    // Thicker the further out it is, as if it came nearer.
    const sides = points.map(([x, y], k) => {
      const [a, b] = [points[Math.max(0, k - 1)], points[Math.min(48, k + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x, y, (b[1] - a[1]) / long, (a[0] - b[0]) / long, thick * (0.25 + k / 40)];
    });
    shades.forEach((colour, n) => {
      const k = n / (COATS - 1);
      if (thick * (1 - k) < 0.35 && n) return;
      ctx.fillStyle = colour;
      ctx.beginPath();
      sides.forEach(([x, y, nx, ny, t], j) => ctx[j ? 'lineTo' : 'moveTo'](x + nx * t * (1 - k) - t * k * 0.2, y + ny * t * (1 - k) - t * k * 0.42));
      for (let j = sides.length - 1; j >= 0; j--) {
        const [x, y, nx, ny, t] = sides[j];
        ctx.lineTo(x - nx * t * (1 - k) - t * k * 0.2, y - ny * t * (1 - k) - t * k * 0.42);
      }
      ctx.fill();
    });
  }
}

export function drawDesktop(ctx, w, h, { c, named, ratio }) {
  const d = pen(ctx, w, h, ratio);
  const half = w / h / 2;
  const light = c.light.value > 0.5;
  const ground = hexOf(c.background);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  // One entry of the palette is plain, as it came.
  if (named !== 'bluescreen') {
    const under = c.background.value.clone();
    const pale = under.clone().lerp(under.clone().setRGB(0.8, 0.88, 1), light ? 0.9 : 0.5);
    const shade = (k) => `#${under.clone().multiplyScalar(light ? 0.35 : 0.12).lerp(pale, k).getHexString()}`;
    // Dark at the edge, a thin line come back off the floor, dark again, then up to the light.
    chromeSwirl(ctx, w, h, (x) => shade(x < 0.06 ? 0 : 0.34 * Math.exp(-(((x - 0.13) / 0.05) ** 2)) + 0.07 + 0.93 * Math.min(1, Math.max(0, (x - 0.32) / 0.6)) ** 2.2));
    // Held back, so that it stays a wallpaper.
    ctx.globalAlpha = light ? 0.6 : 0.25;
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }

  const say = (text, x, y, size, colour, align = 'left') => {
    d.ink(colour);
    letter(ctx, text, { x: Math.round(d.X(x)), y: Math.round(d.Y(y)), size: size * h, face: 'tiny', align });
  };
  const hair = Math.max(1, Math.round(ratio)) / h;
  const raised = (x, y, wide, tall, into = false) => {
    d.ink('#c6c6c6');
    d.box(x, y, wide, tall);
    d.ink(into ? '#7b7b7b' : '#ffffff');
    d.box(x, y, wide, hair);
    d.box(x, y, hair, tall);
    d.ink(into ? '#ffffff' : '#4e4e4e');
    d.box(x, y - tall + hair, wide, hair);
    d.box(x + wide - hair, y, hair, tall);
  };

  // The icons, each with its name under it in the palette's lettering.
  const ink = hexOf(c.ink);
  const folder = (x, y) => {
    d.ink('#5e4a12');
    d.fill(cut(x - 0.027, y + 0.029, 0.054, 0.049, [0, 0.0, 0, 0]));
    d.ink('#d9a92c');
    d.box(x - 0.0255, y + 0.0275, 0.022, 0.01);
    d.ink('#f3cf63');
    d.box(x - 0.0255, y + 0.0205, 0.051, 0.039);
    d.ink('#ffeaa6');
    d.box(x - 0.0255, y + 0.0205, 0.051, hair * 2);
  };
  const bin = (x, y) => {
    d.ink('#5b636b');
    d.fill([[x - 0.02, y + 0.018], [x + 0.02, y + 0.018], [x + 0.0155, y - 0.021], [x - 0.0155, y - 0.021]]);
    d.ink('#dfe5ea');
    d.fill([[x - 0.018, y + 0.0165], [x + 0.018, y + 0.0165], [x + 0.014, y - 0.0195], [x - 0.014, y - 0.0195]]);
    d.ink('#8d979f');
    for (const k of [-1, 0, 1]) d.fill([[x + k * 0.0095 - 0.0012, y + 0.011], [x + k * 0.0095 + 0.0012, y + 0.011], [x + k * 0.008 + 0.0012, y - 0.015], [x + k * 0.008 - 0.0012, y - 0.015]]);
    d.ink('#ffffff');
    for (const [k, tall] of [[-0.011, 0.014], [0.002, 0.02], [0.011, 0.011]]) d.fill([[x + k - 0.007, y + 0.0165], [x + k + 0.008, y + 0.0165], [x + k + 0.005, y + 0.0165 + tall], [x + k - 0.004, y + 0.0165 + tall * 0.7]]);
  };
  if (half > 0.6) {
    folder(-half + 0.06, 0.425);
    say('MY NOISE', -half + 0.06, 0.381, 0.0088, ink, 'centre');
    folder(-half + 0.06, 0.317);
    say('SKINS (4,012)', -half + 0.06, 0.273, 0.0088, ink, 'centre');
    bin(-half + 0.06, 0.205);
    say('BIN (FULL)', -half + 0.06, 0.166, 0.0088, ink, 'centre');

    // The list.
    const x = half - FROM;
    const tall = HEAD + 0.024 + ROWS.length * EACH + 0.026;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000000';
    ctx.fillRect(d.X(x + 0.008), d.Y(TOP - 0.01), WIDE * h, tall * h);
    raised(x, TOP, WIDE, tall);
    const bar = ctx.createLinearGradient(d.X(x), 0, d.X(x + WIDE), 0);
    bar.addColorStop(0, '#0b1226');
    bar.addColorStop(1, '#5d7ba8');
    ctx.globalAlpha = 1;
    ctx.fillStyle = bar;
    ctx.fillRect(d.X(x + 0.004), d.Y(TOP - 0.004), (WIDE - 0.008) * h, (HEAD - 0.007) * h);
    say('LIST OF NOISES', x + 0.013, TOP - 0.02, 0.0095, '#ffffff');
    raised(x + 0.006, TOP - HEAD - 0.004, WIDE - 0.012, ROWS.length * EACH + 0.016, true);
    d.ink('#0a0d12');
    d.box(x + 0.008, TOP - HEAD - 0.006, WIDE - 0.016, ROWS.length * EACH + 0.012);
    ROWS.forEach(([name, long], i) => {
      const y = TOP - HEAD - 0.012 - (i + 1) * EACH + 0.0047;
      say(`${String(i + 1).padStart(2, '0')}. ${name}`, x + 0.015, y, 0.0082, '#e8eef2');
      say(long, x + 0.236, y, 0.0082, '#e8eef2', 'right');
    });
    say(`${ROWS.length} NOISES, NONE OF THEM RATED`, x + 0.013, TOP - tall + 0.0095, 0.0078, '#1a1a1a');
  }

  raised(-half - 0.01, -0.5 + BAR, half * 2 + 0.02, BAR);
  raised(-half + 0.005, -0.5 + BAR - 0.005, 0.078, BAR - 0.01);
  // The button's own mark: a ridge, three lines of it, each row a little lower than the last.
  d.ink('#0b3f8f');
  for (const [k, high] of [[0, 0.009], [1, 0.006], [2, 0.003]]) {
    const y = -0.5 + BAR - 0.0165 - k * 0.0036;
    d.line([[-half + 0.0125, y], [-half + 0.0165, y], [-half + 0.019, y + high], [-half + 0.0215, y], [-half + 0.0255, y]], 1.4);
  }
  say('BEGIN', -half + 0.031, -0.4875, 0.011, '#000000');
  raised(-half + 0.092, -0.5 + BAR - 0.005, 0.17, BAR - 0.01, true);
  say('SKINNED', -half + 0.102, -0.487, 0.0098, '#000000');
  if (half > 0.6) {
    raised(-half + 0.268, -0.5 + BAR - 0.005, 0.17, BAR - 0.01);
    say('LIST OF NOISES', -half + 0.278, -0.487, 0.0098, '#000000');
  }
  raised(half - 0.085, -0.5 + BAR - 0.005, 0.08, BAR - 0.01, true);
}
