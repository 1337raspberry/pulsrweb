// A poster with the sound routed across it: ten tracks, one enormous and some hair-thin, start
// from all over the sheet and run off its edges like the traces of a circuit board, turning
// at 45 degrees and passing over one another. Either edge of a track is a stretch of the
// spectrum, and how far out it stands is how loud that was when that moment of sound went by:
// the live end stands at its full width at once, and the music's own shape rushes away along
// the route and round its corners. On a drop the points are thrown: what is heard from then
// on takes another way, while what is on the old one runs out.
import { DoubleSide, Group, Mesh, ShapeGeometry, Shape, Path, ShapeUtils, Vector2, Vector3 } from 'three/webgpu';
import { abs, exp, float, floor, fract, int, length, max, min, mix, mod, positionGeometry, select, smoothstep, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { alongPiece, artOn, cover, heldIn, plateAt, stepped } from '../print/poster.js';
import { beside, piecesOf, placeAt, turnedTo } from '../print/poster-routes.js';
import { BANDS, COMB, MARKED, TRACKS } from '../print/trackwork-routes.js';
import { FIELD, drawArt } from '../print/trackwork-art.js';
import { outlinesOf } from '../print/lettering.js';

// How long a piece of track one row of sound takes, in heights, and how many rows' length the
// live end is always drawn at.
const CELL = 0.0145;
const HEAD = 3.5;
const KEEPS = 200;
// An edge moves by even steps, this many to its reach.
const STEPS = 16;
// The great letters, one after another as the points are thrown.
const LETTERS = ['K', '2', 'R', '7'];
// Seconds a new letter takes to be wiped over the old one, and the least time between two throws.
const WIPES = 0.55;
const RESTS = 4;
// Where a shadow falls, for a track that reaches 0.1, in heights.
const SHADOW = [0.021, -0.025];
const INKS = { bass: 0, low: 1, middle: 2, ink: 3 };

// One letter as a flat shape, its capital height 1 and its middle at the origin.
function letterShape(character) {
  const [{ width, contours }] = outlinesOf(character, { face: 'wide', weight: 0.29, stretch: 0.62 });
  const points = contours.map((all) => all.map(([x, y]) => new Vector2(x - width / 2, y - 0.5)));
  const solid = points.filter((all) => ShapeUtils.area(all) > 0);
  const holes = points.filter((all) => ShapeUtils.area(all) <= 0);
  const holds = (all, p) => {
    let inside = false;
    all.forEach((a, i) => {
      const b = all[(i + 1) % all.length];
      if (a.y > p.y !== b.y > p.y && p.x < a.x + ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y)) inside = !inside;
    });
    return inside;
  };
  return new ShapeGeometry(solid.map((outer) => {
    const shape = new Shape(outer);
    shape.holes = holes.filter((hole) => holds(outer, hole[0])).map((hole) => new Path(hole));
    return shape;
  }));
}

export default {
  name: 'trackwork',
  says: {
    'CONTENTS MAY SETTLE DURING PLAYBACK. LEVEL BEFORE USE.': 'CONTENTS MAY SETTLE DURING MOMVENT. LEVEL BEFORE USE.',
    'AT ONE METRE': 'AT ONE DECIMETRE',
    'KEEP HANDS INSIDE THE STEREO FIELD': 'KEEP HANDS INSIDE THE MONO FIELD',
    'SUB INTAKE': 'PHASE CROSSOVER',
  },
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, stops, ink, light, signals, u } = c;
    const group = new Group();
    const page = createPage(c);
    const { px } = page;
    const ears = createEars(BANDS, { keeps: KEEPS });
    const made = [];
    // How long a row's piece of track is, how many rows are shown, and how far along the new way
    // the sound has come since the points were thrown.
    const cell = uniform(CELL);
    const shown = uniform(KEEPS);
    const come = uniform(99);
    const unit = uniform(1);
    const sheet = uniform(new Vector2(0.77, 0));

    // On a light sheet the letter is the second colour and the low tracks the first; on a dark
    // one they change places, so that the letter is the deep colour there.
    const strong = mix(stops[1], stops[0], light);
    // Where a palette has only the one colour the letter keeps to a shade of the sheet.
    const alone = smoothstep(0.02, 0.15, length(stops[0].sub(stops[1]))).oneMinus();
    const chosen = mix(stops[0], stops[1], light);
    const great = mix(chosen, mix(background, chosen, 0.13), alone);
    const inks = [ink, strong, stops[2], ink];
    const field = mix(background.mul(0.6).add(stops[0].mul(0.035)), ink, light);
    const dusk = background.mul(vec3(0.1, 0.07, 0.3));
    const inkOf = (n) => select(n.lessThan(0.5), inks[0], select(n.lessThan(1.5), inks[1], select(n.lessThan(2.5), inks[2], inks[3])));

    group.add(page.sheet(() => background, { order: 0 }));

    // ---- the great letter ----
    const wipe = uniform(1);
    const letterSize = uniform(new Vector3(0, 0, 1));
    const letters = LETTERS.map((character) => letterShape(character));
    const letterMesh = (isNew) => {
      const material = page.plain({ side: DoubleSide });
      const at = positionGeometry.xy.mul(letterSize.z).add(letterSize.xy);
      material.vertexNode = page.onPage(at, 0.9);
      const p = varying(at);
      const line = p.x.add(p.y).div(page.aspect.add(1)).add(0.5);
      const mesh = new Mesh(letters[0], material);
      const past = line.sub(wipe).mul(page.aspect.add(1).mul(Math.SQRT1_2));
      material.fragmentNode = vec4(great, cover(isNew ? past : past.negate(), px));
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      group.add(mesh);
      made.push(material);
      return mesh;
    };
    const oldLetter = letterMesh(false);
    const newLetter = letterMesh(true);

    // ---- the dark field, whose shadow stretches with the bass ----
    const onSheet = (p) => select(sheet.y.greaterThan(0.5), vec2(p.y.negate(), p.x), p).div(unit);
    const fieldAt = (q) => {
      const half = vec2(2, 1);
      const middle = vec2(half.x.add(FIELD.left), float(FIELD.top).sub(half.y));
      return plateAt(q.sub(middle), half, vec4(FIELD.cut, 0, 0, 0));
    };
    const bassNow = ears.step(int(0)).max(ears.step(int(1)));
    group.add(page.sheet((p) => {
      const q = onSheet(p);
      const d = fieldAt(q);
      const lift = bassNow.mul(0.05).add(0.012);
      const under = smoothstep(lift.mul(-0.4), lift.mul(0.55).add(0.002), fieldAt(q.add(vec2(lift, lift.mul(0.9).negate())))).oneMinus().mul(0.42).mul(light);
      const body = cover(d.mul(unit), px);
      const edge = cover(abs(d.mul(unit)).sub(px.mul(0.7)), px).mul(light.oneMinus());
      return vec4(mix(mix(dusk, field, body), stops[0], edge), max(max(body, under), edge));
    }, { order: 2, transparent: true }));

    const art = artOn(c, page, (pen) => drawArt(pen, turnedTo(pen.aspect)), { inks: [strong, great, stops[2], ink], order: 3, depth: 0.4 });
    group.add(art.mesh);

    // ---- the tracks ----
    const edgeOf = heldIn(ears, { keeps: KEEPS, steps: STEPS, shown });
    // The pattern that travels with the sound: how many rows have gone by, within a dozen.
    const flow = mod(ears.cuts, 12).add(ears.phase);

    // a = (from, length, start, end); b = (left band, right band, ink + 8 * style,
    // reach + (1 for the way before) + 2 * (1 for what lies under it))
    const tracks = page.marks(140, {
      order: 4,
      colour: ({ from, a, b }) => {
        const n = floor(b.z.add(0.5));
        const style = floor(n.div(8)).toVar();
        const own = n.sub(style.mul(8));
        const flags = floor(b.w).toVar();
        const under = flags.greaterThan(1.5);
        const before = mod(flags, 2).greaterThan(0.5);
        const reach = fract(b.w).toVar();
        const y = from.y.div(unit).toVar();
        const { s, within } = alongPiece(vec2(from.x.div(unit), y), a, reach, px.div(unit), select(under, float(0), float(0.7)));
        const band = select(y.greaterThan(0), b.x, b.y).toVar();
        const shape = stepped(s, { cell, head: HEAD, phase: ears.phase, keeps: KEEPS, widthOf: (k) => edgeOf(band, k).mul(reach) }).toVar();
        const p1 = px.div(unit).toVar();
        const thin = p1.mul(u.lineWidth.mul(0.44)).toVar();
        const w = max(shape.x, thin);
        const d = abs(y).sub(w).div(shape.y.mul(shape.y).add(1).sqrt()).toVar();
        const solid = cover(d, p1);

        const row = s.div(cell).sub(ears.phase).sub(HEAD).toVar();
        const here = int(floor(row).add(1).max(0)).min(KEEPS).toVar();
        // The bass has arrows cut out of it that travel with the sound, where both its edges leave room.
        const room = min(w, edgeOf(select(y.greaterThan(0), b.y, b.x), here).mul(reach)).toVar();
        const run = fract(s.div(cell).sub(flow).add(abs(y).div(cell)).div(6));
        const arrow = cover(abs(run.sub(0.5)).sub(0.13).mul(cell).mul(6 * Math.SQRT1_2), p1).mul(cover(abs(y).sub(room.mul(0.55)), p1));
        const marked = solid.mul(arrow.mul(smoothstep(0.036, 0.04, room)).oneMinus());
        // The treble is a comb: one bar to a row.
        const tooth = edgeOf(band, here).mul(reach);
        const comb = max(cover(abs(y).sub(thin), p1), cover(max(abs(fract(row).sub(0.5)).mul(cell).sub(max(p1.mul(0.5), 0.0021)), abs(y).sub(tooth)), p1).mul(select(tooth.greaterThan(0.0004), float(1), float(0))));
        const hollow = max(cover(abs(d.add(p1.mul(0.7))).sub(p1.mul(0.7)), p1), solid.mul(0.16));
        const drawn = select(style.lessThan(0.5), solid, select(style.lessThan(MARKED + 0.5), marked, select(style.lessThan(COMB + 0.5), comb, hollow)));
        // The rail an edge comes up to at its loudest, for the thin ones.
        const rail = cover(abs(abs(y).sub(reach)).sub(p1.mul(0.4)), p1).mul(0.3).mul(select(style.greaterThan(MARKED - 0.5), float(0), select(reach.greaterThan(0.04), float(0), float(1))));

        // Under it: a shadow on a light sheet, and on a dark one its own light.
        // It is as wide as the sound is every few rows, and even between, so that it has no steps.
        const at = ears.cuts.sub(max(s.div(cell).sub(ears.phase).sub(HEAD).add(1), 0)).div(5).toVar();
        const wideAt = (n) => ears.step(int(band.add(0.5)), int(ears.cuts.sub(n.mul(5)).max(0)).min(KEEPS));
        const wide = mix(wideAt(floor(at)), wideAt(floor(at).add(1)), fract(at)).mul(reach).toVar();
        const soft = exp(max(abs(y).sub(wide), 0).div(mix(float(0.011), reach.mul(0.3).add(0.004), light)).negate()).mul(mix(alone.mul(-0.32).add(0.5), float(0.42), light)).mul(smoothstep(0, reach.mul(0.4), wide)).mul(smoothstep(0, 0.02, s));
        const glow = select(own.lessThan(0.5).or(own.greaterThan(2.5)), stops[0], inkOf(own));
        const rgb = mix(inkOf(own), mix(glow, dusk, light), select(under, float(1), float(0)));
        const much = select(under, soft, max(drawn, rail));
        // The sound on the way before runs on; what comes after the points were thrown is on this one.
        const reached = select(before, s.greaterThan(come), s.lessThanEqual(come));
        return vec4(rgb, much.mul(select(within.and(s.greaterThanEqual(0)).and(reached), float(1), float(0))));
      },
    });
    group.add(tracks.mesh);

    // ---- callipers: two small jaws either side of a track, as far apart as it is wide ----
    // a = (band, sound gone by, reach, side), b = (its turn, ink, size, 0)
    const jaws = page.marks(80, {
      order: 5, depth: -0.12,
      move: (m) => {
        const back = int(floor(m.a.y.div(cell).sub(ears.phase).sub(HEAD)).add(1).max(0)).min(KEEPS);
        const out = edgeOf(m.a.x, back).mul(m.a.z).add(m.b.z.mul(0.9)).mul(unit).mul(m.a.w);
        return { at: m.at.add(vec2(m.b.x.sin().negate(), m.b.x.cos()).mul(out)) };
      },
      colour: ({ from, size, a, b }) => {
        const q = vec2(abs(from.x), from.y.mul(a.w)).toVar();
        const half = size.y.mul(0.5);
        const tip = max(q.x.sub(half.mul(0.55)), abs(q.y).sub(half));
        const wedge = max(q.x.add(q.y.negate().mul(0.6)).sub(half.mul(0.42)), abs(q.y).sub(half.mul(0.9)));
        const seen = select(a.y.lessThanEqual(come), float(1), float(0));
        return vec4(inkOf(b.y), cover(max(tip, wedge), px).mul(seen));
      },
    });
    group.add(jaws.mesh);

    // ---- laying it all out ----
    let laid = '';
    let way = 0;
    let past = -1;
    let thrown = 0;
    let since = RESTS;
    let wiping = 1;
    let count = 0;
    let named = 0;

    function lay() {
      const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
      const grow = Math.round(Math.min(1.35, Math.max(0.4, u.peak.value / 0.6)) * 20) / 20;
      const now = [aspect.toFixed(4), way, past, grow, c.light.value > 0.5].join();
      if (laid === now) return;
      laid = now;
      const on = turnedTo(aspect);
      unit.value = on.unit;
      sheet.value.set(on.e, on.stands ? 1 : 0);
      // The letter hangs off the left of a wide sheet, and off the foot of a tall one.
      const size = on.stands ? 0.62 : 1.24;
      letterSize.value.set(on.stands ? -0.02 : -on.e + 0.4, on.stands ? -0.16 : -0.03, size);
      let n = 0;
      let j = 0;
      const lit = c.light.value > 0.5;
      const put = (points, track, reach, flags) => {
        const slid = flags >= 2 && lit ? reach * 10 : 0;
        const pieces = piecesOf(points, reach);
        for (const piece of pieces) {
          const [x, y] = on.on(piece.x + SHADOW[0] * slid, piece.y + SHADOW[1] * slid);
          const over = reach * 1.1 + (flags >= 2 ? 0.05 : 0.01);
          tracks.set(n++, {
            x, y, w: (piece.long + over) * on.unit, h: (reach * 2 + (flags >= 2 ? 0.11 : 0.012)) * on.unit, turn: piece.turn + on.turn,
            a: [piece.from, piece.long, piece.start, piece.end],
            b: [track.bands[0], track.bands[1], INKS[track.ink] + 8 * track.style, reach + flags],
          });
        }
        return pieces;
      };
      // Tracks that run together lie over what they cross together.
      for (let from = 0; from < TRACKS.length;) {
        let to = from + 1;
        while (to < TRACKS.length && TRACKS[to].ink === TRACKS[from].ink) to++;
        const bundle = TRACKS.slice(from, to);
        for (const under of [2, 0]) {
          for (const track of bundle) {
            const reach = Math.min(track.reach * grow, 0.45);
            const ways = past >= 0 ? [past, way] : [way];
            for (const which of ways) {
              const pieces = put(beside(track.routes[which](on.e), track.by * grow), track, reach, under + (which === way ? 0 : 1));
              if (under || which !== way || track.style === COMB) continue;
              for (const sound of track.reach > 0.1 ? [0.12, 0.5, 0.92] : [0.32, 0.74]) {
                const spot = placeAt(pieces, sound, reach);
                if (!spot) continue;
                const [x, y] = on.on(spot.x, spot.y);
                const big = track.reach > 0.1 ? 0.019 : 0.011;
                for (const side of [1, -1]) {
                  jaws.set(j++, { x, y, w: big * 1.4, h: big, turn: spot.turn + on.turn, a: [side > 0 ? track.bands[0] : track.bands[1], sound, reach, side], b: [spot.turn + on.turn, INKS[track.ink], big, 0] });
                }
              }
            }
          }
        }
        from = to;
      }
      tracks.count(n);
      jaws.count(j);
    }

    function throwPoints(ridge) {
      past = way;
      way = 1 - way;
      thrown = ridge.cuts + ridge.phase;
      since = 0;
      wiping = 0;
      named = count % LETTERS.length;
      count += 1;
      oldLetter.geometry = letters[named];
      newLetter.geometry = letters[count % LETTERS.length];
    }

    return [{
      object: group,
      setRows: (rows) => { shown.value = rows; },
      frame: ({ dt }, ridge) => {
        page.frame();
        art.fit();
        ears.update(ridge, dt);
        cell.value = CELL * Math.min(3, Math.max(0.4, u.spacing.value / 0.38));
        since += dt;
        if (ridge && signals.drop.value > 0.95 && since > RESTS) throwPoints(ridge);
        if (past >= 0 && ridge) {
          come.value = (ridge.cuts + ridge.phase - thrown + HEAD) * cell.value;
          if (come.value > 3.2) past = -1;
        } else come.value = 99;
        wiping = Math.min(1, wiping + dt / WIPES);
        wipe.value = wiping * wiping * (3 - 2 * wiping) * 1.02;
        lay();
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        art.dispose();
        for (const each of [...made, ...letters]) each.dispose();
      },
    }];
  },
};
