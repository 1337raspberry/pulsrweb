// How far back a row lies, for a shape laid out by it.
import { max, select } from 'three/tsl';

// Whether `row` is the live row sliding in from in front of the ridge, as it does flowing
// away with the rising setting on.
const sliding = (row, u) => u.flow.lessThan(0.5).and(row.z.greaterThan(1e-3));

// `row.far`, except that the live row, while it slides in, is a row in front of the
// newest history row rather than on top of it, for a shape laid out by `far`.
export const farLeading = (row, u, phase) => select(sliding(row, u), phase.sub(1).div(max(u.rows.sub(1), 1)), row.far);
