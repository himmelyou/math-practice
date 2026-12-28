/**
 * 管理端学员概览表：各模式进度、未上线天数等
 */
const { getJmlStatsHeatmap } = require("./load-jml-stats-heatmap");
const overviewUserIndex = require("./overview-user-index");

const LEVEL_CHALLENGE_MAX_INDEX = 15;
const EXPAND_MAX_LEVEL = 4;
const PS_MAX_LEVEL = 3;
const DECIMAL_MAX_LEVEL = 5;
const DIV_MAX_LEVEL = 4;
const FM_MAX_LEVEL = 5;
const PRIME_RANKING_MAX_WRONG = 5;

function formatGradeLabel(grade) {
  if (grade === null || grade === undefined || grade === "") return null;
  const n = Number(grade);
  if (!Number.isInteger(n) || n < 0 || n > 13) return null;
  if (n === 0) return "学前";
  if (n === 13) return "成人";
  return String(n);
}

function formatCompactRunTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? m + "m " + r + "s" : m + "m";
}

/** 概览近30天练习时长：只显示 h/m，不足 1 分钟为 0m */
function formatPracticeDurationHm(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mTotal = Math.floor(s / 60);
  const h = Math.floor(mTotal / 60);
  const m = mTotal % 60;
  if (h > 0) return m > 0 ? h + "h " + m + "m" : h + "h";
  return mTotal + "m";
}

function chinaDateKeyFromTs(ts) {
  const d = new Date(Number(ts) || 0);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch (e) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }
}

function chinaTodayKey(nowMs) {
  return chinaDateKeyFromTs(nowMs != null ? nowMs : Date.now());
}

function daysBetweenDateKeys(fromKey, toKey) {
  if (!fromKey || !toKey) return null;
  const from = Date.parse(fromKey + "T00:00:00Z");
  const to = Date.parse(toKey + "T00:00:00Z");
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return Math.max(0, Math.round((to - from) / 86400000));
}

function computeDaysOffline(lastGameTs, nowMs) {
  const ts = Number(lastGameTs) || 0;
  if (ts <= 0) return null;
  const lastKey = chinaDateKeyFromTs(ts);
  const todayKey = chinaTodayKey(nowMs);
  return daysBetweenDateKeys(lastKey, todayKey);
}

/** 最近 30 个中国日历日（含今天）内有至少一局的不同日期数，0–30 */
function computeDaysActiveLast30(runs, nowMs) {
  const todayKey = chinaTodayKey(nowMs);
  const seen = Object.create(null);
  let count = 0;
  (runs || []).forEach((r) => {
    const ts = Number(r && r.ts) || 0;
    if (ts <= 0) return;
    const key = chinaDateKeyFromTs(ts);
    if (!key || seen[key]) return;
    const age = daysBetweenDateKeys(key, todayKey);
    if (age == null || age < 0 || age > 29) return;
    seen[key] = true;
    count += 1;
  });
  return count;
}

/** 与月报 buildHabit / overview-user-index 练习时长口径一致 */
function computePracticeSecLast30(runs, nowMs) {
  const todayKey = chinaTodayKey(nowMs);
  let sum = 0;
  (runs || []).forEach((r) => {
    if (!overviewUserIndex.runCountsTowardPracticeDuration(r)) return;
    const ts = Number(r && r.ts) || 0;
    if (ts <= 0) return;
    const key = chinaDateKeyFromTs(ts);
    if (!key) return;
    const age = daysBetweenDateKeys(key, todayKey);
    if (age == null || age < 0 || age > 29) return;
    sum += overviewUserIndex.cappedPracticeDurationSec(r.survivalTimeSec);
  });
  return sum;
}

function userHasClearedLevel(u, runs) {
  if (u && u.hasClearedLevel === true) return true;
  return (runs || []).some((r) => {
    const m = String(r && r.mode ? r.mode : "").toLowerCase();
    return (m === "level" || m === "") && r.cleared === true;
  });
}

function userHasClearedSurvival(u, runs) {
  if (u && u.hasClearedSurvival === true) return true;
  return (runs || []).some((r) => {
    const m = String(r && r.mode ? r.mode : "").toLowerCase();
    return m === "survival" && r.cleared === true;
  });
}

function maxSurvivalLevelFromRuns(runs) {
  let best = -1;
  (runs || []).forEach((r) => {
    if (String(r && r.mode ? r.mode : "").toLowerCase() !== "survival") return;
    const ml = Number(r.maxLevel);
    if (Number.isFinite(ml) && ml > best) best = Math.floor(ml);
  });
  return best;
}

function hasRunMode(runs, mode) {
  const want = String(mode || "").toLowerCase();
  return (runs || []).some((r) => String(r && r.mode ? r.mode : "survival").toLowerCase() === want);
}

function formatLevelChallengeProgress(u, runs, rankingEntry) {
  const rankSec = rankingEntry ? Number(rankingEntry.survivalTimeSec) || 0 : 0;
  if (rankSec > 0) {
    return {
      text: formatCompactRunTime(rankSec),
      cleared: true,
      ranked: true,
      rankSec,
      sortKey: 1e6 - rankSec,
    };
  }
  let best =
    typeof u.levelChallengeBestLevel === "number" && Number.isFinite(u.levelChallengeBestLevel)
      ? Math.floor(u.levelChallengeBestLevel)
      : -1;
  const hasRuns = hasRunMode(runs, "level");
  if (!hasRuns && u.hasClearedLevel !== true && best < 0) {
    return { text: null, cleared: false, ranked: false, rankSec: null, sortKey: null };
  }
  if (userHasClearedLevel(u, runs)) {
    return {
      text: "通关",
      cleared: true,
      ranked: false,
      rankSec: null,
      sortKey: LEVEL_CHALLENGE_MAX_INDEX + 1,
    };
  }
  (runs || []).forEach((r) => {
    if (String(r && r.mode ? r.mode : "").toLowerCase() !== "level") return;
    const ml = Number(r.maxLevel);
    if (Number.isFinite(ml) && Math.floor(ml) > best) best = Math.floor(ml);
  });
  if (best < 0) return { text: null, cleared: false, ranked: false, rankSec: null, sortKey: null };
  best = Math.min(LEVEL_CHALLENGE_MAX_INDEX, Math.max(0, best));
  return {
    text: "L" + (best + 1),
    cleared: false,
    ranked: false,
    rankSec: null,
    sortKey: best,
  };
}

function formatSurvivalProgress(u, runs, rankingEntry) {
  const rankSec = rankingEntry ? Number(rankingEntry.survivalTimeSec) || 0 : 0;
  if (rankSec > 0) {
    return {
      text: formatCompactRunTime(rankSec),
      cleared: true,
      ranked: true,
      rankSec,
      sortKey: 1e6 - rankSec,
    };
  }
  const hasRuns = hasRunMode(runs, "survival");
  const hasStoredBest =
    typeof u.survivalBestLevel === "number" && Number.isFinite(u.survivalBestLevel);
  if (!hasRuns && u.hasClearedSurvival !== true && !hasStoredBest) {
    return { text: null, cleared: false, ranked: false, rankSec: null, sortKey: null };
  }
  if (userHasClearedSurvival(u, runs)) {
    return {
      text: "通关",
      cleared: true,
      ranked: false,
      rankSec: null,
      sortKey: LEVEL_CHALLENGE_MAX_INDEX + 1,
    };
  }
  let best = maxSurvivalLevelFromRuns(runs);
  if (
    best < 0 &&
    typeof u.survivalBestLevel === "number" &&
    Number.isFinite(u.survivalBestLevel)
  ) {
    best = Math.floor(u.survivalBestLevel);
  }
  if (best < 0) return { text: null, cleared: false, ranked: false, rankSec: null, sortKey: null };
  const idx = Math.min(LEVEL_CHALLENGE_MAX_INDEX, best);
  return {
    text: "L" + (idx + 1),
    cleared: false,
    ranked: false,
    rankSec: null,
    sortKey: idx,
  };
}

/**
 * 特殊模式概览进度：真实玩过最高档（bestPlayed）；通关仍看 unlockedMax > 顶档。
 * @param {number} bestPlayed 0-based；小于 0 表示未玩过
 * @param {number} unlockedMax 可玩/通关水位（仅用于「通关」）
 */
function formatSpecialModeProgress(bestPlayed, maxLevelIndex, prefix, unlockedMax) {
  const max = Math.max(0, Math.floor(Number(maxLevelIndex) || 0));
  const unlock = Math.max(0, Math.floor(Number(unlockedMax) || 0));
  if (unlock > max) return { text: "通关", cleared: true, sortKey: max + 1 };
  const played = Math.floor(Number(bestPlayed));
  if (!Number.isFinite(played) || played < 0) {
    return { text: null, cleared: false, sortKey: null };
  }
  const lv = Math.min(max, Math.max(0, played));
  return { text: prefix + (lv + 1), cleared: false, sortKey: lv };
}

/**
 * 整除概览：未通关 → 玩过最高 Zn；有错通关 →「通关」；无错通关 → 最佳用时
 * perfectEntry 来自 divisibility-perfect-ranking（Z5 零错）
 */
function formatDivisibilityProgress(bestPlayed, unlockedMax, perfectEntry) {
  const unlock = Math.max(0, Math.floor(Number(unlockedMax) || 0));
  const perfectSec = perfectEntry ? Number(perfectEntry.survivalTimeSec) || 0 : 0;
  if (perfectSec > 0) {
    return {
      text: formatCompactRunTime(perfectSec),
      cleared: true,
      perfect: true,
      perfectSec,
      // 无错通关排在「通关」与 Zn 之上；同档内用时越短 sortKey 越大（降序靠前）
      sortKey: 1e6 - perfectSec,
    };
  }
  if (unlock > DIV_MAX_LEVEL) {
    return {
      text: "通关",
      cleared: true,
      perfect: false,
      perfectSec: null,
      sortKey: DIV_MAX_LEVEL + 1,
    };
  }
  const played = Math.floor(Number(bestPlayed));
  if (!Number.isFinite(played) || played < 0) {
    return { text: null, cleared: false, perfect: false, perfectSec: null, sortKey: null };
  }
  const level = Math.min(DIV_MAX_LEVEL, Math.max(0, played));
  return {
    text: "Z" + (level + 1),
    cleared: false,
    perfect: false,
    perfectSec: null,
    sortKey: level,
  };
}

function gradeSortKey(grade) {
  if (grade === null || grade === undefined || grade === "") return null;
  const n = Number(grade);
  if (!Number.isInteger(n) || n < 0 || n > 13) return null;
  return n;
}

function progressSortFromLevelResult(result, maxLevelIndex) {
  if (!result || !result.text) return null;
  if (result.cleared || result.text === "通关") return maxLevelIndex + 1;
  const lm = /^L(\d+)$/.exec(result.text);
  if (lm) return Math.min(maxLevelIndex, Math.max(0, parseInt(lm[1], 10) - 1));
  const dm = /^D(\d+)$/.exec(result.text);
  if (dm) return Math.min(maxLevelIndex, Math.max(0, parseInt(dm[1], 10) - 1));
  return null;
}

function trainingProgressSortKey(trainingP) {
  if (!trainingP) return null;
  if (typeof trainingP.fluentCount === "number" && Number.isFinite(trainingP.fluentCount)) {
    return trainingP.fluentCount;
  }
  if (!trainingP.text) return null;
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(trainingP.text).trim());
  if (m) return Math.max(0, parseInt(m[1], 10));
  return null;
}

/** 概览「训练」列：四则热图绿格关数，分母 max(16, 已激活关数)；顺带算闯关预计 */
function formatTrainingProgress(runs, cohort, capMs, HM, todayKey) {
  const baseDenom = 16;
  if (!HM || typeof HM.buildHeatmapCells !== "function") {
    return {
      text: null,
      mode: "",
      reason: "",
      fluentCount: null,
      fluentDenom: baseDenom,
      clearEstimateSec: null,
      levelCount: baseDenom,
    };
  }
  const arith = HM.filterArithmeticRuns ? HM.filterArithmeticRuns(runs || []) : runs || [];
  if (!arith.length) {
    return {
      text: null,
      mode: "",
      reason: "",
      fluentCount: null,
      fluentDenom: baseDenom,
      clearEstimateSec: null,
      levelCount: baseDenom,
    };
  }

  const heat = HM.buildHeatmapCells({
    runs: arith,
    cohort,
    maxTimeSpentMs: capMs,
  });
  const stats =
    typeof overviewUserIndex.heatFluentStats === "function"
      ? overviewUserIndex.heatFluentStats(heat)
      : { fluentCount: 0, fluentDenom: baseDenom };
  const fluentCount = stats.fluentCount;
  const levelCount = stats.fluentDenom;

  const reason = "熟练 " + fluentCount + "/" + levelCount;
  const clearEstimateSec = overviewUserIndex.estimateClearSecFromHeat(heat);

  return {
    text: fluentCount + "/" + levelCount,
    mode: "",
    reason,
    fluentCount,
    fluentDenom: levelCount,
    clearEstimateSec,
    levelCount,
  };
}

function buildPrimeRankingMap(primeList) {
  const map = {};
  (primeList || []).forEach((e) => {
    if (!e || !e.username) return;
    const wrong = Number(e.wrongCount) || 0;
    if (wrong > PRIME_RANKING_MAX_WRONG) return;
    const cur = map[e.username];
    const entry = {
      survivalTimeSec: Number(e.survivalTimeSec) || 0,
      wrongCount: wrong,
      ts: Number(e.ts) || 0,
    };
    if (!entry.survivalTimeSec) return;
    if (!cur || entry.survivalTimeSec < cur.survivalTimeSec) {
      map[e.username] = entry;
    } else if (entry.survivalTimeSec === cur.survivalTimeSec && entry.ts < cur.ts) {
      map[e.username] = entry;
    }
  });
  return map;
}

/** 整除达人榜：每人保留最短零错通关用时 */
function buildDivisibilityPerfectMap(divisibilityList) {
  const map = {};
  (divisibilityList || []).forEach((e) => {
    if (!e || !e.username) return;
    if ((Number(e.wrongCount) || 0) !== 0) return;
    const cur = map[e.username];
    const entry = {
      survivalTimeSec: Number(e.survivalTimeSec) || 0,
      ts: Number(e.ts) || 0,
    };
    if (!entry.survivalTimeSec) return;
    if (!cur || entry.survivalTimeSec < cur.survivalTimeSec) {
      map[e.username] = entry;
    } else if (entry.survivalTimeSec === cur.survivalTimeSec && entry.ts < cur.ts) {
      map[e.username] = entry;
    }
  });
  return map;
}

/** 生存/闯关通关榜：每人保留最短用时（同用时错题更少、更早优先） */
function buildClearRankingMap(list) {
  const map = {};
  (list || []).forEach((e) => {
    if (!e || !e.username) return;
    const survivalTimeSec = Number(e.survivalTimeSec) || 0;
    if (survivalTimeSec <= 0) return;
    const entry = {
      survivalTimeSec,
      wrongCount: Number(e.wrongCount) || 0,
      ts: Number(e.ts) || 0,
    };
    const cur = map[e.username];
    if (!cur) {
      map[e.username] = entry;
      return;
    }
    if (entry.survivalTimeSec < cur.survivalTimeSec) {
      map[e.username] = entry;
      return;
    }
    if (entry.survivalTimeSec > cur.survivalTimeSec) return;
    if (entry.wrongCount < cur.wrongCount) {
      map[e.username] = entry;
      return;
    }
    if (entry.wrongCount > cur.wrongCount) return;
    if (entry.ts && (!cur.ts || entry.ts < cur.ts)) map[e.username] = entry;
  });
  return map;
}

function memoryKindOfRun(r) {
  const tm = r && r.trainingMeta && typeof r.trainingMeta === "object" ? r.trainingMeta : {};
  const kind = String(tm.memoryKind || "");
  if (kind === "instant" || kind === "working" || kind === "addition") return kind;
  if (tm.memoryLevel === "workingMemory") return "addition";
  return "addition";
}

function bestMemorySpan(u, runs, kind) {
  let best = 0;
  if (kind === "instant") best = Math.max(0, Math.floor(Number(u && u.bestMemoryInstantSpan) || 0));
  if (kind === "working") best = Math.max(0, Math.floor(Number(u && u.bestMemoryWorkingSpan) || 0));
  (runs || []).forEach((r) => {
    if (!r || r.comboOnly === true || r.abandoned === true) return;
    if (String(r.mode || "").toLowerCase() !== "memorytraining") return;
    if (memoryKindOfRun(r) !== kind) return;
    const tm = r.trainingMeta && typeof r.trainingMeta === "object" ? r.trainingMeta : {};
    let span = Math.floor(Number(tm.successSpan) || 0);
    if (!(span > 0)) span = Math.floor(Number(r.maxLevel) || 0);
    if (span > best) best = span;
  });
  return best > 0 ? best : null;
}

function buildStudentOverviewRows(options) {
  const users = options.users || [];
  const runsByUser = options.runsByUser || {};
  const primeList = options.primeList || [];
  const divisibilityList = options.divisibilityList || [];
  const survivalList = options.survivalList || [];
  const levelList = options.levelList || [];
  const cohort = options.cohort || null;
  const cohortBuiltAt =
    options.cohortBuiltAt != null && Number.isFinite(Number(options.cohortBuiltAt))
      ? Number(options.cohortBuiltAt)
      : null;
  const capMs = options.capMs != null ? options.capMs : 60 * 1000;
  const nowMs = options.nowMs != null ? options.nowMs : Date.now();
  const todayKey = options.todayKey || chinaTodayKey(nowMs);
  // 全员列表默认不算热图（太重）；单人深链可开 computeTrainingHeat
  const computeTrainingHeat = options.computeTrainingHeat === true;
  /** 常模 builtAt 与账号索引不一致时，用 runs 重算流畅数并回写 */
  const recomputeTrainingIfCohortStale = options.recomputeTrainingIfCohortStale === true;
  /** 缺 stamp 时只读热图用户缓存补洞（命中才算，不重建） */
  const heatmapCache = options.heatmapCache || null;

  let HM = null;
  if (computeTrainingHeat || recomputeTrainingIfCohortStale) {
    try {
      HM = getJmlStatsHeatmap();
    } catch (e) {
      console.warn("[student-overview] heatmap load failed", e.message);
    }
  }

  const primeMap = buildPrimeRankingMap(primeList);
  const divPerfectMap = buildDivisibilityPerfectMap(divisibilityList);
  const survivalMap = buildClearRankingMap(survivalList);
  const levelMap = buildClearRankingMap(levelList);
  const rows = [];
  let usersIndexDirty = false;
  let trainingRecomputed = 0;

  users.forEach((u) => {
    if (!u || !u.username) return;
    const username = u.username;
    const hasScopedRuns = Object.prototype.hasOwnProperty.call(runsByUser, username);
    const runs = hasScopedRuns ? runsByUser[username] || [] : [];
    const lastTs = Number(u.lastGameTs) || latestRunTsFromRuns(runs);
    const createdAt = Number(u.createdAt) || 0;
    const daysOff = computeDaysOffline(lastTs, nowMs);
    let practiceSec30 = null;
    if (hasScopedRuns) {
      overviewUserIndex.recomputePracticeSecFromRuns(u, runs, nowMs);
      overviewUserIndex.recomputeSpecialBestPlayedFromRuns(u, runs);
      practiceSec30 = overviewUserIndex.countPracticeSecLast30FromUser(u, nowMs);
      usersIndexDirty = true;
    } else if (overviewUserIndex.hasPracticeSecIndex(u)) {
      practiceSec30 = overviewUserIndex.countPracticeSecLast30FromUser(u, nowMs);
      if (u.practiceSecLast30 !== practiceSec30) {
        u.practiceSecLast30 = practiceSec30;
        usersIndexDirty = true;
      }
    } else if (typeof u.practiceSecLast30 === "number" && Number.isFinite(u.practiceSecLast30)) {
      practiceSec30 = Math.max(0, Math.floor(u.practiceSecLast30));
    }
    const levelP = formatLevelChallengeProgress(u, runs, levelMap[username]);
    const survivalP = formatSurvivalProgress(u, runs, survivalMap[username]);
    let trainingP;
    const cohortStale =
      recomputeTrainingIfCohortStale &&
      overviewUserIndex.isTrainingFluentCohortStale(u, cohortBuiltAt);
    const shouldLiveHeat =
      computeTrainingHeat || (cohortStale && Array.isArray(runs));

    let liveClearEstimateSec = null;
    if (shouldLiveHeat && HM) {
      trainingP = formatTrainingProgress(runs, cohort, capMs, HM, todayKey);
      const liveCount =
        trainingP && trainingP.fluentCount != null && Number.isFinite(Number(trainingP.fluentCount))
          ? Number(trainingP.fluentCount)
          : 0;
      liveClearEstimateSec =
        trainingP && trainingP.clearEstimateSec != null ? trainingP.clearEstimateSec : null;
      if (!trainingP || trainingP.fluentCount == null) {
        trainingP = {
          text: "0/16",
          mode: "",
          reason: "流畅掌握 0/16",
          fluentCount: 0,
          fluentDenom: 16,
          clearEstimateSec: null,
          levelCount: 16,
        };
        liveClearEstimateSec = null;
      }
      const liveDenom =
        trainingP && trainingP.fluentDenom != null && Number.isFinite(Number(trainingP.fluentDenom))
          ? Number(trainingP.fluentDenom)
          : 16;
      if (overviewUserIndex.setTrainingFluentCount(u, liveCount, cohortBuiltAt, liveDenom)) {
        usersIndexDirty = true;
      }
      if (overviewUserIndex.setLevelClearEstimateSec(u, liveClearEstimateSec)) {
        usersIndexDirty = true;
      }
      if (cohortStale) {
        trainingRecomputed += 1;
        if (trainingP.reason) {
          trainingP.reason = trainingP.reason + "（常模更新后重算）";
        }
      }
    } else if (
      typeof u.trainingFluentCount === "number" &&
      Number.isFinite(u.trainingFluentCount)
    ) {
      const denom =
        u.trainingFluentDenom != null && Number.isFinite(Number(u.trainingFluentDenom))
          ? Math.max(16, Math.floor(Number(u.trainingFluentDenom)))
          : 16;
      const fc = Math.max(0, Math.min(denom, Math.floor(u.trainingFluentCount)));
      trainingP = {
        text: fc + "/" + denom,
        mode: "",
        reason: "流畅掌握 " + fc + "/" + denom + "（账号索引）",
        fluentCount: fc,
        fluentDenom: denom,
        levelCount: denom,
      };
    } else {
      trainingP = { text: null, mode: "", reason: "", fluentCount: null, fluentDenom: 16, levelCount: 16 };
    }

    let clearEstSec = null;
    if (liveClearEstimateSec != null && Number.isFinite(Number(liveClearEstimateSec))) {
      clearEstSec = Math.max(1, Math.round(Number(liveClearEstimateSec)));
    } else if (
      typeof u.levelClearEstimateSec === "number" &&
      Number.isFinite(u.levelClearEstimateSec) &&
      u.levelClearEstimateSec > 0
    ) {
      clearEstSec = Math.max(1, Math.round(Number(u.levelClearEstimateSec)));
    } else if (heatmapCache) {
      const peeked = overviewUserIndex.peekLevelClearEstimateFromHeatCache(
        username,
        heatmapCache
      );
      if (peeked.ok) {
        if (
          peeked.clearEstimateSec != null &&
          Number.isFinite(Number(peeked.clearEstimateSec)) &&
          Number(peeked.clearEstimateSec) > 0
        ) {
          clearEstSec = Math.max(1, Math.round(Number(peeked.clearEstimateSec)));
        }
        if (overviewUserIndex.setLevelClearEstimateSec(u, peeked.clearEstimateSec)) {
          usersIndexDirty = true;
        }
      }
    }
    const psUnlocked =
      typeof u.levelPerfectSquareUnlockedMax === "number"
        ? u.levelPerfectSquareUnlockedMax
        : typeof u.levelPerfectSquareCurrentLevel === "number"
          ? u.levelPerfectSquareCurrentLevel
          : 0;
    const decUnlocked =
      typeof u.levelDecimalUnlockedMax === "number"
        ? u.levelDecimalUnlockedMax
        : typeof u.levelDecimalCurrentLevel === "number"
          ? u.levelDecimalCurrentLevel
          : 0;
    const expUnlocked =
      typeof u.levelExpandBracketsUnlockedMax === "number"
        ? u.levelExpandBracketsUnlockedMax
        : typeof u.levelExpandBracketsCurrentLevel === "number"
          ? u.levelExpandBracketsCurrentLevel
          : 0;
    const divUnlocked =
      typeof u.levelDivisibilityUnlockedMax === "number"
        ? u.levelDivisibilityUnlockedMax
        : typeof u.levelDivisibilityCurrentLevel === "number"
          ? u.levelDivisibilityCurrentLevel
          : 0;
    const fmUnlocked =
      typeof u.levelFactorsMultiplesUnlockedMax === "number"
        ? u.levelFactorsMultiplesUnlockedMax
        : typeof u.levelFactorsMultiplesCurrentLevel === "number"
          ? u.levelFactorsMultiplesCurrentLevel
          : 0;
    const psPlayed = overviewUserIndex.readSpecialBestPlayed(u, "perfectSquare");
    const decPlayed = overviewUserIndex.readSpecialBestPlayed(u, "decimal");
    const expPlayed = overviewUserIndex.readSpecialBestPlayed(u, "expandBrackets");
    const divPlayed = overviewUserIndex.readSpecialBestPlayed(u, "divisibility");
    const fmPlayed = overviewUserIndex.readSpecialBestPlayed(u, "factorsMultiples");
    const primeEntry = primeMap[username];
    const psP = formatSpecialModeProgress(psPlayed, PS_MAX_LEVEL, "L", psUnlocked);
    const decP = formatSpecialModeProgress(decPlayed, DECIMAL_MAX_LEVEL, "D", decUnlocked);
    const expP = formatSpecialModeProgress(expPlayed, EXPAND_MAX_LEVEL, "L", expUnlocked);
    const divP = formatDivisibilityProgress(divPlayed, divUnlocked, divPerfectMap[username]);
    const fmP = formatSpecialModeProgress(fmPlayed, FM_MAX_LEVEL, "Y", fmUnlocked);
    const memInstant = bestMemorySpan(u, runs, "instant");
    const memWorking = bestMemorySpan(u, runs, "working");

    rows.push({
      username,
      nickname: typeof u.nickname === "string" ? u.nickname.trim() : "",
      grade: u.grade != null ? u.grade : null,
      gradeLabel: formatGradeLabel(u.grade),
      gradeSort: gradeSortKey(u.grade),
      adminNote: typeof u.adminNote === "string" ? u.adminNote.trim() : "",
      isVip: u.isVip === true,
      lastGameTs: lastTs > 0 ? lastTs : 0,
      createdAt: createdAt > 0 ? createdAt : 0,
      daysOffline: daysOff,
      practiceSecLast30: practiceSec30,
      practiceDurationLast30:
        practiceSec30 != null ? formatPracticeDurationHm(practiceSec30) : null,
      levelProgress: levelP.text,
      levelProgressSort: levelP.sortKey,
      levelRankSec: levelP.rankSec,
      levelClearEstimate: clearEstSec != null ? formatCompactRunTime(clearEstSec) : null,
      levelClearEstimateSec: clearEstSec,
      levelClearEstimateSort: clearEstSec != null ? 1e6 - clearEstSec : null,
      survivalProgress: survivalP.text,
      survivalProgressSort: survivalP.sortKey,
      survivalRankSec: survivalP.rankSec,
      trainingProgress: trainingP.text,
      trainingProgressSort: trainingProgressSortKey(trainingP),
      trainingMode: trainingP.mode,
      trainingReason: trainingP.reason,
      memoryInstantProgress: memInstant != null ? String(memInstant) : null,
      memoryInstantProgressSort: memInstant != null ? memInstant : -1,
      memoryWorkingProgress: memWorking != null ? String(memWorking) : null,
      memoryWorkingProgressSort: memWorking != null ? memWorking : -1,
      primeProgress: primeEntry ? formatCompactRunTime(primeEntry.survivalTimeSec) : null,
      primeProgressSec: primeEntry ? Number(primeEntry.survivalTimeSec) || null : null,
      divisibilityProgress: divP.text,
      divisibilityProgressSort: divP.sortKey,
      divisibilityPerfectSec: divP.perfectSec,
      factorsMultiplesProgress: fmP.text,
      factorsMultiplesProgressSort: fmP.sortKey,
      perfectSquareProgress: psP.text,
      perfectSquareProgressSort: psP.sortKey,
      decimalProgress: decP.text,
      decimalProgressSort: decP.sortKey,
      expandProgress: expP.text,
      expandProgressSort: expP.sortKey,
    });
  });

  return {
    rows,
    usersIndexDirty,
    trainingRecomputed,
  };
}

function latestRunTsFromRuns(runs) {
  if (!Array.isArray(runs) || runs.length === 0) return 0;
  let max = 0;
  runs.forEach((r) => {
    const t = Number(r && r.ts) || 0;
    if (t > max) max = t;
  });
  return max;
}

module.exports = {
  buildStudentOverviewRows,
  formatGradeLabel,
  formatCompactRunTime,
  formatPracticeDurationHm,
  computeDaysOffline,
  computeDaysActiveLast30,
  computePracticeSecLast30,
  chinaTodayKey,
  chinaDateKeyFromTs,
  daysBetweenDateKeys,
};
