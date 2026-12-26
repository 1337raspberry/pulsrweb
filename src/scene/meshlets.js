// Very finely modelled things, drawn as meshlets: a mesh cut into clusters of up to 64
// triangles at several levels of detail, of which the graphics card itself picks, every
// frame, the few that are in sight, not hidden behind others, and no finer than the screen
// can show. It is three's own experimental drawing pipeline (MeshletDrawingPipeline), kept
// here to the meshes that ask for it: every other mesh is drawn as it always was, and
// until a scene first asks, none of its code is fetched.
//
// A scene hands over a light geometry, which is an ordinary one, together with the
// clusters of the full one, worked out by the scene away from the page (see
// looks/lib/meshlet-levels.js). A mesh with that light geometry is then drawn from the
// clusters wherever the pipeline can draw it, and as the light geometry wherever it
// cannot: on WebGL 2, in the six-sided pictures of the surroundings, and until the
// clusters are here.
import { BufferAttribute, BufferGeometry, Sphere, StandardDrawingPipeline, Vector3, Vector4 } from 'three/webgpu';
import { remakeDrawn } from './chain.js';

// How far what is drawn may stray from the full mesh, in pixels of a picture `STRAY_HIGH`
// pixels tall: more in a finer picture, whose pixels are smaller.
const STRAY = 1.5;
const STRAY_HIGH = 1000;
// What is hidden is known from the frame before, so meshes that have only just come are
// drawn whole, every one that faces the camera: tens of millions of triangles, enough at
// once for the system to take the graphics card for stuck. They are drawn coarse to
// begin with, straying by this many times as much, and come to their full detail over
// this many frames.
const NEW_STRAY = 10;
const NEW_FRAMES = 8;
// How long after the last scene that draws meshlets has gone the memory held for them is
// given back, in milliseconds: long enough for the same scene to come again in a new look.
const HELD_FOR = 1500;
// The vertices are `[position, uv.x]`, `[normal, uv.y]`: two rows of four numbers each.
const STRIDE = 2;

// What the pipeline takes for a geometry's clusters, from the plain arrays `made`.
function clustersOf(geometry, { vertexArray, indexArray, chunkArray, lods }) {
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  // The ball round the full mesh, which strays outside the light one's.
  let most = 0;
  const middle = geometry.boundingSphere.center;
  const point = new Vector3();
  for (let i = 0; i < vertexArray.length; i += STRIDE * 4) most = Math.max(most, point.fromArray(vertexArray, i).distanceToSquared(middle));
  return {
    vertexArray, indexArray, chunkArray,
    stride: STRIDE,
    chunkCount: chunkArray.length / 20,
    maxChunks: lods[0][1] / 64,
    lodCount: lods.length,
    lodOffsetValues: Array.from({ length: 6 }, (_, n) => new Vector4(...(lods[n] ?? [0, 0, 0, 0]))),
    lodTriangleEnds: lods.map(([from, count]) => from + count),
    hierarchy: false,
    attributeLayout: new Map(),
    instancedAttributes: [],
    // Geometries of one layout are drawn in one call.
    layoutKey: '|',
    geometry,
    boundingSphere: new Sphere(middle.clone(), Math.sqrt(most)),
    boundingBox: geometry.boundingBox ?? (geometry.computeBoundingBox(), geometry.boundingBox),
  };
}

// The full mesh as an ordinary geometry, for measuring what the pipeline saves.
function fullOf({ vertexArray, indexArray, lods }) {
  const points = vertexArray.length / 8;
  const part = (size, from) => {
    const out = new Float32Array(points * size);
    for (let v = 0; v < points; v++) for (let n = 0; n < size; n++) out[v * size + n] = vertexArray[v * 8 + from(n)];
    return new BufferAttribute(out, size);
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', part(3, (n) => n));
  geometry.setAttribute('normal', part(3, (n) => 4 + n));
  geometry.setAttribute('uv', part(2, (n) => 3 + n * 4));
  geometry.setIndex(new BufferAttribute(indexArray.slice(0, lods[0][1] * 3), 1));
  return geometry;
}

export function createMeshlets(renderer) {
  const supported = renderer.backend.isWebGPUBackend === true;
  // The clusters of each light geometry that has them, and what they were made from.
  const clusters = new Map();
  // The full geometries as ordinary ones, made only for measuring, and the light one of each.
  const full = new Map();
  const lightOf = new WeakMap();
  const standard = StandardDrawingPipeline.prototype;
  let pipeline = null;
  let coming = null;
  // How many times clusters have been handed over.
  let given = 0;

  // How many scenes that draw meshlets there are, and whether the multisampled pictures have
  // memory of their own for them.
  let held = 0;
  let roomy = false;
  let givingBack = 0;
  const { device } = renderer.backend;
  // A multisampled picture that is not kept after its pass has no memory on a tiled GPU but
  // the tiles' own. A pass of so many triangles that the GPU has no room to sort them all
  // must put the picture by half way, and with nowhere to put it the GPU faults and the page
  // loses it: meshlets just come, with nothing known to be hidden yet, are as many as that
  // now and then. So while there are any the pictures are made with memory to be put by in,
  // though they are still not kept once their pass is over.
  function makeRoom(wanted) {
    if (roomy === wanted) return;
    roomy = wanted;
    remakeDrawn();
  }
  if (supported && globalThis.GPUTextureUsage?.TRANSIENT_ATTACHMENT) {
    const transient = GPUTextureUsage.TRANSIENT_ATTACHMENT;
    const createTexture = device.createTexture.bind(device);
    device.createTexture = (made) => {
      if (roomy && made.usage & transient) made.usage &= ~transient;
      return createTexture(made);
    };
  }

  const service = {
    supported,
    // To be called by a scene that is to draw meshlets, as it is built. Gives back what to
    // call when the scene is let go.
    hold() {
      if (!supported) return () => {};
      held += 1;
      clearTimeout(givingBack);
      makeRoom(true);
      let done = false;
      return () => {
        if (done) return;
        done = true;
        held -= 1;
        if (held === 0) givingBack = setTimeout(() => makeRoom(false), HELD_FOR);
      };
    },
    // How the meshes that have clusters are drawn: 'meshlets', or, to compare with,
    // 'light', the light geometry, or 'full', every triangle of the full one.
    mode: 'meshlets',
    // How many times as far as usual what is drawn may stray, for measuring.
    stray: 1,
    // How finely a scene is to model what it hands over, 1 being its own choice, for
    // measuring: read when the scene is first built.
    detail: 1,
    // Fetches the pipeline and puts it on the renderer, once. Settles with whether it can
    // be used.
    ask() {
      if (!supported) return Promise.resolve(false);
      coming ??= import('three/addons/pipelines/MeshletDrawingPipeline.js').then(async ({ MeshletDrawingPipeline }) => {
        const { ready } = await import('three/addons/utils/MeshletGeometryUtils.js');
        await ready;
        pipeline = make(MeshletDrawingPipeline);
        renderer.drawingPipeline = pipeline;
        return true;
      });
      // One that failed to arrive is asked for afresh the next time.
      coming.catch(() => { coming = null; });
      return coming;
    },
    // Hands over the clusters of the full meshes that light geometries stand for: a list
    // of `[geometry, made]`. Each geometry is kept for as long as the page is.
    give(list) {
      given += 1;
      for (const [geometry, made] of list) if (!clusters.has(geometry)) clusters.set(geometry, { drawn: clustersOf(geometry, made), made });
    },
    // Whether the clusters of `geometry` have been handed over.
    has: (geometry) => clusters.has(geometry),
    // The clusters and triangles drawn in the last frame that was counted.
    get info() {
      return pipeline?.info ?? null;
    },
    get pipeline() {
      return pipeline;
    },
  };

  // Puts on `mesh` the geometry it is to be drawn with: the full one while every triangle
  // of it is asked for, the light one again once that is over.
  function dress(mesh) {
    const light = lightOf.get(mesh.geometry) ?? mesh.geometry;
    if (service.mode === 'full' && clusters.has(light)) {
      if (!full.has(light)) {
        full.set(light, fullOf(clusters.get(light).made));
        lightOf.set(full.get(light), light);
      }
      mesh.geometry = full.get(light);
    } else if (mesh.geometry !== light) mesh.geometry = light;
  }

  function make(MeshletDrawingPipeline) {
    // three's pipeline takes every mesh it can; this one takes those that were handed over,
    // with their clusters, and passes all else to the ordinary way of drawing.
    class Marked extends MeshletDrawingPipeline {
      constructor() {
        super();
        this._ready = true;
      }

      // How many times each set of meshes that share a finish has been drawn since clusters
      // were last handed over, which starts them all again: the pipeline then forgets what
      // was hidden. A look made ahead brings sets of its own, and must not coarsen those of
      // the look that is on.
      drawn = new WeakMap();

      _drawBatches(renderList, record) {
        let least = Infinity;
        for (const entry of record.entries) {
          if (entry.projectionId !== this._gpuProjectionId) continue;
          const last = this.drawn.get(entry);
          const times = last?.given === given ? last.times : 0;
          this.drawn.set(entry, { given, times: times + 1 });
          least = Math.min(least, times);
        }
        const old = Math.min(least / NEW_FRAMES, 1);
        const fine = (STRAY * service.stray * Math.max(renderer.domElement.height, STRAY_HIGH)) / STRAY_HIGH;
        this.lodThreshold = fine * NEW_STRAY ** (1 - old);
        super._drawBatches(renderList, record);
      }

      // Nothing is to be cut into clusters here, so there is nothing to wait for.
      prepareAsync() {}

      project(object, ...rest) {
        if (object.isMesh) dress(object);
        standard.project.call(this, object, ...rest);
      }

      _isMeshlet(object, geometry, material, group) {
        return service.mode === 'meshlets' && clusters.has(geometry) && super._isMeshlet(object, geometry, material, group);
      }

      _hasClusters(geometry) {
        return clusters.has(geometry);
      }

      _getClusters(geometry) {
        return clusters.get(geometry)?.drawn ?? null;
      }

      pushRenderItem(renderList, object, geometry, ...rest) {
        if (this._isMeshlet(object, geometry, rest[0], rest[3])) super.pushRenderItem(renderList, object, geometry, ...rest);
        else standard.pushRenderItem.call(this, renderList, object, geometry, ...rest);
      }
    }
    return new Marked();
  }

  return service;
}
