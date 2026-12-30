// The lights of the corridor game's level, and the parts of it that move, all played by the
// music. Every sector has a light of its own that follows one stretch of the spectrum, some of
// them a moment late, so that a sound seen overhead runs away down a corridor.
import { moveCeil } from './idkfa-build.js';

// How dark a sector that answers in full goes between sounds, as a share of its own light, and
// how much light a full sound adds to it.
const RESTS = 0.64;
const LIFTS = 0.66;
// Every sector answers at least this much, so that nowhere stands still in the music.
const LEAST_ANSWER = 0.35;
// What the beat adds to every light, by how much it answers, and to those that do not at all.
const BEAT = 0.1;
const BEAT_ANYWHERE = 0.1;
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
// How fast a block falls back after its band, in seconds. It rises at once.
const FALLS = 0.16;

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
  const falling = Math.exp(-dt / FALLS);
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
      const level = Math.max(0, levelOf(mover.band, mover.back ?? 0)) ** 1.3;
      mover.at = Math.max(level, (mover.at ?? 0) * falling);
      const to = mover.low + (mover.high - mover.low) * Math.min(1, mover.at);
      if (mover.part === 'ceil') moveCeil(mover.sector, to);
      else mover.sector.floor = to;
    }
  }
}
