// What is on the page of the `homepage` look, painted in large pixels: signs, a guestbook, links,
// a row of buttons. Every pixel is painted with three numbers and no colour of its own: red is
// which of the page's colours it has, green which band of the sound lights it (0 for none) and
// blue how loud that band must be before it does.
import { dots } from './bump-thread.js';

export const BANDS = 24;
// The page's colours by name; 0 lets the wallpaper through.
export const INKS = { none: 0, text: 1, first: 2, second: 3, third: 4, black: 5, white: 6, panel: 7, grey: 8, mixed: 9, warm: 10, link: 11 };
// How many of the page's pixels the picture is tall, about, and how many it is across where it is
// taller than it is wide.
const TALL = 372;
const ACROSS = 300;
// How tall the marquee, the fire along the foot and the tape under the title are, how large a
// navvy is, and the sizes of the counter and of the notice.
export const MARQUEE = 15;
export const FIRE = 50;
export const TAPE = 9;
export const DIGGER = 24;
export const COUNTER = [118, 30];
export const NOTICE = [236, 76];

export const RUNNING = '*** WELCOME TO MY PAGE ***   THIS PAGE IS BEST HEARD   ***   LAST UPDATED: SOON   ***   DO NOT PRESS BACK   ***   NEW!! MORE CATS   ***   MY OTHER PAGE IS ALSO THIS PAGE   ';
const GUESTS = [
  ['STRANGER', 'HELP'], ['CAT FAN', 'I CAME FOR THE CATS'], ['STEVE', 'MY EYES FEEL FUNNY'], ['ANON', 'FIRST'], ['ANON', 'CLOSE ENOUGH'], ['xXxSePhRioTHLoRD99xXx', 'loser'],
  ['CAT FAN', 'STILL NO CAT'], ['VELVET PAPI', 'HAILS'], ['ANON', 'THIRD'], ['STRANGER', 'HOW DO I LEAVE'],
];
const LINKS = ['PICS OF CLEO (CAT)', 'PICS OF LUCY (CAT)', 'ENDOFTHEINTER.NET', 'COMPUTER STOP PLEASE', 'SECRET PAGE'];
const BUTTONS = [['MADE BY', 'HAND'], ['ANY', 'BROWSER'], ['640', 'WIDE'], ['LOUD', 'SITE'], ['NO', 'FRAMES'], ['FREE', 'PIXELS'], ['I LOVE', 'HTML'], ['56K', 'OK'], ['CAT', 'INSIDE'], ['VOTE', 'LATER']];

// A small navvy with a shovel, in two attitudes, a letter to a colour.
const COLOURS = { y: 'third', s: 'warm', b: 'second', k: 'black', w: 'white', g: 'grey', o: 'first' };
const NAVVY = [[
  '........................', '.......yyyy.............', '......yyyyyy............', '.....yyyyyyyy...........', '......ssss..............', '......skss..............', '......ssss......kk......',
  '.....ooooo.....kk.......', '....oowwooo...kk........', '....ooooooossk..........', '....oowwoossk...........', '....oooooo.kk...........', '....bbbbb.kk............', '....bbbbbkk.............',
  '....bb.bbk..............', '....bb.bggg.............', '...bbb.gggg.............', '...bb..ggg..............', '..kkk.kkgk..............', '................w.......', '..............www.w.....',
], [
  '........................', '........................', '........yyyy............', '.......yyyyyy...........', '......yyyyyyyy..........', '.......ssss.............', '.......skss.....w.......',
  '.......ssss....www......', '.....ooooo.....ggg......', '....oowwoooosskkgg......', '....oooooooosskkg.......', '....oowwoo.kk...........', '....oooooo..............', '....bbbbbb..............',
  '....bbb.bbb.............', '....bb...bb.............', '...bbb...bb.............', '...bb....bb.............', '..kkk...kkk.............', '................w.......', '..............www.w.....',
]];

// The least room the guestbook takes, for its longest line and its meters; how wide the right-hand
// column is, with the counter and the links; and the least the works can be dug in.
const BOOK = 202;
const COLUMN = 156;
const WORKS = 88;

// Fits the page to a screen of `x` by `y` pixels: how many of those one of the page's is, how large
// that makes it, and where everything stands on it.
export function pageOf(x, y) {
  const upright = x < y * 0.95;
  const size = Math.max(1, Math.round(upright ? x / ACROSS : y / TALL));
  const [W, H] = [Math.ceil(x / size), Math.ceil(y / size)];
  const title = upright ? { x: 10, y: 20, w: W - 34, h: 150 } : { x: 22, y: 8, w: W - 62, h: Math.round(H * 0.385) };
  const under = title.y + title.h + 7;
  const body = under + TAPE + 18 + MARQUEE + 7;
  // How wide the works are, with the navvies and their barriers, and where the counter stands: under
  // them where the page is upright, and at the head of the right-hand column where it is not. A page
  // too narrow for that column and the guestbook both goes without the column.
  const column = !upright && W - 20 - BOOK - COLUMN >= WORKS;
  const works = upright ? W - 20 : Math.min(172, Math.round(W * 0.27), W - 20 - BOOK - (column ? COLUMN : 10));
  const counter = upright ? { x: Math.round((W - COUNTER[0]) / 2), y: body + 62 } : { x: W - 137, y: body };
  return { size, W, H, upright, column, title, tape: under, marquee: under + TAPE + 18, body, works, counter };
}

const wide = (text) => dots(null, text, 0, 0);
// Sets the ink, the band that lights it and how loud that must be.
const ink = (ctx, name, band = -1, from = 0) => { ctx.fillStyle = `rgb(${INKS[name] * 16}, ${(band + 1) * 8}, ${Math.round(from * 255)})`; };
const large = (ctx, text, x, y, by) => { ctx.save(); ctx.translate(x, y); ctx.scale(by, by); dots(ctx, text, 0, 0); ctx.restore(); };

// A table with its border on, as tables had.
function panel(ctx, x, y, w, h, name = 'panel') {
  ink(ctx, 'white'); ctx.fillRect(x, y, w, h);
  ink(ctx, 'grey'); ctx.fillRect(x + 1, y + 1, w - 1, h - 1);
  ink(ctx, 'white'); ctx.fillRect(x + 2, y + 2, w - 3, h - 3);
  ink(ctx, name); ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
}

// A barrier in stripes, with a lamp on either end that comes on with a band.
function barrier(ctx, x, y, w, band) {
  ink(ctx, 'grey');
  ctx.fillRect(x + 5, y + 8, 3, 24);
  ctx.fillRect(x + w - 8, y + 8, 3, 24);
  for (const top of [y + 8, y + 19]) {
    ink(ctx, 'white'); ctx.fillRect(x, top, w, 8);
    ink(ctx, 'first');
    for (let r = 0; r < 8; r++) {
      for (let k = -14; k < w; k += 14) {
        const from = Math.max(0, k + r);
        const to = Math.min(w, k + r + 7);
        if (to > from) ctx.fillRect(x + from, top + r, to - from, 1);
      }
    }
  }
  for (const [lx, own] of [[x + 6, band], [x + w - 7, band + 1]]) {
    ink(ctx, 'black'); ctx.fillRect(lx - 4, y + 5, 9, 3);
    ink(ctx, 'third', own, 0.3);
    for (let r = -4; r <= 4; r++) { const half = Math.round(Math.sqrt(20 - r * r)); ctx.fillRect(lx - half, y + r, half * 2 + 1, 1); }
  }
}

// The guestbook, open at guest number `first`.
function guestbook(ctx, x, y, w, h, first) {
  panel(ctx, x, y, w, h);
  ink(ctx, 'first'); ctx.fillRect(x + 3, y + 3, w - 6, 12);
  ink(ctx, 'white'); dots(ctx, 'SIGN MY GUESTBOOK. PLEASE', x + 7, y + 6);
  for (let i = 0; y + 29 + i * 14 <= y + h; i++) {
    const line = y + 20 + i * 14;
    const [who, what] = GUESTS[(first + i) % GUESTS.length];
    ink(ctx, 'link');
    const long = dots(ctx, `${who}:`, x + 7, line);
    ink(ctx, 'text'); dots(ctx, what, x + 12 + long, line);
    // How pleased each was, which is how loud a band is.
    for (let k = 0; k < 4; k++) { ink(ctx, k > 2 ? 'first' : 'second', (i * 4 + 1) % BANDS, (k + 0.5) / 4); ctx.fillRect(x + w - 30 + k * 6, line, 5, 7); }
  }
}

// The links, a star to each.
function links(ctx, x, y, w, h) {
  panel(ctx, x, y, w, h);
  ink(ctx, 'text'); dots(ctx, 'COOL LINKS (MINE)', x + 8, y + 7);
  LINKS.forEach((link, i) => {
    const line = y + 22 + i * 14;
    if (line + 9 > y + h) return;
    ink(ctx, 'third', i * 4 + 3, 0.25);
    for (const [dx, dy, a, b] of [[3, 0, 1, 7], [0, 3, 7, 1], [2, 2, 3, 3], [1, 1, 1, 1], [5, 1, 1, 1], [1, 5, 1, 1], [5, 5, 1, 1]]) ctx.fillRect(x + 7 + dx, line + dy, a, b);
    ink(ctx, 'link');
    const long = dots(ctx, link, x + 19, line);
    ctx.fillRect(x + 19, line + 8, long, 1);
  });
}

// The buttons, each filling from its foot with its band.
function buttons(ctx, W, y) {
  const many = Math.min(BUTTONS.length, Math.floor((W - 12) / 58));
  const step = (W - 16) / many;
  for (let i = 0; i < many; i++) {
    const x = Math.round(8 + i * step + (step - 56) / 2);
    ink(ctx, 'white'); ctx.fillRect(x, y, 56, 24);
    ink(ctx, 'black'); ctx.fillRect(x + 1, y + 1, 55, 23);
    for (let r = 0; r < 22; r++) {
      ink(ctx, ['first', 'second', 'third', 'mixed', 'warm'][i % 5], Math.round((i * (BANDS - 1)) / (many - 1)), 1 - (r + 0.5) / 22);
      ctx.fillRect(x + 1, y + 1 + r, 54, 1);
    }
    BUTTONS[i].forEach((word, k) => {
      const at = x + Math.round((56 - wide(word)) / 2);
      ink(ctx, 'black');
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]]) dots(ctx, word, at + dx, y + 4 + k * 9 + dy);
      ink(ctx, 'white'); dots(ctx, word, at, y + 4 + k * 9);
    });
  }
}

// The whole page but what moves on it.
export function paintPage(ctx, { W, H, upright, column, tape, body, works }, guest = 0) {
  const said = 'TO MY PAGE. IT IS NEARLY FINISHED (SINCE 1998)';
  const by = W > 2 * wide(said) + 20 ? 2 : 1;
  const y = tape + TAPE + (by > 1 ? 2 : 5);
  const x = Math.round((W - wide(said) * by) / 2);
  ink(ctx, 'black'); large(ctx, said, x + 1, y + 1, by);
  ink(ctx, 'text'); large(ctx, said, x, y, by);

  const foot = H - FIRE;
  const rail = Math.min(78, Math.floor(works / 2) - 4);
  barrier(ctx, 10, body + 24, rail, 2);
  barrier(ctx, 10 + works - rail, body + 24, rail, 8);
  const gx = upright ? 10 : 20 + works;
  const gy = upright ? body + 100 : body;
  const gh = Math.min(6 * 14 + 21, foot - 35 - gy);
  guestbook(ctx, gx, gy, upright ? W - 20 : W - gx - (column ? COLUMN : 10), gh, guest);
  if (column && gh > 72) links(ctx, W - 146, body + 36, 136, gh - 36);
  buttons(ctx, W, foot - 30);
}

export function paintNavvies(ctx) {
  NAVVY.forEach((rows, n) => rows.forEach((row, y) => [...row].forEach((one, x) => {
    if (one === '.') return;
    ink(ctx, COLOURS[one]);
    ctx.fillRect(n * DIGGER + x, y + 3, 1, 1);
  })));
}

export function paintMarquee(ctx) {
  ink(ctx, 'black'); dots(ctx, RUNNING, 1, 5);
  ink(ctx, 'text'); dots(ctx, RUNNING, 0, 4);
}

export function paintCounter(ctx, n) {
  ink(ctx, 'text'); dots(ctx, 'YOU ARE VISITOR NO.', 4, 0);
  ink(ctx, 'grey'); ctx.fillRect(0, 9, COUNTER[0], 20);
  [...String(n).padStart(8, '0')].forEach((digit, i) => {
    const x = Math.round(2 + i * 14.4);
    ink(ctx, 'black'); ctx.fillRect(x, 11, 13, 16);
    ink(ctx, 'mixed'); large(ctx, digit, x + 2, 12, 2);
  });
}

export function paintNotice(ctx, n) {
  const [w, h] = NOTICE;
  panel(ctx, 0, 0, w, h, 'white');
  ink(ctx, 'first'); ctx.fillRect(3, 3, w - 6, 12);
  ink(ctx, 'white'); dots(ctx, 'A MESSAGE FROM THIS PAGE', 7, 6);
  ink(ctx, 'black');
  const middle = (text, y, by) => large(ctx, text, Math.round((w - wide(text) * by) / 2), y, by);
  middle('CONGRATULATIONS', 22, 2);
  middle(`YOU ARE VISITOR NUMBER ${n}.`, 43, 1);
  middle('THERE IS NO PRIZE. (YET)', 55, 1);
}
