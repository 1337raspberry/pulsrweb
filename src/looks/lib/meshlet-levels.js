// A mesh cut into meshlets (clusters of up to 64 triangles, each with a ball round it and a
// cone its faces look out through) at several levels of detail, each coarser than the last
// and with how far it strays from the mesh: what three's meshlet drawing pipeline draws,
// worked out away from the page. The pipeline would work it out for itself, but on the
// page's own thread, where a large mesh stops the picture. What comes out is plain arrays
// in the form its `createMeshlets` (utils/MeshletGeometryUtils.js) gives in three 0.188:
// scene/meshlets.js hands them on.
import { MeshoptClusterizer } from 'three/addons/libs/meshopt_clusterizer.module.js';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// How many triangles a cluster holds; one with fewer is made up with triangles of no size.
const TRIANGLES = 64;
// How strongly a cluster's faces are kept to looking one way, over being close together.
const CONE = 0.25;
// Four numbers a row, and five rows a cluster: its ball, its cone, and three this kind of
// level leaves empty.
const ROWS = 5;
// The levels after the first: how many of the mesh's triangles each keeps, how far it may
// stray, as a share of the mesh's size, and how much a normal turned counts as straying.
const LEVELS = [
  { keep: 0.5, stray: 0.004, turned: 0.12 },
  { keep: 0.22, stray: 0.012, turned: 0.08 },
  { keep: 0.085, stray: 0.03, turned: 0.05 },
  { keep: 0.03, stray: 0.08, turned: 0.03 },
  { keep: 0.01, stray: 0.2, turned: 0.015 },
];

export const ready = Promise.all([MeshoptClusterizer.ready, MeshoptSimplifier.ready]);

// The clusters of the triangles `index`, each `{ triangles, ball }`.
function clustersOf(index, position) {
  const made = MeshoptClusterizer.buildMeshlets(index, position, 3, TRIANGLES * 3, TRIANGLES, CONE);
  const balls = MeshoptClusterizer.computeMeshletBounds(made, position, 3);
  return Array.from({ length: made.meshletCount }, (_, n) => {
    const { triangles, vertices } = MeshoptClusterizer.extractMeshlet(made, n);
    return { triangles: Uint32Array.from(triangles, (v) => vertices[v]), ball: balls[n] };
  });
}

// The mesh `{ position, normal, uv, index }` in clusters. Call it once `ready` has settled.
export function meshletLevels({ position, normal, uv, index }) {
  const points = position.length / 3;
  const looks = new Float32Array(points * 3);
  looks.set(normal);
  const size = MeshoptSimplifier.getScale(position, 3);
  const levels = [{ clusters: clustersOf(index, position), stray: 0 }];
  let last = index;
  let stray = 0;
  for (const level of LEVELS) {
    const want = Math.min(last.length, Math.max(3, Math.floor((index.length * level.keep) / 3) * 3));
    const [fewer, off] = MeshoptSimplifier.simplifyWithAttributes(last, position, 3, looks, 3, [level.turned, level.turned, level.turned], null, want, level.stray, ['RegularizeLight', 'Permissive']);
    if (fewer.length < 3 || fewer.length > last.length * 0.9) break;
    last = fewer;
    stray += off * size;
    levels.push({ clusters: clustersOf(last, position), stray });
  }

  const vertexArray = new Float32Array(points * 8);
  for (let v = 0; v < points; v++) {
    vertexArray.set([position[v * 3], position[v * 3 + 1], position[v * 3 + 2], uv[v * 2], normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2], uv[v * 2 + 1]], v * 8);
  }
  const count = levels.reduce((sum, { clusters }) => sum + clusters.length, 0);
  const indexArray = new Uint32Array(count * TRIANGLES * 3);
  const chunkArray = new Float32Array(count * ROWS * 4);
  // Each level as `[first triangle, triangles, first cluster, how far it strays]`.
  const lods = [];
  let at = 0;
  for (const { clusters, stray: far } of levels) {
    lods.push([at * TRIANGLES, clusters.length * TRIANGLES, at, far]);
    for (const { triangles, ball } of clusters) {
      const from = at * TRIANGLES * 3;
      indexArray.fill(triangles[0], from, from + TRIANGLES * 3);
      indexArray.set(triangles, from);
      chunkArray.set([ball.centerX, ball.centerY, ball.centerZ, ball.radius, ball.coneAxisX, ball.coneAxisY, ball.coneAxisZ, ball.coneCutoff], at * ROWS * 4);
      at++;
    }
  }
  return { vertexArray, indexArray, chunkArray, lods, triangles: index.length / 3 };
}
