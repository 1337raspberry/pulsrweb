// A music channel in the middle of the night, on a television in somebody's bedroom: the video is
// a chrome head cut into slices, a slice to a band of the live spectrum, with what was just heard
// flying out from behind it in hoops. The picture on the glass is the lamp the room is lit by, so
// wall, posters and the feet at the end of the bed take their colour from the part of it they are
// nearest to. The recorder's display is a row of meters, a foot taps on the beat, viewers' messages
// come and go, and on a drop the channel shows its card and moves on to the next song.
import { Group, NearestFilter, Vector2 } from 'three/webgpu';
import { Fn, Loop, abs, cos, dot, float, floor, fract, length, max, mix, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { follow, hash21 } from '../lib/backdrop-kit.js';
import { FLAT, createEars, createPage, sheetOf } from '../print/print.js';
import { BANDS, DISPLAY, FINE, GLASS, ROOM, STRIP, TICKER_WIDE, VIDEO, paintCaptions, paintFeet, paintIdent, paintRoom, paintTicker, planOf } from '../print/smallhours-room.js';
import { PATCHES, createVideo } from '../print/smallhours-video.js';

// How fast the ticker runs, in the television's columns a second.
const RUNS = 42;
// How many beats a message stays, but never less nor more than so many seconds.
const READ = 8;
const STAYS = [3.5, 9];
// How long the channel's card stays, in seconds.
const SHOWN = 1.6;
// How far from a patch of the glass its light has fallen to about a third, in the room's units, and
// how strong it is.
const THROW = 0.2;
const STRENGTH = 17;
const PEAK = 0.6;
const ROWS = 100;
// How wide and high a foot is, in the room's units.
const FOOT = [0.25, 0.3];

export default {
  name: 'smallhours',
  // The ridge is not drawn: the room stands in for it.
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height }) => vec3(along, height, 0),
  extras(c) {
    const { background, light, time, signals, u } = c;
    // A colour that is nearly black is lifted, or nothing on the glass would show as lit, and one
    // that is nearly white let down, so that white lettering can stand on it.
    const lightness = (rgb) => dot(rgb, vec3(0.21, 0.72, 0.07));
    const stops = c.stops.map((rgb) => mix(mix(rgb, vec3(1), 0.35), rgb, smoothstep(0.004, 0.04, lightness(rgb))).mul(smoothstep(0.75, 1, lightness(rgb)).mul(-0.6).add(1)));
    const group = new Group();
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 96 });
    const past = uniform(1);
    const scale = uniform(1);
    const shift = uniform(new Vector2());

    const crisp = (draw) => {
      const sheet = sheetOf(draw, { mipmaps: false });
      sheet.texture.magFilter = NearestFilter;
      sheet.texture.minFilter = NearestFilter;
      return sheet;
    };
    let song = 0;
    let message = 0;
    const captions = crisp((ctx) => paintCaptions(ctx, song, message));
    captions.fit(...VIDEO);
    const ticker = crisp(paintTicker);
    ticker.fit(TICKER_WIDE, STRIP);
    const ident = sheetOf(paintIdent, { mipmaps: false });
    ident.fit(...VIDEO);
    const video = createVideo({
      ears, stops, background: mix(background, vec3(0.012, 0.012, 0.035), light), reach: u.peak.div(PEAK), past, time,
      captions: captions.texture, ticker: ticker.texture, tickerWide: TICKER_WIDE, ident: ident.texture,
    });
    const room = sheetOf(paintRoom);
    room.fit(ROOM[0] * FINE, ROOM[1] * FINE);

    // The glass's picture `soft` halvings blurred, at a place on it from 0 to 1.
    const shows = (v, soft) => texture(video.texture, v).level(soft).rgb;
    // The light that falls at `q`: what each patch of the glass sends there, less the further off.
    const middle = vec2(GLASS.x, GLASS.y);
    const half = vec2(GLASS.w / 2, GLASS.h / 2);
    const lightAt = (q) => {
      const sum = vec3(0).toVar();
      Loop(PATCHES[0] * PATCHES[1], ({ i }) => {
        const n = float(i);
        const v = vec2(n.mod(PATCHES[0]), n.div(PATCHES[0]).floor()).add(0.5).div(vec2(...PATCHES)).toVar();
        const away = q.sub(middle).sub(v.sub(0.5).mul(2).mul(half)).toVar();
        sum.addAssign(texture(video.glow, v).level(0).rgb.div(dot(away, away).div(THROW * THROW).add(1).pow(1.5)));
      });
      sum.mulAssign(STRENGTH / (PATCHES[0] * PATCHES[1]));
      // However bright the glass, the wall is never burnt out.
      return sum.div(dot(sum, vec3(0.33)).mul(0.45).add(1));
    };

    group.add(page.sheet((p) => Fn(() => {
      const q = p.sub(shift).div(scale).toVar();
      const read = texture(room.texture, q.div(vec2(...ROOM)).add(0.5)).toVar();
      const falls = lightAt(q).toVar();
      // What the room is made of, in the light there is.
      const stuff = mix(vec3(read.r), mix(stops[1], stops[0], 0.25).mul(read.r.mul(0.7).add(0.3)), read.g).toVar();
      const dim = mix(mix(background, stops[0], 0.12).mul(0.55), background.mul(1.25), light);
      const rgb = stuff.mul(dim.add(falls.mul(light.select(0.5, 1.15)))).toVar();
      rgb.addAssign(stops[2].mul(read.b).mul(light.select(0.1, 0.3)));

      // The recorder's display: a meter to a band.
      const d = q.sub(vec2(DISPLAY[0], DISPLAY[1])).div(vec2(DISPLAY[2], DISPLAY[3])).toVar();
      const inside = d.x.greaterThan(0.03).and(d.x.lessThan(0.97)).and(d.y.greaterThan(0.1)).and(d.y.lessThan(0.9));
      const column = d.x.sub(0.03).div(0.94).mul(BANDS).toVar();
      const block = d.y.sub(0.1).div(0.8).mul(6).toVar();
      const drawn = fract(column).lessThan(0.7).and(fract(block).lessThan(0.7));
      const on = ears.heard(floor(column).add(0.5).div(BANDS)).mul(6).greaterThan(floor(block).add(0.35)).select(1, 0.09);
      rgb.assign(mix(rgb, mix(stops[2], stops[1], smoothstep(3.5, 4, block)).mul(on), inside.and(drawn).select(1, 0)));

      // The glass, bulging a little.
      const g = q.sub(middle).div(half).toVar();
      const bulged = g.mul(g.yx.mul(g.yx).mul(0.045).add(1)).toVar();
      const edge = max(abs(bulged.x), abs(bulged.y)).toVar();
      const corner = length(abs(bulged).sub(0.93).max(0)).div(0.07);
      const soft = page.px.div(scale).div(half.y).toVar();
      const cover = smoothstep(float(1).sub(soft), float(1).add(soft), max(edge, corner.mul(0.07).add(0.93))).oneMinus().toVar();
      const v = bulged.mul(0.5).add(0.5).clamp(0, 1).toVar();
      const line = v.y.mul(VIDEO[1]).toVar();
      // How many of the screen's pixels a line has: with too few of them the gaps would only shimmer.
      const room4line = scale.mul(GLASS.h).div(VIDEO[1]).div(page.px).mul(c.pixelRatio);
      const gaps = cos(fract(line).sub(0.5).mul(Math.PI * 2)).mul(0.5).add(0.5).mul(0.42).add(0.66);
      const raw = shows(vec2(v.x, floor(line).add(0.5).div(VIDEO[1])), float(0)).mul(mix(float(1), gaps, smoothstep(2.2, 3.4, room4line)));
      const picture = raw.add(shows(v, float(2.5)).mul(0.3)).add(shows(v, float(4)).mul(0.12)).toVar();
      picture.mulAssign(float(1.06).sub(edge.pow(6).mul(0.5)));
      // The room shows in the glass a little, as a slope of light across one corner.
      picture.addAssign(smoothstep(0.35, 0.36, g.x.mul(0.8).add(g.y).sub(0.5)).mul(g.y.max(0)).mul(0.018));
      rgb.assign(mix(rgb, picture, cover));
      // The lamp that says it is on.
      rgb.addAssign(vec3(1, 0.07, 0.04).mul(smoothstep(0.0032, 0.0048, length(q.sub(vec2(0.0, -0.263)))).oneMinus()));
      return rgb.add(hash21(floor(p.div(page.px))).sub(0.5).mul(0.006));
    })()));

    const feet = sheetOf(paintFeet);
    feet.fit(720, 620);
    const pair = page.marks(2, {
      order: 2,
      depth: -0.25,
      // `a` is which foot, and where in the room its middle is.
      colour: ({ at, a }) => Fn(() => {
        const read = texture(feet.texture, vec2(at.x.add(a.x).mul(0.5), at.y));
        const falls = lightAt(a.yz.add(vec2(-0.1, 0.1)));
        const sock = mix(mix(background, stops[0], 0.1).mul(0.5), vec3(0.62), light);
        const rgb = mix(sock, stops[1].mul(light.select(0.8, 0.09)), read.b.mul(0.8)).mul(light.select(0.85, 1));
        return vec4(rgb.mul(read.g.mul(light).mul(-0.5).add(1)).add(falls.mul(read.g).mul(3)), smoothstep(0.4, 0.6, read.r));
      })(),
    });
    pair.count(2);
    group.add(pair.mesh);

    let plan = planOf(1.5);
    let seen = '';
    let falling = false;
    let since = 99;
    let beats = null;
    let count = 0;
    let read = 0;
    let tap = 0;

    function fit() {
      const { x, y } = c.resolution.value;
      if (seen === `${x} ${y}`) return;
      seen = `${x} ${y}`;
      plan = planOf(x / y);
      scale.value = plan.scale;
      shift.value.set(...plan.shift);
    }

    function move(dt) {
      const falls = signals.drop.value > 0.8 && !falling;
      falling = signals.drop.value > 0.3;
      const struck = beats !== null && signals.beats.value !== beats;
      beats = signals.beats.value;
      read += dt;
      if (struck) { count++; tap = 1; }
      let again = false;
      if ((count >= READ && read > STAYS[0]) || read > STAYS[1]) { message++; count = 0; read = 0; again = true; }
      if (falls) { since = 0; song++; again = true; }
      if (again) captions.paint();
      since += dt;
      tap = follow(tap, 0, dt, 0.11);
      video.card.value = follow(video.card.value, since < SHOWN ? 1 : 0, dt, 0.05);
      const t = time.value;
      video.turn.value = 0.62 * Math.sin(t * 0.55) + 0.12 * Math.sin(t * 1.3);
      video.bow.value = 0.05 + tap * 0.13;
      video.run.value = (video.run.value + dt * RUNS) % TICKER_WIDE;
    }

    function lay() {
      const [s, { x: dx, y: dy }] = [scale.value, shift.value];
      // They stand on the picture's own foot, however the room is moved.
      const [w, h] = FOOT;
      plan.feet.forEach((x, i) => {
        const y = (-0.5 - dy) / s + h / 2 - 0.03;
        const up = i ? tap * 0.012 : 0;
        pair.set(i, { x: x * s + dx, y: (y + up) * s + dy, w: w * s, h: h * s, turn: (i ? -0.2 : 0.16) + (i ? tap * 0.13 : 0), a: [i, x, y, 0] });
      });
    }

    return [{
      object: group,
      setRows: (rows) => { past.value = rows / ROWS; },
      frame: ({ renderer, dt }, ridge) => {
        page.frame();
        ears.update(ridge, dt);
        fit();
        move(Math.max(dt, 0));
        lay();
        if (renderer) video.draw(renderer, Math.max(dt, 0));
      },
      ready: ({ renderer }) => { if (renderer) video.draw(renderer); },
      dispose: () => {
        page.dispose();
        ears.dispose();
        video.dispose();
        for (const sheet of [captions, ticker, ident, room, feet]) sheet.dispose();
      },
    }];
  },
};
