// What the `smallhours` look has to say and what stands about in its bedroom, painted on canvases.
// The room is laid out in units of its own, x to the right and y up, the middle of the picture at
// the origin and the picture one unit high where it is wide.
import { dots } from './bump-thread.js';
import { letter, measure } from './lettering.js';

export const BANDS = 24;
// The television's picture, in its own lines and columns.
export const VIDEO = [320, 240];
// The glass: its middle, its width and its height; and the case round it, from its left, its foot,
// its right and its top.
export const GLASS = { x: -0.075, y: 0.065, w: 0.69, h: 0.5175 };
export const CASE = [-0.475, -0.285, 0.325, 0.372];
// The recorder under it, and the top of the cupboard both stand on.
const RECORDER = [-0.36, -0.37, 0.21, -0.285];
export const CUPBOARD = -0.37;
// The recorder's display: its left, its foot, its width and its height.
export const DISPLAY = [-0.045, -0.352, 0.225, 0.046];
// How much of the room the painting of it takes in, and how finely it is painted, in pixels a unit.
export const ROOM = [2.8, 1.76];
export const FINE = 760;

// How large the room is drawn in a picture of this shape, and how far it is moved.
export function planOf(aspect) {
  const upright = aspect < 0.95;
  const scale = Math.min(1, aspect / (upright ? 0.85 : 0.98));
  // The feet: where the middle of each is across the room. Upright they lie under the set.
  return { scale, shift: upright ? [0.075 * scale, -0.045] : [0, 0], feet: upright ? [-0.17, 0.06] : [0.43, 0.655] };
}

export const CHANNEL = 'AWAKE';
export const MOTTO = 'MUSIC UNTIL SOMEBODY COMES DOWN';
// Artist, song, record.
export const SONGS = [
  ['HEAD OF DEPARTMENT', '"PER MY LAST EMAIL"', 'FROM THE ALBUM "KIND REGARDS"'],
  ['CARPARK ANGEL', '"PAY AND DISPLAY (MY LOVE)"', 'FROM THE ALBUM "LEVEL 4"'],
  ['THE SAME VIDEO', '"YOU HAVE SEEN THIS ONE"', 'FROM THE ALBUM "AGAIN"'],
  ['DJ PROBABLY', '"HANDS UP (ONE AT A TIME)"', 'FROM THE ALBUM "MAYBE"'],
];
export const MESSAGES = [
  ['NIGHTBUS', 'IS THIS THE SAME VIDEO'],
  ['ARCHIE', 'THIS SONG SUCKS DUDE'],
  ['X_X', 'THIS 1 IS 4 MY EX. MAINLY 4 HER DOG'],
  ['ANON', 'PLAY THE ONE THAT GOES DUH DUH'],
  ['ANON', 'NOT THAT ONE'],
  ['SAM', 'SI <3 MI'],
  ['NIGHTBUS', 'IT IS THE SAME VIDEO'],
  ['EXAM 2MORO', 'I AM REVISING. THIS IS REVISING'],
  ['ARCHIE', 'BONKERS FOR THOSE GONKERS'],
  ['epic rocker', 'heyo whats up'],
  ['SAM', 'BED'],
];
const TICKER = 'TEXT YOUR MESSAGE TO THE SCREEN. IT WILL NOT CHANGE ANYTHING   ***   REQUEST LINE: 3 CALLERS WAITING.   ***   MESSAGES COST MORE THAN YOU THINK   ***   ASK THE PERSON ASLEEP BEFORE YOU PHONE   ***   ';
// The ticker's height, in the picture's lines.
export const STRIP = 13;

// ---- on the television --------------------------------------------------------------------------

// Red is lettering, green the panels behind it and blue the lettering in the channel's colour.
export function paintCaptions(ctx, song, message) {
  const [w, h] = VIDEO;
  ctx.clearRect(0, 0, w, h);
  const plate = (x, y, wide, high) => { ctx.fillStyle = '#0f0'; ctx.fillRect(x, y, wide, high); };
  const say = (text, x, y, colour) => { ctx.fillStyle = colour; dots(ctx, text, x, y); };
  const long = (lines) => Math.max(...lines.map((text) => dots(null, text, 0, 0)));
  const lines = SONGS[song % SONGS.length];
  const top = h - STRIP - 48;
  plate(14, top, 2, 31);
  plate(18, top, long(lines) + 8, 31);
  say(lines[0], 22, top + 2, '#00f');
  say(lines[1], 22, top + 12, '#f00');
  say(lines[2], 22, top + 22, '#f00');
  const [who, what] = MESSAGES[message % MESSAGES.length];
  plate(14, 15, long([`${who}:`, what]) + 8, 22);
  say(`${who}:`, 18, 18, '#00f');
  say(what, 18, 28, '#f00');
  // The channel's mark, in the corner it never leaves.
  ctx.fillStyle = '#f00';
  letter(ctx, CHANNEL, { x: w - 14, y: 25, size: 10, face: 'block', align: 'right', stretch: 1.1 });
}

export function paintTicker(ctx, w, h) {
  ctx.fillStyle = '#f00';
  dots(ctx, TICKER, 0, Math.round((h - 7) / 2));
}
export const TICKER_WIDE = dots(null, TICKER, 0, 0) + 6;

// The station's own card: red the name, green what is round it, blue the line under it.
export function paintIdent(ctx, w, h) {
  // As large as leaves a margin at either side.
  const set = { face: 'block', stretch: 0.92, track: 0.03 };
  const size = (w - 56) / measure(CHANNEL, { size: 1, ...set });
  const where = { x: w / 2, y: h / 2 + size * 0.4, size, align: 'center', ...set };
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#0f0';
  for (let k = 0; k < 16; k++) letter(ctx, CHANNEL, { ...where, x: where.x + Math.cos((k / 8) * Math.PI) * 4, y: where.y + Math.sin((k / 8) * Math.PI) * 4 });
  ctx.fillStyle = '#f00';
  letter(ctx, CHANNEL, where);
  ctx.fillStyle = '#00f';
  dots(ctx, MOTTO, Math.round((w - dots(null, MOTTO, 0, 0)) / 2), Math.round(h / 2 + size * 0.4 + 15));
  ctx.globalCompositeOperation = 'source-over';
}

// ---- in the room -------------------------------------------------------------------------------------

// A small generator, so that every room is alike.
function dice(seed) {
  let n = seed;
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The wall with what is stuck to it, and what stands before it. Red is how pale a surface is, green
// how much of it is printed in the second colour, and blue how much it glows of itself (the stars).
export function paintRoom(ctx, w, h) {
  const random = dice(5);
  const paper = (pale, accent = 0, glow = 0) => `rgb(${Math.round(pale * 255)}, ${Math.round(accent * 255)}, ${Math.round(glow * 255)})`;
  // In the room's units from here on, y up.
  ctx.setTransform(w / ROOM[0], 0, 0, -h / ROOM[1], w / 2, h / 2);
  const fill = (colour, x, y, wide, high) => { ctx.fillStyle = colour; ctx.fillRect(x, y, wide, high); };
  const shape = (colour, points) => { ctx.fillStyle = colour; ctx.beginPath(); points.forEach(([x, y]) => ctx.lineTo(x, y)); ctx.fill(); };
  // Lettering is drawn y down, so the canvas is turned over for it.
  const write = (colour, text, x, y, size, more = {}) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, -1);
    ctx.fillStyle = colour;
    letter(ctx, text, { x: 0, y: 0, size, face: 'tight', ...more });
    ctx.restore();
  };
  // The wall: a striped paper, a little faded.
  fill(paper(0.42), -2, -1, 4, 2);
  for (let x = -1.5; x < 1.5; x += 0.056) fill(paper(0.37), x, -1, 0.028, 2);
  // Stars that glow in the dark, stuck on by hand.
  const star = (x, y, r) => shape(paper(0.6, 0, 1), Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 + x * 9;
    return [x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1)];
  }));
  for (let i = 0; i < 46; i++) star((random() - 0.5) * 2.7, 0.4 + random() * 0.46, 0.005 + random() * 0.009);

  // A poster: put up askew, with its shadow, a tape at each corner and what is printed on it.
  const poster = (x, y, wide, high, turn, draw) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    fill(paper(0.16), -wide / 2 + 0.008, -high / 2 - 0.01, wide, high);
    draw(wide, high);
    for (const [cx, cy] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      ctx.save();
      ctx.translate((cx * wide) / 2, (cy * high) / 2);
      ctx.rotate(cx * cy * -0.8);
      fill(paper(0.75), -0.022, -0.008, 0.044, 0.016);
      ctx.restore();
    }
    ctx.restore();
  };
  // Somebody in a hood.
  poster(-0.635, 0.13, 0.27, 0.4, 0.035, (wide, high) => {
    fill(paper(0.1), -wide / 2, -high / 2, wide, high);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-wide / 2, -high / 2, wide, high);
    ctx.clip();
    ctx.strokeStyle = paper(0.3, 0.9);
    ctx.lineWidth = 0.0022;
    for (let i = 0; i < 70; i++) {
      const a = (i / 70) * Math.PI * 1.2 - 0.3;
      const far = 0.1 + random() * 0.09;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.06, 0.04 + Math.sin(a) * 0.06);
      ctx.lineTo(Math.cos(a) * far, 0.04 + Math.sin(a) * far);
      ctx.stroke();
    }
    const oval = (colour, x, y, rx, ry) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); };
    oval(paper(0.8), 0, -0.17, 0.112, 0.12);
    oval(paper(0.22), 0.008, -0.18, 0.108, 0.12);
    oval(paper(0.8), 0, 0.02, 0.071, 0.085);
    oval(paper(0.22), 0.007, 0.014, 0.068, 0.082);
    oval(paper(0.03), 0.004, 0.002, 0.043, 0.06);
    ctx.restore();
    fill(paper(0.1), -wide / 2, -0.172, wide, 0.022);
    write(paper(0.92), 'UNSUPERVISED', -wide / 2 + 0.014, -0.135, 0.036, { stretch: 1.02 });
    write(paper(0.8), 'LIVE. GARAGE. SAT (IF DRY)', -wide / 2 + 0.015, -0.165, 0.0115, { face: 'tiny' });
  });
  // A dolphin going over the moon.
  poster(0.575, 0.2, 0.33, 0.25, -0.045, (wide, high) => {
    fill(paper(0.62, 0.35), -wide / 2, -high / 2, wide, high);
    ctx.fillStyle = paper(0.98);
    ctx.beginPath();
    ctx.arc(0.03, 0.03, 0.068, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i++) fill(paper(0.35 + (i % 2) * 0.22, 0.65), -wide / 2, -high / 2 + i * 0.0075, wide, 0.0075);
    ctx.fillStyle = paper(0.12, 0.2);
    ctx.beginPath();
    ctx.moveTo(-0.105, -0.03);
    ctx.quadraticCurveTo(-0.06, 0.085, 0.045, 0.058);
    ctx.quadraticCurveTo(0.075, 0.05, 0.1, 0.022);
    ctx.quadraticCurveTo(0.075, 0.03, 0.055, 0.02);
    ctx.quadraticCurveTo(-0.03, 0.04, -0.085, -0.035);
    ctx.lineTo(-0.128, -0.045);
    ctx.closePath();
    ctx.fill();
    shape(paper(0.12, 0.2), [[-0.03, 0.062], [-0.052, 0.1], [0.005, 0.066]]);
    shape(paper(0.12, 0.2), [[0.02, 0.03], [-0.004, -0.012], [0.045, 0.026]]);
    write(paper(0.98), 'u can do anything', -0.105, -0.108, 0.02, { stretch: 1.3 });
  });
  // The timetable for revising.
  poster(0.565, -0.075, 0.25, 0.17, 0.05, (wide, high) => {
    fill(paper(0.95), -wide / 2, -high / 2, wide, high);
    write(paper(0.1, 0), 'REVISION', -wide / 2 + 0.014, high / 2 - 0.034, 0.021, { stretch: 1.3 });
    [['MON', 'START'], ['TUE', 'START PROPERLY'], ['WED', 'NEW TIMETABLE'], ['THU', 'START'], ['FRI', 'EXAM']].forEach(([day, what], i) => {
      const y = high / 2 - 0.058 - i * 0.021;
      fill(paper(0.6), -wide / 2 + 0.012, y - 0.005, wide - 0.024, 0.0012);
      write(paper(0.55, 0.9), day, -wide / 2 + 0.014, y, 0.0115, { face: 'tiny' });
      write(paper(0.15), what, -wide / 2 + 0.066, y, 0.0115, { face: 'tiny' });
    });
  });
  // Over the set, for tall pictures.
  poster(-0.12, 0.755, 0.56, 0.15, -0.025, (wide, high) => {
    fill(paper(0.88), -wide / 2, -high / 2, wide, high);
    write(paper(0.1), 'DO NOT DISTURB', -wide / 2 + 0.02, 0.002, 0.052, { stretch: 1.25 });
    write(paper(0.4, 0.9), '(DISTURB)', -wide / 2 + 0.02, -0.052, 0.034, { stretch: 1.25 });
  });
  // Further out, for wide pictures: a flag of squares and a record's cover.
  poster(-1.02, 0.1, 0.36, 0.5, -0.03, (wide, high) => {
    for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) fill(paper((i + k) % 2 ? 0.85 : 0.12, (i * k) % 5 === 3 ? 0.9 : 0), -wide / 2 + (i * wide) / 6, -high / 2 + (k * high) / 8, wide / 6 + 0.001, high / 8 + 0.001);
    write(paper(0.95, 0.4), 'LOUD', -0.15, -0.05, 0.12, { stretch: 1.4 });
  });
  poster(1.0, 0.1, 0.38, 0.38, 0.03, (wide, high) => {
    fill(paper(0.2, 0.5), -wide / 2, -high / 2, wide, high);
    ctx.strokeStyle = paper(0.9, 0.2);
    ctx.lineWidth = 0.007;
    for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.arc(0, 0, i * 0.02, 0, Math.PI * 2); ctx.stroke(); }
  });

  // What stands on the cupboard and on the set.
  const [left, foot, right, top] = CASE;
  fill(paper(0.13), -2, -1, 4, 1 + CUPBOARD);
  fill(paper(0.34), -2, CUPBOARD - 0.006, 4, 0.006);
  for (const x of [-0.94, -0.08, 0.78]) {
    fill(paper(0.04), x - 0.425, -1, 0.004, 1 + CUPBOARD - 0.016);
    fill(paper(0.24), x - 0.04, CUPBOARD - 0.075, 0.08, 0.008);
  }
  // Tapes in a pile, one label each.
  [['DO NOT TAPE OVER', 0.02], ['TAPED OVER', -0.014], ['FILM (HALF)', 0.01], ['WEDDING?', -0.006]].forEach(([label, off], i) => {
    const [x, y] = [-0.735 + off, CUPBOARD + i * 0.034];
    fill(paper(0.05), x, y, 0.235, 0.032);
    fill(paper(0.88), x + 0.02, y + 0.006, 0.165, 0.02);
    write(paper(0.1, 0.1), label, x + 0.027, y + 0.0105, 0.0112, { face: 'tiny' });
  });
  // A plant that has had enough, further out.
  ctx.save();
  ctx.translate(-0.33, 0);
  ctx.lineCap = 'round';
  shape(paper(0.5, 0.75), [[-0.665, CUPBOARD], [-0.565, CUPBOARD], [-0.553, CUPBOARD + 0.085], [-0.677, CUPBOARD + 0.085]]);
  ctx.strokeStyle = paper(0.2, 0.1);
  ctx.lineWidth = 0.008;
  for (const [dx, up, over] of [[-0.02, 0.16, -0.11], [0, 0.2, 0.03], [0.015, 0.13, 0.09], [-0.01, 0.12, -0.05]]) {
    ctx.beginPath();
    ctx.moveTo(-0.615 + dx, CUPBOARD + 0.08);
    ctx.quadraticCurveTo(-0.615 + dx, CUPBOARD + up + 0.06, -0.615 + over, CUPBOARD + up - 0.03);
    ctx.stroke();
  }
  ctx.restore();
  // The aerial, helped with foil.
  ctx.strokeStyle = paper(0.55);
  ctx.lineWidth = 0.004;
  for (const [x, y] of [[-0.2, 0.62], [0.17, 0.56]]) { ctx.beginPath(); ctx.moveTo(-0.03, top); ctx.lineTo(x, y); ctx.stroke(); }
  fill(paper(0.08), -0.07, top - 0.002, 0.08, 0.022);
  shape(paper(0.97), [[0.055, 0.45], [0.077, 0.482], [0.096, 0.476], [0.103, 0.494], [0.083, 0.505], [0.063, 0.487], [0.048, 0.47]]);
  // A mug on the set, which it should not be.
  fill(paper(0.8), 0.19, top - 0.002, 0.05, 0.058);
  ctx.strokeStyle = paper(0.8);
  ctx.lineWidth = 0.007;
  ctx.beginPath();
  ctx.arc(0.243, top + 0.028, 0.014, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  // The set: a case with a lit upper edge, the frame round the glass, two rows of slots for the
  // sound to come out of, its knobs and its maker's name.
  const [wide, high] = [right - left, top - foot];
  const rounded = (colour, x, y, w2, h2, r) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.roundRect(x, y, w2, h2, r); ctx.fill(); };
  rounded(paper(0.3), left, foot, wide, high, 0.022);
  rounded(paper(0.16), left + 0.003, foot + 0.002, wide - 0.006, high - 0.006, 0.02);
  rounded(paper(0.07), GLASS.x - GLASS.w / 2 - 0.022, GLASS.y - GLASS.h / 2 - 0.02, GLASS.w + 0.044, GLASS.h + 0.04, 0.03);
  for (const from of [left + 0.035, right - 0.255]) for (let i = 0; i < 28; i++) fill(paper(0.02), from + i * 0.008, foot + 0.018, 0.004, 0.034);
  for (let i = 0; i < 4; i++) { rounded(paper(0.34), -0.135 + i * 0.03, foot + 0.018, 0.02, 0.009, 0.003); }
  write(paper(0.62), 'GOODBOX', -0.075, foot + 0.041, 0.0125, { face: 'wide', align: 'center' });
  // The recorder, which nobody has ever set.
  const [from, under, to, over] = RECORDER;
  rounded(paper(0.28), from, under, to - from, over - under - 0.004, 0.006);
  rounded(paper(0.12), from + 0.002, under + 0.001, to - from - 0.004, over - under - 0.008, 0.005);
  rounded(paper(0.03), from + 0.03, under + 0.034, 0.26, 0.034, 0.003);
  rounded(paper(0.24), from + 0.033, under + 0.037, 0.254, 0.024, 0.002);
  fill(paper(0.02), DISPLAY[0], DISPLAY[1], DISPLAY[2], DISPLAY[3]);
  for (let i = 0; i < 6; i++) rounded(paper(0.3), from + 0.034 + i * 0.03, under + 0.012, 0.022, 0.008, 0.002);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Two feet at the end of the bed, soles this way, in socks: red covers, green is what catches the
// light and blue the sock's stripes. Each has a cell of its own; the second has a hole.
export function paintFeet(ctx, w, h) {
  const cell = w / 2;
  for (const n of [0, 1]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(cell * n, 0, cell, h);
    ctx.clip();
    ctx.translate(cell * (n + 0.5), h);
    ctx.scale((n ? -1 : 1) * cell, h);
    // From the heel up the outside, over the toes, the great one the highest, and down the inside.
    const sole = () => {
      ctx.beginPath();
      ctx.moveTo(-0.2, 0.05);
      ctx.bezierCurveTo(-0.24, -0.2, -0.33, -0.38, -0.36, -0.56);
      ctx.bezierCurveTo(-0.38, -0.7, -0.3, -0.75, -0.22, -0.775);
      ctx.bezierCurveTo(-0.13, -0.81, -0.08, -0.86, 0.02, -0.89);
      ctx.bezierCurveTo(0.1, -0.96, 0.3, -0.97, 0.33, -0.83);
      ctx.bezierCurveTo(0.36, -0.68, 0.3, -0.56, 0.24, -0.42);
      ctx.bezierCurveTo(0.19, -0.3, 0.22, -0.15, 0.24, 0.05);
      ctx.closePath();
    };
    sole();
    ctx.fillStyle = '#f00';
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(0, 0, 255, 0.8)';
    for (const y of [-0.17, -0.07]) ctx.fillRect(-0.5, y, 1, 0.05);
    // The light comes over the toes from in front, so the edge is lit most up there.
    const run = ctx.createLinearGradient(0, -0.95, 0, -0.1);
    run.addColorStop(0, 'rgba(0, 255, 0, 1)');
    run.addColorStop(1, 'rgba(0, 255, 0, 0.12)');
    ctx.strokeStyle = run;
    for (const [wide, strength] of [[0.13, 0.07], [0.09, 0.09], [0.06, 0.12], [0.036, 0.2], [0.018, 0.5]]) {
      ctx.globalAlpha = strength;
      sole();
      ctx.lineWidth = wide;
      ctx.stroke();
    }
    // Where the toes press at the wool, and the seam across them.
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.012;
    ctx.globalAlpha = 0.16;
    for (const [x, y] of [[0.055, -0.86], [-0.06, -0.815], [-0.15, -0.775], [-0.235, -0.745]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 0.02, y + 0.09); ctx.stroke(); }
    ctx.beginPath();
    ctx.moveTo(-0.37, -0.6);
    ctx.quadraticCurveTo(-0.05, -0.76, 0.35, -0.72);
    ctx.stroke();
    if (n) {
      // The great toe looks out.
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#0f0';
      ctx.beginPath();
      ctx.ellipse(0.2, -0.86, 0.075, 0.05, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
