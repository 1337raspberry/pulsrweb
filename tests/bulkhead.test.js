import { expect, test } from 'vitest';
import { DROP, RINGS, SECTORS, WALLS, createPlan } from '../src/looks/print/bulkhead-plan.js';

const loud = new Float32Array(SECTORS).fill(1);
const quiet = new Float32Array(SECTORS);
const run = (plan, seconds, heard, more = {}) => { for (let t = 0; t < seconds; t += 1 / 60) plan.update({ dt: 1 / 60, heard, ...more }); return plan.state; };
const doors = (state, ring) => state.shut.slice(ring * SECTORS, (ring + 1) * SECTORS);

test('the walls stand one outside another and reach the corners of a wide page', () => {
  for (let k = 1; k < RINGS; k++) expect(WALLS[k].from).toBeGreaterThan(WALLS[k - 1].to);
  expect(WALLS[RINGS - 1].to).toBeGreaterThan(1.3);
});

test('a loud moment shuts the near doors first and the far ones later', () => {
  const plan = createPlan();
  run(plan, 1, quiet);
  run(plan, 0.3, loud);
  expect(Math.min(...doors(plan.state, 0))).toBeGreaterThan(0.9);
  expect(Math.max(...doors(plan.state, 9))).toBeLessThan(0.1);
  run(plan, 1.6, loud);
  expect(Math.min(...doors(plan.state, 9))).toBeGreaterThan(0.9);
});

test('a drop shuts every door from the outside in, then throws them open', () => {
  const plan = createPlan();
  run(plan, 1, quiet);
  plan.update({ dt: 1 / 60, heard: quiet, drop: true });
  run(plan, DROP.over / 3, quiet);
  expect(doors(plan.state, RINGS - 1)[0]).toBeGreaterThan(0.9);
  expect(doors(plan.state, 0)[0]).toBeLessThan(0.1);
  run(plan, DROP.over, quiet);
  expect(Math.min(...plan.state.shut)).toBeGreaterThan(0.9);
  run(plan, DROP.stays, quiet);
  expect(Math.max(...plan.state.shut)).toBeLessThan(0.1);
  expect(plan.state.flood).toBeGreaterThan(0.3);
  run(plan, 2, quiet);
  expect(plan.state.drop).toBe(null);
});
