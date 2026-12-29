// The name on the amplifier's face: heavy capitals cast in gold, every letter drawn here as an
// outline.
import { BufferAttribute, CanvasTexture, ExtrudeGeometry, LinearFilter, Path, Shape } from 'three/webgpu';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const NAME = 'RASPSOFT';

// ---- drawing ---------------------------------------------------------------------------

// An outline through corners `[x, y, how far it is rounded]`.
function outline(corners, Made = Shape) {
  const path = new Made();
  corners.forEach(([x, y, r = 0], i) => {
    const toward = (to) => {
      const [dx, dy] = [to[0] - x, to[1] - y];
      const long = Math.hypot(dx, dy);
      return [x + (dx / long) * r, y + (dy / long) * r];
    };
    const from = toward(corners.at(i - 1));
    const to = toward(corners[(i + 1) % corners.length]);
    if (i === 0) path.moveTo(...from);
    else path.lineTo(...from);
    // Nearly a quarter circle.
    const pull = ([a, b]) => [a + (x - a) * 0.6, b + (y - b) * 0.6];
    if (r > 0) path.bezierCurveTo(...pull(from), ...pull(to), ...to);
  });
  path.closePath();
  return path;
}
const block = (corners, ...holes) => {
  const shape = outline(corners);
  shape.holes = holes.map((hole) => outline(hole, Path));
  return shape;
};

// Sets letters in a row, `{ width, ... }` each, `gap` apart and closer or wider for the pairs in
// `kern`: calls `place(letter, x)` for each and gives back how long the row is.
function set(letters, gap, kern, place, name = NAME) {
  let x = 0;
  [...name].forEach((each, i) => {
    if (i) x += gap + (kern[name[i - 1] + each] ?? 0);
    place(letters[each], x, i);
    x += letters[each].width;
  });
  return x;
}

// ---- the letters -----------------------------------------------------------------------

// Capitals with square shoulders, wide and close set. Uprights are 0.29 of the height and level
// strokes 0.2.
const LETTERS = {
  R: { width: 1.24, shape: () => block([[0, 0], [0, 1], [1.22, 1, 0.26], [1.22, 0.36, 0.22], [1.02, 0.36], [1.26, 0], [0.92, 0], [0.7, 0.34], [0.29, 0.34], [0.29, 0]], [[0.29, 0.53], [0.29, 0.8], [0.93, 0.8, 0.09], [0.93, 0.53, 0.09]]) },
  A: { width: 1.3, shape: () => block([[0, 0], [0.41, 1, 0.05], [0.89, 1, 0.05], [1.3, 0], [0.98, 0], [0.905, 0.19], [0.395, 0.19], [0.32, 0]], [[0.47, 0.375], [0.83, 0.375], [0.68, 0.76, 0.03], [0.62, 0.76, 0.03]]) },
  S: {
    width: 1.2,
    shape: () => block([
      [1.17, 1, 0.24], [1.17, 0.67], [0.89, 0.67], [0.89, 0.8, 0.06], [0.28, 0.8, 0.07], [0.28, 0.605, 0.07], [1.2, 0.605, 0.24], [1.2, 0, 0.24], [0.02, 0, 0.24], [0.02, 0.33], [0.3, 0.33],
      [0.3, 0.2, 0.06], [0.91, 0.2, 0.07], [0.91, 0.4, 0.07], [0, 0.4, 0.24], [0, 1, 0.24],
    ]),
  },
  P: { width: 1.2, shape: () => block([[0, 0], [0, 1], [1.2, 1, 0.26], [1.2, 0.32, 0.26], [0.29, 0.32], [0.29, 0]], [[0.29, 0.515], [0.29, 0.8], [0.91, 0.8, 0.09], [0.91, 0.515, 0.09]]) },
  O: { width: 1.28, shape: () => block([[0, 0, 0.26], [0, 1, 0.26], [1.28, 1, 0.26], [1.28, 0, 0.26]], [[0.29, 0.2, 0.09], [0.99, 0.2, 0.09], [0.99, 0.8, 0.09], [0.29, 0.8, 0.09]]) },
  F: { width: 1.08, shape: () => block([[0, 0], [0, 1], [1.1, 1], [1.1, 0.79], [0.29, 0.79], [0.29, 0.59], [1, 0.59], [1, 0.39], [0.29, 0.39], [0.29, 0]]) },
  T: { width: 1.16, shape: () => block([[0, 1], [1.16, 1], [1.16, 0.79], [0.725, 0.79], [0.725, 0], [0.435, 0], [0.435, 0.79], [0, 0.79]]) },
};
const KERN = { RA: -0.05, AS: -0.05, FT: -0.02, OF: 0.03, PS: -0.01 };

// How tall the letters are on the face, in world units, and how far apart, in letters' heights.
const SIZE = 0.136;
const GAP = 0.16;

// The name standing out along z, its middle at the origin. It is rounded right over from edge to
// edge, so that each stroke has a line of light along it.
export function lettering() {
  const parts = [];
  const long = set(LETTERS, GAP, KERN, ({ shape }, x) => {
    const cast = new ExtrudeGeometry(shape(), { depth: 0.03, bevelThickness: 0.1, bevelSize: 0.085, bevelOffset: -0.085, bevelSegments: 8, curveSegments: 10 }).translate(x, 0, 0);
    // Its faces are joined up, or every one of them would show in the gloss.
    cast.deleteAttribute('normal');
    cast.deleteAttribute('uv');
    const joined = mergeVertices(cast, 1e-4);
    joined.computeVertexNormals();
    joined.setAttribute('uv', new BufferAttribute(new Float32Array(joined.attributes.position.count * 2), 2));
    parts.push(joined);
  });
  return mergeGeometries(parts).translate(-long / 2, -0.5, 0).scale(SIZE, SIZE, SIZE);
}

// The shade raised letters throw on the face about them, as a picture `wide` by `high` round the
// middle of the badge: its red says how deep.
export function shadeOf(geometry, wide, high) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * high) / wide);
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / wide;
  const { position } = geometry.attributes;
  const index = geometry.index?.array ?? Array.from({ length: position.count }, (_, i) => i);
  // Drawn off the picture, so that only its shadow falls there.
  g.shadowColor = '#f00';
  g.shadowBlur = 0.022 * scale;
  g.shadowOffsetX = canvas.width * 2;
  g.shadowOffsetY = 0.01 * scale;
  g.beginPath();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const at = [position.getX(index[i + k]) * scale - canvas.width * 1.5, canvas.height / 2 - position.getY(index[i + k]) * scale];
      if (k) g.lineTo(...at);
      else g.moveTo(...at);
    }
    g.closePath();
  }
  g.fill();
  const sheet = new CanvasTexture(canvas);
  sheet.minFilter = LinearFilter;
  sheet.generateMipmaps = false;
  return sheet;
}
