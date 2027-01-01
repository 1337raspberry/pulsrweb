package app.pulsrviz.pulsr;

import java.util.Arrays;

/** Puts the loud and the quiet back into the joined stream, live. No Android in here.
 *
 *  Normalised, every block of samples (one round of the phone's mixer) comes scaled up to its own
 *  peak. How much is found from two things. The Visualizer's loudness reading is the mean energy of
 *  the last 25 blocks as they really were, and it runs ahead of the wave by about the output's delay,
 *  so how much energy a block had is mostly known before it is heard (`Energies`). And the wave is
 *  unbroken, so the step where two blocks meet gives the ratio of their scales.
 *
 *  Found on the way: how long a block is, where the blocks start, at what place in every block's
 *  length the reading changes, and how many blocks it runs ahead. */
final class Levels {
  interface Out { void take(double[] x, int count); }

  private static final int ORDER = 24, FIT = 960, HISS = 160;
  private static final int[] REACHES = {8, 24};
  private static final double NOISE = 5e-6, LEAST_SURE = 0.15, HISS_SURE = 2, NONE = 40;
  private static final double DB = 10 / Math.log(10);
  /** The loudest block of late is brought to this, so that the phone's volume does not matter,
   *  as if it were never under FAINT; it is forgotten by FORGETS a second. All in dB. */
  private static final double LOUD = -12, FAINT = -75, FORGETS = 0.5;
  /** Where the sound has been this far under it for this many seconds, the volume has been turned
   *  down, and it is forgotten faster. */
  private static final double DROPPED = 9, DROPPED_SEC = 1, CATCHES = 6;

  /** How long a sample is held before it is given out, for its block's scale to be surer, and the
   *  least of a block that a step is taken from, in seconds. */
  private static final double WAIT = 0.006;
  private static final double LEAST = 0.005;
  /** How much of what spoke for a lead stays as another block comes, and how often the other leads are looked at once one is settled on: in every so many blocks. */
  private static final double KEEPS = 0.995;
  private static final int TURNS = 4;
  /** What it costs a lead to go without a reading. */
  private static final double UNREAD = 2;
  /** How many blocks in a row it has to fit best before it is taken, and before it is changed for; and how much having been right the last time counts for. */
  private static final int STANDS = 10, STANDS_LONGER = 40;
  private static final double KNOWN = 25;
  /** How much better than all others a lead has to fit to be taken, and to be changed for. And what each block of lead speaks against it at first: few phones are far behind. */
  private static final double SURE = 8, SURER = 12, FARTHER = 1;
  /** How far off the length of a gap is taken to be, in seconds, and how much evidence makes up for it. */
  private static final double GAP_OFF = 0.002, FAR = 8;
  /** How fast the gain goes over to what was worked out, in seconds, and the least dB that is taken to be off by. */
  private static final double EASE = 0.008, LEAST_JUMP = 1;
  /** What the rest of a block comes to, in dB, when only its beginning is there: so much of what the
   *  beginning has, so much of what blocks have on the whole, and the less the nearer the beginning
   *  came to the peak, which every block is scaled up to. And how far off that may be. Found by
   *  trying it on songs. */
  private static final double SO_FAR = 0.65, REST = -10.5, PEAKED = 0.5, REST_UNSURE = 1.5;
  /** The most blocks a reading may run ahead, and how many readings are kept. */
  private static final int AHEAD = 16, READS = 64;
  /** How far off the edges may be after a gap, in seconds. */
  private static final double NEAR = 0.014;
  /** The most one place can speak for itself as the edge, and what a block with no sample at its
   *  peak says against it. */
  private static final double MOST_EDGE = 30, MISSING = 40;

  int size, start = -1, ahead = -1;
  private double clear;
  private final Out out;
  private final double rate;
  private float[] held = new float[12000];
  /** Places in the stream: of held[0], one past the newest, the next to be given out, the next to be searched. */
  private long from, total, given, searched, broken = -1, peakAt = -1;
  private double[] edges, missing;
  private double edgeBlocks;
  /** How much every place of late speaks for being an edge, for finding how long a block is, and where that begins. */
  private static final double SEARCHED = 2.5;
  private final float[] found;
  private long foundFrom, turnedAt = Long.MIN_VALUE / 2;
  private final int[] aparts = new int[24];
  private int turns;
  // ---- the readings, by the stretch of the stream they were taken in, one block long each
  private double turnX, turnY, lastRead = Double.NaN;
  private long lastReadAt, reading = Long.MIN_VALUE;
  private double bestRead = Double.NaN, bestOff, readBefore = Double.NaN;
  private boolean same;
  /** One for every number of blocks the readings may run ahead by, and how well each foretells the wave. */
  private final Energies[] all = new Energies[AHEAD + 1];
  private final Energies now = new Energies();
  private final double[] readings = new double[READS];
  private final long[] readingAt = new long[READS];
  private double usual = Double.NaN, highest = Double.NaN;
  private final double[] fits = new double[AHEAD + 1];
  private double fitted;
  private int stood, stoodBest, round;
  /** The size and lead found the last time, or 0 and -1: where it begins from, though it can be talked out of it. */
  int knownSize;
  int knownAhead = -1;
  private boolean half;
  // ---- the block being given out, and the one before it
  private long block = Long.MIN_VALUE;
  private float[] before;
  private double scale = Double.NaN, scaleUnsure = NONE, scaleBefore, unsureBefore, powerBefore, gain = LOUD;
  private final double[] step = new double[2];
  private int stepFrom;
  private double loudest = Double.NaN, low;

  Levels(double rate, Out out) {
    this.rate = rate;
    this.out = out;
    for (int by = 0; by <= AHEAD; by++) all[by] = new Energies();
    found = new float[(int) (rate * SEARCHED)];
    sized((int) Math.round(rate * 0.04));
  }

  /** Begins from what was found the last time. */
  void begin(int blocks, int lead) {
    if (blocks < rate * 0.002 || blocks > rate * 0.15 || lead < 0 || lead > AHEAD) return;
    knownSize = blocks;
    knownAhead = lead;
    sized(blocks);
  }

  private void sized(int blocks) {
    size = blocks;
    edges = new double[size];
    missing = new double[size];
    edgeBlocks = 0;
    start = ahead = -1;
    turnX = turnY = 0;
    reading = block = Long.MIN_VALUE;
    before = null;
    bestRead = lastRead = Double.NaN;
    for (int by = 0; by <= AHEAD; by++) fits[by] = -FARTHER * by;
    if (size == knownSize && knownAhead >= 0) fits[knownAhead] = KNOWN;
    fitted = 0;
    stood = 0;
    for (Energies e : all) e.forget();
    Arrays.fill(readingAt, Long.MIN_VALUE);
  }

  /** The newest samples and the reading taken with them (NaN for none); `whole` is false where some were lost before them. */
  void take(double[] x, int count, double rms, boolean whole) {
    if (!whole) {
      broken = total + Math.max(0, count - 1);
      searched = total + count;
      peakAt = -1;
      Arrays.fill(edges, 0);
      Arrays.fill(missing, 0);
      edgeBlocks = 0;
      foundFrom = total + count;
      turns = 0;
    }
    room(count);
    for (int n = 0; n < count; n++) held[(int) (total - from) + n] = (float) x[n];
    total += count;
    if (!Double.isNaN(rms)) read(rms);
    search();
    give();
  }

  private void room(int count) {
    if (total - from + count <= held.length) return;
    long keep = Math.max(from, Math.min(Math.min(Math.min(given, searched) - ORDER, total - 2L * size), block == Long.MIN_VALUE ? given - size : block));
    int left = (int) (total - keep);
    float[] into = left + count > held.length ? new float[(left + count) * 2] : held;
    System.arraycopy(held, (int) (keep - from), into, 0, left);
    held = into;
    from = keep;
  }

  private float[] part(long s, int count) { return Arrays.copyOfRange(held, (int) (s - from), (int) (s - from) + count); }

  // ---- the readings

  /** It changes once in every block, always at about the same place in the block's length. */
  private void read(double rms) {
    if (!Double.isNaN(lastRead) && rms != lastRead) turned((total + lastReadAt) / 2);
    if (!Double.isNaN(lastRead) && rms != lastRead && total - lastReadAt < size) {
      double turn = 2 * Math.PI * Math.floorMod((total + lastReadAt) / 2, (long) size) / size;
      turnX = turnX * 0.96 + Math.cos(turn);
      turnY = turnY * 0.96 + Math.sin(turn);
    }
    lastRead = rms;
    lastReadAt = total;
    if (Math.hypot(turnX, turnY) < 4) return;
    long now = stretchOf(total);
    if (now < reading) return;
    if (now != reading) {
      if (reading != Long.MIN_VALUE) {
        // The same once more may be a reading not yet taken anew, the mixer being late. Time and again, it is so.
        boolean stale = bestRead == readBefore && !same && bestRead > -96;
        same = bestRead == readBefore;
        if (!Double.isNaN(bestRead)) readBefore = bestRead;
        both(reading, stale ? Double.NaN : mean(bestRead));
        for (long n = Math.max(reading + 1, now - READS); n < now; n++) both(n, Double.NaN);
      }
      reading = now;
      bestRead = Double.NaN;
      bestOff = 2;
    }
    double off = Math.abs(Math.floorMod(total - turn(), (long) size) / (double) size - 0.5);
    if (off < bestOff) { bestOff = off; bestRead = rms; }
  }
  private void both(long n, double mean) {
    int at = (int) Math.floorMod(n, (long) READS);
    readings[at] = Double.isNaN(mean) ? mean : DB * Math.log(Math.max(mean, 1e-12));
    readingAt[at] = n;
    if (!Double.isNaN(mean)) {
      usual = readings[at];
      highest = Double.isNaN(highest) ? usual : Math.max(usual, highest - FORGETS * size / rate);
    }
  }
  /** The reading of that number, in dB, or NaN. */
  private double readingOf(long n) { int at = (int) Math.floorMod(n, (long) READS); return readingAt[at] == n ? readings[at] : Double.NaN; }
  /** The reading changed at `place`. How far apart that happens tells how long a block is, near enough to look for the very length. */
  private void turned(long place) {
    int apart = (int) (place - turnedAt);
    turnedAt = place;
    if (apart <= 0 || apart > rate * 0.15) { turns = 0; return; }
    aparts[turns++] = apart;
    if (turns < aparts.length) return;
    turns = 0;
    int[] s = aparts.clone();
    Arrays.sort(s);
    // One may have gone unseen between two readings, and then counts for two.
    double usual = s[s.length / 2], blocks = 0, sum = 0;
    for (int v : s) {
      blocks += Math.max(1, Math.round(v / usual));
      sum += v;
    }
    double length = sum / blocks;
    if (Math.abs(length - size) < 0.08 * size && start >= 0 && clear > 1.1) return;
    resize(length);
  }

  /** Lays the evidence for edges out in every length near `about`, and takes the one where it falls in one place. */
  private void resize(double about) {
    int most = (int) Math.min(searched - foundFrom, found.length), best = 0;
    if (most < 20 * about) return;
    double top = 0, next = 0;
    for (int length = (int) (about * 0.96); length <= about * 1.04; length++) {
      double high = folded(length, most);
      if (high > top) { if (Math.abs(length - best) > 1) next = top; top = high; best = length; }
      else if (high > next && Math.abs(length - best) > 1) next = high;
    }
    if (start >= 0 && Math.abs(best - size) > 1) next = Math.max(next, 1.2 * folded(size, most));
    if (best == size || top < 1.25 * next) return;
    long at = searched;
    sized(best);
    searched = at;
  }

  /** How far the best place for an edge stands out, in the last `most` samples laid over one another by `length`. */
  private double folded(int length, int most) {
    float[] sum = new float[length];
    double usual = 0, high = 0;
    for (long p = searched - most; p < searched; p++) {
      float v = found[(int) Math.floorMod(p, (long) found.length)];
      sum[(int) Math.floorMod(p, (long) length)] += v;
      usual += v / length;
    }
    for (float v : sum) high = Math.max(high, v);
    return high - usual;
  }

  private static double mean(double rms) { return Double.isNaN(rms) ? rms : rms <= -96 ? 0 : Math.exp(rms / DB); }
  private long turn() { return Math.round(Math.atan2(turnY, turnX) / (2 * Math.PI) * size); }
  private long stretchOf(long place) { return Math.floorDiv(place - turn(), (long) size); }
  /** The reading that took in the block from `s`, if it runs `by` blocks ahead. */
  private long readingOf(long s, int by) {
    // Where a block starts just where the reading changes, the two would be told apart by chance:
    // it is then gone by the middle of the block, and that is stuck to.
    double lean = Math.floorMod(s - turn(), (long) size) / (double) size;
    if (half ? lean > 0.35 && lean < 0.65 : lean < 0.12 || lean > 0.88) {
      long was = stretchOf(half ? s + size / 2 : s);
      half = !half;
      moved((int) (stretchOf(half ? s + size / 2 : s) - was));
    }
    return stretchOf(half ? s + size / 2 : s) + 1 - by;
  }

  /** The blocks are numbered otherwise by `d`, so what was found for one lead is now another's. */
  private void moved(int d) {
    if (d == 0) return;
    Energies[] e = all.clone();
    double[] f = fits.clone();
    double low = f[0];
    for (double v : f) low = Math.min(low, v);
    for (int by = 0; by <= AHEAD; by++) {
      int old = Math.floorMod(by - d, AHEAD + 1);
      all[by] = e[old];
      boolean same = by - d >= 0 && by - d <= AHEAD;
      fits[by] = same ? f[old] : low;
      if (!same) all[by].forget();
    }
    if (ahead >= 0) ahead = Math.max(0, Math.min(AHEAD, ahead + d));
  }

  // ---- where the blocks start

  private void search() {
    while (searched + size + ORDER <= total) {
      int s = (int) (searched - from);
      if (s >= ORDER) {
        for (int n = 0; n < size; n++) {
          edges[n] *= 0.985;
          missing[n] *= 0.985;
        }
        edgeBlocks = edgeBlocks * 0.985 + 1;
        evidence(s);
        peaks();
        settle();
      }
      searched += size;
    }
  }

  /** At every place, how much better the wave is foretold across it if it may change its scale there. */
  private void evidence(int s) {
    for (int n = 0; n < size; n++) found[(int) Math.floorMod(searched + n, (long) found.length)] = 0;
    double[] a = predictor(held, s, size, 1), off = new double[size + ORDER];
    double usual = 1e-9;
    for (int n = 0; n < off.length; n++) {
      off[n] = left(a, held, s + n, 1);
      usual += Math.abs(off[n]) / off.length;
    }
    usual *= 1.25 * usual * 1.25;
    for (int n = 0; n < size; n++) {
      double uv = 0, vv = 1e-12, uu = 0, ee = 0;
      for (int m = 0; m < ORDER; m++) {
        double u = 0;
        for (int j = m + 1; j <= ORDER; j++) u += a[j] * held[s + n + m - j];
        double e = off[n + m], v = e - u;
        uv += u * v;
        vv += v * v;
        uu += u * u;
        ee += e * e;
      }
      if (uv >= 0) continue;
      double better = (ee - (uu - uv * uv / vv)) / usual;
      edges[(int) Math.floorMod(searched + n, (long) size)] += Math.min(better, MOST_EDGE);
      found[(int) Math.floorMod(searched + n, (long) found.length)] = (float) Math.min(better, MOST_EDGE);
    }
  }

  /** Every block has a sample at its peak, 127 of the 128 steps, so none lies wholly between two that are further apart. */
  private void peaks() {
    for (long p = searched; p < searched + size; p++) {
      if (Math.abs(held[(int) (p - from)]) < 126.5 / 128) continue;
      if (peakAt >= 0 && p - peakAt > size && p - peakAt < 2L * size) for (long n = peakAt + 1; n <= p - size; n++) missing[(int) Math.floorMod(n, (long) size)]++;
      peakAt = p;
    }
  }

  /** What speaks against an edge that is `by` samples from where it was before a gap. */
  private double far(int by) { double away = by / (GAP_OFF * rate); return FAR * away * away; }

  private double edge(int n) { return edges[n] - MISSING * missing[n]; }

  /** After a gap the time that went by is known to some milliseconds only, so the edges are looked for near where they were first. */
  private void settle() {
    boolean near = start >= 0 && edgeBlocks < 8;
    int best = near ? start : 0, reach = near ? (int) (NEAR * rate) : size / 2;
    int from = best;
    double top = edge(best);
    for (int n = from - reach; n <= from + reach; n++) {
      double here = edge(Math.floorMod(n, size)) - (near ? far(n - from) : 0);
      if (here > top) { top = here; best = Math.floorMod(n, size); }
    }
    double next = -1e9, usual = 0;
    for (int n = 0; n < size; n++) {
      usual += edges[n] / size;
      int apart = Math.abs(n - best);
      if (apart > 30 && apart < size - 30 && (!near || Math.abs(n - start) <= reach)) next = Math.max(next, edge(n) - (near ? far(n - from) : 0));
    }
    clear = (edge(best) - usual) / Math.max(next - usual, 1);
    if (best == start) return;
    int moved = start < 0 ? size : Math.abs(Math.floorMod(best - start + size / 2, size) - size / 2);
    // A sample or two off spoils the step, so it is followed to the very place.
    if (moved <= 4 && !near) { start = best; block = Long.MIN_VALUE; before = null; return; }
    if (edgeBlocks < (near ? 1.5 : 5) || clear < (near ? 1.3 : edgeBlocks < 12 ? 1.5 : 1.15)) return;
    if (start >= 0 && !near && edge(best) - usual < 1.2 * (edge(start) - usual)) return;
    if (near) {
      // The readings' place in the block moved by as much.
      double by = 2 * Math.PI * (best - start) / size, x = turnX;
      turnX = x * Math.cos(by) - turnY * Math.sin(by);
      turnY = x * Math.sin(by) + turnY * Math.cos(by);
    }
    start = best;
    block = Long.MIN_VALUE;
    before = null;
  }

  // ---- giving out

  private void give() {
    long until = total - Math.round(WAIT * rate);
    if (start < 0) { glide(until, gain); return; }
    while (given < until) {
      long s = Math.floorDiv(given - start, (long) size) * size + start;
      if (s != block) enter(s);
      long seen = Math.min(total, s + size), to = Math.min(until, s + size);
      weigh((int) (seen - s));
      double want = scale + LOUD - loudest;
      if (given == s) {
        // What keeps the wave unbroken, and only then over to what the readings say: a jump, however
        // small, is a click, which is in every band at once.
        double on = gain + step[0], p = 1 / (step[1] * step[1]), w = 1 / (Math.max(scaleUnsure, LEAST_JUMP) * Math.max(scaleUnsure, LEAST_JUMP));
        gain = Double.isNaN(on) ? want : (on * p + want * w) / (p + w);
      }
      glide(to, gain + (want - gain) * (1 - Math.exp(-(to - given) / (EASE * rate))));
      if (to == s + size) leave(s);
    }
  }

  private void enter(long s) {
    block = s;
    stepFrom = 0;
    step[0] = 0;
    step[1] = NONE;
    if (Double.isNaN(scale)) { scale = 0; scaleUnsure = NONE; }
    scaleBefore = scale;
    unsureBefore = Math.min(scaleUnsure, 3);
  }

  /** The scale of the block under way, as sure as can be with `seen` samples of it. */
  private void weigh(int seen) {
    float[] x = part(block, seen);
    double sum = 0, peak = 0;
    for (float v : x) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    boolean torn = broken >= block - size && broken < block + size;
    if (before != null && !torn && sum > 1e-4 && seen >= LEAST * rate && (stepFrom == 0 || stepFrom < FIT && seen >= FIT)) {
      step(before, x, step);
      stepFrom = seen;
    }
    double rest = 1 - seen / (double) size, guess = Math.hypot(REST_UNSURE * Math.sqrt(rest), 0.1);
    if (sum > 1e-4) {
      double part = DB * Math.log(sum / seen), still = SO_FAR * part + (1 - SO_FAR) * REST - PEAKED * 2 * DB * Math.log(Math.max(peak, 0.01));
      double power = DB * Math.log((1 - rest) * Math.exp(part / DB) + rest * Math.exp(still / DB));
      boolean told = before != null && step[1] < 0.9 * NONE;
      if (ahead >= 0 && all[ahead].known()) {
        // As it would be were the block over, and the reading with it. What that is out by is the
        // scale's fault only as far as the rest of the block cannot be to blame.
        now.copy(all[ahead]);
        now.next(told ? step[0] + power - powerBefore : Double.NaN, Math.hypot(step[1], guess / Energies.MORE), readingOf(readingOf(block, ahead)));
        double was = now.newest(), doubt = Math.hypot(all[ahead].unsure(), told ? Math.hypot(Math.hypot(step[1] * Energies.MORE, guess), Energies.LEAST) : Energies.ANY);
        now.solve(2);
        double mine = told ? 1 - Math.min(1, guess * guess / (doubt * doubt)) : doubt * doubt / (doubt * doubt + guess * guess);
        scale = was + (now.newest() - was) * mine - power;
        scaleUnsure = Math.hypot(now.unsure(), told ? 0 : guess);
      } else if (!Double.isNaN(usual)) {
        // Until it is known which reading goes with which block, what they come to on the whole holds it in place.
        double sure = Math.hypot(step[1], unsureBefore), p = 1 / (sure * sure + 1e-3), w = 0.02;
        scale = ((scaleBefore + step[0]) * p + (usual - power) * w) / (p + w);
        scaleUnsure = Math.sqrt(1 / (p + w));
      }
    }
    double loud = sum > 1e-4 ? scale + DB * Math.log(Math.max(sum / seen, 1e-9)) : FAINT;
    if (Double.isNaN(loudest)) loudest = Math.max(loud, FAINT);
  }

  /** The block from `s` has gone by whole. */
  private void leave(long s) {
    float[] x = part(s, size);
    double sum = 0;
    for (float v : x) sum += v * v;
    round++;
    boolean still = sum < 1e-6, torn = broken >= s && broken < s + size, told = before != null && !still && !torn && step[1] < 0.9 * NONE;
    double power = DB * Math.log(Math.max(sum / size, 1e-9));
    for (int by = 0; by <= AHEAD; by++) {
      double read = readingOf(readingOf(s, by));
      if (still) all[by].silent(read);
      else all[by].next(told ? step[0] + power - powerBefore : Double.NaN, step[1], read);
      // A silence goes with any lead as well as with any other.
      if (still || !all[by].known()) continue;
      fits[by] = fits[by] * KEEPS - (Double.isNaN(read) ? UNREAD : 0);
      // Once one is settled on, the others are looked at by turns.
      int every = ahead < 0 || by == ahead ? 1 : TURNS;
      if (Math.floorMod(round + by, every) != 0) continue;
      // Every block is in this many solutions, and is to count but once.
      fits[by] -= every * all[by].solve(by == ahead ? 4 : 2) / Energies.HELD;
    }
    if (!torn && !still) run();
    if (ahead >= 0 && !still && !torn && all[ahead].known()) {
      scale = all[ahead].newest() - power;
      scaleUnsure = all[ahead].unsure();
    }
    double loud = still || torn ? FAINT : scale + power, span = size / rate;
    loudest = Math.max(Math.max(loud, loudest - (low > DROPPED_SEC ? CATCHES : FORGETS) * span), FAINT);
    if (!Double.isNaN(highest)) loudest = Math.min(loudest, highest + Energies.MOST);
    low = still || loud > loudest - DROPPED ? 0 : low + span;
    before = torn || still ? null : x;
    powerBefore = power;
  }

  /** How many blocks the readings run ahead: as many as foretell the wave best. */
  private void run() {
    if (all[AHEAD].known()) fitted = fitted * KEEPS + 1;
    int best = 0;
    for (int by = 1; by <= AHEAD; by++) if (fits[by] > fits[best]) best = by;
    double next = -1e9;
    for (int by = 0; by <= AHEAD; by++) if (by != best) next = Math.max(next, fits[by]);
    stood = best == stoodBest ? stood + 1 : 0;
    stoodBest = best;
    if (stood < (ahead < 0 ? STANDS : STANDS_LONGER)) return;
    if (best != ahead && fitted > 8 && fits[best] - (ahead < 0 ? next : fits[ahead]) > (ahead < 0 ? SURE : SURER)) ahead = best;
  }

  /** Gives out what comes before `until`, going over to the gain `to`, in dB, on the way. */
  private void glide(long until, double to) {
    int count = (int) (until - given);
    if (count <= 0) return;
    double[] x = new double[count];
    double at = Math.exp(gain / DB / 2), more = (Math.exp(to / DB / 2) - at) / count;
    for (int n = 0; n < count; n++) x[n] = held[(int) (given - from) + n] * (at += more);
    gain = to;
    given = until;
    out.take(x, count);
  }

  // ---- the step where two blocks meet

  /** Coefficients that foretell a sample from the ORDER before it, going forwards or backwards. */
  private static double[] predictor(float[] x, int at, int count, int way) {
    double[] r = new double[ORDER + 1], a = new double[ORDER + 1], b = new double[ORDER + 1];
    for (int l = 0; l <= ORDER; l++) {
      double sum = 0;
      for (int n = l; n < count; n++) sum += x[at + n] * x[at + n - l];
      r[l] = sum;
    }
    r[0] = r[0] * (1 + 1e-6) + count * NOISE;
    double e = r[0];
    a[0] = 1;
    for (int i = 1; i <= ORDER; i++) {
      double q = r[i];
      for (int j = 1; j < i; j++) q += a[j] * r[i - j];
      double k = -q / e;
      System.arraycopy(a, 0, b, 0, i);
      for (int j = 1; j < i; j++) a[j] = b[j] + k * b[i - j];
      a[i] = k;
      e *= 1 - k * k;
    }
    return a;
  }

  private static double left(double[] a, float[] x, int n, int way) {
    double v = 0;
    for (int j = 0; j <= ORDER; j++) v += a[j] * x[n - way * j];
    return v;
  }

  /** The dB that carry `x` on into `y` across their edge, and how unsure that is, into `into`. */
  private static void onward(float[] x, float[] y, double[] a, int reach, int way, double[] into) {
    double uv = 0, vv = 0, uu = 0;
    int size = y.length;
    for (int n = 0; n < reach; n++) {
      double u = 0, v = 0;
      for (int j = 0; j <= ORDER; j++) {
        int at = n - j;
        if (at >= 0) v += a[j] * y[way > 0 ? at : size - 1 - at];
        else u += a[j] * x[way > 0 ? x.length + at : -1 - at];
      }
      uv += u * v;
      vv += v * v;
      uu += u * u;
    }
    into[0] = 0;
    into[1] = NONE;
    if (!(vv > 0) || uv >= 0) return;
    double s = -uv / vv, over = Math.max(uu + 2 * s * uv + s * s * vv, 0) / (reach - 1);
    into[0] = 2 * DB * Math.log(s);
    into[1] = Math.min(NONE, 2 * DB * Math.sqrt(over / vv) / s);
  }

  /** How much louder `y` was scaled down than `x` before it, in dB, and how unsure that is. `y` may be only the beginning of its block. */
  private static void step(float[] x, float[] y, double[] into) {
    int fit = Math.min(FIT, y.length);
    double[] a = predictor(x, Math.max(0, x.length - FIT), Math.min(FIT, x.length), 1), c = predictor(y, 0, fit, -1), there = new double[2], back = new double[2];
    double db = 0, sure = NONE + 1;
    for (int reach : REACHES) {
      onward(x, y, a, reach, 1, there);
      onward(y, x, c, reach, -1, back);
      double p = 1 / (there[1] * there[1] + 0.01), q = 1 / (back[1] * back[1] + 0.01);
      double apart = Math.abs(there[0] + back[0]) * Math.min(p, q) / Math.max(p, q) / 2, now = Math.sqrt(1 / (p + q) + apart * apart);
      if (now < sure) {
        sure = now;
        db = (there[0] * p - back[0] * q) / (p + q);
      }
    }
    // Noise cannot be foretold, but it goes on about as strong as it was: what the prediction
    // leaves over on one side against the other.
    double before = 1e-9, after = 1e-9;
    for (int n = 0; n < HISS; n++) {
      double u = left(a, x, x.length - HISS + n, 1), v = left(a, y, ORDER + 1 + n, 1);
      before += u * u / HISS;
      after += v * v / HISS;
    }
    double hiss = HISS_SURE * (1 + 6e-5 / Math.min(before, after)), p = 1 / (sure * sure), w = 1 / (hiss * hiss);
    into[0] = (db * p + DB * Math.log(before / after) * w) / (p + w);
    into[1] = Math.hypot(Math.sqrt(1 / (p + w)), LEAST_SURE);
  }
}
