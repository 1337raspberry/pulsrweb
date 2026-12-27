// The figures written round the `sigil` emblem: each of its great thorns has a label at the
// picture's edge, tied to its point by a hairline that follows it, giving the pitch of the
// loudest band it hears and how far under the sound's own peak that band is, in decibels.
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, DynamicDrawUsage, LinearFilter, Mesh, NodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, float, mix, select, texture, vec2, vec4 } from 'three/tsl';
import { MONOSPACE } from './glyphs.js';
import { THORNS, indexOf, tipOf } from './sigil-curves.js';

// The thorns with a label: which side of the picture it is on, and how far up, as a share of
// the picture's height from its middle.
const LABELS = [
  ['antler', 1, 0.42], ['wing', 1, 0.29], ['fang', 1, -0.36],
  ['crown', -1, 0.42], ['horn', -1, 0.29], ['scythe', -1, -0.36],
].map(([name, side, up]) => ({ thorn: indexOf(name), side, up }));
// A label's width and height and how far in from the picture's side it stands, as shares of
// the picture's height; and the lettering's size as a share of the label's.
const WIDE = 0.13;
const HIGH = 0.042;
const INSET = 0.075;
const LETTERS = 0.36;
// How far the hairline runs level from its label before it turns for the thorn's point, as a
// share of the picture's height, and the width in pixels of it and of the square at its end.
const LEVEL = 0.05;
const LINE = 1;
const SQUARE = 5;
// How many times a second the figures are written again.
const WRITES = 12;
// How fast a figure falls once its band goes quiet, in decibels a second, so that a peak can be read.
const FALLS = 45;
// A picture narrower than this for its height has no room for them.
const NARROWEST = 1.25;
// The analyser's lowest and highest pitch, and the decibels its levels span and the power
// they are raised by (see public/audio/level-mapper.js).
const LOW_HZ = 50;
const HIGH_HZ = 16000;
const RANGE_DB = 55;
const EXPAND = 1 / 0.6;
// Each label is a label's quad, two pieces of hairline and a square.
const QUADS = 4;

export function createMarks(c) {
  const count = LABELS.length * QUADS;
  const at = new BufferAttribute(new Float32Array(count * 4 * 3), 3).setUsage(DynamicDrawUsage);
  const read = new Float32Array(count * 4 * 2);
  const index = [];
  for (let q = 0; q < count; q++) {
    const a = q * 4;
    index.push(a, a + 1, a + 2, a, a + 2, a + 3);
    const label = Math.floor(q / QUADS);
    // Only a label's own quad reads the lettering; the rest are solid, marked by -1.
    const [top, foot] = [1 - label / LABELS.length, 1 - (label + 1) / LABELS.length];
    read.set(q % QUADS ? [-1, -1, -1, -1, -1, -1, -1, -1] : [0, foot, 1, foot, 1, top, 0, top], a * 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', at);
  geometry.setAttribute('reads', new BufferAttribute(read, 2));
  geometry.setIndex(index);

  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 2;
  const sheetOf = () => {
    const made = new CanvasTexture(canvas);
    made.generateMipmaps = false;
    made.minFilter = LinearFilter;
    made.magFilter = LinearFilter;
    return made;
  };
  let sheet = sheetOf();
  const reads = attribute('reads', 'vec2');
  const lettering = texture(sheet, vec2(reads.x.max(0), reads.y.max(0)));
  const material = new NodeMaterial();
  material.side = DoubleSide;
  material.transparent = true;
  material.depthTest = false;
  material.depthWrite = false;
  material.fog = false;
  material.lights = false;
  material.vertexNode = vec4(attribute('position', 'vec3').xy, 0.5, 1);
  material.colorNode = mix(mix(c.stops[1], c.stops[2], 0.6), c.stops[0], c.light);
  material.opacityNode = select(reads.x.lessThan(-0.5), float(0.42), lettering.a.mul(0.9));
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -0.4;

  const point = new Vector3();
  let since = Infinity;
  const held = LABELS.map(() => -RANGE_DB);

  // The pitch and the decibels of the loudest band in a thorn's stretch.
  function reading({ raw, bands }, [from, to], i) {
    let best = Math.round(from * (bands - 1));
    let loud = -1;
    for (let k = best; k <= Math.min(bands - 1, Math.ceil(to * (bands - 1))); k++) {
      const level = (raw[k] + raw[bands + k]) / 2;
      if (level > loud) [best, loud] = [k, level];
    }
    const hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** (best / (bands - 1));
    held[i] = Math.max(RANGE_DB * (Math.max(loud, 0) ** EXPAND - 1), held[i] - FALLS / WRITES, -RANGE_DB);
    return { hz, db: held[i] };
  }

  function write(ridge, high) {
    const w = Math.max(8, Math.round(high * WIDE));
    const h = Math.max(4, Math.round(high * HIGH));
    if (canvas.width !== w || canvas.height !== h * LABELS.length) {
      // A texture keeps the size it was first drawn at, so a new size needs a new one.
      sheet.dispose();
      canvas.width = w;
      canvas.height = h * LABELS.length;
      sheet = sheetOf();
      lettering.value = sheet;
    }
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    LABELS.forEach(({ thorn, side }, i) => {
      const { hz, db } = reading(ridge, THORNS[thorn].band, i);
      const x = side > 0 ? 0 : w;
      ctx.textAlign = side > 0 ? 'left' : 'right';
      ctx.font = `500 ${Math.round(h * LETTERS)}px ${MONOSPACE}`;
      ctx.fillText(`${String(Math.round(hz)).padStart(4, '0')} Hz`, x, h * (i + 0.27));
      ctx.fillText(`${db < -0.05 ? '-' : ' '}${Math.abs(db).toFixed(1).padStart(4, '0')} dB`, x, h * (i + 0.73));
    });
    sheet.needsUpdate = true;
  }

  return {
    object: mesh,
    // `heard(i)` is how loud thorn `i` is, 0 to 1, `parted` how far the halves are
    // apart, and `placed` the matrix that hangs the emblem in the world.
    frame(dt, ridge, heard, parted, placed) {
      const { x: across, y: high } = c.resolution.value;
      const aspect = across / Math.max(1, high);
      mesh.visible = aspect >= NARROWEST;
      if (!mesh.visible) return;
      since += dt;
      if (since >= 1 / WRITES) {
        since = 0;
        write(ridge, high);
      }
      // Everything here is in shares of the picture's height from its middle, and put into
      // the picture's own -1 to 1 as it is written down.
      const corner = (n, x, y) => at.setXYZ(n, (x * 2) / aspect, y * 2, 0);
      const box = (q, x0, y0, x1, y1) => {
        corner(q * 4, x0, y0);
        corner(q * 4 + 1, x1, y0);
        corner(q * 4 + 2, x1, y1);
        corner(q * 4 + 3, x0, y1);
      };
      const px = c.pixelRatio.value / high;
      const stroke = (q, x0, y0, x1, y1) => {
        const far = Math.max(Math.hypot(x1 - x0, y1 - y0), 1e-6);
        const [nx, ny] = [(-(y1 - y0) / far) * px * LINE * 0.5, ((x1 - x0) / far) * px * LINE * 0.5];
        corner(q * 4, x0 - nx, y0 - ny);
        corner(q * 4 + 1, x1 - nx, y1 - ny);
        corner(q * 4 + 2, x1 + nx, y1 + ny);
        corner(q * 4 + 3, x0 + nx, y0 + ny);
      };
      LABELS.forEach(({ thorn, side, up }, i) => {
        const [x, y, z] = tipOf(thorn, heard(thorn));
        point.set(side * (x + parted), y, z).applyMatrix4(placed).applyMatrix4(c.camera.viewProjection.value);
        const [tipX, tipY] = [(point.x * aspect) / 2, point.y / 2];
        const edge = side * (aspect / 2 - INSET);
        const inner = edge - side * WIDE * 0.62;
        const q = i * QUADS;
        const left = side > 0 ? inner : inner - WIDE;
        box(q, left, up - HIGH / 2, left + WIDE, up + HIGH / 2);
        const from = inner - side * 0.008;
        const turn = from - side * LEVEL;
        stroke(q + 1, from, up, turn, up);
        stroke(q + 2, turn, up, tipX, tipY);
        const r = (SQUARE / 2) * px;
        box(q + 3, tipX - r, tipY - r, tipX + r, tipY + r);
      });
      at.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      sheet.dispose();
    },
  };
}
