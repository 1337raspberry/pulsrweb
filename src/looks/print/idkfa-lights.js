// The lights of the corridor game's level, and the parts of it that move, all played by the
// music. Every sector has a light of its own that follows one stretch of the spectrum, some of
// them a moment late, so that a sound seen overhead runs away down a corridor.
import { moveCeil } from './idkfa-build.js';

// How dark a sector that answers in full goes between sounds, as a share of its own light, and
// how much light a full sound adds to it.
const RESTS = 0.64;
const LIFTS = 0.6;
// Every sector answers at least this much, so that nowhere stands still in the music.
const LEAST_ANSWER = 0.22;
// What the beat adds to every light, by how much it answers, and to those that do not at all.
const BEAT = 0.1;
const BEAT_ANYWHERE = 0.04;
// How bright a light can get, and how fast one that has been lit dies down, in seconds.
const MOST = 1.05;
const DIES = 0.09;
// A drop turns everything up by this much, falling as the drop does.
const SURGE = 0.5;
// As one nears, the lights go down by this share.
const HUSH = 0.18;
// A sector that answers at least this much takes the colour of its band's lamp while it is lit
// more than DYES of the way, so that the loud moments come in colour and pass.
const COLOURED = 0.7;
const DYES = 0.3;
// How fast a block goes up to its band and falls back after it, in seconds.
const RISES = 0.02;
const FALLS = 0.16;
// Each block goes by how its band stands between the least and the most it has been lately, since
// in loud music a band seldom falls far. How long that is, in seconds, and the least there may be
// between the two, so that next to nothing does not throw a block about.
const LATELY = 3.5;
const LEAST_RANGE = 0.22;
// How much of a throw a beat alone gives one that hears the bass, less for those above it.
const BEATEN = 0.55;
// One that hears the sound later than this, in seconds, does not go by the beat, which is now.
const LATE = 0.03;
// A drop at least this far up throws every block to its full height.
const THROWS_ALL = 0.6;

// How far `mover` is thrown, 0 to 1, by its band being as loud as `level`.
function thrown(mover, level, dt) {
  mover.least ??= level;
  mover.most ??= level;
  const fades = Math.exp(-dt / LATELY);
  const middle = (mover.least + mover.most) / 2;
  mover.least = Math.min(level, middle + (mover.least - middle) * fades);
  mover.most = Math.max(level, middle + (mover.most - middle) * fades);
  return Math.min(1, (level - mover.least) / Math.max(LEAST_RANGE, mover.most - mover.least)) ** 1.4;
}

// Sets the light of every sector in `rooms`, and the height of every mover.
//   ears    the sound as bands (print.js createEars): `was(band, back)`, `back` in rows
//   pace    how many of those rows go by in a second
//   heard   { beat, drop, nearing, silence }
export function playLights(rooms, { ears, pace, heard, dt }) {
  const { bands, keeps } = ears;
  const levelOf = (band, late) => {
    const at = Math.min(bands - 1.001, Math.max(0, band * (bands - 1)));
    const i = Math.floor(at);
    const back = Math.min(keeps - 2, late * pace);
    const under = ears.was(i, back);
    return under + (ears.was(i + 1, back) - under) * (at - i);
  };
  const dying = Math.exp(-dt / DIES);
  const [rising, falling] = [1 - Math.exp(-dt / RISES), 1 - Math.exp(-dt / FALLS)];
  const all = Math.min(1, Math.max(0, (heard.drop - THROWS_ALL) / (1 - THROWS_ALL)) * 2);
  const hush = 1 - HUSH * heard.nearing;
  for (const room of rooms) {
    for (const sector of room.sectors) {
      const answers = Math.max(LEAST_ANSWER, sector.answers ?? 0);
      let lit = sector.light * hush;
      // The loudest a band gets is near 1 most of the time in full music, so what counts is how
      // far it stands above its middle.
      const level = Math.max(0, levelOf(sector.band ?? 0, sector.back ?? 0)) ** 1.6;
      sector.glow = Math.max(level, (sector.glow ?? 0) * dying);
      lit *= 1 - answers * (1 - RESTS);
      lit += answers * LIFTS * sector.glow;
      if (answers >= COLOURED) {
        sector.dye ??= sector.tint || 1 + Math.min(2, Math.floor((sector.band ?? 0) * 3));
        sector.tint = sector.glow > DYES ? sector.dye : 0;
      }
      lit += (BEAT_ANYWHERE + BEAT * answers) * heard.beat + SURGE * heard.drop * (0.35 + answers * 0.65);
      sector.lit = Math.min(MOST, lit);
    }
    for (const mover of room.movers ?? []) {
      const back = mover.back ?? 0;
      let to = Math.max(all, thrown(mover, Math.max(0, levelOf(mover.band, back)), dt));
      if (back < LATE) to = Math.max(to, heard.beat * BEATEN * (1 - mover.band));
      mover.at ??= 0;
      mover.at += (to - mover.at) * (to > mover.at ? rising : falling);
      const height = mover.low + (mover.high - mover.low) * mover.at;
      if (mover.part !== 'floor') moveCeil(mover.sector, height);
      if (mover.part !== 'ceil') mover.sector.floor = height;
    }
  }
}
