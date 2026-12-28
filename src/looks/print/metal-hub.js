// The mass the chrome tubes of `tendrils` grow out of: one body of metal run together out of
// a ball and the roots of all the tubes, so that each swells out of it with its own band.
//
// Seen from its middle every point of it lies in some direction at one distance. A straight
// tube of radius r, at the angle a from its own direction, is met at r / sin a; the ball at
// its own radius; and the largest of all these, run together, is the body.
import { Mesh, MeshBasicNodeMaterial, SphereGeometry, Vector4 } from 'three/webgpu';
import { Fn, Loop, dot, float, max, normalize, positionGeometry, pow, select, smoothstep, sqrt, uniform, uniformArray, varyingProperty, vec3 } from 'three/tsl';

// How far out the body goes, in units: beyond it there are only the tubes.
const REACH = 1.35;
// The body's own roots are this much slimmer than the tubes, so that they end inside them.
const SLIMMER = 0.95;
// How sharply the parts meet: the lower, the more metal in the corners.
const MEETS = 4;

// `roots`: the direction each tube sets out in (unit vectors). `middle` is where it is.
export function createHub({ roots, middle, metal }) {
  const lobes = uniformArray(roots.map((way) => new Vector4(way.x, way.y, way.z, 0.1)), 'vec4');
  const ball = uniform(0.5);
  const at = uniform(middle);
  const geometry = new SphereGeometry(1, 256, 168);
  const vWay = varyingProperty('vec3', 'vHubWay');

  // How far the body reaches in the direction `way`, and how that changes across it.
  const body = (way, withSlope) => {
    const total = pow(ball, MEETS).toVar();
    const slope = vec3(0).toVar();
    Loop(roots.length, ({ i }) => {
      const lobe = lobes.element(i);
      const along = dot(way, lobe.xyz).toVar();
      const beside = select(along.greaterThan(0), sqrt(max(along.mul(along).oneMinus(), 1e-6)), float(1)).toVar();
      const least = lobe.w.div(REACH).toVar();
      const far = lobe.w.div(max(max(beside, least), 1e-4)).toVar();
      total.addAssign(pow(far, MEETS));
      if (withSlope) {
        const turns = select(beside.greaterThan(least).and(along.greaterThan(0)), along.div(beside.mul(beside)), float(0));
        slope.addAssign(lobe.xyz.sub(way.mul(along)).mul(pow(far, MEETS)).mul(turns));
      }
    });
    return { reach: pow(total, 1 / MEETS), slope: slope.div(total) };
  };

  const material = new MeshBasicNodeMaterial({ fog: false });
  material.positionNode = Fn(() => {
    const way = normalize(positionGeometry).toVar();
    vWay.assign(way);
    return at.add(way.mul(body(way, false).reach));
  })();
  material.colorNode = Fn(() => {
    const way = normalize(vWay).toVar();
    const { reach, slope } = body(way, true);
    const n = normalize(way.sub(slope));
    const far = reach.toVar();
    return metal({ p: at.add(way.mul(far)), n, s: far, back: float(0), band: float(0), groove: float(0), share: float(1), shut: smoothstep(0.7, 1.1, far).oneMinus().mul(0.2) });
  })();
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    // How thick root `i` is, and the ball.
    set(i, thick, way) {
      lobes.array[i].set(way.x, way.y, way.z, thick * SLIMMER);
    },
    ball,
    at,
    dispose: () => { geometry.dispose(); material.dispose(); },
  };
}
