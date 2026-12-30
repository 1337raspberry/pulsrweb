// The enemies of the corridor game: how they stand about, come on, attack, are hit and fall.
// They act by tics (idkfa-game.js), and glide between them in what is drawn.
//
// Which pictures show is worked out here: `<who>-<act>-<n>-<turn>`, the turn being which way one
// faces as seen from the eye, in eighths, with the far side drawn as the near one mirrored.
import { follow } from './idkfa-build.js';
import { roomRound, sees, STEP } from './idkfa-sight.js';

const TURN = Math.PI * 2;
const TIC = 1 / 35;
// By kind: how many pellets it takes to fell one, how fast it comes on (units a second), how much
// room it needs and how tall it is (units), how many tics a walking picture lasts, how many the
// parts of an attack do, and from how far off it attacks (units).
export const KINDS = {
  soldier: { health: 4, speed: 78, wide: 18, tall: 56, walks: 4, attack: [13, 5, 8], reach: 700, gibs: true },
  imp: { health: 5, speed: 86, wide: 18, tall: 58, walks: 4, attack: [11, 6, 9], reach: 800, gibs: true },
  bull: { health: 14, speed: 150, wide: 25, tall: 54, walks: 3, attack: [7, 5, 8], reach: 68, gibs: false },
};
// How far off they notice the runner, in units, and how long they take to, in tics.
const NOTICES = 950;
const TAKES = [2, 13];
// Nobody comes nearer than this to the runner or to one another, in units.
const KEEPS_OFF = 135;
const APART = 38;
// In a fight that drags on they give ground, out to here.
const GIVES_WAY = 190;
// How long one keeps to a course before thinking again, in tics.
const COURSE = [9, 26];
// The wait between one attack and the next, in tics, and before the first.
const RESTS = [45, 120];
const FIRST = [14, 50];
// How many may be attacking at once.
const TOGETHER = 2;
// Tics each picture of a fall lasts, and of being hurt.
const FALLS = 6;
const BURSTS = 5;
const HURTS = 6;
// Tics from the fog's first picture to there being someone in it.
const ARRIVES = 13;
// How fast a shot throws a body back, in units a second, and how much of that is left each tic.
const THROWN = 190;
const THROWN_KEEPS = 0.8;
// Half the angle the eye takes in, in radians, and how far off counts as seen, in units.
const VIEW = 0.86;
const SEEN_FROM = 1300;

const wrapped = (a) => a - TURN * Math.round(a / TURN);

// `on` is what the enemies call on: { throws(foe), shoots(foe), bites(foe), met(foe) }.
export function createFoes({ art, random, on }) {
  const list = [];
  const between = ([a, b]) => Math.floor(a + random() * (b - a + 1));
  let tics = 0;

  // Puts one down. `more` may have `fog` (it comes out of nowhere), `awake`, `shut` (behind a
  // panel still closed), `ledge` (it stays where it is), `fuzz` and `heading`.
  function add(kind, x, y, sector, more = {}) {
    const foe = {
      kind, ...KINDS[kind], x, y, sector, z: sector.floor, fromX: x, fromY: y, fromZ: sector.floor,
      heading: more.heading ?? random() * TURN, state: more.fog ? 'coming' : 'standing', act: 'walk', frame: 0, tic: 0,
      wait: 0, course: 0, going: null, rest: between(FIRST), thrownX: 0, thrownY: 0, alive: true,
      sighted: false, inView: false, met: false, notices: -1, paces: random() < 0.45, turnTo: 0, unseen: 0,
      ...more, thing: { x, y, z: sector.floor, sector, sprite: undefined, flip: false, bright: false, fuzz: more.fuzz ?? false },
    };
    if (more.fog) foe.wait = ARRIVES;
    list.push(foe);
    return foe;
  }

  const pictures = new Map();
  // A picture by its name, asked for again until it has come.
  function picture(name) {
    const kept = pictures.get(name);
    if (kept) return kept;
    const found = art[name];
    if (found) pictures.set(name, found);
    return found;
  }

  function fits(foe, x, y) {
    const sector = follow(foe.sector, x, y, 3);
    if (!sector || roomRound(sector, x, y, foe.wide, STEP, STEP) < foe.wide) return null;
    for (const other of list) {
      if (other === foe || !other.alive || other.state === 'coming') continue;
      const far = Math.hypot(other.x - x, other.y - y);
      if (far < APART && far < Math.hypot(other.x - foe.x, other.y - foe.y)) return null;
    }
    return sector;
  }

  function walkBy(foe, long) {
    const x = foe.x + Math.cos(foe.going) * long;
    const y = foe.y + Math.sin(foe.going) * long;
    const sector = fits(foe, x, y);
    if (!sector) return false;
    [foe.x, foe.y, foe.sector] = [x, y, sector];
    return true;
  }

  // Picks one of eight ways to go: as near to `aim` as there is room for.
  function setOff(foe, aim) {
    foe.course = between(COURSE);
    foe.going = null;
    const nearest = Math.round(aim / (TURN / 8));
    const lean = random() < 0.5 ? 1 : -1;
    for (const by of [0, lean, -lean, 2 * lean, -2 * lean, 3 * lean]) {
      const way = ((nearest + by) * TURN) / 8;
      if (!fits(foe, foe.x + Math.cos(way) * 14, foe.y + Math.sin(way) * 14)) continue;
      foe.going = way;
      return;
    }
  }

  function start(foe, state, act) {
    foe.state = state;
    foe.act = act;
    foe.frame = 0;
    foe.tic = 0;
  }

  let wary = false;
  // One tic. `eye` is the runner, `calm` whether everything is holding still, and `dragging`
  // whether the fight has gone on long enough.
  function tic(eye, calm, dragging) {
    tics += 1;
    wary = dragging;
    let attacking = 0;
    for (const foe of list) if (foe.state === 'attacking') attacking += 1;
    for (let i = 0; i < list.length; i++) {
      const foe = list[i];
      [foe.fromX, foe.fromY, foe.fromZ] = [foe.x, foe.y, foe.z];
      if (foe.state === 'coming') {
        foe.wait -= 1;
        if (foe.wait <= 0) start(foe, 'after', 'walk');
        continue;
      }
      if ((tics + i) % (foe.alive ? 3 : 9) === 0) look(foe, eye);
      if (!foe.alive) { fall(foe); settle(foe); continue; }
      if (foe.state === 'hurt') {
        foe.tic += 1;
        slide(foe);
        if (foe.tic >= HURTS) start(foe, 'after', 'walk');
      } else if (foe.state === 'attacking') attack(foe, eye);
      else if (calm) foe.rest = Math.max(foe.rest, 20);
      else if (foe.state === 'standing') stand(foe, eye);
      else {
        comeOn(foe, eye, attacking);
        if (foe.state === 'attacking') attacking += 1;
      }
      settle(foe);
    }
  }

  function settle(foe) {
    const ground = foe.sector.floor;
    foe.z = foe.z > ground + 1 ? Math.max(ground, foe.z - 9) : ground;
  }

  // Whether the runner and it can see one another, and whether it is in the picture.
  function look(foe, eye) {
    const [rx, ry] = [foe.x - eye.x, foe.y - eye.y];
    const far = Math.hypot(rx, ry);
    foe.far = far;
    foe.sighted = far < SEEN_FROM && !foe.shut && sees(eye, eye.z, foe, foe.alive ? foe.tall * 0.7 : 10);
    foe.inView = foe.sighted && Math.abs(wrapped(Math.atan2(ry, rx) - eye.angle)) < VIEW;
    foe.unseen = foe.sighted ? 0 : foe.unseen + (foe.alive ? 3 : 9) * TIC;
    if (foe.inView && foe.alive && !foe.met) {
      foe.met = true;
      on.met(foe);
    }
  }

  function step(foe) {
    foe.tic += 1;
    if (foe.tic >= foe.walks) {
      foe.tic = 0;
      foe.frame = (foe.frame + 1) & 3;
    }
  }

  function stand(foe, eye) {
    if (foe.sighted && foe.far < NOTICES) {
      if (foe.notices < 0) foe.notices = between(TAKES);
      foe.notices -= 1;
      if (foe.notices <= 0) wake(foe, eye);
      return;
    }
    if (!foe.paces || foe.ledge) return;
    step(foe);
    foe.course -= 1;
    if (foe.course <= 0 || foe.going === null) setOff(foe, random() * TURN);
    if (foe.going === null) return;
    foe.heading = foe.going;
    if (!walkBy(foe, foe.speed * 0.6 * TIC)) foe.course = 0;
  }

  function wake(foe, eye) {
    if (foe.state !== 'standing') return;
    start(foe, 'after', 'walk');
    foe.heading = Math.atan2(eye.y - foe.y, eye.x - foe.x);
    foe.course = 0;
  }

  function comeOn(foe, eye, attacking) {
    const toward = Math.atan2(eye.y - foe.y, eye.x - foe.x);
    const far = Math.hypot(eye.x - foe.x, eye.y - foe.y);
    foe.far = far;
    foe.rest -= 1;
    if (foe.rest <= 0 && foe.sighted && far < foe.reach && attacking < TOGETHER) {
      start(foe, 'attacking', 'attack');
      foe.heading = toward;
      return;
    }
    step(foe);
    foe.course -= 1;
    const biter = foe.kind === 'bull';
    if (foe.course <= 0 || foe.going === null) {
      // Straight on from far off, more and more to one side near to.
      const aside = biter ? 0.15 : far < KEEPS_OFF * 1.8 ? 1.5 : 0.7;
      setOff(foe, toward + (random() - 0.5) * 2 * aside + (!biter && far < (wary ? GIVES_WAY : KEEPS_OFF * 0.85) ? Math.PI : 0));
      if (biter) foe.course = Math.min(foe.course, 8);
    }
    if (foe.going === null) {
      foe.heading = toward;
      return;
    }
    // Turned an eighth at a time, not all at once. One that gives way does so backwards, with its
    // face to the runner.
    const off = wrapped((Math.cos(wrapped(foe.going - toward)) < -0.2 ? toward : foe.going) - foe.heading);
    foe.heading += Math.max(-0.4, Math.min(0.4, off));
    const nearer = Math.cos(wrapped(foe.going - toward)) > 0.2;
    if (nearer && far < (biter ? 56 : KEEPS_OFF)) { foe.course = Math.min(foe.course, 4); foe.heading = toward; return; }
    if (!walkBy(foe, foe.speed * TIC)) foe.course = 0;
  }

  function attack(foe, eye) {
    foe.heading = Math.atan2(eye.y - foe.y, eye.x - foe.x);
    foe.tic += 1;
    if (foe.tic < foe.attack[foe.frame]) return;
    foe.tic = 0;
    foe.frame += 1;
    if (foe.frame === 1) {
      if (foe.kind === 'soldier') on.shoots(foe);
      else if (foe.kind === 'imp') on.throws(foe);
      else on.bites(foe);
    } else if (foe.frame > 2) {
      start(foe, 'after', 'walk');
      foe.rest = between(RESTS);
      foe.course = 0;
    }
  }

  function slide(foe) {
    if (Math.abs(foe.thrownX) + Math.abs(foe.thrownY) < 12) return;
    const [x, y] = [foe.x + foe.thrownX * TIC, foe.y + foe.thrownY * TIC];
    const sector = follow(foe.sector, x, y, 3);
    if (sector && roomRound(sector, x, y, 16, STEP) >= 15) [foe.x, foe.y, foe.sector] = [x, y, sector];
    foe.thrownX *= THROWN_KEEPS;
    foe.thrownY *= THROWN_KEEPS;
  }

  function fall(foe) {
    slide(foe);
    const [last, takes] = foe.act === 'gib' ? [5, BURSTS] : [4, FALLS];
    if (foe.frame >= last) return;
    foe.tic += 1;
    if (foe.tic >= takes) {
      foe.tic = 0;
      foe.frame += 1;
    }
  }

  // `pellets` hit it from the direction `from` (radians, the way they fly). `burst` is whether it
  // goes to pieces if it falls. Gives whether it fell.
  function hit(foe, pellets, from, burst) {
    if (!foe.alive) return false;
    foe.health -= pellets;
    const thrown = THROWN * Math.min(1, pellets / 5) * (foe.kind === 'bull' ? 0.4 : 1);
    foe.thrownX = Math.cos(from) * thrown;
    foe.thrownY = Math.sin(from) * thrown;
    if (foe.health <= 0) {
      foe.alive = false;
      start(foe, 'fallen', burst && foe.gibs ? 'gib' : 'die');
      return true;
    }
    // A big one shrugs off most of it.
    if (foe.kind !== 'bull' || random() < 0.6) start(foe, 'hurt', 'hurt');
    else wake(foe, { x: foe.x - Math.cos(from), y: foe.y - Math.sin(from) });
    return false;
  }

  // On a beat everyone takes their next step at once.
  function beat() {
    for (const foe of list) {
      if (foe.act !== 'walk' || foe.tic === 0 || (foe.state === 'standing' && !foe.paces)) continue;
      foe.tic = 0;
      foe.frame = (foe.frame + 1) & 3;
    }
  }

  // Lays out what is drawn, `part` of the way from the last tic to the next.
  function show(eye, part, things) {
    for (const foe of list) {
      if (foe.state === 'coming' || foe.shut) continue;
      const { thing } = foe;
      thing.x = foe.fromX + (foe.x - foe.fromX) * part;
      thing.y = foe.fromY + (foe.y - foe.fromY) * part;
      thing.z = foe.fromZ + (foe.z - foe.fromZ) * part;
      thing.sector = foe.sector;
      thing.fuzz = foe.fuzz ?? false;
      if (foe.act === 'die' || foe.act === 'gib') {
        thing.sprite = picture(`${foe.kind}-${foe.act}-${foe.frame}`);
        thing.flip = false;
        thing.bright = false;
      } else {
        const off = wrapped(Math.atan2(eye.y - thing.y, eye.x - thing.x) - foe.heading);
        // An eighth is held on to a little, so that one near the edge of two does not flicker.
        if (Math.abs(off - (foe.turnTo * TURN) / 8) > TURN / 16 + 0.06) foe.turnTo = Math.round(off / (TURN / 8));
        const turn = Math.min(4, Math.abs(foe.turnTo));
        thing.sprite = picture(`${foe.kind}-${foe.act}-${foe.act === 'hurt' ? 0 : foe.frame}-${turn}`);
        thing.flip = foe.turnTo > 0 && turn < 4;
        // The fire of its own gun lights a soldier up.
        thing.bright = foe.kind === 'soldier' && foe.act === 'attack' && foe.frame === 1 && foe.tic < 3;
      }
      things.push(thing);
    }
  }

  // Lets go of everyone `gone` says yes to.
  function forget(gone) {
    let kept = 0;
    for (const foe of list) if (!gone(foe)) list[kept++] = foe;
    list.length = kept;
  }

  return { list, add, tic, hit, wake, beat, show, forget };
}
