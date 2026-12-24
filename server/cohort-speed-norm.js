/**
 * 速度常模：四则 L1 锚定 + 学校年级分层 + 固定 ln-sd。
 * 重叠样本含超前生；L1 参照只收「学校年级 ≥ 该关同步年级」且有合格 L1 的人。
 */
const SPEED_NORM_VERSION = 3;
const SPEED_NORM_SD = 0.4;
const HISTOGRAM_BIN_COUNT = 24;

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

function buildEmpiricalHistogram(values, binCount) {
  const arr = (Array.isArray(values) ? values : [])
    .filter(function (x) {
      return Number.isFinite(x);
    })
    .slice()
    .sort(function (a, b) {
      return a - b;
    });
  if (!arr.length) return null;
  const bins = Math.max(4, Math.min(48, Number(binCount) || HISTOGRAM_BIN_COUNT));
  const min = arr[0];
  const max = arr[arr.length - 1];
  const width = max > min ? (max - min) / bins : 1e-6;
  const counts = Array(bins).fill(0);
  arr.forEach(function (v) {
    let idx = Math.floor((v - min) / width);
    if (idx >= bins) idx = bins - 1;
    if (idx < 0) idx = 0;
    counts[idx] += 1;
  });
  const edgesLn = [];
  for (let i = 0; i <= bins; i += 1) edgesLn.push(min + i * width);
  return { n: arr.length, binCount: bins, edgesLn: edgesLn, counts: counts, kind: "empirical" };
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
    histogram: buildEmpiricalHistogram(cellVals, HISTOGRAM_BIN_COUNT),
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
  buildEmpiricalHistogram: buildEmpiricalHistogram,
  l1RefMean: l1RefMean,
  anchorCell: anchorCell,
  syncGradeOf: syncGradeOf,
  cellMapFromLevel: cellMapFromLevel,
};
