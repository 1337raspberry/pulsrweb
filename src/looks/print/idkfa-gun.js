// What the runner of the corridor game has in hand: which gun, what it is doing, and when it can
// next be fired. The pictures are named in idkfa-game.js's `gun`.

// How long the fire at the muzzle shows, in seconds, its two pictures sharing it.
const FIRE = 0.11;
// How much a shot lights the room, for how long in full, and how long it takes to die down.
const LIGHTS = { shotgun: 0.35, chaingun: 0.2 };
const LIT_FOR = 0.07;
const DIES_IN = 0.1;
// The pump is worked from here to the end of the wait for the next shot, through these pictures.
const PUMPED_FROM = 0.17;
const PUMPING = [1, 2, 3, 2, 1];
// The wait between two shots, in seconds: about WAIT, but over in time for a beat, and within
// the two bounds.
const WAIT = 0.8;
const SHORTEST_WAIT = 0.5;
const LONGEST_WAIT = 0.86;
// How much before the beat it is ready, in seconds.
const TO_SPARE = 0.08;
// Seconds a change of gun takes, half of it down and half up, and how far down, in pixels.
const SWAP = 0.25;
const DOWN = 96;
// How far a shot knocks the gun down the view, in pixels, and how long that takes to go.
const KNOCK = { shotgun: 9, chaingun: 3 };
const KNOCK_GOES = 0.07;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

export function createGun() {
  let since = 9;
  let wait = WAIT;
  let swapping = SWAP;
  let next = null;
  let spun = 0;
  const gun = {
    name: 'shotgun', frame: 0, flash: -1, x: 0, y: 0, light: 0,
    // Whether it can be fired now, and whether it is being fired or worked.
    ready: true, busy: false,
    shells: 38, bullets: 180,
    fire, change, step,
  };

  function fire(period) {
    // The first beat by which a pump at its usual pace is done.
    const beats = period ? Math.max(1, Math.ceil((WAIT * 0.78) / period)) : 0;
    wait = Math.max(SHORTEST_WAIT, Math.min(LONGEST_WAIT, beats ? beats * period - TO_SPARE : WAIT));
    since = 0;
    spun += 1;
    const kept = gun.name === 'shotgun' ? 'shells' : 'bullets';
    gun[kept] = Math.max(1, gun[kept] - 1);
    show(0, 0, 0);
  }

  function change(name) {
    if ((next ?? gun.name) === name) return;
    next = name;
    swapping = 0;
  }

  // Moves on by `dt` seconds. (x, y) is where the runner's hands are.
  function step(dt, x, y) {
    since += dt;
    if (swapping < SWAP) {
      swapping += dt;
      if (next && swapping >= SWAP / 2) {
        gun.name = next;
        next = null;
        since = 9;
      }
    }
    show(x, y);
  }

  function show(x, y) {
    const shotgun = gun.name === 'shotgun';
    const lit = LIGHTS[gun.name];
    gun.light = lit * clamp01(1 - (since - LIT_FOR) / DIES_IN);
    gun.flash = since < FIRE / 2 ? 0 : since < FIRE ? 1 : -1;
    const still = swapping >= SWAP;
    if (shotgun) {
      const worked = (since - PUMPED_FROM) / (wait - PUMPED_FROM - 0.03);
      gun.frame = worked >= 0 && worked < 1 ? PUMPING[Math.floor(worked * PUMPING.length)] : 0;
      gun.busy = since < wait;
      gun.ready = still && since >= wait;
    } else {
      gun.flash = since < 0.07 ? spun & 1 : -1;
      gun.frame = spun & 1;
      gun.busy = since < 0.3;
      gun.ready = still;
    }
    const away = still ? 0 : 1 - Math.abs(1 - (swapping / SWAP) * 2);
    gun.x = x;
    gun.y = y + away * DOWN + KNOCK[gun.name] * Math.exp(-since / KNOCK_GOES);
  }
  return gun;
}
