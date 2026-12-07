/**
 * 临时：查 isabelyang 今日训练/任务与 L17 相关 runs
 */
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");
const { URL } = require("url");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const env = {};
fs.readFileSync(path.join(REPO_ROOT, ".env"), "utf8")
  .split(/\r?\n/)
  .forEach((line) => {
    const t = String(line || "").trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq <= 0) return;
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    env[t.slice(0, eq).trim()] = val;
  });

const apiBase = String(env.JML_API_BASE || "https://api.adsmathlab.com").replace(
  /\/+$/,
  ""
);
const pin = String(env.JML_ADMIN_PIN || env.ADMIN_PIN || "").trim();

function adminGet(pathname) {
  const target = new URL(apiBase + pathname);
  const lib = target.protocol === "http:" ? http : https;
  return new Promise((resolve, reject) => {
    const req = lib.request(
      {
        protocol: target.protocol,
        hostname: target.hostname,
        port: target.port || (target.protocol === "http:" ? 80 : 443),
        path: target.pathname + target.search,
        method: "GET",
        headers: { "X-Admin-Pin": pin, Accept: "application/json" },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
          } catch (e) {
            reject(e);
          }
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

function china(ts) {
  return new Date(Number(ts) || 0).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
  });
}

(async () => {
  const name = "isabelyang";
  const detail = await adminGet(
    "/api/admin/student-detail/" + encodeURIComponent(name)
  );
  const runs = Array.isArray(detail.runs) ? detail.runs : [];
  const dayStart = Date.parse("2026-12-06T16:00:00.000Z");
  const dayEnd = Date.parse("2026-12-07T16:00:00.000Z");
  const today = runs.filter((r) => {
    const t = Number(r.ts) || 0;
    return t >= dayStart && t < dayEnd;
  });
  console.log("today runs", today.length);
  today.forEach((r) => {
    const meta = r.trainingMeta || {};
    console.log(
      JSON.stringify({
        china: china(r.ts),
        mode: r.mode,
        L: r.maxLevel != null ? Number(r.maxLevel) + 1 : null,
        score: r.score,
        wrong: r.wrongCount,
        sec: r.survivalTimeSec,
        abandoned: !!r.abandoned,
        comboOnly: !!r.comboOnly,
        dailyTask: !!meta.dailyTask,
        dailyTaskId: meta.dailyTaskId,
        dailyTaskAction: meta.dailyTaskAction,
        pickedLevel:
          meta.pickedLevel != null ? Number(meta.pickedLevel) + 1 : null,
        info: meta.dailyTaskInfo || null,
        entrySource: meta.entrySource || null,
      })
    );
  });

  const trainL17 = runs.filter(
    (r) =>
      String(r.mode || "") === "training" &&
      Math.floor(Number(r.maxLevel)) === 16
  );
  console.log("\ntraining L17 total", trainL17.length);
  trainL17.slice(0, 10).forEach((r) => {
    console.log(
      china(r.ts),
      "score",
      r.score,
      "wrong",
      r.wrongCount,
      "sec",
      r.survivalTimeSec,
      "abandoned",
      !!r.abandoned,
      "daily",
      !!(r.trainingMeta && r.trainingMeta.dailyTask)
    );
  });

  // practice advice / plan if available
  const paths = [
    "/api/admin/user/" + encodeURIComponent(name) + "/practice-advice",
    "/api/admin/user/" + encodeURIComponent(name) + "/practice-plan",
    "/api/admin/student-detail/" + encodeURIComponent(name) + "?includeAttempts=1",
  ];
  for (const p of paths) {
    try {
      const j = await adminGet(p);
      console.log("\nGET", p, "ok=", j && j.ok, "keys=", Object.keys(j || {}).slice(0, 20));
      if (j && j.practicePlan) {
        console.log("plan incomplete", JSON.stringify(j.practicePlan.incomplete || j.practicePlan.queue || j.practicePlan).slice(0, 2500));
      }
      if (j && j.advice) {
        console.log("advice keys", Object.keys(j.advice));
      }
      if (j && j.plan) {
        console.log("plan", JSON.stringify(j.plan).slice(0, 2500));
      }
    } catch (e) {
      console.log("fail", p, e.message || e);
    }
  }

  const u = detail.user || {};
  console.log("\nuser training", {
    current: u.levelTrainingCurrentLevel,
    unlocked: u.levelTrainingUnlockedMax,
  });
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
