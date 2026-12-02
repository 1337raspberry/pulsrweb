// What shiny things see of the world round them. Two pictures of the scene, each drawn
// only while something reads it:
//
// - an all-round capture, the scene drawn in all six directions from one place, for
//   anything that mirrors its surroundings in every direction (`reflect`);
// - a level mirror, the scene drawn from under a level surface, for flat shiny ground and
//   whatever lies level on it (`mirror`). three's own `reflector()` hides only the one mesh
//   that reads it and serves no other, so the mirror is drawn here, for every reader at once.
//
// A material cannot read a picture while that picture is being drawn into, so each mesh
// that reads one is registered with a second, plain material it is drawn with while either
// is taken (`reader`). Things fixed to the screen, such as the sheet that paints a
// backdrop's picture, would show the front view in every direction, and are left out
// (`leaveOut`). Where a picture holds nothing, its alpha is left at the 0 it was cleared to,
// and the reader shows its own `room` there instead.
import { Color, CubeCamera, CubeRenderTarget, HalfFloatType, PerspectiveCamera, Plane, RenderTarget, Vector2, Vector3, Vector4, WebGPUCoordinateSystem } from 'three/webgpu';
import { cameraPosition, cameraViewMatrix, cubeTexture, dot, max, mix, normalize, positionWorld, reflect as bounceOff, screenUV, smoothstep, sqrt, texture, uniform, vec2, vec4 } from 'three/tsl';

// The all-round capture: its size in pixels a side, its clip planes, and how far off what
// it shows is taken to be. A reflection is looked up where its ray meets a ball of that
// radius round the place the capture was taken from, so nearby things sit about right.
const CUBE_SIZE = 256;
const CUBE_NEAR = 0.2;
const CUBE_FAR = 200;
const CUBE_ROOM = 9;
// Where the capture is taken from until it is placed.
const CUBE_AT = [0, 2.5, 0];
// The level mirror is drawn at this share of the picture's resolution.
const MIRROR_SCALE = 0.5;
// How far a tilt of the surface moves what the mirror shows, in screens.
const BEND = 0.12;
// What the mirror leaves out lies at most this far above its level: the level surface
// itself, which would otherwise flicker against its own clip.
const MIRROR_LIFT = 0.02;
// Where the mirror shows: on surfaces facing up, fading out between these values of the
// surface normal's upward part.
const LEVEL_FROM = 0.92;
const LEVEL_TO = 0.985;
// The material slots a reader's picture may be read from.
const NODE_SLOTS = ['colorNode', 'emissiveNode', 'opacityNode', 'outputNode', 'fragmentNode', 'normalNode', 'positionNode', 'vertexNode'];

// Which of the textures in `targets` (each to its name) the material's nodes read,
// walking each node once.
function reaches(material, targets) {
  const seen = new Set();
  const found = new Set();
  const walk = (node) => {
    if (!node || seen.has(node) || !node.isNode) return;
    seen.add(node);
    if (node.isTextureNode && targets.has(node.value)) found.add(targets.get(node.value));
    for (const child of node.getChildren()) walk(child);
  };
  for (const slot of NODE_SLOTS) walk(material[slot]);
  return found;
}

export function createSurroundings({ renderer, scene }) {
  // Each registered reader: `{ mesh, plain, reads }`, `reads` naming which pictures it reads.
  const readers = new Set();
  const left = new Set();
  const centre = uniform(new Vector3(...CUBE_AT));
  let level = 0;
  let cube = null;
  let mirrorTarget = null;
  let mirrorCamera = null;
  let drew = false;
  // Whether either picture holds memory on the graphics device.
  let held = false;

  const cubeOn = () => {
    if (!cube) {
      const target = new CubeRenderTarget(CUBE_SIZE, { type: HalfFloatType });
      cube = { target, camera: new CubeCamera(CUBE_NEAR, CUBE_FAR, target) };
    }
    return cube;
  };
  const mirrorOn = () => {
    if (!mirrorTarget) {
      mirrorTarget = new RenderTarget(1, 1, { type: HalfFloatType });
      mirrorCamera = new PerspectiveCamera();
    }
    return mirrorTarget;
  };

  // What the world shows along the bounce of the eye's ray off the normal `n` at the world
  // point `from` (by default, the pixel's own), as the all-round capture has it; `room`
  // where the capture holds nothing that way.
  function reflect({ n, from = positionWorld, room }) {
    const { target } = cubeOn();
    const eye = normalize(cameraPosition.sub(from));
    const bounce = bounceOff(eye.negate(), n);
    // Where the ray leaving `from` meets the ball round the capture's place.
    const off = from.sub(centre);
    const b = dot(off, bounce);
    const reach = b.negate().add(sqrt(max(b.mul(b).sub(dot(off, off).sub(CUBE_ROOM ** 2)), 0)));
    const shot = cubeTexture(target.texture, off.add(bounce.mul(reach)));
    return mix(room, shot.rgb, shot.a);
  }

  // What a level surface at the mirror's height shows at this pixel, bent a little by how
  // the normal `n` leans; `room` where the mirror holds nothing, or the surface does not
  // face up. `strength`, 0 to 1, is how much of what the mirror holds the surface shows:
  // less than all of it for a surface with a colour of its own.
  function mirror({ n, room, strength = 1 }) {
    const target = mirrorOn();
    const lean = cameraViewMatrix.mul(vec4(n.x, 0, n.z, 0)).xy;
    // The mirror is drawn turned left for right, as a mirror shows it.
    const at = vec2(screenUV.x.oneMinus(), screenUV.y).add(vec2(lean.x.negate(), lean.y).mul(BEND));
    const shot = texture(target.texture, at);
    return mix(room, shot.rgb, shot.a.mul(smoothstep(LEVEL_FROM, LEVEL_TO, n.y)).mul(strength));
  }

  // Registers `mesh`, which reads either picture, with the material it is drawn with while
  // one is taken; without one (`plain` null) it is left out of both pictures. Gives back a
  // function that takes it off the list.
  function reader(mesh, plain) {
    const pictures = new Map();
    if (cube) pictures.set(cube.target.texture, 'cube');
    if (mirrorTarget) pictures.set(mirrorTarget.texture, 'mirror');
    const found = reaches(mesh.material, pictures);
    // A material whose reading could not be traced is taken to read both.
    const reads = found.size ? found : new Set(['cube', 'mirror']);
    const entry = { mesh, plain, reads };
    readers.add(entry);
    return () => readers.delete(entry);
  }

  // `object` is never drawn in either picture. Gives back a function that undoes it.
  function leaveOut(object) {
    left.add(object);
    return () => left.delete(object);
  }

  // Where the all-round capture is taken from, and the height of the level mirror.
  function place({ centre: at, level: height }) {
    if (at) centre.value.set(...at);
    if (height !== undefined) level = height;
  }

  const inScene = (object) => {
    let top = object;
    while (top.parent) top = top.parent;
    return top === scene;
  };

  // The mirror's camera: `camera` seen in the level surface, its near plane laid along
  // that surface so nothing below it is drawn (after Lengyel's oblique near plane, as
  // three's ReflectorNode does it).
  const plane = new Plane();
  const clip = new Vector4();
  const q = new Vector4();
  const up = new Vector3();
  const ahead = new Vector3();
  const size = new Vector2();
  function aim(camera) {
    const view = mirrorCamera;
    view.coordinateSystem = camera.coordinateSystem;
    view.position.copy(camera.position);
    view.position.y = 2 * level - camera.position.y;
    camera.getWorldDirection(ahead);
    ahead.y = -ahead.y;
    up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    up.y = -up.y;
    view.up.copy(up);
    // `lookAt` turns the camera from where its world matrix last put it.
    view.updateMatrixWorld();
    view.lookAt(ahead.add(view.position));
    view.near = camera.near;
    view.far = camera.far;
    view.updateMatrixWorld();
    const projection = view.projectionMatrix;
    projection.copy(camera.projectionMatrix);
    projection.elements[8] *= -1;
    projection.elements[12] *= -1;
    plane.normal.set(0, 1, 0);
    plane.constant = -(level + MIRROR_LIFT);
    plane.applyMatrix4(view.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = projection.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(1 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = renderer.coordinateSystem === WebGPUCoordinateSystem ? clip.z : clip.z + 1;
    e[14] = clip.w;
    view.projectionMatrixInverse.copy(projection).invert();
  }

  // Draws whichever picture a reader in the scene reads, for `camera` as this frame sees
  // from: each reader drawn with its plain material, and what is left out hidden.
  function frame(camera) {
    drew = false;
    // With nothing left that reads them, the pictures' memory is given back; they are
    // made again when next drawn.
    if (readers.size === 0 && held) {
      cube?.target.dispose();
      mirrorTarget?.dispose();
      held = false;
    }
    const live = [...readers].filter((r) => inScene(r.mesh));
    const wantCube = !!cube && live.some((r) => r.reads.has('cube'));
    const wantMirror = !!mirrorTarget && live.some((r) => r.reads.has('mirror'));
    if (!wantCube && !wantMirror) return;
    const worn = live.filter((r) => r.plain).map((r) => [r.mesh, r.mesh.material]);
    for (const r of live) if (r.plain) r.mesh.material = r.plain;
    const shown = [...new Set([...left, ...live.filter((r) => !r.plain).map((r) => r.mesh)])].filter((object) => object.visible);
    for (const object of shown) object.visible = false;
    const background = scene.background;
    const target = renderer.getRenderTarget();
    const clear = { colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, mrt: renderer.getMRT() };
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    renderer.setMRT(null);
    try {
      if (wantCube) {
        cube.camera.position.copy(centre.value);
        cube.camera.updateMatrixWorld();
        cube.camera.update(renderer, scene);
      }
      if (wantMirror) {
        renderer.getDrawingBufferSize(size);
        mirrorTarget.setSize(Math.max(1, Math.round(size.x * MIRROR_SCALE)), Math.max(1, Math.round(size.y * MIRROR_SCALE)));
        renderer.setRenderTarget(mirrorTarget);
        // From below the level there is nothing to mirror.
        if (camera.position.y > level) {
          aim(camera);
          renderer.render(scene, mirrorCamera);
        } else {
          renderer.clear();
        }
      }
      drew = true;
      held = true;
    } finally {
      renderer.setRenderTarget(target);
      renderer.setMRT(clear.mrt);
      renderer.setClearColor(clear.colour, clear.alpha);
      renderer.autoClear = clear.auto;
      scene.background = background;
      for (const object of shown) object.visible = true;
      for (const [mesh, material] of worn) mesh.material = material;
    }
  }

  // Gives back the pictures' memory and forgets every reader and everything left out,
  // leaving the service as it was made.
  function dispose() {
    cube?.target.dispose();
    mirrorTarget?.dispose();
    cube = null;
    mirrorTarget = null;
    mirrorCamera = null;
    readers.clear();
    left.clear();
    centre.value.set(...CUBE_AT);
    level = 0;
    drew = false;
    held = false;
  }

  return { reflect, mirror, reader, leaveOut, place, frame, busy: () => drew, dispose };
}
