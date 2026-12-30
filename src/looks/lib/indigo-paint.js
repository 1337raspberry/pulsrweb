// The colours of the `indigo` look, worked out of any palette: three shades for the three sides of a
// cube, far enough apart that it reads as one whatever the palette's own colours are, with the same
// for dark glass, and what goes with them. All of them are display values, as a colour is written,
// because the shades slide into one another by eye.
import { Color } from 'three/webgpu';
import { uniform } from 'three/tsl';
import { colourOfLab, labOf } from './colour.js';

// The lightness (OKLab's, 0 to 1) the top of a cube may have, and how much darker the left and the
// right side are than it, at the least and at the most, on a dark page and on a light one.
const SIDES = {
  dark: { top: [0.74, 0.93], left: [0.15, 0.21], right: [0.4, 0.47] },
  light: { top: [0.5, 0.74], left: [0.16, 0.2], right: [0.36, 0.42] },
};
// The least a side stands out of the page by: the right one of a dark page, and the top of a light one,
// where a page of a middling colour, from MIDDLING up, has it paler than the page and the left side
// darker.
const STANDS_OUT = 0.1;
const PALER = 0.13;
const MIDDLING = 0.55;
// Glass: the lightness of its three sides on a black page, and how much of the page's own is added;
// how much darker than the page they are on a light one; and how much of the first stop's colour and
// of the page's own there is in it.
const GLASS = { dark: [0.33, 0.235, 0.165], page: 0.4, light: [0.05, 0.11, 0.19], colour: 0.24, tinted: 0.7 };
// How much darker than the left side a tile's flat face is, how much paler an edge is than the
// top, and how pale the hottest of all is, with how much of the colour is left in each.
const TILE = { by: 0.085, colour: 0.95 };
const EDGE = { by: 0.09, most: 0.985, colour: 0.62 };
const HOT = { dark: 0.955, light: 0.93, colour: 0.24 };

const clamp = (x, [from, to]) => Math.min(Math.max(x, from), to);

// A colour in OKLab at another lightness, with `keeps` of its colourfulness, less where a screen
// cannot show that much of it. A darker one is less colourful by as much, unless it is to be as `strong`.
export function shade([L, a, b], to, keeps = 1, strong = false) {
  const least = L > 0.02 && !strong ? Math.min(to / L, 1) : 1;
  let k = keeps * least;
  for (let i = 0; i < 12; i++) {
    const [x, y, z] = [a * k, b * k, to];
    const l = (z + 0.3963377774 * x + 0.2158037573 * y) ** 3;
    const m = (z - 0.1055613458 * x - 0.0638541728 * y) ** 3;
    const s = (z - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const parts = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (parts.every((p) => p > -0.002 && p < 1.004)) break;
    k *= 0.92;
  }
  return [to, a * k, b * k];
}

// Every colour of the look, in OKLab, from the palette's three stops and its background.
export function shadesOf(stops, page, light) {
  const [dark, mid, pale] = [...stops].sort((p, q) => p[0] - q[0]);
  const own = light ? SIDES.light : SIDES.dark;
  let top = clamp(pale[0], own.top);
  let left = clamp(mid[0], [top - own.left[1], top - own.left[0]]);
  let right = clamp(dark[0], [top - own.right[1], top - own.right[0]]);
  if (page[0] > MIDDLING && [top, left].some((side) => Math.abs(side - page[0]) < PALER)) {
    top = Math.min(page[0] + PALER, 0.975);
    left = Math.min(left, page[0] - PALER);
    right = Math.min(right, left - 0.17);
  }
  if (page[0] <= MIDDLING) {
    right = Math.max(right, page[0] + STANDS_OUT);
    left = Math.max(left, right + 0.13);
    top = Math.max(top, left + own.left[0]);
  }
  const glass = (light ? GLASS.light.map((by) => page[0] - by) : GLASS.dark.map((L) => L + page[0] * GLASS.page));
  return {
    sides: [shade(pale, top), shade(mid, left), shade(dark, right)],
    glass: glass.map((L) => {
      const [, a, b] = shade(stops[0], L, GLASS.colour);
      return shade([L, a + page[1] * GLASS.tinted, b + page[2] * GLASS.tinted], L);
    }),
    tiles: stops.map((stop) => shade(stop, left - TILE.by, TILE.colour, true)),
    edge: shade(pale, Math.min(top + EDGE.by, EDGE.most), EDGE.colour),
    hot: shade(pale, Math.max(light ? HOT.light : HOT.dark, top + 0.01), HOT.colour),
    page,
  };
}

// The same as uniforms, kept to the palette by update(). `day` is 1 on a light page.
export function createPaint(c) {
  const three = () => [0, 1, 2].map(() => uniform(new Color()));
  const paint = { sides: three(), glass: three(), tiles: three(), edge: uniform(new Color()), hot: uniform(new Color()), page: uniform(new Color()), day: c.light, update };
  let last = '';
  // three's own way from linear light to display values; the parts are used as they come.
  const put = (to, lab) => colourOfLab(lab, to.value).convertLinearToSRGB();
  function update() {
    const now = [...c.stops, c.background].map(({ value }) => value.getHex()).join() + c.light.value;
    if (now === last) return;
    last = now;
    const made = shadesOf(c.stops.map((stop) => labOf(stop.value)), labOf(c.background.value), c.light.value > 0.5);
    for (const name of ['sides', 'glass', 'tiles']) made[name].forEach((lab, i) => put(paint[name][i], lab));
    for (const name of ['edge', 'hot', 'page']) put(paint[name], made[name]);
  }
  update();
  return paint;
}
