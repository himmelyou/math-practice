/**
 * 真月报汇总：当月练习量 + 快照 progress/热图差分（仅变化项）。
 * 不含徽章、不含训练熟悉格数。
 */
const {
  buildProgressSnapshot,
  buildOneCategorySlim,
  categoryIdFromRunMode,
} = require("./monthly-snapshot");
const { cappedPracticeDurationSec } = require("./overview-user-index");

const PROGRESS_MODES = [
  { key: "level", zh: "闯关", unlockOrdinal: true },
  { key: "survival", zh: "生存", unlockOrdinal: true },
  { key: "prime", zh: "质数", timedOnly: true },
  { key: "perfectSquare", zh: "平方数", unlockOrdinal: true },
  { key: "divisibility", zh: "整除", unlockOrdinal: true },
  { key: "factorsMultiples", zh: "因数倍数", unlockOrdinal: true },
  { key: "decimal", zh: "小数", unlockOrdinal: true },
  { key: "expandBrackets", zh: "拆括号", unlockOrdinal: true },
];

const MIX_BUCKETS = [
  { id: "arithmetic", zh: "四则运算", en: "Arithmetic", modes: ["survival", "level", "training"] },
  { id: "perfectSquare", zh: "平方数", en: "Perfect squares", modes: ["perfectsquare"] },
  { id: "divisibility", zh: "整除", en: "Divisibility", modes: ["divisibility"] },
  { id: "factorsMultiples", zh: "因数倍数", en: "Factors & multiples", modes: ["factorsmultiples"] },
  { id: "decimal", zh: "小数运算", en: "Decimals", modes: ["decimal"] },
  { id: "other", zh: "其他", en: "Other", modes: null },
];

/** 热图/突破用等级短名（与学员端文案对齐，去掉「第 n 级 ·」前缀后展示） */
const HEAT_LEVEL_NAMES = {
  arithmetic: [
    "一位数加法入门",
    "一位数加法进阶",
    "一位数加减混合",
    "两位数加减基础",
    "两位数加一位数/整十数",
    "两位数减一位数/整十数",
    "两位数加两位数（进位）",
    "两位数减两位数（退位）",
    "两位数加减混合",
    "乘法口诀基础",
    "两位除一位整除",
    "两位数加两位数（结果超100）",
    "两位乘一位",
    "两位乘一位的逆运算",
    "不带括号的四则运算",
    "带括号的四则运算",
    "三位数减两位数",
    "最高四位数加减",
    "三位数 ×2/5/25/125",
    "巧算括号",
  ],
  perfectSquare: ["2～11 的平方", "2～20 的平方", "2～30 的平方", "2/3/5 质因数的幂"],
  divisibility: ["2 与 5 的整除", "3 与 9 的整除", "4 与 8 的整除", "6 与 12 的整除"],
  factorsMultiples: [
    "因数分解填空",
    "倍乘填空",
    "最大公因数 · 入门",
    "最小公倍数 · 入门",
    "最大公因数 · 进阶",
    "最小公倍数 · 进阶",
  ],
  decimal: [
    "一位小数与整数混合加减",
    "一位与两位小数混合加减",
    "乘或除以 10ⁿ",
    "小数乘除一位整数",
    "单位分数与小数互化",
    "小数乘除小数",
  ],
};

const EXPAND_LEVEL_NAMES = ["入门", "进阶", "提高", "综合", "挑战"];

function normalizeMode(mode) {
  return String(mode || "")
    .toLowerCase()
    .replace(/[_-]/g, "");
}

function emptyMark() {
  return { stage: "none", label: null, levelIndex: null, timeSec: null };
}

function asMark(raw) {
  if (!raw || typeof raw !== "object") return emptyMark();
  const stage = String(raw.stage || "none");
  if (stage === "none") return emptyMark();
  return {
    stage: stage,
    label: raw.label != null ? String(raw.label) : null,
    levelIndex: Number.isFinite(Number(raw.levelIndex)) ? Math.floor(Number(raw.levelIndex)) : null,
    timeSec: Number.isFinite(Number(raw.timeSec)) ? Math.floor(Number(raw.timeSec)) : null,
  };
}

function markLabel(m) {
  const mark = asMark(m);
  if (mark.stage === "none") return "—";
  if (mark.label) return mark.label;
  if (mark.stage === "cleared") return "通关";
  if (mark.stage === "timed" && mark.timeSec != null) return mark.timeSec + "s";
  if (mark.stage === "climbing" && mark.levelIndex != null) return "L" + (mark.levelIndex + 1);
  return "—";
}

function markRank(m) {
  const mark = asMark(m);
  if (mark.stage === "none") return 0;
  if (mark.stage === "climbing") return 1000 + (mark.levelIndex == null ? 0 : mark.levelIndex);
  if (mark.stage === "cleared") return 10000;
  if (mark.stage === "timed") {
    const sec = mark.timeSec == null ? 999999 : mark.timeSec;
    return 20000 - Math.min(sec, 19999);
  }
  return 0;
}

function marksDiffer(a, b) {
  return markRank(a) !== markRank(b) || markLabel(a) !== markLabel(b);
}

function chinaDayFromTs(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(n));
  } catch (e) {
    return new Date(n).toISOString().slice(0, 10);
  }
}

function chinaMonthKeyFromTs(ts) {
  const day = chinaDayFromTs(ts);
  return day ? day.slice(0, 7) : "";
}

function monthLabelZh(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return String(monthKey || "");
  return monthKey.slice(0, 4) + "年" + Number(monthKey.slice(5, 7)) + "月";
}

function monthLabelEn(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ""))) return String(monthKey || "");
  const names = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  return names[Number(monthKey.slice(5, 7)) - 1] + " " + monthKey.slice(0, 4);
}

function formatDurationZh(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  if (s < 60) return s + "秒";
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r > 0 ? m + "分" + r + "秒" : m + "分钟";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return mm > 0 ? h + "小时" + mm + "分" : h + "小时";
}

function formatCompactRunTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? m + "m " + r + "s" : m + "m";
}

function mixBucketId(mode) {
  const m = normalizeMode(mode);
  if (m === "memorytraining") return null;
  for (let i = 0; i < MIX_BUCKETS.length; i++) {
    const b = MIX_BUCKETS[i];
    if (b.modes && b.modes.indexOf(m) >= 0) return b.id;
  }
  return "other";
}

function buildHabit(runsInMonth, opts) {
  opts = opts || {};
  const daySet = Object.create(null);
  const counts = Object.create(null);
  MIX_BUCKETS.forEach(function (b) {
    counts[b.id] = 0;
  });
  let runs = 0;
  let durationSec = 0;
  (runsInMonth || []).forEach(function (r) {
    if (!r || r.comboOnly === true) return;
    if (normalizeMode(r.mode) === "memorytraining") return;
    runs += 1;
    const day = chinaDayFromTs(r.ts);
    if (day) daySet[day] = true;
    const id = mixBucketId(r.mode);
    if (id) counts[id] = (counts[id] || 0) + 1;
    const sec = cappedPracticeDurationSec(r.survivalTimeSec);
    if (sec > 0) durationSec += sec;
  });
  const activeDays = Object.keys(daySet).length;
  const mix = [];
  if (runs > 0) {
    MIX_BUCKETS.forEach(function (b) {
      const n = counts[b.id] || 0;
      if (n <= 0) return;
      mix.push({
        zh: b.zh,
        en: b.en,
        pct: Math.round((n / runs) * 100),
        runs: n,
      });
    });
  }
  const tasksDone = Math.max(0, Math.floor(Number(opts.tasksDone) || 0));
  return {
    activeDays: activeDays,
    runs: runs,
    tasksDone: tasksDone,
    durationSec: durationSec,
    durationLabel: formatDurationZh(durationSec),
    mix: mix,
  };
}

function levelNameForMode(modeKey, levelIndex) {
  const li = Math.max(0, Math.floor(Number(levelIndex) || 0));
  if (modeKey === "level" || modeKey === "survival") {
    return HEAT_LEVEL_NAMES.arithmetic[li] || "";
  }
  if (modeKey === "perfectSquare") return HEAT_LEVEL_NAMES.perfectSquare[li] || "";
  if (modeKey === "divisibility") return HEAT_LEVEL_NAMES.divisibility[li] || "";
  if (modeKey === "factorsMultiples") return HEAT_LEVEL_NAMES.factorsMultiples[li] || "";
  if (modeKey === "decimal") return HEAT_LEVEL_NAMES.decimal[li] || "";
  if (modeKey === "expandBrackets") return EXPAND_LEVEL_NAMES[li] || "";
  return "";
}

function cleanLevelTitle(name) {
  return String(name || "")
    .replace(/^第\s*\d+\s*级\s*·\s*/, "")
    .replace(/^Y\d+\s*·\s*/, "")
    .replace(/^Z\d+\s*·\s*/, "")
    .replace(/^D\d+\s*·\s*/, "")
    .replace(/^L\d+\s*·\s*/, "")
    .replace(/\s*·\s*/g, "")
    .trim();
}

function heatCellTitle(catId, levelIndex) {
  const names = HEAT_LEVEL_NAMES[catId];
  const li = Math.max(0, Math.floor(Number(levelIndex) || 0));
  if (names && names[li]) return cleanLevelTitle(names[li]);
  const prefix = catId === "decimal" ? "小数" : catId === "divisibility" ? "整除" : "";
  return prefix + "第" + (li + 1) + "级";
}

/** 「新的突破」说明句（仅进步/变化项） */
function buildBreakthroughs(priorProgress, currentProgress) {
  const prior = priorProgress && typeof priorProgress === "object" ? priorProgress : {};
  const cur = currentProgress && typeof currentProgress === "object" ? currentProgress : {};
  const out = [];
  PROGRESS_MODES.forEach(function (meta) {
    const a = asMark(prior[meta.key]);
    const b = asMark(cur[meta.key]);
    if (!marksDiffer(a, b)) return;
    if (markRank(b) < markRank(a)) return; // 回退不写进「突破」

    if (b.stage === "timed") {
      const shortened =
        a.stage === "timed" &&
        a.timeSec != null &&
        b.timeSec != null &&
        b.timeSec < a.timeSec
          ? formatDurationZh(a.timeSec - b.timeSec)
          : "";
      if (shortened) {
        if (meta.key === "level") out.push({ zh: "闯关用时缩短了 " + shortened });
        else if (meta.key === "survival") out.push({ zh: "生存用时缩短了 " + shortened });
        else if (meta.key === "prime") out.push({ zh: "质数用时缩短了 " + shortened });
        else if (meta.key === "divisibility") out.push({ zh: "整除用时缩短了 " + shortened });
        else out.push({ zh: meta.zh + "用时缩短了 " + shortened });
      } else if (meta.key === "level") {
        out.push({ zh: "闯关通关" });
      } else if (meta.key === "survival") {
        out.push({ zh: "生存通关" });
      } else if (meta.key === "prime") {
        out.push({ zh: "质数达人上榜" });
      } else if (meta.key === "divisibility") {
        out.push({ zh: "整除零错通关" });
      } else {
        out.push({ zh: meta.zh + "通关" });
      }
      return;
    }
    if (b.stage === "cleared") {
      out.push({ zh: meta.zh + "通关" });
      return;
    }
    if (b.stage === "climbing" && b.levelIndex != null) {
      const ord = b.levelIndex + 1;
      const title = cleanLevelTitle(levelNameForMode(meta.key, b.levelIndex));
      if (meta.unlockOrdinal) {
        out.push({
          zh: title
            ? meta.zh + "解锁第" + ord + "级：" + title
            : meta.zh + "解锁第" + ord + "级",
        });
      } else {
        out.push({ zh: meta.zh + "推进至第" + ord + "级" });
      }
    }
  });
  return out;
}

function cellMap(heatmap) {
  const map = Object.create(null);
  const heat = heatmap && typeof heatmap === "object" ? heatmap : {};
  Object.keys(heat).forEach(function (catId) {
    const block = heat[catId];
    const cells = block && Array.isArray(block.cells) ? block.cells : [];
    cells.forEach(function (c) {
      if (!c || !c.active) return;
      const li = Math.max(0, Math.floor(Number(c.levelIndex) || 0));
      map[catId + ":" + li] = c;
    });
  });
  return map;
}

function cellIsAccurate(c) {
  return !!(c && (c.accurate === true || (c.p != null && Number(c.p) >= 0.95)));
}

function cellHasSample(c) {
  return !!(c && c.active && Math.max(0, Math.floor(Number(c.n) || 0)) > 0);
}

function cellAvgSec(c) {
  if (!c) return null;
  const a = Number(c.avgSec);
  if (Number.isFinite(a) && a > 0) return a;
  const ln = Number(c.meanLnCorrect);
  if (Number.isFinite(ln)) {
    const sec = Math.exp(ln) / 1000;
    if (Number.isFinite(sec) && sec > 0) return sec;
  }
  return null;
}

/** p 为 [0,1] 比例；显示 = round(p×100, 1) */
function formatPct1(p) {
  const n = Number(p);
  if (!Number.isFinite(n)) return null;
  return (Math.round(n * 1000) / 10).toFixed(1).replace(/\.0$/, "");
}

/** 热图选取用栏目难度：高 → 低（补位优先难栏目；与陈列序无关） */
const HEAT_CAT_DIFFICULTY = [
  "decimal",
  "factorsMultiples",
  "divisibility",
  "perfectSquare",
  "arithmetic",
];

/** 热图陈列栏目序：与练习习惯 mix 一致（选出后再排） */
const HEAT_CAT_DISPLAY_ORDER = [
  "arithmetic",
  "perfectSquare",
  "divisibility",
  "factorsMultiples",
  "decimal",
];

function heatCatDifficultyRank(catId) {
  const i = HEAT_CAT_DIFFICULTY.indexOf(catId);
  return i >= 0 ? i : HEAT_CAT_DIFFICULTY.length;
}

function heatCatDisplayRank(catId) {
  const i = HEAT_CAT_DISPLAY_ORDER.indexOf(catId);
  return i >= 0 ? i : HEAT_CAT_DISPLAY_ORDER.length;
}

/**
 * 热图进步：
 * - 准确率：本月末达标，且（从未达标 everAccurate 未立，或上月末无样本）；防达标线上下抖
 * - 速度：两端均达标，本月 bestAvgSec 相对上月 bestAvgSec 提升 ≥3%（防当前均速上下抖）
 * - 选取：五栏目各取有进步的最高等级（最多 5）；主选不足 5 时从剩余进步格按难度补到 5（含同栏目较低档）
 * - 陈列：选取完成后再按项目序聚拢（四则→平方→整除→因倍→小数），栏内等级高→低
 */
function cellBestAvgSec(c) {
  if (!c) return null;
  const b = Number(c.bestAvgSec);
  if (Number.isFinite(b) && b > 0) return b;
  // 旧盘无 best：达标格用当时 avgSec 回退
  if (cellIsAccurate(c)) return cellAvgSec(c);
  return null;
}

function buildHeatmapDiff(priorHeat, currentHeat) {
  const prev = cellMap(priorHeat);
  const cur = cellMap(currentHeat);
  const improved = [];

  Object.keys(cur).forEach(function (key) {
    const c = cur[key];
    const p = prev[key];
    const parts = key.split(":");
    const catId = parts[0];
    const li = Math.max(0, Math.floor(Number(parts[1]) || 0));
    const title = heatCellTitle(catId, li);
    const nowAcc = cellIsAccurate(c);
    const wasAcc = cellIsAccurate(p);
    const priorSample = cellHasSample(p);
    const everBefore = !!(p && p.everAccurate === true);

    // 本月末达标 +（从未达标 OR 上月末无样本）；已达标过且上月有样本再抖回 → 不计
    if (nowAcc && !wasAcc && (!everBefore || !priorSample)) {
      const pctStr = formatPct1(c.p);
      const tip =
        "平均準確率达到" +
        (pctStr != null ? pctStr + "%" : "掌握线") +
        "，已达标";
      improved.push({
        key: key,
        catId: catId,
        levelIndex: li,
        kind: "acc",
        zh: title + "：" + tip,
      });
      return;
    }

    if (nowAcc && wasAcc && priorSample) {
      const oldBest = cellBestAvgSec(p);
      const newBest = cellBestAvgSec(c);
      if (oldBest != null && newBest != null && oldBest > newBest && oldBest > 0) {
        const speedPct = ((oldBest - newBest) / oldBest) * 100;
        if (speedPct >= 3) {
          const pctShow = Math.round(speedPct);
          improved.push({
            key: key,
            catId: catId,
            levelIndex: li,
            kind: "speed",
            zh: title + "：速度提升 " + pctShow + "%",
          });
        }
      }
    }
  });

  // 主选：每栏目取等级最高的一条，按栏目难度排序（选取集合与改陈列前一致）
  const pickedKeys = Object.create(null);
  const primary = [];
  HEAT_CAT_DIFFICULTY.forEach(function (catId) {
    let best = null;
    improved.forEach(function (row) {
      if (row.catId !== catId) return;
      if (!best || row.levelIndex > best.levelIndex) best = row;
    });
    if (best) {
      primary.push(best);
      pickedKeys[best.key] = true;
    }
  });

  const selected = primary.slice();
  // 补足到 5：主选不足且还有剩余进步格时补（可含同栏目较低档；仍按难度序取）
  if (selected.length < 5) {
    const rest = improved
      .filter(function (row) {
        return !pickedKeys[row.key];
      })
      .sort(function (a, b) {
        const cr = heatCatDifficultyRank(a.catId) - heatCatDifficultyRank(b.catId);
        if (cr !== 0) return cr;
        return b.levelIndex - a.levelIndex;
      });
    for (let i = 0; i < rest.length && selected.length < 5; i += 1) {
      selected.push(rest[i]);
      pickedKeys[rest[i].key] = true;
    }
  }

  // 仅陈列重排：不改 selected 集合
  selected.sort(function (a, b) {
    const cr = heatCatDisplayRank(a.catId) - heatCatDisplayRank(b.catId);
    if (cr !== 0) return cr;
    return b.levelIndex - a.levelIndex;
  });

  return {
    improvedCells: improved.length,
    top: selected.map(function (row) {
      return { kind: row.kind, zh: row.zh };
    }),
  };
}

function runsUpToMonth(runs, monthKey) {
  return (runs || []).filter(function (r) {
    const mk = chinaMonthKeyFromTs(r && r.ts);
    return mk && mk <= monthKey;
  });
}

function runsInMonth(runs, monthKey) {
  return (runs || []).filter(function (r) {
    return chinaMonthKeyFromTs(r && r.ts) === monthKey;
  });
}

function synthesizeSnap(runs, monthKey, cohortsByCategory) {
  const cut = runsUpToMonth(runs, monthKey);
  let asOf = 0;
  cut.forEach(function (r) {
    const t = Number(r.ts) || 0;
    if (t > asOf) asOf = t;
  });
  const progress = buildProgressSnapshot({
    user: {},
    runs: cut,
    preferUserUnlock: false,
  });
  const heat = {};
  const seen = Object.create(null);
  cut.forEach(function (r) {
    const cat = categoryIdFromRunMode(r && r.mode);
    if (!cat || seen[cat]) return;
    seen[cat] = true;
    const one = buildOneCategorySlim({
      categoryId: cat,
      runs: cut,
      cohortsByCategory: cohortsByCategory || {},
      nowMs: asOf || Date.now(),
    });
    if (one && one.ok) heat[cat] = one.block;
  });
  return {
    monthKey: monthKey,
    lastRunTs: asOf || null,
    progress: progress,
    heatmap: heat,
    synthesized: true,
  };
}

function buildMonthlyReportPayload(opts) {
  opts = opts || {};
  const username = String(opts.username || "");
  const monthKey = String(opts.monthKey || "");
  const runs = Array.isArray(opts.runs) ? opts.runs : [];
  const cohorts = opts.cohortsByCategory || {};

  const prior = opts.priorSnap && typeof opts.priorSnap === "object" ? opts.priorSnap : null;
  let current = opts.currentSnap && typeof opts.currentSnap === "object" ? opts.currentSnap : null;
  // 无局月无快照：继承上月完整状态（准/速无新局不变），避免合成热图把「缺类」当成首次达标
  if (!current || (!current.progress && !current.heatmap)) {
    if (prior && (prior.heatmap || prior.progress)) {
      current = {
        monthKey: monthKey,
        lastRunTs: prior.lastRunTs || null,
        progress: prior.progress || {},
        heatmap: prior.heatmap || {},
        carriedForward: true,
      };
    } else {
      current = synthesizeSnap(runs, monthKey, cohorts);
    }
  }
  const priorProgress = prior && prior.progress ? prior.progress : {};
  let priorHeat = prior && prior.heatmap ? prior.heatmap : {};
  /** 因倍 Y1/Y2 题型重置：上月若在 2026-12 前，进步对比视作无基线 */
  const priorMonthKey = opts.priorMonthKey != null ? String(opts.priorMonthKey) : "";
  if (priorMonthKey && priorMonthKey < "2026-12" && priorHeat && typeof priorHeat === "object") {
    priorHeat = JSON.parse(JSON.stringify(priorHeat));
    const fm = priorHeat.factorsMultiples;
    if (fm && Array.isArray(fm.cells)) {
      fm.cells = fm.cells.map(function (c) {
        if (!c || typeof c !== "object") return c;
        const li = Math.floor(Number(c.levelIndex));
        if (li !== 0 && li !== 1) return c;
        return Object.assign({}, c, {
          active: false,
          n: 0,
          accurate: false,
          everAccurate: false,
          bestAvgSec: null,
          p: null,
        });
      });
    }
  }

  const habit = buildHabit(runsInMonth(runs, monthKey), {
    tasksDone: opts.tasksDone,
  });
  const breakthroughs = buildBreakthroughs(priorProgress, current.progress || {});
  const heatDiff = buildHeatmapDiff(priorHeat, current.heatmap || {});

  const nicknameRaw = opts.nickname != null ? String(opts.nickname).trim() : "";
  const gradeLabel = formatGradeLabelZh(opts.grade);
  return {
    ok: true,
    /** 仅用于下载/管理端文件名；画布不展示用户名 */
    username: username,
    nickname: nicknameRaw,
    grade: opts.grade != null && opts.grade !== "" ? Number(opts.grade) : null,
    gradeLabel: gradeLabel,
    monthKey: monthKey,
    titleZh: "数感练习月报（" + monthLabelZh(monthKey) + "）",
    titleEn: "Monthly Learning Report · " + monthLabelEn(monthKey),
    baselineMonthKey: opts.priorMonthKey || null,
    currentSynthesized: !!current.synthesized,
    currentCarriedForward: !!current.carriedForward,
    habit: habit,
    milestones: {
      breakthroughsZh: breakthroughs.map(function (b) {
        return b.zh;
      }),
      breakthroughs: breakthroughs,
      /** 兼容旧画布字段 */
      changesZh: breakthroughs.map(function (b) {
        return b.zh;
      }),
    },
    progress: {
      improvedCells: heatDiff.improvedCells,
      top: heatDiff.top,
    },
    noteZh: "",
    noteEn: "",
  };
}

/** 0 学前 · 1–12 年级 · 13 成人；无效返回 "" */
function formatGradeLabelZh(grade) {
  if (grade === null || grade === undefined || grade === "") return "";
  const n = Number(grade);
  if (!Number.isInteger(n) || n < 0 || n > 13) return "";
  if (n === 0) return "学前";
  if (n === 13) return "成人";
  return n + "年级";
}

function createMonthlyReportBuilder(deps) {
  deps = deps || {};
  const snapshotStore = deps.snapshotStore;
  const getUserRuns = deps.getUserRuns;
  const getUserNickname = deps.getUserNickname;
  const getUserGrade = deps.getUserGrade;
  const getTasksDoneInMonth = deps.getTasksDoneInMonth;
  const cohortsByCategory = deps.cohortsByCategory;

  function buildForUser(username, monthKey) {
    const name = String(username || "");
    if (!name || !/^\d{4}-\d{2}$/.test(String(monthKey || ""))) {
      return { ok: false, error: "invalid_args" };
    }
    const runs = typeof getUserRuns === "function" ? getUserRuns(name) : [];
    const currentSnap = snapshotStore ? snapshotStore.getMonth(name, monthKey) : null;
    const priorMonthKey = snapshotStore ? snapshotStore.findPriorMonthKey(name, monthKey) : null;
    const priorSnap = priorMonthKey && snapshotStore ? snapshotStore.getMonth(name, priorMonthKey) : null;
    const cohorts = typeof cohortsByCategory === "function" ? cohortsByCategory() : {};
    const nickname =
      typeof getUserNickname === "function" ? String(getUserNickname(name) || "").trim() : "";
    const grade = typeof getUserGrade === "function" ? getUserGrade(name) : null;
    const tasksDone =
      typeof getTasksDoneInMonth === "function" ? getTasksDoneInMonth(name, monthKey) : 0;
    return buildMonthlyReportPayload({
      username: name,
      nickname: nickname,
      grade: grade,
      monthKey: monthKey,
      runs: runs,
      currentSnap: currentSnap,
      priorSnap: priorSnap,
      priorMonthKey: priorMonthKey,
      cohortsByCategory: cohorts,
      tasksDone: tasksDone,
    });
  }

  return { buildForUser: buildForUser, buildMonthlyReportPayload: buildMonthlyReportPayload };
}

module.exports = {
  createMonthlyReportBuilder,
  buildMonthlyReportPayload,
  buildHabit,
  buildBreakthroughs,
  buildHeatmapDiff,
  PROGRESS_MODES,
};
