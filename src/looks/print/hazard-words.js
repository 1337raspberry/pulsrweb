// The words that go out with the hazard rings, and where they stand. A word is four letters in
// two halves with the middle between them: side by side in a picture with room for that, one
// above and one below it in a tall one.
export const WORDS = ['SCRY', 'STOP', 'FEAR', 'ARTS', 'LOSS', 'COPE'];

// How tall a half is beside the middle; how far the halves keep from the middle's own centre,
// beside it and above it; and how far from the picture's edges, at the sides and at the head
// and foot, where the labels are. All in heights.
const TALL = 0.6;
const BESIDE = 0.245;
const ABOVE = 0.225;
const EDGE = 0.045;
const LABELLED = 0.085;
// The narrowest a half can be beside the middle and still be read, in heights.
const NARROWEST = 0.2;

// For a picture `aspect` times as wide as it is high:
//   at       the middle of the first half, from the picture's; the second is straight opposite
//   size     how wide and how tall a half is
//   along    which way across the letters' stripes are counted, so that they cross the rings
//   ink      how much of those stripes is ink: less where the letters are small
export function wordsIn(aspect) {
  const wide = aspect / 2 - BESIDE - EDGE;
  if (wide >= NARROWEST) return { at: [-(BESIDE + wide / 2), 0], size: [wide, TALL], along: [0, 1], ink: 0.33 };
  const tall = 0.5 - LABELLED - ABOVE;
  return { at: [0, ABOVE + tall / 2], size: [aspect - EDGE * 2, tall], along: [1, 0], ink: 0.14 };
}

// How large the labels are drawn: smaller where the picture is too narrow for them.
export const labelScale = (aspect) => Math.min(1, Math.max(aspect * 1.1, 0.4));
