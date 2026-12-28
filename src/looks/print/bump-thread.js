// What is written in the `bump` thread, and where everything in it stands: who posts, what
// they say, and the painting of a post on a canvas. Measured in the thread's own pixels, as a
// page of its time was laid out, y down from the top of the post. Nothing here draws until it
// is handed a canvas, so the thread itself can be checked without one.
import { glyphOf, GLYPH_WIDTH } from '../lib/dotmatrix.js';

// How wide the thread is and how wide its column of members; how tall a post's top bar and
// its row of buttons are, and the strip under the last post.
export const WIDE = 780;
export const MEMBER = 122;
export const BAR = 19;
export const FOOT = 21;
export const STRIP = 25;
// The signature that breaks the rules, which by and by is everybody's, and the size the rules
// allow.
export const HUGE = [570, 188];
export const SMALL = [400, 92];
// The least a post is tall under its bar, for the member's column to fit.
const COLUMN = 152;
// The tallest a post comes out.
export const TALLEST = 330;
// The thread's posts to a page.
const PAGE = 10;

// `sig` is the kind of signature, `face` the number of the face (see FACES), and `posts` how
// many posts the member had before the music started.
export const MEMBERS = {
  low_pass: { rank: 'Senior Member', joined: 'Feb 2001', posts: 11482, from: 'behind you', sig: 'spikes', face: 0 },
  'grey carpet': { rank: 'Member', joined: 'Oct 2002', posts: 666, from: 'the floor', sig: 'grim', face: 1 },
  sunbeam2k: { rank: 'Junior Member', joined: 'last tuesday', posts: 41, from: 'outside', sig: 'flare', face: 2 },
  curve_tool: { rank: 'Member', joined: 'May 2003', posts: 1204, from: '72 dpi', sig: 'swoosh', face: 3 },
  nightwyrm: { rank: 'Elder Member', joined: 'the before times', posts: 7013, from: 'a cave (shared)', sig: 'tribal', face: 4 },
  eyedropper: { rank: 'Member', joined: 'Mar 2002', posts: 980, from: '#c0c0c0', sig: 'stretch', face: 5 },
  kettle: { rank: 'Moderator', joined: 'Jan 1999', posts: 30211, from: 'work', sig: 'bars', face: 6 },
  buffering: { rank: 'Member', joined: 'pending', posts: 12, from: 'a long phone line', sig: 'broken', face: 7 },
  Guest: { rank: 'Unregistered', joined: 'n/a', posts: 0, from: 'just looking', sig: null, face: 8 },
  curve_tool_2: { rank: 'Junior Member', joined: 'today', posts: 1, from: 'also 72 dpi', sig: 'swoosh', face: 3 },
};

// The thread, which goes round again when it is through. `big` shows the signature out of
// all proportion, and `after` is how many minutes later than the last post it came. A line's
// `:woof:` is the emoticon, and an empty one is a blank post; `note` is what a moderator has added.
export const THREAD = [
  { by: 'low_pass', big: true, says: ['new sig. took me 4 hours. be honest'], after: 9 },
  { by: 'grey carpet', says: ['3/10 too spiky'], after: 1 },
  { by: 'low_pass', big: true, says: [''], after: 2 },
  { by: 'sunbeam2k', big: true, says: ['p good tbh. needs more lens flares tho'], after: 6 },
  { by: 'curve_tool', says: ['whats a lens flare?'], after: 3 },
  { by: 'sunbeam2k', says: ['nm whats a lens flare w/ u? LKMFAO'], after: 6 },
  { by: 'grey carpet', big: true, says: ['idgi'], after: 1 },
  { by: 'low_pass', big: true, says: ['ok i made it bigger :woof:'], after: 1 },
  { by: 'kettle', says: ['thats too big, see u on complaints department'], after: 14 },
  { by: 'buffering', says: ["it hasn't loaded yet."], after: 11 },
  { by: 'curve_tool', big: true, says: ['@MODS HE BROKE THE SITE FFS'], after: 2 },
  { by: 'nightwyrm', big: true, says: ['mine is hand drawn. with a mouse. i cant afford photoshop'], after: 8 },
  { by: 'grey carpet', says: ['i cant afford anything'], after: 1 },
  { by: 'eyedropper', big: true, says: ['imagine having a hand drawn sig xfd'], after: 5 },
  { by: 'kettle', says: ["everyone's signature is over the limit now.", 'i made a chart but the chart is over the limit'], after: 21 },
  { by: 'kettle', big: true, says: ['fine. this is the chart'], after: 1 },
  { by: 'sunbeam2k', says: ['nice bars. would be nicer with a lens flare tho'], after: 2 },
  { by: 'sunbeam2k', big: true, says: [''], after: 1 },
  { by: 'curve_tool', says: ['stop blankposting'], after: 1 },
  { by: 'Guest', says: ['how do i delete my account'], after: 7 },
  { by: 'nightwyrm', big: true, says: ['fr thou how sick is my dragon sig'], after: 4 },
  { by: 'buffering', says: ['what dragon'], after: 19 },
  { by: 'curve_tool', big: true, says: ['MODS FIX THE FUCKING SITE'], after: 2, note: 'user was banned for this post' },
  { by: 'kettle', says: ["thread moved out of 'graphics' into 'other graphics'"], after: 1 },
  { by: 'grey carpet', big: true, says: ['i dont wanna be around anymore tbh'], after: 6 },
  { by: 'curve_tool_2', says: ['folks im new here'], after: 3 },
  { by: 'sunbeam2k', says: ['happy 30,000th post kettle :woof:'], after: 2 },
  { by: 'kettle', big: true, says: ['thank you. the limit is still 400x92. fix your fuckin sig'], after: 1 },
  { by: 'buffering', says: ["ok it loaded. it's a photo of like a turtle or something? 6/10"], after: 33 },
  { by: 'sunbeam2k', big: true, says: ['i added a second lens flare behind the first one'], after: 4 },
  { by: 'kettle', says: ["i'm locking this"], after: 2 },
  { by: 'low_pass', big: true, says: [''], after: 1 },
  { by: 'kettle', says: ["it won't lock. the signature is in the way"], after: 1 },
];

// Post number `n`, from 0, as laid out: what it says, by whom, when, and where its signature
// stands. The thread goes round, but its numbers and its clock run on.
const MINUTES = THREAD.map(({ after }) => after);
const ROUND = MINUTES.reduce((sum, m) => sum + m, 0);
export function postAt(n) {
  const i = n % THREAD.length;
  const said = THREAD[i];
  const member = MEMBERS[said.by];
  const text = BAR + 21 + (said.says.length + (said.note ? 1 : 0)) * 16;
  const [w, h] = said.big ? HUGE : member.sig === 'bars' ? [350, 86] : member.sig === 'broken' ? [210, 48] : SMALL;
  const sig = member.sig ? { kind: member.sig, x: MEMBER + 12, y: text + 10, w, h, big: Boolean(said.big) } : null;
  const tall = Math.max(BAR + COLUMN, sig ? sig.y + h + 9 : 0) + FOOT;
  const minutes = 127 + Math.floor(n / THREAD.length) * ROUND + MINUTES.slice(1, i + 1).reduce((sum, m) => sum + m, 0);
  const hour = Math.floor(minutes / 60) % 24;
  const at = `${String(hour % 12 || 12).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
  return { ...said, ...member, number: n + 1, at, text: BAR + 23, sig, tall };
}

// When post number `n` comes, in seconds of sound since the thread began: the last is up by
// ENDS and stands until ENCORE, when the thread goes round again, so that all of it fits a
// short song. Until then each post has the time by its size and by how much there is to read:
// LEAST seconds, MORE with a large signature, and one for every READS letters, all drawn in or
// out alike to come to ENDS.
export const ENDS = 88;
export const ENCORE = 105;
const LEAST = 1.3;
const MORE = 0.5;
const READS = 24;
const DUE = [0];
for (const { big, says, note = '' } of THREAD.slice(0, -1)) DUE.push(DUE.at(-1) + LEAST + (big ? MORE : 0) + (says.join(' ').length + note.length) / READS);
export const dueAt = (n) => Math.floor(n / THREAD.length) * ENCORE + (DUE[n % THREAD.length] * ENDS) / DUE.at(-1);
export const endsAt = (n) => n % THREAD.length === THREAD.length - 1;
export const pageOf = (n) => Math.floor(n / PAGE) + 1;

const SANS = 'Verdana, Tahoma, Geneva, "DejaVu Sans", sans-serif';
const tone = (v) => `rgb(0, ${Math.round(v * 255)}, 0)`;

// A pen for a canvas `scale` times the thread's size. Red is how much of the lettering's ink
// covers a point, blue how much of the links', and green the panel's tone, 0 the darkest to
// 1 the edge that catches the light. Lettering is never let run past the room it is given,
// since the same words are wider in one system's font than in another's. `pale` is for a page
// in light colours, whose cells are ruled rather than raised: a bright edge beside a dark one
// would run through every shade between them.
function penOf(ctx, scale, pale) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const fill = (v, x, y, w, h) => { ctx.fillStyle = tone(v); ctx.fillRect(x, y, w, h); };
  return {
    fill,
    // A sunk or raised edge a pixel wide round a cell.
    cell(v, x, y, w, h, raised = true) {
      fill(raised && !pale ? 0.86 : 0.06, x, y, w, h);
      if (!pale) fill(raised ? 0.06 : 0.7, x + 1, y + 1, w - 1, h - 1);
      fill(v, x + 1, y + 1, w - 2, h - 2);
    },
    // The glossy bar over a post: two shades with a hard join.
    bar(x, y, w, h) {
      const run = ctx.createLinearGradient(0, y, 0, y + h);
      [[0, 0.72], [0.5, 0.6], [0.52, 0.5], [1, 0.57]].forEach(([at, v]) => run.addColorStop(at, tone(v)));
      ctx.fillStyle = run;
      ctx.fillRect(x, y, w, h);
    },
    // Gives back how wide the line came out.
    write(text, x, y, size, { strength = 1, bold = false, link = false, align = 'left', room = 1e3 } = {}) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = align;
      const set = (px) => { ctx.font = `${bold ? 'bold ' : ''}${px}px ${SANS}`; return ctx.measureText(text).width; };
      let wide = set(size);
      if (wide > room) { set((size * room) / wide); wide = room; }
      const v = Math.round(strength * 255);
      ctx.fillStyle = link ? `rgb(0, 0, ${v})` : `rgb(${v}, 0, 0)`;
      ctx.fillText(text, x, y);
      ctx.globalCompositeOperation = 'source-over';
      return wide;
    },
    line(x, y, w, strength) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgb(${Math.round(strength * 255)}, 0, 0)`;
      ctx.fillRect(x, y, w, 1);
      ctx.globalCompositeOperation = 'source-over';
    },
  };
}

// Paints a post and gives back where its emoticons go, as points in the thread's pixels.
export function paintPost(ctx, post, scale, pale = false) {
  const { tall, sig } = post;
  const pen = penOf(ctx, scale, pale);
  const faces = [];
  pen.fill(0, 0, 0, WIDE, TALLEST);
  if (!pale) pen.cell(0.5, 0, 0, WIDE, BAR);
  pen.bar(pale ? 0 : 1, pale ? 0 : 1, WIDE - (pale ? 0 : 2), BAR - (pale ? 0 : 2));
  pen.cell(0.33, 0, BAR, MEMBER, tall - BAR);
  pen.cell(0.25, MEMBER, BAR, WIDE - MEMBER, tall - BAR - FOOT);
  pen.cell(0.36, MEMBER, tall - FOOT, WIDE - MEMBER, FOOT);
  // Where the face goes: a sunk frame.
  pen.cell(0.1, 10, BAR + 37, 66, 66, false);
  pen.write(`Today, ${post.at}`, 9, 13.5, 9.5, { room: 180 });
  pen.write(`#${post.number}`, 690, 13.5, 9.5, { bold: true, align: 'right' });
  pen.write(post.by, 10, BAR + 17, 12, { bold: true, link: post.rank === 'Moderator', room: MEMBER - 34 });
  pen.write(post.rank, 10, BAR + 30, 9, { strength: 0.75, room: MEMBER - 20 });
  pen.write(`Join Date: ${post.joined}`, 10, BAR + 124, 8, { strength: 0.65, room: MEMBER - 16 });
  pen.write(`Location: ${post.from}`, 10, BAR + 135, 8, { strength: 0.65, room: MEMBER - 16 });
  pen.write('Posts:', 10, BAR + 146, 8, { strength: 0.65, room: 27 });
  let y = post.text;
  for (const line of post.says) {
    const [words, face] = line.split(':woof:');
    const wide = pen.write(words, MEMBER + 12, y, 12, { room: 540 });
    if (face !== undefined) faces.push([MEMBER + 12 + wide + 10, y - 4.5]);
    y += 16;
  }
  if (post.note) pen.write(`(${post.note})`, MEMBER + 12, y, 10, { bold: true, link: true, room: 540 });
  // The rule between what is said and the signature.
  if (sig) pen.line(MEMBER + 12, sig.y - 8, 200, 0.35);
  // A picture that has not come: an empty frame, its corner mark and its name.
  if (sig?.kind === 'broken') {
    pen.cell(0.2, sig.x, sig.y, sig.w, sig.h, false);
    pen.cell(0.7, sig.x + 7, sig.y + 7, 13, 13);
    pen.write('x', sig.x + 13.5, sig.y + 17, 10, { bold: true, link: true, align: 'center' });
    pen.write('sig_final_REAL.gif', sig.x + 27, sig.y + 17.5, 10, { strength: 0.8, room: sig.w - 34 });
    pen.write('3 of 412 kb', sig.x + 27, sig.y + 33, 9, { strength: 0.55, room: sig.w - 34 });
  }
  let x = MEMBER + 12;
  for (const name of ['profile', 'pm', 'search', 'buddy']) x += pen.write(name, x, tall - 7, 9, { link: true, strength: 0.8, room: 60 }) + 15;
  const quoted = pen.write('quote', 690, tall - 7, 9, { bold: true, link: true, align: 'right', room: 50 });
  pen.write('report this post', 690 - quoted - 18, tall - 7, 9, { link: true, strength: 0.8, align: 'right', room: 110 });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return faces;
}

// The strip under the newest post: which page this is, and who is about.
export function paintStrip(ctx, n, scale, pale = false) {
  const pen = penOf(ctx, scale, pale);
  const pages = pageOf(n);
  pen.fill(0, 0, 0, WIDE, STRIP);
  pen.cell(0.36, 0, 0, WIDE, STRIP);
  let x = 10;
  const box = (text, on) => {
    pen.cell(on ? (pale ? 0.33 : 0.7) : 0.25, x, 4, 19, 17, !on);
    pen.write(text, x + 9.5, 16.5, 9.5, { bold: on, link: !on, align: 'center', room: 16 });
    x += 22;
  };
  x += pen.write(`Page ${pages} of ${pages}`, x, 16.5, 9.5, { room: 90 }) + 10;
  if (pages > 1) box('<', false);
  for (let p = Math.max(1, pages - 3); p <= pages; p++) box(String(p), p === pages);
  const guests = 2 + (n % 3);
  pen.write(`${guests + 1} users browsing this topic: ${guests} guests and you`, 690, 16.5, 9.5, { strength: 0.75, align: 'right', room: 380 });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---- lettering in single dots ----------------------------------------------------------------

// The dot-matrix font set as small type was: each letter only as wide as it is. Gives how wide
// the line comes out; `ctx` may be left out to measure.
export function dots(ctx, text, x, y) {
  let left = x;
  for (const character of text) {
    if (character === ' ') { left += 3; continue; }
    const rows = [...glyphOf(character)];
    const used = rows.reduce((all, bits) => all | bits, 0);
    const lit = (c) => (used >> (GLYPH_WIDTH - 1 - c)) & 1;
    let from = 0;
    let to = GLYPH_WIDTH - 1;
    while (from < to && !lit(from)) from++;
    while (to > from && !lit(to)) to--;
    if (ctx) rows.forEach((bits, r) => { for (let c = from; c <= to; c++) if ((bits >> (GLYPH_WIDTH - 1 - c)) & 1) ctx.fillRect(left + c - from, y + r, 1, 1); });
    left += to - from + 2;
  }
  return left - x - 1;
}

// The lines set in dots, one to a row of a small canvas, each ROW tall: red is the letters,
// green the letters with an edge a dot wide round them. The first are the strips' own (the
// `bars` signature has one to a band) and stand against the canvas's right edge.
export const STRIPS = [
  'POST ENJOYER', '$$$ MONEYBAGS $$$', 'WIKI MAINTAINER', 'NEVER LEAVES CD', 'LUESER', 'TEAM YETI', 'LUESHI POSTER', 'TAG MAINTAINER',
  'HE STAND RIGHT THERE', 'LISTEN HERE STEAKHEAD', 'DUDE TOOK A SWORD A TASER MADE', 'WANNA SEE A DEAD ALIEN', 'BLANKPOSTER', 'BLANKQUOTER', 'GAYMER', 'RIKASA APPRECIATOR',
];
export const LINES = [
  ...STRIPS, 'v7 final final 2', 'do not hotlink', 'rendered in 4 hours', 'grey carpet', 'sunbeam2k // made of light', 'curve_tool - 100% scalable',
  'nightwyrm', 'drawn with a mouse', 'eyedropper',
];
export const ROW = 12;
export const LINE_WIDE = 256;
export function paintLines(ctx, w, h) {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);
  LINES.forEach((line, i) => {
    const x = i < STRIPS.length ? LINE_WIDE - 2 - dots(null, line, 0, 0) : 2;
    ctx.fillStyle = 'rgb(0, 255, 0)';
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) dots(ctx, line, x + dx, i * ROW + 1 + dy);
    ctx.fillStyle = 'rgb(255, 255, 0)';
    dots(ctx, line, x, i * ROW + 1);
  });
}
export const lineOf = (text) => LINES.indexOf(text);
export const widthOf = (text) => dots(null, text, 0, 0);

// ---- the members' faces ------------------------------------------------------------------------

// Sixteen dots square each, in the order of the members' `face` numbers.
export const FACE = 16;
const INKS = {
  k: '#0b0d12', d: '#454b55', g: '#7d848f', s: '#b9c4d0', w: '#ffffff', r: '#e0302a', o: '#ff8a2e', y: '#ffd83a', G: '#4cc35a', b: '#3d7ff0', c: '#58d6e8', p: '#8f4fe0',
};
export const FACES = [
  // A sea urchin, or a render of one.
  ['.......w', '.s.....w.....s', '..s....s....s', '...s.wwwww.s', '....wwwwwss', '...wwwssssss', '...wsssssssss', 'wwsscccccccssssw', '...kkkkkkkkkk', '...kddddddddk', '...ddgggggddd', '....ddgggdd', '...s.ddddd.s', '..s....s....s', '.s.....s.....s', '.......s'],
  // A square of carpet, disappointed.
  ['', '.gdgdgdgdgdgdgd', '.dgdgdgdgdgdgdg', '.gdgdgdgdgdgdgd', '.dgkkdgdgdkkgdg', '.gdkkgdgdgkkdgd', '.dgkkdgdgdkkgdg', '.gdgdgdgdgdcdgd', '.dgdgdgdgdgcgdg', '.gdgdkkkkkgddgd', '.dgdkgdgdgkgdcg', '.gdgdgdgdgdgdgd', '.dgdgdgdgdgdgdg', '.g.g.g.g.g.g.g', '.d.d.d.d.d.d.d', ''],
  // The sun, in sunglasses.
  ['.......y', '..y....y....y', '...y.......y', '.....yyyyy', '....yyyyyyy', '...yyyyyyyyy', '..kkkkkkkkkkk', 'yy.kkwkykkwk.yy', '...kkkyyykkk', '...yyyyyyyyy', '....yyyyyky', '.....okkko', '...y.......y', '..y....y....y', '.......y', ''],
  // A curve with its handles out.
  ['', '...bbbbbbbbbb', '.www..oo...www', '.wbw.o..o..wbw', '.www.o..o..www', '....o....o', '....o....o', '...o......o', '...o......o', '..o........o', '..o........o', '.www......www', '.wow......wow', '.www......www', '', ''],
  // A dragon, from the side.
  ['.........pp', '.d......pppp.d', '.dd....ppppppd', '..dd..ppywppppp', '..ppp.pppppppppp', '..pppppppp.wpwpw', '...pppppp', '....ppppp..rr', '..p.ppppppprroo', '.pp.ppsppp...ro', 'pp..psssppp', 'p...pssssppp', 'pp..ppssppp', '.ppppppppppp', '...pp...pp', '..dd...dd'],
  // An eye over the colours it has picked.
  ['', '.....kkkkkk', '...kkwwwwwwkk', '..kwwwccccwwwk', '.kwwwccccccwwwk', 'kwwwccckwkccwwwk', 'kwwwccckkkccwwwk', '.kwwwccccccwwwk', '..kwwwccccwwwk', '...kkwwwwwwkk', '.....kkkkkk', '', '.rr.oo.yy.GG.bb', '.rr.oo.yy.GG.bb', '', ''],
  // A kettle, on.
  ['', '', '......kk', '.....kkkk', '...ssssssss', 'k.sswsssssss.kk', 'kksswssssssskk.k', '.kswsssssssg...k', '..swsssssssg..k', '..swsssssssgkk', '..gsssssssgg', '..ggggggggg', '...kkkkkkk', '...oyooyoo', '....o..o', ''],
  // An hourglass.
  ['', '..oooooooooooo', '....w......w', '....wyyyyyyw', '....wyyyyyyw', '.....wyyyyw', '......wyyw', '.......ww', '......w.yw', '.....w..y.w', '....w...y..w', '....w..yyy.w', '....wyyyyyyw', '..oooooooooooo', '', ''],
  // Nobody in particular.
  ['', '.....gggggg', '....gggggggg', '...gggwwwwggg', '...ggwggggwgg', '...gggggwwggg', '....gggwgggg', '....gggggggg', '.....ggwggg', '......gggg', '...gggggggggg', '..gggggggggggg', '.gggggggggggggg', '.gggggggggggggg', '.gggggggggggggg', ''],
];
export function paintFaces(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  FACES.forEach((rows, i) => rows.forEach((row, y) => [...row].forEach((ink, x) => {
    if (!Object.hasOwn(INKS, ink)) return;
    ctx.fillStyle = INKS[ink];
    ctx.fillRect(i * FACE + x, y, 1, 1);
  })));
}
