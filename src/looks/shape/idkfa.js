// A first person shooter from the early nineties that plays itself: somebody runs through an
// endless level with a shotgun, and everything in it keeps to the music. Their footfalls and
// their shots land on the beat, every light in the level follows a stretch of the spectrum, the
// lamps, screens and torches burn in the palette's colours, and a drop brings a crowd and a
// bigger gun. The game is drawn by the processor into a small picture of 256 colours
// (print/idkfa-show.js), which is only blown up here, in hard squares. It is the `idkfa`
// preset's own shape and fills the picture, so no line, tint or backdrop shows.
import { DataTexture, Group, NearestFilter, NoColorSpace, RGBAFormat, RedFormat, UnsignedByteType, Vector2 } from 'three/webgpu';
import { Fn, clamp, floor, fract, fwidth, int, ivec2, mix, round, textureLoad, uniform, vec2, vec3 } from 'three/tsl';
import { toLinear } from '../lib/filter-kit.js';
import { fetchArt } from '../print/idkfa-art.js';
import { createShow } from '../print/idkfa-show.js';
import { FLAT, createEars, createPage } from '../print/print.js';

// How many stretches the sound is heard as.
const BANDS = 32;
// The signals the game goes by.
const HEARD = ['beat', 'beats', 'sinceBeat', 'level', 'bass', 'mid', 'treble', 'hit', 'energy', 'flux', 'drop', 'nearing', 'silence'];
// The longest step the game takes at once, in seconds.
const LONGEST = 0.25;
// How long the sprites' file is waited for before it is asked for again, in seconds, where it has
// not come.
const ASKS_AGAIN = 5;

const plainTexture = (data, wide, high, format) => {
  const made = new DataTexture(data, wide, high, format, UnsignedByteType);
  made.minFilter = NearestFilter;
  made.magFilter = NearestFilter;
  made.generateMipmaps = false;
  made.colorSpace = NoColorSpace;
  // A row of one byte pixels may be of any length.
  made.unpackAlignment = 1;
  made.needsUpdate = true;
  return made;
};

// The sprites, empty until their file is here.
const art = {};
const bring = () => fetchArt().then((all) => { Object.assign(art, all); }, () => {});

// The game goes on where it was when its look is built again, as it is for a change between a
// dark and a light palette. It is kept by the signals it moves to, which each picture on the
// page has its own of, so two panes of a splitclock hold two games.
const shows = new WeakMap();
function keptFor(signals) {
  if (!shows.has(signals)) shows.set(signals, createShow({ art, seed: Math.floor(Math.random() * 2 ** 31) }));
  return shows.get(signals);
}

export default {
  name: 'idkfa',
  ridge: false,
  page: true,
  layout: FLAT,
  place: ({ along, height, row, WIDTH }) => vec3(along.sub(0.5).mul(WIDTH), height, row.z),
  extras: (c) => {
    bring();
    const show = keptFor(c.signals);
    const page = createPage(c);
    const ears = createEars(BANDS, { keeps: 128 });
    const group = new Group();
    const { signals } = c;

    const picture = plainTexture(new Uint8Array(16), 4, 4, RedFormat);
    const colours = plainTexture(show.colours, 256, 1, RGBAFormat);
    const size = uniform(new Vector2(4, 4));

    // The colour of the small picture's pixel at `cell`.
    const pixel = (cell) => {
      const at = clamp(cell, vec2(0), size.sub(1));
      const which = int(round(textureLoad(picture, ivec2(at)).x.mul(255)));
      return toLinear(textureLoad(colours, ivec2(which, 0)).rgb);
    };
    group.add(page.sheet((p) => {
      const at = vec2(p.x.div(page.aspect).add(0.5), p.y.negate().add(0.5)).mul(size);
      // Taken outside the function, before anything branches.
      const soft = fwidth(at);
      return Fn(() => {
        // Hard squares, but for the one pixel of the screen that lies over an edge between two.
        const from = at.sub(0.5).toVar();
        const cell = floor(from).toVar();
        const t = clamp(fract(from).sub(0.5).div(soft.max(1e-4)).add(0.5), 0, 1).toVar();
        return mix(
          mix(pixel(cell), pixel(cell.add(vec2(1, 0))), t.x),
          mix(pixel(cell.add(vec2(0, 1))), pixel(cell.add(vec2(1, 1))), t.x),
          t.y,
        );
      })();
    }));

    // What the game hears, by name, worked out from the signals as each frame comes.
    const heard = { bands: ears.now, was: ears.was };
    let waited = 0;
    const bytes = (colour) => {
      const hex = colour.getHex();
      return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    };

    function listen() {
      for (const name of HEARD) heard[name] = signals[name].value;
    }

    function paint() {
      const { x, y } = c.resolution.value;
      const light = c.light.value > 0.5;
      const made = show.paint({
        aspect: x / Math.max(1, y),
        stops: c.stops.map(({ value }) => bytes(value)),
        negative: light ? { ground: bytes(c.background.value), ink: bytes(c.ink.value) } : null,
        round: page.slide.value.x,
        ears,
      });
      if (picture.image.data !== made) {
        // The picture's size has changed: the texture is let go of, and made again at the new one.
        picture.dispose();
        picture.image = { data: made, width: show.wide, height: show.high };
        size.value.set(show.wide, show.high);
      }
      picture.needsUpdate = true;
      colours.needsUpdate = true;
    }

    return [{
      object: group,
      frame({ dt }, ridge) {
        page.frame();
        ears.update(ridge, dt);
        const step = Math.min(Math.max(dt, 0), LONGEST);
        listen();
        if (!art['shotgun-0']) {
          waited += step;
          if (waited > ASKS_AGAIN) {
            waited = 0;
            bring();
          }
        }
        show.step(step, heard, ears, Math.max(1, c.u.speed.value));
        paint();
      },
      dispose() {
        page.dispose();
        ears.dispose();
        picture.dispose();
        colours.dispose();
      },
    }];
  },
};
