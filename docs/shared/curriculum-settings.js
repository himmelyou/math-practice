/**
 * 课程年级设置：每关「同步年级」+「难度」+「进度外」。
 * prior：学员年级 < 同步 → 超前；= → 同步；> → 已学。
 * 难度 0–9（空=0）；练习建议 rem = 同步年级 + 难度/10（越小越简单）。
 * outOfPath（进度外）：任意年级不进任务推送，仅自选。
 * 关卡同步年级不含成人；成人只用于学员年级。
 * 默认预填与管理端「恢复默认」同源；线上权威以磁盘 settings 为准。
 * 练习建议 prior 勿再维护平行年级表（见《练习建议规则说明》课表快照）。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  if (root) root.JmlCurriculumSettings = api;
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : this, function () {
  var SCHEMA_VERSION = 3;

  var GRADE_OPTIONS = [{ value: 0, label: "学前" }];
  var _g;
  for (_g = 1; _g <= 12; _g += 1) GRADE_OPTIONS.push({ value: _g, label: String(_g) });
  GRADE_OPTIONS.push({ value: 13, label: "成人" });

  /** 关卡同步年级：学前 + 1–12；不含成人 */
  var CURRICULUM_GRADE_OPTIONS = GRADE_OPTIONS.filter(function (opt) {
    return opt.value <= 12;
  });

  function stripLevelPrefix(name) {
    return String(name || "")
      .replace(/^第\s*\d+\s*级\s*·\s*/, "")
      .replace(/^L\d+\s*·\s*/, "")
      .replace(/^D\d+\s*·\s*/, "")
      .replace(/^Z\d+\s*·\s*/, "")
      .replace(/^Y\d+\s*·\s*/, "")
      .trim();
  }

  function row(code, levelIndex, syncGrade, outOfPath, descZhHant, descEn) {
    return {
      code: code,
      levelIndex: levelIndex,
      syncGrade: syncGrade,
      difficulty: 0,
      outOfPath: !!outOfPath,
      descZhHant: descZhHant || "",
      descEn: descEn || "",
    };
  }

  /**
   * 预填：与线上管理端 settings 对齐的同步年级 / 进度外（缺覆盖时兜底）。
   * 权威仍以磁盘/管理端为准；「恢复默认」回此表。
   */
  var DEFAULT_CURRICULUM = {
    arithmetic: [
      row("L1", 0, 0, false, "一位数加法入门", "Single-digit addition intro"),
      row("L2", 1, 0, false, "20 以内加法", "Addition within 20"),
      row("L3", 2, 0, false, "一位数加减混合", "Single-digit mixed addition and subtraction"),
      row("L4", 3, 0, false, "两位数加减基础", "Two-digit addition and subtraction basics"),
      row("L5", 4, 1, false, "两位数加一位数/整十数", "Two-digit plus one-digit or tens"),
      row("L6", 5, 1, false, "两位数减一位数/整十数", "Two-digit minus one-digit or tens"),
      row("L7", 6, 1, false, "两位数加两位数（进位）", "Two-digit plus two-digit (with carrying)"),
      row("L8", 7, 1, false, "两位数减两位数（退位）", "Two-digit minus two-digit (with borrowing)"),
      row("L9", 8, 1, false, "两位数加减混合", "Two-digit mixed addition and subtraction"),
      row("L10", 9, 2, false, "乘法口诀基础", "Multiplication table basics"),
      row("L11", 10, 2, false, "两位除一位整除", "Two-digit divided by one-digit (exact)"),
      row("L12", 11, 2, false, "两位数加两位数（结果超100）", "Two-digit plus two-digit (sum over 100)"),
      row("L13", 12, 3, false, "两位乘一位", "Two-digit times one-digit"),
      row("L14", 13, 3, false, "两位乘一位的逆运算", "Inverse of two-digit times one-digit"),
      row("L15", 14, 3, false, "不带括号的四则运算", "Four operations without parentheses"),
      row("L16", 15, 3, false, "带括号的四则运算", "Four operations with parentheses"),
      row("L17", 16, 3, false, "三位数减两位数", "Three-digit minus two-digit"),
      row("L18", 17, 4, false, "最高四位数加减", "Up to four-digit addition and subtraction"),
      row("L19", 18, 4, false, "三位数 ×2/5/25/125", "Three-digit ×2/5/25/125 shortcuts"),
      row("L20", 19, 4, false, "巧算括号", "Clever brackets / distributive shortcuts"),
    ],
    decimal: [
      row("D1", 0, 3, false, "一位小数与整数混合加减", "1-decimal mixed with integers"),
      row("D2", 1, 4, false, "一位与两位小数混合加减", "1- and 2-decimal mixed add/sub"),
      row("D3", 2, 4, false, "乘或除以 10ⁿ", "× or ÷ by powers of 10"),
      row("D4", 3, 5, false, "小数乘除一位整数", "Decimal ×÷ one-digit integer"),
      row("D5", 4, 5, false, "单位分数与小数互化", "Unit fractions ↔ decimals"),
      row("D6", 5, 5, false, "小数乘除小数", "Decimal ×÷ decimal"),
    ],
    perfectSquare: [
      row("L1", 0, 3, false, "2～11 的平方", "Squares 2–11"),
      row("L2", 1, 4, true, "2～20 的平方", "Squares 2–20"),
      row("L3", 2, 5, true, "2～30 的平方", "Squares 2–30"),
      row("L4", 3, 4, false, "2/3/5 质因数的幂", "Powers of 2/3/5 prime factors"),
    ],
    divisibility: [
      row("Z1", 0, 3, false, "2 与 5 的整除", "Divisible by 2 and 5"),
      row("Z2", 1, 3, false, "3 与 9 的整除", "Divisible by 3 and 9"),
      row("Z3", 2, 4, false, "4 与 8 的整除", "Divisible by 4 and 8"),
      row("Z4", 3, 4, false, "6 与 12 的整除", "Divisible by 6 and 12"),
    ],
    factorsMultiples: [
      row("Y0", -1, 4, false, "质数合数", "Primes and composites"),
      row("Y1", 0, 4, false, "因数分解填空", "Factor fill-in"),
      row("Y2", 1, 4, false, "倍乘填空", "Multiple fill-in"),
      row("Y3", 2, 4, false, "最大公因数 · 入门", "GCF · intro"),
      row("Y4", 3, 4, false, "最小公倍数 · 入门", "LCM · intro"),
      row("Y5", 4, 5, false, "最大公因数 · 进阶", "GCF · advanced"),
      row("Y6", 5, 5, false, "最小公倍数 · 进阶", "LCM · advanced"),
    ],
    expandBrackets: [
      row("L1", 0, 4, false, "一层括号（整数）", "One-layer brackets (integers)"),
      row("L2", 1, 5, false, "乘除去括号", "Expand with ×÷"),
      row("L3", 2, 6, false, "分配并算积", "Distribute and evaluate"),
      row("L4", 3, 7, false, "分配并算积（进阶）", "Distribute and evaluate (advanced)"),
      row("L5", 4, 7, false, "两括号相乘", "Product of two brackets"),
    ],
  };

  var MODE_META_UI = [
    { id: "arithmetic", label: "四则运算", open: true },
    { id: "decimal", label: "小数", open: false },
    { id: "perfectSquare", label: "平方数", open: false },
    { id: "divisibility", label: "整除", open: false },
    { id: "factorsMultiples", label: "因数倍数", open: false },
    { id: "expandBrackets", label: "拆括号", open: false },
  ];

  function cloneRow(r) {
    return {
      code: r.code,
      levelIndex: r.levelIndex,
      syncGrade: r.syncGrade,
      difficulty: clampDifficulty(r && r.difficulty),
      outOfPath: !!r.outOfPath,
      descZhHant: r.descZhHant || "",
      descEn: r.descEn || "",
    };
  }

  function defaultCurriculum() {
    var out = {};
    MODE_META_UI.forEach(function (m) {
      out[m.id] = (DEFAULT_CURRICULUM[m.id] || []).map(cloneRow);
    });
    return out;
  }

  function clampGrade(g) {
    var n = Math.floor(Number(g));
    if (!Number.isFinite(n)) return null;
    if (n < 0) return 0;
    if (n > 13) return 13;
    return n;
  }

  /** 关卡同步年级：0–12；成人 13 按 12 处理 */
  function clampSyncGrade(g) {
    var n = clampGrade(g);
    if (n == null) return null;
    if (n > 12) return 12;
    return n;
  }

  /** 难度 0–9；空/非法当 0 */
  function clampDifficulty(d) {
    if (d == null || d === "") return 0;
    var n = Math.floor(Number(d));
    if (!Number.isFinite(n) || n < 0) return 0;
    if (n > 9) return 9;
    return n;
  }

  /** rem = 同步年级 + 难度/10 */
  function remOf(syncGrade, difficulty) {
    var g = clampSyncGrade(syncGrade);
    if (g == null) g = 0;
    return g + clampDifficulty(difficulty) / 10;
  }

  function mergeRow(def, src) {
    var out = cloneRow(def);
    if (!src || typeof src !== "object") return out;
    if (src.syncGrade != null && src.syncGrade !== "") {
      var sg = clampSyncGrade(src.syncGrade);
      if (sg != null) out.syncGrade = sg;
    }
    if (Object.prototype.hasOwnProperty.call(src, "difficulty")) {
      out.difficulty = clampDifficulty(src.difficulty);
    }
    if (typeof src.outOfPath === "boolean") out.outOfPath = src.outOfPath;
    else if (typeof src.blocked === "boolean") out.outOfPath = src.blocked;
    if (typeof src.descZhHant === "string") out.descZhHant = src.descZhHant.trim();
    else if (typeof src.desc === "string" && src.desc.trim()) out.descZhHant = src.desc.trim();
    if (typeof src.descEn === "string") out.descEn = src.descEn.trim();
    return out;
  }

  function indexByLevel(rows) {
    var map = Object.create(null);
    (rows || []).forEach(function (r) {
      if (!r) return;
      map[String(r.levelIndex)] = r;
    });
    return map;
  }

  /**
   * 合并磁盘/请求体 → 完整 curriculum。
   * 兼容旧版仅有 levels[]（四则说明 + upgradeAccuracy）。
   */
  function normalize(raw) {
    var base = defaultCurriculum();
    var src = raw && typeof raw === "object" ? raw : {};
    var cur = src.curriculum && typeof src.curriculum === "object" ? src.curriculum : null;

    if (cur) {
      MODE_META_UI.forEach(function (m) {
        var defs = DEFAULT_CURRICULUM[m.id] || [];
        var saved = Array.isArray(cur[m.id]) ? cur[m.id] : [];
        var byIdx = indexByLevel(saved);
        base[m.id] = defs.map(function (def) {
          return mergeRow(def, byIdx[String(def.levelIndex)] || saved[def.levelIndex]);
        });
      });
    }

    // 旧 levels：补四则说明（不覆盖已有 curriculum 说明，仅当对应字段仍是默认时可被旧数据覆盖）
    var legacy = Array.isArray(src.levels) ? src.levels : [];
    if (legacy.length) {
      base.arithmetic = base.arithmetic.map(function (def, i) {
        var leg = legacy[i];
        if (!leg) return def;
        var merged = cloneRow(def);
        if (typeof leg.descZhHant === "string" && leg.descZhHant.trim()) {
          merged.descZhHant = leg.descZhHant.trim();
        } else if (typeof leg.desc === "string" && leg.desc.trim()) {
          merged.descZhHant = leg.desc.trim();
        }
        if (typeof leg.descEn === "string" && leg.descEn.trim()) {
          merged.descEn = leg.descEn.trim();
        }
        // 若已有 curriculum 块则 sync/outOfPath 已在上面合并；仅旧文件时用默认 sync
        if (!cur && leg.syncGrade != null) {
          var sg = clampSyncGrade(leg.syncGrade);
          if (sg != null) merged.syncGrade = sg;
        }
        if (!cur && Object.prototype.hasOwnProperty.call(leg, "difficulty")) {
          merged.difficulty = clampDifficulty(leg.difficulty);
        }
        if (!cur && typeof leg.outOfPath === "boolean") merged.outOfPath = leg.outOfPath;
        return merged;
      });
    }

    return {
      schemaVersion: SCHEMA_VERSION,
      curriculum: base,
      /** 学员端旧字段：四则说明（无准确率） */
      levels: base.arithmetic.map(function (r) {
        return {
          descZhHant: r.descZhHant,
          descEn: r.descEn,
          syncGrade: r.syncGrade,
          difficulty: r.difficulty,
          outOfPath: r.outOfPath,
        };
      }),
    };
  }

  function findRow(normalized, modeId, levelIndex) {
    var list =
      normalized && normalized.curriculum && Array.isArray(normalized.curriculum[modeId])
        ? normalized.curriculum[modeId]
        : DEFAULT_CURRICULUM[modeId] || [];
    var want = Math.floor(Number(levelIndex));
    var i;
    for (i = 0; i < list.length; i += 1) {
      if (Math.floor(Number(list[i].levelIndex)) === want) return list[i];
    }
    return null;
  }

  /**
   * @returns {"learned"|"current"|"ahead"|"unknown"|"blocked"}
   */
  function priorFromSync(grade, syncGrade) {
    if (grade === null || grade === undefined || grade === "") return "unknown";
    var g = Number(grade);
    if (!Number.isInteger(g) || g < 0 || g > 13) return "unknown";
    var sync = clampSyncGrade(syncGrade);
    if (sync == null) return "unknown";
    if (g < sync) return "ahead";
    if (g === sync) return "current";
    return "learned";
  }

  function modePrior(normalized, modeId, grade, levelIndex) {
    var row = findRow(normalized, modeId, levelIndex);
    if (!row) return "blocked";
    if (row.outOfPath) return "blocked";
    return priorFromSync(grade, row.syncGrade);
  }

  function arithPrior(normalized, grade, levelIndex) {
    return modePrior(normalized, "arithmetic", grade, levelIndex);
  }

  function gradeLabel(g) {
    var n = clampGrade(g);
    if (n == null) return "";
    var i;
    for (i = 0; i < GRADE_OPTIONS.length; i += 1) {
      if (GRADE_OPTIONS[i].value === n) return GRADE_OPTIONS[i].label;
    }
    return String(n);
  }

  function curriculumRem(normalized, modeId, levelIndex) {
    var row = findRow(normalized, modeId, levelIndex);
    if (!row) return remOf(0, 0);
    return remOf(row.syncGrade, row.difficulty);
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    GRADE_OPTIONS: GRADE_OPTIONS,
    CURRICULUM_GRADE_OPTIONS: CURRICULUM_GRADE_OPTIONS,
    MODE_META_UI: MODE_META_UI,
    DEFAULT_CURRICULUM: DEFAULT_CURRICULUM,
    defaultCurriculum: defaultCurriculum,
    normalize: normalize,
    findRow: findRow,
    priorFromSync: priorFromSync,
    modePrior: modePrior,
    arithPrior: arithPrior,
    gradeLabel: gradeLabel,
    clampDifficulty: clampDifficulty,
    clampSyncGrade: clampSyncGrade,
    remOf: remOf,
    curriculumRem: curriculumRem,
    stripLevelPrefix: stripLevelPrefix,
  };
});
