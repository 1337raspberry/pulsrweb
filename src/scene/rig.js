// The camera rig: where a camera stands and what it looks at, frame by frame. It keeps the
// layout's front view, the lens, the drift, views sent to it, and the carry of a ridge that
// travels; the stage draws through it. Given orbit controls, it also hands the camera to
// them between its own moves; without, the camera keeps to its front view and drift.
//
// The camera has two lenses. The cover is seen through a very long one, which flattens
// the ridge into a drawing; everything else through the `fov` setting. Moving between
// them keeps the framing, so the ridge holds its size while its depth opens up.

import { Vector3 } from 'three/webgpu';
import { WIDTH } from './ridge-mesh.js';
import { TARGET_MARGIN, fovFor, tallBy, distanceFor, driftPose, mixPose, posterWidth, poseToPosition, positionToPose, roamedPose, safeView } from './view-math.js';

const rad = (degrees) => (degrees * Math.PI) / 180;

// Two kinds of layout. The sleeve's front view is fitted to the poster and looks at the
// middle of the ridge's depth, at this height; the others look at a fixed point from closer
// in and lower down, each showing its own amount of the scene's height there. That point is
// OPEN_TARGET unless the layout names its own.
const SLEEVE_TARGET_Y = 0.75;
const SLEEVE_DEPTH = 23.7;
const OPEN_TARGET = [0, 2, -7];
// Straight in front and 40 degrees up, where the rows stack into the sleeve's square.
const FRONT = { azimuth: 0, polar: rad(50) };
// Where the front view may look down from, in degrees above level.
const MIN_TILT = 2;
const MAX_TILT = 85;
// The cover's lens, in degrees.
export const COVER_FOV = 2;
// How much of the scene's height the camera may show at the target, closest and furthest, unless
// the layout names its own.
const MIN_FRAMING = 5;
const MAX_FRAMING = 70;
// The camera's clip planes sit this far either side of the target.
const CLIP_REACH = 80;
// The nearest the camera's near plane ever is, in world units.
const NEAR = 0.5;
// How long the camera takes to reach a view it is sent to, in seconds.
const GLIDE_SECONDS = 0.35;
// How long the lens takes between the cover's and the setting's, and between one setting
// and another while the ridge is up, as when a look brings its own.
const LENS_SECONDS = 2.4;
const REFOCUS_SECONDS = 0.5;
// How long the camera takes to reach the front view of a layout just switched to, and how
// long the drift takes to reach its full sway, in seconds.
const REHOME_SECONDS = 0.5;
const DRIFT_EASE_SECONDS = 4;
// The most a move of the camera or its lens goes forward in one frame, in seconds. A look
// being built holds the page still for a while; the move waits with it and is then seen
// whole, where it would otherwise have ended unseen.
const MOST_MOVE_STEP = 1 / 30;
// How closely the camera keeps up with a ridge that leads it: the time it takes to close
// most of a gap, in seconds.
const LEAD_SECONDS = 0.25;
// The height, in CSS pixels, a rig with no picture size of its own takes its picture to
// have, its width following the camera's aspect. The sleeve's framing depends only on the
// picture's proportions at any size well over a pixel.
const NOMINAL_HEIGHT = 1000;
// The shape of picture, width over height, a layout's own upright view is made for.
const UPRIGHT_FOR = 9 / 16;
// How far a press has to take the camera for it to count as a move, in world units.
const STIRRED = 1e-3;

// Places `camera`, a PerspectiveCamera. `controls`, if given, are OrbitControls on it, which
// the rig sets up and hands the camera to between its own moves. `shape()` says what the
// camera draws for: `{ width, height }`, its size in CSS pixels, `fixed`, a size it is drawn
// at whatever the page's ({ width, height } in pixels) or null, `page`, the page's size where
// there is one to follow, or null, and `tall`, how much taller than it was
// drawn a shape that fills it is made (1 where it is not). Without `shape` the
// picture is taken to be the camera's aspect, at no fixed size.
export function createRig(camera, { controls = null, shape = null } = {}) {
  const shaped = shape ?? (() => ({ width: NOMINAL_HEIGHT * camera.aspect, height: NOMINAL_HEIGHT, fixed: null, page: null, tall: 1 }));
  camera.fov = COVER_FOV;
  camera.updateProjectionMatrix();

  // The front view's direction and the point it looks at follow the ridge's layout.
  let sleeve = true;
  // The layout's own orbit limits, spin and tilt, as text, to tell when they change.
  let rigNow = '';
  // Scene height an open layout's front view shows at its target.
  let openFraming = 12.7;
  // The least of the scene's height the camera may be brought in to show.
  let nearest = MIN_FRAMING;
  // The most of it the camera may be taken back to show.
  let furthest = MAX_FRAMING;
  // Whether the layout's shape fills the picture, taking the picture's proportions.
  let fits = false;
  // Whether the front view is the one the layout has for a picture taller than it is wide.
  let upright = false;
  // What the layout was last set to.
  let laid = null;
  let front = { ...FRONT };
  let centre = [0, SLEEVE_TARGET_Y, -SLEEVE_DEPTH / 2];
  // The point the camera looks at: the controls' own where there are controls.
  const target = controls ? controls.target : new Vector3();
  target.set(...centre);
  // How far the camera may turn about its target, in radians: azimuth either side of
  // straight in front, polar down from straight above, kept on the controls too, if any.
  // At first, in front of and above the ridge.
  const bounds = { minAzimuth: FRONT.azimuth - rad(70), maxAzimuth: FRONT.azimuth + rad(70), minPolar: rad(20), maxPolar: rad(88) };
  function bind() {
    if (!controls) return;
    controls.minAzimuthAngle = bounds.minAzimuth;
    controls.maxAzimuthAngle = bounds.maxAzimuth;
    controls.minPolarAngle = bounds.minPolar;
    controls.maxPolarAngle = bounds.maxPolar;
  }
  if (controls) {
    controls.enableDamping = true;
    // Panning slides the point the camera looks at, no further from the front view's than a
    // link may put it.
    controls.cursor.set(...centre);
    controls.maxTargetRadius = TARGET_MARGIN;
    bind();
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const targetNow = () => target.toArray();

  // The lens: `fov` is what the camera has now, on its way to the cover's or the setting's.
  let fov = COVER_FOV;
  let liveFov = 30;
  let flat = true;
  let lens = null;

  // A script places the camera each frame in place of the controls: `pose(seconds)` gives
  // where, `blend` eases into it from where the camera was, and `once` hands the camera
  // back to the controls when the blend is over.
  let script = null;
  // Whether the cover is showing, and whether the camera drifts when nothing else has it.
  let covering = true;
  let wander = false;
  let driftAt = 0;
  let dragging = false;
  let lastNow = performance.now();
  let lastUpdate = lastNow;
  // Where a ridge that travels has asked the camera to look, if it has, and how far the
  // camera is carried off its own place to do so.
  let leading = null;
  const lead = new Vector3();
  const wanted = new Vector3();
  // How many times its own distance from the target the camera is drawn from, and how far
  // that has moved it this frame.
  let back = 1;
  const stoodBack = new Vector3();
  // How far a knock takes the camera from its place, if the layout has one, and how much of that
  // it is knocked by now, 0 to 1.
  let knock = null;
  let knocked = 0;
  const across = new Vector3();
  // Whether the camera stands where place() carried it, to be taken back by release().
  let carried = false;
  // Whether the camera has been sent away from the front view, by a view, a roam or a drag,
  // rather than standing at it or drifting about it.
  let away = false;

  // The front pose: on the sleeve, framed so a row is as wide on screen as the poster.
  function home() {
    const { width, height, fixed, page, tall } = shaped();
    if (!sleeve) {
      // On a page, what fills a tall picture as it is stays where it is.
      const taller = fixed ?? (laid?.stays ? null : page);
      // A page may be narrower than an upright view was made for.
      const narrower = !fixed && page ? Math.max(1, (UPRIGHT_FOR * height) / width) : 1;
      // A shape that fills the picture grows with it; any other is stood back from.
      return { ...front, framing: openFraming * (fits ? tall : upright ? narrower : tallBy(taller)) };
    }
    return { ...front, framing: (WIDTH * height) / posterWidth(width, height) };
  }

  // How many times as far back the front view stands as the layout's own framing has it, for a
  // picture taller than that was made for. What is drawn flat behind the ridge to line up with
  // it is drawn smaller by as much.
  const timesBack = () => (sleeve || fits ? 1 : home().framing / openFraming);

  // Whether the picture is taller than it is wide.
  function standsUp() {
    const { width, height, fixed } = shaped();
    return fixed ? fixed.height > fixed.width : height > width;
  }

  const poseNow = () => positionToPose(camera.position.toArray(), targetNow(), fov);

  function stand(pose) {
    camera.position.set(...poseToPosition(pose, targetNow(), fov));
    camera.lookAt(target);
  }

  function run(pose, seconds, once = false) {
    const blend = seconds > 0 && !reducedMotion.matches ? { from: poseNow(), seconds, spent: 0 } : null;
    script = { pose, blend, once, start: lastNow };
  }

  // The lens while the ridge is up: the setting's, opened up for a shape that fills a
  // picture taller than it was drawn for.
  const seenFov = () => (fits ? fovFor(liveFov, shaped().tall) : liveFov);

  // Sends the lens to the cover's or the setting's, over `seconds`; `snap` skips the move.
  function setLens(toFlat, snap = false, seconds = LENS_SECONDS) {
    flat = toFlat;
    const goal = flat ? COVER_FOV : seenFov();
    if (snap) {
      const pose = poseNow();
      fov = goal;
      stand(pose);
    }
    lens = goal === fov ? null : { from: fov, to: goal, seconds, spent: 0 };
  }

  // The cover: the front pose, held until goLive(). The sleeve is seen through the long
  // lens. With no `seconds` the camera is there at once. An open layout may be shown from a
  // `view` instead of from the front.
  function showCover(seconds = 0, view = null) {
    covering = true;
    wander = false;
    if (view && !sleeve) {
      setView(view);
      if (seconds === 0) script.blend = null;
    } else {
      const from = poseNow();
      target.set(...centre);
      stand(from);
      run(home, seconds);
    }
    away = false;
    setLens(sleeve, seconds === 0);
  }

  // Opens the lens up and hands the camera over: to `view` if one is given, else it stays
  // in front. With `drift` and no view, it starts a slight wander after `delayMs`, which
  // lasts until the camera is moved by hand. `snap` opens the lens at once.
  function goLive({ view = null, drift = false, delayMs = 0, snap = false } = {}) {
    covering = false;
    setLens(false, snap);
    if (view) setView(view);
    else {
      run(home, 0, true);
      away = false;
    }
    wander = drift && !view;
    driftAt = lastNow + delayMs;
  }

  function setDrift(on) {
    wander = on;
    if (!on && script && script.drift) script = null;
    driftAt = lastNow;
  }

  const isDrifting = () => wander;

  // Follows the ridge: `depth` is how far back its rows reach, `tilt` the degrees the front
  // view looks down from, `sleeve` whether it is laid out as one, and `framing` and `target`
  // the scene height an open layout shows and the point it looks at. The camera keeps its
  // direction, its framing and any pan, except that a change of layout sends it to the new
  // front view.
  //
  // A layout may also bring its own limits and motion: `orbit` is `{ azimuth, polar }`, each
  // a `[least, most]` pair of degrees the camera may turn through (azimuth either side of
  // straight in front, polar down from straight above), or `'free'` for no limit;
  // `spin` turns the camera about its target at that many degrees a second while it is
  // left alone (with controls only); `ownTilt` says the tilt is the layout's and may be
  // level or straight down; `azimuth` is how many degrees to one side of straight in front
  // its front view stands; `nearest` is the least of the scene's height it may be brought in
  // to show, where that is closer than elsewhere, and `furthest` the most of it, where that is
  // less than elsewhere; `knock` is how far setKnock() may throw
  // the camera from its place: `{ back, up, side }`, how much further from its target it is
  // drawn from, as a share of its own distance, and how much higher and further to the right both
  // it and what it looks at are, in world units; `upright` is the front view for a picture taller
  // than it is wide, whichever of `azimuth`, `framing`, `target` and `knock` are others there;
  // `stays` leaves the camera where it is on a page taller than the layout was made for, for what fills a tall picture as it is;
  // `reach` is how far past the target, in world units, it is seen; `sway` is how the camera drifts about it, where that is not as elsewhere (`driftPose`).
  function setLayout(layout) {
    upright = Boolean(layout.upright) && standsUp();
    knock = (upright ? layout.upright.knock : null) ?? layout.knock ?? null;
    const { depth, tilt, ownTilt = false, sleeve: toSleeve = true, framing = openFraming, target: lookAt = OPEN_TARGET, orbit = null, spin = 0, fits: toFits = false, azimuth: aside = 0 } = upright ? { ...layout, ...layout.upright } : layout;
    laid = layout;
    nearest = layout.nearest ?? MIN_FRAMING;
    furthest = layout.furthest ?? MAX_FRAMING;
    // A shape that fills the picture stands on the floor, so its target rises as it grows taller.
    const next = toSleeve ? [0, SLEEVE_TARGET_Y, -depth / 2] : [lookAt[0], lookAt[1] * (toFits ? shaped().tall : 1), lookAt[2]];
    const rig = JSON.stringify([orbit, spin, ownTilt ? tilt : null, toFits, aside]);
    const changed = toSleeve !== sleeve || rig !== rigNow || (!toSleeve && (framing !== openFraming || next.some((n, i) => n !== centre[i])));
    rigNow = rig;
    const azimuth = orbit?.azimuth ?? [-70, 70];
    const polar = orbit?.polar ?? [20, 88];
    bounds.minAzimuth = azimuth === 'free' ? -Infinity : FRONT.azimuth + rad(azimuth[0]);
    bounds.maxAzimuth = azimuth === 'free' ? Infinity : FRONT.azimuth + rad(azimuth[1]);
    bounds.minPolar = polar === 'free' ? 0.001 : rad(polar[0]);
    bounds.maxPolar = polar === 'free' ? Math.PI - 0.001 : rad(polar[1]);
    bind();
    if (controls) {
      controls.autoRotate = spin !== 0;
      // The controls' own unit is a full turn every thirty seconds at 2.
      controls.autoRotateSpeed = spin / 6;
    }
    const [leastTilt, mostTilt] = ownTilt ? [0, 89.9] : [MIN_TILT, MAX_TILT];
    if (changed && !script) settle();
    const pose = poseNow();
    const panned = changed ? [0, 0, 0] : targetNow().map((n, i) => n - centre[i]);
    sleeve = toSleeve;
    fits = toFits;
    openFraming = framing;
    front = { azimuth: FRONT.azimuth + rad(aside), polar: rad(90 - Math.min(mostTilt, Math.max(leastTilt, tilt))) };
    centre = next;
    controls?.cursor.set(...centre);
    target.set(...centre.map((n, i) => n + panned[i]));
    stand(pose);
    // The lens follows a change to or from a shape that fills the picture.
    if (!flat && (lens ? lens.to : fov) !== seenFov()) setLens(false, false, REFOCUS_SECONDS);
    if (!changed) return;
    away = false;
    if (covering) {
      run(home, REHOME_SECONDS);
      setLens(sleeve);
    } else {
      run(home, REHOME_SECONDS, true);
    }
  }

  // Brings the camera to the front view a layout has for an upright picture, or back from it,
  // once the picture has turned from one to the other. True if it did.
  function turn() {
    if (!laid?.upright || standsUp() === upright) return false;
    setLayout(laid);
    return true;
  }

  // Brings the camera to the front view for a picture that has changed shape: a layout
  // that fills the picture has its target and framing from the picture's shape. On the cover
  // the camera follows the front view by itself.
  function refit() {
    if (laid) setLayout(laid);
    if (!covering) resetView();
  }

  // Brings the camera along as the page changes shape without turning. One sent away from the
  // front view stays where it was sent, but for a shape that fills the picture, which is only
  // right through the lens for its own shape.
  function follow() {
    if (fits || !away) refit();
  }

  // Fits the camera to a picture that has changed shape, as a panel's does when it moves,
  // keeping what it was showing. Only the sleeve's front view depends on the picture's
  // shape: an open layout keeps its view and its drift as they are, and only the camera's
  // aspect changes. On the sleeve, a camera sent away from the front view stays where it
  // was sent, and one at the front view moves to the front view for the new shape, its
  // drift going on about the new one from where it had got to rather than starting again.
  // On the cover the camera follows the front view by itself.
  function reshape() {
    if (turn()) return;
    if (!sleeve || away || covering) return;
    if (script?.drift) {
      script.drift.base = home();
      script.blend = { from: poseNow(), seconds: REHOME_SECONDS, spent: 0 };
    } else {
      resetView();
    }
  }

  function setFov(degrees) {
    liveFov = degrees;
    // A lens already on its way from the cover's keeps the time it set out with.
    if (!flat) setLens(false, false, lens ? lens.seconds : REFOCUS_SECONDS);
  }

  // Views are written as they would be through the setting's lens, whatever the camera has
  // now. A camera on its way somewhere is written as being there already, so a view kept
  // straight after one is put on is that view and not a point along the way to it.
  function getView() {
    const pose = script && script.once ? script.pose(0) : poseNow();
    return { position: poseToPosition(pose, targetNow(), liveFov), target: targetNow() };
  }

  // Spends any leftover damping velocity (a drag's coast) so it cannot nudge a view
  // written afterwards: with damping off, one update applies it in full and clears it.
  function settle() {
    if (!controls) return;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  }

  function setView(view) {
    const opening = { position: poseToPosition(home(), centre, liveFov), target: centre };
    const safe = safeView(view, opening);
    if (!script) settle();
    const from = poseNow();
    target.set(...safe.target);
    const to = positionToPose(safe.position, safe.target, liveFov);
    stand(from);
    run(() => to, GLIDE_SECONDS, true);
    away = true;
  }

  // Sends the camera somewhere else round the layout's front view: turned `turn` of the way
  // to one side, its framing multiplied by `zoom`, looking at a point `pan` from the
  // layout's own. All of it stays within what the camera could be moved to by hand.
  function roam({ turn = 0, zoom = 1, pan = [0, 0, 0] }) {
    const limits = { azimuth: [bounds.minAzimuth, bounds.maxAzimuth], framing: [nearest, furthest] };
    const to = roamedPose(home(), { turn, zoom }, limits);
    if (!script) settle();
    const from = poseNow();
    target.set(...centre.map((n, i) => n + Math.min(TARGET_MARGIN, Math.max(-TARGET_MARGIN, pan[i]))));
    stand(from);
    run(() => to, GLIDE_SECONDS, true);
    away = true;
  }

  function resetView() {
    if (!script) settle();
    const from = poseNow();
    target.set(...centre);
    stand(from);
    run(home, GLIDE_SECONDS, true);
    away = false;
  }

  // Carries the camera along with a ridge that travels: `point` is where in the world the
  // layout's target should be seen to be, or null for where it is. The camera, its limits
  // and its views all stay as they are about the layout's own target; only the place it is
  // drawn from moves, easing after the point.
  function setLead(point) {
    leading = point;
  }

  // Draws from `times` the camera's own distance from its target, whatever view it is at,
  // for a picture that wants more room round the ridge. Its views are kept as if it did not.
  function setBack(times) {
    back = times;
  }

  // Knocks the camera from its place, whatever view it is at, for a moment's shock: `share`, 0 to
  // 1, of as far as the layout's `knock` says. As with the lead, only where the picture is drawn
  // from moves: the camera's own place, its limits and its views stay as they are, and a hand may
  // go on turning it.
  function setKnock(share) {
    knocked = share;
  }

  // A move by hand takes the camera from any script, and ends the drift for good. A press that
  // moves nothing, such as one that only brings the controls up, does not count as sending it
  // away, so it goes on being fitted to the picture's shape.
  if (controls) {
    const pressed = { position: new Vector3(), target: new Vector3(), away: false };
    controls.addEventListener('start', () => {
      if (!dragging) {
        pressed.position.copy(camera.position);
        pressed.target.copy(target);
        pressed.away = away;
      }
      script = null;
      dragging = true;
      wander = false;
      away = true;
    });
    controls.addEventListener('end', () => {
      dragging = false;
      if (camera.position.distanceTo(pressed.position) + target.distanceTo(pressed.target) < STIRRED) away = pressed.away;
    });
  }

  // Moves the lens and the camera on to `now` (ms) and stands the camera where this frame
  // is drawn from. release() takes it back once the frame is drawn.
  function place(now = performance.now()) {
    lastNow = now;
    // The time since the last frame, in seconds, and as much of it as a move goes forward by.
    const step = Math.min(Math.max((now - lastUpdate) / 1000, 0), 0.1);
    const moved = Math.min(step, MOST_MOVE_STEP);
    lastUpdate = now;

    if (lens) {
      lens.spent += moved;
      const t = reducedMotion.matches ? 1 : lens.spent / lens.seconds;
      const c = Math.min(1, Math.max(0, t));
      const next = lens.from + (lens.to - lens.from) * c * c * (3 - 2 * c);
      // The camera backs away as the lens lengthens, so the framing holds.
      const pose = poseNow();
      fov = next;
      stand(pose);
      if (c >= 1) lens = null;
    }
    camera.fov = fov;
    if (controls) {
      controls.minDistance = distanceFor(nearest, fov);
      controls.maxDistance = distanceFor(furthest, fov);
    }

    // The drift sways around wherever the camera stands when it begins, easing in. Where it
    // sways about (`base`) is kept with it, for reshape() to move.
    if (!script && wander && !dragging && !reducedMotion.matches && now >= driftAt) {
      const drift = { base: poseNow() };
      run((seconds) => mixPose(drift.base, driftPose(drift.base, seconds, laid?.sway), seconds / DRIFT_EASE_SECONDS), 0);
      script.drift = drift;
    }

    if (script) {
      const seconds = (now - script.start) / 1000;
      let pose = script.pose(seconds);
      if (script.blend) {
        script.blend.spent += moved;
        const t = script.blend.spent / script.blend.seconds;
        pose = mixPose(script.blend.from, pose, t);
        if (t >= 1) script.blend = null;
      }
      stand(pose);
      if (script.once && !script.blend) script = null;
    } else if (controls) {
      // The time step keeps a spinning camera to the same speed on any screen.
      controls.update(step);
    }
    if (leading) wanted.set(leading[0] - centre[0], leading[1] - centre[1], leading[2] - centre[2]);
    else wanted.set(0, 0, 0);
    lead.lerp(wanted, 1 - Math.exp(-step / LEAD_SECONDS));
    // A point that is not a number would carry the camera off for good.
    if (!Number.isFinite(lead.x + lead.y + lead.z)) lead.set(0, 0, 0);

    // The clip planes follow the camera, so depth stays precise from far away.
    // A layout may ask to see further than that: `reach`, in world units past the target.
    // Such a layout stands on ground that runs on under the camera, so its near plane
    // stays close however far back the camera is.
    const jolt = knock ? knocked : 0;
    stoodBack.copy(camera.position).sub(target).multiplyScalar(back * (1 + (knock?.back ?? 0) * jolt) - 1);
    if (jolt) {
      stoodBack.y += (knock.up ?? 0) * jolt;
      stoodBack.addScaledVector(across.set(1, 0, 0).applyQuaternion(camera.quaternion), (knock.side ?? 0) * jolt);
    }
    camera.position.add(stoodBack);
    const distance = camera.position.distanceTo(target);
    camera.near = laid?.reach ? NEAR : Math.max(NEAR, distance - CLIP_REACH);
    camera.far = distance + (laid?.reach ?? CLIP_REACH);
    camera.updateProjectionMatrix();
    // Drawn from where the lead carries it, and put back by release() for the controls.
    camera.position.add(lead);
    camera.updateMatrixWorld();
    carried = true;
  }

  // Takes the camera back from where place() carried it to draw, to its own place about
  // the layout's target, where the controls and views keep it between frames.
  function release() {
    if (!carried) return;
    carried = false;
    camera.position.sub(lead).sub(stoodBack);
  }

  return {
    camera, controls, target, lead,
    setLayout, turn, refit, follow, reshape, setFov, showCover, goLive, setDrift, isDrifting, setLead, setKnock, timesBack, setBack, getView, setView, roam, resetView, place, release,
  };
}
