// A calm sea of liquid metal, with the ridge's sheet rising out of it and things afloat.
//
// What a scene takes is listed by slot, the first of each list being what the scene opens
// with; a slot with no list takes anything, except the backdrop, which a scene without a
// list of them has none of. `rules` are how things behave in it: the pull of gravity,
// whether the ground is a liquid that things float on, the ground's height, and the walls
// that keep things in.
import { Color, Mesh, MeshBasicNodeMaterial, PlaneGeometry, Vector3 } from 'three/webgpu';
import { cameraPosition, exp, mix, normalize, positionView, positionWorld, screenUV, select, smoothstep, vec2, vec3, vec4 } from 'three/tsl';
import { dither } from '../lib/backdrop-kit.js';
import { KEY, calmMetal, calmSky } from '../lib/line-metal.js';

// How far the sea reaches from the middle of the ridge each way, in world units: past the
// camera's far clip from any of the views the scene is seen from.
const REACH = 400;
// Rows of calm in front of the live row, and rows at the far end that sink into the sea.
const APRON = 4;
const EBB = 6;
const GROUND = 0;
// The sea fades into the sky at the horizon over this stretch of depth, in world units
// short of the camera's far clip, so its far edge is never seen.
const FADE_FROM = 55;
const FADE_TO = 12;
// The sky's pale band at the horizon: how high it reaches on the screen, in screens, and how
// strongly it lifts the background.
const BAND = 0.25;
const BAND_LIFT = 0.08;
// A backdrop's picture as the sea mirrors it beyond the top of the screen: the average of
// this many points along its top edge, eased into over this much of a screen below the top.
const OVERHEAD_TAPS = 6;
const OVERHEAD_EASE = 0.15;
// Where the surroundings are captured from, over the middle of the ridge.
const CENTRE = [0, 2.5, -5];
// The walls that keep things in: this far out to either side of the middle (the ridge is
// 16 wide, so things may float on the calm beside it), and in front of and behind where
// the ridge can reach at its deepest, flowing either way. They stand still whatever the
// ridge does, so that a change of its depth or its flow never moves a wall through
// something; what goes past the ridge's ends goes under the calm, or floats back.
const SIDES = 9.5;
const NEAR_WALL = 8;
const FAR_WALL = -75;
const WALLS = { minX: -SIDES, maxX: SIDES, minZ: FAR_WALL, maxZ: NEAR_WALL };
// How a ring's slope is read from its heights, in world units: a step this long.
const RING_STEP = 0.05;

export default {
  name: 'sea',
  shapes: ['flat'],
  lines: ['mercury', 'petrol'],
  objects: ['ducks', 'balls', 'cubes'],
  backdrops: ['plain', 'dusk', 'stargazer'],
  rules: {
    gravity: 26,
    liquid: true,
    ground: GROUND,
    bounds: () => WALLS,
  },
  // Seen from a little above the water, close enough that the ridge fills about half the
  // picture and the things on it can be seen over its front peaks, with the horizon in the
  // upper part of the picture and calm sea in front of the ridge to mirror it.
  layout: { sleeve: false, tilt: 14, framing: 13, target: [0, 0, -4], orbit: { azimuth: [-70, 70], polar: [55, 88] } },
  build: (s) => {
    const { surroundings, world, ripples } = s.more;
    surroundings.place({ centre: CENTRE, level: GROUND });

    // Heights on the screen, 0 at the bottom and 1 at the top, as the camera sees this frame:
    // of the level horizon, where a level direction straight ahead lands, and of where the
    // sea ends in front of it, faded into the sky.
    const ahead = s.camera.world.mul(vec4(0, 0, -1, 0)).xyz;
    const level = vec3(ahead.x, 0, ahead.z).normalize();
    const onScreen = (point) => point.y.div(point.w).mul(0.5).add(0.5);
    const horizon = onScreen(s.camera.viewProjection.mul(vec4(level, 0)));
    const end = s.camera.position.add(level.mul(s.camera.far.sub(FADE_TO))).setY(GROUND);
    const seaEnd = onScreen(s.camera.viewProjection.mul(vec4(end, 1)));

    // With no picture of the backdrop's, the sea paints a sky of its own: the palette's
    // background, lifting to a pale band along the horizon. `at` is a screen point, 0 to 1
    // from the bottom left.
    const pale = mix(mix(s.background, mix(s.stops[1], vec3(1), 0.5), BAND_LIFT), mix(s.background, vec3(1), 0.55), s.light);
    const skyAt = (at) => mix(s.background, pale, exp(at.y.sub(horizon).div(BAND).pow(2).negate()));
    const pictured = !!s.sky?.pictured;
    // What is behind this pixel, and what the sky shows at the pixel flipped about the
    // horizon, as a level mirror would show it. A backdrop's picture holds only what is on
    // the screen, so it is flipped about where the sea ends, the horizon as far as the
    // picture goes; what the flip would take off the top of the screen is the sky overhead,
    // taken as the picture's top edge on average.
    const here = vec2(screenUV.x, screenUV.y.oneMinus());
    const behind = pictured ? s.sky.ground : skyAt(here);
    const flipAbout = (line) => vec2(here.x, line.mul(2).sub(here.y));
    const overhead = pictured ? (() => {
      let sum = vec3(0);
      for (let i = 0; i < OVERHEAD_TAPS; i++) sum = sum.add(s.sky.groundAt(vec2((i + 0.5) / OVERHEAD_TAPS, 0.002)));
      return sum.div(OVERHEAD_TAPS);
    })() : null;
    const skyBelow = pictured ? (() => {
      const flipped = flipAbout(seaEnd).y;
      const seen = s.sky.groundAt(vec2(here.x, flipped.oneMinus().clamp(0.002, 0.998)));
      return mix(seen, overhead, smoothstep(1 - OVERHEAD_EASE, 1, flipped));
    })() : skyAt(flipAbout(horizon));

    // The sky along the direction `d`, for the sea's plain material, which is drawn for
    // the all-round capture and so is seen from somewhere other than the camera: the sky
    // the sea paints, or the backdrop's picture where the camera sees that way.
    const skyAlong = (d) => {
      if (!pictured) return calmSky(s, d);
      const seen = s.camera.viewProjection.mul(vec4(d, 0));
      const at = vec2(seen.x.div(seen.w).mul(0.5).add(0.5), seen.y.div(seen.w).mul(-0.5).add(0.5)).clamp(0.002, 0.998);
      return select(seen.w.greaterThan(1e-3), s.sky.groundAt(at), overhead);
    };

    // The sea's mirror, and the sheet's: what is above the level, or else the sky, which on
    // a surface that is far from level gives way to what the surface would show otherwise.
    const mirror = ({ n, room }) => surroundings.mirror({ n, room: mix(room, skyBelow, smoothstep(0.45, 0.9, n.y)) });

    // The sea: calm metal, as the sheet is where it lies level, leaning as the rings pass
    // through it, darker under things over it, and fading into the sky well before the
    // camera's far clip. Its plain twin, drawn while the surroundings are captured, shows
    // the sky alone, seen from wherever the capture is taken.
    const depth = positionView.z.negate();
    const distant = smoothstep(s.camera.far.sub(FADE_FROM), s.camera.far.sub(FADE_TO), depth);
    const ring = (x, z) => ripples.node(x, z);
    const h = ring(positionWorld.x, positionWorld.z);
    const lean = vec3(h.sub(ring(positionWorld.x.add(RING_STEP), positionWorld.z)), 0, h.sub(ring(positionWorld.x, positionWorld.z.add(RING_STEP)))).div(RING_STEP);
    const darkened = (colour) => colour.mul(mix(1, 0.3, world.shade(positionWorld)));
    const sea = (show, from, far) => mix(darkened(calmMetal(s, positionWorld, show, { from, lean })), far, distant);
    const material = new MeshBasicNodeMaterial();
    material.colorNode = sea(({ n }) => surroundings.mirror({ n, room: skyBelow }), s.camera.position, behind);
    const plain = new MeshBasicNodeMaterial();
    plain.colorNode = sea(({ bounce }) => skyAlong(bounce), cameraPosition, skyAlong(normalize(positionWorld.sub(cameraPosition))));
    // The ridge's sheet lies level at the same height where it is calm, and wins there.
    for (const m of [material, plain]) {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 4;
      m.polygonOffsetUnits = 4;
    }
    const geometry = new PlaneGeometry(REACH * 2, REACH * 2);
    geometry.rotateX(-Math.PI / 2);
    const object = new Mesh(geometry, material);
    object.position.y = GROUND;
    object.frustumCulled = false;
    const unread = surroundings.reader(object, plain);

    return {
      ...(!pictured && { colour: skyAt(s.uv).add(dither()) }),
      object,
      ridge: {
        apron: APRON,
        ebb: EBB,
        mirror,
        sky: skyAlong,
        reflect: surroundings.reflect,
        reader: surroundings.reader,
        // Rings where things land, as the world and the ridge's surface have them: the
        // ridge's rows are laid at world x from the middle, along, and at their own z.
        dent: (along, row) => ripples.node(along.sub(0.5).mul(s.ridge.WIDTH), row.z),
        // The dark patch under each thing.
        shade: world.shade,
        // The key light things are lit by, as the metal's glint has it.
        light: { direction: new Vector3(...KEY).normalize(), colour: new Color(1, 1, 1) },
      },
      // Kept where this scene wants it, should another made meanwhile have moved it.
      frame: () => surroundings.place({ centre: CENTRE, level: GROUND }),
      dispose() {
        unread();
        geometry.dispose();
        material.dispose();
        plain.dispose();
      },
    };
  },
};
