// What is behind the ridge. A backdrop entry (see src/looks/backdrop) can paint a picture
// for the whole screen, put things of its own in the scene, or both. The picture is drawn
// once a frame into a texture; the ground behind the scene, the ridge's curtains and the
// fade of its lines all read that texture at their own pixel, so the ridge hides itself
// over any picture just as it does over a flat colour.
//
// A scene (see src/looks/scene) is made through the same door: it is a backdrop with a
// place of its own in it, and it may take a backdrop as its sky.
import { DoubleSide, Group, Mesh, NodeMaterial, PlaneGeometry } from 'three/webgpu';
import { positionGeometry, rtt, screenUV, uv, vec2, vec4 } from 'three/tsl';

// `more` is handed on to every build as it is: the services a scene works with.
export function createBackdrop({ scene, shared, resolution, pixelRatio, renderer, more = {} }) {
  // The backdrop that is up: what make() gave, once put() has taken it.
  let on = null;
  // The ground is painted by a sheet of its own that fills the screen behind everything
  // else, wherever the camera stands, so that it belongs to its backdrop and can be made
  // ready with it.
  const sheet = new PlaneGeometry(2, 2);

  // Makes `entry`'s backdrop without putting it up. Gives back the ground, a colour node
  // for what is behind a pixel, the veil, if the backdrop has one: what it would paint the
  // ridge's curtains with, and whether the backdrop is `solid`: hidden outright by the
  // ridge, whose lines then fade into the veil rather than into the picture. `behindRidge`
  // is what the ridge takes as behind it: the ground, or what the backdrop makes of the
  // ground for it, such as the picture without something the ridge hides. `pictured`
  // says whether there is a picture at all, for a line style that would show the
  // surroundings in itself. `group` holds everything the backdrop draws, so it can be
  // compiled before it is seen; the whole goes to put(), or is disposed of.
  //
  // For a scene, `sky` is the backdrop make() made for it to stand under, or null. The
  // scene's build is handed the sky's `{ ground, groundAt, pictured }`, and where it paints
  // no picture of its own the sky's is what is behind everything. A scene also gives back
  // `ridge`, what it hands the ridge's line style (or null), its entry's `rules`, and
  // `finish`, a step for the finished picture (or null): a place for a scene to change the
  // whole frame once it is drawn. Nothing draws with `finish` yet, so a scene that gives
  // one has it ignored. `behind` is the sheet that paints the ground.
  //
  // `pinned` says the backdrop is a scene's sky: its build is told so, to keep its picture
  // where it is in the world as the camera turns, its horizon on the world's own, rather
  // than where it suits the screen.
  function make(entry, sky = null, { pinned = false } = {}) {
    // The renderer is handed on for a backdrop that renders a three.js scene into its picture.
    const context = {
      ...shared, resolution, pixelRatio, renderer, uv: uv(), more, pinned,
      sky: sky && { ground: sky.ground, groundAt: sky.groundAt, pictured: sky.pictured },
    };
    const made = entry.build ? entry.build(context) : {};
    const colour = made.colour ?? entry.colour?.(context);
    // A scene that paints no picture of its own stands on its sky's ground.
    const under = !colour && sky;
    let ground = under ? sky.ground : shared.background;
    // The texture the picture is drawn into, if there is a picture.
    let picture = null;
    if (colour) {
      // The picture's own coordinates run from the bottom left corner, as a texture's do;
      // the screen's run from the top left.
      picture = rtt(colour, null, null, { depthBuffer: false });
      ground = picture.sample(vec2(screenUV.x, screenUV.y.oneMinus())).rgb;
    }
    if (entry.props) Object.assign(made, entry.props({ ...context, ground }));
    const group = new Group();
    // The sheet that paints the ground, and its material if it is this backdrop's own.
    let behind = sky?.behind ?? null;
    let material = null;
    let unlisted = null;
    if (under) {
      group.add(sky.group);
    } else {
      material = new NodeMaterial();
      material.side = DoubleSide;
      material.depthTest = false;
      material.depthWrite = false;
      material.fog = false;
      material.lights = false;
      material.vertexNode = vec4(positionGeometry.xy, 0.5, 1);
      material.colorNode = ground;
      behind = new Mesh(sheet, material);
      behind.frustumCulled = false;
      // Drawn before anything else in the scene.
      behind.renderOrder = -1;
      group.add(behind);
      // Fixed to the screen, it has no place in a picture of the scene taken another way.
      unlisted = more.surroundings?.leaveOut(behind) ?? null;
      // A sky under a picture of the scene's own keeps its things, not its ground.
      if (sky) {
        sky.behind.visible = false;
        group.add(sky.group);
      }
    }
    if (made.object) group.add(made.object);
    // `groundAt(uv)` is the ground at any screen point, 0 to 1 from the top left, for a
    // filter that wants to tell the ridge from what is behind it.
    const groundAt = under ? sky.groundAt : (at) => (picture ? picture.sample(vec2(at.x, at.y.oneMinus())).rgb : shared.background);
    const own = made.behindRidge ?? entry.behindRidge;
    const behindRidge = own ? own(ground) : under ? sky.behindRidge : ground;
    return {
      group, ground, behindRidge, groundAt,
      // Over a picture of its own, the sky's is hidden, and so is what it would paint.
      veil: made.veil ?? entry.veil ?? (under ? sky.veil : null) ?? null,
      solid: !!(made.solid ?? entry.solid ?? (under ? sky.solid : false)),
      pictured: under ? sky.pictured : !!picture,
      ridge: made.ridge ?? null,
      rules: entry.rules ?? null,
      finish: made.finish ?? null,
      behind,
      frame: (tick) => {
        sky?.frame(tick);
        made.frame?.(tick);
      },
      dispose() {
        made.dispose?.();
        // The texture, and the material that drew into it.
        picture?.dispose();
        material?.dispose();
        unlisted?.();
        sky?.dispose();
      },
    };
  }

  // Puts up a backdrop that make() made, in place of the one that was up, and gives it back.
  function put(made) {
    const old = on;
    on = made;
    scene.add(made.group);
    if (old) {
      scene.remove(old.group);
      old.dispose();
    }
    return made;
  }

  // `tick` is the frame's `{ seconds, dt, camera, ... }`.
  function frame(tick) {
    on?.frame(tick);
  }

  return { make, put, frame };
}
