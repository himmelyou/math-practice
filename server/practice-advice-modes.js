/**
 * 多模式入队：年级先验、槽位预算、模式元数据（供 practice-advice.js）。
 * modeCurriculumPrior：无本轮课表时退回 curriculum-settings 内置 DEFAULT（与管理端「恢复默认」同源）。
 */
var CurriculumSettings = null;
try {
  CurriculumSettings = require("../docs/shared/curriculum-settings");
} catch (eCur) {
  CurriculumSettings = null;
}
/** 简→难；质数合数并入因倍 Y0（五年级起），不再单独占特殊序；拆括号末位 */
var SPECIAL_ORDER = ["perfectSquare", "divisibility", "factorsMultiples", "expandBrackets"];

var MODE_META = {
  decimal: {
    id: "decimal",
    action: "decimal",
    playMode: "decimal",
    levelCount: 6,
    prefix: "D",
    label: "小数",
  },
  perfectSquare: {
    id: "perfectSquare",
    action: "perfectSquare",
    playMode: "perfectSquare",
    levelCount: 4,
    prefix: "L",
    label: "平方数",
  },
  divisibility: {
    id: "divisibility",
    action: "divisibility",
    playMode: "divisibility",
    levelCount: 4,
    prefix: "Z",
    label: "整除",
  },
  factorsMultiples: {
    id: "factorsMultiples",
    action: "factorsMultiples",
    playMode: "factorsMultiples",
    levelCount: 6,
    prefix: "Y",
    label: "因数倍数",
  },
  expandBrackets: {
    id: "expandBrackets",
    action: "expandBrackets",
    playMode: "expandBrackets",
    levelCount: 5,
    prefix: "L",
    label: "拆括号",
  },
  primeComposite: {
    id: "primeComposite",
    action: "primeComposite",
    playMode: "primeComposite",
    levelCount: 1,
    prefix: "",
    label: "质数合数",
    singlePool: true,
  },
};

var WRONGBOOK_MIN = 30;

/**
 * 年级只定特殊/小数「至少硬留」额度；是否真正硬留由 practice-advice
 * 按该线是否仍有校内黄橙/可开新决定（v0.55）。四则硬留按热图熟练度算。
 * 未全开热图：五格全四则（arith=5，特殊/小数 0）。
 * @param {number|string} grade
 * @param {{ arithFullyUnlocked?: boolean }} [opts]
 */
function slotBudget(grade, opts) {
  opts = opts || {};
  if (opts.arithFullyUnlocked !== true) {
    return { arith: 5, special: 0, decimal: 0 };
  }
  var g = Number(grade);
  if (!Number.isInteger(g) || g < 0) return { arith: 5, special: 0, decimal: 0 };
  /** 3 起特殊；小数同步 D1=3 / D2–D3=4 / D4–D6=5，故 ≥3 也可硬留小数 */
  if (g >= 3) return { arith: 0, special: 1, decimal: 1 };
  return { arith: 0, special: 0, decimal: 0 };
}

function modeLevelLabel(modeId, levelIndex) {
  var meta = MODE_META[modeId];
  if (!meta) return "L" + (levelIndex + 1);
  if (meta.singlePool) return meta.label;
  var idx = Math.floor(Number(levelIndex));
  if (modeId === "factorsMultiples" && Number.isFinite(idx) && idx < 0) return "Y0";
  return meta.prefix + (idx + 1);
}

/**
 * @returns {"learned"|"current"|"ahead"|"blocked"|"unknown"}
 * blocked = 进度外或该档不存在；任务侧 prior 以管理端课表为准。
 * primeComposite 单池：对齐因倍 Y0（levelIndex=-1）。
 */
function modeCurriculumPrior(modeId, grade, levelIndex) {
  if (!CurriculumSettings || typeof CurriculumSettings.normalize !== "function") {
    return "blocked";
  }
  var cfg = CurriculumSettings.normalize({});
  if (modeId === "primeComposite") {
    return CurriculumSettings.modePrior(cfg, "factorsMultiples", grade, -1);
  }
  var lv = Math.floor(Number(levelIndex));
  if (!Number.isFinite(lv)) lv = 0;
  return CurriculumSettings.modePrior(cfg, modeId, grade, lv);
}

function modeAllowed(modeId, grade) {
  var meta = MODE_META[modeId];
  if (!meta) return false;
  if (meta.singlePool) return modeCurriculumPrior(modeId, grade, 0) !== "blocked";
  for (var i = 0; i < meta.levelCount; i += 1) {
    if (modeCurriculumPrior(modeId, grade, i) !== "blocked") return true;
  }
  return false;
}

module.exports = {
  SPECIAL_ORDER: SPECIAL_ORDER,
  MODE_META: MODE_META,
  WRONGBOOK_MIN: WRONGBOOK_MIN,
  slotBudget: slotBudget,
  modeLevelLabel: modeLevelLabel,
  modeCurriculumPrior: modeCurriculumPrior,
  modeAllowed: modeAllowed,
};
