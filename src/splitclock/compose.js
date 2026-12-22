// Lays the splitclock onto the canvas: black, each pane's picture at its own place and
// size, and the clock's box over the middle. Every picture is drawn one pixel to one pixel,
// its edges on whole pixels, so nothing is stretched or blurred. The panes' pictures are in
// linear colour (see pictureTarget in scene/chain.js) and the clock's is drawn in sRGB; both
// are converted for the screen once, as the canvas is drawn.

import { CanvasTexture, Color, Mesh, NearestFilter, NodeMaterial, OrthographicCamera, PlaneGeometry, SRGBColorSpace, Scene } from 'three/webgpu';
import { texture, uv, vec4 } from 'three/tsl';
import { drawClock } from './clock.js';
import { pictureTarget } from '../scene/chain.js';

// Gives back `{ draw, dispose }` for laying pictures onto the canvas of `renderer`.
export function createCompose(renderer) {
  const scene = new Scene();
  scene.background = new Color(0x000000);
  // Pixels, the origin at the bottom left, as the canvas is drawn.
  const camera = new OrthographicCamera(0, 1, 1, 0, -1, 1);
  const sheet = new PlaneGeometry(1, 1);
  // What a pane's quad reads before it is given a picture: a stand-in made as the panes'
  // pictures are, so that the shader compiled for it serves them all.
  const blank = pictureTarget(renderer, 1, 1, { drawn: false });

  // A quad that shows the texture `map`. A render target's picture comes out upside down
  // through a quad's own uv on both backends, so a pane's quad reads it turned over
  // (`turned`); the clock's canvas texture is read as it is.
  function quad(map, turned = false) {
    const read = turned ? texture(map, uv().flipY()) : texture(map);
    const material = new NodeMaterial();
    material.colorNode = vec4(read.rgb, 1);
    material.depthTest = false;
    material.depthWrite = false;
    material.fog = false;
    material.lights = false;
    const mesh = new Mesh(sheet, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, material, read };
  }

  // Puts `q` at `box` ({ x, y, width, height } in pixels from the canvas's top left).
  function place(q, box, height) {
    q.mesh.scale.set(box.width, box.height, 1);
    q.mesh.position.set(box.x + box.width / 2, height - (box.y + box.height / 2), 0);
    q.mesh.visible = true;
  }

  // The panes' quads, one for each pane shown at once so far.
  const panes = [];
  // The clock: a 2D canvas the size of its box, drawn again only when its text or size
  // changes, and the quad that shows it over the panes.
  const board = document.createElement('canvas');
  const pen = board.getContext('2d');
  let clockMap = null;
  let drawn = '';
  // Made with its first picture, since a texture's colour space is read as its shader is
  // built: the clock's is sRGB, where the panes' are linear.
  let clock = null;

  function clockOn(text, box) {
    const width = box.width;
    const height = box.height;
    const key = `${text} ${box.digit} ${width} ${height}`;
    if (key === drawn) return;
    drawn = key;
    // A new size needs a texture of its own.
    if (board.width !== width || board.height !== height || !clockMap) {
      board.width = width;
      board.height = height;
      clockMap?.dispose();
      clockMap = new CanvasTexture(board);
      clockMap.colorSpace = SRGBColorSpace;
      clockMap.minFilter = NearestFilter;
      clockMap.magFilter = NearestFilter;
      clockMap.generateMipmaps = false;
      if (clock) clock.read.value = clockMap;
      else {
        clock = quad(clockMap);
        clock.mesh.renderOrder = 1;
      }
    }
    pen.fillStyle = '#000000';
    pen.fillRect(0, 0, width, height);
    drawClock(pen, text, box.digit);
    clockMap.needsUpdate = true;
  }

  // Draws onto the canvas, `width` by `height` pixels: `shown`, each `{ picture, box }`, a
  // texture and where it goes in pixels; and the clock showing `text` in `box` (from
  // clockBox). With no text the clock is left out.
  function draw(shown, text, box, width, height) {
    camera.right = width;
    camera.top = height;
    camera.updateProjectionMatrix();
    shown.forEach(({ picture, box: at }, i) => {
      panes[i] ??= quad(blank.texture, true);
      panes[i].read.value = picture;
      place(panes[i], at, height);
    });
    for (let i = shown.length; i < panes.length; i++) panes[i].mesh.visible = false;
    if (clock) clock.mesh.visible = false;
    if (text) {
      clockOn(text, box);
      place(clock, box, height);
    }
    if (renderer.getRenderTarget() !== null) renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  function dispose() {
    for (const q of [...panes, clock]) q?.material.dispose();
    sheet.dispose();
    blank.dispose();
    clockMap?.dispose();
  }

  return { draw, dispose };
}
