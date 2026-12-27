// Works out away from the page what sees what in the dock, and how much open air each point
// of its parts sees, and hands them back.
import { giantPart } from './dock-giant.js';
import { dockPart, sightLines } from './dock-site.js';

self.onmessage = ({ data: parts }) => {
  const opens = parts.map((key) => {
    const [name, left] = key.split('/');
    return [key, (['torso', 'head', 'clamp'].includes(name) ? giantPart(name) : dockPart(name, !!left)).shade()];
  });
  self.postMessage({ opens });
  const { tables } = sightLines();
  self.postMessage({ tables }, tables.map((table) => table.buffer));
};
