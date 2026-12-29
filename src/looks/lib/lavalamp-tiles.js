// The place on the screen of the goo out of the lava lamp, cut into tiles: only those with goo in
// them are drawn, and each is given the few lumps that can be seen in it, so that no pixel has to
// look through them all.
// Which they are is told by a bit for each, so there may be 64 at most.
import { Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Vector3 } from 'three/webgpu';

// How many tiles across and down the picture.
const ACROSS = 64;
const DOWN = 40;
const TILES = ACROSS * DOWN;
// Each tile is a net of this many squares a side, whose corners feel out how far off the goo is
// before any pixel does.
const CELLS = 3;

// `reach` is how far beyond itself a lump still draws its neighbours to it, `swell` how far
// beyond the lumps the goo's surface may stand, both in world units.
export function createTiles(reach, swell) {
  const geometry = new InstancedBufferGeometry();
  const points = [];
  const faces = [];
  for (let y = 0; y <= CELLS; y++) for (let x = 0; x <= CELLS; x++) points.push(x / CELLS, y / CELLS, 0);
  for (let y = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) { const k = y * (CELLS + 1) + x; faces.push(k, k + 1, k + CELLS + 2, k, k + CELLS + 2, k + CELLS + 1); }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  // Each tile's corner in the picture (-1 to 1), and its lumps' bits, sixteen to a number so that a
  // float holds them whole.
  const placed = new InstancedBufferAttribute(new Float32Array(TILES * 2), 2);
  const given = new InstancedBufferAttribute(new Float32Array(TILES * 4), 4);
  geometry.setAttribute('placed', placed);
  geometry.setAttribute('given', given);
  const size = [2 / ACROSS, 2 / DOWN];

  const bits = new Uint16Array(TILES * 4);
  const seen = new Uint8Array(TILES);
  const [a, b] = [new Vector3(), new Vector3()];
  // Lays the tiles that `lumps` (lavalamp-lumps.js) can be seen in out for `camera`.
  function lay({ heads, spans, count }, camera) {
    bits.fill(0);
    seen.fill(0);
    const up = camera.projectionMatrix.elements[5];
    const side = camera.projectionMatrix.elements[0];
    // Worked out in heights of the picture, where a ball is as wide as it is high.
    const wide = up / side;
    const half = Math.hypot(wide / ACROSS, 1 / DOWN);
    for (let i = 0; i < count; i++) {
      const [h, s] = [heads[i], spans[i]];
      a.set(h.x, h.y, h.z).applyMatrix4(camera.matrixWorldInverse);
      b.set(h.x + s.x, h.y + s.y, h.z + s.z).applyMatrix4(camera.matrixWorldInverse);
      const most = h.w + reach;
      const close = Math.min(-a.z, -b.z) - most;
      if (Math.max(-a.z, -b.z) + most < 0) continue;
      // One at the very eye may be anywhere in the picture.
      const everywhere = close < 0.3;
      const over = everywhere ? 0 : 1;
      const [ax, ay, bx, by] = everywhere ? [0, 0, 0, 0] : [(a.x / -a.z) * up, (a.y / -a.z) * up, (b.x / -b.z) * up, (b.y / -b.z) * up];
      // A ball off to the side is drawn out by the lens.
      const lens = Math.hypot(1, Math.max(Math.hypot(ax, ay), Math.hypot(bx, by)) / up);
      const wideOf = (r) => (over ? (r * up * lens) / (close + most - r) + half : 1e3);
      const r = wideOf(most);
      const tight = wideOf(h.w + swell);
      const [x0, x1] = [Math.min(ax, bx) - r, Math.max(ax, bx) + r].map((x) => Math.min(Math.max(Math.floor(((x / wide + 1) / 2) * ACROSS), 0), ACROSS - 1));
      const [y0, y1] = [Math.min(ay, by) - r, Math.max(ay, by) + r].map((y) => Math.min(Math.max(Math.floor(((y + 1) / 2) * DOWN), 0), DOWN - 1));
      const [dx, dy] = [bx - ax, by - ay];
      const square = Math.max(dx * dx + dy * dy, 1e-9);
      for (let y = y0; y <= y1; y++) {
        const py = ((y + 0.5) / DOWN) * 2 - 1 - ay;
        for (let x = x0; x <= x1; x++) {
          const px = (((x + 0.5) / ACROSS) * 2 - 1) * wide - ax;
          const along = Math.min(Math.max((px * dx + py * dy) / square, 0), 1);
          const far = (px - dx * along) ** 2 + (py - dy * along) ** 2;
          if (far > r * r) continue;
          const k = y * ACROSS + x;
          bits[k * 4 + (i >> 4)] |= 1 << (i & 15);
          if (far < tight * tight) seen[k] = 1;
        }
      }
    }
    let n = 0;
    for (let k = 0; k < TILES; k++) {
      if (!seen[k]) continue;
      placed.array[n * 2] = (k % ACROSS) * size[0] - 1;
      placed.array[n * 2 + 1] = Math.floor(k / ACROSS) * size[1] - 1;
      for (let q = 0; q < 4; q++) given.array[n * 4 + q] = bits[k * 4 + q];
      n++;
    }
    geometry.instanceCount = n;
    placed.needsUpdate = given.needsUpdate = true;
  }
  // One small tile in the picture's corner with nothing in it, to have the shaders made.
  function blank() {
    placed.array.set([-1, -1]);
    given.array.fill(0, 0, 4);
    placed.needsUpdate = given.needsUpdate = true;
    geometry.instanceCount = 1;
  }
  // How far apart the ways of a square's opposite corners are, for a camera, a unit from the eye.
  const spread = (camera) => Math.hypot(size[0] / CELLS / camera.projectionMatrix.elements[0], size[1] / CELLS / camera.projectionMatrix.elements[5]);
  return { geometry, size, lay, blank, spread };
}
