// The whole ridge as the sea of a Japanese woodblock print: waves in a few flat Prussian
// blues, cut with tapering lines that swell and thin, their crests hanging over in claws of
// cream foam with an ink line round them. On a dark palette it is a night print, all in
// indigo. The tint dyes the paler lines.
import { INK_SURFACE, inkSkin } from '../lib/line-ink.js';

const CREAM = ['#f5ead0', '#c9d3da'];
const INK = ['#14233f', '#050b1a'];

export const WOODCUT = {
  body: ['#1f4a7c', '#122748'],
  tones: { shade: ['#12305c', '#0a1830'], raised: ['#3d74a3', '#264a78'] },
  stripes: { tint: ['#86adc4', '#4a6d94'], lip: CREAM, step: 0.11, over: 1.1, along: [0.12, 0.62], wander: 0.36, dye: 0.15 },
  foam: { tint: CREAM, ring: 0.6, laps: 1.7, lip: { share: 0.3, most: 1.7, life: 9, fold: ['#a9c3c9', '#7f97ad'] }, outline: { tint: INK, width: 2.4 } },
  spray: { tint: CREAM, size: 0.11 },
  curl: 2.3,
  land: {
    coats: [
      [['#cdb890', '#6d7b8c'], ['#9b937c', '#465468'], ['#4f5a62', '#222e44']],
      [['#e9d3a0', '#8792a0'], ['#d3b67f', '#5f6c80'], ['#9c8a6c', '#3c485e']],
      [['#a3ab74', '#5a7480'], ['#6f8560', '#36505f'], ['#3d5a52', '#1b3242']],
      [['#5f7f5e', '#3d5f6c'], ['#3d6152', '#254352'], ['#23413f', '#132838']],
      [['#8a6a4c', '#4a505c'], ['#5f4a3c', '#30384a'], ['#3a312f', '#1b2232']],
    ],
    wet: ['#2f3d50', '#101a2e'],
  },
};

export default {
  name: 'woodcut',
  home: true,
  build: (c) => inkSkin(c, WOODCUT),
  surface: INK_SURFACE,
};
