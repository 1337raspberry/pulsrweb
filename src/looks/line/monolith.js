// Square towers in place of a line: one to each stretch of the row, as tall as the loudest of
// it. In the field of glass towers the scene draws them itself (see scene/coldstart.js), and
// the row draws nothing. With no such scene each row is cut off in the same even steps.
import { float, int, max } from 'three/tsl';

// How many steps a row is cut into where there is no field, and how many points of each are
// looked at for the loudest.
const STEPS = 24;
const LOOKS = 5;

export default {
  name: 'monolith',
  home: true,
  build: (c) => {
    if (c.scene?.towers) return { line: false, curtain: false };
    const wide = Math.max(1, Math.floor(c.points / STEPS));
    const stepped = (i) => {
      const from = int(i).div(wide).mul(wide);
      let most = float(0);
      for (let k = 0; k < LOOKS; k++) most = max(most, c.row.heightAt(from.add(Math.floor((k * (wide - 1)) / (LOOKS - 1))).min(c.points - 1)));
      return most;
    };
    return { lift: (i) => stepped(i).sub(c.row.heightAt(i)) };
  },
};
