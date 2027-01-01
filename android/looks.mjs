// Writes the looks in their kinds for the app's picker, from pulsr's own lists: node looks.mjs <file>
import { writeFileSync } from 'node:fs';
import { PRESET_GROUPS } from '../src/settings.js';

writeFileSync(process.argv[2], JSON.stringify(PRESET_GROUPS.map(({ label, choices }) => ({ label, looks: choices }))));
