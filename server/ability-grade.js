/**
 * 能力年级：任务 prior 用能力年级；真实年级为地板。
 * 新绿 = 已激活，且准≥97.5%、timePct&lt;50（越大越慢）。缺速度按分位 69，不算绿。
 * 进度外不参与。升 G→G+1：syncGrade≤G 全绿，且配置存在 syncGrade=G+1。
 */
const Curriculum = require("../docs/shared/curriculum-settings");

var HEAT_P_YELLOW = 0.975;
var FAST_TIME_PCT = 50;
var MISSING_SPEED_TIME_PCT = 69;
var GRADE_MAX = 13;

function clampGrade(g) {
  var n = Math.floor(Number(g));
  if (!Number.isInteger(n) || n < 0 || n > GRADE_MAX) return null;
  return n;
}

function isGradeSet(g) {
  return clampGrade(g) != null;
}

function roundAccP01(p) {
  if (p == null || !Number.isFinite(Number(p))) return null;
  return Math.round(Number(p) * 1000) / 1000;
}

function isGreenFast(cell) {
  if (!cell || cell.active !== true) return false;
  var pR = roundAccP01(cell.p);
  if (pR == null || pR < HEAT_P_YELLOW) return false;
  var tp =
    cell.timePct != null && Number.isFinite(Number(cell.timePct))
      ? Number(cell.timePct)
      : MISSING_SPEED_TIME_PCT;
  if (tp >= FAST_TIME_PCT) return false;
  return true;
}

function heatCellsByMode(heatPayload) {
  var by =
    heatPayload && heatPayload.byCategory && typeof heatPayload.byCategory === "object"
      ? heatPayload.byCategory
      : {};
  function packCells(id) {
    var pack = by[id];
    return pack && pack.heat && Array.isArray(pack.heat.cells) ? pack.heat.cells : [];
  }
  var fm = by.factorsMultiples;
  return {
    arithmetic: packCells("arithmetic"),
    decimal: packCells("decimal"),
    perfectSquare: packCells("perfectSquare"),
    divisibility: packCells("divisibility"),
    factorsMultiples: packCells("factorsMultiples"),
    factorsMultiplesY0:
      fm && fm.heat && fm.heat.y0 && typeof fm.heat.y0 === "object" ? fm.heat.y0 : null,
    expandBrackets: packCells("expandBrackets"),
  };
}

function cellForRow(heatByMode, modeId, levelIndex) {
  if (modeId === "factorsMultiples" && Math.floor(Number(levelIndex)) === -1) {
    return heatByMode.factorsMultiplesY0 || null;
  }
  var cells = heatByMode[modeId] || [];
  var idx = Math.floor(Number(levelIndex));
  if (!Number.isFinite(idx) || idx < 0) return null;
  return cells[idx] || null;
}

function allCurriculumRows(normalized) {
  var cur = (normalized && normalized.curriculum) || Curriculum.defaultCurriculum();
  var out = [];
  (Curriculum.MODE_META_UI || []).forEach(function (m) {
    (cur[m.id] || []).forEach(function (row) {
      if (!row || row.outOfPath) return;
      out.push({ modeId: m.id, row: row });
    });
  });
  return out;
}

function existsSyncGrade(normalized, syncGrade) {
  var want = clampGrade(syncGrade);
  if (want == null) return false;
  var list = allCurriculumRows(normalized);
  var i;
  for (i = 0; i < list.length; i += 1) {
    if (clampGrade(list[i].row.syncGrade) === want) return true;
  }
  return false;
}

/** syncGrade ≤ G 的非进度外关是否全是热图新绿 */
function allAtOrBelowGreenFast(normalized, heatByMode, abilityG) {
  var g = clampGrade(abilityG);
  if (g == null) return false;
  var list = allCurriculumRows(normalized);
  var i;
  for (i = 0; i < list.length; i += 1) {
    var sync = clampGrade(list[i].row.syncGrade);
    if (sync == null || sync > g) continue;
    var cell = cellForRow(heatByMode, list[i].modeId, list[i].row.levelIndex);
    if (!isGreenFast(cell)) return false;
  }
  return true;
}

function canPromote(normalized, heatByMode, abilityG) {
  var g = clampGrade(abilityG);
  if (g == null || g >= GRADE_MAX) return false;
  if (!existsSyncGrade(normalized, g + 1)) return false;
  return allAtOrBelowGreenFast(normalized, heatByMode, g);
}

/**
 * 从真实年级起一次提到最高可证能力。
 * @returns {number|null}
 */
function highestProvenAbilityGrade(realGrade, heatPayload, settingsRaw) {
  var floor = clampGrade(realGrade);
  if (floor == null) return null;
  var normalized = Curriculum.normalize(settingsRaw || {});
  var heatByMode = heatCellsByMode(heatPayload);
  var a = floor;
  while (canPromote(normalized, heatByMode, a)) {
    a += 1;
  }
  return a;
}

/**
 * 真实年级变更后的能力年级。
 * 上调：max(旧能力, 新真实)；下调：热图重算（≥新真实）。
 * 无热图时：上调取 max，下调暂保持 max(旧, 新) 的地板（即新真实）。
 */
function abilityAfterRealGradeChange(prevAbility, newRealGrade, heatPayload, settingsRaw) {
  var real = clampGrade(newRealGrade);
  if (real == null) {
    return clampGrade(prevAbility);
  }
  var prev = clampGrade(prevAbility);
  if (prev == null || real > prev) {
    return real;
  }
  if (real < prev) {
    if (heatPayload && heatPayload.ok) {
      var proven = highestProvenAbilityGrade(real, heatPayload, settingsRaw);
      return proven != null ? proven : real;
    }
    return real;
  }
  return prev != null ? Math.max(prev, real) : real;
}

/** 确保已有字段；缺省=真实年级 */
function ensureAbilityGradeField(user) {
  if (!user) return null;
  if (!isGradeSet(user.grade)) {
    return clampGrade(user.abilityGrade);
  }
  var real = clampGrade(user.grade);
  var ab = clampGrade(user.abilityGrade);
  if (ab == null || ab < real) {
    user.abilityGrade = real;
    return real;
  }
  return ab;
}

/**
 * 刷新任务前：一次抬到最高可证；写回 user.abilityGrade。
 * @returns {{ abilityGrade: number|null, changed: boolean }}
 */
function refreshAbilityGradeOnPlan(user, heatPayload, settingsRaw) {
  if (!user) return { abilityGrade: null, changed: false };
  if (!isGradeSet(user.grade)) {
    return { abilityGrade: clampGrade(user.abilityGrade), changed: false };
  }
  var before = ensureAbilityGradeField(user);
  var proven = highestProvenAbilityGrade(user.grade, heatPayload, settingsRaw);
  if (proven == null) {
    return { abilityGrade: before, changed: false };
  }
  if (proven !== before) {
    user.abilityGrade = proven;
    return { abilityGrade: proven, changed: true };
  }
  return { abilityGrade: before, changed: false };
}

module.exports = {
  GRADE_MAX: GRADE_MAX,
  HEAT_P_YELLOW: HEAT_P_YELLOW,
  FAST_TIME_PCT: FAST_TIME_PCT,
  MISSING_SPEED_TIME_PCT: MISSING_SPEED_TIME_PCT,
  clampGrade: clampGrade,
  isGradeSet: isGradeSet,
  isGreenFast: isGreenFast,
  existsSyncGrade: existsSyncGrade,
  allAtOrBelowGreenFast: allAtOrBelowGreenFast,
  canPromote: canPromote,
  highestProvenAbilityGrade: highestProvenAbilityGrade,
  abilityAfterRealGradeChange: abilityAfterRealGradeChange,
  ensureAbilityGradeField: ensureAbilityGradeField,
  refreshAbilityGradeOnPlan: refreshAbilityGradeOnPlan,
};
