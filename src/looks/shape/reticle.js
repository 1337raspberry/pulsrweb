// A sheet of banknote engraving, cut by the music: two rosettes of hair-thin line, a great one
// run off the edge of the sheet and a small one against it. The middle of each is the spectrum
// as it is heard, folded round six ways and standing out at its full reach, and every moment
// just past is the same figure a step further out and turned a little, in two strands that
// weave through one another, so that the music itself is the lathe's pattern. Lines swell
// where they are loud, as an engraver's do. In the great one an iris opens with the bass.
import { BufferGeometry, DataTexture, Float32BufferAttribute, FloatType, Group, InstancedMesh, Mesh, NearestFilter, RedFormat, Vector3 } from 'three/webgpu';
import {
  Fn, abs, atan, attribute, clamp, cos, exp, float, floor, fract, fwidth, instanceIndex, int, ivec2, length, max, min, mix, mod, select, sin, smoothstep, textureLoad, uniform, varying, vec2, vec3, vec4,
} from 'three/tsl';
import { FLAT, createEars, createPage } from '../print/print.js';
import { artOn, cover, plateAt } from '../print/poster.js';
import { CARTOUCHES, MARGIN, drawArt } from '../print/reticle-art.js';
import { curveOf, follows } from '../print/reticle-curves.js';

const BANDS = 10;
const KEEPS = 80;
// How many places from bass to treble a line is worked out at.
const PLACES = 65;
const TURN = Math.PI * 2;
// A drop winds the lines the other way, from the middle out: the seconds that takes, how many
// lines at once are swollen by it, and the least time between two such.
const SPREADS = 1.1;
const SWOLLEN = 5;
const RESTS = 4;
// The two figures, in heights. `folds` is how many times the spectrum goes round, `fine` how
// many straight pieces each half of a fold is drawn with (it goes into PLACES - 1), `rows` the most outlines behind the
// live one, `size` the figure's radius at rest, `reach` how far out the loudest stands,
// `apart` from one outline to the next, `twist` how far each is turned (radians), `waves` how
// deep the pattern is in silence, and `spin` how fast the whole turns (radians a second of music).
const GREAT = { folds: 6, fine: 64, rows: 64, size: 0.115, reach: 0.31, apart: 0.0118, twist: 0.013, waves: 0.02, spin: 0.035, weight: 1 };
const SMALL = { folds: 8, fine: 32, rows: 30, size: 0.036, reach: 0.085, apart: 0.0058, twist: -0.022, waves: 0.006, spin: -0.06, weight: 0.62 };

// One turn of a line as thin boxes, one to each straight piece: x is the piece, y the side and
// z which end of it.
function turnOf(pieces) {
  const [at, faces] = [[], []];
  for (let i = 0; i < pieces; i++) {
    at.push(i, -1, 0, i, 1, 0, i, -1, 1, i, 1, 1);
    faces.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
  }
  const made = new BufferGeometry();
  made.setAttribute('position', new Float32BufferAttribute(at, 3));
  made.setIndex(faces);
  return made;
}
// The same turn filled in: x is the piece's end and y how far out from the middle, 0 or 1.
function fanOf(pieces) {
  const [at, faces] = [[], []];
  for (let i = 0; i <= pieces; i++) at.push(i, 0, 0, i, 1, 0);
  for (let i = 0; i < pieces; i++) faces.push(i * 2, i * 2 + 1, i * 2 + 3);
  const made = new BufferGeometry();
  made.setAttribute('position', new Float32BufferAttribute(at, 3));
  made.setIndex(faces);
  return made;
}

export default {
  name: 'reticle',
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
    // Every outline from bass to treble: line 0 the live one, and the past in a ring after it.
    const cutLines = new Float32Array(PLACES * (KEEPS + 1));
    const lineAt = (k) => cutLines.subarray(k * PLACES, (k + 1) * PLACES);
    const curves = new DataTexture(cutLines, PLACES, KEEPS + 1, RedFormat, FloatType);
    curves.minFilter = NearestFilter;
    curves.magFilter = NearestFilter;
    curves.needsUpdate = true;
    made.push(curves);
    const newest = uniform(1, 'int');
    const read = (place, k) => textureLoad(curves, ivec2(place, select(k.lessThan(1), int(0), mod(newest.sub(k).add(KEEPS * 2), int(KEEPS)).add(1)))).x;
    // How far out the line `back` rows ago stands at a place, 0 to 1. Between the live one and
    // the last cut, straight from the one to the other.
    const levelAt = (place, back) => {
      const from = back.sub(ears.phase).add(1);
      const k = floor(max(from, 0)).toVar();
      const lead = back.div(max(ears.phase, 1e-3));
      return select(back.lessThan(ears.phase), mix(read(place, int(0)), read(place, int(1)), clamp(lead, 0, 1)), mix(read(place, int(k)), read(place, int(k).add(1).min(KEEPS)), fract(from)));
    };
    const bass = ears.step(int(0)).max(ears.step(int(1)).mul(0.9)).toVar();
    const reaches = u.peak.div(0.6).clamp(0.4, 1.4);
    const swell = u.lineWidth.div(1.25);
    const gaps = u.spacing.div(0.38).clamp(0.5, 3);

    // Bass in the first colour and treble in the second, and what is loudest in the third.
    const heat = (t, level) => mix(mix(stops[0], stops[1], smoothstep(0.05, 0.75, t)), stops[2], smoothstep(0.62, 0.95, level));

    // The paper: a ground of fine waves, as is printed under a certificate, that part round the figure.
    const centre = uniform(new Vector3(0.2, 0, 1));
    const other = uniform(new Vector3(-0.5, 0, 1));
    group.add(page.sheet((p) => {
      const q = p.sub(centre.xy);
      const r = length(q);
      const wave = p.y.add(sin(p.x.mul(21)).mul(0.012)).add(sin(p.x.mul(8.3).add(1)).mul(0.02));
      const line = abs(fract(wave.div(0.0125)).sub(0.5)).mul(0.0125);
      const rules = cover(line.sub(px.mul(0.25)), px).mul(0.17);
      const lit = exp(r.mul(-3.6)).mul(bass.mul(0.16).add(0.035)).mul(light.oneMinus());
      const paper = mix(background, stops[0], lit);
      return mix(paper, stops[0], rules);
    }, { order: 0 }));

    const art = artOn(c, page, drawArt, { inks: [stops[0], stops[1], stops[2], ink], order: 6, depth: -0.15 });
    group.add(art.mesh);

    // The small figure lies on paper of its own, over the great one's lines.
    group.add(page.sheet((p) => vec4(background, smoothstep(0.15, 0.235, length(p.sub(other.xy)).div(other.z)).oneMinus().mul(0.86)), { order: 2.5, transparent: true }));

    const turned = uniform(0);
    // Which way the lines are wound, 1 or -1, and how far out they are wound that way yet: 0 to 1
    // and a little over, of all the lines there are.
    const wound = uniform(1);
    const spread = uniform(2);
    const wheels = [[GREAT, centre], [SMALL, other]].map(([spec, middle], index) => {
      const pieces = spec.folds * 2 * spec.fine;
      // The figure's edge at `piece` round it, `back` rows ago, on one of its two strands:
      // (x, y, level, where in the spectrum).
      const edgeAt = (piece, back, strand) => {
        const round = piece.div(pieces).mul(TURN);
        // From the bass in the middle of a petal to the treble between two, and on the other
        // strand the other way about.
        const into = mod(piece.add(strand.mul(spec.fine)), spec.fine * 2);
        const t = abs(into.div(spec.fine).sub(1)).toVar();
        const level = levelAt(int(t.mul(PLACES - 1).add(0.5)), back).toVar();
        const out = back.mul(spec.apart).mul(gaps).mul(back.mul(0.004).add(1));
        // In silence, and once a line is old, the plain rosette, its waves the deeper the further out.
        const rest = cos(t.mul(Math.PI)).mul(spec.waves).mul(back.div(spec.rows).mul(2.2).add(1)).add(spec.size).add(out);
        const old = smoothstep(0.3, 0.85, back.div(spec.rows)).mul(0.88).oneMinus();
        const r = rest.add(level.mul(old).mul(spec.reach).mul(reaches).mul(mix(float(1), float(0.6), t))).mul(middle.z);
        const turns = smoothstep(-3, 3, back.sub(spread.mul(spec.rows))).mul(-2).add(1).mul(wound);
        const angle = round.add(back.mul(turns).mul(spec.twist)).add(turned.mul(spec.spin));
        return vec4(cos(angle).mul(r).add(middle.x), sin(angle).mul(r).add(middle.y), level, t);
      };

      const strip = turnOf(pieces);
      const lines = page.plain({ side: 2 });
      const strand = mod(float(instanceIndex), 2);
      const row = floor(float(instanceIndex).div(2)).add(1);
      const shown = uniform(spec.rows);
      const back = row.sub(ears.phase.oneMinus());
      const heard = varying(float(0), `vHeard${index}`);
      const side = varying(float(0), `vSide${index}`);
      const where = varying(float(0), `vWhere${index}`);
      const weight = varying(float(1), `vWeight${index}`);
      const age = varying(back.div(shown));
      // Boxes along a line of its own weight, for the outlines and the live edge alike.
      const drawn = (behind, on, weightOf) => Fn(() => {
        const me = attribute('position', 'vec3');
        const from = edgeAt(me.x, behind, on).toVar();
        const to = edgeAt(me.x.add(1), behind, on).toVar();
        const way = to.xy.sub(from.xy);
        const along = way.div(max(length(way), 1e-6)).toVar();
        const here = mix(from, to, me.z).toVar();
        weight.assign(weightOf(here.z));
        const half = weight.mul(0.5).add(1).toVar();
        heard.assign(here.z);
        where.assign(here.w);
        side.assign(me.y.mul(half));
        const end = here.xy.add(along.mul(px).mul(me.z.sub(0.5)).mul(0.6));
        return page.onPage(end.add(vec2(along.y.negate(), along.x).mul(me.y).mul(half).mul(px)), 0);
      })();
      // The lines a drop is passing through.
      const passed = exp(abs(back.sub(spread.mul(spec.rows))).div(SWOLLEN).negate()).mul(smoothstep(1, 1.3, spread).oneMinus());
      const stroke = clamp(weight.mul(0.5).add(0.5).sub(abs(side)), 0, 1).mul(min(weight, 1));
      lines.vertexNode = drawn(back, strand, (level) => mix(float(0.75), float(2.1), level.mul(level)).add(passed.mul(2.6)).mul(swell).mul(spec.weight));
      const fades = smoothstep(0.55, 1, age).oneMinus().mul(mix(float(0.55), float(1), exp(age.mul(-2))));
      const colour = mix(heat(where, heard), stops[2], varying(passed));
      lines.fragmentNode = vec4(mix(colour, colour.mul(1.25), light.oneMinus()), stroke.mul(fades).mul(mix(mix(float(0.42), float(0.6), light), float(1), max(smoothstep(0.03, 0.4, heard), varying(passed)))));
      const outlines = new InstancedMesh(strip, lines, spec.rows * 2);
      outlines.frustumCulled = false;
      outlines.renderOrder = 1 + index * 2;
      group.add(outlines);

      // The live figure: it hides what is behind it, and inside it is engraved with itself, over
      // and over, smaller and smaller.
      const fan = fanOf(pieces);
      const inside = page.plain({ side: 2 });
      const part = varying(float(0), `vPart${index}`);
      const loud = varying(float(0), `vLoud${index}`);
      const place = varying(float(0), `vPlace${index}`);
      inside.vertexNode = Fn(() => {
        const me = attribute('position', 'vec3');
        const edge = edgeAt(me.x, float(0), float(0)).toVar();
        part.assign(me.y);
        loud.assign(edge.z);
        place.assign(edge.w);
        return page.onPage(mix(middle.xy, edge.xy, me.y), 0);
      })();
      const ring = part.mul(index ? 7 : 15);
      const cut = abs(fract(ring.sub(0.5)).sub(0.5)).div(max(fwidth(ring), 1e-4));
      const engraved = clamp(mix(float(0.75), float(1.9), loud.mul(part)).mul(0.5).mul(swell).add(0.5).sub(cut), 0, 1).mul(smoothstep(0.12, 0.3, part));
      const glow = loud.mul(part.mul(part)).mul(mix(0.34, 0.1, light));
      const flame = heat(place, loud);
      inside.fragmentNode = vec4(mix(mix(background, flame, glow), mix(flame, mix(flame, vec3(1), 0.25), light.oneMinus()), engraved.mul(mix(float(0.55), float(1), loud))), 0.94);
      const figure = new Mesh(fan, inside);
      figure.frustumCulled = false;
      figure.renderOrder = 2 + index * 2;
      group.add(figure);

      const edges = page.plain({ side: 2 });
      edges.vertexNode = drawn(float(0), float(0), (level) => mix(float(2.2), float(4.2), level).mul(swell).mul(spec.weight));
      // White hot on a dark sheet, and the deepest ink on a light one.
      edges.fragmentNode = vec4(mix(mix(heat(where, heard), vec3(1.6), 0.8), mix(heat(where, heard), ink, 0.7), light), stroke);
      const edge = new Mesh(strip, edges);
      edge.frustumCulled = false;
      edge.renderOrder = 2 + index * 2;
      group.add(edge);

      made.push(strip, fan, lines, inside, edges, { dispose: () => outlines.dispose() });
      return { spec, outlines, shown };
    });

    // Clean paper under the words.
    const across = page.aspect.mul(0.5);
    group.add(page.sheet((p) => {
      const d = CARTOUCHES.map(({ left, top, wide, tall, cuts, onlyWide }) => {
        const broad = min(float(wide), page.aspect.sub(2 * MARGIN));
        const x = left >= 0 ? across.negate().add(left).add(broad.mul(0.5)) : across.add(left + wide / 2);
        const out = plateAt(p.sub(vec2(x, 0.5 - top - tall / 2)), vec2(broad.mul(0.5), tall / 2), vec4(...cuts));
        return onlyWide ? out.add(select(page.aspect.greaterThan(1.2), float(0), float(9))) : out;
      }).reduce((a, b) => min(a, b)).toVar();
      const rule = max(cover(abs(d).sub(px.mul(0.5)), px), cover(abs(d.add(0.006)).sub(px.mul(0.35)), px).mul(0.6));
      return vec4(mix(background, ink, rule.mul(0.85)), max(cover(d, px), rule));
    }, { order: 5, transparent: true }));

    // The iris: seven blades round a hole as wide as the bass is loud, and light through it. A drop blows it open.
    const blown = uniform(0);
    const BLADES = 7;
    const IRIS = 0.078;
    const iris = page.marks(1, {
      order: 5,
      colour: ({ from }) => {
        const r = length(from).toVar();
        const open = max(bass, blown).mul(0.62).add(0.1).mul(IRIS).mul(centre.z).toVar();
        const rim = float(IRIS).mul(centre.z);
        const angle = atan(from.y, from.x).add(bass.mul(0.9)).add(turned.mul(0.2)).toVar();
        // Each blade has one straight edge, laid along a side of the hole and on past its corner.
        const near = floor(angle.div(TURN).mul(BLADES).add(0.5));
        const edgeOf = (n) => {
          const a = n.div(BLADES).mul(TURN).toVar();
          const across = r.mul(cos(angle.sub(a))).toVar();
          return vec2(across.sub(open), r.mul(sin(angle.sub(a))));
        };
        const [one, next, last, further, before] = [0, 1, -1, 2, -2].map((n) => edgeOf(near.add(n)).toVar());
        const hole = max(one.x, max(next.x, last.x)).toVar();
        const half = open.mul(Math.tan(Math.PI / BLADES));
        const line = (e) => cover(abs(e.x).sub(px.mul(0.6)), px).mul(select(e.y.greaterThan(half.negate()), float(1), float(0)));
        const seams = [one, next, last, further, before].map(line).reduce((a, b) => max(a, b)).mul(cover(r.sub(rim), px));
        const through = cover(hole, px);
        const rings = cover(abs(r.sub(rim)).sub(px.mul(0.9)), px);
        const leaf = mix(background, stops[0], mix(float(0.16), float(0.1), light).add(one.x.div(rim).mul(0.12)));
        const lamp = mix(mix(stops[2], vec3(1.5), bass.mul(0.6)), stops[1], light);
        const rgb = mix(mix(leaf, mix(stops[0], ink, 0.35), max(seams, rings)), lamp, through);
        const spill = exp(max(hole, 0).div(open.mul(0.5).add(0.002)).negate()).mul(bass).mul(0.55);
        return vec4(mix(rgb, lamp, spill.mul(through.oneMinus()).mul(seams.oneMinus())), max(cover(r.sub(rim), px), rings));
      },
    });
    group.add(iris.mesh);

    const bandsOf = new Float32Array(BANDS);
    const drawnNow = new Float32Array(PLACES);
    let head = 0;
    let seen = null;
    let since = RESTS;
    function cutThem(ridge) {
      if (!ridge) return;
      const fresh = seen === null ? KEEPS : Math.min(KEEPS, ridge.cuts - seen);
      seen = ridge.cuts;
      for (let k = fresh; k > 0; k--) {
        for (let i = 0; i < BANDS; i++) bandsOf[i] = ears.was(i, k - 1 + ridge.phase);
        const before = lineAt((((head - 1) + KEEPS) % KEEPS) + 1);
        head = (head % KEEPS) + 1;
        follows(before, curveOf(bandsOf, drawnNow), lineAt(head));
      }
      curveOf(ears.now, lineAt(0));
      newest.value = head || 1;
      curves.needsUpdate = true;
    }

    return [{
      object: group,
      setRows: (rows) => {
        for (const { spec, outlines, shown } of wheels) {
          shown.value = Math.max(4, Math.min(spec.rows, Math.round((rows / 64) * spec.rows)));
          outlines.count = shown.value * 2;
        }
      },
      frame: ({ dt }, ridge) => {
        page.frame();
        art.fit();
        ears.update(ridge, dt);
        cutThem(ridge);
        turned.value = signals.clock.value;
        since += dt;
        if (signals.drop.value > 0.95 && since > RESTS) { wound.value *= -1; since = 0; }
        spread.value = Math.min(2, since / SPREADS);
        blown.value = Math.max(0, 1 - since / SPREADS);
        const aspect = c.resolution.value.x / Math.max(1, c.resolution.value.y);
        const half = aspect / 2;
        if (aspect >= 1.2) {
          centre.value.set(half * 0.3, 0.01, 1);
          other.value.set(-half + 0.235, -0.09, 1);
        } else {
          centre.value.set(aspect * 0.06, 0.03, Math.max(0.55, aspect * 0.85));
          other.value.set(half - 0.14, -0.2, Math.max(0.6, aspect * 0.85));
        }
        iris.set(0, { x: centre.value.x, y: centre.value.y, w: 0.17, h: 0.17 });
        iris.count(1);
      },
      dispose: () => {
        page.dispose();
        ears.dispose();
        art.dispose();
        for (const each of made) each.dispose();
      },
    }];
  },
};
