/**
 * 拉取线上管理端「年级设置」（只读 GET /api/admin/settings）。
 *
 * 用法（仓库根目录）：
 *   node server/scripts/curriculum-snapshot.js
 *   node server/scripts/curriculum-snapshot.js --json
 *   node server/scripts/curriculum-snapshot.js --check
 *
 * 口令：仓库根目录 .env 的 JML_ADMIN_PIN（或环境变量 ADMIN_PIN）。
 * 切勿把 .env 提交进 git。讨论年级 / 课表 / rem 时以本脚本输出为准，
 * 不要用 docs/shared/curriculum-settings.js 的 DEFAULT_CURRICULUM。
 */
const fs = require("fs");
const http = require("http");
const https = require("https");
const path = require("path");
const { URL } = require("url");
const CurriculumSettings = require("../../docs/shared/curriculum-settings");

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const ENV_FILE = path.join(REPO_ROOT, ".env");

const MODE_ORDER = [
  { id: "arithmetic", label: "四则运算" },
  { id: "decimal", label: "小数" },
  { id: "perfectSquare", label: "平方数" },
  { id: "divisibility", label: "整除" },
  { id: "factorsMultiples", label: "因数倍数" },
  { id: "expandBrackets", label: "拆括号" },
];

function loadDotEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const text = fs.readFileSync(filePath, "utf8");
  text.split(/\r?\n/).forEach((line) => {
    const t = String(line || "").trim();
    if (!t || t.startsWith("#")) return;
    const eq = t.indexOf("=");
    if (eq <= 0) return;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  });
  return out;
}

function resolveConfig() {
  const fileEnv = loadDotEnv(ENV_FILE);
  const apiBase = String(
    process.env.JML_API_BASE || fileEnv.JML_API_BASE || "https://api.adsmathlab.com"
  )
    .trim()
    .replace(/\/+$/, "");
  const pin = String(
    process.env.JML_ADMIN_PIN ||
      process.env.ADMIN_PIN ||
      fileEnv.JML_ADMIN_PIN ||
      fileEnv.ADMIN_PIN ||
      ""
  ).trim();
  return { apiBase, pin };
}

function parseArgs(argv) {
  const flags = {};
  argv.slice(2).filter(Boolean).forEach((a) => {
    if (a === "--check") flags.check = true;
    else if (a === "--json") flags.json = true;
    else if (a.startsWith("-")) flags.unknown = a;
  });
  return flags;
}

function adminGet(apiBase, pin, pathname) {
  const target = new URL(apiBase + pathname);
  const lib = target.protocol === "http:" ? http : https;
  const options = {
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || (target.protocol === "http:" ? 80 : 443),
    path: target.pathname + target.search,
    method: "GET",
    headers: {
      "X-Admin-Pin": pin,
      Accept: "application/json",
    },
  };
  return new Promise((resolve, reject) => {
    const req = lib.request(options, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch (e) {
          json = null;
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const err = new Error(
            (json && json.error) || text || res.statusMessage || String(res.statusCode)
          );
          err.status = res.statusCode;
          err.body = json;
          reject(err);
          return;
        }
        resolve(json);
      });
    });
    req.on("error", reject);
    req.end();
  });
}

function gradeLabel(grade) {
  const n = Number(grade);
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "学前(0)";
  if (n === 13) return "成人(13)";
  return String(Math.floor(n));
}

function summarizeCurriculum(settings) {
  const curriculum = (settings && settings.curriculum) || {};
  const modes = [];
  MODE_ORDER.forEach((m) => {
    const rows = Array.isArray(curriculum[m.id]) ? curriculum[m.id] : [];
    modes.push({
      id: m.id,
      label: m.label,
      rows: rows.map((r) => ({
        code: r.code || String(r.levelIndex),
        levelIndex: r.levelIndex,
        syncGrade: r.syncGrade,
        syncGradeLabel: gradeLabel(r.syncGrade),
        difficulty: r.difficulty == null || r.difficulty === "" ? 0 : Math.floor(Number(r.difficulty) || 0),
        rem:
          (Number(r.syncGrade) || 0) +
          ((r.difficulty == null || r.difficulty === "" ? 0 : Math.floor(Number(r.difficulty) || 0)) / 10),
        outOfPath: !!r.outOfPath,
        descZhHant: r.descZhHant || "",
      })),
    });
  });
  return {
    source: "GET /api/admin/settings",
    schemaVersion: settings && settings.schemaVersion,
    modes: modes,
  };
}

function printSummary(snap) {
  process.stdout.write("线上年级设置  source=" + snap.source + "\n");
  snap.modes.forEach((m) => {
    process.stdout.write("\n" + m.label + "\n");
    m.rows.forEach((r) => {
      const out = r.outOfPath ? "  OUT" : "";
      const desc = r.descZhHant ? "  " + r.descZhHant : "";
      const remTxt = Number.isFinite(Number(r.rem)) ? Number(r.rem).toFixed(1) : "—";
      process.stdout.write(
        "  " +
          r.code +
          "  同步年级=" +
          r.syncGradeLabel +
          "  难度=" +
          r.difficulty +
          "  rem=" +
          remTxt +
          out +
          desc +
          "\n"
      );
    });
  });
  process.stdout.write("\n");
}

async function main() {
  const flags = parseArgs(process.argv);
  if (flags.unknown) {
    console.error("未知参数 " + flags.unknown);
    process.exit(2);
  }
  const cfg = resolveConfig();
  if (!cfg.pin) {
    console.error(
      "未找到管理口令。请在仓库根目录 .env 写入 JML_ADMIN_PIN=（与 report 门禁相同）。该文件已被 gitignore。"
    );
    process.exit(2);
  }

  if (flags.check) {
    try {
      await adminGet(cfg.apiBase, cfg.pin, "/api/admin/settings");
      process.stdout.write("口令可用  API=" + cfg.apiBase + "\n");
      process.exit(0);
    } catch (e) {
      console.error("口令校验失败  HTTP " + (e.status || "?") + "  " + e.message);
      process.exit(1);
    }
  }

  try {
    const data = await adminGet(cfg.apiBase, cfg.pin, "/api/admin/settings");
    const raw = (data && data.settings) || {};
    const snap = summarizeCurriculum(
      CurriculumSettings && typeof CurriculumSettings.normalize === "function"
        ? CurriculumSettings.normalize(raw)
        : raw
    );
    if (flags.json) {
      process.stdout.write(JSON.stringify(snap, null, 2) + "\n");
    } else {
      printSummary(snap);
    }
  } catch (e) {
    console.error("拉取年级设置失败  HTTP " + (e.status || "?") + "  " + e.message);
    process.exit(1);
  }
}

main();
