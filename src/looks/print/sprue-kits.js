// The three kits of `sprue`, and the drawings of all their parts under one roof. The first is
// the soldier, whose parts are in print/sprue-parts.js. Plain data, without three.js.
import { PARTS as COMMON } from './sprue-parts.js';
import { WALKER, WALKER_PARTS } from './sprue-walker.js';
import { FLYER, FLYER_PARTS } from './sprue-flyer.js';

// Which plastic a part is moulded in: the kit's main colour, its accent, its dark one, or the
// accent let through (clear parts).
export const [MAIN, ACCENT, DARK, CLEAR] = [0, 1, 2, 3];

export const PARTS = { ...COMMON, ...WALKER_PARTS, ...FLYER_PARTS };

// `machine` is it from back to front, in units, y down from its middle: [kind, plastic, x, y,
// turn in degrees]. One with `both` stands on both sides, the second time mirrored.
const both = true;
const SOLDIER = {
  machine: [
    ['blade', CLEAR, 40, -300, 128], ['fin', MAIN, -122, -420, -16, both], ['pipe', DARK, -86, -150, 12, both],
    ['mount', DARK, 196, -410, 0], ['cannon', MAIN, 200, -436, 0], ['pod', DARK, -202, -432, 0],
    ...Array.from({ length: 12 }, (_, i) => ['tip', ACCENT, -253 + (i % 4) * 34, -466 + Math.floor(i / 4) * 34, 0]),
    ['arm', DARK, -218, -186, 0, both], ['elbow', DARK, -226, -124, 0, both], ['waist', DARK, 0, -122, 0],
    ['ankle', DARK, -120, 424, 0, both], ['foot', MAIN, -132, 468, 0, both], ['toe', ACCENT, -132, 488, 0, both],
    ['thigh', MAIN, -92, 96, 2, both], ['shin', MAIN, -118, 312, 3, both], ['knee', DARK, -106, 196, 2, both],
    ['sideskirt', MAIN, -152, 6, 9, both], ['crotch', DARK, 0, -18, 0], ['skirt', MAIN, -60, -28, 3, both],
    ['collar', DARK, 0, -352, 0], ['ear', MAIN, -56, -452, -6, both], ['head', MAIN, 0, -404, 0], ['crest', ACCENT, 0, -458, 0], ['visor', CLEAR, 0, -403, 0],
    ['flank', MAIN, -108, -268, 0, both], ['chest', MAIN, 0, -256, 0], ['hatch', CLEAR, 0, -238, 0],
    ['forearm', MAIN, -240, -36, 3, both], ['bolt', DARK, -278, -80, 0, both], ['handle', DARK, -236, -112, 0, both], ['vent', DARK, -240, 34, 0, both],
    ['palm', DARK, -246, 66, 0, both], ['rifle', DARK, -262, 190, 90],
    ['finger', DARK, -250, 98, 6, both], ['finger', DARK, -229, 102, 0, both], ['finger', DARK, -208, 98, -6, both],
    ['shoulder', MAIN, -226, -298, -4, both], ['vernier', DARK, -268, -270, 0, both], ['bolt', DARK, -160, -322, 0, both], ['hook', DARK, -230, -384, 0, both],
    ['vernier', DARK, -174, 262, 0, both], ['vernier', DARK, -152, -66, 0, both], ['handle', DARK, -92, 26, 0, both],
    ['vent', DARK, -104, -214, 0, both], ['vent', DARK, -118, 400, 0, both], ['hook', DARK, -40, -366, 0, both], ['handle', DARK, -200, -506, 0], ['handle', DARK, 66, -196, 0], ['handle', DARK, -66, -196, 0],
    ['bolt', DARK, -62, 330, 0, both], ['bolt', DARK, -172, 330, 0, both], ['bolt', DARK, -60, 60, 0, both], ['bolt', DARK, -122, 60, 0, both],
    ['bolt', DARK, -204, 486, 0, both], ['bolt', DARK, -66, 486, 0, both], ['bolt', DARK, -146, -240, 0, both],
    ['shield', MAIN, 316, 60, -4], ['lens', CLEAR, 316, 52, 0], ['lens', CLEAR, 200, -436, 0],
    ['lens', CLEAR, -116, 236, 0], ['lens', CLEAR, 116, 236, 0], ['lens', CLEAR, -72, -350, 0], ['lens', CLEAR, 72, -350, 0],
    ['pilot', ACCENT, 0, 446, 0],
  ],
  // The parts' seats on the runners, row by row and from the bass up: the ones so tall that they
  // hang over two rows, at the foot of the spectrum; the rows, where a list inside a row is a
  // column of parts one over another; the clear runner's long part, and its other columns.
  grand: ['shield1'],
  rows: [
    ['chest1', 'shoulder1', 'shin1', 'thigh1', 'forearm1', ['knee1', 'elbow1'], ['head1', 'crest1'], ['toe1', 'palm1', 'vent1'], ['pilot1', 'finger1'], ['elbow2', 'ankle1']],
    ['shoulder2', 'shin2', ['pod1', 'collar1'], 'forearm2', ['cannon1', 'toe2'], ['knee2', 'mount1'], 'flank1', ['palm2', 'ankle2'], ['vent2', 'finger2', 'finger3']],
    [['foot1', 'foot2'], 'thigh2', ['rifle1', 'waist1']],
  ],
  strip: ['blade1'],
  clears: [['hatch1'], ['visor1', 'lens1'], ['lens2', 'lens3'], ['lens4', 'lens5', 'lens6']],
  // How far down its middle is, heights to a unit, how many units it is wide, and which way it
  // goes when it leaves: across, up and towards us, in heights, and how far it sways.
  y: 0, unit: 0.00086, broad: 860, leaves: { x: 0, y: 1.25, z: 0.3, sway: 0 },
};

export const KITS = [SOLDIER, WALKER, FLYER];
