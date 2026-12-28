/**
 * 平方数模式页面逻辑（由 docs/index.html 在 DOM 就绪后调用 JmlPerfectSquarePage.init(deps)）
 */
(function (global) {
  const PS_SCORE_PER_CORRECT = 5;

  let deps = null;
  let psLevel = 0;
  let psRunStartLevel = 0;
  let psUnlockedMaxBeforeRun = 0;
  let psPrestartLevel = 0;
  let psRunDeck = [];
  let psMastered = 0;
  let psWrongCount = 0;
  let psScore = 0;
  let psAttempts = [];
  let psStartTs = 0;
  let psTimerId = null;
  let psCurrent = null;
  let psQuestionShownAt = 0;
  let psInputLocked = false;

  function dom() {
    return deps.dom;
  }

  function t(key) {
    return deps.t(key);
  }

  function inGuestMode() {
    if (!deps) return false;
    return !!(typeof deps.isGuestMode === "function" ? deps.isGuestMode() : deps.isGuestMode);
  }

  function psMaxLevel() {
    const m = global.JmlPerfectSquare && global.JmlPerfectSquare.PS_MAX_LEVEL;
    return typeof m === "number" ? m : 3;
  }

  function psL4LevelIndex() {
    return global.JmlPerfectSquare && typeof global.JmlPerfectSquare.L4_LEVEL_INDEX === "number"
      ? global.JmlPerfectSquare.L4_LEVEL_INDEX
      : 3;
  }

  function psMasterTarget(level) {
    const lv = typeof level === "number" ? level : psLevel;
    if (global.JmlPerfectSquare && global.JmlPerfectSquare.questionsPerRun) {
      return global.JmlPerfectSquare.questionsPerRun(lv);
    }
    return 20;
  }

  function buildRunForLevel(level) {
    return global.JmlPerfectSquare.buildRun(level);
  }

  function formatPsProgress() {
    return psMastered + " / " + psMasterTarget();
  }

  function psRequeueWrongCard(card) {
    const tailLen = psRunDeck.length;
    if (tailLen === 0) {
      psRunDeck.push(card);
      return;
    }
    const insertAt = 1 + Math.floor(Math.random() * tailLen);
    psRunDeck.splice(insertAt, 0, card);
  }

  /** 同居/跨局查重键：L4 用 cardKey；L1–L3 用 kind+base */
  function psWrongDedupeKey(card, q) {
    if (q && q.cardKey) return "perfectSquare:" + String(q.cardKey);
    if (card && card.cardKey) return "perfectSquare:" + String(card.cardKey);
    const kind = q && q.kind != null ? q.kind : card && card.kind;
    const base = q && q.base != null ? q.base : card && card.base;
    if (kind != null && base != null && Number.isFinite(Number(base))) {
      return "perfectSquare:" + String(kind) + ":" + Math.floor(Number(base));
    }
    const text = String(
      (q && (q.text || q.prompt)) || (card && (card.text || card.prompt)) || ""
    ).trim();
    return text ? "perfectSquare:" + text : "";
  }

  let psWrongbookKeys = null;

  function materializePsQueueHead() {
    const card = psRunDeck[0];
    if (!card) return null;
    if (psLevel === psL4LevelIndex()) {
      return global.JmlPerfectSquare.materializeL4Question(card);
    }
    return card;
  }

  function formatElapsedSec(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function setPsFeedback(message, type) {
    if (global.JmlSoftKeyboard) {
      global.JmlSoftKeyboard.setFeedback(dom().psSoftKbdCard, message, type);
    }
  }

  function setPsSoftKeyboardVisible(visible) {
    // 懒 init：脚本已加载但未 init 时 deps 仍为 null；hide 路径必须可空跑
    if (!deps || !deps.dom) return;
    const body = document.getElementById("ps-play-body");
    if (global.JmlSoftKeyboard) {
      global.JmlSoftKeyboard.setCardVisible(dom().psSoftKbdCard, visible);
    } else if (dom().psSoftKbdCard) {
      dom().psSoftKbdCard.style.display = visible ? "flex" : "none";
    }
    if (dom().psRecentCard) dom().psRecentCard.style.display = visible ? "none" : "flex";
    if (body) body.classList.toggle("game-play-body--kbd", !!visible);
    if (typeof global.scheduleSyncPlayCompact === "function") global.scheduleSyncPlayCompact();
  }

  function syncPsAnswerInputMode() {
    if (global.JmlAnswerInput && dom().psAnswerInput) {
      global.JmlAnswerInput.syncInteractionMode(dom().psAnswerInput, {
        t: t,
        inputModeWhenUnlocked: "numeric",
        getShouldLock: function () {
          return global.JmlSoftKeyboard ? global.JmlSoftKeyboard.shouldLockForTouch() : false;
        },
      });
      global.JmlAnswerInput.syncPlaceholder(dom().psAnswerInput, t);
    }
  }

  function getPerfectSquareCurrentLevel() {
    const user = deps.getCurrentUser();
    if (!user) return 0;
    deps.ensureUserProgressDefault(user);
    const v = user.levelPerfectSquareCurrentLevel;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(psMaxLevel(), Math.max(0, Math.floor(v))) : 0;
  }

  function getPerfectSquareStoredUnlockedMax() {
    const user = deps.getCurrentUser();
    if (!user) return 0;
    deps.ensureUserProgressDefault(user);
    const current = getPerfectSquareCurrentLevel();
    const cap = psMaxLevel() + 1;
    const stored =
      typeof user.levelPerfectSquareUnlockedMax === "number" && Number.isFinite(user.levelPerfectSquareUnlockedMax)
        ? Math.min(cap, Math.max(0, Math.floor(user.levelPerfectSquareUnlockedMax)))
        : current;
    return Math.max(current, stored);
  }

  function getPerfectSquareUnlockedMaxLevel() {
    return Math.min(psMaxLevel(), getPerfectSquareStoredUnlockedMax());
  }

  function resolvePsRunOutcome(startLevel, wrongCount, unlockedMaxBefore) {
    const R = global.JmlSpecialModeRunOutcome;
    let outcome;
    if (!R || typeof R.resolve !== "function") {
      outcome = {
        resultKey: "keepGoing",
        savedCurrent: startLevel,
        savedUnlockedMax: unlockedMaxBefore,
        playAgainLevel: startLevel,
      };
    } else {
      outcome = R.resolve({
        startLevel: startLevel,
        wrongCount: wrongCount,
        unlockedMaxBefore: unlockedMaxBefore,
        maxLevel: psMaxLevel(),
      });
    }
    // L1 错≤1：一次解锁到 L4（可选手动跳过 L2/L3）；不解到通关位 maxLevel+1
    const start = Math.max(0, Math.floor(Number(startLevel) || 0));
    const wrong = Math.max(0, Math.floor(Number(wrongCount) || 0));
    if (start === 0 && wrong <= 1) {
      const openAll = psMaxLevel();
      const prev = Math.max(0, Math.floor(Number(outcome.savedUnlockedMax) || 0));
      if (prev < openAll) {
        outcome = Object.assign({}, outcome, {
          savedUnlockedMax: openAll,
          resultKey: outcome.resultKey === "keepGoing" ? "unlockNew" : outcome.resultKey,
        });
      }
    }
    return outcome;
  }

  async function savePerfectSquareProgress(currentLevel, unlockedMax) {
    currentLevel = Math.min(psMaxLevel(), Math.max(0, Math.floor(Number(currentLevel) || 0)));
    unlockedMax = Math.min(psMaxLevel() + 1, Math.max(currentLevel, Math.floor(Number(unlockedMax) || 0)));
    if (inGuestMode()) {
      const u = deps.getCachedUser && deps.getCachedUser();
      if (u) {
        u.levelPerfectSquareCurrentLevel = currentLevel;
        u.levelPerfectSquareUnlockedMax = unlockedMax;
        if (typeof deps.persistGuestUserCache === "function") deps.persistGuestUserCache();
      }
      return;
    }
    const name = deps.loadCurrentUsername();
    if (!name) return;
    try {
      await deps.apiPutUser(name, {
        levelPerfectSquareCurrentLevel: currentLevel,
        levelPerfectSquareUnlockedMax: unlockedMax,
      });
      if (deps.getCachedUser()) {
        deps.getCachedUser().levelPerfectSquareCurrentLevel = currentLevel;
        deps.getCachedUser().levelPerfectSquareUnlockedMax = unlockedMax;
      }
    } catch (e) {
      console.warn("同步平方数等级失败", e);
      if (deps.getCachedUser()) {
        deps.getCachedUser().levelPerfectSquareCurrentLevel = currentLevel;
        deps.getCachedUser().levelPerfectSquareUnlockedMax = unlockedMax;
      }
    }
  }

  function hidePsQuestionSubtext() {
    if (!dom().psQuestionSubtext) return;
    dom().psQuestionSubtext.textContent = "";
    dom().psQuestionSubtext.style.display = "none";
  }

  function isPsFinishedUi() {
    const card = document.getElementById("ps-game-card");
    return !!(card && card.classList.contains("game-over-active"));
  }

  function psStatusStripLevelIndex() {
    return isPsFinishedUi() ? psRunStartLevel : psLevel;
  }

  function syncPsLevelTexts() {
    if (dom().psCurrentLevelName) dom().psCurrentLevelName.textContent = "L" + (psLevel + 1);
    if (dom().psLevelText) {
      dom().psLevelText.textContent = "L" + (psStatusStripLevelIndex() + 1);
    }
    if (dom().psLevelDesc && dom().psStartRow && dom().psStartRow.style.display !== "none") {
      const lk = "ps.level.L" + (psLevel + 1);
      const desc = t(lk) || "";
      dom().psLevelDesc.textContent = desc;
      dom().psLevelDesc.title = desc;
      if (dom().psLevelSelect && dom().psLevelSelect.style.display !== "none") {
        dom().psLevelDesc.style.display = desc ? "" : "none";
      }
    }
    hidePsQuestionSubtext();
    if (deps.scheduleSyncAllRuleHints) deps.scheduleSyncAllRuleHints();
  }

  function setPsLevelPickerVisible(visible) {
    if (dom().psLevelSelect) dom().psLevelSelect.style.display = visible ? "" : "none";
    if (dom().psCurrentLevelName) dom().psCurrentLevelName.style.display = visible ? "none" : "";
    if (dom().psLevelDesc) {
      dom().psLevelDesc.style.display = visible ? "" : "none";
      if (!visible) {
        dom().psLevelDesc.textContent = "";
        dom().psLevelDesc.title = "";
      }
    }
  }

  function renderPsLevelSelect() {
    if (!dom().psLevelSelect) return;
    const unlockedMax = getPerfectSquareUnlockedMaxLevel();
    if (psLevel > unlockedMax) psLevel = unlockedMax;
    const opts = [];
    for (let lv = 0; lv <= unlockedMax; lv += 1) {
      const selected = lv === psLevel ? " selected" : "";
      opts.push('<option value="' + lv + '"' + selected + ">L" + (lv + 1) + "</option>");
    }
    dom().psLevelSelect.innerHTML = opts.join("");
    dom().psLevelSelect.value = String(psLevel);
    dom().psLevelSelect.disabled = !!deps.getIsPlaying && deps.getIsPlaying();
  }

  function setPsGameCardGameOver(active) {
    const card = document.getElementById("ps-game-card");
    if (card) card.classList.toggle("game-over-active", !!active);
  }

  function setPsHistoryVisible(visible) {
    if (dom().psRecentCard) dom().psRecentCard.style.display = visible ? "flex" : "none";
  }

  function setPsGameCardLayoutMode(mode) {
    const card = document.getElementById("ps-game-card");
    if (!card) return;
    card.classList.toggle("game-card--prestart", mode === "prestart");
    card.classList.toggle("game-card--playing", mode === "playing");
  }

  function setPsPlayBodyMode(mode) {
    const body = document.getElementById("ps-play-body");
    if (!body) return;
    body.classList.toggle("run-mode-play-body--playing", mode === "playing");
  }

  function setPsCardActionSlot(mode) {
    if (mode === "start") {
      setPsGameCardLayoutMode("prestart");
      setPsPlayBodyMode("prestart");
      setPsSoftKeyboardVisible(false);
      if (dom().psAnswerForm) dom().psAnswerForm.style.display = "";
      if (dom().psStartRow) dom().psStartRow.style.display = "";
      if (dom().psAnswerInputRow) dom().psAnswerInputRow.style.display = "none";
      return;
    }
    if (mode === "playing") {
      setPsGameCardLayoutMode("playing");
      setPsPlayBodyMode("playing");
      if (dom().psAnswerForm) dom().psAnswerForm.style.display = "";
      if (dom().psStartRow) dom().psStartRow.style.display = "none";
      if (dom().psAnswerInputRow) dom().psAnswerInputRow.style.display = "";
      setPsSoftKeyboardVisible(true);
      return;
    }
    if (dom().psAnswerForm) dom().psAnswerForm.style.display = "none";
    if (dom().psStartRow) dom().psStartRow.style.display = "none";
    setPsSoftKeyboardVisible(false);
  }

  function startPsTimer(elapsedSec) {
    const elapsed = Math.max(0, Math.floor(Number(elapsedSec) || 0));
    psStartTs = Date.now() - elapsed * 1000;
    if (psTimerId) clearInterval(psTimerId);
    psTimerId = setInterval(function () {
      const sec = Math.floor((Date.now() - psStartTs) / 1000);
      if (dom().psTimerValue) dom().psTimerValue.textContent = formatElapsedSec(sec);
    }, 250);
  }

  function stopPsTimer() {
    if (psTimerId) clearInterval(psTimerId);
    psTimerId = null;
  }

  function renderPsRecentRunsTable(runs) {
    if (!dom().psHistoryBody || !dom().psHistoryEmpty) return;
    const list = Array.isArray(runs) ? runs.slice(0, 10) : [];
    dom().psHistoryBody.innerHTML = "";
    if (!list.length) {
      dom().psHistoryEmpty.style.display = "block";
      return;
    }
    dom().psHistoryEmpty.style.display = "none";
    dom().psHistoryBody.innerHTML = list
      .map(function (r) {
        const ts = r && r.ts ? new Date(r.ts) : null;
        const dt =
          ts && !Number.isNaN(ts.getTime())
            ? String(ts.getMonth() + 1).padStart(2, "0") +
              "-" +
              String(ts.getDate()).padStart(2, "0") +
              " " +
              String(ts.getHours()).padStart(2, "0") +
              ":" +
              String(ts.getMinutes()).padStart(2, "0")
            : "-";
        const sec = Number(r && r.survivalTimeSec) || 0;
        const time = sec ? deps.formatCompactRunTime(sec) : "-";
        const wrong = Number(r && r.wrongCount) || 0;
        const lvl = Number(r && r.maxLevel);
        const lvText = Number.isFinite(lvl) ? "L" + (Math.max(0, Math.floor(lvl)) + 1) : "-";
        return (
          "<tr>" +
          '<td style="white-space:nowrap;">' +
          deps.escapeHtml(dt) +
          "</td>" +
          '<td style="white-space:nowrap;text-align:center;">' +
          deps.escapeHtml(time) +
          "</td>" +
          '<td style="text-align:center;">' +
          wrong +
          "</td>" +
          '<td style="white-space:nowrap;text-align:center;">' +
          deps.escapeHtml(lvText) +
          "</td></tr>"
        );
      })
      .join("");
  }

  async function renderPerfectSquareRecentRuns() {
    if (!deps) return;
    const user = deps.getCurrentUser();
    if (!user) {
      renderPsRecentRunsTable([]);
      return;
    }
    deps.ensureUserProgressDefault(user);
    const runs = Array.isArray(user.recentPerfectSquareRuns) ? user.recentPerfectSquareRuns : [];
    renderPsRecentRunsTable(runs);
  }

  async function fetchPerfectSquareRunsForHeat() {
    if (typeof deps.fetchUserRuns === "function") {
      try {
        return await deps.fetchUserRuns();
      } catch (e) {
        return [];
      }
    }
    return [];
  }

  async function fetchPerfectSquareCohortForHeat() {
    if (typeof deps.fetchPerfectSquareCohort === "function") {
      try {
        return await deps.fetchPerfectSquareCohort();
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  /**
   * 模式下一关：未通关梯子 / 通关后刷弱项。
   * @param {number} [unlockedMaxHint]
   * @returns {Promise<number|null>}
   */
  async function resolvePerfectSquareRecommendedLevel(unlockedMaxHint) {
    const unlockedHint =
      unlockedMaxHint != null
        ? Math.floor(Number(unlockedMaxHint) || 0)
        : getPerfectSquareStoredUnlockedMax();

    if (typeof deps.fetchPerfectSquareRecommendedLevel === "function") {
      try {
        const fromApi = await deps.fetchPerfectSquareRecommendedLevel(
          unlockedHint,
          psMaxLevel()
        );
        if (fromApi === undefined) {
          /* fall through */
        } else if (fromApi != null && Number.isFinite(Number(fromApi))) {
          return Math.max(0, Math.min(psMaxLevel(), Math.floor(Number(fromApi))));
        } else {
          return null;
        }
      } catch (e) {
        console.warn("平方数选关 API 失败，尝试本地兜底", e);
      }
    }

    const guest =
      typeof deps.isGuestMode === "function" ? deps.isGuestMode() : !!deps.isGuestMode;
    if (!guest) return null;

    const HM = global.JmlStatsHeatmap;
    if (!HM || typeof HM.buildHeatmapCells !== "function") return null;
    if (typeof HM.ensureCurriculumSettings === "function") await HM.ensureCurriculumSettings();
    const playableMax = psMaxLevel();
    const cleared = unlockedHint > playableMax;
    const cat = HM.getHeatmapCategory ? HM.getHeatmapCategory("perfectSquare") : null;
    const levelCount = cat && cat.levelCount > 0 ? cat.levelCount : playableMax + 1;
    const modes = cat && cat.modes ? cat.modes : ["perfectSquare"];
    const [runs, cohort] = await Promise.all([
      fetchPerfectSquareRunsForHeat(),
      fetchPerfectSquareCohortForHeat(),
    ]);
    const capMs = cohort && Number(cohort.timeSpentMsCap) ? Number(cohort.timeSpentMsCap) : 60 * 1000;
    const heat = HM.buildHeatmapCells({
      runs: runs || [],
      cohort: cohort && cohort.ok ? cohort : null,
      modes: modes,
      levelCount: levelCount,
      maxTimeSpentMs: capMs,
    });

    if (!cleared) {
      if (typeof HM.recommendSpecialModeLadderLevel !== "function") return null;
      const pick = HM.recommendSpecialModeLadderLevel({
        cellsResult: heat,
        unlockedMax: unlockedHint,
        playableMax: playableMax,
        runs: runs || [],
        mode: "perfectSquare",
      });
      if (!pick || pick.levelIndex == null || !Number.isFinite(Number(pick.levelIndex))) return null;
      return Math.max(0, Math.min(playableMax, Math.floor(Number(pick.levelIndex))));
    }

    if (typeof HM.recommendUnlockedWeightedBrush !== "function") return null;
    const pickBrush = HM.recommendUnlockedWeightedBrush(heat, playableMax);
    if (!pickBrush || pickBrush.levelIndex == null || !Number.isFinite(Number(pickBrush.levelIndex))) {
      return null;
    }
    return Math.max(0, Math.min(playableMax, Math.floor(Number(pickBrush.levelIndex))));
  }

  let psRecommendSeq = 0;

  async function applyRecommendedLevelOnPrestart() {
    const seq = ++psRecommendSeq;
    let lv = null;
    const pin = typeof window !== "undefined" ? window.jmlDailyTaskPin : null;
    if (pin && pin.mode === "perfectSquare" && pin.levelIndex != null && Number.isFinite(Number(pin.levelIndex))) {
      lv = Math.max(0, Math.min(psMaxLevel(), Math.floor(Number(pin.levelIndex))));
      window.jmlDailyTaskPin = null;
    }
    try {
      if (lv == null) lv = await resolvePerfectSquareRecommendedLevel();
    } catch (e) {
      console.warn("平方数选关失败", e);
      return;
    }
    if (seq !== psRecommendSeq) return;
    if (lv == null) return;
    if (deps.getIsPlaying && deps.getIsPlaying()) return;
    if (dom().psGameOverPanel && dom().psGameOverPanel.style.display !== "none") return;
    psLevel = lv;
    psPrestartLevel = lv;
    void savePerfectSquareProgress(lv, getPerfectSquareStoredUnlockedMax());
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelPerfectSquareCurrentLevel = lv;
    }
    renderPsLevelSelect();
    syncPsLevelTexts();
  }

  function showPerfectSquarePrestart(opts) {
    opts = opts || {};
    const keepLevel = opts.keepLevel === true;
    psRecommendSeq += 1;
    if (!keepLevel) {
      psLevel = Math.min(Math.max(getPerfectSquareCurrentLevel(), 0), psMaxLevel());
    } else {
      psLevel = Math.min(
        Math.max(typeof psPrestartLevel === "number" ? psPrestartLevel : psLevel, 0),
        psMaxLevel()
      );
    }
    deps.setGameOver(false);
    deps.setIsPlaying(false);
    psMastered = 0;
    psWrongCount = 0;
    psWrongbookKeys = null;
    psScore = 0;
    psAttempts = [];
    psRunDeck = [];
    psCurrent = null;
    psInputLocked = false;
    psStartTs = 0;
    stopPsTimer();
    setPsFeedback("", null);

    if (dom().psTimerValue) dom().psTimerValue.textContent = "0:00";
    renderPsLevelSelect();
    if (dom().psLevelSelect) dom().psLevelSelect.disabled = false;
    setPsLevelPickerVisible(true);
    if (dom().psProgressText) dom().psProgressText.textContent = formatPsProgress();
    if (dom().psScoreText) dom().psScoreText.textContent = "0";
    if (dom().psWrongText) dom().psWrongText.textContent = "0";
    if (dom().psAnswerInput) {
      dom().psAnswerInput.value = "";
      dom().psAnswerInput.disabled = false;
    }

    if (dom().psQuestionText) {
      dom().psQuestionText.textContent = t("ps.subtitle");
      dom().psQuestionText.classList.add("rule-hint");
      dom().psQuestionText.style.display = "";
    }
    syncPsLevelTexts();
    if (dom().psGameOverPanel) dom().psGameOverPanel.style.display = "none";
    setPsGameCardGameOver(false);
    setPsCardActionSlot("start");
    if (dom().psPlayAgainBtn) dom().psPlayAgainBtn.style.display = "none";
    setPsHistoryVisible(true);
    renderPerfectSquareRecentRuns();
    deps.updateGlobalBackButtonState();
    if (deps.scheduleSyncAllRuleHints) deps.scheduleSyncAllRuleHints();
    if (!keepLevel) {
      void applyRecommendedLevelOnPrestart();
    }
  }

  function nextPsQuestion() {
    if (psMastered >= psMasterTarget()) {
      void endPerfectSquareGame();
      return;
    }
    psCurrent = materializePsQueueHead();
    if (!psCurrent) {
      void endPerfectSquareGame();
      return;
    }
    psQuestionShownAt = Date.now();
    if (dom().psQuestionText) {
      dom().psQuestionText.style.display = "";
      dom().psQuestionText.textContent = psCurrent.prompt || psCurrent.text || "";
      dom().psQuestionText.classList.remove("rule-hint");
    }
    hidePsQuestionSubtext();
    if (dom().psProgressText) {
      dom().psProgressText.textContent = formatPsProgress();
    }
    if (dom().psAnswerInput) {
      dom().psAnswerInput.value = "";
      dom().psAnswerInput.disabled = false;
    }
    psInputLocked = false;
    setPsFeedback("", null);
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
  }

  function evaluatePsAnswer(userAnswer) {
    if (!psCurrent || psInputLocked) return;
    psInputLocked = true;
    if (dom().psAnswerInput) dom().psAnswerInput.disabled = true;
    const timeSpentMs = psQuestionShownAt ? Date.now() - psQuestionShownAt : 0;
    const correct = userAnswer === psCurrent.answer;
    psAttempts.push({ levelIndex: psLevel, correct: correct, timeSpentMs: timeSpentMs });
    const card = psRunDeck[0];

    if (correct) {
      psRunDeck.shift();
      psMastered += 1;
      psScore += PS_SCORE_PER_CORRECT;
      if (dom().psScoreText) dom().psScoreText.textContent = "--";
      if (dom().psProgressText) dom().psProgressText.textContent = formatPsProgress();
      setPsFeedback(t("game.feedback.correctSurvival"), "correct");
      setTimeout(function () {
        if (psMastered >= psMasterTarget()) {
          void endPerfectSquareGame();
        } else {
          nextPsQuestion();
        }
      }, 350);
      return;
    }

    psWrongCount += 1;
    if (dom().psWrongText) dom().psWrongText.textContent = String(psWrongCount);
    if (!psWrongbookKeys) psWrongbookKeys = new Set();
    const dedupeKey = psWrongDedupeKey(card, psCurrent);
    if (!dedupeKey || !psWrongbookKeys.has(dedupeKey)) {
      if (dedupeKey) psWrongbookKeys.add(dedupeKey);
      if (typeof deps.recordWrongAnswer === "function") {
        deps.recordWrongAnswer(
          psCurrent.text || psCurrent.prompt,
          psCurrent.answer,
          userAnswer,
          psLevel,
          "perfectSquare",
          dedupeKey ? { dedupeKey: dedupeKey } : null
        );
      }
    }
    setPsFeedback(
      t("game.feedback.incorrectPrefixHtml") +
        t("game.feedback.correctAnswerLabel") +
        "<strong>" +
        psCurrent.answer +
        "</strong>",
      "incorrect"
    );
    setTimeout(function () {
      if (card) {
        psRunDeck.shift();
        psRequeueWrongCard(card);
      }
      psInputLocked = false;
      if (psMastered >= psMasterTarget()) {
        void endPerfectSquareGame();
      } else {
        nextPsQuestion();
      }
    }, 650);
  }

  function handlePsSubmit() {
    if (deps.getGameMode() !== "perfectSquare") return;
    if (!deps.getIsPlaying() || deps.getGameOver() || !psCurrent) return;
    const input = dom().psAnswerInput;
    if (!input) return;
    const value = input.value.trim();
    if (value === "") {
      setPsFeedback(t("game.feedback.titleHtml") + t("game.feedback.needAnswer"), null);
      return;
    }
    const userAnswer = Number(value);
    if (!Number.isFinite(userAnswer) || !Number.isInteger(userAnswer)) {
      setPsFeedback(t("game.feedback.titleHtml") + t("game.feedback.invalidNumber"), null);
      return;
    }
    input.value = "";
    evaluatePsAnswer(userAnswer);
  }

  function startPerfectSquareGame() {
    if (deps.getGameMode() !== "perfectSquare") return;
    if (dom().psLevelSelect && dom().psLevelSelect.value !== "") {
      const picked = Number(dom().psLevelSelect.value);
      if (Number.isFinite(picked)) psLevel = Math.max(0, Math.min(psMaxLevel(), Math.floor(picked)));
    }
    psRunStartLevel = psLevel;
    psUnlockedMaxBeforeRun = getPerfectSquareStoredUnlockedMax();
    setPsGameCardGameOver(false);
    deps.setIsPlaying(true);
    deps.setGameOver(false);
    psMastered = 0;
    psWrongCount = 0;
    psWrongbookKeys = new Set();
    psScore = 0;
    psAttempts = [];
    psRunDeck = buildRunForLevel(psLevel);
    psCurrent = null;
    psInputLocked = false;

    if (dom().psGameOverPanel) dom().psGameOverPanel.style.display = "none";
    if (dom().psLevelSelect) dom().psLevelSelect.disabled = true;
    setPsLevelPickerVisible(false);
    syncPsLevelTexts();
    if (dom().psProgressText) dom().psProgressText.textContent = formatPsProgress();
    if (dom().psScoreText) dom().psScoreText.textContent = "--";
    if (dom().psWrongText) dom().psWrongText.textContent = "0";
    setPsHistoryVisible(false);
    setPsCardActionSlot("playing");
    startPsTimer();
    deps.updateGlobalBackButtonState();
    nextPsQuestion();
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
  }

  async function endPerfectSquareGame() {
    if (deps.getGameMode() !== "perfectSquare") return;
    if (typeof deps.clearRunDraft === "function") deps.clearRunDraft();
    deps.setIsPlaying(false);
    stopPsTimer();
    const durationSec = Math.floor((Date.now() - (psStartTs || Date.now())) / 1000);
    const startLevel = psRunStartLevel;
    let outcome = resolvePsRunOutcome(startLevel, psWrongCount, psUnlockedMaxBeforeRun);

    let speedMeta = null;
    if (typeof deps.buildSingleLevelSpeedMeta === "function") {
      try {
        speedMeta = await deps.buildSingleLevelSpeedMeta("perfectSquare", startLevel, psAttempts.slice());
      } catch (e) {
        console.warn("平方数局速度快照失败", e);
      }
    }
    const trainingMeta = speedMeta || { pickedLevel: startLevel };

    psPrestartLevel = outcome.playAgainLevel;
    psLevel = outcome.playAgainLevel;
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelPerfectSquareCurrentLevel = outcome.savedCurrent;
      deps.getCachedUser().levelPerfectSquareUnlockedMax = outcome.savedUnlockedMax;
    }

    setPsSoftKeyboardVisible(false);
    setPsGameCardGameOver(true);
    if (dom().psQuestionText) {
      dom().psQuestionText.textContent = "";
      dom().psQuestionText.style.display = "none";
    }
    hidePsQuestionSubtext();

    const applyRecommendAndProgress = async function () {
      let pickLv = null;
      try {
        pickLv = await resolvePerfectSquareRecommendedLevel(
          Math.max(
            Math.floor(Number(outcome.savedUnlockedMax) || 0),
            Math.floor(Number(psUnlockedMaxBeforeRun) || 0)
          )
        );
      } catch (e) {
        console.warn("平方数选关失败，沿用局末默认", e);
      }
      if (pickLv != null) {
        outcome = Object.assign({}, outcome, {
          playAgainLevel: pickLv,
          savedCurrent: pickLv,
        });
        psPrestartLevel = pickLv;
        psLevel = pickLv;
        if (deps.getCachedUser()) {
          deps.getCachedUser().levelPerfectSquareCurrentLevel = pickLv;
        }
        if (dom().psGoResult && !(typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay())) {
          dom().psGoResult.textContent = t("expand.result." + outcome.resultKey);
        }
      }
      await savePerfectSquareProgress(outcome.savedCurrent, outcome.savedUnlockedMax);
      renderPsLevelSelect();
      syncPsLevelTexts();
    };

    const doSave = async function () {
      const ok = await deps.appendRun(
        durationSec,
        psScore,
        startLevel,
        psWrongCount,
        "perfectSquare",
        psAttempts.slice(),
        undefined,
        undefined,
        { trainingMeta: trainingMeta }
      );
      if (ok === false) throw new Error("perfect_square_save_failed");
      try {
        await applyRecommendAndProgress();
      } catch (e) {
        console.warn("平方数选关/进度同步失败", e);
      }
    };

    const fromDailyTask =
      typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay();
    if (fromDailyTask && typeof deps.finishDailyTaskSettlement === "function") {
      const mount =
        (dom().psGameOverPanel && dom().psGameOverPanel.parentElement) ||
        document.getElementById("ps-game-card");
      await deps.finishDailyTaskSettlement({
        abandoned: false,
        attempts: psAttempts.slice(),
        durationSec: durationSec,
        mountEl: mount,
        hideEls: dom().psGameOverPanel ? [dom().psGameOverPanel] : [],
        saveFn: doSave,
      });
    } else {
      if (dom().psGameOverPanel) dom().psGameOverPanel.style.display = "";
      if (dom().psGameOverTitle) dom().psGameOverTitle.textContent = t("expand.end.title");
      if (dom().psGoDurationLabel) dom().psGoDurationLabel.textContent = t("expand.end.time");
      if (dom().psGoDuration) {
        dom().psGoDuration.textContent = deps.formatCompactRunTime(durationSec);
      }
      if (dom().psGoScoreLabel) dom().psGoScoreLabel.textContent = t("expand.end.level");
      if (dom().psGoScore) dom().psGoScore.textContent = "L" + (startLevel + 1);
      if (dom().psGoWrongLabel) dom().psGoWrongLabel.textContent = t("expand.end.wrong");
      if (dom().psGoWrong) dom().psGoWrong.textContent = String(psWrongCount);
      if (dom().psScoreText) dom().psScoreText.textContent = String(psScore);
      if (dom().psGoResultLabel) dom().psGoResultLabel.textContent = t("expand.end.result");
      if (dom().psGoResult) {
        dom().psGoResult.textContent = t("expand.result." + outcome.resultKey);
      }
      if (dom().psPlayAgainBtn) dom().psPlayAgainBtn.style.display = "none";
      if (typeof deps.applyGuestConvertTip === "function") {
        deps.applyGuestConvertTip(dom().psGameOverPanel);
      }
      if (typeof deps.runSettlementSaveWithUi === "function" && typeof deps.makePanelSaveUi === "function") {
        const setUi = deps.makePanelSaveUi(function () {
          return dom().psPlayAgainBtn;
        }, "ps-finish-save-status");
        await deps.runSettlementSaveWithUi(setUi, doSave, null);
      } else {
        try {
          await doSave();
        } catch (e) {
          console.warn("平方数局末保存/选关失败", e);
          void savePerfectSquareProgress(outcome.savedCurrent, outcome.savedUnlockedMax);
        }
        if (dom().psPlayAgainBtn) dom().psPlayAgainBtn.style.display = "";
      }
    }
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelPerfectSquareCurrentLevel = outcome.savedCurrent;
      deps.getCachedUser().levelPerfectSquareUnlockedMax = outcome.savedUnlockedMax;
      if (inGuestMode() && typeof deps.persistGuestUserCache === "function") {
        deps.persistGuestUserCache();
      }
    }
    renderPsLevelSelect();
    syncPsLevelTexts();
    setPsHistoryVisible(true);
    renderPerfectSquareRecentRuns();
    deps.setGameOver(true);
    deps.updateGlobalBackButtonState();
  }

  function abandonPerfectSquareGame() {
    if (!deps) return;
    if (deps.getGameMode() !== "perfectSquare") return;
    if (typeof deps.clearRunDraft === "function") deps.clearRunDraft();
    const durationSec = Math.floor((Date.now() - (psStartTs || Date.now())) / 1000);
    const doAbandonSave = async function () {
      const ok = await deps.appendRun(
        durationSec,
        0,
        psRunStartLevel,
        psWrongCount,
        "perfectSquare",
        psAttempts.slice(),
        false,
        true
      );
      if (ok === false) throw new Error("perfect_square_abandon_save_failed");
    };
    deps.setIsPlaying(false);
    deps.setGameOver(true);
    stopPsTimer();
    setPsFeedback("", null);
    setPsSoftKeyboardVisible(false);
    setPsGameCardGameOver(true);
    if (dom().psQuestionText) {
      dom().psQuestionText.textContent = "";
      dom().psQuestionText.style.display = "none";
    }
    hidePsQuestionSubtext();
    setPsHistoryVisible(true);
    const fromDailyTask =
      typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay();
    if (fromDailyTask && typeof deps.finishDailyTaskSettlement === "function") {
      const mount =
        (dom().psGameOverPanel && dom().psGameOverPanel.parentElement) ||
        document.getElementById("ps-game-card");
      void deps.finishDailyTaskSettlement({
        abandoned: true,
        attempts: psAttempts.slice(),
        durationSec: durationSec,
        mountEl: mount,
        hideEls: dom().psGameOverPanel ? [dom().psGameOverPanel] : [],
        saveFn: doAbandonSave,
      });
    } else {
      if (dom().psGameOverPanel) dom().psGameOverPanel.style.display = "";
      if (dom().psGameOverTitle) dom().psGameOverTitle.textContent = t("game.over.abandonedTitle");
      if (dom().psGoDurationLabel) dom().psGoDurationLabel.textContent = t("expand.end.time");
      if (dom().psGoDuration) dom().psGoDuration.textContent = "-";
      if (dom().psGoScoreLabel) dom().psGoScoreLabel.textContent = t("expand.end.level");
      if (dom().psGoScore) dom().psGoScore.textContent = "L" + (psLevel + 1);
      if (dom().psGoWrongLabel) dom().psGoWrongLabel.textContent = t("expand.end.wrong");
      if (dom().psGoWrong) dom().psGoWrong.textContent = String(psWrongCount);
      if (dom().psGoResultLabel) dom().psGoResultLabel.textContent = t("expand.end.result");
      if (dom().psGoResult) dom().psGoResult.textContent = t("expand.go.abandoned");
      if (dom().psPlayAgainBtn) dom().psPlayAgainBtn.style.display = "none";
      if (typeof deps.applyGuestConvertTip === "function") {
        deps.applyGuestConvertTip(dom().psGameOverPanel);
      }
      if (typeof deps.runSettlementSaveWithUi === "function" && typeof deps.makePanelSaveUi === "function") {
        const setUi = deps.makePanelSaveUi(function () {
          return dom().psPlayAgainBtn;
        }, "ps-finish-save-status");
        void deps.runSettlementSaveWithUi(setUi, doAbandonSave, null);
      } else {
        void doAbandonSave();
        if (dom().psPlayAgainBtn) dom().psPlayAgainBtn.style.display = "";
      }
    }
    deps.updateGlobalBackButtonState();
    renderPerfectSquareRecentRuns();
  }

  function hidePerfectSquareSection() {
    const sec = document.getElementById("perfect-square-section");
    if (sec) {
      sec.style.display = "none";
      sec.classList.remove("visible");
    }
    stopPsTimer();
    setPsSoftKeyboardVisible(false);
  }

  function showPerfectSquareSection() {
    deps.setTopActionsVisible(false);
    if (dom().homeSection) dom().homeSection.classList.add("hidden");
    if (dom().gameSection) dom().gameSection.classList.remove("visible");
    if (dom().expandSection) {
      dom().expandSection.classList.remove("visible");
      dom().expandSection.style.display = "none";
    }
    if (dom().wrongbookSection) dom().wrongbookSection.style.display = "none";
    const statsSection = document.getElementById("stats-section");
    if (statsSection) statsSection.classList.remove("visible");
    const rankingSection = document.getElementById("ranking-section");
    if (rankingSection) rankingSection.style.display = "none";
    const primeSection = document.getElementById("prime-composite-section");
    if (primeSection) {
      primeSection.style.display = "none";
      primeSection.classList.remove("visible");
    }
    if (deps.primeCompositeResetToIdle) deps.primeCompositeResetToIdle();
    const avatarPickerSec = document.getElementById("avatar-picker-section");
    if (avatarPickerSec) avatarPickerSec.style.display = "none";
    const decSec = document.getElementById("decimal-section");
    if (decSec) {
      decSec.style.display = "none";
      decSec.classList.remove("visible");
    }
    const divSec = document.getElementById("divisibility-section");
    if (divSec) {
      divSec.style.display = "none";
      divSec.classList.remove("visible");
    }
    const fmSec = document.getElementById("factors-multiples-section");
    if (fmSec) {
      fmSec.style.display = "none";
      fmSec.classList.remove("visible");
    }
    const sec = document.getElementById("perfect-square-section");
    if (sec) {
      sec.style.display = "flex";
      sec.classList.add("visible");
    }
    showPerfectSquarePrestart({ keepLevel: false });
    deps.updateTopTitleForCurrentView(false);
  }

  function handleModePerfectSquare() {
    deps.setGameMode("perfectSquare");
    showPerfectSquareSection();
  }

  function isPerfectSquarePlayingNow() {
    if (!deps) return false;
    return deps.getGameMode() === "perfectSquare" && deps.getIsPlaying() && !deps.getGameOver();
  }

  function cloneJson(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (e) {
      return null;
    }
  }

  function captureRunDraft() {
    if (!isPerfectSquarePlayingNow()) return null;
    if (!psCurrent || psCurrent.answer == null) return null;
    if (!Array.isArray(psRunDeck) || !psRunDeck.length) return null;
    const elapsedSec = psStartTs
      ? Math.max(0, Math.floor((Date.now() - psStartTs) / 1000))
      : 0;
    return {
      v: 1,
      special: true,
      mode: "perfectSquare",
      updatedAt: Date.now(),
      elapsedSec: elapsedSec,
      level: psLevel,
      runStartLevel: psRunStartLevel,
      unlockedMaxBeforeRun: psUnlockedMaxBeforeRun,
      score: psScore,
      wrongCount: psWrongCount,
      mastered: psMastered,
      attempts: psAttempts.slice(),
      runDeck: cloneJson(psRunDeck),
      current: cloneJson(psCurrent),
    };
  }

  function showPerfectSquareSectionShellOnly() {
    deps.setTopActionsVisible(false);
    if (dom().homeSection) dom().homeSection.classList.add("hidden");
    if (dom().gameSection) dom().gameSection.classList.remove("visible");
    if (dom().expandSection) {
      dom().expandSection.classList.remove("visible");
      dom().expandSection.style.display = "none";
    }
    if (dom().wrongbookSection) dom().wrongbookSection.style.display = "none";
    const statsSection = document.getElementById("stats-section");
    if (statsSection) statsSection.classList.remove("visible");
    const rankingSection = document.getElementById("ranking-section");
    if (rankingSection) rankingSection.style.display = "none";
    const achievementWallSection = document.getElementById("achievement-wall-section");
    if (achievementWallSection) achievementWallSection.style.display = "none";
    const primeSection = document.getElementById("prime-composite-section");
    if (primeSection) {
      primeSection.style.display = "none";
      primeSection.classList.remove("visible");
    }
    if (deps.primeCompositeResetToIdle) deps.primeCompositeResetToIdle();
    const avatarPickerSec = document.getElementById("avatar-picker-section");
    if (avatarPickerSec) avatarPickerSec.style.display = "none";
    const decSec = document.getElementById("decimal-section");
    if (decSec) {
      decSec.style.display = "none";
      decSec.classList.remove("visible");
    }
    const divSec = document.getElementById("divisibility-section");
    if (divSec) {
      divSec.style.display = "none";
      divSec.classList.remove("visible");
    }
    const fmSec = document.getElementById("factors-multiples-section");
    if (fmSec) {
      fmSec.style.display = "none";
      fmSec.classList.remove("visible");
    }
    const sec = document.getElementById("perfect-square-section");
    if (sec) {
      sec.style.display = "flex";
      sec.classList.add("visible");
    }
    deps.updateTopTitleForCurrentView(false);
  }

  function resumeFromRunDraft(d) {
    if (!d || d.mode !== "perfectSquare") return false;
    const deck = Array.isArray(d.runDeck) ? cloneJson(d.runDeck) : null;
    const current = d.current ? cloneJson(d.current) : null;
    if (!deck || !deck.length || !current || current.answer == null) return false;

    deps.setGameMode("perfectSquare");
    showPerfectSquareSectionShellOnly();
    psLevel = Math.max(0, Math.min(psMaxLevel(), Math.floor(Number(d.level) || 0)));
    psRunStartLevel = Math.max(
      0,
      Math.min(psMaxLevel(), Math.floor(Number(d.runStartLevel != null ? d.runStartLevel : psLevel) || 0))
    );
    psUnlockedMaxBeforeRun = Math.max(0, Math.floor(Number(d.unlockedMaxBeforeRun) || 0));
    psPrestartLevel = psLevel;
    psScore = Math.max(0, Math.floor(Number(d.score) || 0));
    psWrongCount = Math.max(0, Math.floor(Number(d.wrongCount) || 0));
    psMastered = Math.max(0, Math.floor(Number(d.mastered) || 0));
    psAttempts = Array.isArray(d.attempts) ? d.attempts.slice() : [];
    psWrongbookKeys = new Set();
    psRunDeck = deck;
    psCurrent = current;
    psInputLocked = false;

    setPsGameCardGameOver(false);
    deps.setIsPlaying(true);
    deps.setGameOver(false);
    if (dom().psGameOverPanel) dom().psGameOverPanel.style.display = "none";
    if (dom().psLevelSelect) {
      dom().psLevelSelect.value = String(psLevel);
      dom().psLevelSelect.disabled = true;
    }
    setPsLevelPickerVisible(false);
    syncPsLevelTexts();
    if (dom().psProgressText) dom().psProgressText.textContent = formatPsProgress();
    if (dom().psScoreText) dom().psScoreText.textContent = "--";
    if (dom().psWrongText) dom().psWrongText.textContent = String(psWrongCount);
    setPsHistoryVisible(false);
    setPsCardActionSlot("playing");
    startPsTimer(d.elapsedSec);
    psQuestionShownAt = Date.now();
    if (dom().psQuestionText) {
      dom().psQuestionText.style.display = "";
      dom().psQuestionText.textContent = psCurrent.prompt || psCurrent.text || "";
      dom().psQuestionText.classList.remove("rule-hint");
    }
    hidePsQuestionSubtext();
    if (dom().psAnswerInput) {
      dom().psAnswerInput.value = "";
      dom().psAnswerInput.disabled = false;
    }
    setPsFeedback("", null);
    initPsSoftKeyboardIfNeeded();
    deps.updateGlobalBackButtonState();
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
    return true;
  }

  function initPsSoftKeyboardIfNeeded() {
    const card = dom().psSoftKbdCard;
    const input = dom().psAnswerInput;
    if (!card || !global.JmlSoftKeyboard) return;
    global.JmlSoftKeyboard.ensureMounted(card, "integer", t);
    global.JmlSoftKeyboard.bind({
      cardEl: card,
      inputEl: input,
      onEnter: handlePsSubmit,
      layout: "integer",
      t: t,
    });
    if (input && global.JmlAnswerInput) {
      global.JmlAnswerInput.bind({
        inputEl: input,
        t: t,
        inputModeWhenUnlocked: "numeric",
        onSubmit: handlePsSubmit,
        getShouldLock: function () {
          return global.JmlSoftKeyboard ? global.JmlSoftKeyboard.shouldLockForTouch() : false;
        },
      });
    }
    syncPsAnswerInputMode();
  }

  function bindEvents() {
    if (dom().psStartBtn) dom().psStartBtn.addEventListener("click", startPerfectSquareGame);
    if (dom().psPlayAgainBtn) {
      dom().psPlayAgainBtn.addEventListener("click", function () {
        showPerfectSquarePrestart({ keepLevel: true });
      });
    }
    if (dom().psLevelSelect) {
      dom().psLevelSelect.addEventListener("change", function () {
        if (deps.getIsPlaying && deps.getIsPlaying()) return;
        const v = Number(dom().psLevelSelect.value);
        if (!Number.isFinite(v)) return;
        psLevel = Math.max(0, Math.min(psMaxLevel(), Math.floor(v)));
        if (dom().psProgressText && !(deps.getIsPlaying && deps.getIsPlaying())) {
          dom().psProgressText.textContent = formatPsProgress();
        }
        syncPsLevelTexts();
      });
    }
    initPsSoftKeyboardIfNeeded();
  }

  function init(injectedDeps) {
    const first = !deps;
    deps = injectedDeps;
    if (first) bindEvents();
  }

  function getAbandonProgress() {
    if (!deps) return { answered: 0, total: 0 };
    return {
      answered: Array.isArray(psAttempts) ? psAttempts.length : 0,
      total: Math.max(0, Math.floor(Number(psMasterTarget(psRunStartLevel)) || 0)),
    };
  }

  global.JmlPerfectSquarePage = {
    init: init,
    hidePerfectSquareSection: hidePerfectSquareSection,
    showPerfectSquareSection: showPerfectSquareSection,
    handleModePerfectSquare: handleModePerfectSquare,
    isPerfectSquarePlayingNow: isPerfectSquarePlayingNow,
    abandonPerfectSquareGame: abandonPerfectSquareGame,
    getAbandonProgress: getAbandonProgress,
    renderPerfectSquareRecentRuns: renderPerfectSquareRecentRuns,
    showPerfectSquarePrestart: showPerfectSquarePrestart,
    captureRunDraft: captureRunDraft,
    resumeFromRunDraft: resumeFromRunDraft,
  };
})(typeof window !== "undefined" ? window : globalThis);
