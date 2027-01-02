import { beforeAll, describe, expect, test } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';

// The rig asks whether motion is to be reduced; here it never is.
beforeAll(() => {
  globalThis.window ??= {};
  window.matchMedia ??= () => ({ matches: false, addEventListener() {} });
});

const STEP = 1000 / 60;
const OPEN = { depth: 30, tilt: 18, sleeve: false, framing: 12.7 };
const SLEEVE = { depth: 23.7, tilt: 40, sleeve: true };

// Orbit controls that do nothing but keep their target and tell of a drag.
function fakeControls() {
  const heard = {};
  return {
    target: new Vector3(),
    cursor: new Vector3(),
    addEventListener: (name, listener) => { heard[name] = listener; },
    update() {},
    press() {
      heard.start();
      heard.end();
    },
    drag(camera) {
      heard.start();
      camera.position.x += 2;
      heard.end();
    },
  };
}

// A rig on a picture whose shape can be changed, live in `layout`, moved on frame by frame. On a
// `page` a picture taller than layouts are made for is framed for its shape.
async function rigOn(layout, { drift = false, controls = null, page = false } = {}) {
  const { createRig } = await import('../src/scene/rig.js');
  const picture = { width: 1280, height: 800 };
  const camera = new PerspectiveCamera(30, picture.width / picture.height, 1, 1000);
  const rig = createRig(camera, { controls, shape: () => ({ ...picture, fixed: null, page: page ? { ...picture } : null, tall: 1 }) });
  let now = performance.now();
  const frames = (n) => {
    for (let i = 0; i < n; i++) {
      now += STEP;
      rig.place(now);
      rig.release();
    }
  };
  const reshape = (width, height) => {
    picture.width = width;
    picture.height = height;
    camera.aspect = width / height;
    rig.reshape();
  };
  // The camera's turn to one side of its target, in degrees, and its distance from it.
  const seen = () => {
    const d = camera.position.clone().sub(rig.target);
    return { azimuth: (Math.atan2(d.x, d.z) * 180) / Math.PI, distance: d.length() };
  };
  rig.setLayout(layout);
  rig.setFov(30);
  rig.goLive({ drift, snap: true });
  frames(60);
  return { rig, camera, frames, reshape, seen };
}

const close = (a, b) => {
  for (let i = 0; i < 3; i++) {
    expect(a.position[i]).toBeCloseTo(b.position[i], 6);
    expect(a.target[i]).toBeCloseTo(b.target[i], 6);
  }
};

describe('a camera in a picture that changes shape', () => {
  test('an open layout keeps a view it was sent to, whatever the shape', async () => {
    const { rig, frames, reshape } = await rigOn(OPEN);
    rig.roam({ turn: 0.6, zoom: 0.7, pan: [1, 0, 0] });
    frames(60);
    const sent = rig.getView();
    reshape(400, 700);
    frames(60);
    close(rig.getView(), sent);
    reshape(1280, 800);
    frames(60);
    close(rig.getView(), sent);
  });

  test('the sleeve keeps a view it was sent to, or dragged to', async () => {
    const { rig, frames, reshape } = await rigOn(SLEEVE);
    rig.setView({ position: [12, 20, 10], target: [1, 0.75, -11.85] });
    frames(60);
    const sent = rig.getView();
    reshape(500, 900);
    frames(60);
    close(rig.getView(), sent);

    const controls = fakeControls();
    const dragged = await rigOn(SLEEVE, { controls });
    controls.drag(dragged.camera);
    const held = dragged.rig.getView();
    dragged.reshape(500, 900);
    dragged.frames(60);
    close(dragged.rig.getView(), held);
  });

  test('the sleeve at its front view is fitted to the new shape, and back again', async () => {
    const { rig, frames, reshape, seen } = await rigOn(SLEEVE);
    const front = rig.getView();
    const far = seen().distance;
    reshape(400, 800);
    frames(60);
    // A narrower picture stands further back to keep the poster's rows across it.
    expect(seen().distance).toBeGreaterThan(far * 1.2);
    reshape(1280, 800);
    frames(60);
    close(rig.getView(), front);
  });

  test('a view sent away is forgotten once the camera is sent home', async () => {
    const { rig, frames, reshape, seen } = await rigOn(SLEEVE);
    rig.roam({ turn: 0.5 });
    frames(60);
    rig.resetView();
    frames(60);
    const far = seen().distance;
    reshape(400, 800);
    frames(60);
    expect(seen().distance).toBeGreaterThan(far * 1.2);
  });

  test('a layout with a front view of its own for an upright picture goes to it and back', async () => {
    const { rig, frames, reshape, seen } = await rigOn({ ...OPEN, azimuth: 20, upright: { azimuth: 10, framing: 25.4 } });
    const wide = seen();
    expect(wide.azimuth).toBeCloseTo(20, 1);
    reshape(400, 800);
    frames(120);
    expect(seen().azimuth).toBeCloseTo(10, 1);
    expect(seen().distance / wide.distance).toBeCloseTo(2, 1);
    reshape(1000, 800);
    frames(120);
    expect(seen().azimuth).toBeCloseTo(20, 1);
    expect(rig.turn()).toBe(false);
  });

  test('on a page taller than 16:10 an open layout is stood back from, unless it stays, and a wide one has it as it was', async () => {
    for (const [layout, times] of [[OPEN, (1.6 / 0.5) ** 0.7], [{ ...OPEN, stays: true }, 1], [{ ...OPEN, upright: { framing: 12.7 } }, 0.5625 / 0.5]]) {
      const { rig, frames, reshape, seen } = await rigOn(layout, { page: true });
      const wide = seen().distance;
      reshape(400, 800);
      rig.refit();
      frames(120);
      expect(seen().distance / wide).toBeCloseTo(times, 2);
      // Nearer square, but not upright.
      reshape(1000, 800);
      rig.refit();
      frames(120);
      expect(seen().distance / wide).toBeCloseTo(layout.stays ? 1 : (1.6 / 1.25) ** 0.7, 2);
      reshape(1920, 1000);
      rig.refit();
      frames(120);
      expect(seen().distance).toBeCloseTo(wide, 4);
    }
  });

  test('the camera comes along as a page changes shape, unless it was moved by hand', async () => {
    const controls = fakeControls();
    const { rig, camera, frames, reshape, seen } = await rigOn(OPEN, { page: true, controls });
    const wide = seen().distance;
    const squarer = () => {
      reshape(1000, 800);
      rig.follow();
      frames(120);
      return seen().distance / wide;
    };
    expect(squarer()).toBeCloseTo((1.6 / 1.25) ** 0.7, 2);
    reshape(1280, 800);
    rig.follow();
    frames(120);
    expect(seen().distance).toBeCloseTo(wide, 4);
    // A press that moves nothing is not a move.
    controls.press();
    expect(squarer()).toBeCloseTo((1.6 / 1.25) ** 0.7, 2);
    reshape(1280, 800);
    rig.follow();
    frames(120);
    controls.drag(camera);
    const sent = seen().distance / wide;
    expect(squarer()).toBeCloseTo(sent, 4);
  });

  // Started afresh, the drift eases in from nothing over seconds, and its sway from side to
  // side is a slow one; reshaped every two seconds it would never get far from straight on.
  for (const [name, layout] of [['an open layout', OPEN], ['the sleeve', SLEEVE]]) {
    test(`${name} drifts on through changes of shape`, async () => {
      const { frames, reshape, seen } = await rigOn(layout, { drift: true });
      let most = 0;
      for (let i = 0; i < 12; i++) {
        reshape(i % 2 ? 1280 : 700, 800);
        for (let f = 0; f < 120; f++) {
          frames(1);
          most = Math.max(most, Math.abs(seen().azimuth));
        }
      }
      expect(most).toBeGreaterThan(4);
    });
  }
});

describe('a camera knocked from its place', () => {
  test('is drawn from further back and higher, while its own place and its views stay as they were', async () => {
    const { rig, camera, frames } = await rigOn({ ...OPEN, knock: { back: 0.5, up: 2, side: 1 } });
    const at = camera.position.clone();
    const view = JSON.stringify(rig.getView());
    rig.setKnock(1);
    rig.place(performance.now() + 5000);
    const off = camera.position.clone().sub(at);
    expect(off.length()).toBeGreaterThan(at.distanceTo(rig.target) * 0.45);
    expect(off.y - (at.y - rig.target.y) * 0.5).toBeCloseTo(2, 3);
    // Straight in front the right of the picture is x.
    expect(off.x - (at.x - rig.target.x) * 0.5).toBeCloseTo(1, 3);
    rig.release();
    expect(camera.position.distanceTo(at)).toBeLessThan(1e-6);
    expect(JSON.stringify(rig.getView())).toBe(view);
    rig.setKnock(0);
    frames(1);
    expect(camera.position.distanceTo(at)).toBeLessThan(1e-6);
  });
});

test('says how much further back the front view stands on an upright page', async () => {
  const { rig, reshape } = await rigOn(OPEN, { page: true });
  expect(rig.timesBack()).toBe(1);
  reshape(440, 956);
  expect(rig.timesBack()).toBeCloseTo((1.6 / (440 / 956)) ** 0.7, 5);
});

describe('the cover', () => {
  const VIEW = { position: [6, 9, 30], target: [1, 2, -3] };

  test('an open layout is shown from the view it is given, and goes on from there', async () => {
    const { rig, frames } = await rigOn(OPEN);
    rig.showCover(0, VIEW);
    frames(2);
    const shown = rig.getView();
    close(shown, VIEW);
    rig.goLive({ view: VIEW });
    frames(1);
    close(rig.getView(), shown);
  });

  test('with no view it is the front again, after one that was given', async () => {
    const { rig, frames } = await rigOn(OPEN);
    const front = rig.getView();
    rig.showCover(0, VIEW);
    frames(2);
    rig.showCover(0);
    frames(2);
    close(rig.getView(), front);
  });

  test('the sleeve keeps its own view', async () => {
    const { rig, frames } = await rigOn(SLEEVE);
    rig.showCover(0);
    frames(2);
    const own = rig.getView();
    rig.showCover(0, VIEW);
    frames(2);
    close(rig.getView(), own);
  });
});
