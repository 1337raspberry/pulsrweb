// Puts the licences of the code the page carries from others beside the built page: the
// build strips every comment, theirs among them, and those licences ask that their text
// goes wherever the code does.
import { readFileSync } from 'node:fs';

export const LICENCES_FILE = 'THIRD_PARTY_LICENSES.txt';

export function shipLicences() {
  return {
    name: 'pulsr-ship-licences',
    apply: 'build',
    generateBundle() {
      const source = readFileSync(new URL(`../${LICENCES_FILE}`, import.meta.url), 'utf8');
      this.emitFile({ type: 'asset', fileName: LICENCES_FILE, source });
    },
  };
}
