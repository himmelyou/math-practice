/**
 * 速度常模：四则 L1 锚定 + 学校年级分层 + 固定 ln-sd。
 * 重叠样本含超前生；L1 参照只收「学校年级 ≥ 该关同步年级」且有合格 L1 的人。
 */
const SPEED_NORM_VERSION = 2;
const SPEED_NORM_SD = 0.4;
const HISTOGRAM_BIN_COUNT = 24;
const HISTOGRAM_SD_SPAN = 3.5;

const Z10 = -1.2815515655446004;
const Z25 = -0.6744897501960817;
const Z75 = 0.6744897501960817;
const Z90 = 1.2815515655446004;

function mean(values) {
  if (!Array.isArray(values) || !values.length) return null;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < values.length; i += 1) {
    const v = Number(values[i]);
    if (!Number.isFinite(v)) continue;
    sum += v;
    n += 1;
  }
  return n ? sum / n : null;
}

function clampSchoolGrade(grade) {
  if (grade === null || grade === undefined || grade === "") return null;
  const n = Math.floor(Number(grade));
  if (!Number.isFinite(n) || n < 0 || n > 13) return null;
  return n;
}

function erfApprox(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

function stdNormCdf(z) {
  if (!Number.isFinite(z)) return null;
  return 0.5 * (1 + erfApprox(z / Math.SQRT2));
}

function summarizeNormal(meanLn, n) {
  if (meanLn == null || !Number.isFinite(meanLn) || !(n > 0)) return null;
  const sd = SPEED_NORM_SD;
  return {
    n: n,
    mean: meanLn,
    sd: sd,
    q10: meanLn + Z10 * sd,
    q25: meanLn + Z25 * sd,
    q50: meanLn,
    q75: meanLn + Z75 * sd,
    q90: meanLn + Z90 * sd,
  };
}

function buildNormalHistogram(meanLn, n, binCount) {
  if (meanLn == null || !Number.isFinite(meanLn) || !(n > 0)) return null;
  const bins = Math.max(4, Math.min(48, Number(binCount) || HISTOGRAM_BIN_COUNT));
  const sd = SPEED_NORM_SD;
  const min = meanLn - HISTOGRAM_SD_SPAN * sd;
  const max = meanLn + HISTOGRAM_SD_SPAN * sd;
  const width = (max - min) / bins;
  const counts = [];
  const edgesLn = [];
  for (let i = 0; i <= bins; i += 1) edgesLn.push(min + i * width);
  for (let b = 0; b < bins; b += 1) {
    const lo = (edgesLn[b] - meanLn) / sd;
    const hi = (edgesLn[b + 1] - meanLn) / sd;
    const p = (stdNormCdf(hi) || 0) - (stdNormCdf(lo) || 0);
    counts.push(Math.max(0, n * p));
  }
  return { n: n, binCount: bins, edgesLn: edgesLn, counts: counts, kind: "normal" };
}

function l1RefMean(l1ByUser, gradeByUser, minGrade) {
  const gMin = clampSchoolGrade(minGrade);
  if (gMin == null || !l1ByUser) return null;
  const vals = [];
  l1ByUser.forEach(function (ln, username) {
    if (ln == null || !Number.isFinite(ln)) return;
    const g = gradeByUser ? clampSchoolGrade(gradeByUser.get(username)) : null;
    if (g == null || g < gMin) return;
    vals.push(ln);
  });
  return mean(vals);
}

/**
 * @param {{
 *   cellByUser: Map<string, number>,
 *   l1ByUser: Map<string, number>,
 *   gradeByUser: Map<string, number|null>,
 *   syncGrade: number|null
 * }} opts
 */
function anchorCell(opts) {
  const cellByUser = opts && opts.cellByUser instanceof Map ? opts.cellByUser : new Map();
  const l1ByUser = opts && opts.l1ByUser instanceof Map ? opts.l1ByUser : new Map();
  const gradeByUser = opts && opts.gradeByUser instanceof Map ? opts.gradeByUser : new Map();
  const syncGrade = opts && opts.syncGrade != null ? opts.syncGrade : null;

  const cellVals = [];
  cellByUser.forEach(function (ln) {
    if (ln != null && Number.isFinite(ln)) cellVals.push(ln);
  });
  const n = cellVals.length;
  if (!n) {
    return { quantiles: null, histogram: null, anchored: false, overlapN: 0 };
  }

  const overlapT = [];
  const overlapL1 = [];
  cellByUser.forEach(function (lnT, username) {
    if (lnT == null || !Number.isFinite(lnT)) return;
    const lnL1 = l1ByUser.get(username);
    if (lnL1 == null || !Number.isFinite(lnL1)) return;
    overlapT.push(lnT);
    overlapL1.push(lnL1);
  });

  const empiricalMean = mean(cellVals);
  const refMean = l1RefMean(l1ByUser, gradeByUser, syncGrade);
  const mT = mean(overlapT);
  const mL1 = mean(overlapL1);
  let meanLn = empiricalMean;
  let anchored = false;
  if (mT != null && mL1 != null && refMean != null) {
    meanLn = mT - (mL1 - refMean);
    anchored = true;
  }

  return {
    quantiles: summarizeNormal(meanLn, n),
    histogram: buildNormalHistogram(meanLn, n, HISTOGRAM_BIN_COUNT),
    anchored: anchored,
    overlapN: overlapT.length,
    refMeanLn: refMean,
    meanLn: meanLn,
  };
}

function syncGradeOf(curriculum, modeId, levelIndex) {
  const cur = curriculum && typeof curriculum === "object" ? curriculum : {};
  if (modeId === "primeComposite") {
    const rows = Array.isArray(cur.factorsMultiples) ? cur.factorsMultiples : [];
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      if (r && (r.code === "Y0" || Number(r.levelIndex) === -1) && r.syncGrade != null) {
        return Number(r.syncGrade);
      }
    }
    return 4;
  }
  const rows = Array.isArray(cur[modeId]) ? cur[modeId] : [];
  const row = rows[levelIndex];
  if (row && row.syncGrade != null && Number.isFinite(Number(row.syncGrade))) {
    return Number(row.syncGrade);
  }
  return null;
}

function cellMapFromLevel(byUser, levelIndex) {
  const out = new Map();
  if (!byUser || typeof byUser.forEach !== "function") return out;
  byUser.forEach(function (arr, username) {
    const ln = arr && arr[levelIndex];
    if (ln != null && Number.isFinite(ln)) out.set(username, ln);
  });
  return out;
}

module.exports = {
  SPEED_NORM_VERSION: SPEED_NORM_VERSION,
  SPEED_NORM_SD: SPEED_NORM_SD,
  HISTOGRAM_BIN_COUNT: HISTOGRAM_BIN_COUNT,
  mean: mean,
  clampSchoolGrade: clampSchoolGrade,
  summarizeNormal: summarizeNormal,
  buildNormalHistogram: buildNormalHistogram,
  l1RefMean: l1RefMean,
  anchorCell: anchorCell,
  syncGradeOf: syncGradeOf,
  cellMapFromLevel: cellMapFromLevel,
};
