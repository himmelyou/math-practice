/**
 * 单局入账分：服务端权威重算。
 * 对题累积 → 全额/一半（一半四舍五入）→ 每日任务成功再翻倍。
 * 放弃局由调用方置 0；成就 XP 不走这里。
 */
const { getJmlStatsHeatmap } = require("./load-jml-stats-heatmap");
const {
  resolveHeatTarget,
  resolvePickedLevel,
  resolveRawPickedLevel,
  DIVISIBILITY_HEAT_LEVEL_COUNT,
} = require("./heat-baseline-at-append");

const HEAT_P_YELLOW = 0.95;
const SCORE_PER_CORRECT = 5;
const SCORE_PER_WRONG_PENALTY = 5;
const FILL_TIME_CAP_MS = 60000;

function normalizeRunMode(mode) {
  return String(mode || "survival")
    .toLowerCase()
    .replace(/[_-]/g, "");
}

function roundAccP01(p) {
  if (p == null || !Number.isFinite(Number(p))) return null;
  return Math.round(Number(p) * 1000) / 1000;
}

function accAtLeast(p, threshold) {
  const r = roundAccP01(p);
  return r != null && r >= threshold;
}

function isAbandonedRun(run) {
  if (!run) return false;
  if (run.abandoned === true) return true;
  const m = run.trainingMeta;
  return !!(m && typeof m === "object" && m.abandoned === true);
}

function isCompletedRun(run) {
  if (!run || run.comboOnly === true) return false;
  if (isAbandonedRun(run)) return false;
  return true;
}

function isPenaltyMode(mode) {
  const m = normalizeRunMode(mode);
  return m === "divisibility" || m === "factorsmultiples" || m === "primecomposite";
}

function isMemoryMode(mode) {
  return normalizeRunMode(mode) === "memorytraining";
}

function isRecordMode(run) {
  const m = normalizeRunMode(run && run.mode);
  if (m === "level" || m === "survival") return true;
  if (m !== "divisibility") return false;
  const lv = resolveRawPickedLevel(run);
  return lv != null && lv >= DIVISIBILITY_HEAT_LEVEL_COUNT;
}

function isHeatmapAwardMode(run) {
  if (isRecordMode(run) || isMemoryMode(run && run.mode)) return false;
  const m = normalizeRunMode(run && run.mode);
  return (
    m === "training" ||
    m === "decimal" ||
    m === "perfectsquare" ||
    m === "factorsmultiples" ||
    m === "expandbrackets" ||
    m === "divisibility" ||
    m === "primecomposite"
  );
}

function runLevelIndex(run) {
  const raw = resolveRawPickedLevel(run);
  if (raw != null) return raw;
  return null;
}

function countAttempts(run) {
  const attempts = run && Array.isArray(run.attempts) ? run.attempts : [];
  let n = 0;
  let correct = 0;
  attempts.forEach(function (a) {
    if (!a) return;
    n += 1;
    if (a.correct) correct += 1;
  });
  return { n, correct, wrong: Math.max(0, n - correct) };
}

function thisRunAccuracy(run) {
  const c = countAttempts(run);
  if (c.n > 0) return c.correct / c.n;
  const score = Number(run && run.score);
  const wrong = Number(run && run.wrongCount);
  if (Number.isFinite(score) && score >= 0 && Number.isFinite(wrong) && wrong >= 0) {
    const n = score + wrong;
    if (n > 0) return score / n;
  }
  return null;
}

function runDurationSec(run) {
  if (!run) return null;
  if (run.survivalTimeSec != null && Number.isFinite(Number(run.survivalTimeSec))) {
    const a = Number(run.survivalTimeSec);
    if (a > 0) return a;
  }
  if (run.durationSec != null && Number.isFinite(Number(run.durationSec))) {
    const b = Number(run.durationSec);
    if (b > 0) return b;
  }
  return null;
}

function isChoiceSpeedAwardMode(run) {
  const m = normalizeRunMode(run && run.mode);
  if (m === "primecomposite" || m === "expandbrackets") return true;
  if (m !== "divisibility") return false;
  const lv = runLevelIndex(run);
  return lv != null && lv >= 0 && lv < DIVISIBILITY_HEAT_LEVEL_COUNT;
}

function thisRunAvgSec(run) {
  if (isChoiceSpeedAwardMode(run)) {
    const durSec = runDurationSec(run);
    const n = Array.isArray(run && run.attempts) ? run.attempts.length : 0;
    if (durSec != null && n > 0) {
      const sec = durSec / n;
      if (sec > 0 && Number.isFinite(sec)) return sec;
    }
    return null;
  }
  const attempts = run && Array.isArray(run.attempts) ? run.attempts : [];
  let lnSum = 0;
  let lnN = 0;
  attempts.forEach(function (a) {
    if (!a || !a.correct) return;
    const ms = Number(a.timeSpentMs);
    if (ms > 0 && ms < FILL_TIME_CAP_MS) {
      lnSum += Math.log(ms);
      lnN += 1;
    }
  });
  if (lnN > 0) return Math.exp(lnSum / lnN) / 1000;
  const tm = run && run.trainingMeta;
  if (tm && Number.isFinite(Number(tm.runAvgSec)) && Number(tm.runAvgSec) > 0) {
    return Number(tm.runAvgSec);
  }
  return null;
}

function recomputeRawScore(run) {
  if (!run) return 0;
  if (isAbandonedRun(run)) return 0;
  const client = Math.max(0, Math.floor(Number(run.score) || 0));
  if (isMemoryMode(run.mode)) return client;
  const c = countAttempts(run);
  if (c.n <= 0) return client;
  if (isPenaltyMode(run.mode)) {
    return Math.max(0, c.correct * SCORE_PER_CORRECT - c.wrong * SCORE_PER_WRONG_PENALTY);
  }
  return c.correct * SCORE_PER_CORRECT;
}

function halfScore(raw) {
  return Math.round(Math.max(0, Number(raw) || 0) / 2);
}

function sameModeCompleted(existingRuns, mode) {
  const want = normalizeRunMode(mode);
  return (existingRuns || []).filter(function (r) {
    return isCompletedRun(r) && normalizeRunMode(r.mode) === want;
  });
}

function hasPriorCompletedOnLevel(existingRuns, run) {
  const mode = normalizeRunMode(run && run.mode);
  const prior = sameModeCompleted(existingRuns, mode);
  if (mode === "primecomposite") return prior.length > 0;
  const lv = runLevelIndex(run);
  if (lv == null) return prior.length > 0;
  return prior.some(function (r) {
    const rlv = runLevelIndex(r);
    return rlv != null && rlv === lv;
  });
}

function cellFromHeat(heat, levelIndex) {
  if (!heat || !Array.isArray(heat.cells)) return null;
  return heat.cells.find((c) => c && c.levelIndex === levelIndex) || heat.cells[levelIndex] || null;
}

function lookupHeatCell(run, existingRuns, cohortsByCategory) {
  const HM = getJmlStatsHeatmap();
  const cohorts = cohortsByCategory || {};
  const mode = normalizeRunMode(run && run.mode);
  if (mode === "primecomposite") {
    const primeCohortRaw = cohorts.primeComposite;
    const primeCohort = primeCohortRaw && primeCohortRaw.ok ? primeCohortRaw : null;
    try {
      const built = HM.buildPrimeY0Cell({
        runs: Array.isArray(existingRuns) ? existingRuns : [],
        cohort: primeCohort,
        nowTs: Date.now(),
      });
      return built && built.cell ? built.cell : null;
    } catch (e) {
      return null;
    }
  }
  const target = resolveHeatTarget(run && run.mode);
  if (!target) return null;
  const lv = resolvePickedLevel(run, target.levelCount);
  const cohortRaw = cohorts[target.cohortKey];
  const cohort = cohortRaw && cohortRaw.ok !== false ? cohortRaw : null;
  const capMs =
    cohort && Number(cohort.timeSpentMsCap) > 0 ? Number(cohort.timeSpentMsCap) : FILL_TIME_CAP_MS;
  try {
    const heat = HM.buildHeatmapCells({
      runs: Array.isArray(existingRuns) ? existingRuns : [],
      cohort: cohort,
      modes: target.modes,
      levelCount: target.levelCount,
      maxTimeSpentMs: capMs,
      minAttempts: 10,
      nowTs: Date.now(),
    });
    return cellFromHeat(heat, lv);
  } catch (e) {
    return null;
  }
}

function heatAvgSecFromCell(cell) {
  if (!cell || cell.meanLnCorrect == null || !Number.isFinite(Number(cell.meanLnCorrect))) return null;
  const sec = Math.exp(Number(cell.meanLnCorrect)) / 1000;
  if (!(sec > 0 && Number.isFinite(sec))) return null;
  return sec;
}

function thisRunClearedForRecord(run) {
  const m = normalizeRunMode(run && run.mode);
  if (m === "level" || m === "survival") return run && run.cleared === true;
  if (m === "divisibility") return isCompletedRun(run);
  return false;
}

function priorRecordSec(existingRuns, run) {
  const m = normalizeRunMode(run && run.mode);
  let best = null;
  (existingRuns || []).forEach(function (r) {
    if (!isCompletedRun(r)) return;
    if (normalizeRunMode(r.mode) !== m) return;
    if (m === "divisibility") {
      const lv = runLevelIndex(r);
      if (lv == null || lv < DIVISIBILITY_HEAT_LEVEL_COUNT) return;
    } else if (r.cleared !== true) {
      return;
    }
    const sec = runDurationSec(r);
    if (sec == null) return;
    if (best == null || sec < best) best = sec;
  });
  return best;
}

function decideHeatmapFull(run, existingRuns, heatCell) {
  if (!hasPriorCompletedOnLevel(existingRuns, run)) {
    return { full: true, reason: "first_run" };
  }
  const heatP = heatCell && heatCell.p != null && Number.isFinite(Number(heatCell.p)) ? Number(heatCell.p) : null;
  const runP = thisRunAccuracy(run);
  if (!accAtLeast(runP, HEAT_P_YELLOW)) {
    return { full: false, reason: "run_acc" };
  }
  if (!accAtLeast(heatP, HEAT_P_YELLOW)) {
    return { full: true, reason: "heat_acc_low" };
  }
  const heatAvg = heatAvgSecFromCell(heatCell);
  if (heatAvg == null) {
    return { full: true, reason: "heat_no_speed" };
  }
  const runAvg = thisRunAvgSec(run);
  if (runAvg == null) {
    return { full: false, reason: "run_no_speed" };
  }
  if (runAvg <= heatAvg + 1e-9) {
    return { full: true, reason: "heat_speed_ok" };
  }
  return { full: false, reason: "heat_speed_slow" };
}

function decideRecordFull(run, existingRuns) {
  if (!thisRunClearedForRecord(run)) {
    return { full: false, reason: "not_cleared" };
  }
  if (!accAtLeast(thisRunAccuracy(run), HEAT_P_YELLOW)) {
    return { full: false, reason: "run_acc" };
  }
  const prev = priorRecordSec(existingRuns, run);
  if (prev == null) {
    return { full: true, reason: "first_record" };
  }
  const sec = runDurationSec(run);
  if (sec != null && sec < prev) {
    return { full: true, reason: "record_break" };
  }
  return { full: false, reason: "record_not_break" };
}

function dailyTaskSucceeded(run, plan, Advice) {
  if (!Advice || typeof Advice.isTaskModeRun !== "function") return false;
  if (!Advice.isTaskModeRun(run)) return false;
  if (!plan || typeof plan !== "object") return false;
  const task =
    typeof Advice.findMatchingOpenTask === "function" ? Advice.findMatchingOpenTask(plan, run) : null;
  if (!task) return false;
  if (typeof Advice.evaluateSuccess !== "function") return false;
  return Advice.evaluateSuccess(task, run) === true;
}

/**
 * @param {object} opts
 * @param {object} opts.runEntry
 * @param {array} opts.existingRuns
 * @param {object} [opts.plan]
 * @param {object} [opts.cohortsByCategory]
 * @param {object} [opts.Advice]
 * @param {object} [opts.heatCell] 测试可注入开局热图格
 * @returns {{ raw: number, awarded: number, full: boolean, doubled: boolean, reason: string }}
 */
function applyRunScoreAward(opts) {
  opts = opts || {};
  const runEntry = opts.runEntry;
  if (!runEntry || typeof runEntry !== "object") {
    return { raw: 0, awarded: 0, full: false, doubled: false, reason: "no_run" };
  }
  if (isAbandonedRun(runEntry)) {
    runEntry.score = 0;
    return { raw: 0, awarded: 0, full: false, doubled: false, reason: "abandoned" };
  }

  const existingRuns = Array.isArray(opts.existingRuns) ? opts.existingRuns : [];
  const raw = recomputeRawScore(runEntry);
  let decision;
  if (isMemoryMode(runEntry.mode)) {
    decision = { full: true, reason: "memory_full" };
  } else if (isRecordMode(runEntry)) {
    decision = decideRecordFull(runEntry, existingRuns);
  } else if (isHeatmapAwardMode(runEntry)) {
    const heatCell =
      opts.heatCell !== undefined
        ? opts.heatCell
        : lookupHeatCell(runEntry, existingRuns, opts.cohortsByCategory);
    decision = decideHeatmapFull(runEntry, existingRuns, heatCell);
  } else {
    decision = { full: true, reason: "mode_full" };
  }

  let awarded = decision.full ? raw : halfScore(raw);
  const doubled = dailyTaskSucceeded(runEntry, opts.plan, opts.Advice);
  if (doubled) awarded = awarded * 2;

  if (!runEntry.trainingMeta || typeof runEntry.trainingMeta !== "object") {
    runEntry.trainingMeta = {};
  }
  runEntry.trainingMeta.rawScore = raw;
  runEntry.trainingMeta.scoreFull = decision.full === true;
  runEntry.trainingMeta.scoreDoubled = doubled === true;
  runEntry.trainingMeta.scoreAwardReason = decision.reason;
  runEntry.score = awarded;

  return {
    raw,
    awarded,
    full: decision.full === true,
    doubled,
    reason: decision.reason,
  };
}

module.exports = {
  applyRunScoreAward,
  recomputeRawScore,
  halfScore,
  roundAccP01,
  accAtLeast,
  thisRunAccuracy,
  thisRunAvgSec,
  decideHeatmapFull,
  decideRecordFull,
  HEAT_P_YELLOW,
};
