// The ridge played as a sound into an old picture tube: its rows are turned into two signals
// (lib/ridge-signal.js), one pushing a single spot of light across the screen and the other up
// and down, and the spot traces the whole ridge over and over, far faster than the eye
// follows (lib/spot.js). The coating it lights glows on for a moment (lib/phosphor.js), which
// is all that makes a picture of it. The spot can be neither lifted nor put out, so its leaps
// from the end of one row to the next, and over what nearer rows hide, are there as faint
// lines, and where it slows down it burns. The ridge and its line style are not drawn.
//
// It is the flat ridge, through the look's own camera, so the settings and the view work as
// ever; the line width is how sharply the spot is focused. Its picture is on the glass the
// `faceplate` backdrop draws, and it is the `sillyscope` preset's own shape.
import { CustomBlending, DoubleSide, Mesh, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry } from 'three/webgpu';
import { clamp, exp, float, max, mix, positionGeometry, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl';
import { gaussianBlur } from '../lib/blur.js';
import { createPhosphor } from '../lib/phosphor.js';
import { RATE, createFigure, createPlayer, rowsOf } from '../lib/ridge-signal.js';
import { createSpot } from '../lib/spot.js';
import { onTube } from '../lib/tube-face.js';

// The most the spot is moved in one frame, in seconds: after a stall the rest is passed over.
const MOST_SEC = 0.05;
const MOST = Math.ceil(MOST_SEC * RATE);
// How soon more light stops making the coating brighter, and the range of light over which
// the picture burns through to the palette's last colour.
const EXPOSE = 1.3;
const HOT = [0.5, 2.6];
// The glow close round the lines and the wide one from light scattered in the glass: how
// tall the picture each is blurred at, in pixels, the blur's spread there, and its strength.
const NEAR = { tall: 540, spread: 3, strength: 0.4 };
const WIDE = { tall: 135, spread: 6, strength: 0.28 };
// The picture softens into the edge of the glass over this much of the screen's shorter
// side; and this much of the wide glow is caught by the surround, this far out.
const EDGE = 0.03;
const CAUGHT = 0.5;
const CAUGHT_TO = 0.05;
// On a light background the picture is in ink: how soon it covers the paper, which has to be
// sooner than light shows on black, and how strongly the glow stains the paper.
const COVERS = 4;
const STAIN = 0.3;

export default {
  name: 'beam',
  // The ridge and its line are not drawn: the spot draws them.
  ridge: false,
  widens: true,
  place: ({ along, height, row, WIDTH, wide }) => vec3(along.sub(0.5).mul(WIDTH).mul(wide), height, row.z),
  extras: (c) => {
    const spot = createSpot(MOST);
    const figure = createFigure();
    const left = new Float32Array(MOST);
    const right = new Float32Array(MOST);
    const aspect = c.resolution.x.div(c.resolution.y);
    const phosphor = createPhosphor({ spot, resolution: c.resolution, aspect, lineWidth: c.u.lineWidth });

    // Each figure is of the ridge as it stands when the figure starts.
    let given = null;
    const read = createPlayer(figure, () => {
      const { ridge, values } = given;
      const set = { rising: values.rising, HEIGHT: c.ridge.HEIGHT, LEAD: c.ridge.LEAD, EMERGE: c.ridge.EMERGE, LIVE_FULL: c.ridge.LIVE_FULL };
      for (const name of ['rows', 'peak', 'spacing', 'depthScale', 'fadeCurve', 'alpha', 'trench', 'flow']) set[name] = c.u[name].value;
      const size = c.resolution.value;
      figure.draw(rowsOf(ridge, set), { matrix: c.camera.viewProjection.value.elements, width: c.WIDTH * c.wide.value, aspect: size.x / Math.max(1, size.y) });
    });

    const { at: across, off } = onTube(uv(), c.resolution);
    // The picture of the glow runs from the top left, as a render target's does.
    const at = vec2(across.x, across.y.negate()).mul(0.5).add(0.5);
    const glowing = texture(phosphor.texture);
    const near = gaussianBlur(glowing, vec2(1, 1), NEAR.spread, { resolutionScale: 0.5 });
    const wide = gaussianBlur(near.getTextureNode(), vec2(1, 1), WIDE.spread, { resolutionScale: 0.25 });

    const css = c.pixelRatio.div(c.resolution.x.min(c.resolution.y));
    const onGlass = smoothstep(css.negate(), css, off).oneMinus();
    const inPicture = smoothstep(-EDGE, 0, off).oneMinus();

    const light = glowing.sample(at).rg;
    const all = light.x.add(light.y);
    const lit = float(1).sub(exp(all.mul(-EXPOSE)));
    // The long glow has the palette's first colour and the flash its second; where the spot
    // dawdles both burn through to the third.
    const hue = mix(c.stops[0], c.stops[1], clamp(light.x.mul(1.5).add(light.y.mul(0.6)).div(max(all, 1e-4)), 0, 1));
    const trace = mix(hue, c.stops[2], smoothstep(HOT[0], HOT[1], all)).mul(lit);

    const nearLight = near.getTextureNode().sample(at).rg;
    const wideLight = wide.getTextureNode().sample(at).rg;
    const soft = (l) => c.stops[1].mul(l.x).add(mix(c.stops[0], c.stops[1], 0.4).mul(l.y));
    const caught = smoothstep(0, CAUGHT_TO, off).oneMinus().mul(CAUGHT);
    const haze = soft(nearLight).mul(NEAR.strength).mul(onGlass).add(soft(wideLight).mul(WIDE.strength).mul(mix(caught, float(1), onGlass)));
    const shone = vec4(trace.mul(inPicture).add(haze), 0);

    // Ink: the lines cover the paper, and their glow stains it a little.
    const ink = float(1).sub(exp(all.mul(-COVERS)));
    const cover = clamp(max(ink, float(1).sub(exp(nearLight.x.add(nearLight.y).mul(-STAIN)))), 0, 1).mul(inPicture);
    const inked = vec4(mix(c.stops[0], c.stops[1], lit).mul(mix(1, 0.6, lit)).mul(cover), cover);

    const material = new NodeMaterial();
    material.side = DoubleSide;
    material.transparent = true;
    material.depthTest = false;
    material.depthWrite = false;
    material.fog = false;
    material.lights = false;
    // Light is added to what is behind; ink covers it.
    material.blending = CustomBlending;
    material.blendSrc = OneFactor;
    material.blendDst = OneMinusSrcAlphaFactor;
    // Fixed to the screen, over everything the backdrop draws.
    material.vertexNode = vec4(positionGeometry.xy, 0.1, 1);
    material.fragmentNode = c.light.value > 0.5 ? inked : shone;
    const sheet = new PlaneGeometry(2, 2);
    const face = new Mesh(sheet, material);
    face.frustumCulled = false;
    face.renderOrder = 10;

    // The blurs are worked at sizes of their own, so that the glow is as wide on any screen.
    const sizeGlows = () => {
      const tall = Math.max(1, phosphor.target.height);
      near.resolutionScale = Math.min(1, NEAR.tall / tall);
      wide.resolutionScale = Math.min(1, WIDE.tall / Math.min(NEAR.tall, tall));
    };

    // Time not yet drawn, in seconds: less than a sample's worth is left over each frame.
    let owed = 0;
    return [{
      object: face,
      material,
      frame: ({ renderer, dt, values }, ridge) => {
        if (!renderer || !ridge) return;
        given = { ridge, values };
        owed = Math.min(owed + dt, MOST_SEC);
        const count = Math.floor(owed * RATE);
        owed -= count / RATE;
        read(count, left, right);
        phosphor.draw(renderer, spot.run(left, right, count, RATE), dt);
        sizeGlows();
      },
      ready: ({ renderer }) => {
        if (!renderer) return;
        phosphor.draw(renderer, 0, 0, true);
        sizeGlows();
      },
      dispose: () => {
        phosphor.dispose();
        near.dispose();
        wide.dispose();
        sheet.dispose();
        material.dispose();
      },
    }];
  },
};
