import { expect, test } from 'vitest';
import { createRoom, joinRooms, placed } from '../src/looks/print/idkfa-build.js';
import { createDraw } from '../src/looks/print/idkfa-draw.js';
import { LEVELS, TINTS } from '../src/looks/print/idkfa-palette.js';

// A look at two plain rooms 200 long: the first 200 wide, with a way 60 wide through a solid wall
// into the second, which is 400 wide. All is colour 1 but the figures, which are colour 2.
const WIDE = 320;
const FIGURE = 2;
const plain = (colour, w = 64, h = 64) => ({ w, h, data: new Uint8Array(w * h).fill(colour) });
const maps = new Uint8Array(TINTS * LEVELS * 256).map((_, i) => i & 255);
const sprite = { ...plain(FIGURE, 40, 56), ox: 20, oy: 56 };

function look(eyeAt, ...stand) {
  const stone = plain(1);
  const dress = { floor: 0, ceil: 128, floorTex: stone, ceilTex: stone, wall: stone, step: stone, light: 1, tint: 0 };
  const near = createRoom(placed(0, 0, 0));
  const first = near.sector([[0, -100], [200, -100], [200, -30], [200, 30], [200, 100], [0, 100]], dress);
  near.sector([[200, -30], [216, -30], [216, 30], [200, 30]], dress);
  const a = near.done();
  const next = createRoom(placed(216, 0, 0));
  const second = next.sector([[0, -200], [200, -200], [200, 200], [0, 200], [0, 30], [0, -30]], dress);
  const b = next.done();
  expect(joinRooms(a, b)).toBeGreaterThan(0);
  for (const sector of [...a.sectors, ...b.sectors]) Object.assign(sector, { lit: 1, tint: 0, shiftX: 0, shiftY: 0 });
  const draw = createDraw();
  draw.size(WIDE, 200, 168);
  const eye = { x: 40, y: 0, z: 41, angle: 0, sector: first, ...eyeAt };
  draw.world(eye, maps);
  draw.figures(eye, stand.map(([x, y]) => ({ x, y, z: 0, sector: x > 216 ? second : first, sprite })), maps);
  // How many columns of the picture have some of a figure in them.
  return Array.from({ length: WIDE }, (_, x) => x).filter((x) => {
    for (let y = 0; y < 168; y++) if (draw.picture[y * WIDE + x] === FIGURE) return true;
    return false;
  }).length;
}

// How wide a figure `deep` away is drawn, in pixels.
const across = (deep) => (sprite.w * 160) / deep;

test('a figure in the next room does not show through the wall beside the way in', () => {
  expect(look({}, [300, 0])).toBeCloseTo(across(260), -0.5);
  expect(look({}, [300, 120])).toBe(0);
  expect(look({}, [300, -120])).toBe(0);
});

test('a figure half behind the edge of the way in is cut off there', () => {
  // The edge is at 30 to the side of 160 away, which is 48.75 to the side at the figure.
  const seen = look({}, [300, 49]);
  expect(seen).toBeGreaterThan(across(260) * 0.3);
  expect(seen).toBeLessThan(across(260) * 0.7);
});

test('a figure close to a wall that slants away is drawn whole', () => {
  // Its side stands out through the wall, being always turned to the eye.
  expect(look({}, [180, 88])).toBeGreaterThanOrEqual(Math.floor(across(140)) - 1);
});
