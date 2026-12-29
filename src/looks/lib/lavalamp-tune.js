// How the lava lamp's wax answers the music: every number of that in one place. The height and
// speed settings scale it from outside (`strength` and `pace` in shape/lavalamp.js). Lengths of
// horns are in radii of the ball of wax that wears them unless said otherwise.
export const TUNE = {
  // How far a horn stands out when its stretch of the spectrum jumps from nothing to its
  // loudest, and the longest one may be, whatever is asked of it.
  length: 2.3,
  longest: 2.5,
  // A horn's radius at its tip, and how many times that it is at its foot.
  width: 0.5,
  foot: 1.65,
  // How softly a horn runs into its body, in world units.
  soft: 0.17,
  // How many horns each ball has in use, up to 8, and each pool, up to 5.
  many: 8,
  poolMany: 5,
  // Seconds a horn takes to come out (0: whole on the frame it is heard), and to go back in from
  // any length.
  attack: 0,
  fall: 0.14,
  // Shares of a horn's length that are for a rise in its stretch and for the level it stands at.
  rise: 1,
  level: 0.11,
  // How long a level has to stand before it is no longer a rise, in seconds.
  forgets: 0.13,
  // How far each rise is measured against the strongest of late in its own stretch: 0 not at
  // all, so that only a rise from nothing gives a whole horn, 1 all the way, so that the
  // beats of a loud, full passage do too.
  evens: 0.8,
  // How full the live row is, as its mean height, when the lamp is at its calmest and at its
  // wildest, and what share of a whole horn is left to the calmest.
  calm: 0.05,
  wild: 0.6,
  least: 0.12,
  // How long the horns stand, trembling, when a drop is as near as it can seem.
  bristle: 0.85,
  // How fast the horns' directions drift, in radians a second.
  drift: 0.35,
  // How much a ball swells on a beat, as a share of its radius.
  swell: 0.26,
  // How much smaller a ball is drawn when others are close about it, as a share of its radius.
  shrinks: 0.18,
  // How much brighter the wax is all over on a beat, at its strongest.
  glow: 0.26,
  // The bulb's light at rest, and what the loudness, the bass and a beat each add to it.
  bulb: 0.3,
  bulbLevel: 0.28,
  bulbBass: 0.2,
  bulbBeat: 0.42,
  // How fast a ball of wax rises and sinks, in world units a second.
  speed: 0.235,
  // What share of a ball's trips end in a pool, 0 to 1; the rest stop somewhere in the middle, where
  // it hangs for about so many seconds before it moves on.
  absorbs: 0.4,
  hangs: 5,
  // How much balls slow one another as they pass, and how far they keep from one another sideways
  // rather than run together: 0 not at all, 1 a good deal.
  friction: 0.6,
  aloof: 1,
  // Droplets: how often a horn long enough throws one off, 0 never to 1 always, how long it has
  // to be, how large they are (world units), how fast they leave (units a second) and how long
  // they hang before they are drawn back (seconds).
  dropOften: 0.5,
  dropFrom: 0.95,
  dropSize: 0.076,
  dropSpeed: 3.8,
  dropHangs: 0.45,
};
