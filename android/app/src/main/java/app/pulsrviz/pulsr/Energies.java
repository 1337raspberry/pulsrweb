package app.pulsrviz.pulsr;

import java.util.Arrays;

/** Works out how loud each block of sound was, in dB, from a reading that is only ever the mean of
 *  the last WINDOW of them. No Android in here.
 *
 *  Two things are known: how each block compares with the one before, which the wave shows, and what
 *  every WINDOW in a row come to, which the readings say. This finds the levels that go best with all
 *  of both over the last HELD blocks (least squares, a few steps of Gauss and Newton from where it was
 *  the last time). What is far off from all the rest counts for less, as now and then one is plain wrong. */
final class Energies {
  static final int WINDOW = 25, HELD = 60;
  /** How far a comparison is off besides what it says of itself: by so many times, and so many dB. */
  static final double MORE = 1.5, LEAST = 0.5;
  /** How far a reading is from what the blocks come to, in dB: it is cut to a hundredth, and hears left and right where the wave is the two together. */
  private static final double HEARD = 0.03;
  /** How many times further off than expected a comparison, or a reading, has to be to count for half. */
  private static final double ODD = 2, ODD_READING = 4;
  /** How far a block may well be from the mean it is in, in dB, where nothing else is known. */
  static final double ANY = 15;
  /** By how much a block can be louder than the mean it is in, in dB. */
  static final double MOST = 10 * Math.log10(WINDOW);
  /** As good as silent, in dB. */
  static final double SILENT = -120;
  private static final double DB = 10 / Math.log(10), FAR = 12;

  final double[] level = new double[HELD];
  private final double[] by = new double[HELD], sure = new double[HELD], read = new double[HELD];
  private final double[][] a = new double[HELD][WINDOW];
  private final double[] b = new double[HELD], part = new double[WINDOW], power = new double[HELD];
  private double usual = Double.NaN, unsure = 40;
  private int count;

  void forget() { count = 0; usual = Double.NaN; unsure = 40; }

  void copy(Energies o) {
    count = o.count;
    usual = o.usual;
    unsure = o.unsure;
    System.arraycopy(o.level, 0, level, 0, HELD);
    System.arraycopy(o.by, 0, by, 0, HELD);
    System.arraycopy(o.sure, 0, sure, 0, HELD);
    System.arraycopy(o.read, 0, read, 0, HELD);
  }

  /** There is a reading of blocks that were all seen. */
  boolean known() { return count >= WINDOW; }
  double newest() { return level[HELD - 1]; }
  /** How unsure that is, in dB. */
  double unsure() { return unsure; }

  /** Another block, `louder` dB louder than the one before, give or take `off`, or nothing known of that
   *  (NaN); and the reading that goes with it, in dB, or NaN. */
  void next(double louder, double off, double reading) {
    for (int i = 0; i < HELD - 1; i++) {
      level[i] = level[i + 1];
      by[i] = by[i + 1];
      sure[i] = sure[i + 1];
      read[i] = read[i + 1];
    }
    if (count < HELD) count++;
    int n = HELD - 1;
    if (!Double.isNaN(reading)) usual = Math.max(reading, SILENT);
    by[n] = louder;
    sure[n] = Double.isNaN(louder) ? 0 : 1 / (off * off * MORE * MORE + LEAST * LEAST);
    read[n] = reading;
    level[n] = Double.isNaN(louder) || count < 2 ? Double.isNaN(usual) ? -40 : usual : Math.max(level[n - 1] + louder, SILENT);
  }

  /** Another block, silent. */
  void silent(double reading) {
    next(Double.NaN, 0, reading);
    level[HELD - 1] = SILENT;
    sure[HELD - 1] = -1;
  }

  /** Finds the levels in at most `rounds` steps. Gives how badly it all goes together: the lower the better. */
  double solve(int rounds) {
    int first = HELD - count;
    double cost = 0;
    for (int round = 0; round < rounds; round++) {
      cost = 0;
      double mean = Double.isNaN(usual) ? -40 : usual;
      for (int i = first; i < HELD; i++) {
        Arrays.fill(a[i], 0);
        power[i] = Math.exp(level[i] / DB);
        boolean silent = sure[i] < 0;
        double w = silent ? 1e6 : 1 / (ANY * ANY);
        a[i][0] = w;
        b[i] = silent ? 0 : w * (mean - level[i]);
        if (i == first || sure[i] <= 0 || sure[i - 1] < 0) continue;
        double off = by[i] - (level[i] - level[i - 1]), odd = off * off * sure[i] / (ODD * ODD);
        cost += 0.5 * ODD * ODD * Math.log1p(odd);
        w = sure[i] / (1 + odd);
        a[i][0] += w;
        a[i - 1][0] += w;
        a[i][1] -= w;
        b[i] += w * off;
        b[i - 1] -= w * off;
      }
      for (int i = first + WINDOW - 1; i < HELD; i++) {
        if (Double.isNaN(read[i])) continue;
        double sum = 1e-15;
        for (int j = 0; j < WINDOW; j++) sum += part[j] = power[i - j];
        double off = Math.max(read[i], SILENT) - DB * Math.log(sum / WINDOW), odd = off * off / (HEARD * HEARD * ODD_READING * ODD_READING);
        cost += 0.5 * ODD_READING * ODD_READING * Math.log1p(odd);
        double w = 1 / (HEARD * HEARD * (1 + odd));
        for (int j = 0; j < WINDOW; j++) part[j] /= sum;
        for (int j = 0; j < WINDOW; j++) {
          double p = w * part[j];
          b[i - j] += p * off;
          double[] row = a[i - j];
          for (int k = j; k < WINDOW; k++) row[k - j] += p * part[k];
        }
      }
      if (step(first) < 0.02) break;
    }
    return cost;
  }

  /** One step: the levels that would be best were all of it in proportion. Gives the furthest any moved. */
  private double step(int first) {
    // Cholesky, a row at a time; a[i][k] stands for row i and column i - k.
    for (int i = first; i < HELD; i++) {
      double[] r = a[i];
      for (int k = Math.min(WINDOW - 1, i - first); k > 0; k--) {
        int j = i - k;
        double v = r[k];
        double[] o = a[j];
        for (int m = 1, top = Math.min(WINDOW - k - 1, j - first); m <= top; m++) v -= r[k + m] * o[m];
        r[k] = v / o[0];
      }
      double v = r[0];
      for (int m = 1; m < WINDOW && i - m >= first; m++) v -= r[m] * r[m];
      r[0] = Math.sqrt(Math.max(v, 1e-9));
      double x = b[i];
      for (int m = 1; m < WINDOW && i - m >= first; m++) x -= r[m] * b[i - m];
      b[i] = x / r[0];
    }
    // The newest comes last, so how unsure it is stands at the end.
    unsure = 1 / a[HELD - 1][0];
    double most = 0;
    for (int i = HELD - 1; i >= first; i--) {
      double x = b[i];
      for (int m = 1; m < WINDOW && i + m < HELD; m++) x -= a[i + m][m] * b[i + m];
      b[i] = x / a[i][0];
      double by = Math.max(-FAR, Math.min(FAR, b[i]));
      level[i] = Math.max(level[i] + by, SILENT);
      most = Math.max(most, Math.abs(by));
    }
    return most;
  }
}
