package app.pulsrviz.pulsr;

/** Joins overlapping snapshots of the phone's sound, 8 bits a sample, up into one stream. No Android in here. */
final class Joined {
  private static final int LEAST_OVERLAP = 40, SHORT = 96;
  /** The most two overlapping stretches may differ, in steps of the 8 bits, on average, and where
   *  they are fewer than SHORT samples. */
  private static final double ALIKE = 1.1, SHORT_ALIKE = 0.5;

  int joins, breaks;
  private final Levels levels;
  private final int rate;
  private byte[] before;
  private long last;
  /** Where the stream stands by the clock, as against by what was joined: the mixer comes early and
   *  late by turns, so after a gap its usual place is a better guide than the last snapshot. In samples. */
  private double ahead, settled;
  private long total, began;
  /** How much one snapshot counts for in that. */
  private static final double EASE = 0.02;

  Joined(double sampleRate, Levels.Out out) {
    levels = new Levels(sampleRate, out);
    rate = (int) Math.round(sampleRate);
  }

  /** Begins from the length of a block, in samples, and the blocks the reading runs ahead by that were found the last time. */
  void begin(int size, int ahead) { levels.begin(size, ahead); }
  int size() { return levels.size; }
  /** -1 until it is found. */
  int ahead() { return levels.ahead; }

  /** A fresh snapshot, taken at `at` nanoseconds, with the loudness reading (dB) of that moment. */
  void take(long at, byte[] now, double rms) {
    // The phone sometimes steps back and comes up to the newest again: nothing fresh, and nothing lost either.
    if (before != null && java.util.Arrays.equals(before, now)) return;
    int fresh = before == null ? now.length : moved(before, now);
    // The phone sometimes steps back where it reads from, and shows a moment already heard: that one
    // is passed over, and the next that goes further joins on to the newest.
    if (before != null && fresh == 0 && moved(now, before) > 0) return;
    // Out of a silence a snapshot fits the one before almost anywhere, so the clock has the last
    // word: more time than one snapshot holds cannot have gone by between two that overlap.
    if (before == null) began = at;
    double clock = (at - began) * 1e-9 * rate;
    int gone = before == null ? now.length : (int) Math.max(1, Math.min(rate * 5, (at - last) * 1e-9 * rate));
    boolean whole = fresh > 0 && gone < now.length + 400;
    int lost = 0;
    if (whole) joins++;
    else {
      breaks++;
      if (settled > 0.5) gone = (int) Math.max(1, Math.min(rate * 5, clock + ahead / settled - total));
      // Where they do not overlap, at least the whole of one has gone by, whatever the clock says:
      // the phone moves on where it reads from by jumps.
      gone = Math.max(gone, now.length - LEAST_OVERLAP);
      fresh = Math.min(now.length, gone);
      lost = gone - fresh;
    }
    double[] x = new double[lost + fresh];
    for (int n = 0; n < fresh; n++) x[lost + n] = ((now[now.length - fresh + n] & 0xff) - 128) / 128.0;
    total += x.length;
    // Not by the step a gap takes, as that is only a guess.
    if (whole) {
      ahead += (total - clock - ahead) * EASE;
      settled += (1 - settled) * EASE;
    }
    levels.take(x, x.length, rms, whole);
    before = now.clone();
    last = at;
  }

  /** Nothing fresh by `at`: the sound has stopped, so silence goes in for the time gone by. */
  void quiet(long at, double rms) {
    if (before == null) return;
    int gone = (int) Math.max(0, Math.min(rate / 5, (at - last) * 1e-9 * rate));
    total += gone;
    levels.take(new double[gone], gone, rms, false);
    last = at;
  }

  /** How many samples `b` has moved on from `a`, or 0 where they do not overlap. */
  private static int moved(byte[] a, byte[] b) {
    int best = 0;
    double least = ALIKE;
    for (int s = 1; s <= a.length - LEAST_OVERLAP; s++) {
      int n = a.length - s;
      if (n < SHORT) least = Math.min(least, SHORT_ALIKE);
      int most = (int) (least * n), sum = 0;
      for (int i = 0; i < n && sum <= most; i++) sum += Math.abs((a[s + i] & 0xff) - (b[i] & 0xff));
      if (sum < least * n) { least = (double) sum / n; best = s; }
    }
    return best;
  }
}
