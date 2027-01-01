// A look at random. Most often it is put together, for stumbling on combinations no
// preset has: one of the plain presets to stand the ridge up in (or the scene's own, for a
// scene that has to have one), now and then a scene and what is in it, an entry for each
// of the look's slots, a set of colours, and the three main sliders moved a little; how
// the ridge answers the music is left as it is. Now and then it is instead one of the
// presets that are a whole look, just as it is, with at most one filter added. A wild roll
// is always put together, and goes further: any entry in any slot, every slider of the
// shape, the depth and the camera anywhere in its range, and the camera sent off somewhere
// of its own. Now and then it is put together on a picture that draws in place of the ridge.
import { LISTED } from './looks/manifest.js';
import { PALETTES, findGradient, findPalette, isLight } from './palettes.js';
import { OBJECTS, PRESET_GROUPS, SCENE_LINES, SETTINGS, allowed, defaults, offered, shown } from './settings.js';

// What a roll sets, in the order to set it: the preset comes before what is changed from
// it, the scene before what it limits, a palette before its colours, and the objects last.
export const ROLLED = ['preset', 'scene', 'shape', 'line', 'tint', 'backdrop', 'filter', 'filter2', 'palette', 'colours', 'peak', 'speed', 'rows', ...OBJECTS];

// The sliders a wild roll moves as well: the rest of the shape, the depth and the lens.
const STRAYED = SETTINGS.filter((s) => s.kind === 'number' && ['shape', 'depth', 'camera'].includes(s.folder)).map((s) => s.name);
// The most a roll takes a slider to, where that is short of the slider's own: a span past 1
// makes the rows wider, which no roll does, and no roll makes the ridge deeper than this
// many rows, which every look is quick enough to draw. Nor does one set the rows further
// apart than this, which only a look made for it stands.
export const ROLL_MOST = { span: 1, rows: 120, spacing: 0.6 };
// What a wild roll sets, in the order to set it.
export const ROLLED_WILD = [...ROLLED, 'flow', 'rising', ...STRAYED];

// What a roll can be told to leave as it is, and the settings each of those covers.
export const LOCKS = {
  colours: ['palette', 'colours'],
  scene: ['scene'],
  // The shape and how it is drawn: the height and the sliders of the options' shape folder.
  shape: ['shape', 'peak', ...SETTINGS.filter((s) => s.folder === 'shape').map((s) => s.name)],
  line: ['line'],
  tint: ['tint'],
  backdrop: ['backdrop'],
  filters: ['filter', 'filter2'],
  objects: OBJECTS,
};

// The settings held still by `locked`, a list of names from LOCKS.
export function lockedNames(locked = []) {
  return new Set(locked.flatMap((name) => (Object.hasOwn(LOCKS, name) ? LOCKS[name] : [])));
}

// The presets a roll starts from: the three that are a way of laying the rows out and
// looking at them, with no look of their own. Each brings its camera and its spacing.
// A roll takes the first this often and either of the others the rest of the time; a
// wild one takes any of the three.
const STAGINGS = ['immersive', 'closeup', 'division'];
const STAGED = 0.75;
// A scene whose rows are more than a ridge standing in it starts from a preset of its own
// in place of one of those three. The minidisc's rows go once round its disc, the cold start's
// are its whole field of towers, the campsite's the mountains over the edge of its world, and
// the nave's fill its floor from the preset's own view. In the few rows of a plain preset each
// of them is mostly empty. Such a roll leaves what is in `kept` as that preset has it, whatever else
// it moves, and the preset's flow, as the scene is laid out for it.
const LAID_OUT = ['rows', 'spacing', 'span'];
const OWN_STAGING = {
  minidisc: { preset: 'md', kept: LAID_OUT },
  coldstart: { preset: 'bios', kept: LAID_OUT },
  campsite: { preset: 'marshmallow', kept: LAID_OUT },
  nave: { preset: 'vespers', kept: LAID_OUT },
};

// The share of plain rolls that are a preset with no 3D scene as it is (any but the three
// above), and of those that are one in a scene; the rest are put together. Such a roll adds a filter this
// often, where the preset leaves room for one: a first one where it has none, or else a
// light second one where it has only one.
const AS_IS = { flat: 0.3, scenic: 0.1 };
const NO_SCENE = LISTED.scene[0].name;
const sceneOf = (preset) => LISTED.scene.find((entry) => entry.name === defaults(preset).scene);
const WHOLE = SETTINGS.find((s) => s.name === 'preset').choices.filter((name) => !STAGINGS.includes(name));
const isFlat = (preset) => sceneOf(preset).name === NO_SCENE || Boolean(sceneOf(preset).flat);
const WHOLE_FLAT = WHOLE.filter(isFlat);
const WHOLE_SCENIC = WHOLE.filter((name) => !isFlat(name));
// Those of the flat ones with no scene at all, for rolls that keep out of the scenes: a scene
// may itself be `flat`.
const WHOLE_SCENELESS = WHOLE_FLAT.filter((name) => sceneOf(name).name === NO_SCENE);
const FILTERED = 0.5;

// A preset at random that is not `on`, the one that is on: any of those listed, or with `flat`
// any that keeps out of the scenes.
export function anyPreset(on, { random = Math.random, flat = false } = {}) {
  const from = PRESET_GROUPS.flatMap((group) => group.choices).filter((name) => name !== on && (!flat || sceneOf(name).name === NO_SCENE));
  return from[Math.floor(random() * from.length)];
}

// The presets whose shape draws in place of the ridge, and the share of wild rolls put together
// on one of them: about as often as a plain roll lands on one. Such a shape is offered only in
// its own preset, so a roll has to start from that. It keeps what the picture hears as the preset
// has it, as these settings blur the levels, roughen them or quieten the ends of the spectrum.
const IN_PLACE = WHOLE_SCENELESS.filter((name) => LISTED.shape.find((entry) => entry.name === defaults(name).shape).ridge === false);
const PICTURED = 0.17;
const HEARD = ['spread', 'smooth', 'grain', 'noise', 'edgeTaper'];

// The shapes that keep the ridge a plain run of rows or one simple figure, and the share
// of rolls that take one of them; the rest take one of the stranger shapes. With three
// times as many usual shapes as strange ones, three rolls in four make every shape about as
// likely as any other; a smaller share brings the strange ones up more often.
const USUAL = ['barrel', 'canyon', 'flat', 'hallway', 'joyride', 'puddle', 'radar', 'rollup', 'sandwich', 'smallworld', 'twirl', 'vinyl', 'wormhole'];
const USUALLY = 0.76;

// The share of rolls that land in a scene rather than none, and of wild rolls; and how
// often each object a scene takes is in it, unless its entry gives a `chance` of its own.
const SCENIC = 0.2;
const SCENIC_WILD = 0.5;
const PRESENT = 0.5;

// Filters that draw by how bright the picture is, light on dark. A scene on a light palette
// is bright all over, and comes out of them as a blank with the ridge lost in it, so a roll
// does not put them together.
export const WASHED_OUT = ['onebit', 'pocket', 'vfd', 'tty', 'typewriter'];
// The share of rolls that leave a slot at its first, plain entry. A roll then changes a
// few things about the picture rather than all of them at once.
const PLAIN = { tint: 0.25, backdrop: 0.4, filter: 0.5 };
// The filters light enough to go over another one. A second filter is rolled this often,
// from these alone, and only over a first.
export const FINISHES = ['glowup', 'vignette', 'fringe', 'telly', 'tiltshift', 'spot'];
const FINISHED = 0.25;
// The sliders a roll moves, each to somewhere between these two shares of the value the
// rolled preset gives it, so a roll stays near what the preset was tuned to. The height
// hardly moves, the speed leans slower, and the depth goes from half to half as much again.
const SWINGS = { peak: [0.85, 1.25], speed: [0.4, 1.2], rows: [0.5, 1.5] };
// How often a wild roll turns the rows to come at the camera.
const TOWARDS = 1 / 3;
// Where a wild roll may send the camera: turned up to this share of the way to either
// side its layout allows, in closer or further out by up to this factor, and looking at a
// point up to this far to the side of and above or below the layout's own.
const TURN = 0.7;
const ZOOM = 1.6;
const PAN = [3, 1.5];
// Scenes with walls, and how far to either side of their middle the camera may stand, in world
// units, before it is in among the piers and ironwork or out through the cliff.
export const WALLED = { natatorium: 10, nave: 8.5, launchbay: 10, fionnsway: 10 };

const BY_NAME = new Map(SETTINGS.map((s) => [s.name, s]));
const pick = (list, random) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
// A number from -1 up to 1.
const either = (random) => random() * 2 - 1;

// The plain entry of `slot`, its first.
const plainOf = (slot) => LISTED[slot][0].name;

// The names a roll may land on for the setting `name` of a look: what suits the rest of it, as
// far as that is known (`base`), less any in `left`. An entry made for one preset, or for one
// scene, is among them only there.
function choicesFor(name, base, left = []) {
  const slot = name === 'filter2' ? 'filter' : name;
  const plain = plainOf(slot);
  const list = offered({ ...base, [name]: plain }, name) ?? LISTED[slot].map((entry) => entry.name);
  // What is on is always offered, and here that is the plain entry, which a scene may not take.
  const taken = allowed(base, name);
  return list.filter((each) => !left.includes(each) && (!taken || taken.includes(each)));
}

// An entry for `slot` of the look so far in `base`. The plain entry keeps its share, where the
// look can have it. None in `left` is taken, but for the first the scene takes where it takes
// nothing else.
function rollSlot(slot, random, wild, base, left = []) {
  const plain = plainOf(slot);
  const names = choicesFor(slot, base, left);
  if (!names.length) return allowed(base, slot)[0];
  if (!wild && slot === 'shape' && names.length > 1) {
    const usual = random() < USUALLY;
    return pick(names.filter((name) => USUAL.includes(name) === usual), random);
  }
  const rest = names.filter((name) => name !== plain);
  if (!wild && slot in PLAIN && names.includes(plain) && rest.length) return random() < PLAIN[slot] ? plain : pick(rest, random);
  return pick(names, random);
}

// `value` on one of the slider's own steps and within its range.
function onStep({ min, max, step }, value) {
  const places = (String(step).split('.')[1] ?? '').length;
  return Math.min(max, Math.max(min, Number((Math.round(value / step) * step).toFixed(places))));
}

// A value for the slider `name` near `from`, within the slider's swing.
function swung(name, from, random) {
  const [low, high] = SWINGS[name];
  return onStep(BY_NAME.get(name), Math.min(from * (low + random() * (high - low)), ROLL_MOST[name] ?? Infinity));
}

// A value for the slider `name` anywhere in its range: some of the way from `from` to a
// point picked evenly along the slider, most often the smaller part of the way. Every
// value can come up, and a roll of many sliders still leaves most of them near where the
// preset had them.
function strayed(name, from, random) {
  const s = BY_NAME.get(name);
  const most = Math.min(s.max, ROLL_MOST[name] ?? s.max);
  const towards = s.min + random() * (most - s.min);
  return onStep(s, Math.min(from, most) + (towards - Math.min(from, most)) * random() ** 2);
}

// The filters a roll keeps off a look in `scene` in the colours `colours` of `palette`.
function unfit(scene, palette, colours) {
  const { name, flat = false } = LISTED.scene.find((entry) => entry.name === scene) ?? LISTED.scene[0];
  if (name === LISTED.scene[0].name || flat) return [];
  return isLight(findGradient(findPalette(palette), colours)) ? WASHED_OUT : [];
}

// The settings a scene must fit, where they are held, for a roll to land in it.
const FITS = ['shape', 'line', 'filter', 'filter2', 'backdrop'];

// The scene to roll: the held one, or now and then one of those that every held setting
// fits, and otherwise none. With `flat`, no scene at all unless one is held: a scene that
// is itself flat would be the only one left, and so most of what such rolls landed in.
function rollScene(random, wild, held, flat) {
  if (Object.hasOwn(held, 'scene')) return held.scene;
  const [none, ...scenes] = LISTED.scene.map((entry) => entry.name);
  if (flat || random() >= (wild ? SCENIC_WILD : SCENIC)) return none;
  const fits = scenes.filter((scene) => FITS.every((name) => {
    if (!Object.hasOwn(held, name)) return true;
    const list = allowed({ scene }, name);
    return !list || list.includes(held[name]);
  }));
  return fits.length ? pick(fits, random) : none;
}

// How many of each object there are: for each the scene takes, none or, as often as not
// (or as often as its entry's `chance` says), from one up to its most; none of any other.
function rollObjects(scene, random) {
  const takes = LISTED.scene.find((entry) => entry.name === scene)?.objects ?? [];
  return Object.fromEntries(LISTED.object.map(({ name, most, chance = PRESENT }) => {
    if (!takes.includes(name) || random() >= chance) return [name, 0];
    return [name, pick(Array.from({ length: most }, (_, i) => i + 1), random)];
  }));
}

// Each preset's own look, worked out when first asked for and not to be changed: a roll goes
// through all of them several times.
const owned = new Map();
function ownOf(preset) {
  if (!owned.has(preset)) owned.set(preset, Object.freeze(defaults(preset)));
  return owned.get(preset);
}

// The presets of `list` that every held setting fits: the held scene is the preset's
// own, and a held slot is one the preset's scene takes.
function presetsFitting(list, held) {
  return list.filter((preset) => {
    const { scene } = ownOf(preset);
    if (Object.hasOwn(held, 'scene') && held.scene !== scene) return false;
    return FITS.every((name) => {
      if (!Object.hasOwn(held, name)) return true;
      const list = allowed({ scene }, name);
      return !list || list.includes(held[name]);
    });
  });
}

// One of `presets`, each of the scenes they are in as likely as any other, however many of
// them are in it.
function pickByScene(presets, random) {
  const scene = pick([...new Set(presets.map((preset) => ownOf(preset).scene))], random);
  const among = presets.filter((preset) => ownOf(preset).scene === scene);
  return among.length > 1 ? pick(among, random) : among[0];
}

// Every setting as `preset` has it, its own colours included, with what is held as it
// is and now and then a filter added where the preset leaves room for one.
function rollPreset(preset, random, held) {
  const look = { ...ownOf(preset), ...held };
  if (random() >= FILTERED || Object.hasOwn(held, 'filter')) return look;
  const none = plainOf('filter');
  if (look.filter === none) {
    const names = choicesFor('filter', look, [none, ...unfit(look.scene, look.palette, look.colours)]);
    if (names.length) look.filter = pick(names, random);
  } else if (look.filter2 === none) {
    const names = choicesFor('filter2', look, [look.filter]).filter((name) => FINISHES.includes(name));
    if (names.length) look.filter2 = pick(names, random);
  }
  return look;
}

// A roll. A look put together has a value for each name in ROLLED, or with `wild` for each
// in ROLLED_WILD. A preset as it is has one for every setting and is marked `whole`: it
// is to be put on as it is, music reactivity and all. `random` returns a number from 0 up
// to 1, as Math.random does. `held` maps each setting a roll is to leave alone to its value
// now: the scene is one that every held setting fits, and a held scene, slot or object
// comes back as it is, for the rest to be rolled around. With `flat`, a roll never goes
// into a scene that is not held, a flat one included, nor takes one of the scenes' lines
// that is not.
export function roll(random = Math.random, wild = false, held = {}, { flat = false } = {}) {
  if (!wild) {
    const kind = random();
    const list = kind < AS_IS.scenic ? (flat ? [] : WHOLE_SCENIC) : kind < AS_IS.scenic + AS_IS.flat ? (flat ? WHOLE_SCENELESS : WHOLE_FLAT) : [];
    const fits = presetsFitting(list, held);
    if (fits.length) return { ...rollPreset(kind < AS_IS.scenic ? pickByScene(fits, random) : pick(fits, random), random, held), whole: true };
  }
  if (wild) {
    const fits = presetsFitting(IN_PLACE, held).filter((preset) => !Object.hasOwn(held, 'shape') || held.shape === ownOf(preset).shape);
    if (fits.length && random() < PICTURED) return assemble(random, wild, held, flat, pick(fits, random));
  }
  return assemble(random, wild, held, flat);
}

// A look put together, as `roll` says, on `picture` if given: one of IN_PLACE, which keeps its
// shape, has no scene, and is left with its own entry in every slot that changes nothing there.
function assemble(random, wild, held, flat, picture = null) {
  const staging = wild ? pick(STAGINGS, random) : random() < STAGED ? STAGINGS[0] : pick(STAGINGS.slice(1), random);
  const scene = picture ? NO_SCENE : rollScene(random, wild, held, flat);
  const own = picture ? { preset: picture, kept: HEARD } : Object.hasOwn(OWN_STAGING, scene) ? OWN_STAGING[scene] : null;
  const preset = own ? own.preset : staging;
  const base = ownOf(preset);
  const hold = (name, make) => (Object.hasOwn(held, name) ? held[name] : make());
  const palette = pick(PALETTES, random);
  const colours = pick(palette.gradients, random).name;
  const washed = unfit(scene, held.palette ?? palette.name, held.colours ?? colours);
  // Rolls that keep out of the scenes keep out of the lines they take too (SCENE_LINES).
  const left = { line: flat ? SCENE_LINES : [], filter: washed };
  // The look so far, slot by slot: what suits a later one may go by an earlier.
  const sofar = { preset, scene };
  const settled = (slot) => picture && (slot === 'shape' || !shown(base, slot));
  for (const slot of ['shape', 'line', 'tint', 'backdrop', 'filter']) sofar[slot] = hold(slot, () => (settled(slot) ? base[slot] : rollSlot(slot, random, wild, sofar, left[slot])));
  const { shape, line, tint, backdrop, filter } = sofar;
  const none = plainOf('filter');
  const filter2 = hold('filter2', () => {
    // Over the first, but not the first again.
    const over = choicesFor('filter2', sofar, washed).filter((name) => name === none || name !== filter);
    if (wild) return pick(over, random);
    if (filter === none || random() >= FINISHED) return none;
    const finishes = over.filter((name) => FINISHES.includes(name));
    return finishes.length ? pick(finishes, random) : none;
  });
  const slider = (name) => (own?.kept.includes(name) ? base[name] : (wild ? strayed : swung)(name, base[name], random));
  const [peak, speed, rows] = Object.keys(SWINGS).map(slider);
  const objects = rollObjects(scene, random);
  for (const name of OBJECTS) objects[name] = hold(name, () => objects[name]);
  const look = { preset, scene, shape, line, tint, backdrop, filter, filter2, palette: palette.name, colours, peak, speed, rows, ...objects };
  if (!wild) return look;
  look.flow = own ? base.flow : random() < TOWARDS ? 'towards live' : 'away';
  look.rising = random() < 0.5;
  for (const name of STRAYED) look[name] = slider(name);
  return look;
}

// Entries a pane of the splitclock never takes. `bounce` and `chameleon` and `zap` each
// keep state of their own in their module, shared by every copy, so two panels drawing one
// at once would fight over it. The rest are the lines made as the finishes of scenes' ground, which
// rolls that keep out of the scenes leave out too (SCENE_LINES): the heaviest of all to
// compile, and a panel's look is compiled while the others are drawn, which on some
// backends holds them still.
export const PANEL_LEFT_OUT = {
  shape: ['bounce'],
  tint: ['chameleon'],
  line: ['zap', ...SCENE_LINES],
};

// A look for one pane of the splitclock: a roll that keeps out of the scenes, with no
// objects and no entry from PANEL_LEFT_OUT. `held` is as for `roll`, and every held
// setting comes back as it is, the colours too, except a held scene or object count, which
// a panel goes without, and a held entry that is left out, which is rolled afresh.
export function rollPanel(random = Math.random, held = {}) {
  const none = LISTED.scene[0].name;
  const look = roll(random, false, { ...held, scene: none }, { flat: true });
  for (const name of ROLLED) if (Object.hasOwn(held, name)) look[name] = held[name];
  look.scene = none;
  for (const name of OBJECTS) look[name] = 0;
  for (const [slot, names] of Object.entries(PANEL_LEFT_OUT)) {
    if (names.includes(look[slot])) look[slot] = rollSlot(slot, random, false, look, names);
  }
  return look;
}

// Where a wild roll sends the camera, from its layout's front view: `turn` is the share of
// the way round to one side (below zero) or the other, `zoom` what the framing is
// multiplied by, and `pan` how far the point it looks at slides, across and up. In a scene
// with walls it turns no further than keeps the camera between them; `scene` and `fov` are
// the look's, as a longer lens stands further back and so swings wider.
export function rollView(random = Math.random, { scene, fov } = {}) {
  const view = {
    turn: either(random) * TURN,
    zoom: ZOOM ** either(random),
    pan: [either(random) * PAN[0], either(random) * PAN[1], 0],
  };
  if (Object.hasOwn(WALLED, scene ?? '')) view.turn = betweenWalls(view, WALLED[scene], LISTED.scene.find((entry) => entry.name === scene).layout, fov);
  return view;
}

const DEGREE = Math.PI / 180;

// The `turn` of a view that stands no further than `room` to either side of the middle of the
// scene laid out by `layout`, as near as there is to the one it has. Both are shares of the
// way round to the layout's limits, as roamedPose (scene/view-math.js) takes them.
function betweenWalls({ turn, zoom, pan }, room, layout, fov) {
  const back = (layout.framing * zoom) / (2 * Math.tan((fov * DEGREE) / 2));
  const middle = layout.target[0] + pan[0];
  const home = layout.azimuth ?? 0;
  const [least, most] = layout.orbit.azimuth;
  const reach = turn < 0 ? home - least : most - home;
  const widest = (side) => Math.asin(Math.min(1, Math.max(-1, (side - middle) / back))) / DEGREE;
  const azimuth = Math.min(widest(room), Math.max(widest(-room), home + turn * reach));
  return azimuth < home ? (azimuth - home) / (home - least) : (azimuth - home) / (most - home);
}
