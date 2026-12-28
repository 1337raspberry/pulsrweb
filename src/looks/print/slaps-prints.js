// What is printed on the stickers of the `slaps` shape, drawn in code on one canvas, and the
// strips of lettering its die-cut outlines carry. Red, green and blue are how much of a
// sticker's first, second and third ink covers a point, never a colour, so that one print
// comes in many.
import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping } from 'three/webgpu';
import { DECALS } from './decals.js';
import { letter, measure } from './lettering.js';

// The outlines a sticker can be cut to, by the number the shader knows each by.
export const CUT = { plate: 0, card: 1, disc: 2, hexagon: 3, burst: 4, tag: 5, tape: 6, torn: 7, triangle: 8, stamp: 9, pill: 10, ticket: 11 };

const TAU = Math.PI * 2;
const [ONE, TWO, THREE] = ['#f00', '#0f0', '#00f'];

// Drawing on a canvas in the print's own units, y down.
function penOf(ctx) {
  const pen = {
    ctx,
    box(x, y, w, h, ink = ONE) {
      ctx.fillStyle = ink;
      ctx.fillRect(x, y, w, h);
    },
    shape(points, ink = ONE) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
    },
    disc(x, y, r, ink = ONE) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    },
    ring(x, y, r, width, ink = ONE, from = 0, to = 1) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x, y, r - width / 2, (from - 0.25) * TAU, (to - 0.25) * TAU);
      ctx.stroke();
    },
    // Takes the ink away again, down to the sticker's own colour.
    bare(draw) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      draw();
      ctx.restore();
    },
    // Lettering with its top at y, or made to fill a width: both give back its height.
    type(text, x, y, size, options = {}, ink = ONE) {
      ctx.fillStyle = ink;
      letter(ctx, text, { face: 'tight', ...options, x, y: y + size, size });
      return size;
    },
    fill(text, x, y, width, options = {}, ink = ONE) {
      const size = width / measure(text, { face: 'tight', ...options, size: 1 });
      return pen.type(text, x, y, size, options, ink);
    },
    // Letters round a circle, from the top, the text once round.
    round(text, x, y, r, size, options = {}, ink = ONE) {
      ctx.fillStyle = ink;
      [...text].forEach((one, i) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((i / text.length) * TAU);
        if (one !== ' ') letter(ctx, one, { face: 'tight', ...options, x: 0, y: -r, size, align: 'centre' });
        ctx.restore();
      });
    },
    stripes(x, y, w, h, step, ink = ONE, share = 0.5) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      for (let at = -h - step; at < w + step; at += step) {
        pen.shape([[x + at, y + h], [x + at + step * share, y + h], [x + at + step * share + h, y], [x + at + h, y]], ink);
      }
      ctx.restore();
    },
    bars(x, y, w, h, ink = ONE, seed = 7) {
      let at = 0;
      for (let i = 0; at < w; i++) {
        const wide = (1 + ((i * seed * 13 + i * i * 5) % 4)) * w * 0.0065;
        if (i % 2 === 0) pen.box(x + at, y, Math.min(wide, w - at), h, ink);
        at += wide;
      }
    },
    // One of the kit's decals, fitted into a box and centred in it.
    decal(name, x, y, w, h, inks = [ONE, TWO, THREE]) {
      const made = DECALS[name];
      const k = Math.min(w / made.w, h / made.h);
      ctx.save();
      ctx.translate(x + (w - made.w * k) / 2, y + (h - made.h * k) / 2);
      made.draw(ctx, made.w * k, made.h * k, inks);
      ctx.restore();
    },
  };
  return pen;
}

const LEFT = { align: 'left' };
const MID = { align: 'centre' };

// A name badge in the manner of a dull conference.
const badge = (name, stretch = 1) => ({
  cut: 'card', w: 150, h: 104, scheme: 'badge',
  draw(p) {
    p.box(0, 0, 150, 38);
    p.bare(() => { p.type('GOOD EVENING', 75, 8, 13, { face: 'wide', ...MID, weight: 0.2 }); p.type('I WILL BE YOUR', 75, 26, 6.5, { ...MID, track: 0.12 }); });
    p.box(0, 38, 150, 56, THREE);
    p.bare(() => p.type(name, 75, 48, 34, { face: 'wide', ...MID, lean: 0.18, weight: 0.17, stretch }));
    p.type(name, 75, 48, 34, { face: 'wide', ...MID, lean: 0.18, weight: 0.17, stretch }, TWO);
    p.box(0, 94, 150, 10);
  },
});
// A word and nothing else.
const word = (text, face, options = {}, cut = 'plate') => {
  const size = 40;
  const w = measure(text, { face, size, ...options });
  return { cut, w: w + 26, h: size + 26, draw: (p) => p.type(text, 13, 13, size, { face, ...options }) };
};
// A decal with room round it.
const decal = (name, cut, w, h, share = 0.72) => ({
  cut, w, h, draw: (p) => p.decal(name, (w * (1 - share)) / 2, (h * (1 - share)) / 2, w * share, h * share),
});
// A strip that says something along its length.
const bumper = (text, sub) => ({
  cut: 'card', w: 260, h: 60,
  draw(p) {
    p.fill(text, 12, 12, 236, { face: 'tight' });
    p.box(12, 46, 236, 1.6, TWO);
    p.type(sub, 130, 50, 4.6, { face: 'tiny', ...MID, track: 0.1 });
  },
});

// Every print: how it is cut, its width and height in units of its own, how much it is liked
// (`often`, 1 if not said), how large it wants to be (`large`: 1 as any other) and how it is
// drawn. `scheme` names the colours a print has to have, if it cannot do with any.
const PRINTS = {
  loudbadge: { ...badge('LOUD'), often: 1.3 },
  latebadge: badge('LATE'),
  dropbadge: badge('DROP', 0.9),
  price: {
    cut: 'tag', w: 160, h: 80, often: 1.4,
    draw(p) {
      p.type('REDUCED', 44, 12, 9, { ...LEFT, track: 0.1 });
      p.type('99', 44, 26, 42, { face: 'block' }, TWO);
      p.type('HZ', 106, 26, 16, { face: 'wide' }, TWO);
      p.bars(106, 48, 40, 20);
    },
  },
  parcel: {
    cut: 'card', w: 150, h: 200, large: 1.5, scheme: 'plain',
    draw(p) {
      p.box(10, 10, 130, 26);
      p.bare(() => p.fill('THIS SIDE LOUD', 17, 15, 116));
      p.type('TO', 12, 46, 6, { track: 0.1 });
      p.fill('YOUR EARS', 30, 45, 108, { face: 'wide' });
      p.type('FROM', 12, 68, 6, { track: 0.1 });
      p.type('THE BACK ROOM', 30, 67, 7.5, { face: 'tight', track: 0.06 });
      p.box(10, 82, 130, 1.4);
      p.bars(12, 90, 126, 44);
      p.type('4 096 0117 44100', 75, 138, 5.5, { face: 'tiny', ...MID, track: 0.3 });
      p.box(10, 150, 130, 1.4);
      p.decal('arrowstack', 14, 158, 24, 32, [TWO, TWO, TWO]);
      p.type('HANDLE', 48, 159, 13, {}, TWO);
      p.type('WITH VOLUME', 48, 177, 13, {}, TWO);
    },
  },
  cone: {
    cut: 'disc', w: 100, h: 100,
    draw(p) {
      p.disc(50, 50, 44);
      p.bare(() => { p.ring(50, 50, 38, 2); p.ring(50, 50, 33, 1.2); p.ring(50, 50, 28, 1.2); });
      p.disc(50, 50, 16, TWO);
      p.ring(50, 50, 12, 1.4, THREE);
    },
  },
  quality: {
    cut: 'disc', w: 100, h: 100,
    draw(p) {
      p.ring(50, 50, 45, 2);
      p.round('HEARD AND APPROVED * HEARD AND APPROVED * ', 50, 50, 32, 7.5);
      p.disc(50, 50, 27, TWO);
      p.bare(() => p.type('OK', 50, 41, 18, { face: 'block', ...MID }));
      p.type('OK', 50, 41, 18, { face: 'block', ...MID }, THREE);
    },
  },
  neighbours: {
    cut: 'disc', w: 100, h: 100, often: 1.2,
    draw(p) {
      p.disc(50, 50, 50);
      p.bare(() => { p.round('KEEP AWAY FROM SILICON - ', 50, 50, 32, 10.5); p.disc(50, 50, 26); });
      p.decal('loudtri', 30, 28, 40, 40, [TWO, TWO, TWO]);
    },
  },
  halves: {
    cut: 'disc', w: 100, h: 100,
    draw(p) {
      p.box(0, 50, 100, 50);
      p.type('HI', 50, 14, 27, { face: 'block', ...MID }, TWO);
      p.bare(() => p.type('LO', 50, 58, 27, { face: 'block', ...MID }));
    },
  },
  record: {
    cut: 'disc', w: 100, h: 100, scheme: 'dark',
    draw(p) {
      for (let r = 46; r > 20; r -= 2.4) p.ring(50, 50, r, 0.55);
      p.disc(50, 50, 18, TWO);
      p.type('SIDE B', 50, 38, 5, { ...MID }, THREE);
      p.disc(50, 50, 2.2, THREE);
      p.type('33', 50, 56, 5, { ...MID }, THREE);
    },
  },
  face: {
    cut: 'plate', w: 100, h: 100, often: 1.6,
    draw(p) {
      p.box(18, 22, 20, 26);
      p.box(62, 22, 20, 26);
      p.box(25, 29, 8, 12, TWO);
      p.box(69, 29, 8, 12, TWO);
      [8, 14, 24, 12, 26, 16, 8].forEach((h, i) => p.box(16 + i * 10, 72 - h / 2, 7, h));
    },
  },
  hexdb: {
    cut: 'hexagon', w: 116, h: 100, often: 1.3,
    draw(p) {
      p.fill('118', 25, 28, 66, { face: 'block' });
      p.type('DB', 58, 62, 12, { face: 'wide', ...MID }, TWO);
      p.type('AT ONE METRE', 58, 79, 4, { face: 'tiny', ...MID });
    },
  },
  hexmark: { ...decal('prow', 'hexagon', 116, 100, 0.62) },
  hexhaz: {
    cut: 'hexagon', w: 116, h: 100,
    draw(p) {
      p.stripes(0, 0, 116, 26, 15);
      p.stripes(0, 74, 116, 26, 15);
      p.fill('HIGH BASS', 14, 37, 88, {}, TWO);
      p.type('MIND THE WINDOWS', 58, 61, 4.6, { face: 'tiny', ...MID });
    },
  },
  newlow: {
    cut: 'burst', w: 100, h: 100, often: 1.3,
    draw(p) {
      p.type('NOW WITH', 50, 24, 7, { ...MID, track: 0.1 });
      p.fill('MORE', 21, 35, 58, { face: 'block' }, TWO);
      p.fill('LOW END', 21, 57, 58, {});
      p.type('SAME PRICE', 50, 73, 4.4, { face: 'tiny', ...MID });
    },
  },
  dontcross: {
    cut: 'tape', w: 520, h: 40, often: 1.5, large: 1.1, scheme: 'tape',
    draw(p) {
      for (let i = 0; i < 3; i++) {
        p.fill('DO NOT CROSS', 10 + i * 174, 12, 118);
        p.stripes(134 + i * 174, 0, 42, 40, 13);
      }
    },
  },
  masking: {
    cut: 'tape', w: 230, h: 34, often: 1.2, scheme: 'paper',
    draw: (p) => p.type('KICK / SNARE / HAT / REGRET', 115, 11, 12, { face: 'tight', ...MID, lean: 0.12 }, ONE),
  },
  fragile: {
    cut: 'card', w: 210, h: 66,
    draw(p) {
      p.box(0, 0, 210, 66);
      p.bare(() => { p.fill('FRAGILE', 12, 9, 130); p.type('EARS INSIDE', 12, 47, 9.5, { track: 0.12 }); });
      p.decal('arrowstack', 160, 10, 38, 46, [THREE, THREE, THREE]);
    },
  },
  wall: { ...bumper('MY OTHER SPEAKER IS A WALL', 'IF YOU CAN READ THIS YOU ARE IN THE SWEET SPOT'), often: 1.2 },
  brake: bumper('I BRAKE FOR BASS', 'AND FOR VERY LITTLE ELSE'),
  requests: {
    cut: 'plate', w: 200, h: 84,
    draw(p) {
      p.type('NO', 12, 12, 60, { face: 'block' }, TWO);
      p.fill('REQUESTS', 98, 14, 90);
      p.box(98, 42, 90, 1.6);
      p.type('THIS MEANS YOU', 98, 49, 7, { track: 0.08 });
      p.type('AND ESPECIALLY YOU', 98, 62, 5, { face: 'tiny' });
    },
  },
  scan: {
    cut: 'card', w: 90, h: 112, scheme: 'plain',
    draw(p) {
      p.decal('matrix', 9, 9, 72, 72, [ONE, ONE, ONE]);
      p.fill('SCAN FOR SILENCE', 9, 88, 72);
    },
  },
  genuine: {
    cut: 'card', w: 80, h: 80, foil: 1, often: 2,
    draw(p) {
      p.ring(40, 40, 33, 1.4);
      p.fill('GENUINE', 14, 27, 52, { face: 'tight' });
      p.fill('NOISE', 17, 44, 46, { face: 'wide', weight: 0.22 });
    },
  },
  warranty: {
    cut: 'card', w: 120, h: 50, foil: 1, often: 1.5,
    draw(p) {
      p.fill('WARRANTY VOID', 9, 9, 102);
      p.fill('WHEN LOUD', 9, 27, 102, { face: 'wide', weight: 0.2 });
    },
  },
  holoseal: { ...decal('orbit', 'burst', 100, 100, 0.62), foil: 1, often: 1.4 },
  stampwave: {
    cut: 'stamp', w: 90, h: 112, often: 1.4,
    draw(p) {
      p.box(8, 8, 74, 82, THREE);
      [10, 26, 44, 60, 38, 52, 22, 34, 14].forEach((h, i) => {
        p.bare(() => p.box(13 + i * 7.4, 49 - h / 2, 4.6, h));
        p.box(13 + i * 7.4, 49 - h / 2, 4.6, h, i === 3 ? TWO : ONE);
      });
      p.type('60 HZ', 8, 95, 9, {});
      p.type('POST', 82, 95, 9, { align: 'right' });
    },
  },
  ticket: {
    cut: 'ticket', w: 210, h: 84, often: 1.3,
    draw(p) {
      p.type('ADMIT ONE', 16, 12, 9, { track: 0.12 });
      p.fill('SOUND', 16, 27, 124, { face: 'wide', weight: 0.22 }, TWO);
      p.type('STAND NEAR THE SPEAKERS. BLAME NOBODY.', 16, 66, 4.4, { face: 'tiny' });
      for (let y = 6; y < 80; y += 7) p.box(152, y, 1.5, 3.6);
      p.type('08', 162, 24, 30, { face: 'block' });
    },
  },
  cassette: {
    cut: 'card', w: 140, h: 90, often: 1.4,
    draw(p) {
      p.box(8, 8, 124, 56);
      p.bare(() => { p.box(14, 14, 112, 13); p.box(38, 35, 64, 20); });
      p.type('LOUD SIDE', 20, 17, 7, { face: 'wide' });
      for (const x of [46, 94]) { p.disc(x, 45, 8, TWO); p.bare(() => p.disc(x, 45, 3)); }
      p.box(60, 39, 20, 12, TWO);
      p.shape([[34, 82], [40, 68], [100, 68], [106, 82]]);
      p.type('90', 132, 70, 10, { face: 'block', align: 'right' }, TWO);
    },
  },
  up: {
    cut: 'card', w: 100, h: 124,
    draw(p) {
      for (const x of [14, 54]) p.shape([[x, 38], [x + 16, 12], [x + 32, 38], [x + 22, 38], [x + 22, 78], [x + 10, 78], [x + 10, 38]]);
      p.box(12, 84, 76, 4, TWO);
      p.fill('TURN IT UP', 12, 95, 76);
    },
  },
  loudtri: {
    cut: 'triangle', w: 112, h: 98, often: 1.5,
    draw(p) {
      p.box(51, 36, 10, 30);
      p.box(51, 71, 10, 10);
      p.box(41, 44, 5, 16, TWO);
      p.box(66, 44, 5, 16, TWO);
    },
  },
  volts: { ...decal('shock', 'triangle', 112, 98, 0.3), often: 0.6 },
  levels: { ...decal('levels', 'plate', 130, 62, 0.76) },
  checks: {
    cut: 'plate', w: 200, h: 44,
    draw(p) { for (let x = 0; x < 20; x++) for (let y = 0; y < 4; y++) if ((x + y) % 2) p.box(x * 10, y * 11, 10, 11, x > 15 ? TWO : ONE); },
  },
  hazards: { cut: 'plate', w: 170, h: 40, draw: (p) => p.stripes(0, 0, 170, 40, 22) },
  eight: {
    cut: 'plate', w: 150, h: 130, large: 1.7,
    draw(p) {
      p.type('08', 12, 12, 88, { face: 'block' });
      p.type('CHANNEL', 12, 108, 10, { face: 'wide' }, TWO);
      p.stripes(94, 107, 44, 12, 8, TWO);
    },
  },
  speed: {
    cut: 'plate', w: 250, h: 74, large: 1.4, often: 1.2,
    draw(p) {
      p.type('BASS', 60, 14, 46, { face: 'wide', lean: 0.32, weight: 0.24 });
      [0, 1, 2, 3].forEach((i) => p.shape([[8 + i * 4, 58 - i * 12], [48 + i * 4, 58 - i * 12], [50 + i * 4, 52 - i * 12], [18 + i * 4, 52 - i * 12]], TWO));
    },
  },
  loudbig: { ...word('LOUD', 'wide', { weight: 0.24 }), large: 1.6, often: 1.3 },
  subbig: { ...word('SUB', 'block'), large: 1.7, often: 1.2 },
  mono: word('MONO', 'block'),
  again: { ...word('AGAIN', 'wide', { weight: 0.22 }), large: 1.2 },
  offbeat: word('OFF BEAT', 'wide', {}, 'pill'),
  hihats: word('HI HATS', 'wide', { weight: 0.2 }, 'pill'),
  nostep: word('NO STEP', 'tight', { stencil: true }, 'torn'),
  skip: word('DO NOT SKIP', 'tight', {}, 'torn'),
  lowend: { ...word('LOW END', 'block', {}, 'torn'), large: 1.2 },
  caution: decal('caution', 'plate', 150, 84, 0.84),
  danger: decal('danger', 'card', 130, 82, 0.86),
  hands: decal('handsoff', 'plate', 130, 70, 0.8),
  remove: { ...decal('remove', 'tape', 240, 32, 0.86), scheme: 'tape' },
  kestrel: { ...decal('kestrel', 'plate', 130, 104, 0.76), large: 1.7 },
  anvil: { ...decal('anvil', 'hexagon', 116, 100, 0.56), large: 1.2 },
  talon: { ...decal('talon', 'disc', 100, 100, 0.6), large: 1.3 },
  lantern: { ...decal('lantern', 'card', 78, 104, 0.76) },
  pinwheel: { ...decal('pinwheel', 'burst', 100, 100, 0.56) },
  twofold: { ...decal('twofold', 'plate', 130, 96, 0.72), large: 1.4 },
  mast: { ...decal('mast', 'stamp', 90, 104, 0.7) },
  target: decal('target', 'disc', 100, 100, 0.8),
  dial: decal('dial', 'plate', 120, 78, 0.82),
  code: { ...decal('barcode', 'card', 110, 54, 0.82), scheme: 'plain' },
  quarter: decal('quarter', 'disc', 100, 100, 0.86),
  turnmark: decal('turn', 'disc', 100, 100, 0.78),
};

// The sheet they are packed on, in pixels, and the gap round each.
const SHEET = [4096, 2048];
const GAP = 6;

// Every print on one texture. `get(name)` is `{ rect, w, h, cut, ... }`, `rect` its place as
// [u0, v0, u1, v1], bottom left and top right.
export function createPrints() {
  const all = Object.entries(PRINTS);
  const place = (scale) => {
    // Those that are shown large are drawn larger, so that they stay sharp.
    const sized = all.map(([name, one]) => {
      const k = (scale * (one.large ?? 1)) / Math.sqrt(one.w * one.h) ** 0.75;
      return [name, Math.round(one.w * k), Math.round(one.h * k)];
    }).sort((a, b) => b[2] - a[2]);
    const at = {};
    let [x, y, row] = [GAP, GAP, 0];
    for (const [name, w, h] of sized) {
      if (x + w + GAP > SHEET[0]) [x, y, row] = [GAP, y + row + GAP * 2, 0];
      if (x + w + GAP > SHEET[0] || y + h + GAP > SHEET[1]) return null;
      at[name] = [x, y, w, h];
      x += w + GAP * 2;
      row = Math.max(row, h);
    }
    return at;
  };
  let [low, high] = [1, 400];
  let at = place(low);
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2;
    const tried = place(mid);
    if (tried) [low, at] = [mid, tried];
    else high = mid;
  }
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = SHEET;
  const ctx = canvas.getContext('2d');
  const pen = penOf(ctx);
  for (const [name, one] of all) {
    const [x, y, w, h] = at[name];
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(w / one.w, h / one.h);
    one.draw(pen);
    ctx.restore();
  }
  const texture = textureOf(canvas, ClampToEdgeWrapping);
  return {
    texture,
    names: all.map(([name]) => name),
    get(name) {
      const [x, y, w, h] = at[name];
      return { ...PRINTS[name], rect: [x / SHEET[0], 1 - (y + h) / SHEET[1], (x + w) / SHEET[0], 1 - y / SHEET[1]] };
    },
    dispose: () => texture.dispose(),
  };
}

function textureOf(canvas, wrap) {
  const made = new CanvasTexture(canvas);
  made.colorSpace = NoColorSpace;
  made.premultiplyAlpha = true;
  made.generateMipmaps = true;
  made.minFilter = LinearMipmapLinearFilter;
  made.magFilter = LinearFilter;
  made.anisotropy = 4;
  made.wrapS = wrap;
  return made;
}

// The strips the die-cut outlines carry, each the whole width of its canvas so that it can be
// repeated: [height, how it is drawn], in pixels.
const LONG = 2048;
const over = (text, size, y, options, gap) => (p) => {
  // As many times as it goes in, the space between them made to fit.
  const wide = measure(text, { size, ...options });
  const times = Math.max(1, Math.floor(LONG / (wide + gap)));
  for (let i = 0; i < times; i++) p.type(text, (i * LONG) / times, y, size, options);
};
const STRIPS = {
  // The bands' numbers, one to a cut.
  numbers: [64, (p, cuts) => {
    const each = LONG / cuts;
    for (let i = 0; i < cuts; i++) p.type(String(i + 1).padStart(2, '0'), (i + 0.5) * each, 17, 30, { face: 'tight', align: 'centre' });
  }],
  caution: [64, (p) => {
    for (let i = 0; i < 4; i++) {
      p.type('CAUTION', i * 512 + 10, 14, 36, { face: 'tight', track: 0.05 });
      p.type(['HIGH LEVEL', 'LOUD PARTS', 'MOVING AIR', 'SHARP PEAK'][i], i * 512 + 196, 14, 36, { face: 'tight', track: 0.02 });
      p.stripes(i * 512 + 420, 0, 84, 64, 28);
    }
  }],
  words: [288, over('LOUD AGAIN', 240, 24, { face: 'block' }, 70)],
};
const TALL = 512;

// `strip(name)` is where a strip lies up the texture: [foot, head], 0 to 1.
export function createStrips(cuts) {
  const canvas = document.createElement('canvas');
  canvas.width = LONG;
  canvas.height = TALL;
  const ctx = canvas.getContext('2d');
  const pen = penOf(ctx);
  const at = {};
  let y = 8;
  for (const [name, [high, draw]] of Object.entries(STRIPS)) {
    ctx.save();
    ctx.translate(0, y);
    draw(pen, cuts);
    ctx.restore();
    at[name] = [1 - (y + high) / TALL, 1 - y / TALL];
    y += high + 16;
  }
  const texture = textureOf(canvas, RepeatWrapping);
  return { texture, strip: (name) => at[name], dispose: () => texture.dispose() };
}
