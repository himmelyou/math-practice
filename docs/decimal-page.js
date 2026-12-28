/**
 * 小数运算模式页面逻辑（由 docs/index.html 在 DOM 就绪后调用 JmlDecimalPage.init(deps)）
 */
(function (global) {
  const DEC_SCORE_PER_CORRECT = 5;

  let deps = null;
  let decLevel = 0;
  let decRunStartLevel = 0;
  let decUnlockedMaxBeforeRun = 0;
  let decPrestartLevel = 0;
  let decRunDeck = [];
  let decQuestionIndex = 0;
  let decWrongCount = 0;
  let decScore = 0;
  let decAttempts = [];
  let decStartTs = 0;
  let decTimerId = null;
  let decCurrent = null;
  let decQuestionShownAt = 0;
  let decInputLocked = false;

  function d() {
    return deps;
  }

  function dom() {
    return deps.dom;
  }

  function t(key) {
    return deps.t(key);
  }

  function tf(key, vars) {
    return deps.tf(key, vars);
  }

  function inGuestMode() {
    if (!deps) return false;
    return !!(typeof deps.isGuestMode === "function" ? deps.isGuestMode() : deps.isGuestMode);
  }

  function decMaxLevel() {
    const m = global.JmlDecimal && global.JmlDecimal.DECIMAL_MAX_LEVEL;
    return typeof m === "number" ? m : 5;
  }

  function decQuestionsTotal() {
    if (global.JmlDecimal && global.JmlDecimal.questionsPerRun) {
      return global.JmlDecimal.questionsPerRun(decLevel);
    }
    return 20;
  }

  function buildRunForLevel(level) {
    return global.JmlDecimal.buildRun(level, decQuestionsTotal());
  }

  function formatDecProgress(index) {
    return index + " / " + decQuestionsTotal();
  }

  function formatElapsedSec(sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m + ":" + String(s).padStart(2, "0");
  }

  function setDecFeedback(message, type) {
    if (global.JmlSoftKeyboard) {
      global.JmlSoftKeyboard.setFeedback(dom().decSoftKbdCard, message, type);
    }
  }

  function setDecSoftKeyboardVisible(visible) {
    // 懒 init：脚本已加载但未 init 时 deps 仍为 null；hide 路径必须可空跑
    if (!deps || !deps.dom) return;
    const body = document.getElementById("dec-play-body");
    if (global.JmlSoftKeyboard) {
      global.JmlSoftKeyboard.setCardVisible(dom().decSoftKbdCard, visible);
    } else if (dom().decSoftKbdCard) {
      dom().decSoftKbdCard.style.display = visible ? "flex" : "none";
    }
    if (dom().decRecentCard) dom().decRecentCard.style.display = visible ? "none" : "flex";
    if (body) body.classList.toggle("game-play-body--kbd", !!visible);
    if (typeof global.scheduleSyncPlayCompact === "function") global.scheduleSyncPlayCompact();
  }

  function syncDecAnswerInputMode() {
    if (global.JmlAnswerInput && dom().decAnswerInput) {
      global.JmlAnswerInput.syncInteractionMode(dom().decAnswerInput, {
        t: t,
        inputModeWhenUnlocked: "decimal",
        getShouldLock: function () {
          return global.JmlSoftKeyboard ? global.JmlSoftKeyboard.shouldLockForTouch() : false;
        },
      });
      global.JmlAnswerInput.syncPlaceholder(dom().decAnswerInput, t);
    }
  }

  function getDecimalCurrentLevel() {
    const user = deps.getCurrentUser();
    if (!user) return 0;
    deps.ensureUserProgressDefault(user);
    const v = user.levelDecimalCurrentLevel;
    return typeof v === "number" && Number.isFinite(v) ? Math.min(decMaxLevel(), Math.max(0, Math.floor(v))) : 0;
  }

  function getDecimalStoredUnlockedMax() {
    const user = deps.getCurrentUser();
    if (!user) return 0;
    deps.ensureUserProgressDefault(user);
    const current = getDecimalCurrentLevel();
    const cap = decMaxLevel() + 1;
    const stored =
      typeof user.levelDecimalUnlockedMax === "number" && Number.isFinite(user.levelDecimalUnlockedMax)
        ? Math.min(cap, Math.max(0, Math.floor(user.levelDecimalUnlockedMax)))
        : current;
    return Math.max(current, stored);
  }

  function getDecimalUnlockedMaxLevel() {
    return Math.min(decMaxLevel(), getDecimalStoredUnlockedMax());
  }

  function resolveDecRunOutcome(startLevel, wrongCount, unlockedMaxBefore) {
    const R = global.JmlSpecialModeRunOutcome;
    if (!R || typeof R.resolve !== "function") {
      return {
        resultKey: "keepGoing",
        savedCurrent: startLevel,
        savedUnlockedMax: unlockedMaxBefore,
        playAgainLevel: startLevel,
      };
    }
    return R.resolve({
      startLevel: startLevel,
      wrongCount: wrongCount,
      unlockedMaxBefore: unlockedMaxBefore,
      maxLevel: decMaxLevel(),
    });
  }

  async function saveDecimalProgress(currentLevel, unlockedMax) {
    currentLevel = Math.min(decMaxLevel(), Math.max(0, Math.floor(Number(currentLevel) || 0)));
    unlockedMax = Math.min(decMaxLevel() + 1, Math.max(currentLevel, Math.floor(Number(unlockedMax) || 0)));
    if (inGuestMode()) {
      const u = deps.getCachedUser && deps.getCachedUser();
      if (u) {
        u.levelDecimalCurrentLevel = currentLevel;
        u.levelDecimalUnlockedMax = unlockedMax;
        if (typeof deps.persistGuestUserCache === "function") deps.persistGuestUserCache();
      }
      return;
    }
    const name = deps.loadCurrentUsername();
    if (!name) return;
    try {
      await deps.apiPutUser(name, {
        levelDecimalCurrentLevel: currentLevel,
        levelDecimalUnlockedMax: unlockedMax,
      });
      if (deps.getCachedUser()) {
        deps.getCachedUser().levelDecimalCurrentLevel = currentLevel;
        deps.getCachedUser().levelDecimalUnlockedMax = unlockedMax;
      }
    } catch (e) {
      console.warn("同步小数运算等级失败", e);
      if (deps.getCachedUser()) {
        deps.getCachedUser().levelDecimalCurrentLevel = currentLevel;
        deps.getCachedUser().levelDecimalUnlockedMax = unlockedMax;
      }
    }
  }

  function hideDecQuestionSubtext() {
    if (!dom().decQuestionSubtext) return;
    dom().decQuestionSubtext.textContent = "";
    dom().decQuestionSubtext.style.display = "none";
  }

  function isDecFinishedUi() {
    const card = document.getElementById("dec-game-card");
    return !!(card && card.classList.contains("game-over-active"));
  }

  function decStatusStripLevelIndex() {
    return isDecFinishedUi() ? decRunStartLevel : decLevel;
  }

  function syncDecLevelTexts() {
    if (dom().decCurrentLevelName) dom().decCurrentLevelName.textContent = "L" + (decLevel + 1);
    if (dom().decLevelText) {
      dom().decLevelText.textContent = "L" + (decStatusStripLevelIndex() + 1);
    }
    if (dom().decLevelDesc && dom().decStartRow && dom().decStartRow.style.display !== "none") {
      const lk = "dec.level.L" + (decLevel + 1);
      const desc = t(lk) || "";
      dom().decLevelDesc.textContent = desc;
      dom().decLevelDesc.title = desc;
      if (dom().decLevelSelect && dom().decLevelSelect.style.display !== "none") {
        dom().decLevelDesc.style.display = desc ? "" : "none";
      }
    }
    hideDecQuestionSubtext();
    if (deps.scheduleSyncAllRuleHints) deps.scheduleSyncAllRuleHints();
  }

  function setDecLevelPickerVisible(visible) {
    if (dom().decLevelSelect) dom().decLevelSelect.style.display = visible ? "" : "none";
    if (dom().decCurrentLevelName) dom().decCurrentLevelName.style.display = visible ? "none" : "";
    if (dom().decLevelDesc) {
      dom().decLevelDesc.style.display = visible ? "" : "none";
      if (!visible) {
        dom().decLevelDesc.textContent = "";
        dom().decLevelDesc.title = "";
      }
    }
  }

  function renderDecLevelSelect() {
    if (!dom().decLevelSelect) return;
    const unlockedMax = getDecimalUnlockedMaxLevel();
    if (decLevel > unlockedMax) decLevel = unlockedMax;
    const opts = [];
    for (let lv = 0; lv <= unlockedMax; lv += 1) {
      const selected = lv === decLevel ? " selected" : "";
      opts.push('<option value="' + lv + '"' + selected + ">L" + (lv + 1) + "</option>");
    }
    dom().decLevelSelect.innerHTML = opts.join("");
    dom().decLevelSelect.value = String(decLevel);
    dom().decLevelSelect.disabled = !!deps.getIsPlaying && deps.getIsPlaying();
  }

  function setDecGameCardGameOver(active) {
    const card = document.getElementById("dec-game-card");
    if (card) card.classList.toggle("game-over-active", !!active);
  }

  function setDecHistoryVisible(visible) {
    if (dom().decRecentCard) dom().decRecentCard.style.display = visible ? "flex" : "none";
  }

  function setDecGameCardLayoutMode(mode) {
    const card = document.getElementById("dec-game-card");
    if (!card) return;
    card.classList.toggle("game-card--prestart", mode === "prestart");
    card.classList.toggle("game-card--playing", mode === "playing");
  }

  function setDecPlayBodyMode(mode) {
    const body = document.getElementById("dec-play-body");
    if (!body) return;
    body.classList.toggle("run-mode-play-body--playing", mode === "playing");
  }

  function setDecCardActionSlot(mode) {
    if (mode === "start") {
      setDecGameCardLayoutMode("prestart");
      setDecPlayBodyMode("prestart");
      setDecSoftKeyboardVisible(false);
      if (dom().decAnswerForm) dom().decAnswerForm.style.display = "";
      if (dom().decStartRow) dom().decStartRow.style.display = "";
      if (dom().decAnswerInputRow) dom().decAnswerInputRow.style.display = "none";
      return;
    }
    if (mode === "playing") {
      setDecGameCardLayoutMode("playing");
      setDecPlayBodyMode("playing");
      if (dom().decAnswerForm) dom().decAnswerForm.style.display = "";
      if (dom().decStartRow) dom().decStartRow.style.display = "none";
      if (dom().decAnswerInputRow) dom().decAnswerInputRow.style.display = "";
      setDecSoftKeyboardVisible(true);
      return;
    }
    if (dom().decAnswerForm) dom().decAnswerForm.style.display = "none";
    if (dom().decStartRow) dom().decStartRow.style.display = "none";
    setDecSoftKeyboardVisible(false);
  }

  function startDecTimer(elapsedSec) {
    const elapsed = Math.max(0, Math.floor(Number(elapsedSec) || 0));
    decStartTs = Date.now() - elapsed * 1000;
    if (decTimerId) clearInterval(decTimerId);
    decTimerId = setInterval(function () {
      const sec = Math.floor((Date.now() - decStartTs) / 1000);
      if (dom().decTimerValue) dom().decTimerValue.textContent = formatElapsedSec(sec);
    }, 250);
  }

  function stopDecTimer() {
    if (decTimerId) clearInterval(decTimerId);
    decTimerId = null;
  }

  function renderDecRecentRunsTable(runs) {
    if (!dom().decHistoryBody || !dom().decHistoryEmpty) return;
    const list = Array.isArray(runs) ? runs.slice(0, 10) : [];
    dom().decHistoryBody.innerHTML = "";
    if (!list.length) {
      dom().decHistoryEmpty.style.display = "block";
      return;
    }
    dom().decHistoryEmpty.style.display = "none";
    dom().decHistoryBody.innerHTML = list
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

  async function renderDecimalRecentRuns() {
    if (!deps) return;
    const user = deps.getCurrentUser();
    if (!user) {
      renderDecRecentRunsTable([]);
      return;
    }
    deps.ensureUserProgressDefault(user);
    const runs = Array.isArray(user.recentDecimalRuns) ? user.recentDecimalRuns : [];
    renderDecRecentRunsTable(runs);
  }

  function showDecimalPrestart(opts) {
    opts = opts || {};
    const keepLevel = opts.keepLevel === true;
    decRecommendSeq += 1;
    if (!keepLevel) {
      decLevel = Math.min(Math.max(getDecimalCurrentLevel(), 0), decMaxLevel());
    } else {
      decLevel = Math.min(
        Math.max(typeof decPrestartLevel === "number" ? decPrestartLevel : decLevel, 0),
        decMaxLevel()
      );
    }
    deps.setGameOver(false);
    deps.setIsPlaying(false);
    decQuestionIndex = 0;
    decWrongCount = 0;
    decScore = 0;
    decAttempts = [];
    decRunDeck = [];
    decCurrent = null;
    decInputLocked = false;
    decStartTs = 0;
    stopDecTimer();
    setDecFeedback("", null);

    if (dom().decTimerValue) dom().decTimerValue.textContent = "0:00";
    renderDecLevelSelect();
    if (dom().decLevelSelect) dom().decLevelSelect.disabled = false;
    setDecLevelPickerVisible(true);
    if (dom().decProgressText) dom().decProgressText.textContent = formatDecProgress(0);
    if (dom().decScoreText) dom().decScoreText.textContent = "0";
    if (dom().decWrongText) dom().decWrongText.textContent = "0";
    if (dom().decAnswerInput) {
      dom().decAnswerInput.value = "";
      dom().decAnswerInput.disabled = false;
    }

    if (dom().decQuestionText) {
      dom().decQuestionText.classList.remove("dec-question-frac");
      dom().decQuestionText.textContent = t("dec.subtitle");
      dom().decQuestionText.classList.add("rule-hint");
      dom().decQuestionText.style.display = "";
    }
    syncDecLevelTexts();
    if (dom().decGameOverPanel) dom().decGameOverPanel.style.display = "none";
    setDecGameCardGameOver(false);
    setDecCardActionSlot("start");
    if (dom().decPlayAgainBtn) dom().decPlayAgainBtn.style.display = "none";
    setDecHistoryVisible(true);
    renderDecimalRecentRuns();
    deps.updateGlobalBackButtonState();
    if (deps.scheduleSyncAllRuleHints) deps.scheduleSyncAllRuleHints();
    if (!keepLevel) {
      void applyRecommendedLevelOnPrestart();
    }
  }

  function escapeDecHtml(s) {
    if (deps.escapeHtml) return deps.escapeHtml(s);
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /** D5 单位分数：竖排真分数，不用斜杠 */
  function formatDecUnitFractionHtml(q) {
    var blankDenom = q && q.blankSide === "denom";
    var denText = blankDenom ? "?" : String(q && q.denom != null ? q.denom : "");
    var frac =
      '<span class="jml-frac" aria-hidden="true">' +
      '<span class="jml-frac-num">1</span>' +
      '<span class="jml-frac-bar"></span>' +
      '<span class="jml-frac-den">' +
      escapeDecHtml(denText) +
      "</span></span>";
    if (blankDenom) {
      return frac + '<span class="jml-frac-eq"> = </span><span class="jml-frac-rhs">' + escapeDecHtml(q.decimalText || "") + "</span>";
    }
    return frac + '<span class="jml-frac-eq"> = </span><span class="jml-frac-rhs">?</span>';
  }

  function renderDecQuestionPrompt(q) {
    const el = dom().decQuestionText;
    if (!el) return;
    el.style.display = "";
    el.classList.remove("rule-hint");
    if (q && q.displayKind === "unitFraction") {
      el.classList.add("dec-question-frac");
      el.innerHTML = formatDecUnitFractionHtml(q);
      return;
    }
    el.classList.remove("dec-question-frac");
    el.textContent = (q && (q.prompt || q.text)) || "";
  }

  function nextDecQuestion() {
    const total = decQuestionsTotal();
    if (decQuestionIndex >= total) {
      void endDecimalGame();
      return;
    }
    decCurrent = decRunDeck[decQuestionIndex] || null;
    if (!decCurrent) {
      void endDecimalGame();
      return;
    }
    decQuestionShownAt = Date.now();
    renderDecQuestionPrompt(decCurrent);
    hideDecQuestionSubtext();
    if (dom().decProgressText) {
      dom().decProgressText.textContent = formatDecProgress(decQuestionIndex + 1);
    }
    if (dom().decAnswerInput) {
      dom().decAnswerInput.value = "";
      dom().decAnswerInput.disabled = false;
    }
    decInputLocked = false;
    setDecFeedback("", null);
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
  }

  function advanceDecAfterAnswer() {
    decQuestionIndex += 1;
    if (decQuestionIndex >= decQuestionsTotal()) {
      void endDecimalGame();
      return;
    }
    nextDecQuestion();
  }

  function decimalAnswersEqual(userVal, expected) {
    const exp = parseFloat(String(expected));
    if (!Number.isFinite(exp) || !Number.isFinite(userVal)) return false;
    return Math.abs(userVal - exp) < 1e-6;
  }

  function evaluateDecAnswer(userAnswer) {
    if (!decCurrent || decInputLocked) return;
    decInputLocked = true;
    if (dom().decAnswerInput) dom().decAnswerInput.disabled = true;
    const timeSpentMs = decQuestionShownAt ? Date.now() - decQuestionShownAt : 0;
    const correct = decimalAnswersEqual(userAnswer, decCurrent.answer);
    decAttempts.push({ levelIndex: decLevel, correct: correct, timeSpentMs: timeSpentMs });

    // 小数局中不即时揭晓对错（与训练/闯关一致）；空答/非法输入仍提示
    setDecFeedback("", null);
    if (correct) {
      decScore += DEC_SCORE_PER_CORRECT;
      if (dom().decScoreText) dom().decScoreText.textContent = "--";
      advanceDecAfterAnswer();
      return;
    }

    decWrongCount += 1;
    if (dom().decWrongText) dom().decWrongText.textContent = String(decWrongCount);
    deps.recordWrongAnswer(decCurrent.text || decCurrent.prompt, decCurrent.answer, userAnswer, decLevel, "decimal");
    advanceDecAfterAnswer();
  }

  function handleDecSubmit() {
    if (deps.getGameMode() !== "decimal") return;
    if (!deps.getIsPlaying() || deps.getGameOver() || !decCurrent) return;
    const input = dom().decAnswerInput;
    if (!input) return;
    const value = input.value.trim();
    if (value === "") {
      setDecFeedback(t("game.feedback.titleHtml") + t("game.feedback.needAnswer"), null);
      return;
    }
    if (!/^\d+(\.\d+)?$/.test(value)) {
      setDecFeedback(t("game.feedback.titleHtml") + t("game.feedback.invalidNumber"), null);
      return;
    }
    const userAnswer = parseFloat(value);
    if (!Number.isFinite(userAnswer)) {
      setDecFeedback(t("game.feedback.titleHtml") + t("game.feedback.invalidNumber"), null);
      return;
    }
    input.value = "";
    evaluateDecAnswer(userAnswer);
  }

  function startDecimalGame() {
    if (deps.getGameMode() !== "decimal") return;
    if (dom().decLevelSelect && dom().decLevelSelect.value !== "") {
      const picked = Number(dom().decLevelSelect.value);
      if (Number.isFinite(picked)) decLevel = Math.max(0, Math.min(decMaxLevel(), Math.floor(picked)));
    }
    decRunStartLevel = decLevel;
    decUnlockedMaxBeforeRun = getDecimalStoredUnlockedMax();
    setDecGameCardGameOver(false);
    deps.setIsPlaying(true);
    deps.setGameOver(false);
    decQuestionIndex = 0;
    decWrongCount = 0;
    decScore = 0;
    decAttempts = [];
    decRunDeck = buildRunForLevel(decLevel);
    decCurrent = null;
    decInputLocked = false;

    if (dom().decGameOverPanel) dom().decGameOverPanel.style.display = "none";
    if (dom().decLevelSelect) dom().decLevelSelect.disabled = true;
    setDecLevelPickerVisible(false);
    syncDecLevelTexts();
    if (dom().decProgressText) dom().decProgressText.textContent = formatDecProgress(0);
    if (dom().decScoreText) dom().decScoreText.textContent = "--";
    if (dom().decWrongText) dom().decWrongText.textContent = "0";
    setDecHistoryVisible(false);
    setDecCardActionSlot("playing");
    startDecTimer();
    deps.updateGlobalBackButtonState();
    nextDecQuestion();
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
  }

  async function fetchDecimalRunsForHeat() {
    if (typeof deps.fetchUserRuns === "function") {
      try {
        return await deps.fetchUserRuns();
      } catch (e) {
        return [];
      }
    }
    return [];
  }

  async function fetchDecimalCohortForHeat() {
    if (typeof deps.fetchDecimalCohort === "function") {
      try {
        return await deps.fetchDecimalCohort();
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  /**
   * 模式下一关（解锁与选关分离）：登录走服务器；游客本地梯子/刷选兜底。
   * @param {number} [unlockedMaxHint] 局末可用 outcome.savedUnlockedMax
   * @returns {Promise<number|null>}
   */
  async function resolveDecimalRecommendedLevel(unlockedMaxHint) {
    const unlockedHint =
      unlockedMaxHint != null
        ? Math.floor(Number(unlockedMaxHint) || 0)
        : getDecimalStoredUnlockedMax();

    if (typeof deps.fetchDecimalRecommendedLevel === "function") {
      try {
        const fromApi = await deps.fetchDecimalRecommendedLevel(unlockedHint, decMaxLevel());
        if (fromApi === undefined) {
          /* fall through */
        } else if (fromApi != null && Number.isFinite(Number(fromApi))) {
          return Math.max(0, Math.min(decMaxLevel(), Math.floor(Number(fromApi))));
        } else {
          return null;
        }
      } catch (e) {
        console.warn("小数选关 API 失败，尝试本地兜底", e);
      }
    }

    const guest =
      typeof deps.isGuestMode === "function" ? deps.isGuestMode() : !!deps.isGuestMode;
    if (!guest) return null;

    const HM = global.JmlStatsHeatmap;
    if (!HM || typeof HM.buildHeatmapCells !== "function") return null;
    if (typeof HM.ensureCurriculumSettings === "function") await HM.ensureCurriculumSettings();
    const playableMax = decMaxLevel();
    const cleared = unlockedHint > playableMax;
    const cat = HM.getHeatmapCategory ? HM.getHeatmapCategory("decimal") : null;
    const levelCount = cat && cat.levelCount > 0 ? cat.levelCount : playableMax + 1;
    const modes = cat && cat.modes ? cat.modes : ["decimal"];
    const [runs, cohort] = await Promise.all([fetchDecimalRunsForHeat(), fetchDecimalCohortForHeat()]);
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
        mode: "decimal",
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

  let decRecommendSeq = 0;

  async function applyRecommendedLevelOnPrestart() {
    const seq = ++decRecommendSeq;
    let lv = null;
    const pin = typeof window !== "undefined" ? window.jmlDailyTaskPin : null;
    if (pin && pin.mode === "decimal" && pin.levelIndex != null && Number.isFinite(Number(pin.levelIndex))) {
      lv = Math.max(0, Math.min(decMaxLevel(), Math.floor(Number(pin.levelIndex))));
      window.jmlDailyTaskPin = null;
    }
    try {
      if (lv == null) lv = await resolveDecimalRecommendedLevel();
    } catch (e) {
      console.warn("小数选关失败", e);
      return;
    }
    if (seq !== decRecommendSeq) return;
    if (lv == null) return;
    if (deps.getIsPlaying && deps.getIsPlaying()) return;
    if (dom().decGameOverPanel && dom().decGameOverPanel.style.display !== "none") return;
    decLevel = lv;
    decPrestartLevel = lv;
    void saveDecimalProgress(lv, getDecimalStoredUnlockedMax());
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelDecimalCurrentLevel = lv;
    }
    renderDecLevelSelect();
    syncDecLevelTexts();
  }

  async function endDecimalGame() {
    if (deps.getGameMode() !== "decimal") return;
    if (typeof deps.clearRunDraft === "function") deps.clearRunDraft();
    deps.setIsPlaying(false);
    stopDecTimer();
    const durationSec = Math.floor((Date.now() - (decStartTs || Date.now())) / 1000);
    const startLevel = decRunStartLevel;
    let outcome = resolveDecRunOutcome(startLevel, decWrongCount, decUnlockedMaxBeforeRun);

    let speedMeta = null;
    if (typeof deps.buildSingleLevelSpeedMeta === "function") {
      try {
        speedMeta = await deps.buildSingleLevelSpeedMeta("decimal", startLevel, decAttempts.slice());
      } catch (e) {
        console.warn("小数局速度快照失败", e);
      }
    }
    const trainingMeta = speedMeta || { pickedLevel: startLevel };

    decPrestartLevel = outcome.playAgainLevel;
    decLevel = outcome.playAgainLevel;
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelDecimalCurrentLevel = outcome.savedCurrent;
      deps.getCachedUser().levelDecimalUnlockedMax = outcome.savedUnlockedMax;
    }

    setDecSoftKeyboardVisible(false);
    setDecGameCardGameOver(true);
    if (dom().decQuestionText) {
      dom().decQuestionText.classList.remove("dec-question-frac");
      dom().decQuestionText.textContent = "";
      dom().decQuestionText.style.display = "none";
    }
    hideDecQuestionSubtext();

    const applyRecommendAndProgress = async function () {
      let pickLv = null;
      try {
        pickLv = await resolveDecimalRecommendedLevel(
          Math.max(
            Math.floor(Number(outcome.savedUnlockedMax) || 0),
            Math.floor(Number(decUnlockedMaxBeforeRun) || 0)
          )
        );
      } catch (e) {
        console.warn("小数选关失败，沿用局末默认", e);
      }
      if (pickLv != null) {
        outcome = Object.assign({}, outcome, {
          playAgainLevel: pickLv,
          savedCurrent: pickLv,
        });
        decPrestartLevel = pickLv;
        decLevel = pickLv;
        if (deps.getCachedUser()) {
          deps.getCachedUser().levelDecimalCurrentLevel = pickLv;
        }
        if (dom().decGoResult && !(typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay())) {
          dom().decGoResult.textContent = t("expand.result." + outcome.resultKey);
        }
      }
      await saveDecimalProgress(outcome.savedCurrent, outcome.savedUnlockedMax);
      renderDecLevelSelect();
      syncDecLevelTexts();
    };

    const doSave = async function () {
      const ok = await deps.appendRun(
        durationSec,
        decScore,
        startLevel,
        decWrongCount,
        "decimal",
        decAttempts.slice(),
        undefined,
        undefined,
        { trainingMeta: trainingMeta }
      );
      if (ok === false) throw new Error("decimal_save_failed");
      try {
        await applyRecommendAndProgress();
      } catch (e) {
        console.warn("小数选关/进度同步失败", e);
      }
    };

    const fromDailyTask =
      typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay();
    if (fromDailyTask && typeof deps.finishDailyTaskSettlement === "function") {
      const mount =
        (dom().decGameOverPanel && dom().decGameOverPanel.parentElement) ||
        document.getElementById("dec-game-card");
      await deps.finishDailyTaskSettlement({
        abandoned: false,
        attempts: decAttempts.slice(),
        durationSec: durationSec,
        mountEl: mount,
        hideEls: dom().decGameOverPanel ? [dom().decGameOverPanel] : [],
        saveFn: doSave,
      });
    } else {
      if (dom().decGameOverPanel) dom().decGameOverPanel.style.display = "";
      if (dom().decGameOverTitle) dom().decGameOverTitle.textContent = t("expand.end.title");
      if (dom().decGoDurationLabel) dom().decGoDurationLabel.textContent = t("expand.end.time");
      if (dom().decGoDuration) {
        dom().decGoDuration.textContent = deps.formatCompactRunTime(durationSec);
      }
      if (dom().decGoScoreLabel) dom().decGoScoreLabel.textContent = t("expand.end.level");
      if (dom().decGoScore) dom().decGoScore.textContent = "L" + (startLevel + 1);
      if (dom().decGoWrongLabel) dom().decGoWrongLabel.textContent = t("expand.end.wrong");
      if (dom().decGoWrong) dom().decGoWrong.textContent = String(decWrongCount);
      if (dom().decScoreText) dom().decScoreText.textContent = String(decScore);
      if (dom().decGoResultLabel) dom().decGoResultLabel.textContent = t("expand.end.result");
      if (dom().decGoResult) {
        dom().decGoResult.textContent = t("expand.result." + outcome.resultKey);
      }
      if (dom().decPlayAgainBtn) dom().decPlayAgainBtn.style.display = "none";
      if (typeof deps.applyGuestConvertTip === "function") {
        deps.applyGuestConvertTip(dom().decGameOverPanel);
      }
      if (typeof deps.runSettlementSaveWithUi === "function" && typeof deps.makePanelSaveUi === "function") {
        const setUi = deps.makePanelSaveUi(function () {
          return dom().decPlayAgainBtn;
        }, "dec-finish-save-status");
        await deps.runSettlementSaveWithUi(setUi, doSave, null);
      } else {
        try {
          await doSave();
        } catch (e) {
          console.warn("小数局末保存/选关失败", e);
          void saveDecimalProgress(outcome.savedCurrent, outcome.savedUnlockedMax);
        }
        if (dom().decPlayAgainBtn) dom().decPlayAgainBtn.style.display = "";
      }
    }
    if (deps.getCachedUser()) {
      deps.getCachedUser().levelDecimalCurrentLevel = outcome.savedCurrent;
      deps.getCachedUser().levelDecimalUnlockedMax = outcome.savedUnlockedMax;
      if (inGuestMode() && typeof deps.persistGuestUserCache === "function") {
        deps.persistGuestUserCache();
      }
    }
    renderDecLevelSelect();
    syncDecLevelTexts();
    setDecHistoryVisible(true);
    renderDecimalRecentRuns();
    deps.setGameOver(true);
    deps.updateGlobalBackButtonState();
  }

  function abandonDecimalGame() {
    if (!deps) return;
    if (deps.getGameMode() !== "decimal") return;
    if (typeof deps.clearRunDraft === "function") deps.clearRunDraft();
    const durationSec = Math.floor((Date.now() - (decStartTs || Date.now())) / 1000);
    const doAbandonSave = async function () {
      const ok = await deps.appendRun(
        durationSec,
        0,
        decRunStartLevel,
        decWrongCount,
        "decimal",
        decAttempts.slice(),
        false,
        true
      );
      if (ok === false) throw new Error("decimal_abandon_save_failed");
    };
    deps.setIsPlaying(false);
    deps.setGameOver(true);
    stopDecTimer();
    setDecFeedback("", null);
    setDecSoftKeyboardVisible(false);
    setDecGameCardGameOver(true);
    if (dom().decQuestionText) {
      dom().decQuestionText.classList.remove("dec-question-frac");
      dom().decQuestionText.textContent = "";
      dom().decQuestionText.style.display = "none";
    }
    hideDecQuestionSubtext();
    setDecHistoryVisible(true);
    const fromDailyTask =
      typeof deps.isDailyTaskPlay === "function" && deps.isDailyTaskPlay();
    if (fromDailyTask && typeof deps.finishDailyTaskSettlement === "function") {
      const mount =
        (dom().decGameOverPanel && dom().decGameOverPanel.parentElement) ||
        document.getElementById("dec-game-card");
      void deps.finishDailyTaskSettlement({
        abandoned: true,
        attempts: decAttempts.slice(),
        durationSec: durationSec,
        mountEl: mount,
        hideEls: dom().decGameOverPanel ? [dom().decGameOverPanel] : [],
        saveFn: doAbandonSave,
      });
    } else {
      if (dom().decGameOverPanel) dom().decGameOverPanel.style.display = "";
      if (dom().decGameOverTitle) dom().decGameOverTitle.textContent = t("game.over.abandonedTitle");
      if (dom().decGoDurationLabel) dom().decGoDurationLabel.textContent = t("expand.end.time");
      if (dom().decGoDuration) dom().decGoDuration.textContent = "-";
      if (dom().decGoScoreLabel) dom().decGoScoreLabel.textContent = t("expand.end.level");
      if (dom().decGoScore) dom().decGoScore.textContent = "L" + (decLevel + 1);
      if (dom().decGoWrongLabel) dom().decGoWrongLabel.textContent = t("expand.end.wrong");
      if (dom().decGoWrong) dom().decGoWrong.textContent = String(decWrongCount);
      if (dom().decGoResultLabel) dom().decGoResultLabel.textContent = t("expand.end.result");
      if (dom().decGoResult) dom().decGoResult.textContent = t("expand.go.abandoned");
      if (dom().decPlayAgainBtn) dom().decPlayAgainBtn.style.display = "none";
      if (typeof deps.applyGuestConvertTip === "function") {
        deps.applyGuestConvertTip(dom().decGameOverPanel);
      }
      if (typeof deps.runSettlementSaveWithUi === "function" && typeof deps.makePanelSaveUi === "function") {
        const setUi = deps.makePanelSaveUi(function () {
          return dom().decPlayAgainBtn;
        }, "dec-finish-save-status");
        void deps.runSettlementSaveWithUi(setUi, doAbandonSave, null);
      } else {
        void doAbandonSave();
        if (dom().decPlayAgainBtn) dom().decPlayAgainBtn.style.display = "";
      }
    }
    deps.updateGlobalBackButtonState();
    renderDecimalRecentRuns();
  }

  function hideDecimalSection() {
    const sec = document.getElementById("decimal-section");
    if (sec) {
      sec.style.display = "none";
      sec.classList.remove("visible");
    }
    stopDecTimer();
    setDecSoftKeyboardVisible(false);
  }

  function showDecimalSection() {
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
    const psSec = document.getElementById("perfect-square-section");
    if (psSec) {
      psSec.style.display = "none";
      psSec.classList.remove("visible");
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
    const sec = document.getElementById("decimal-section");
    if (sec) {
      sec.style.display = "flex";
      sec.classList.add("visible");
    }
    showDecimalPrestart({ keepLevel: false });
    deps.updateTopTitleForCurrentView(false);
  }

  function handleModeDecimal() {
    deps.setGameMode("decimal");
    showDecimalSection();
  }

  function isDecimalPlayingNow() {
    if (!deps) return false;
    return deps.getGameMode() === "decimal" && deps.getIsPlaying() && !deps.getGameOver();
  }

  function cloneJson(value) {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch (e) {
      return null;
    }
  }

  function captureRunDraft() {
    if (!isDecimalPlayingNow()) return null;
    if (!decCurrent || decCurrent.answer == null) return null;
    if (!Array.isArray(decRunDeck) || !decRunDeck.length) return null;
    const elapsedSec = decStartTs
      ? Math.max(0, Math.floor((Date.now() - decStartTs) / 1000))
      : 0;
    return {
      v: 1,
      special: true,
      mode: "decimal",
      updatedAt: Date.now(),
      elapsedSec: elapsedSec,
      level: decLevel,
      runStartLevel: decRunStartLevel,
      unlockedMaxBeforeRun: decUnlockedMaxBeforeRun,
      score: decScore,
      wrongCount: decWrongCount,
      attempts: decAttempts.slice(),
      questionIndex: decQuestionIndex,
      runDeck: cloneJson(decRunDeck),
      current: cloneJson(decCurrent),
    };
  }

  function showDecimalSectionShellOnly() {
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
    const psSec = document.getElementById("perfect-square-section");
    if (psSec) {
      psSec.style.display = "none";
      psSec.classList.remove("visible");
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
    const sec = document.getElementById("decimal-section");
    if (sec) {
      sec.style.display = "flex";
      sec.classList.add("visible");
    }
    deps.updateTopTitleForCurrentView(false);
  }

  function resumeFromRunDraft(d) {
    if (!d || d.mode !== "decimal") return false;
    const deck = Array.isArray(d.runDeck) ? cloneJson(d.runDeck) : null;
    const current = d.current ? cloneJson(d.current) : null;
    if (!deck || !deck.length || !current || current.answer == null) return false;

    deps.setGameMode("decimal");
    showDecimalSectionShellOnly();
    decLevel = Math.max(0, Math.min(decMaxLevel(), Math.floor(Number(d.level) || 0)));
    decRunStartLevel = Math.max(
      0,
      Math.min(decMaxLevel(), Math.floor(Number(d.runStartLevel != null ? d.runStartLevel : decLevel) || 0))
    );
    decUnlockedMaxBeforeRun = Math.max(0, Math.floor(Number(d.unlockedMaxBeforeRun) || 0));
    decPrestartLevel = decLevel;
    decScore = Math.max(0, Math.floor(Number(d.score) || 0));
    decWrongCount = Math.max(0, Math.floor(Number(d.wrongCount) || 0));
    decAttempts = Array.isArray(d.attempts) ? d.attempts.slice() : [];
    decQuestionIndex = Math.max(0, Math.floor(Number(d.questionIndex) || 0));
    decRunDeck = deck;
    decCurrent = current;
    decInputLocked = false;

    setDecGameCardGameOver(false);
    deps.setIsPlaying(true);
    deps.setGameOver(false);
    if (dom().decGameOverPanel) dom().decGameOverPanel.style.display = "none";
    if (dom().decLevelSelect) {
      dom().decLevelSelect.value = String(decLevel);
      dom().decLevelSelect.disabled = true;
    }
    setDecLevelPickerVisible(false);
    syncDecLevelTexts();
    if (dom().decProgressText) {
      dom().decProgressText.textContent = formatDecProgress(decQuestionIndex + 1);
    }
    if (dom().decScoreText) dom().decScoreText.textContent = "--";
    if (dom().decWrongText) dom().decWrongText.textContent = String(decWrongCount);
    setDecHistoryVisible(false);
    setDecCardActionSlot("playing");
    startDecTimer(d.elapsedSec);
    decQuestionShownAt = Date.now();
    renderDecQuestionPrompt(decCurrent);
    hideDecQuestionSubtext();
    if (dom().decAnswerInput) {
      dom().decAnswerInput.value = "";
      dom().decAnswerInput.disabled = false;
    }
    setDecFeedback("", null);
    initDecSoftKeyboardIfNeeded();
    deps.updateGlobalBackButtonState();
    if (typeof deps.persistRunDraft === "function") deps.persistRunDraft();
    return true;
  }

  function initDecSoftKeyboardIfNeeded() {
    const card = dom().decSoftKbdCard;
    const input = dom().decAnswerInput;
    if (!card || !global.JmlSoftKeyboard) return;
    global.JmlSoftKeyboard.ensureMounted(card, "decimal", t);
    global.JmlSoftKeyboard.bind({
      cardEl: card,
      inputEl: input,
      onEnter: handleDecSubmit,
      layout: "decimal",
      t: t,
    });
    if (input && global.JmlAnswerInput) {
      global.JmlAnswerInput.bind({
        inputEl: input,
        t: t,
        inputModeWhenUnlocked: "decimal",
        onSubmit: handleDecSubmit,
        getShouldLock: function () {
          return global.JmlSoftKeyboard ? global.JmlSoftKeyboard.shouldLockForTouch() : false;
        },
      });
    }
    syncDecAnswerInputMode();
  }

  function bindEvents() {
    if (dom().decStartBtn) dom().decStartBtn.addEventListener("click", startDecimalGame);
    if (dom().decPlayAgainBtn) {
      dom().decPlayAgainBtn.addEventListener("click", function () {
        showDecimalPrestart({ keepLevel: true });
      });
    }
    if (dom().decLevelSelect) {
      dom().decLevelSelect.addEventListener("change", function () {
        if (deps.getIsPlaying && deps.getIsPlaying()) return;
        const v = Number(dom().decLevelSelect.value);
        if (!Number.isFinite(v)) return;
        decLevel = Math.max(0, Math.min(decMaxLevel(), Math.floor(v)));
        if (dom().decProgressText && !(deps.getIsPlaying && deps.getIsPlaying())) {
          dom().decProgressText.textContent = formatDecProgress(0);
        }
        syncDecLevelTexts();
      });
    }
    initDecSoftKeyboardIfNeeded();
  }

  function init(injectedDeps) {
    const first = !deps;
    deps = injectedDeps;
    if (first) bindEvents();
  }

  function getAbandonProgress() {
    if (!deps) return { answered: 0, total: 0 };
    return {
      answered: Math.max(0, Math.floor(Number(decQuestionIndex) || 0)),
      total: Math.max(0, Math.floor(Number(decQuestionsTotal()) || 0)),
    };
  }

  global.JmlDecimalPage = {
    init: init,
    hideDecimalSection: hideDecimalSection,
    showDecimalSection: showDecimalSection,
    handleModeDecimal: handleModeDecimal,
    isDecimalPlayingNow: isDecimalPlayingNow,
    abandonDecimalGame: abandonDecimalGame,
    getAbandonProgress: getAbandonProgress,
    renderDecimalRecentRuns: renderDecimalRecentRuns,
    showDecimalPrestart: showDecimalPrestart,
    captureRunDraft: captureRunDraft,
    resumeFromRunDraft: resumeFromRunDraft,
  };
})(typeof window !== "undefined" ? window : globalThis);
