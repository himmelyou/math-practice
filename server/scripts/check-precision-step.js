/**
 * 三阶段任务成功线自检：不写盘、不拉线上数据。
 * 用法：node server/scripts/check-precision-step.js
 */
const Advice = require("../practice-advice");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function cellsWithL1(p, timePct, extra) {
  const cells = [];
  for (let i = 0; i < 20; i += 1) {
    cells.push(
      Object.assign(
        {
          levelIndex: i,
          active: i === 0,
          n: i === 0 ? 40 : 0,
          p: i === 0 ? p : null,
          timePct: i === 0 ? timePct : null,
          tooSlow: false,
          fluent: false,
          meanLnCorrect: i === 0 ? Math.log(2000) : null,
        },
        i === 0 ? extra || {} : {}
      )
    );
  }
  return cells;
}

function issuedL1(cells) {
  const issued = Advice.computePracticeAdvice({
    username: "precision-check",
    grade: 1,
    cells: cells,
    runs: [],
    savedPlan: null,
    nowTs: Date.now(),
  });
  const task = (issued.plan.tasks || []).find(function (t) {
    return t && t.action === "training" && t.levelIndex === 0;
  });
  assert(task, "开单应含训练 L1");
  return { issued: issued, task: task };
}

assert(Advice.RULE_VERSION === "0.75-provisional", "规则版本应为 0.75-provisional");

assert(
  Advice.successKindForRow({ p: 0.9, timePct: 40, cohortMedianSec: 2.5 }) === "acc_step",
  "热图准不到 95% 应走准度任务"
);
assert(
  Advice.successKindForRow({ p: 0.96, timePct: 60, cohortMedianSec: 2.5, avgSec: 3 }) === "speed_step",
  "准已到 95% 但速度未快过中位应走速度任务"
);
assert(
  Advice.successKindForRow({ p: 0.96, timePct: 50, cohortMedianSec: 2.5, avgSec: 3 }) === "speed_step",
  "分位打平 50 仍走速度任务"
);
assert(
  Advice.successKindForRow({ p: 0.96, timePct: 40, cohortMedianSec: 2.5 }) === "precision_step",
  "准已到 95% 且分位 < 50 应走精准任务"
);
assert(
  Advice.successKindForRow({ p: 0.96, timePct: null, cohortMedianSec: 2.5, avgSec: 3 }) === "speed_step",
  "缺速度分位应走速度任务"
);
assert(
  Advice.successKindForRow({ p: 0.96, timePct: 40, avgSec: 2 }) === "speed_step",
  "缺全人群中位秒数时先走速度任务"
);

const accIssued = issuedL1(cellsWithL1(0.9, 40, { cohortMedianSec: 2.5 }));
assert(accIssued.task.successKind === "acc_step", "开单：L1 准 90% 应为准度任务");
assert(accIssued.task.targetP === 0.95, "准度任务目标应为 95%");

const spdIssued = issuedL1(cellsWithL1(0.96, 60, { cohortMedianSec: 2.5 }));
assert(spdIssued.task.successKind === "speed_step", "开单：偏慢黄应走速度任务");
assert(
  Math.abs(Number(spdIssued.task.targetAvgSec) - 2) < 1e-9,
  "速度任务目标应为开单自己均速"
);

const preIssued = issuedL1(cellsWithL1(0.96, 40, { cohortMedianSec: 2.5 }));
assert(preIssued.task.successKind === "precision_step", "开单：已快过中位应走精准任务");
assert(preIssued.task.targetP === 0.975, "精准任务准度目标应为 97.5%");
assert(preIssued.task.targetAvgSec === 2.5, "精准任务应冻结全人群中位秒数");

assert(
  Advice.evaluateSuccess(preIssued.task, null, { n: 20, p: 1, avgSec: 2.4 }) === true,
  "精准任务：20/20 且快过中位应过关"
);
assert(
  Advice.evaluateSuccess(preIssued.task, null, { n: 20, p: 1, avgSec: 2.5 }) === false,
  "精准任务：打平中位不应过关"
);
assert(
  Advice.evaluateSuccess(preIssued.task, null, { n: 20, p: 1, avgSec: 2.6 }) === false,
  "精准任务：慢过中位不应过关"
);
assert(
  Advice.evaluateSuccess(preIssued.task, null, { n: 20, p: 0.95, avgSec: 2.0 }) === false,
  "精准任务：20 题 19 对应 95%，达不到 97.5%"
);

assert(
  Advice.evaluateSuccess(spdIssued.task, null, { n: 20, p: 0.95, avgSec: spdIssued.task.targetAvgSec }) ===
    true,
  "速度任务：均速打平开单基线应过关"
);
assert(
  Advice.evaluateSuccess(spdIssued.task, null, { n: 20, p: 0.95, avgSec: Number(spdIssued.task.targetAvgSec) + 0.2 }) ===
    false,
  "速度任务：慢过开单基线不应过关"
);

const frozen = Advice.computePracticeAdvice({
  username: "precision-check-freeze",
  grade: 1,
  cells: cellsWithL1(0.96, 60, { cohortMedianSec: 2.5 }),
  runs: [],
  savedPlan: null,
  nowTs: Date.now() - 1000,
});
const frozenTask = (frozen.plan.tasks || []).find(function (t) {
  return t && t.action === "training" && t.levelIndex === 0;
});
assert(frozenTask && frozenTask.successKind === "speed_step", "先开出速度任务");
const afterHeatUp = Advice.computePracticeAdvice({
  username: "precision-check-freeze",
  grade: 1,
  cells: cellsWithL1(0.99, 30, { cohortMedianSec: 2.5 }),
  runs: [],
  savedPlan: frozen.plan,
  nowTs: Date.now(),
});
const still = (afterHeatUp.plan.tasks || []).find(function (t) {
  return t && t.id === frozenTask.id;
});
assert(still && still.successKind === "speed_step", "已开出的速度卡应冻结，不因热图变快改成精准");
assert(
  Math.abs(Number(still.targetAvgSec) - Number(frozenTask.targetAvgSec)) < 1e-9,
  "冻结卡的均速目标不应改写"
);

console.log("ok");
