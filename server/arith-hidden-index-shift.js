/**
 * 四则隐藏档下标迁移：旧 L17–L19（index 16–18）→ 新 L18–L20（index 17–19）。
 * 新 L17 占用 index 16。旧 stub index 19 收到 19。
 * unlockedMax 不按 +1：已开隐藏档的账号直接记到新顶 19。
 *
 * 预览只读副本，不改 readJson 缓存。写盘前先备份；标记最后才打。
 */
const SHIFT_FROM = 16;
const OLD_STUB_INDEX = 19;
const NEW_HIDDEN_TOP = 19;
const META_KEY = "arithHiddenIndexShiftV1";

function cloneJson(v) {
  if (v == null) return v;
  return JSON.parse(JSON.stringify(v));
}

function shiftHiddenIndex(raw) {
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n)) return raw;
  if (n < SHIFT_FROM) return n;
  if (n >= OLD_STUB_INDEX) return NEW_HIDDEN_TOP;
  return n + 1;
}

function shiftRun(run) {
  if (!run || typeof run !== "object") return { run: run, changed: false };
  const mode = String(run.mode || "").trim();
  if (mode && mode !== "training") return { run: run, changed: false };
  let changed = false;
  const next = Object.assign({}, run);
  if (next.maxLevel != null && Number(next.maxLevel) >= SHIFT_FROM) {
    const shifted = shiftHiddenIndex(next.maxLevel);
    if (shifted !== Math.floor(Number(next.maxLevel))) {
      next.maxLevel = shifted;
      changed = true;
    }
  }
  if (Array.isArray(next.attempts)) {
    next.attempts = next.attempts.map(function (a) {
      if (!a || typeof a !== "object") return a;
      if (a.levelIndex == null || Number(a.levelIndex) < SHIFT_FROM) return a;
      const shifted = shiftHiddenIndex(a.levelIndex);
      if (shifted === Math.floor(Number(a.levelIndex))) return a;
      changed = true;
      return Object.assign({}, a, { levelIndex: shifted });
    });
  }
  if (next.trainingMeta && typeof next.trainingMeta === "object") {
    const meta = Object.assign({}, next.trainingMeta);
    let metaChanged = false;
    ["levelIndex", "pickedLevel", "startLevel"].forEach(function (k) {
      if (meta[k] != null && Number(meta[k]) >= SHIFT_FROM) {
        const shifted = shiftHiddenIndex(meta[k]);
        if (shifted !== Math.floor(Number(meta[k]))) {
          meta[k] = shifted;
          metaChanged = true;
        }
      }
    });
    if (metaChanged) {
      next.trainingMeta = meta;
      changed = true;
    }
  }
  return { run: changed ? next : run, changed: changed };
}

function shiftWrongList(list) {
  if (!Array.isArray(list)) return { list: list, changed: 0 };
  let changed = 0;
  const next = list.map(function (w) {
    if (!w || typeof w !== "object") return w;
    const mode = String(w.mode || "training").trim();
    if (mode && mode !== "training") return w;
    if (w.levelIndex == null || Number(w.levelIndex) < SHIFT_FROM) return w;
    const shifted = shiftHiddenIndex(w.levelIndex);
    if (shifted === Math.floor(Number(w.levelIndex))) return w;
    changed += 1;
    return Object.assign({}, w, { levelIndex: shifted });
  });
  return { list: next, changed: changed };
}

function shiftTaskKey(key) {
  const s = String(key || "");
  const m = /^training:(-?\d+)$/.exec(s);
  if (!m) return s;
  const idx = Math.floor(Number(m[1]));
  if (idx < SHIFT_FROM) return s;
  return "training:" + String(shiftHiddenIndex(idx));
}

function shiftPlanNode(node) {
  if (!node || typeof node !== "object") return { node: node, changed: false };
  if (Array.isArray(node)) {
    let changed = false;
    const next = node.map(function (item) {
      const r = shiftPlanNode(item);
      if (r.changed) changed = true;
      return r.node;
    });
    return { node: changed ? next : node, changed: changed };
  }
  let changed = false;
  const next = Object.assign({}, node);
  const action = String(next.action || next.mode || "").trim();
  const trainingish =
    action === "training" || action === "" || String(next.key || "").indexOf("training:") === 0;
  if (trainingish) {
    ["levelIndex", "scanLevelIndex"].forEach(function (k) {
      if (next[k] != null && Number(next[k]) >= SHIFT_FROM) {
        const shifted = shiftHiddenIndex(next[k]);
        if (shifted !== Math.floor(Number(next[k]))) {
          next[k] = shifted;
          changed = true;
        }
      }
    });
    if (next.key) {
      const nk = shiftTaskKey(next.key);
      if (nk !== next.key) {
        next.key = nk;
        changed = true;
      }
    }
    if (
      typeof next.levelLabel === "string" &&
      /^L\d+$/.test(next.levelLabel) &&
      next.levelIndex != null
    ) {
      const want = "L" + (Math.floor(Number(next.levelIndex)) + 1);
      if (next.levelLabel !== want) {
        next.levelLabel = want;
        changed = true;
      }
    }
  }
  Object.keys(next).forEach(function (k) {
    if (k === "attempts") return;
    const v = next[k];
    if (v && typeof v === "object") {
      const r = shiftPlanNode(v);
      if (r.changed) {
        next[k] = r.node;
        changed = true;
      }
    }
  });
  return { node: changed ? next : node, changed: changed };
}

function cellHasPlay(c) {
  if (!c || typeof c !== "object") return false;
  if (c.active === true) return true;
  return Math.floor(Number(c.n) || 0) > 0;
}

function shiftHeatCells(cells) {
  if (!Array.isArray(cells)) return { cells: cells, changed: false };
  let changed = false;
  const kept = [];
  cells.forEach(function (c) {
    if (!c || typeof c !== "object") {
      kept.push(c);
      return;
    }
    const idx = Math.floor(Number(c.levelIndex));
    // 旧 stub 占位格（空的 index 19）丢掉，避免与后移后的巧算括号撞格
    if (idx === OLD_STUB_INDEX && !cellHasPlay(c)) {
      changed = true;
      return;
    }
    kept.push(c);
  });
  const next = kept.map(function (c) {
    if (!c || typeof c !== "object") return c;
    if (c.levelIndex == null || Number(c.levelIndex) < SHIFT_FROM) return c;
    const shifted = shiftHiddenIndex(c.levelIndex);
    if (shifted === Math.floor(Number(c.levelIndex))) return c;
    changed = true;
    return Object.assign({}, c, { levelIndex: shifted });
  });
  const seen = Object.create(null);
  next.forEach(function (c) {
    if (!c || c.levelIndex == null) return;
    const k = String(Math.floor(Number(c.levelIndex)));
    seen[k] = (seen[k] || 0) + 1;
  });
  const collided = Object.keys(seen).some(function (k) {
    return seen[k] > 1;
  });
  return { cells: changed ? next : cells, changed: changed, collided: collided };
}

function shiftHeatBlock(block) {
  if (!block || typeof block !== "object") return { block: block, changed: false, collided: false };
  if (Array.isArray(block.cells)) {
    const shifted = shiftHeatCells(block.cells);
    if (!shifted.changed) return { block: block, changed: false, collided: !!shifted.collided };
    return {
      block: Object.assign({}, block, { cells: shifted.cells }),
      changed: true,
      collided: !!shifted.collided,
    };
  }
  if (block.heat && Array.isArray(block.heat.cells)) {
    const shifted = shiftHeatCells(block.heat.cells);
    if (!shifted.changed) return { block: block, changed: false, collided: !!shifted.collided };
    return {
      block: Object.assign({}, block, {
        heat: Object.assign({}, block.heat, { cells: shifted.cells }),
      }),
      changed: true,
      collided: !!shifted.collided,
    };
  }
  return { block: block, changed: false, collided: false };
}

function shiftMonthlyDoc(doc) {
  if (!doc || typeof doc !== "object" || !doc.months) return { doc: doc, changed: false, collided: false };
  let changed = false;
  let collided = false;
  const months = {};
  Object.keys(doc.months).forEach(function (mk) {
    const row = doc.months[mk];
    if (!row || typeof row !== "object") {
      months[mk] = row;
      return;
    }
    const nextRow = Object.assign({}, row);
    const heat = row.heatmap && typeof row.heatmap === "object" ? row.heatmap : null;
    if (heat) {
      const nextHeat = Object.assign({}, heat);
      let heatChanged = false;
      if (heat.arithmetic) {
        const shifted = shiftHeatBlock(heat.arithmetic);
        if (shifted.collided) collided = true;
        if (shifted.changed) {
          nextHeat.arithmetic = shifted.block;
          heatChanged = true;
        }
      }
      if (heat.byCategory && heat.byCategory.arithmetic) {
        const shifted = shiftHeatBlock(heat.byCategory.arithmetic);
        if (shifted.collided) collided = true;
        if (shifted.changed) {
          nextHeat.byCategory = Object.assign({}, heat.byCategory, { arithmetic: shifted.block });
          heatChanged = true;
        }
      }
      if (Array.isArray(heat.cells)) {
        const shifted = shiftHeatCells(heat.cells);
        if (shifted.collided) collided = true;
        if (shifted.changed) {
          nextHeat.cells = shifted.cells;
          heatChanged = true;
        }
      }
      if (heatChanged) {
        nextRow.heatmap = nextHeat;
        changed = true;
      }
    }
    if (row.progress && typeof row.progress === "object") {
      const prog = Object.assign({}, row.progress);
      let pChanged = false;
      Object.keys(prog).forEach(function (k) {
        const item = prog[k];
        if (!item || typeof item !== "object") return;
        if (
          item.levelIndex != null &&
          Number(item.levelIndex) >= SHIFT_FROM &&
          (k === "training" || k === "arithmetic")
        ) {
          const shifted = shiftHiddenIndex(item.levelIndex);
          if (shifted !== Math.floor(Number(item.levelIndex))) {
            prog[k] = Object.assign({}, item, { levelIndex: shifted });
            pChanged = true;
          }
        }
      });
      if (pChanged) {
        nextRow.progress = prog;
        changed = true;
      }
    }
    months[mk] = nextRow;
  });
  if (!changed && !collided) return { doc: doc, changed: false, collided: false };
  return { doc: Object.assign({}, doc, { months: months }), changed: changed, collided: collided };
}

function curriculumLooksAlreadyShifted(rows) {
  if (!Array.isArray(rows)) return false;
  return rows.some(function (r) {
    if (!r || typeof r !== "object") return false;
    const idx = Math.floor(Number(r.levelIndex));
    const id = String(r.id || "");
    const desc = String(r.descZhHant || r.desc || r.descEn || "");
    if (idx === 19 || id === "L20") return true;
    if (idx === 16 && /减两位数|減兩位數|minus two-digit/i.test(desc)) return true;
    return false;
  });
}

function shiftCurriculumSettings(settings) {
  if (!settings || typeof settings !== "object") return { settings: settings, changed: false };
  let changed = false;
  const next = Object.assign({}, settings);
  if (Array.isArray(settings.levels) && settings.levels.length > 0 && settings.levels.length < 20) {
    const levels = settings.levels.slice();
    levels.splice(SHIFT_FROM, 0, { upgradeAccuracy: 0.95 });
    next.levels = levels;
    changed = true;
  }
  const cur = settings.curriculum && typeof settings.curriculum === "object" ? settings.curriculum : null;
  if (cur && Array.isArray(cur.arithmetic) && !curriculumLooksAlreadyShifted(cur.arithmetic)) {
    const rows = cur.arithmetic.map(function (r) {
      return r && typeof r === "object" ? Object.assign({}, r) : r;
    });
    const kept = [];
    const shiftedRows = [];
    rows.forEach(function (r) {
      if (!r || typeof r !== "object") return;
      const idx = Math.floor(Number(r.levelIndex));
      if (idx >= SHIFT_FROM) shiftedRows.push(r);
      else kept.push(r);
    });
    shiftedRows.forEach(function (r) {
      const old = Math.floor(Number(r.levelIndex));
      r.levelIndex = shiftHiddenIndex(old);
      if (typeof r.id === "string" && /^L\d+$/.test(r.id)) {
        r.id = "L" + (r.levelIndex + 1);
      }
    });
    const newL17 = {
      id: "L17",
      levelIndex: 16,
      syncGrade: 2,
      outOfPath: false,
      descZhHant: "三位數減兩位數",
      descEn: "Three-digit minus two-digit",
    };
    next.curriculum = Object.assign({}, cur, {
      arithmetic: kept.concat(
        [newL17],
        shiftedRows.sort(function (a, b) {
          return Math.floor(Number(a.levelIndex)) - Math.floor(Number(b.levelIndex));
        })
      ),
    });
    changed = true;
  }
  return { settings: changed ? next : settings, changed: changed };
}

function createArithHiddenIndexShift(deps) {
  const fs = deps.fs;
  const path = deps.path;
  const readJson = deps.readJson;
  const writeJson = deps.writeJson;
  const runsStore = deps.runsStore;
  const USERS_FILE = deps.USERS_FILE;
  const SETTINGS_FILE = deps.SETTINGS_FILE;
  const DATA_DIR = deps.DATA_DIR;
  const ADMIN_META_FILE = deps.ADMIN_META_FILE || path.join(DATA_DIR, "admin-meta.json");
  const readAdminMeta = deps.readAdminMeta;
  const writeAdminMeta = deps.writeAdminMeta;
  const practicePlanStore = deps.practicePlanStore;
  const monthlyDir = deps.monthlyDir || path.join(DATA_DIR, "monthly-snapshots");
  const heatmapDir = deps.heatmapDir || path.join(DATA_DIR, "heatmap-by-user");
  const aggDir = deps.aggDir || path.join(DATA_DIR, "agg-by-user");
  const runsDir = deps.runsDir || path.join(DATA_DIR, "runs-by-user");
  const plansDir =
    (practicePlanStore && practicePlanStore.byUserDir) || path.join(DATA_DIR, "practice-plans");
  const cohortFile = deps.cohortFile || path.join(DATA_DIR, "cohort-level-stats.json");

  function alreadyDone() {
    const meta = readAdminMeta() || {};
    return !!(meta && meta[META_KEY]);
  }

  function copyFileIfExists(src, dest) {
    if (!fs.existsSync(src)) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }

  function copyDirJson(srcDir, destDir) {
    if (!fs.existsSync(srcDir)) return;
    fs.mkdirSync(destDir, { recursive: true });
    fs.readdirSync(srcDir).forEach(function (fn) {
      const src = path.join(srcDir, fn);
      let st;
      try {
        st = fs.statSync(src);
      } catch (e) {
        return;
      }
      if (st.isDirectory()) copyDirJson(src, path.join(destDir, fn));
      else if (fn && fn.toLowerCase().slice(-5) === ".json") fs.copyFileSync(src, path.join(destDir, fn));
    });
  }

  function backupBeforeApply() {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const dest = path.join(DATA_DIR, "maintenance-backups", "arith-hidden-shift-" + stamp);
    fs.mkdirSync(dest, { recursive: true });
    copyFileIfExists(USERS_FILE, path.join(dest, "users.json"));
    copyFileIfExists(SETTINGS_FILE, path.join(dest, "settings.json"));
    copyFileIfExists(ADMIN_META_FILE, path.join(dest, "admin-meta.json"));
    copyFileIfExists(cohortFile, path.join(dest, "cohort-level-stats.json"));
    copyDirJson(runsDir, path.join(dest, "runs-by-user"));
    copyDirJson(plansDir, path.join(dest, "practice-plans"));
    copyDirJson(monthlyDir, path.join(dest, "monthly-snapshots"));
    copyDirJson(heatmapDir, path.join(dest, "heatmap-by-user"));
    copyDirJson(aggDir, path.join(dest, "agg-by-user"));
    return dest;
  }

  function run(opts) {
    const dryRun = !opts || opts.dryRun !== false;
    if (alreadyDone()) {
      return {
        ok: true,
        dryRun: dryRun,
        alreadyDone: true,
        changedCount: 0,
        note: "迁移标记已存在，未再改写。",
      };
    }

    const stats = {
      usersTouched: 0,
      runsTouched: 0,
      runRecordsShifted: 0,
      wrongShifted: 0,
      tipShifted: 0,
      unlockRaised: 0,
      plansTouched: 0,
      snapshotsTouched: 0,
      settingsChanged: false,
    };

    const usersData = cloneJson(readJson(USERS_FILE, { users: [] })) || { users: [] };
    const users = Array.isArray(usersData.users) ? usersData.users : [];
    const pendingRuns = [];
    const pendingPlans = [];
    let usersChanged = false;
    let collided = false;

    users.forEach(function (u) {
      if (!u || !u.username) return;
      let touched = false;
      const next = u;

      if (Array.isArray(next.recentTrainingRuns)) {
        next.recentTrainingRuns = next.recentTrainingRuns.map(function (r) {
          const s = shiftRun(Object.assign({ mode: "training" }, r));
          if (s.changed) {
            stats.runRecordsShifted += 1;
            touched = true;
          }
          return s.run;
        });
      }

      const wrong = shiftWrongList(next.wrongAnswers);
      if (wrong.changed) {
        next.wrongAnswers = wrong.list;
        stats.wrongShifted += wrong.changed;
        touched = true;
      }

      if (next.levelTrainingCurrentLevel != null && Number(next.levelTrainingCurrentLevel) >= SHIFT_FROM) {
        const shifted = shiftHiddenIndex(next.levelTrainingCurrentLevel);
        if (shifted !== Math.floor(Number(next.levelTrainingCurrentLevel))) {
          next.levelTrainingCurrentLevel = shifted;
          stats.tipShifted += 1;
          touched = true;
        }
      }

      const unlock = Math.floor(Number(next.levelTrainingUnlockedMax));
      const cleared = next.trainingL16Cleared === true;
      if (cleared || (Number.isFinite(unlock) && unlock >= SHIFT_FROM)) {
        const want = Number.isFinite(unlock) && unlock >= 20 ? unlock : NEW_HIDDEN_TOP;
        if (!(Number.isFinite(unlock) && unlock >= 20) && (!Number.isFinite(unlock) || unlock !== want)) {
          next.levelTrainingUnlockedMax = want;
          stats.unlockRaised += 1;
          touched = true;
        }
      }

      const runs = runsStore.getUserRuns(next.username);
      let runsChanged = false;
      const nextRuns = (runs || []).map(function (r) {
        const s = shiftRun(r);
        if (s.changed) {
          runsChanged = true;
          stats.runRecordsShifted += 1;
        }
        return s.run;
      });
      if (runsChanged) {
        stats.runsTouched += 1;
        pendingRuns.push({ username: next.username, runs: nextRuns });
      }

      if (practicePlanStore && typeof practicePlanStore.get === "function") {
        const packed = practicePlanStore.get(next.username);
        if (packed && packed.plan) {
          const shifted = shiftPlanNode(cloneJson(packed.plan));
          if (shifted.changed) {
            stats.plansTouched += 1;
            pendingPlans.push({ username: next.username, plan: shifted.node });
          }
        }
      }

      if (touched) {
        stats.usersTouched += 1;
        usersChanged = true;
      }
    });

    const pendingSnapshots = [];
    try {
      if (fs.existsSync(monthlyDir)) {
        fs.readdirSync(monthlyDir).forEach(function (fn) {
          if (!fn || fn.toLowerCase().slice(-5) !== ".json") return;
          const fp = path.join(monthlyDir, fn);
          const doc = cloneJson(readJson(fp, null));
          const shifted = shiftMonthlyDoc(doc);
          if (shifted.collided) collided = true;
          if (shifted.changed) {
            stats.snapshotsTouched += 1;
            pendingSnapshots.push({ fp: fp, doc: shifted.doc });
          }
        });
      }
    } catch (e) {
      return { ok: false, error: "月度快照迁移失败：" + (e && e.message ? e.message : String(e)) };
    }

    if (collided) {
      return {
        ok: false,
        error: "月快照热图后出现重复关卡格。可能已有新 L20 实盘，请先核对再迁。",
      };
    }

    const settings = cloneJson(readJson(SETTINGS_FILE, null));
    const shiftedSettings = shiftCurriculumSettings(settings);
    stats.settingsChanged = !!shiftedSettings.changed;

    if (!dryRun) {
      let backupPath;
      try {
        backupPath = backupBeforeApply();
      } catch (e) {
        return {
          ok: false,
          error: "备份失败，未写盘：" + (e && e.message ? e.message : String(e)),
        };
      }
      try {
        pendingRuns.forEach(function (row) {
          runsStore.setUserRuns(row.username, row.runs);
        });
        pendingPlans.forEach(function (row) {
          practicePlanStore.set(row.username, { plan: row.plan });
        });
        if (usersChanged) writeJson(USERS_FILE, usersData);
        pendingSnapshots.forEach(function (row) {
          writeJson(row.fp, row.doc);
        });
        if (shiftedSettings.changed) writeJson(SETTINGS_FILE, shiftedSettings.settings);
        [heatmapDir, aggDir].forEach(function (dir) {
          try {
            if (!fs.existsSync(dir)) return;
            fs.readdirSync(dir).forEach(function (fn) {
              if (fn && fn.toLowerCase().slice(-5) === ".json") fs.unlinkSync(path.join(dir, fn));
            });
          } catch (e) {
            /* ignore */
          }
        });
        try {
          if (fs.existsSync(cohortFile)) fs.unlinkSync(cohortFile);
        } catch (e) {
          /* ignore */
        }
        const meta = cloneJson(readAdminMeta() || {}) || {};
        meta[META_KEY] = { at: Date.now(), stats: stats, backupPath: backupPath };
        writeAdminMeta(meta);
        return {
          ok: true,
          dryRun: false,
          alreadyDone: false,
          stats: stats,
          backupPath: backupPath,
          note: "已备份并写盘，迁移标记已打上。请刷新全体常模。",
        };
      } catch (e) {
        return {
          ok: false,
          error:
            "写盘中断，未打迁移标记。请用备份恢复后再试：" +
            backupPath +
            " · " +
            (e && e.message ? e.message : String(e)),
          backupPath: backupPath,
        };
      }
    }

    return {
      ok: true,
      dryRun: true,
      alreadyDone: false,
      stats: stats,
      note: "预览未写盘。确认后将先备份，再改写 runs / 用户进度 / 任务单 / 月快照 / 课表，并清空热图与常模缓存。",
    };
  }

  return {
    META_KEY: META_KEY,
    alreadyDone: alreadyDone,
    run: run,
    shiftHiddenIndex: shiftHiddenIndex,
  };
}

module.exports = {
  createArithHiddenIndexShift: createArithHiddenIndexShift,
  shiftHiddenIndex: shiftHiddenIndex,
  shiftCurriculumSettings: shiftCurriculumSettings,
  shiftMonthlyDoc: shiftMonthlyDoc,
  shiftRun: shiftRun,
  META_KEY: META_KEY,
};
