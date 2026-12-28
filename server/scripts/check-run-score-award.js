/**
 * 入账规则自检：不写盘、不拉线上数据。
 * 用法：node server/scripts/check-run-score-award.js
 */
const Advice = require("../practice-advice");
const {
  applyRunScoreAward,
  recomputeRawScore,
  halfScore,
} = require("../run-score-award");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function attempts(n, wrong, ms) {
  const out = [];
  for (let i = 0; i < n; i += 1) {
    out.push({
      correct: i >= wrong,
      timeSpentMs: ms || 2000,
      levelIndex: 0,
    });
  }
  return out;
}

function trainingRun(wrong, extra) {
  extra = extra || {};
  return Object.assign(
    {
      mode: "training",
      maxLevel: 0,
      score: (20 - wrong) * 5,
      wrongCount: wrong,
      survivalTimeSec: 40,
      ts: Date.now(),
      attempts: attempts(20, wrong, extra.ms || 2000),
      trainingMeta: { pickedLevel: 0 },
    },
    extra.run || {}
  );
}

function priorTraining() {
  return [
    {
      mode: "training",
      maxLevel: 0,
      score: 100,
      wrongCount: 0,
      survivalTimeSec: 40,
      ts: Date.now() - 86400000,
      attempts: attempts(20, 0, 2000),
      trainingMeta: { pickedLevel: 0 },
    },
  ];
}

assert(halfScore(95) === 48, "95/2 应四舍五入为 48");
assert(halfScore(100) === 50, "100/2=50");
assert(recomputeRawScore(trainingRun(1)) === 95, "训练 1 错累积 95");
assert(
  recomputeRawScore({
    mode: "divisibility",
    score: 999,
    attempts: attempts(24, 2),
  }) === 100,
  "整除 +5/-5 后 22 对 2 错 = 100"
);

let r = trainingRun(8);
let out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(out.full && out.awarded === 60, "新关第一局完成即全额");

r = trainingRun(1);
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.9, meanLnCorrect: Math.log(2000) },
  Advice,
});
assert(out.full && out.awarded === 95, "热图准度不到 95% 时本局 95% 全额");

r = trainingRun(2);
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.9, meanLnCorrect: Math.log(2000) },
  Advice,
});
assert(!out.full && out.awarded === 45, "热图未满 95% 且本局 90% 拿一半");

r = trainingRun(1, { ms: 2000 });
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.96, meanLnCorrect: Math.log(2000) },
  Advice,
});
assert(out.full && out.awarded === 95, "热图已满且均速相等拿全额");

r = trainingRun(1, { ms: 4000 });
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.96, meanLnCorrect: Math.log(2000) },
  Advice,
});
assert(!out.full && out.awarded === 48, "热图已满且更慢拿一半，95 的一半四舍五入 48");

r = trainingRun(1);
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.96 },
  Advice,
});
assert(out.full && out.awarded === 95, "热图已满但无均速时只看本局准度");

r = {
  mode: "memoryTraining",
  score: 12,
  ts: Date.now(),
  attempts: [],
};
out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(out.full && out.awarded === 12, "记忆训练全额");

r = {
  mode: "level",
  cleared: true,
  score: 800,
  wrongCount: 8,
  survivalTimeSec: 300,
  ts: Date.now(),
  attempts: attempts(160, 8, 1500),
};
out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(out.full && out.awarded === 760, "闯关首次通关且 ≥95% 全额");

r = {
  mode: "level",
  cleared: true,
  score: 800,
  wrongCount: 8,
  survivalTimeSec: 300,
  ts: Date.now(),
  attempts: attempts(160, 8, 1500),
};
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: [
    {
      mode: "level",
      cleared: true,
      survivalTimeSec: 300,
      ts: Date.now() - 1000,
      attempts: attempts(160, 0, 1500),
    },
  ],
  Advice,
});
assert(!out.full && out.awarded === 380, "闯关等于旧纪录拿一半");

r = {
  mode: "level",
  cleared: true,
  score: 800,
  wrongCount: 8,
  survivalTimeSec: 299,
  ts: Date.now(),
  attempts: attempts(160, 8, 1500),
};
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: [
    {
      mode: "level",
      cleared: true,
      survivalTimeSec: 300,
      ts: Date.now() - 1000,
      attempts: attempts(160, 0, 1500),
    },
  ],
  Advice,
});
assert(out.full && out.awarded === 760, "闯关严格短于旧纪录全额");

r = {
  mode: "survival",
  cleared: false,
  score: 200,
  wrongCount: 2,
  survivalTimeSec: 80,
  ts: Date.now(),
  attempts: attempts(40, 2, 1500),
};
out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(!out.full && out.awarded === 95, "生存未通关一半");

r = {
  mode: "divisibility",
  maxLevel: 4,
  score: 110,
  wrongCount: 1,
  survivalTimeSec: 90,
  ts: Date.now(),
  attempts: attempts(24, 1, 2000),
  trainingMeta: { pickedLevel: 4 },
};
out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(out.full && out.awarded === 110, "Z5 完成且 ≥95%、尚无纪录全额，不要求 0 错");

r = trainingRun(0);
r.trainingMeta.dailyTask = true;
r.trainingMeta.dailyTaskId = "t1";
out = applyRunScoreAward({
  runEntry: r,
  existingRuns: priorTraining(),
  heatCell: { p: 0.96, meanLnCorrect: Math.log(1000) },
  plan: {
    tasks: [
      {
        id: "t1",
        action: "training",
        levelIndex: 0,
        status: "active",
        successKind: "accuracy",
        targetP: 0.975,
      },
    ],
  },
  Advice,
});
assert(out.doubled && out.awarded === 100, "任务成功把一半 50 翻倍为 100");

r = trainingRun(0);
r.abandoned = true;
r.score = 100;
out = applyRunScoreAward({ runEntry: r, existingRuns: [], Advice });
assert(out.awarded === 0 && r.score === 0, "放弃局 0 分");

console.log("check-run-score-award: ok");
