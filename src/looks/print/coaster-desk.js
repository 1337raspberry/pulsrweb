// What stands on the desktop of the `coaster` look: where its windows are, what is written in
// them and how they are painted, all in the desktop's own large pixels, from its top left. The
// moving parts (the levels in the windows, the discs) are drawn over these by the shape.
//
// The windows are painted in inks, not colours: red is how light a point is (0 the lettering,
// FACE a window's own face, 1 its lit edges), green the colour of a title bar and blue the hot
// colour of a warning.
import { dots } from './bump-thread.js';
import { DISC, drawHand } from './handwriting.js';

export const FACE = 0.75;
// The heights of the strip across the top, a title bar, a line of the playlist and what stands
// under the last line.
export const TOP = 13;
export const TITLE = 12;
export const LINE = 11;
export const FOOT = 16;
// Where the wells of the level window and of the buffer window lie inside them: from the left,
// the top, the right and the foot.
export const WELL = [6, TITLE + 5, 6, 17];
export const GAUGE = [6, TITLE + 5, 6, 16];
export const DIALOG = [208, 74];
// How many of the desktop's pixels the picture is tall, about, and how many it is across where it
// is taller than it is wide.
const TALL = 360;
const ACROSS = 285;

export const SONGS = [
  ['INTRO (WIND)', '0:41'], ['EVERGREEN', '3:12'], ['WHISPERWHILLOWS', '3:12'], ['TRACK05', '4:05'], ['DIESELHARP', '4:05'],
  ['PHAT DRUMMER GIRL', '2:58'], ['WINNER STAYS ON', '0:19'], ['NEXT DOORS DRUMS', '9:40'], ['QUIET (NO)', '5:01'], ['AVOIDING JAWLINE', '1:30'],
  ['THE HUM', '7:22'], ['YOU KNOW ', '6:04'], ['FROZEN DANDYLIONS (LIVE)', '4:44'], ['_______(19)__', '0:08'],
];

// Fits the desktop to a screen `x` by `y` of its own pixels: how many of those one of the
// desktop's is, how large that makes it, and where everything stands on it.
export function deskOf(x, y) {
  const upright = x < y * 0.95;
  const size = Math.max(1, Math.round(upright ? x / ACROSS : y / TALL));
  const [W, H] = [x / size, y / size];
  const listTall = TITLE + SONGS.length * LINE + FOOT + 4;
  if (!upright) {
    const side = Math.floor(W - 206);
    const r = Math.floor(Math.min(H * 0.445, side * 0.5));
    return {
      size, W, H,
      app: { x: 16, y: 20, w: side + 6, h: Math.floor(H) - 32 },
      disc: { x: 16 + Math.floor((side + 6) / 2) - 4, y: Math.floor(H * 0.54), r },
      buffer: { x: 6, y: 56, w: 138, h: 52 },
      list: { x: side, y: 28, w: 198, h: listTall },
      meter: { x: side - 26, y: 28 + listTall + 10, w: 216, h: Math.max(60, Math.floor(H) - 28 - listTall - 20) },
      label: { x: 58, y: Math.floor(H) - 56, r: 70 },
    };
  }
  const r = Math.floor(Math.min(W * 0.48, H * 0.3));
  const low = Math.floor(H) - listTall - 6;
  return {
    size, W, H,
    app: { x: 8, y: 20, w: Math.floor(W) - 16, h: Math.max(r * 2 + 42, low - 30) },
    disc: { x: Math.floor(W / 2), y: 52 + r, r },
    buffer: { x: 5, y: 46, w: 138, h: 52 },
    list: { x: Math.floor(W) - 203, y: low, w: 198, h: listTall },
    meter: { x: 5, y: low - 64, w: 150, h: 72 },
    label: { x: 37, y: Math.floor(H) - 54, r: 48 },
  };
}

const ink = (ctx, tone, title = 0, hot = 0) => { ctx.fillStyle = `rgb(${Math.round(tone * 255)},${title * 255},${hot * 255})`; };
const wide = (text) => dots(null, text, 0, 0);

// A raised plate, or a sunk one.
function plate(ctx, x, y, w, h, raised = true, face = FACE) {
  ink(ctx, 0); ctx.fillRect(x, y, w, h);
  ink(ctx, raised ? 1 : 0.4); ctx.fillRect(x, y, w - 1, h - 1);
  ink(ctx, raised ? 0.42 : 1); ctx.fillRect(x + 1, y + 1, w - 1 - (raised ? 1 : 0), h - 1 - (raised ? 1 : 0));
  ink(ctx, face); ctx.fillRect(x + 1, y + 1, w - (raised ? 3 : 2), h - (raised ? 3 : 2));
}

function frame(ctx, w, h, title) {
  plate(ctx, 0, 0, w, h);
  ink(ctx, 0.5, 1); ctx.fillRect(3, 3, w - 6, TITLE - 2);
  // Ruled either side of the title, which stands in the middle.
  const long = wide(title);
  const from = Math.round((w - long) / 2);
  ink(ctx, 0.75, 1);
  for (let y = 5; y < TITLE; y += 2) { ctx.fillRect(16, y, from - 22, 1); ctx.fillRect(from + long + 6, y, w - from - long - 11, 1); }
  ink(ctx, 1); dots(ctx, title, from, 4);
  plate(ctx, 5, 4, 8, 8);
}

function button(ctx, text, x, y, w) {
  plate(ctx, x, y, w, 14);
  ink(ctx, 0); dots(ctx, text, x + Math.round((w - wide(text)) / 2), y + 3);
}

export const PAINT = {
  app(ctx, w, h) {
    frame(ctx, w, h, 'OMNIBURN: UNTITLED DISC 4');
    ink(ctx, 0);
    dots(ctx, 'FILE   EDIT   BURN   HOPE', 7, TITLE + 5);
    plate(ctx, 5, TITLE + 16, w - 10, h - TITLE - 38, false, 0.015);
    ink(ctx, 0);
    const last = 'CLASS 2 LASER ';
    dots(ctx, last, w - 50 - wide(last), h - 14);
  },
  list(ctx, w, h) {
    frame(ctx, w, h, 'BURN LIST');
    plate(ctx, 4, TITLE + 2, w - 8, SONGS.length * LINE + 2, false, 1);
    ink(ctx, 0);
    SONGS.forEach(([name, long], i) => {
      const y = TITLE + 5 + i * LINE;
      dots(ctx, `${i < 9 ? '0' : ''}${i + 1}`, 9, y);
      dots(ctx, name, 24, y);
      dots(ctx, long, w - 9 - wide(long), y);
    });
    dots(ctx, 'USED 79:58 OF 80:00. IT WILL FIT.', 7, h - 12);
  },
  meter(ctx, w, h) {
    frame(ctx, w, h, 'WHAT IT IS BURNING');
    const [x, y, right, foot] = WELL;
    plate(ctx, x - 1, y - 1, w - x - right + 2, h - y - foot + 2, false, 0.05);
    ink(ctx, 0);
    dots(ctx, 'LOW', 7, h - 12);
    dots(ctx, 'MID', Math.round((w - wide('MID')) / 2), h - 12);
    dots(ctx, 'UPPER', w - 8 - wide('UPPER'), h - 12);
  },
  buffer(ctx, w, h) {
    frame(ctx, w, h, 'SAMPLE BUFFER');
    const [x, y, right, foot] = GAUGE;
    plate(ctx, x - 1, y - 1, w - x - right + 2, h - y - foot + 2, false, 0.05);
    ink(ctx, 0); dots(ctx, 'NON TRANSFERRABLE', 7, h - 12);
  },
  dialog(ctx, w, h) {
    frame(ctx, w, h, 'OMNIBURN');
    // A warning in dots: a cross in a round.
    ink(ctx, 0.5, 0, 1);
    for (let y = -10; y <= 10; y++) { const half = Math.round(Math.sqrt(110 - y * y)); ctx.fillRect(21 - half, 33 + y, half * 2 + 1, 1); }
    ink(ctx, 1);
    for (let k = -4; k <= 4; k++) for (const s of [1, -1]) ctx.fillRect(20 + k, 33 + k * s, 3, 1);
    ink(ctx, 0);
    dots(ctx, 'BURN FAILED AT 99%.', 42, 24);
    dots(ctx, 'DISC IS NOW A COASTER.', 42, 36);
    button(ctx, 'OK', w - 128, h - 20, 40);
    button(ctx, 'ALSO OK', w - 80, h - 20, 70);
  },
};

// The strip across the top: `spoilt` is how many discs have been ruined so far.
export function paintTop(ctx, w, spoilt) {
  ink(ctx, FACE); ctx.fillRect(0, 0, w, TOP);
  ink(ctx, 1); ctx.fillRect(0, 0, w, 1);
  ink(ctx, 0); ctx.fillRect(0, TOP - 1, w, 1);
  dots(ctx, 'MACHINE   THINGS   WINDOWS   REGRETS', 8, 3);
  const said = w > 430 ? `COASTERS: ${spoilt}     02:41 AM` : `COASTERS: ${spoilt}`;
  dots(ctx, said, Math.round(w) - 8 - wide(said), 3);
}

// The label of the finished disc, in marker pen. White is ink; the canvas is square, and the
// disc's edge touches its sides.
export function paintLabel(ctx, w) {
  ctx.fillStyle = '#fff';
  drawHand(ctx, DISC, w / 2, w / 2, w / 2000);
}
