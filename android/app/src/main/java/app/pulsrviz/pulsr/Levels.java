package app.pulsrviz.pulsr;

/** Puts the loud and the quiet back into the joined stream, live. No Android in here.
 *
 *  Normalised, every block of BLOCK samples (one round of the phone's mixer) comes scaled up to
 *  its own peak. How much is found from two things. The wave is unbroken, so the step where two
 *  blocks meet gives the ratio of their scales: good for quiet blocks. And the Visualizer's
 *  loudness reading is the mean energy of the last WINDOW blocks as they really were, so with the
 *  others known it gives the newest: good for loud ones. The last SPAN blocks are solved together,
 *  over again as each one comes, every step and every reading an equation weighed by how sure it is.
 *
 *  Found on the way: where the blocks start (the steps fall at one place in every BLOCK), and how
 *  far the reading runs ahead of the wave, which goes with the output's delay. */
final class Levels {
  interface Out { void take(double[] x, int count); }

  static final int BLOCK = 1920, WINDOW = 25, SPAN = 60;
  private static final int ORDER = 24, FIT = 960, HISS = 160, LEAD_STEP = 480, LEADS = 30, READS = 1024, NEAR = 250;
  private static final int[] REACHES = {8, 24};
  private static final double NOISE = 5e-6, LEAST_SURE = 0.15, READ_SURE = 0.02, HISS_SURE = 2, ODD = 3, NONE = 40;
  /** How well a new lead must fit before the one in use is given up for it. */
  private static final double LEAD_LEAST = 0.25;
  private static final double DB = 10 / Math.log(10);
  /** The loudest block of late is brought to this, so that the phone's volume does not matter,
   *  as if it were never under FAINT; it is forgotten by FORGETS a second. All in dB. */
  private static final double LOUD = -12, FAINT = -75, FORGETS = 0.5;
  /** Where the sound has been this far under it for this many seconds, the volume has been turned
   *  down, and it is forgotten faster. */
  private static final double DROPPED = 9, DROPPED_SEC = 1, CATCHES = 6;

  private static final class Block {
    double q, rms, step, sure, g, chain;
    long end;
    boolean still;
    /** Its energy as it really was. Silence is nothing however it is scaled, or the sums could be
     *  made up by scaling it up without end. */
    double energy() { return still ? 0 : Math.exp((g + q) / DB); }
  }

  int start = -1, lead = 5280;
  double clear, leadFit;
  private final Out out;
  private final double rate;
  private float[] held = new float[BLOCK * 6];
  /** Places in the stream: of held[0], one past the newest, the next to be given out, the next to be searched. */
  private long from, total, given, searched;
  private final double[] steps = new double[BLOCK];
  private int stepBlocks;
  private final long[] readAt = new long[READS];
  private final double[] readRms = new double[READS];
  private int reads;
  private final java.util.ArrayList<Block> list = new java.util.ArrayList<>();
  private float[] last;
  private long broken = -1;
  private final double[] leadScore = new double[LEADS];
  private double loudest = Double.NaN, gain = 1, low;

  Levels(double rate, Out out) { this.rate = rate; this.out = out; }

  /** The newest samples and the reading taken with them; `whole` is false where some were lost before them. */
  void take(double[] x, int count, double rms, boolean whole) {
    if (!whole) {
      broken = total;
      java.util.Arrays.fill(steps, 0);
      stepBlocks = 0;
      searched = total;
    }
    if (total - from + count > held.length) {
      long keep = Math.max(from, Math.min(Math.min(given, searched) - ORDER, total - BLOCK));
      int left = (int) (total - keep);
      float[] into = left + count > held.length ? new float[(left + count) * 2] : held;
      System.arraycopy(held, (int) (keep - from), into, 0, left);
      held = into;
      from = keep;
    }
    for (int n = 0; n < count; n++) held[(int) (total - from) + n] = (float) x[n];
    total += count;
    readAt[reads % READS] = total;
    readRms[reads++ % READS] = rms;
    search();
    if (start < 0) {
      give(total, gain);
      return;
    }
    for (long s = Math.floorMod(start - given, (long) BLOCK) + given; s + BLOCK <= total; s += BLOCK) {
      give(s, gain);
      one(s);
      give(s + BLOCK, gain);
    }
  }

  private void give(long until, double by) {
    int count = (int) (until - given);
    if (count <= 0) return;
    double[] x = new double[count];
    for (int n = 0; n < count; n++) x[n] = held[(int) (given - from) + n] * by;
    given = until;
    out.take(x, count);
  }

  // ---- where the blocks start

  private void search() {
    while (searched + BLOCK <= total) {
      int s = (int) (searched - from);
      if (s >= ORDER) {
        double[] a = predictor(held, s, BLOCK, 1);
        double usual = 1e-6;
        double[] off = new double[BLOCK];
        for (int n = 0; n < BLOCK; n++) usual += (off[n] = Math.abs(left(a, held, s + n, 1))) / BLOCK;
        for (int n = 0; n < BLOCK; n++) {
          int at = (int) Math.floorMod(searched + n, (long) BLOCK);
          steps[at] = steps[at] * 0.97 + Math.min(off[n] / usual, 12);
        }
        stepBlocks++;
        settle();
      }
      searched += BLOCK;
    }
  }

  /** After a gap the time that went by is only known to a millisecond or two, so the blocks start
   *  a little off where they did, and are looked for there first. */
  private void near() {
    int best = start;
    double usual = 0;
    for (double v : steps) usual += v / BLOCK;
    for (int n = start - NEAR; n <= start + NEAR; n++) if (steps[Math.floorMod(n, BLOCK)] > steps[Math.floorMod(best, BLOCK)]) best = n;
    best = Math.floorMod(best, BLOCK);
    if (best == start || steps[best] < stepBlocks * 0.9 * 5 || steps[best] < 1.6 * steps[start]) return;
    start = best;
    last = null;
  }

  private void settle() {
    if (start >= 0 && stepBlocks >= 2 && stepBlocks < 8) near();
    int best = 0;
    for (int n = 1; n < BLOCK; n++) if (steps[n] > steps[best]) best = n;
    double next = 1e-9;
    for (int n = 0; n < BLOCK; n++) {
      int apart = Math.abs(n - best);
      if (apart > 40 && apart < BLOCK - 40) next = Math.max(next, steps[n]);
    }
    clear = steps[best] / next;
    if (best == start || stepBlocks < 8 || clear < (start < 0 ? 1.15 : 1.35)) return;
    start = best;
    list.clear();
    last = null;
  }

  // ---- one block

  private double readingAt(long place) {
    int lo = Math.max(0, reads - READS + 1), hi = reads - 1;
    while (lo < hi) {
      int m = (lo + hi) >>> 1;
      if (readAt[m % READS] < place) lo = m + 1; else hi = m;
    }
    // None was taken near there: the one after says nothing of it.
    if (readAt[lo % READS] - place > BLOCK / 2) return Double.NaN;
    return readRms[lo % READS];
  }

  private void one(long s) {
    float[] x = java.util.Arrays.copyOfRange(held, (int) (s - from), (int) (s - from) + BLOCK);
    double sum = 0;
    for (float v : x) sum += v * v;
    Block b = new Block();
    b.end = s + BLOCK;
    b.still = sum < 1e-6;
    b.q = DB * Math.log(Math.max(sum / BLOCK, 1e-9));
    b.rms = readingAt(b.end - lead + BLOCK / 2);
    b.sure = NONE;
    boolean torn = broken >= 0 && broken > s - BLOCK && broken < s + BLOCK;
    Block was = list.isEmpty() ? null : list.get(list.size() - 1);
    if (last != null && !torn && !b.still && !was.still) step(last, x, b);
    b.sure = Math.hypot(b.sure, LEAST_SURE);
    Block p = list.isEmpty() ? null : list.get(list.size() - 1);
    b.chain = p == null ? 0 : p.chain * 0.97 + b.step;
    boolean read = !Double.isNaN(b.rms);
    b.g = p != null ? p.g + b.step : (read ? b.rms : FAINT) - b.q;
    if (read && list.size() >= WINDOW - 1) {
      double others = 0;
      for (int j = list.size() - WINDOW + 1; j < list.size(); j++) others += list.get(j).energy();
      double d = WINDOW * Math.exp(b.rms / DB) - others;
      // From far below, the sum hardly feels a new block and would never pull it up.
      if (d > 0.02 * others) b.g = DB * Math.log(d) - b.q;
    }
    list.add(b);
    if (list.size() > SPAN) list.remove(0);
    last = x;
    solve();
    follow();
    double loud = b.still ? FAINT : b.g + b.q;
    loudest = Double.isNaN(loudest) ? Math.max(loud, FAINT) : Math.max(Math.max(loud, loudest - (low > DROPPED_SEC ? CATCHES : FORGETS) * BLOCK / rate), FAINT);
    low = b.still || loud > loudest - DROPPED ? 0 : low + BLOCK / rate;
    gain = Math.exp((b.g + LOUD - loudest) / DB / 2);
  }

  private void solve() {
    int n = list.size();
    double[][] a = new double[n][n];
    double[] y = new double[n], e = new double[WINDOW];
    for (int round = 0; round < 8; round++) {
      for (int k = 0; k < n; k++) {
        java.util.Arrays.fill(a[k], 0);
        a[k][k] = 1e-4;
        y[k] = 0;
      }
      for (int k = 1; k < n; k++) {
        Block p = list.get(k);
        double r = p.g - list.get(k - 1).g - p.step, odd = r / (ODD * p.sure), w = 1 / (p.sure * p.sure) / (1 + odd * odd);
        a[k][k] += w;
        a[k - 1][k - 1] += w;
        a[k][k - 1] -= w;
        a[k - 1][k] -= w;
        y[k] -= w * r;
        y[k - 1] += w * r;
      }
      boolean full = n >= WINDOW;
      double tol = full ? READ_SURE : 3;
      for (int k = full ? WINDOW - 1 : n - 1; k < n; k++) {
        if (Double.isNaN(list.get(k).rms)) continue;
        int lo = Math.max(0, k - WINDOW + 1), many = k - lo + 1;
        double sum = 0;
        for (int j = 0; j < many; j++) sum += e[j] = list.get(lo + j).energy();
        if (sum < 1e-12) continue;
        double r = DB * Math.log(sum / many) - list.get(k).rms, w = 1 / (tol * tol);
        for (int i = 0; i < many; i++) {
          double ji = e[i] / sum * w;
          y[lo + i] -= ji * r;
          for (int j = 0; j < many; j++) a[lo + i][lo + j] += ji * e[j] / sum;
        }
      }
      for (int i = 0; i < n; i++) for (int j = 0; j <= i; j++) {
        double v = a[i][j];
        for (int k = 0; k < j; k++) v -= a[i][k] * a[j][k];
        a[i][j] = i == j ? Math.sqrt(Math.max(v, 1e-12)) : v / a[j][j];
      }
      for (int i = 0; i < n; i++) {
        for (int k = 0; k < i; k++) y[i] -= a[i][k] * y[k];
        y[i] /= a[i][i];
      }
      double most = 0;
      for (int i = n - 1; i >= 0; i--) {
        for (int k = i + 1; k < n; k++) y[i] -= a[k][i] * y[k];
        y[i] /= a[i][i];
      }
      for (int i = 0; i < n; i++) {
        double m = Math.max(-8, Math.min(8, y[i]));
        list.get(i).g += m;
        most = Math.max(most, Math.abs(m));
      }
      if (most < 0.02) break;
    }
  }

  // ---- how far ahead the reading runs

  /** What a new block adds to the reading and the one that drops out takes away, as the steps alone
   *  have it, laid against how the reading really moved, for every lead there could be. */
  private void follow() {
    int n = list.size();
    if (n < WINDOW + 12) return;
    int many = n - WINDOW;
    double[] want = new double[many];
    for (int i = 0; i < many; i++) want[i] = root(Math.exp((list.get(i + WINDOW).chain + list.get(i + WINDOW).q) / DB) - Math.exp((list.get(i).chain + list.get(i).q) / DB));
    int best = 0;
    for (int l = 0; l < LEADS; l++) {
      double[] was = new double[many];
      long off = -(l + 2L) * LEAD_STEP + BLOCK / 2;
      for (int i = 0; i < many; i++) was[i] = root(Math.exp(readingAt(list.get(i + WINDOW).end + off) / DB) - Math.exp(readingAt(list.get(i + WINDOW).end - BLOCK + off) / DB));
      leadScore[l] = leadScore[l] * 0.98 + 0.02 * alike(want, was);
      if (leadScore[l] > leadScore[best]) best = l;
    }
    leadFit = leadScore[best];
    int now = (best + 2) * LEAD_STEP;
    int at = lead / LEAD_STEP - 2;
    if (Math.abs(now - lead) <= LEAD_STEP || leadScore[best] < LEAD_LEAST || leadScore[best] < 1.4 * leadScore[at] + 0.08) return;
    lead = now;
    for (Block b : list) b.rms = readingAt(b.end - lead + BLOCK / 2);
  }

  private static double root(double v) { return Math.signum(v) * Math.sqrt(Math.abs(v)); }

  private static double alike(double[] a, double[] b) {
    double ab = 0, aa = 1e-30, bb = 1e-30;
    for (int i = 0; i < a.length; i++) {
      if (Double.isNaN(b[i])) continue;
      ab += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
    }
    return ab / Math.sqrt(aa * bb);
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
    int size = x.length;
    for (int n = 0; n < reach; n++) {
      double u = 0, v = 0;
      for (int j = 0; j <= ORDER; j++) {
        int at = n - j;
        if (at >= 0) v += a[j] * y[way > 0 ? at : size - 1 - at];
        else u += a[j] * x[way > 0 ? size + at : -1 - at];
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

  private static void step(float[] x, float[] y, Block b) {
    double[] a = predictor(x, BLOCK - FIT, FIT, 1), c = predictor(y, 0, FIT, -1), there = new double[2], back = new double[2];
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
      double u = left(a, x, BLOCK - HISS + n, 1), v = left(a, y, ORDER + 1 + n, 1);
      before += u * u / HISS;
      after += v * v / HISS;
    }
    double hiss = HISS_SURE * (1 + 6e-5 / Math.min(before, after)), p = 1 / (sure * sure), w = 1 / (hiss * hiss);
    b.step = (db * p + DB * Math.log(before / after) * w) / (p + w);
    b.sure = Math.sqrt(1 / (p + w));
  }
}
