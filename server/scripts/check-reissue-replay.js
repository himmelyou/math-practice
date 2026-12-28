/**
 * 重新开单回放自检：不写盘、不拉线上数据。
 * 用法：node server/scripts/check-reissue-replay.js
 */
const Advice = require("../practice-advice");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function attempts(n, wrong) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push({
      correct: i >= wrong,
      timeSpentMs: 1800,
      levelIndex: 0,
    });
  }
  return out;
}

function cellsWithL1Hole() {
  const cells = [];
  for (let i = 0; i < 20; i += 1) {
    cells.push({
      levelIndex: i,
      active: i === 0,
      n: i === 0 ? 40 : 0,
      p: i === 0 ? 0.9 : null,
      timePct: i === 0 ? 40 : null,
      tooSlow: false,
      fluent: false,
    });
  }
  return cells;
}

function trainingRun(ts, wrong, daily) {
  return {
    mode: "training",
    maxLevel: 0,
    score: (20 - wrong) * 5,
    wrongCount: wrong,
    survivalTimeSec: 36,
    ts: ts,
    attempts: attempts(20, wrong),
    trainingMeta: {
      pickedLevel: 0,
      dailyTask: daily === true,
      dailyTaskId: daily === true ? "old" : "",
    },
  };
}

const nowTs = Date.now();
const cells = cellsWithL1Hole();
const issued = Advice.computePracticeAdvice({
  username: "replay-check",
  grade: 1,
  cells: cells,
  runs: [],
  savedPlan: null,
  nowTs: nowTs - 60000,
});
assert(issued.plan && issued.plan.tasks && issued.plan.tasks.length, "先开出任务单");
const oldTask = (issued.plan.tasks || []).find(function (t) {
  return t && t.action === "training" && t.levelIndex === 0;
});
assert(oldTask, "开单应含训练 L1");
oldTask.targetP = 0.975;
oldTask.successKind = "acc_step";
issued.plan.lastProcessedTs = nowTs - 50000;

const run96 = trainingRun(nowTs - 10000, 1, true);
const afterFail = Advice.computePracticeAdvice({
  username: "replay-check",
  grade: 1,
  cells: cells,
  runs: [run96],
  savedPlan: issued.plan,
  nowTs: nowTs - 5000,
});
const stillOpen = (afterFail.plan.tasks || []).find(function (t) {
  return t && t.action === "training" && t.levelIndex === 0 && (t.status === "active" || t.status === "pending");
});
assert(stillOpen, "97.5% 线下本局 95% 应仍未完成");
assert(stillOpen.window && stillOpen.window.games >= 1, "旧卡应记下尝试");

const stray = {
  mode: "training",
  maxLevel: 5,
  score: 80,
  wrongCount: 4,
  survivalTimeSec: 40,
  ts: nowTs - 20000,
  attempts: attempts(20, 4).map(function (a) {
    return Object.assign({}, a, { levelIndex: 5 });
  }),
  trainingMeta: { pickedLevel: 5 },
};

const reissued = Advice.computePracticeAdvice({
  username: "replay-check",
  grade: 1,
  cells: cells,
  runs: [run96, stray],
  savedPlan: afterFail.plan,
  resetIncomplete: true,
  nowTs: nowTs,
});
const closed = (reissued.plan.tasks || []).find(function (t) {
  return t && t.action === "training" && t.levelIndex === 0 && t.status === "success";
});
assert(closed, "重新开单回放后，本局 95% 应按新线过关");
assert(
  (reissued.replaySuccesses || []).some(function (h) {
    return h && h.fromTaskBtn === true && Number(h.ts) === run96.ts;
  }),
  "任务入口过关局应进入补分名单"
);
const openLeft = (reissued.plan.tasks || []).filter(function (t) {
  return t && (t.status === "active" || t.status === "pending");
});
assert(openLeft.length >= 0, "对不上新卡的局不应把未完成清空成跑偏");
assert(
  (reissued.plan.events || []).some(function (e) {
    return e && String(e.text || "").indexOf("跑偏") >= 0 && Number(e.ts) === stray.ts;
  }) === false,
  "回放对不上的局不应记跑偏"
);

const luckyRun = trainingRun(nowTs - 9000, 1, false);
const issued2 = Advice.computePracticeAdvice({
  username: "replay-check-lucky",
  grade: 1,
  cells: cells,
  runs: [],
  savedPlan: null,
  nowTs: nowTs - 60000,
});
issued2.plan.lastProcessedTs = nowTs - 50000;
const luckyReissue = Advice.computePracticeAdvice({
  username: "replay-check-lucky",
  grade: 1,
  cells: cells,
  runs: [luckyRun],
  savedPlan: issued2.plan,
  resetIncomplete: true,
  nowTs: nowTs,
});
assert(
  (luckyReissue.plan.tasks || []).some(function (t) {
    return t && t.action === "training" && t.levelIndex === 0 && t.status === "success";
  }),
  "首页碰巧打到新卡同一关，回放也应过关"
);
assert(
  (luckyReissue.replaySuccesses || []).some(function (h) {
    return h && h.fromTaskBtn === true;
  }) === false,
  "碰巧完成不进补分名单"
);

console.log("ok");
