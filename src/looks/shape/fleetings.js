// A split-flap board that announces the music. Every line is a stretch of the spectrum on its
// way somewhere: its live flap stands as high as it is loud on the frame it is heard, and the
// past goes off to the right, flap by flap, each leaf falling over to what its neighbour
// showed. The great row spells out where the loudest of them is going, and its letters are
// filled, one to a stretch, as high as the music is now. A drop turns the whole board over
// once, in a wave across it, to its other face.
import { CanvasTexture, Group, LinearFilter, LinearMipmapLinearFilter } from 'three/webgpu';
import { abs, clamp, cos, float, floor, int, max, min, mix, mod, pow, select, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { FIRST, FOURTH, SECOND, artOn, cover, plateAt } from '../print/poster.js';
import { letter, measure } from '../print/lettering.js';
import {
  BOUNCE, CHARACTERS, DESTINATIONS, GIANT, LANDS, LETTER, LIVE, NAMES, NOWHERE, PAST, REMARK, REMARKS, flapOf, flapsFor, loudestOf, remarkFor,
} from '../print/fleetings-plan.js';

const MOST = 900;
// Seconds a leaf takes to turn over, and how long after its left-hand neighbour a letter starts.
const TURNS = 0.32;
const AFTER = 0.028;
// Rows of sound to one flap of the past, and the least time between two turns of one: a third
// of a second, because a board that flickers any faster is hard on the eyes.
const ROWS = 16;
const LEAST = 0.33;
// The past is bent by this power, because the loudest moment in a third of a second is
// nearly always loud, and a board that is full says nothing.
const BENT = 2.1;
// A bar goes by even steps, this many to its reach.
const STEPS = 12;
// The slats in a great flap that has no letter.
const LADDER = 16;
// Seconds a line, its remark and the great row stay as they are at the least.
const STAYS = 3.2;
const SAYS = 1.6;
const HOLDS = 2.4;
// A line that has made less than this, 0 to 1, has made nothing.
const NOTHING = 0.06;
// A drop's wave: the seconds it takes to cross the board, and the least time between two.
const CROSSES = 0.7;
const RESTS = 4;
// The sheet of characters: how many across, and the size of one in pixels.
const ACROSS = 8;
const [WIDE, HIGH] = [232, 400];

function characterSheet() {
  const down = Math.ceil(CHARACTERS.length / ACROSS);
  const canvas = document.createElement('canvas');
  canvas.width = WIDE * ACROSS;
  canvas.height = HIGH * down;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  [...CHARACTERS].forEach((character, i) => {
    if (character === ' ') return;
    const size = HIGH * 0.7;
    const long = measure(character, { size, face: 'tight', weight: 0.17 });
    const fits = Math.min(1, (WIDE * 0.76) / long);
    ctx.save();
    ctx.translate(((i % ACROSS) + 0.5) * WIDE, (Math.floor(i / ACROSS) + 0.85) * HIGH);
    ctx.scale(fits, 1);
    letter(ctx, character, { x: -long / 2, y: 0, size, face: 'tight', weight: 0.17 });
    ctx.restore();
  });
  const made = new CanvasTexture(canvas);
  made.minFilter = LinearMipmapLinearFilter;
  made.magFilter = LinearFilter;
  made.anisotropy = 4;
  return { texture: made, down };
}

export default {
  name: 'fleetings',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, ink, light, signals, u } = c;
    const group = new Group();
    const page = createPage(c);
    const { px } = page;
    const lines = DESTINATIONS.length;
    const ears = createEars(lines, { keeps: 4 });
    const fine = createEars(NAMES, { keeps: 4 });
    const time = uniform(0);
    const characters = characterSheet();

    // ---- the two faces of the board ----
    const luma = (rgb) => rgb.dot(vec3(0.2126, 0.7152, 0.0722));
    const frame = mix(background.mul(0.3), mix(background, ink, 0.3), light);
    const plainFace = mix(background.add(0.04), mix(background, vec3(1), 0.65), light);
    // The other face is the first colour, with whatever stands out on it.
    const deep = mix(background.mul(0.3), ink.mul(0.6), light);
    const onOther = select(luma(stops[0]).greaterThan(0.17), deep, vec3(1));
    // Flat inks, never mixed: quiet, louder and loudest.
    const heat = (level) => select(level.lessThan(0.45), stops[0], select(level.lessThan(0.8), stops[1], stops[2]));
    const faceOf = (other) => mix(plainFace, stops[0], other);
    const inkOf = (other) => mix(ink, onOther, other);
    const barOf = (level, other) => mix(heat(level), select(level.lessThan(0.8), onOther, stops[2]), other);

    const characterAt = (n, at) => {
      const cell = vec2(mod(n, ACROSS), floor(n.div(ACROSS)));
      const uv = cell.add(vec2(clamp(at.x, 0.01, 0.99), clamp(at.y, 0.01, 0.99).oneMinus())).div(vec2(ACROSS, characters.down));
      return texture(characters.texture, vec2(uv.x, uv.y.oneMinus())).a;
    };

    group.add(page.sheet(() => frame, { order: 0 }));

    // ---- the flaps ----
    // a = (what it showed, what it shows, when it turns, which face it had + 2 * the one it has),
    // b = (what kind it is, the line, the column, 0). What is shown is a character's number, or
    // for the past a level.
    const flaps = page.marks(MOST, {
      order: 2,
      colour: ({ from, size, at, a, b }) => {
        const kind = floor(b.x.add(0.5)).toVar();
        const is = (n) => kind.equal(n);
        const turn = floor(a.w.add(0.5)).toVar();
        const [had, has] = [mod(turn, 2), floor(turn.div(2))];
        const reach = u.peak.div(0.6).clamp(0.3, 1.15);
        // The live flap does not turn: it is as high as it is loud at once.
        const live = ears.step(int(b.y.add(0.5).max(0))).toVar();
        const own = fine.step(int(b.z.add(0.5).min(NAMES - 1))).toVar();

        // How far over the leaf is: `fallAt` in fleetings-plan.js.
        const gone = clamp(time.sub(a.z).div(TURNS), 0, 1).toVar();
        const landed = clamp(gone.sub(LANDS).div(1 - LANDS), 0, 1);
        const fallen = select(gone.lessThan(LANDS), pow(gone.div(LANDS), 2.2), sin(landed.mul(Math.PI)).mul(landed.oneMinus()).mul(BOUNCE).oneMinus()).toVar();
        const angle = fallen.mul(Math.PI).toVar();
        const upper = at.y.greaterThan(0.5);
        const off = abs(at.y.sub(0.5)).toVar();
        const leaf = abs(cos(angle)).mul(0.5).toVar();
        const early = fallen.lessThan(0.5);
        const onLeaf = off.lessThan(leaf).and(select(upper, early, early.not())).toVar();
        // On the leaf the picture is squeezed towards the hinge, and a little wider as it comes nearer.
        const near = sin(angle).mul(0.1).add(1);
        const q = select(onLeaf, vec2(at.x.sub(0.5).div(near).add(0.5), off.div(max(leaf, 1e-3)).mul(0.5).mul(select(upper, float(1), float(-1))).add(0.5)), at).toVar();
        // The new top is behind the falling leaf, and the old bottom is under it until it lands.
        const fresh = select(onLeaf, early.not(), upper);
        const shown = select(fresh, a.y, a.x).toVar();
        const other = select(fresh, has, had).toVar();

        const face = faceOf(other);
        const isBar = is(PAST).or(is(LIVE));
        const level = select(is(LIVE), live, shown).toVar();
        const high = floor(level.mul(STEPS).add(0.5)).div(STEPS).mul(reach).min(1);
        const bar = cover(abs(q.y.sub(0.5)).sub(high.mul(0.47)).mul(size.y), px).mul(select(high.greaterThan(0.02), float(1), float(0)));
        const barred = mix(face, select(is(LIVE), select(level.greaterThan(0.8), barOf(level, other), inkOf(other)), barOf(level, other)), bar);
        // A great letter is filled from the foot as high as its own stretch is loud.
        const filled = cover(q.y.sub(own.mul(reach).mul(0.72).add(0.14)).mul(size.y), px);
        const lettered = select(is(GIANT), mix(inkOf(other), mix(heat(own), stops[2], other), filled), select(is(REMARK), mix(stops[0], onOther, other), inkOf(other)));
        // Where the great row has no letter it is a ladder of slats, lit as far up.
        const rung = floor(q.y.mul(LADDER)).add(0.5).div(LADDER).toVar();
        const slat = cover(max(abs(q.y.sub(rung)).sub(0.3 / LADDER).mul(size.y), abs(q.x.sub(0.5)).sub(0.33).mul(size.x)), px).mul(select(abs(rung.sub(0.5)).lessThan(0.36), float(1), float(0)));
        const rungInk = select(rung.lessThan(own.mul(reach).mul(0.72).add(0.12)), mix(heat(own), onOther, other), mix(face, inkOf(other), 0.1));
        const ladder = mix(face, rungInk, slat.mul(select(is(GIANT).and(shown.lessThan(0.5)), float(1), float(0))));
        const written = mix(ladder, lettered, select(isBar, float(0), characterAt(select(isBar, float(0), shown), q)));
        const rgb = select(isBar, barred, written).toVar();

        // The two halves are two tones, each rounded off towards its far edge; the leaf goes
        // dark as it comes edge on, and throws a shadow on the half it is falling to.
        const tone = select(upper, off.mul(0.22).add(1.02), off.mul(-0.3).add(0.88));
        const edgeOn = select(onLeaf, sin(angle).mul(0.62).oneMinus(), float(1));
        const reachDown = select(early, fallen.mul(2), float(1)).toVar();
        const cast = select(onLeaf.or(upper), float(0), smoothstep(leaf, leaf.add(0.22), off).oneMinus().mul(reachDown).mul(sin(angle)).mul(0.75));
        const revealed = select(upper.and(onLeaf.not()), smoothstep(leaf, leaf.add(0.3), off).oneMinus().mul(sin(angle)).mul(0.5), float(0));
        const lit = rgb.mul(tone).mul(edgeOn).mul(max(cast, revealed).oneMinus());

        // The slot between the halves, with the axle's ends in it, and the rim that catches the light.
        const slot = cover(abs(from.y).sub(max(px.mul(0.6), size.y.mul(0.006))), px);
        const side = size.x.mul(0.5).sub(abs(from.x));
        const axle = cover(max(side.sub(size.y.mul(0.022).min(size.x.mul(0.06))), abs(from.y).sub(size.y.mul(0.055))), px);
        const lip = cover(abs(size.y.mul(0.5).sub(from.y).sub(px.mul(1.2))).sub(px.mul(0.4)), px).mul(0.2);
        const cut = min(size.x.mul(0.07), size.y.mul(0.05));
        const d = plateAt(from, size.mul(0.5), vec4(cut));
        return vec4(mix(mix(lit, vec3(1), lip), frame.mul(0.6), max(slot, axle)), cover(d, px));
      },
    });
    group.add(flaps.mesh);

    // The frame the flaps are set in, and what is painted on it.
    const art = artOn(c, page, (pen) => {
      const e = pen.aspect / 2;
      const tall = pen.aspect < 1.1;
      const edge = tall ? 0.022 : 0.034;
      pen.ink(FOURTH).text('FLEETINGS', -e + edge, 0.4545, tall ? 0.02 : 0.026, { face: 'wide', weight: 0.2 });
      if (!tall) {
        pen.text('DO NOT LOOK', -e + 0.47, 0.4545, 0.0115);
        pen.decal('arrowlong', e - 0.42, 0.4695, 0.0145, [FIRST, FOURTH, SECOND]);
      }
      pen.ink(FIRST).text('APPROACHING AZIMUTH', -e + edge, -0.4855, 0.0105);
      if (!tall) pen.ink(FOURTH).text('ILLUCIDATES GODHEAD SEVERING APTITUDE', e - edge - 0.312, -0.4855, 0.0105);
    }, { inks: [stops[0], stops[1], stops[2], ink], order: 1 });
    group.add(art.mesh);

    // ---- working the flaps ----
    let cells = [];
    let laid = 0;
    let clock = 0;
    let other = 0;
    const of = (kind, line) => cells.filter((cell) => cell.kind === kind && cell.line === line);
    const put = (cell) => flaps.set(cell.i, { x: cell.x, y: cell.y, w: cell.w, h: cell.h, a: [cell.from, cell.to, cell.start, cell.had + 2 * cell.has], b: [cell.kind, Math.max(0, cell.line), cell.column, 0] });
    // Turns one flap over to `to`, `later` seconds from now, but never sooner than LEAST after
    // it last turned; one still waiting to turn only changes what it will turn to. With `force`
    // it turns over even to what it shows already, onto the face the board now has.
    function flip(cell, to, later = 0, force = false) {
      if (cell.to === to && !force) return;
      if (cell.start <= clock) {
        cell.from = cell.to;
        cell.had = cell.has;
        cell.start = Math.max(clock + later, cell.start + LEAST);
      } else if (force) cell.start = Math.max(clock + later, cell.start);
      cell.to = to;
      if (force) cell.has = other;
      put(cell);
    }
    const spell = (row, words) => row.forEach((cell, i) => flip(cell, flapOf(words[i] ?? ' '), i * AFTER));

    const board = DESTINATIONS.map(() => ({ stop: 0, since: STAYS, now: 0, before: 0, mean: 0, rank: 0, still: 0, says: '', said: SAYS, past: [] }));
    let rows = [];
    let great = [];
    let hands = [];
    let shown = 1;
    let held = -1;
    let heldFor = HOLDS;
    let told = '';
    let minute = -1;

    function lay(aspect) {
      if (laid === aspect) return;
      laid = aspect;
      cells = flapsFor(aspect).slice(0, MOST).map((flap, i) => ({ ...flap, i, from: 0, to: 0, start: -9, had: other, has: other }));
      cells.forEach(put);
      flaps.count(cells.length);
      rows = board.map((_, line) => ({ name: of(LETTER, line), past: of(PAST, line), remark: of(REMARK, line) }));
      great = of(GIANT, -1);
      hands = of(LETTER, -2);
      board.forEach((line, i) => {
        spell(rows[i].name, DESTINATIONS[i][line.stop]);
        spell(rows[i].remark, REMARKS[line.says] ?? '');
      });
      heldFor = HOLDS;
      told = '';
      minute = -1;
    }

    // One step of the past: every flap takes what its left-hand neighbour showed.
    function stepOn() {
      board.forEach((line) => {
        line.now **= BENT;
        line.mean += (line.now - line.mean) * 0.25;
      });
      board.forEach((line, i) => {
        line.rank = board.filter((each) => each.mean > line.mean).length;
        line.past.unshift(Math.round(line.now * STEPS) / STEPS);
        const { past } = rows[i];
        line.past.length = Math.min(line.past.length, 200);
        const many = Math.max(1, Math.round(past.length * shown));
        past.forEach((cell, k) => flip(cell, k < many ? line.past[k] ?? 0 : 0, k * 0.004));
        const says = remarkFor(line);
        if (says !== line.says && line.said > SAYS) {
          line.says = says;
          line.said = 0;
          spell(rows[i].remark, REMARKS[says]);
        }
        line.before = line.now;
        line.now = 0;
      });
    }

    let seen = 0;
    let stepped = 0;
    let rested = RESTS;
    return [{
      object: group,
      setRows: (many) => { shown = Math.min(1, many / 100); },
      frame: ({ dt }, ridge) => {
        page.frame();
        art.fit();
        ears.update(ridge, dt);
        fine.update(ridge, dt);
        clock += dt;
        time.value = clock;
        rested += dt;
        lay(c.resolution.value.x / Math.max(1, c.resolution.value.y));

        board.forEach((line, i) => {
          line.now = Math.max(line.now, ears.now[i]);
          line.still = ears.now[i] > NOTHING ? 0 : line.still + dt;
          line.said += dt;
          line.since += dt;
        });
        const cuts = ridge?.cuts ?? 0;
        if ((cuts - seen >= ROWS || cuts < seen) && clock - stepped >= LEAST) {
          seen = cuts;
          stepped = clock;
          stepOn();
          // Whichever line is loud and has been going to one place longest is sent to another.
          const next = board.reduce((a, b) => (b.since > a.since ? b : a));
          if (next.since > STAYS * 2 && next.before > 0.6) {
            const i = board.indexOf(next);
            next.stop = (next.stop + 1) % DESTINATIONS[i].length;
            next.since = 0;
            spell(rows[i].name, DESTINATIONS[i][next.stop]);
          }
        }

        heldFor += dt;
        if (heldFor > HOLDS) {
          const quiet = board.every((line) => line.still > 1.5);
          held = quiet ? -1 : loudestOf(board.map((line) => line.mean), held);
          const words = held < 0 ? NOWHERE : DESTINATIONS[held][board[held].stop];
          if (words !== told) {
            told = words;
            heldFor = 0;
            spell(great, words);
          }
        }

        const now = new Date();
        if (now.getMinutes() !== minute) spell(hands, `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
        minute = now.getMinutes();

        if (signals.drop.value > 0.95 && rested > RESTS) {
          rested = 0;
          other = 1 - other;
          board.forEach((line, i) => { line.stop = (line.stop + 1) % DESTINATIONS[i].length; line.since = 0; });
          const e = laid / 2;
          told = held < 0 ? NOWHERE : DESTINATIONS[held][board[held].stop];
          for (const cell of cells) {
            const named = cell.kind === LETTER && cell.line >= 0 ? DESTINATIONS[cell.line][board[cell.line].stop] : null;
            const words = cell.kind === GIANT ? told : named;
            flip(cell, words ? flapOf(words[cell.column] ?? ' ') : cell.to, ((cell.x + e) / laid) * CROSSES + (0.5 - cell.y) * 0.12, true);
          }
          heldFor = 0;
          // Nothing else turns until the wave has gone by.
          stepped = clock + CROSSES + AFTER;
        }
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        fine.dispose();
        art.dispose();
        characters.texture.dispose();
      },
    }];
  },
};
