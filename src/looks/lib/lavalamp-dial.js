// The dial of one of the amplifier's meters, drawn in one material on a flat card: the printed
// scale, the needle and its shadow, the bulbs behind the paper, and the glass in front.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter } from 'three/webgpu';
import { abs, cameraPosition, clamp, dot, exp, float, fwidth, luminance, max, min, mix, normalize, positionWorld, reflect, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { placeOf } from './lavalamp-needles.js';

// The card's width, where its height is 1; all of the drawing is laid out in those units.
export const ASPECT = 1.62;
// The needle turns about a point below the card, this far to each side of upright, in radians.
const PIVOT = [0, -0.72];
const SWING = 0.67;
// How far from there the scale's line and the needle's tip are.
const ARC = 0.98;
const TIP = 1.09;
// The marks on the scale, in decibels: those over 0 are in red.
const MARKS = [-20, -10, -7, -5, -3, -2, -1, 0, 1, 2, 3];
// The printed sheet's height, in pixels.
const SHEET = 640;

const angleOf = (place) => (place - 0.5) * 2 * SWING;

// The printed scale: its red channel holds the black ink and its green the red ink.
export function scaleSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SHEET * ASPECT);
  canvas.height = SHEET;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, canvas.width, SHEET);
  g.globalCompositeOperation = 'lighter';
  const at = (angle, r) => [canvas.width / 2 + (PIVOT[0] + Math.sin(angle) * r) * SHEET, SHEET / 2 - (PIVOT[1] + Math.cos(angle) * r) * SHEET];
  const arc = (from, to, r, wide, ink) => {
    g.strokeStyle = ink;
    g.lineWidth = wide * SHEET;
    g.beginPath();
    g.arc(...at(0, 0), r * SHEET, from - Math.PI / 2, to - Math.PI / 2);
    g.stroke();
  };
  const BLACK = '#f00';
  const RED = '#0f0';
  const zero = angleOf(placeOf(0));
  arc(angleOf(0) - 0.01, zero, ARC, 0.014, BLACK);
  arc(zero, angleOf(1) + 0.012, ARC + 0.018, 0.052, RED);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 ${0.105 * SHEET}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  g.lineWidth = 0.013 * SHEET;
  for (const db of MARKS) {
    const angle = angleOf(placeOf(db));
    g.strokeStyle = g.fillStyle = db > 0 ? RED : BLACK;
    g.beginPath();
    g.moveTo(...at(angle, ARC));
    g.lineTo(...at(angle, ARC + 0.085));
    g.stroke();
    g.save();
    g.translate(...at(angle, ARC + 0.15));
    g.rotate(angle);
    g.fillText(String(Math.abs(db)), 0, 0);
    g.restore();
  }
  const sheet = new CanvasTexture(canvas);
  sheet.minFilter = LinearMipmapLinearFilter;
  sheet.magFilter = LinearFilter;
  sheet.anisotropy = 8;
  return sheet;
}

// Paper with the bulbs behind it: it is cream, and their colour is the palette's `tint`, let down
// so that ink stands out on it.
export function paperOf(tint) {
  const most = max(max(tint.r, max(tint.g, tint.b)), 0.03).toVar();
  const hue = max(tint, 0.03).div(most).toVar();
  return { most, hue, vivid: mix(hue.pow(vec3(1.5)).mul(0.95), vec3(1, 0.88, 0.68).mul(0.7), 0.12) };
}

// The colour of the card at this pixel, before film is made of it. `sheet` is the printed
// scale, `place` where the needle stands on it, `bulbs` how bright the bulbs behind are, `tint`
// their colour, and `n` the way the glass faces.
export function dial(light, { sheet, place, bulbs, tint, n }) {
  const at = uv().sub(0.5).mul(vec2(ASPECT, 1));
  const ink = texture(sheet, uv());
  const angle = place.sub(0.5).mul(2 * SWING);
  const way = vec2(angle.sin(), angle.cos());
  const pixel = max(fwidth(at.y), 1e-4);
  // How much of the needle, moved by `off` and softened by `soft`, covers a point. It tapers
  // to its tip.
  const needle = (off, soft) => {
    const from = at.sub(vec2(...PIVOT)).sub(off);
    const along = dot(from, way);
    const side = abs(from.x.mul(way.y).sub(from.y.mul(way.x)));
    const wide = mix(0.018, 0.0085, clamp(along.div(TIP), 0, 1));
    const edge = pixel.mul(0.75).add(soft);
    return smoothstep(wide.sub(edge.mul(0.5)), wide.add(edge), side).oneMinus()
      .mul(smoothstep(float(TIP).sub(edge), float(TIP).add(edge), along).oneMinus());
  };
  const hand = needle(vec2(0), 0);
  const shadow = needle(vec2(0.035, -0.03), 0.02).mul(0.38);

  // Two small bulbs behind the paper, low down at each side.
  const bulb = (x) => { const d = at.sub(vec2(x, -0.42)); return exp(dot(d, d).mul(-2.6)); };
  const glow = bulb(-0.5).add(bulb(0.5)).mul(0.95).add(0.38);
  const edges = smoothstep(0.0, 0.16, min(float(0.5).sub(abs(at.y)), float(ASPECT / 2).sub(abs(at.x)))).mul(0.6).add(0.4);
  const { most, hue, vivid } = paperOf(tint);
  const lit = glow.mul(edges).mul(bulbs).toVar();
  const paper = vivid.mul(lit).toVar();
  // The red ink is lit as the paper is, not by what the paper lets through, so that it stays red
  // on a dial of any colour: bright on a pale or a cold one, and deep on one that is red itself.
  // On a palette with no colour it is only a grey.
  const coloured = smoothstep(0.05, 0.4, most.sub(min(tint.r, min(tint.g, tint.b))).div(most));
  const reddish = hue.r.sub(max(hue.g, hue.b)).max(0);
  const red = mix(vec3(luminance(vivid).mul(0.2)), vec3(0.8, 0.012, 0.02).mul(mix(1, 0.42, smoothstep(0.1, 0.6, reddish))), coloured);
  let card = mix(paper, paper.mul(0.05), ink.r);
  card = mix(card, red.mul(lit), ink.g);
  card = card.mul(shadow.oneMinus());
  card = mix(card, paper.mul(0.03), hand);
  // The room's light on the paper itself, for when it is day.
  card = card.add(light.fall(positionWorld, n, { shadows: [] }).mul(mix(0.35, 0.03, max(max(ink.r, ink.g.mul(0.8)), hand))).mul(0.5));

  // The glass: the room on it, and a soft slanting sheen across one corner.
  const v = normalize(cameraPosition.sub(positionWorld));
  const fresnel = float(1).sub(clamp(dot(n, v), 0, 1)).pow(5);
  const sheen = smoothstep(0.1, 0.95, at.x.mul(0.5).add(at.y)).mul(smoothstep(0.1, 0.16, at.x.mul(0.62).add(at.y))).mul(0.055);
  return card.add(light.shown(positionWorld, reflect(v.negate(), n), 0.06).mul(fresnel.mul(0.9).add(0.05)))
    .add(light.colour.mul(light.power).mul(0.5).add(light.sky).add(light.moon.mul(0.3)).mul(sheen));
}
