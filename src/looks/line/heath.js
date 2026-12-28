// The ridge as a range of mountains, one sheet of rock and turf: the spectrum is cut into a
// number of bands and each stands up as a peak of its own, as high as the loudest sound in it,
// with a pass between it and the next. A row keeps its peaks as it goes back, worn a little
// further into separate summits the older it is, so that rows are seen one behind another. How
// it is lit is the scene's to work out (see scene/campsite.js); with no such scene it is a plain
// sheet in the row's own colour.
import { clamp, float, floor, fract, int, max, mix, round, sin, smoothstep, vec3 } from 'three/tsl';
import { SHEET_SURFACE, sheetSkin } from '../lib/line-sheet.js';
import { mx_noise_float } from '../lib/noise.js';

// How many peaks there are across the ridge.
export const PEAKS = 15;
// Half how wide a peak's foot is, least and most, in peaks' widths, and how much steeper it
// grows towards its top (a power).
const FOOT = [1.05, 1.5];
const POINTED = 1.75;
// How much of the sound's own shape is left between the peaks, as a share of it.
const PASSES = 0.16;
// How far a peak wanders from side to side as its rows go back, in peaks' widths.
const WANDERS = 0.32;
// Where in its band a peak listens, in peaks' widths from its middle.
const LISTENS = [-0.36, 0, 0.36];
// How much is knocked off a row's peaks here and there as it ages, and over how many world
// units; the live row loses nothing.
const WORN = 0.5;
const WEARS = 2.4;

// A number of its own for each peak, 0 to 1.
const own = (n, salt) => fract(sin(n.mul(12.9898).add(salt)).mul(437.585));

// The row's levels as peaks. A peak's top is never lower than the loudest its band is heard at.
function peaked(c, row) {
  const last = c.points - 1;
  const back = row.serial.mod(4096).mul(c.u.spacing).toVar();
  const depth = row.depth.mul(c.u.spacing);
  // The sheet reads a row at a few points side by side at a time, to smooth it: what the peaks
  // near them are is worked out for the first of those and kept for the others.
  let peaks = null;
  let rough = null;
  const near = (across) => {
    const slot = floor(across).toVar();
    peaks = [-1, 0, 1].map((beside) => {
      const n = slot.add(beside).toVar();
      const wander = mx_noise_float(vec3(n.mul(3.7), 2.5, back.mul(0.22))).mul(WANDERS).add(own(n, 1.7).sub(0.5).mul(0.3));
      const heard = LISTENS.map((off) => row.heightAt(clamp(int(round(n.add(0.5 + off).div(PEAKS).mul(last))), 0, last)));
      const worn = smoothstep(-0.2, 0.35, mx_noise_float(vec3(n.mul(5.3), 7.5, back.mul(0.55)))).mul(WORN).mul(clamp(depth.div(WEARS), 0, 1)).oneMinus();
      return { middle: n.add(0.5).add(wander).toVar(), foot: mix(FOOT[0], FOOT[1], own(n, 4.1)).toVar(), tall: heard.reduce((a, b) => max(a, b)).mul(worn).toVar() };
    });
    // Spurs and gullies down its sides, which only add to it.
    const spur = (wide, long, salt) => mx_noise_float(vec3(across.mul(wide), salt, back.mul(long))).abs().mul(2.4).min(1).oneMinus();
    rough = spur(1.25, 0.45, 2.5).mul(0.3).add(spur(3.1, 1.3, 7.5).mul(0.17)).add(1).toVar();
  };
  const heightAt = (j) => {
    const across = float(j).div(last).mul(PEAKS).toVar();
    if (!peaks) near(across);
    let highest = row.heightAt(j).mul(PASSES);
    for (const { middle, foot, tall } of peaks) highest = max(highest, across.sub(middle).abs().div(foot).oneMinus().max(0).pow(POINTED).mul(tall));
    return highest.mul(rough);
  };
  return { ...row, heightAt };
}

export default {
  name: 'heath',
  home: true,
  build: (c) => {
    const range = { ...c, rowAt: (k) => peaked(c, c.rowAt(k)) };
    return sheetSkin(range, (sheet) => (c.scene?.heath ? { colour: c.scene.heath(sheet), curtain: false } : { colour: mix(c.ground, sheet.tint, sheet.fade) }));
  },
  // The scene has nothing that lands on the ridge, so the peaks are not worked out in ordinary code.
  surface: SHEET_SURFACE,
};
