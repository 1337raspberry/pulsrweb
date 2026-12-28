// The light on the media player in `skinned`, and the pictures its window shows. The window is
// the lamp: its sound goes round and outwards, on past the pane's edge over the metal that
// mirrors it, and out from under the body over the desktop.
import { Fn, If, abs, atan, clamp, cos, dot, exp, float, floor, fract, hash, int, length, max, min, mix, mod, normalize, sin, smoothstep, step, vec2, vec3 } from 'three/tsl';
import { taking } from '../lib/ridge-rays.js';
import { BUTTONS, EYE, PANE, TRAY } from './skin-body.js';

// How far out the sound goes in a row's time, in the player's heights.
const ROW = 0.0052;
// The live outline: how big it is in silence, and how much further the loudest reaches.
const ROSE = [0.05, 0.12];
// The settings these are for: how high the peaks are, and how far apart two rows.
const USUAL_PEAK = 0.6;
const USUAL_SPACING = 0.38;
// How many turns the picture is wound for each height out from the middle.
const WOUND = 1.1;

// `lamp(i, r)` is the colour of lamp `i` (0 to 2, dark to hot) at `r` from the window's middle.
export function lightOf(c, { ears, lamp, px }) {
  const { time, background } = c;
  const eye = vec2(...EYE);
  // The levels are read in some thirty places, so as a function and not written out at each.
  const sound = Fn(([band, back]) => ears.at(band, back)).setLayout(taking('skinSound', 'float', { band: 'float', back: 'float' }));
  const row = c.u.spacing.mul(ROW / USUAL_SPACING);
  const peak = c.u.peak.div(USUAL_PEAK);
  const turnOf = (q) => atan(q.y, q.x).div(Math.PI * 2).add(0.5);
  // The bands go round twice, mirrored, the bass where the two halves meet.
  const bandAt = (turn) => abs(fract(turn).sub(0.5)).mul(2);
  const heat = (v, r) => mix(mix(vec3(0.004, 0.007, 0.012), lamp(0, r), smoothstep(0.1, 0.5, v)), mix(lamp(1, r), lamp(2, r).mul(1.6), smoothstep(0.82, 1.08, v)), smoothstep(0.42, 0.82, v));
  const played = (turn, r) => sound(bandAt(turn.add(r.mul(WOUND)).add(time.mul(0.02))), r.sub(0.05).max(0).div(row));

  // What metal at `p` facing `n` shows. `rough` is 0 for a mirror and 1 for brushed; `brush`
  // is which way it is brushed, in half turns, `grain` how the brushing lies there, and
  // `soft` how much of the studio a pixel takes in.
  const metal = Fn(([p, n, rough, brush, grain, soft]) => {
    const d = vec3(n.xy.mul(n.z.mul(2)), n.z.mul(n.z).mul(2).sub(1)).toVar();
    // A studio: white at the horizon going up to a deep sky, black under it going down to a
    // warm floor, a window of light up on the left and a strip on the right.
    const y = d.y.add(d.x.mul(-0.2)).add(p.y.mul(0.3)).toVar();
    const sky = mix(vec3(1, 1.02, 1.06), mix(background.mul(0.6), vec3(0.06, 0.08, 0.11), 0.6), smoothstep(0.0, 0.62, y));
    const land = mix(vec3(0.008, 0.008, 0.01), vec3(0.42, 0.39, 0.37), smoothstep(-0.95, -0.12, y).oneMinus());
    const seen = mix(land, sky, smoothstep(soft.negate(), soft, y)).toVar();
    const lamps = d.xy.sub(vec2(-0.42, 0.62)).toVar();
    const pane = smoothstep(soft.sub(0.03).min(-0.01), soft.add(0.01), max(abs(lamps.x.add(lamps.y.mul(0.3))).sub(0.27), abs(lamps.y).sub(0.17))).oneMinus().mul(smoothstep(0.012, 0.022, abs(lamps.x.add(lamps.y.mul(0.3)))));
    const strip = smoothstep(-0.02, 0.02, abs(d.x.sub(0.8)).sub(0.06)).oneMinus().mul(smoothstep(0.3, 0.55, abs(d.y.sub(0.05))).oneMinus());
    seen.addAssign(pane.mul(0.95).add(strip.mul(0.5)));

    // Brushed metal shows a lamp as a streak across the brushing, so round the window as a fan.
    const b = brush.mul(Math.PI);
    const along = vec2(cos(b), sin(b)).toVar();
    const fan = (x, y2, w) => {
      const s = dot(normalize(vec2(x, y2).sub(p)), along).div(w);
      return exp(s.mul(s).negate());
    };
    const streaks = fan(-0.95, 1.1, 0.2).mul(0.95).add(fan(0.5, 1.4, 0.1).mul(0.6)).add(fan(1.3, -0.4, 0.16).mul(0.45));
    const steel = vec3(0.105, 0.112, 0.125).add(vec3(0.62, 0.66, 0.72).mul(streaks.mul(0.8).add(0.05))).mul(grain.sub(0.5).mul(0.75).add(1));

    // The window, mirrored: what is as far inside the pane as this is outside it, on whatever is
    // turned that way; and what is spilt on the flat, drawn out across the brushing.
    const out = p.sub(eye).toVar();
    const r = length(out).toVar();
    const away = out.div(max(r, 1e-3)).toVar();
    const turn = turnOf(out);
    const lit = heat(played(turn, r), r).toVar();
    const turned = smoothstep(-0.15, 0.7, dot(d.xy, away).negate());
    const near = exp(r.sub(PANE).max(0).mul(-4.2));
    const mirrored = lit.mul(turned).mul(near).mul(2);
    const spilt = lit.mul(near).mul(grain.sub(0.5).mul(0.9).add(0.75));
    // The sliders' light, on what is round the tray, and each jelly button's.
    const [tx, ty, tw, th] = TRAY;
    const fromTray = length(max(abs(p.sub(vec2(tx, ty))).sub(vec2(tw, th)), 0));
    const loud = ears.heard(clamp(p.x.sub(tx - tw).div(tw * 2), 0, 1)).toVar();
    const under = mix(lamp(0, r), lamp(1, r), loud).mul(loud.pow(1.6)).mul(exp(fromTray.mul(-24))).mul(mix(0.7, 0.85, rough));
    const [bx, by, size] = BUTTONS.at(-1);
    const big = lamp(0, r).mul(ears.heard(float(0.04)).pow(1.5)).mul(exp(length(p.sub(vec2(bx, by))).sub(size * 1.25).max(0).mul(-22))).mul(0.7);
    return mix(seen.mul(vec3(0.88, 0.92, 0.97)).add(mirrored), steel.add(spilt), rough).add(under).add(big);
  }).setLayout(taking('skinMetal', 'vec3', { p: 'vec2', n: 'vec3', rough: 'float', brush: 'float', grain: 'float', soft: 'float' }));

  // The window's light on what lies `d` outside the body.
  const underglow = (p, d) => {
    const out = p.sub(eye).toVar();
    const turn = turnOf(out);
    const v = sound(bandAt(turn.add(0.25)), d.max(0).div(row.mul(1.15))).toVar();
    const r = length(out);
    return { colour: mix(lamp(0, r), lamp(1, r), smoothstep(0.4, 1, v)), amount: smoothstep(0.1, 1, v).mul(exp(d.max(0).mul(-6.5))) };
  };

  // ---- what the window shows ---------------------------------------------------------------

  const line = (d, w) => smoothstep(px.mul(w), px.mul(w + 0.9), abs(d)).oneMinus();
  // Winding down a tunnel.
  const tunnel = (q, r) => heat(played(turnOf(q), r), r);
  // One line across, its own past zooming out behind it.
  const LINES = 8;
  const HIGH = 0.15;
  const scope = (q, r) => {
    const all = vec3(0).toVar();
    for (let k = LINES - 1; k >= 0; k--) {
      const back = float(k).mul(5).add(k ? mod(ears.cuts, 5).add(ears.phase) : 0).toVar();
      const zoom = back.mul(0.021).add(1).toVar();
      const x = q.x.div(zoom);
      const level = sound(abs(x).div(PANE), back).toVar();
      const y = abs(q.y).div(zoom).toVar();
      const high = level.mul(HIGH).add(0.0025);
      // How steep the line is there, so that it is as thick on a slope as on the level.
      const steep = sound(abs(x).div(PANE).add(0.02), back).sub(level).mul(HIGH / (0.02 * PANE));
      const off = y.sub(high).mul(zoom).div(steep.mul(steep).add(1).sqrt());
      const seen = exp(back.mul(-0.05));
      const colour = mix(mix(lamp(0, r), lamp(1, r), exp(back.mul(-0.09))), lamp(2, r).mul(1.6), float(k ? 0 : 1));
      if (!k) all.assign(mix(all, lamp(1, r).mul(y.div(high).mul(0.5).add(0.08)), step(y, high).mul(0.9)));
      all.addAssign(colour.mul(line(off, k ? 0.8 : 2)).mul(seen));
    }
    return all;
  };
  // Blocks marching off into the distance, the live ones in front.
  const RANKS = 10;
  const FILES = 12;
  const blocks = (q, r) => {
    const all = mix(vec3(0.004, 0.007, 0.012), lamp(0, r).mul(0.22), smoothstep(0.02, 0.2, q.y)).toVar();
    for (let k = RANKS - 1; k >= 0; k--) {
      const back = float(k).mul(5).add(k ? mod(ears.cuts, 5).add(ears.phase).sub(5) : 0).max(0).toVar();
      const far = back.mul(0.045).add(1).toVar();
      const foot = float(0.075).sub(float(0.2).div(far));
      const file = q.x.mul(far).div(0.36).add(0.5).mul(FILES).toVar();
      const which = clamp(floor(file), 0, FILES - 1);
      const level = sound(which.add(0.5).div(FILES), back).toVar();
      const y = q.y.sub(foot).mul(far).toVar();
      const high = level.mul(0.2).add(0.004);
      const on = step(0, file).mul(step(file, FILES)).mul(step(0.1, fract(file))).mul(step(fract(file), 0.9)).mul(step(0, y)).mul(step(y, high));
      const cells = step(0.28, fract(y.div(0.012))).mul(0.75).add(0.25);
      const colour = mix(lamp(0, r), lamp(1, r), smoothstep(0, 0.17, y)).mul(cells).add(lamp(2, r).mul(1.4).mul(smoothstep(0.004, 0.008, high.sub(y)).oneMinus()));
      all.assign(mix(all, colour.mul(exp(back.mul(-0.042))), on));
    }
    return all;
  };
  // Everything thrown out of the middle in lumps, each as big as it was loud.
  const APART = 6;
  const SPOKES = 40;
  const peas = (q, r) => {
    const slid = mod(ears.cuts, APART).add(ears.phase);
    const u = r.sub(0.05).div(row).sub(slid).div(APART).toVar();
    const ring = floor(u).toVar();
    const serial = floor(ears.cuts.div(APART)).sub(ring).toVar();
    const spoke = turnOf(q).mul(SPOKES).add(mod(serial, 2).mul(0.5)).toVar();
    const which = mod(floor(spoke), SPOKES);
    const chance = hash(which.add(serial.mul(57)).add(3));
    const level = ears.stepAt(bandAt(which.add(0.5).div(SPOKES)).mul(ears.bands).clamp(0, ears.bands - 1).toInt(), ring.add(0.5).mul(APART).add(slid).max(0)).toVar();
    const wide = r.mul((Math.PI * 2) / SPOKES);
    const o = vec2(fract(spoke).sub(0.5).mul(wide), fract(u).sub(0.5).mul(row.mul(APART))).toVar();
    const size = min(wide, row.mul(APART)).mul(0.56).mul(smoothstep(0.03, 0.8, level).sqrt()).toVar();
    const on = smoothstep(0, px, length(o).sub(size)).oneMinus().mul(step(0, u)).mul(step(0.05, level));
    const ball = smoothstep(0, 1.3, length(o.sub(vec2(-0.3, 0.3).mul(size))).div(size.max(1e-4))).oneMinus();
    const colour = mix(mix(lamp(0, r), lamp(1, r), smoothstep(0.35, 0.8, level.add(chance.mul(0.3).sub(0.15)))), lamp(2, r).mul(1.5), ball.pow(5));
    return mix(vec3(0.004, 0.007, 0.012).add(heat(played(turnOf(q), r), r).mul(0.16)), colour.mul(ball.mul(0.8).add(0.2)), on);
  };
  // The live sound as an outline round the middle, over its own past.
  const rose = (q, r, on, under) => {
    const live = ears.heard(bandAt(turnOf(q).add(time.mul(0.02)))).toVar();
    const reach = float(ROSE[0]).add(live.mul(peak).mul(ROSE[1])).min(PANE * 0.96).toVar();
    const inside = mix(vec3(0.003, 0.005, 0.009), lamp(1, r).mul(0.55), r.div(reach).pow(3).mul(live));
    const filled = mix(under, inside, smoothstep(px.negate(), px, r.sub(reach)).oneMinus().mul(0.93).mul(on));
    return filled.add(lamp(2, r).mul(1.7).mul(line(r.sub(reach), 2.1)).mul(on)).add(lamp(1, r).mul(exp(abs(r.sub(reach)).mul(-70))).mul(live).mul(0.7).mul(on));
  };
  const window = (q, mode) => {
    const r = length(q).toVar();
    const seen = vec3(0).toVar();
    If(mode.equal(int(0)), () => {
      seen.assign(tunnel(q, r));
    }).ElseIf(mode.equal(int(1)), () => {
      seen.assign(scope(q, r));
    }).ElseIf(mode.equal(int(2)), () => {
      seen.assign(blocks(q, r));
    }).Else(() => {
      seen.assign(peas(q, r));
    });
    return rose(q, r, mode.equal(int(0)).or(mode.equal(int(3))).select(float(1), float(0)), seen);
  };
  return { metal, underglow, window };
}
