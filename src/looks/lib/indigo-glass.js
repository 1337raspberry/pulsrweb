// The glass behind the `indigo` look: the big cube before it is there, seen as six panes about a
// point, which turns in as a path begins and stays faintly; and the outline that runs out from the
// big cube as it lands. One flat sheet across the line of sight.
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, Quaternion, Vector3, Vector4 } from 'three/webgpu';
import { Fn, atan, clamp, cos, exp, float, floor, fwidth, length, max, min, mix, sin, smoothstep, uniform, varying, vec2, vec3, vec4, positionLocal } from 'three/tsl';
import { evened, flatly } from './indigo-boxes.js';
import { toLinear } from './filter-kit.js';

// The sheet's half width, in radii of the six panes: as far as an outline runs.
const SHEET = 2.4;
const SIXTH = Math.PI / 3;
// How far an outline has run `since` seconds after a landing, in radii past the cube's own, and how
// strong it still is.
const RUNS = { by: 1.15, takes: 0.42, dies: 0.3 };
const ahead = new Vector3(1, 1, 1).normalize();

export const ringAt = (since) => ({ out: 1 + RUNS.by * (1 - Math.exp(-since / RUNS.takes)), strength: Math.exp(-since / RUNS.dies) });

export function createGlass(paint) {
  // `panes`: how far they are turned, how strong they are and how their light has shifted;
  // `ring`: how far out the outline is, how strong and how wide.
  const u = { panes: uniform(new Vector4()), ring: uniform(new Vector4(1, 0, 0.02, 0)), size: uniform(1) };
  const material = new MeshBasicNodeMaterial();
  Object.assign(material, { transparent: true, depthTest: false, depthWrite: false });
  const sheet = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), ahead);
  // The sheet's own up is the picture's.
  const right = new Vector3(1, 0, -1).normalize();
  const up = new Vector3().crossVectors(ahead, right);
  const at = varying(positionLocal.xy.mul(SHEET));
  material.vertexNode = flatly(vec3(...right.toArray()).mul(positionLocal.x).add(vec3(...up.toArray()).mul(positionLocal.y)).mul(u.size.mul(SHEET)));

  // How far out a point is, 1 on the hexagon with corners straight up and down, and which of the six
  // panes it is in, with how far it is from the seams beside it.
  const hexagon = (p) => {
    const angle = atan(p.x, p.y);
    const pane = floor(angle.div(SIXTH));
    const off = angle.sub(pane.add(0.5).mul(SIXTH));
    const r = length(p);
    return { out: r.mul(cos(off)).div(Math.cos(SIXTH / 2)), seam: r.mul(sin(float(SIXTH / 2).sub(off.abs()))), pane };
  };

  material.fragmentNode = Fn(() => {
    const [turn, strength, shift] = [u.panes.x, u.panes.y, u.panes.z];
    const p = vec2(at.x.mul(cos(turn)).sub(at.y.mul(sin(turn))), at.x.mul(sin(turn)).add(at.y.mul(cos(turn)))).toVar();
    const { out, seam, pane } = hexagon(p);
    const pixel = max(fwidth(at.x), fwidth(at.y)).mul(0.9).toVar();
    const inside = smoothstep(pixel.negate(), pixel, out.sub(1)).oneMinus();
    const tone = pane.mul(2.1).add(shift).add(p.x.mul(1.6)).sub(p.y.mul(1.1)).sin().mul(0.5).add(0.5).toVar();
    const g = mix(paint.glass[2], paint.glass[0], tone.mul(0.9)).toVar();
    g.assign(mix(g, paint.edge, smoothstep(0.2, 0.9, length(p.sub(vec2(-0.3, 0.35)))).oneMinus().mul(tone).mul(0.2)));
    // Two panes meet in a dark groove with a bright edge to it.
    const groove = smoothstep(pixel.mul(0.5), pixel.mul(1.8), seam).oneMinus();
    const bevel = smoothstep(pixel.mul(1.6), pixel.mul(2.8), seam).mul(smoothstep(pixel.mul(2.8), pixel.mul(4.6), seam).oneMinus());
    g.assign(mix(g, mix(paint.page, paint.glass[2], 0.4), groove));
    g.assign(mix(g, paint.edge, bevel.mul(0.32)));
    g.assign(mix(g, paint.edge, smoothstep(pixel.mul(3), pixel.mul(1.6), out.sub(1).abs()).mul(inside).mul(0.4)));
    const panes = inside.mul(strength);

    const ring = hexagon(at).out.sub(u.ring.x).toVar();
    // Sharp in front and trailing off behind.
    const line = mix(exp(ring.div(u.ring.z)), smoothstep(0, pixel.mul(1.6), ring).oneMinus(), ring.greaterThan(0).toFloat()).mul(u.ring.y).clamp(0, 1).toVar();
    const shown = mix(mix(paint.page, g, panes), mix(paint.edge, paint.sides[1], paint.day), line).toVar();
    const there = max(min(inside, strength.mul(1000)), line);
    return vec4(toLinear(evened(clamp(shown, 0, 1))), there);
  })();

  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  // Under everything else there is.
  mesh.renderOrder = -1;
  return { mesh, u, dispose() { mesh.geometry.dispose(); material.dispose(); } };
}
