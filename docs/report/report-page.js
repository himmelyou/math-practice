/**
 * 学员数据页：挑战记录 / 错题本 / 数据分析 / 月度报告
 */
(function () {
  var LEVEL_NAMES = [
    '第 1 级 · 一位数加法入门',
    '第 2 级 · 一位数加法进阶',
    '第 3 级 · 一位数加减混合',
    '第 4 级 · 两位数加减基础',
    '第 5 级 · 两位数加一位数/整十数',
    '第 6 级 · 两位数减一位数/整十数',
    '第 7 级 · 两位数加两位数（进位）',
    '第 8 级 · 两位数减两位数（退位）',
    '第 9 级 · 两位数加减混合',
    '第 10 级 · 乘法口诀基础',
    '第 11 级 · 两位除一位整除',
    '第 12 级 · 两位数加两位数（结果超100）',
    '第 13 级 · 两位乘一位',
    '第 14 级 · 两位乘一位的逆运算',
    '第 15 级 · 不带括号的四则运算',
    '第 16 级 · 带括号的四则运算',
    '第 17 级 · 最高四位数加减',
  ];

  var DECIMAL_LEVEL_NAMES = [
    '第 1 级 · 一位小数与整数混合加减',
    '第 2 级 · 一位与两位小数混合加减',
    '第 3 级 · 乘或除以 10ⁿ',
    '第 4 级 · 小数乘除一位整数',
    '第 5 级 · 单位分数与小数互化',
    '第 6 级 · 小数乘除小数',
  ];

  var PERFECT_SQUARE_LEVEL_NAMES = [
    '第 1 级 · 2～11 的平方',
    '第 2 级 · 2～20 的平方',
    '第 3 级 · 2～30 的平方',
    '第 4 级 · 2/3/5 质因数的幂',
  ];

  var FACTORS_MULTIPLES_LEVEL_NAMES = [
    'Y1 · 因数',
    'Y2 · 倍数',
    'Y3 · 最大公因数 · 入门',
    'Y4 · 最小公倍数 · 入门',
    'Y5 · 最大公因数 · 进阶',
    'Y6 · 最小公倍数 · 进阶',
  ];

  var DIVISIBILITY_LEVEL_NAMES = [
    '第 1 级 · 2 与 5 的整除',
    '第 2 级 · 3 与 9 的整除',
    '第 3 级 · 4 与 8 的整除',
    '第 4 级 · 6 与 12 的整除',
  ];

  var EXPAND_BRACKETS_LEVEL_NAMES = [
    '第 1 级 · 一层括号（整数）',
    '第 2 级 · 乘除去括号',
    '第 3 级 · 分配并算积',
    '第 4 级 · 分配并算积（进阶）',
    '第 5 级 · 两括号相乘',
  ];

  var MODE_LABEL = {
    survival: '生存模式',
    level: '闯关模式',
    training: '训练模式',
    decimal: '小数运算',
    perfectSquare: '平方数',
    divisibility: '整除',
    factorsMultiples: '因数倍数',
    primeComposite: '质数合数',
    expandBrackets: '拆括号',
    memoryTraining: '记忆力',
  };

  /** 挑战记录类型筛选项顺序 */
  var RUNS_MODE_FILTER_ORDER = [
    'training',
    'level',
    'survival',
    'decimal',
    'perfectSquare',
    'divisibility',
    'factorsMultiples',
    'primeComposite',
    'expandBrackets',
    'memoryTraining',
  ];

  var WRONG_ANSWER_MODES = {
    survival: true,
    level: true,
    training: true,
    decimal: true,
    perfectSquare: true,
    divisibility: true,
    factorsMultiples: true,
    primeComposite: true,
  };

  var WRONG_ANSWER_LEVEL_MAX = {
    survival: 15, // 闯关/生存公开档顶 L16
    level: 15,
    training: 19, // 训练含隐藏档至 L20
    decimal: 5,
    perfectSquare: 3,
    divisibility: 4,
    factorsMultiples: 5,
    primeComposite: 0,
  };

  function normalizeWrongAnswerMode(mode) {
    var m = String(mode || '').trim();
    return WRONG_ANSWER_MODES[m] ? m : 'level';
  }

  function clampWrongAnswerLevelIndex(mode, levelIndex) {
    var max = WRONG_ANSWER_LEVEL_MAX[normalizeWrongAnswerMode(mode)];
    if (typeof max !== 'number') max = 15;
    var lv = typeof levelIndex === 'number' && Number.isFinite(levelIndex) ? Math.floor(levelIndex) : 0;
    return Math.max(0, Math.min(max, lv));
  }

  function formatWrongAnswerLevelLabel(mode, levelIndex) {
    var m = normalizeWrongAnswerMode(mode);
    if (m === 'primeComposite') return '质数合数';
    var n = clampWrongAnswerLevelIndex(m, levelIndex) + 1;
    if (m === 'decimal') return 'D' + n;
    if (m === 'divisibility') return 'Z' + n;
    if (m === 'factorsMultiples') return 'Y' + n;
    if (m === 'perfectSquare') return 'L' + n;
    return 'L' + n;
  }

  function formatWrongAnswerMeta(w) {
    if (!w || typeof w !== 'object') return '';
    var levelLabel = w.levelLabel;
    if (!levelLabel && w.levelIndex != null) {
      levelLabel = formatWrongAnswerLevelLabel(w.mode || 'level', w.levelIndex);
    }
    if (!levelLabel) return '';
    var modeLabel = MODE_LABEL[normalizeWrongAnswerMode(w.mode)];
    if (w.mode && modeLabel && w.mode !== 'level' && w.mode !== 'survival' && w.mode !== 'training') {
      return modeLabel + ' · ' + levelLabel;
    }
    return levelLabel;
  }

  var state = {
    usersAll: [],
    userScope: 'all',
    runs: [],
    /** 挑战记录类型筛选：空=全部；值为规范 mode（如 training） */
    runsModeFilter: '',
    /** 挑战记录分页（服务端每次最多 50） */
    runsPageSize: 50,
    runsTotal: 0,
    runsHasMore: false,
    runsLoadingMore: false,
    runsModeCounts: null,
    /** 任务历史分页 */
    historyPageSize: 50,
    historyTotal: 0,
    historyHasMore: false,
    historyLoadingMore: false,
    userDetail: null,
    selectedUsername: '',
    loadedStudentUsername: '',
    statsBuiltFor: '',
    agg: null,
    aggByCategory: {},
    chartModel: null,
    statsLevelIndex: 0,
    chartCategoryId: 'arithmetic',
    expandedCategoryId: 'arithmetic',
    selectionHint: null,
    statsRevision: 0,
    runsLoadedFor: '',
    /** 多学员 LRU：username → bag；切换已打开过的人可零请求 */
    studentBagCache: Object.create(null),
    studentBagCacheOrder: [],
    loadError: '',
    cohort: null,
    cohortByCategory: {},
    cohortError: '',
    heat: null,
    heatByCategory: {},
    heatmapFromServer: false,
    workspaceHasExtras: false,
    practiceAdvice: null,
    practiceAdviceError: '',
    practiceAdviceLoading: false,
    studentLoadSeq: 0,
    studentLoadAbort: null,
    overviewRows: [],
    /** true = 已拉过全员概览；false = 仅有零散单人行（深链/切换补齐） */
    overviewComplete: false,
    overviewLoading: false,
    overviewError: '',
    overviewBuiltAt: 0,
    /** 概览水位：上次同步时服务端 maxLastGameTs（增量刷新用） */
    overviewMaxLastGameTs: 0,
    /** 概览同步时的四则常模 builtAt */
    overviewCohortBuiltAt: 0,
    /** 当前已加载常模世代（各模式 builtAt 最大值）；个人 bag / 热图与之对照 */
    cohortGenerationMs: 0,
    /** 当前学员热图物化时对照的常模世代 */
    loadedStatsCohortBuiltAt: 0,
    overviewSortKey: 'lastGameTs',
    overviewSortDir: 'desc',
    overviewColOrder: null,
    overviewColDragFrom: '',
    /** 训练选关 Debug 最近一次完整 JSON（供复制） */
    trainDebugPayload: null,
    serverTrainingPick: null,
    /** 小数/平方数/整除下一关（admin category-next-levels） */
    serverCategoryNext: null,
    monthlyReports: [],
    monthlyReportsLatest: '',
    monthlyReportsCurrent: '',
    monthlyReportsError: '',
    monthlyReportsLoading: false,
    monthlySnapshots: [],
    monthlySnapshotsError: '',
    monthlySnapshotDetail: null,
    monthlyView: {
      monthKey: '',
      fileName: '',
      downloadFileName: '',
      dataUrl: '',
      canForce: false,
      busy: false,
    },
  };

  var REPORT_LANG_KEY = 'jml_report_lang_v1';
  var REPORT_USER_SCOPE_KEY = 'jml_report_user_scope_v1';
  var REPORT_OVERVIEW_SORT_KEY = 'jml_report_overview_sort_v1';
  var REPORT_OVERVIEW_COLS_KEY = 'jml_report_overview_cols_v1';
  var OVERVIEW_SORTABLE_KEYS = {
    username: 'username',
    grade: 'gradeSort',
    lastGameTs: 'lastGameTs',
    practiceDurationLast30: 'practiceSecLast30',
    levelProgress: 'levelProgressSort',
    levelClearEstimate: 'levelClearEstimateSort',
    trainingProgress: 'trainingProgressSort',
    survivalProgress: 'survivalProgressSort',
    memoryInstantProgress: 'memoryInstantProgressSort',
    memoryWorkingProgress: 'memoryWorkingProgressSort',
    primeProgress: 'primeProgressSec',
    divisibilityProgress: 'divisibilityProgressSort',
    factorsMultiplesProgress: 'factorsMultiplesProgressSort',
    perfectSquareProgress: 'perfectSquareProgressSort',
    decimalProgress: 'decimalProgressSort',
    expandProgress: 'expandProgressSort',
  };
  var OVERVIEW_DEFAULT_COL_ORDER = [
    'username',
    'grade',
    'adminNote',
    'nickname',
    'practiceDurationLast30',
    'lastGameTs',
    'levelProgress',
    'levelClearEstimate',
    'trainingProgress',
    'survivalProgress',
    'memoryInstantProgress',
    'memoryWorkingProgress',
    'primeProgress',
    'perfectSquareProgress',
    'divisibilityProgress',
    'factorsMultiplesProgress',
    'decimalProgress',
    'expandProgress',
  ];
  var OVERVIEW_COL_META = {
    username: { title: '用户名', sortKey: 'username', tdClass: 'jml-ov-col-user' },
    grade: { title: '年级', sortKey: 'grade', tdClass: 'jml-ov-col-grade' },
    adminNote: {
      title: '备注',
      titleAttr: '管理员自用备注，最多 20 字',
      tdClass: 'jml-ov-col-note',
    },
    nickname: { title: '昵称', tdClass: 'jml-ov-col-nick' },
    practiceDurationLast30: {
      title: '最近30天练习时长',
      titleAttr: '累加对局时长；单局最多计45分钟；不含连击-only、记忆训练（与月报一致）',
      sortKey: 'practiceDurationLast30',
      thClass: 'num',
      tdClass: 'jml-ov-col-practice30 num',
    },
    lastGameTs: { title: '最后上线时间', sortKey: 'lastGameTs', tdClass: 'jml-ov-col-lastgame' },
    levelProgress: { title: '闯关', sortKey: 'levelProgress', thClass: 'num', tdClass: 'jml-ov-col-prog num' },
    levelClearEstimate: {
      title: '闯关预计',
      titleAttr: '热图预估全通（L1–L16 均速×10×1.1；缺格为 —）',
      sortKey: 'levelClearEstimate',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    trainingProgress: {
      title: '训练流畅',
      sortKey: 'trainingProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    survivalProgress: {
      title: '生存',
      sortKey: 'survivalProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    memoryInstantProgress: {
      title: '瞬时',
      sortKey: 'memoryInstantProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    memoryWorkingProgress: {
      title: '工作记忆',
      sortKey: 'memoryWorkingProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    primeProgress: {
      title: '质数(用时)',
      sortKey: 'primeProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    perfectSquareProgress: {
      title: '平方数',
      sortKey: 'perfectSquareProgress',
      tdClass: 'jml-ov-col-prog',
    },
    divisibilityProgress: {
      title: '整除',
      sortKey: 'divisibilityProgress',
      thClass: 'num',
      tdClass: 'jml-ov-col-prog num',
    },
    factorsMultiplesProgress: {
      title: '因数倍数',
      sortKey: 'factorsMultiplesProgress',
      tdClass: 'jml-ov-col-prog',
    },
    decimalProgress: { title: '小数', sortKey: 'decimalProgress', tdClass: 'jml-ov-col-prog' },
    expandProgress: { title: '拆括号', sortKey: 'expandProgress', tdClass: 'jml-ov-col-prog' },
  };
  var reportI18nRuntime = { zhHant: {}, en: {} };

  function getReportLang() {
    try {
      var v = localStorage.getItem(REPORT_LANG_KEY) || '';
      return v === 'en' ? 'en' : 'zhHant';
    } catch (e) {
      return 'zhHant';
    }
  }

  function setReportLang(lang) {
    var next = lang === 'en' ? 'en' : 'zhHant';
    try {
      localStorage.setItem(REPORT_LANG_KEY, next);
    } catch (e) {}
    return next;
  }

  function syncReportDocumentLang() {
    var root = document.documentElement;
    if (!root) return;
    root.lang = getReportLang() === 'en' ? 'en' : 'zh-Hant';
  }

  function syncReportLangBtn() {
    var btn = document.getElementById('jml-report-lang-btn');
    if (!btn) return;
    var isEn = getReportLang() === 'en';
    btn.textContent = isEn ? '繁體中文' : 'English';
    btn.setAttribute('aria-label', isEn ? 'Switch to 繁體中文' : '切換到 English');
  }

  function refreshReportAfterLangChange() {
    syncReportDocumentLang();
    syncReportLangBtn();
    var tab = activeTabId();
    if (tab === 'stats') {
      if (state.selectedUsername && state.loadedStudentUsername === state.selectedUsername) {
        renderStatsPanel();
      }
      return;
    }
    if (tab === 'train-debug') {
      if (state.selectedUsername) void loadTrainDebug(false);
      return;
    }
    if (tab === 'monthly-report') {
      if (state.selectedUsername) void loadMonthlyReports();
      return;
    }
    if (tab === 'overview') {
      renderOverviewTable();
    }
  }

  function toggleReportLang() {
    setReportLang(getReportLang() === 'en' ? 'zhHant' : 'en');
    refreshReportAfterLangChange();
  }

  function rt(key) {
    var lang = getReportLang();
    var pack = window.JmlStatsI18nPack || { zhHant: {}, en: {} };
    var cur = reportI18nRuntime[lang] && reportI18nRuntime[lang][key];
    if (cur) return cur;
    if (pack[lang] && pack[lang][key]) return pack[lang][key];
    if (pack.zhHant && pack.zhHant[key]) return pack.zhHant[key];
    return key;
  }

  function rtf(key, params) {
    var s = rt(key);
    if (!params) return s;
    return String(s).replace(/\{(\w+)\}/g, function (_, name) {
      return params[name] != null ? String(params[name]) : '';
    });
  }

  function getReportChartLabels() {
    return {
      axisErrorRate: rt('stats.chart.axisErrorRate'),
      axisAvgSec: rt('stats.chart.axisAvgSec'),
      cohortNoSample: rt('stats.chart.cohortNoSample'),
      cohortBoxLegend: rt('stats.chart.cohortBoxLegend'),
      cohortStudentLine: rt('stats.chart.cohortStudentLine'),
      cohortStudentPct: rt('stats.chart.cohortStudentPct'),
      cohortSampleN: rt('stats.chart.cohortSampleN'),
      histNoData: rt('stats.chart.histNoData'),
      histYAxis: rt('stats.chart.histYAxis'),
      histLegend: rt('stats.chart.histLegend'),
      histStudentPrefix: rt('stats.chart.histStudentPrefix'),
      histStudentPct: rt('stats.chart.histStudentPct'),
      histSampleBins: rt('stats.chart.histSampleBins'),
      histMean: rt('stats.chart.histMean'),
      histSd1: rt('stats.chart.histSd1'),
      histSd2: rt('stats.chart.histSd2'),
      histMomentsHint: rt('stats.chart.histMomentsHint'),
      histMomentsNeedRebuild: rt('stats.chart.histMomentsNeedRebuild'),
    };
  }

  function getReportTrainingReasonLabels() {
    return {
      brushFixOrangeAcc: rt('stats.training.reason.brushFixOrangeAcc'),
      brushFixOrangeSlow: rt('stats.training.reason.brushFixOrangeSlow'),
      brushFixYellow: rt('stats.training.reason.brushFixYellow'),
      brushFixRed: rt('stats.training.reason.brushFixRed'),
      brushFixSlow: rt('stats.training.reason.brushFixSlow'),
      brushPickSpeed: rt('stats.training.reason.brushPickSpeed'),
      brushPickMastery: rt('stats.training.reason.brushPickMastery'),
      frontierStabilizeM: rt('stats.training.reason.frontierStabilizeM'),
      frontierStabilizeSlow: rt('stats.training.reason.frontierStabilizeSlow'),
      frontierOpenM1: rt('stats.training.reason.frontierOpenM1'),
      dailyClear: rt('stats.training.reason.dailyClear'),
      dailyPassAllClear: rt('stats.training.reason.dailyPassAllClear'),
      dailyFailEnterBrush: rt('stats.training.reason.dailyFailEnterBrush'),
      altAfterDaily: rt('stats.training.reason.altAfterDaily'),
      dailyPassNext: rt('stats.training.reason.dailyPassNext'),
      dailyPassStayNotFluent: rt('stats.training.reason.dailyPassStayNotFluent'),
      dailyPassNeedsHeat: rt('stats.training.reason.dailyPassNeedsHeat'),
      brush: rt('stats.training.reason.brush'),
      scanBelow: rt('stats.training.reason.scanBelow'),
      openNew: rt('stats.training.reason.openNew'),
      retrySame: rt('stats.training.reason.retrySame'),
      afterFailBelow: rt('stats.training.reason.afterFailBelow'),
      dailyDefault: rt('stats.training.reason.dailyDefault'),
    };
  }

  function loadReportI18n() {
    return apiFetch('/api/i18n')
      .then(function (d) {
        if (d && d.ok && d.i18n) {
          reportI18nRuntime.zhHant = d.i18n.zhHant || {};
          reportI18nRuntime.en = d.i18n.en || {};
        }
      })
      .catch(function () {});
  }

  function apiBase() {
    var base = (window.__JML_API_BASE__ || window.API_BASE_URL || '').trim();
    return base.replace(/\/+$/, '');
  }

  function adminPin() {
    return (window.__JML_ADMIN_PIN__ || '').trim();
  }

  function showApiWarning() {
    var w = document.getElementById('jml-api-warning');
    if (!w) return;
    w.hidden = !!apiBase();
  }

  function apiFetch(path, options) {
    var base = apiBase();
    if (!base) return Promise.reject(new Error('未配置 API 地址'));
    var url = base + path;
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    var pin = adminPin();
    if (pin) headers['X-Admin-Pin'] = pin;
    return fetch(url, Object.assign({}, opts, { headers: headers })).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          throw new Error(t || res.statusText || String(res.status));
        });
      }
      return res.json();
    });
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatMode(m) {
    var canon = canonicalizeRunMode(m);
    return MODE_LABEL[canon] || MODE_LABEL[m] || m || '-';
  }

  function canonicalizeRunMode(mode) {
    var k = String(mode || '')
      .toLowerCase()
      .replace(/[_-]/g, '');
    if (k === 'survival') return 'survival';
    if (k === 'level') return 'level';
    if (k === 'training') return 'training';
    if (k === 'decimal') return 'decimal';
    if (k === 'perfectsquare') return 'perfectSquare';
    if (k === 'divisibility') return 'divisibility';
    if (k === 'factorsmultiples') return 'factorsMultiples';
    if (k === 'primecomposite') return 'primeComposite';
    if (k === 'expandbrackets') return 'expandBrackets';
    if (k === 'memorytraining') return 'memoryTraining';
    return String(mode || '').trim();
  }

  function listPresentRunModes(runs) {
    var seen = Object.create(null);
    (runs || []).forEach(function (r) {
      var m = canonicalizeRunMode(r && r.mode);
      if (m) seen[m] = true;
    });
    var ordered = RUNS_MODE_FILTER_ORDER.filter(function (m) {
      return !!seen[m];
    });
    Object.keys(seen).forEach(function (m) {
      if (RUNS_MODE_FILTER_ORDER.indexOf(m) < 0) ordered.push(m);
    });
    return ordered;
  }

  function filterRunsByMode(runs, modeFilter) {
    var want = canonicalizeRunMode(modeFilter);
    if (!want) return runs || [];
    return (runs || []).filter(function (r) {
      return canonicalizeRunMode(r && r.mode) === want;
    });
  }

  function formatDuration(sec) {
    var n = Math.max(0, Math.round(Number(sec) || 0));
    if (!Number.isFinite(n)) return '-';
    if (n < 60) return n + 's';
    var m = Math.floor(n / 60);
    var s = n % 60;
    return s === 0 ? m + 'm' : m + 'm ' + s + 's';
  }

  function formatDateTime(ts) {
    if (!ts) return '-';
    var d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '-';
    var y = d.getFullYear();
    var mo = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var h = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    return y + '-' + mo + '-' + day + ' ' + h + ':' + mi;
  }

  function activeTabId() {
    var btn = document.querySelector('.jml-tab.active');
    return btn ? btn.getAttribute('data-tab') : 'overview';
  }

  function readStoredOverviewSort() {
    try {
      var raw = localStorage.getItem(REPORT_OVERVIEW_SORT_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (o && o.key) {
        var storedKey =
          o.key === 'daysOffline'
            ? 'lastGameTs'
            : o.key === 'daysActiveLast30'
              ? 'practiceDurationLast30'
              : o.key;
        if (OVERVIEW_SORTABLE_KEYS[storedKey]) {
          state.overviewSortKey = storedKey;
          state.overviewSortDir = o.dir === 'asc' ? 'asc' : 'desc';
        }
      }
    } catch (e) {
      /* ignore */
    }
  }

  function storeOverviewSort() {
    try {
      localStorage.setItem(
        REPORT_OVERVIEW_SORT_KEY,
        JSON.stringify({ key: state.overviewSortKey, dir: state.overviewSortDir })
      );
    } catch (e) {
      /* ignore */
    }
  }

  function isOverviewSortNull(val) {
    return val == null || val === '' || (typeof val === 'number' && !Number.isFinite(val));
  }

  function compareOverviewNullable(a, b, dir) {
    var aNull = isOverviewSortNull(a);
    var bNull = isOverviewSortNull(b);
    if (aNull && bNull) return 0;
    if (aNull) return 1;
    if (bNull) return -1;
    var diff = a < b ? -1 : a > b ? 1 : 0;
    return dir === 'desc' ? -diff : diff;
  }

  function sortOverviewRows(rows) {
    var list = rows.slice();
    var key = state.overviewSortKey || 'lastGameTs';
    var dir = state.overviewSortDir === 'asc' ? 'asc' : 'desc';
    var field = OVERVIEW_SORTABLE_KEYS[key] || 'lastGameTs';
    list.sort(function (a, b) {
      var cmp = 0;
      if (key === 'username') {
        cmp = String(a.username || '').localeCompare(String(b.username || ''), 'zh-CN');
        if (dir === 'desc') cmp = -cmp;
      } else if (key === 'lastGameTs') {
        cmp = compareOverviewNullable(
          a.lastGameTs || a.createdAt || 0,
          b.lastGameTs || b.createdAt || 0,
          dir
        );
      } else {
        cmp = compareOverviewNullable(a[field], b[field], dir);
      }
      if (cmp !== 0) return cmp;
      return String(a.username || '').localeCompare(String(b.username || ''), 'zh-CN');
    });
    return list;
  }

  function normalizeOverviewColOrder(order) {
    var seen = Object.create(null);
    var out = [];
    (Array.isArray(order) ? order : []).forEach(function (id) {
      if (id === 'daysActiveLast30') id = 'practiceDurationLast30';
      if (!OVERVIEW_COL_META[id] || seen[id]) return;
      seen[id] = true;
      out.push(id);
    });
    OVERVIEW_DEFAULT_COL_ORDER.forEach(function (id) {
      if (seen[id]) return;
      seen[id] = true;
      // 旧本地列序缺「闯关预计」时插在闯关后，而不是甩到表尾
      if (id === 'levelClearEstimate') {
        var li = out.indexOf('levelProgress');
        if (li >= 0) {
          out.splice(li + 1, 0, id);
          return;
        }
      }
      out.push(id);
    });
    return out;
  }

  function readStoredOverviewColOrder() {
    try {
      var raw = localStorage.getItem(REPORT_OVERVIEW_COLS_KEY);
      if (!raw) return normalizeOverviewColOrder(null);
      return normalizeOverviewColOrder(JSON.parse(raw));
    } catch (e) {
      return normalizeOverviewColOrder(null);
    }
  }

  function storeOverviewColOrder() {
    try {
      localStorage.setItem(
        REPORT_OVERVIEW_COLS_KEY,
        JSON.stringify(state.overviewColOrder || OVERVIEW_DEFAULT_COL_ORDER)
      );
    } catch (e) {
      /* ignore */
    }
  }

  function ensureOverviewColOrder() {
    if (!state.overviewColOrder || !state.overviewColOrder.length) {
      state.overviewColOrder = readStoredOverviewColOrder();
    } else {
      state.overviewColOrder = normalizeOverviewColOrder(state.overviewColOrder);
    }
    return state.overviewColOrder;
  }

  function overviewHeaderCell(colId) {
    var meta = OVERVIEW_COL_META[colId];
    if (!meta) return '';
    var sortKey = meta.sortKey || '';
    var active = !!(sortKey && state.overviewSortKey === sortKey);
    var arrow = '';
    if (active) arrow = state.overviewSortDir === 'asc' ? ' ▲' : ' ▼';
    var cls =
      'jml-ov-col-th' +
      (sortKey ? ' jml-ov-sort-th' : '') +
      (active ? ' jml-ov-sort-active' : '') +
      (meta.thClass ? ' ' + meta.thClass : '');
    var ariaSort = sortKey
      ? active
        ? state.overviewSortDir === 'asc'
          ? 'ascending'
          : 'descending'
        : 'none'
      : undefined;
    return (
      '<th scope="col" class="' +
      cls +
      '" data-col-id="' +
      escapeHtml(colId) +
      '"' +
      (sortKey ? ' data-sort-key="' + escapeHtml(sortKey) + '"' : '') +
      (meta.titleAttr ? ' title="' + escapeHtml(meta.titleAttr) + '"' : '') +
      (ariaSort ? ' role="columnheader" aria-sort="' + ariaSort + '"' : '') +
      '>' +
      '<span class="jml-ov-col-drag" draggable="true" title="拖动调整列顺序" aria-label="拖动列">⠿</span>' +
      '<span class="jml-ov-col-title">' +
      escapeHtml(meta.title) +
      arrow +
      '</span>' +
      '</th>'
    );
  }

  function overviewCellHtml(colId, r) {
    var meta = OVERVIEW_COL_META[colId];
    if (!meta) return '';
    var tdClass = meta.tdClass || '';
    var trainTitle = '';
    var inner = '—';
    if (colId === 'username') {
      inner =
        '<a class="jml-report-user-link" href="?user=' +
        encodeURIComponent(r.username) +
        '&tab=stats">' +
        escapeHtml(r.username) +
        '</a>';
    } else if (colId === 'grade') {
      inner = escapeHtml(dashCell(r.gradeLabel));
    } else if (colId === 'adminNote') {
      inner =
        '<input type="text" class="jml-ov-note-input" maxlength="20" data-username="' +
        escapeHtml(r.username) +
        '" value="' +
        escapeHtml(r.adminNote || '') +
        '" placeholder="备注" aria-label="备注：' +
        escapeHtml(r.username) +
        '" />';
    } else if (colId === 'nickname') {
      inner = escapeHtml(dashCell(r.nickname));
    } else if (colId === 'practiceDurationLast30') {
      inner = escapeHtml(
        r.practiceDurationLast30
          ? String(r.practiceDurationLast30)
          : r.practiceSecLast30 != null
            ? formatOverviewPracticeDurationHm(r.practiceSecLast30)
            : '—'
      );
    } else if (colId === 'lastGameTs') {
      var lastSeen = r.lastGameTs || r.createdAt || 0;
      inner = escapeHtml(lastSeen ? formatDateTime(lastSeen) : '—');
    } else if (colId === 'levelProgress') {
      inner = escapeHtml(dashCell(r.levelProgress));
    } else if (colId === 'levelClearEstimate') {
      inner = escapeHtml(dashCell(r.levelClearEstimate));
    } else if (colId === 'trainingProgress') {
      trainTitle = r.trainingReason ? ' title="' + escapeHtml(String(r.trainingReason)) + '"' : '';
      inner = escapeHtml(dashCell(r.trainingProgress));
    } else if (colId === 'survivalProgress') {
      inner = escapeHtml(dashCell(r.survivalProgress));
    } else if (colId === 'memoryInstantProgress') {
      inner = escapeHtml(dashCell(r.memoryInstantProgress));
    } else if (colId === 'memoryWorkingProgress') {
      inner = escapeHtml(dashCell(r.memoryWorkingProgress));
    } else if (colId === 'primeProgress') {
      inner = escapeHtml(dashCell(r.primeProgress));
    } else if (colId === 'perfectSquareProgress') {
      inner = escapeHtml(dashCell(r.perfectSquareProgress));
    } else if (colId === 'divisibilityProgress') {
      inner = escapeHtml(dashCell(r.divisibilityProgress));
    } else if (colId === 'factorsMultiplesProgress') {
      inner = escapeHtml(dashCell(r.factorsMultiplesProgress));
    } else if (colId === 'decimalProgress') {
      inner = escapeHtml(dashCell(r.decimalProgress));
    } else if (colId === 'expandProgress') {
      inner = escapeHtml(dashCell(r.expandProgress));
    }
    return '<td class="' + tdClass + '"' + trainTitle + '>' + inner + '</td>';
  }

  function clearOverviewColDragIndicators(root) {
    if (!root) return;
    root.querySelectorAll('.jml-ov-col-th').forEach(function (th) {
      th.classList.remove('jml-ov-col-dragging', 'jml-ov-col-drag-over-left', 'jml-ov-col-drag-over-right');
    });
  }

  function moveOverviewColumn(fromId, toId, placeBefore) {
    var order = ensureOverviewColOrder().slice();
    var from = order.indexOf(fromId);
    var to = order.indexOf(toId);
    if (from < 0 || to < 0 || fromId === toId) return false;
    order.splice(from, 1);
    to = order.indexOf(toId);
    if (to < 0) return false;
    var insertAt = placeBefore ? to : to + 1;
    order.splice(insertAt, 0, fromId);
    state.overviewColOrder = order;
    storeOverviewColOrder();
    return true;
  }

  function toggleOverviewSort(key) {
    if (!OVERVIEW_SORTABLE_KEYS[key]) return;
    if (state.overviewSortKey === key) {
      state.overviewSortDir = state.overviewSortDir === 'asc' ? 'desc' : 'asc';
    } else {
      state.overviewSortKey = key;
      state.overviewSortDir = key === 'username' || key === 'grade' ? 'asc' : 'desc';
    }
    storeOverviewSort();
    renderOverviewTable();
  }

  function dashCell(val) {
    if (val === null || val === undefined || val === '') return '—';
    return String(val);
  }

  function filterOverviewRows() {
    var rows = Array.isArray(state.overviewRows) ? state.overviewRows.slice() : [];
    var q = getFilterInput() ? getFilterInput().value.trim().toLowerCase() : '';
    return rows.filter(function (r) {
      if (!r || !r.username) return false;
      if (state.userScope === 'vip' && r.isVip !== true) return false;
      if (!q) return true;
      var hay = (r.username + ' ' + (r.adminNote || '')).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function findOverviewRow(username) {
    if (!username) return null;
    var rows = state.overviewRows || [];
    for (var i = 0; i < rows.length; i += 1) {
      if (rows[i] && rows[i].username === username) return rows[i];
    }
    return null;
  }

  function mergeOverviewRow(row) {
    if (!row || !row.username) return;
    var next = [];
    var replaced = false;
    (state.overviewRows || []).forEach(function (r) {
      if (r && r.username === row.username) {
        next.push(row);
        replaced = true;
      } else if (r) {
        next.push(r);
      }
    });
    if (!replaced) next.push(row);
    state.overviewRows = next;
  }

  /** 与 student-overview.formatCompactRunTime 对齐 */
  function formatOverviewCompactRunTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s < 60) return s + 's';
    var m = Math.floor(s / 60);
    var r = s % 60;
    return r > 0 ? m + 'm ' + r + 's' : m + 'm';
  }

  /** 与 student-overview.formatPracticeDurationHm 对齐 */
  function formatOverviewPracticeDurationHm(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var mTotal = Math.floor(s / 60);
    var h = Math.floor(mTotal / 60);
    var m = mTotal % 60;
    if (h > 0) return m > 0 ? h + 'h ' + m + 'm' : h + 'h';
    return mTotal + 'm';
  }

  /**
   * 统计页已显示的预估全通 → 立刻补进内存里的概览行（服务端也会 stamp，但 ?since= 不一定带回该行）
   */
  function syncOverviewClearEstimateFromAdvice(username, advice) {
    var name = String(username || '').trim();
    if (!name || !advice) return;
    var raw =
      advice.clearEstimate && advice.clearEstimate.estimateSec != null
        ? Number(advice.clearEstimate.estimateSec)
        : NaN;
    if (!Number.isFinite(raw) || raw <= 0) return;
    var sec = Math.max(1, Math.round(raw));
    var row = findOverviewRow(name);
    if (!row) return;
    row.levelClearEstimate = formatOverviewCompactRunTime(sec);
    row.levelClearEstimateSec = sec;
    row.levelClearEstimateSort = 1e6 - sec;
  }

  var REPORT_TAB_IDS = {
    overview: true,
    runs: true,
    'task-history': true,
    wrong: true,
    'expand-wrong': true,
    stats: true,
    'monthly-report': true,
    'train-debug': true,
  };

  function getTabFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      var t = String(params.get('tab') || '').trim();
      return REPORT_TAB_IDS[t] ? t : '';
    } catch (e) {
      return '';
    }
  }

  function syncReportQueryInUrl(opts) {
    opts = opts || {};
    try {
      var url = new URL(window.location.href);
      if (Object.prototype.hasOwnProperty.call(opts, 'username')) {
        if (opts.username) url.searchParams.set('user', String(opts.username));
        else url.searchParams.delete('user');
      }
      if (Object.prototype.hasOwnProperty.call(opts, 'tab')) {
        var tab = String(opts.tab || '');
        if (tab && tab !== 'overview' && REPORT_TAB_IDS[tab]) {
          url.searchParams.set('tab', tab);
        } else {
          url.searchParams.delete('tab');
        }
      }
      var qs = url.searchParams.toString();
      history.replaceState(null, '', url.pathname + (qs ? '?' + qs : '') + url.hash);
    } catch (e) {
      /* ignore */
    }
  }

  function syncUserQueryInUrl(username) {
    syncReportQueryInUrl({ username: username || '' });
  }

  /**
   * 拉取概览。
   * - 首拉全员；刷新且已有水位时带 ?since= 只更新有新局/常模过期的行
   * - 有 username：只算该人
   */
  function loadOverview(opts) {
    opts = typeof opts === 'object' && opts ? opts : { force: !!opts };
    var force = !!opts.force;
    var wantUser =
      opts.username !== undefined && opts.username !== null
        ? String(opts.username || '').trim()
        : '';
    var fetchAll = !wantUser;
    var useIncremental =
      force &&
      fetchAll &&
      state.overviewComplete &&
      state.overviewRows.length > 0 &&
      Number(state.overviewMaxLastGameTs) > 0;

    if (state.overviewLoading) return Promise.resolve();

    if (!force) {
      if (fetchAll && state.overviewComplete && state.overviewRows.length > 0) {
        renderOverviewTable();
        return Promise.resolve();
      }
      if (!fetchAll && (state.overviewComplete || findOverviewRow(wantUser))) {
        renderOverviewTable();
        return Promise.resolve();
      }
    }

    var hadRows = Array.isArray(state.overviewRows) && state.overviewRows.length > 0;
    state.overviewLoading = true;
    state.overviewError = '';
    // 已有表格时不要拆成「加载中」，避免切换/补拉时整表闪白
    if (!hadRows) renderOverviewTable();

    var path = '/api/admin/student-overview';
    if (!fetchAll) {
      path += '?username=' + encodeURIComponent(wantUser);
    } else if (useIncremental) {
      path += '?since=' + encodeURIComponent(String(state.overviewMaxLastGameTs));
    }

    return apiFetch(path)
      .then(function (data) {
        var rows = data && data.ok && Array.isArray(data.rows) ? data.rows : [];
        state.overviewBuiltAt = data && data.builtAt ? Number(data.builtAt) : Date.now();
        state.overviewError = '';
        if (data && data.cohortBuiltAt != null) {
          state.overviewCohortBuiltAt = Number(data.cohortBuiltAt) || 0;
        }
        if (data && data.maxLastGameTs != null) {
          var mx = Number(data.maxLastGameTs) || 0;
          if (mx > (Number(state.overviewMaxLastGameTs) || 0)) {
            state.overviewMaxLastGameTs = mx;
          }
        }
        if (fetchAll) {
          if (data && data.incremental) {
            rows.forEach(function (row) {
              if (row) mergeOverviewRow(row);
            });
          } else {
            state.overviewRows = rows;
          }
          state.overviewComplete = true;
          if (!Number(state.overviewMaxLastGameTs)) {
            var localMax = 0;
            (state.overviewRows || []).forEach(function (r) {
              var t = Number(r && (r.lastGameTs || r.createdAt)) || 0;
              if (t > localMax) localMax = t;
            });
            state.overviewMaxLastGameTs = localMax;
          }
        } else if (rows[0]) {
          mergeOverviewRow(rows[0]);
        } else {
          state.overviewError = '未找到该学员的概览';
        }
      })
      .catch(function (e) {
        if (fetchAll && !useIncremental) {
          state.overviewRows = [];
          state.overviewComplete = false;
        }
        state.overviewError = e.message || String(e);
      })
      .finally(function () {
        state.overviewLoading = false;
        renderOverviewTable();
        syncRefreshStudentBtn(false);
      });
  }

  /** 概览始终拉全员（列表靠范围+关键词筛选；选中学员只高亮） */
  function ensureOverviewForCurrentSelection(force) {
    return loadOverview({ force: !!force });
  }

  function renderOverviewTable() {
    var wrap = document.getElementById('jml-report-overview-body');
    if (!wrap) return;
    // 仅在真正空表首次加载时显示加载文案；已有内容时保持不动
    if (state.overviewLoading && !(state.overviewRows && state.overviewRows.length)) {
      wrap.innerHTML = '<div class="jml-report-empty">学员概览加载中…</div>';
      return;
    }
    if (state.overviewError && !(state.overviewRows && state.overviewRows.length)) {
      wrap.innerHTML =
        '<div class="jml-report-error">' +
        escapeHtml(state.overviewError) +
        '</div>';
      return;
    }
    var list = sortOverviewRows(filterOverviewRows());
    if (!list.length) {
      wrap.innerHTML = '<div class="jml-report-empty">暂无匹配的学员</div>';
      return;
    }
    var colOrder = ensureOverviewColOrder();
    var head = colOrder
      .map(function (id) {
        return overviewHeaderCell(id);
      })
      .join('');
    var selUser = state.selectedUsername || '';
    var body = list
      .map(function (r) {
        var selected = !!(selUser && r.username === selUser);
        return (
          '<tr class="' +
          (selected ? 'jml-ov-row-selected' : '') +
          '" data-username="' +
          escapeHtml(r.username || '') +
          '">' +
          colOrder
            .map(function (id) {
              return overviewCellHtml(id, r);
            })
            .join('') +
          '</tr>'
        );
      })
      .join('');
    wrap.innerHTML =
      '<div class="jml-report-table-wrap jml-report-overview-wrap">' +
      '<table class="jml-report-table jml-report-overview-table">' +
      '<thead><tr>' +
      head +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table></div>';
    if (selUser) {
      var selRow = wrap.querySelector('tr.jml-ov-row-selected');
      if (selRow && typeof selRow.scrollIntoView === 'function') {
        try {
          selRow.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        } catch (eScroll) {
          /* ignore */
        }
      }
    }
  }

  function applyLocalAdminNote(username, adminNote) {
    var note = String(adminNote || '').trim();
    var row = findOverviewRow(username);
    if (row) row.adminNote = note;
    var matchedUser = null;
    for (var i = 0; i < state.usersAll.length; i += 1) {
      if (state.usersAll[i] && state.usersAll[i].username === username) {
        state.usersAll[i].adminNote = note;
        matchedUser = state.usersAll[i];
        break;
      }
    }
    var sel = getUserSelect();
    if (sel && matchedUser) {
      for (var j = 0; j < sel.options.length; j += 1) {
        if (sel.options[j].value === username) {
          sel.options[j].textContent = formatUserSelectLabel(matchedUser);
          break;
        }
      }
    }
  }

  function setOverviewAdminNote(username, adminNote, inputEl) {
    if (!username) return Promise.resolve();
    var next = String(adminNote || '').trim();
    if (next.length > 20) next = next.slice(0, 20);
    var row = findOverviewRow(username);
    var prev = row && typeof row.adminNote === 'string' ? row.adminNote.trim() : '';
    if (next === prev) {
      if (inputEl) inputEl.value = next;
      return Promise.resolve();
    }
    if (inputEl) inputEl.disabled = true;
    return apiFetch('/api/admin/users/' + encodeURIComponent(username), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminNote: next }),
    })
      .then(function () {
        applyLocalAdminNote(username, next);
        if (inputEl) inputEl.value = next;
      })
      .catch(function (e) {
        if (inputEl) inputEl.value = prev;
        window.alert(e.message || '更新备注失败');
      })
      .then(function () {
        if (inputEl) inputEl.disabled = false;
      });
  }

  function switchTab(id) {
    var next = id || 'overview';
    document.querySelectorAll('.jml-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === next);
    });
    document.querySelectorAll('.jml-tab-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== next);
    });
    syncReportQueryInUrl({ tab: next });
    syncRefreshStudentBtn(false);
    if (next === 'overview') {
      var arithBuilt = arithmeticCohortBuiltAt();
      var ovBuilt = Number(state.overviewCohortBuiltAt) || 0;
      var forceOv =
        state.overviewComplete &&
        arithBuilt > 0 &&
        (ovBuilt === 0 || ovBuilt !== arithBuilt);
      void ensureOverviewForCurrentSelection(forceOv);
      return;
    }
    if (!state.selectedUsername) {
      if (next === 'task-history') renderTaskHistoryPanel();
      return;
    }
    // 个人 tab：有缓存则探活复用并按 tab 补缺；无缓存则瘦包直拉
    if (next === 'monthly-report') {
      void loadMonthlyReports();
      return;
    }
    if (next === 'task-history') {
      renderTaskHistoryPanel();
      return;
    }
    var packUser = state.selectedUsername;
    void ensureStudentPackFresh(packUser).then(function (res) {
      if (!res || res.aborted) return;
      if (state.selectedUsername !== packUser) return;
      if (activeTabId() !== next) return;
      renderActiveStudentPanels();
    });
  }

  function redrawAllStatsCharts() {
    requestAnimationFrame(function () {
      drawStatsChart();
      drawCohortDistributionCharts();
    });
  }

  function getFilterInput() {
    return document.getElementById('jml-report-user-filter');
  }

  function getUserSelect() {
    return document.getElementById('jml-report-user-select');
  }

  function readStoredUserScope() {
    try {
      var v = localStorage.getItem(REPORT_USER_SCOPE_KEY) || '';
      return v === 'vip' ? 'vip' : 'all';
    } catch (e) {
      return 'all';
    }
  }

  function storeUserScope(scope) {
    try {
      localStorage.setItem(REPORT_USER_SCOPE_KEY, scope === 'vip' ? 'vip' : 'all');
    } catch (e) {
      /* ignore */
    }
  }

  function normalizeUserRow(raw) {
    if (typeof raw === 'string') {
      return { username: raw, nickname: '', adminNote: '', isVip: false };
    }
    return {
      username: String((raw && raw.username) || ''),
      nickname: String((raw && raw.nickname) || '').trim(),
      adminNote: String((raw && raw.adminNote) || '').trim(),
      isVip: !!(raw && raw.isVip === true),
    };
  }

  function countVipUsers() {
    var n = 0;
    state.usersAll.forEach(function (u) {
      if (u.isVip === true) n += 1;
    });
    return n;
  }

  function formatUserSelectLabel(u) {
    var note = u.adminNote ? ' · ' + u.adminNote : '';
    var vipMark = u.isVip ? '★ ' : '';
    return vipMark + u.username + note;
  }

  function userInFilteredList(username, list) {
    if (!username) return false;
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].username === username) return true;
    }
    return false;
  }

  function updateScopeButtons() {
    document.querySelectorAll('.jml-report-scope-btn').forEach(function (btn) {
      var scope = btn.getAttribute('data-scope');
      btn.classList.toggle('active', scope === state.userScope);
      btn.setAttribute('aria-pressed', scope === state.userScope ? 'true' : 'false');
    });
  }

  function updateTitleCount() {
    var el = document.getElementById('jml-report-title-count');
    if (!el) return;
    if (state.userScope === 'vip') {
      el.textContent = '（VIP ' + countVipUsers() + ' 人）';
    } else {
      el.textContent = '（' + state.usersAll.length + ' 人）';
    }
  }

  function updateScopeHint() {
    // 人数改到标题旁；保留空函数以免旧调用报错
    updateTitleCount();
  }

  function setUserScope(scope, keepSelection) {
    var next = scope === 'vip' ? 'vip' : 'all';
    state.userScope = next;
    storeUserScope(next);
    updateScopeButtons();
    populateUserSelect(!!keepSelection);
  }

  function filterUsers(query) {
    var q = (query || '').trim().toLowerCase();
    return state.usersAll.filter(function (u) {
      if (state.userScope === 'vip' && u.isVip !== true) return false;
      if (!q) return true;
      var hay = (u.username + ' ' + (u.adminNote || '')).toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }

  function getRefreshStudentBtn() {
    return document.getElementById('jml-report-refresh-student-btn');
  }

  function syncRefreshStudentBtn(loading) {
    var btn = getRefreshStudentBtn();
    if (!btn) return;
    if (activeTabId() === 'overview') {
      btn.disabled = !!loading;
      btn.title = '重新拉取学员概览';
      return;
    }
    btn.title = '重新拉取当前学员最新记录';
    btn.disabled = !!loading || !state.selectedUsername;
  }

  function populateUserSelect(keepSelection) {
    var sel = getUserSelect();
    if (!sel) return;
    var filterVal = getFilterInput() ? getFilterInput().value : '';
    var list = filterUsers(filterVal);
    var prev = keepSelection ? state.selectedUsername : '';
    sel.innerHTML = '';
    var opt0 = document.createElement('option');
    opt0.value = '';
    if (!list.length) {
      if (state.userScope === 'vip') {
        opt0.textContent = filterVal ? '无匹配 VIP 学员' : '无 VIP 学员';
      } else {
        opt0.textContent = filterVal ? '无匹配学员' : '请选择学员…';
      }
    } else {
      opt0.textContent = '请选择学员…';
    }
    sel.appendChild(opt0);
    list.forEach(function (u) {
      var o = document.createElement('option');
      o.value = u.username;
      o.textContent = formatUserSelectLabel(u);
      sel.appendChild(o);
    });
    updateScopeHint();
    if (prev && userInFilteredList(prev, list)) {
      sel.value = prev;
      state.selectedUsername = prev;
    } else {
      sel.value = '';
      state.selectedUsername = '';
      if (prev) clearPanels();
    }
    syncRefreshStudentBtn(false);
    if (activeTabId() === 'overview') renderOverviewTable();
  }

  function showGlobalError() {
    var el = document.getElementById('jml-report-load-error');
    if (el && state.loadError) {
      el.textContent = state.loadError;
      el.style.display = 'block';
    }
  }

  function renderTrainDebugPlaceholder(msg) {
    var el = document.getElementById('jml-report-train-debug-body');
    if (!el) return;
    el.innerHTML = '<div class="jml-report-empty">' + escapeHtml(msg || '—') + '</div>';
  }

  function summarizeServerPick(server) {
    if (!server) {
      return { ok: false, error: 'no_server_block' };
    }
    if (server.ok === false) {
      return {
        ok: false,
        error: server.error || 'failed',
        todayKey: server.todayKey || '',
        dayState: server.dayState || null,
      };
    }
    var li =
      server.levelIndex != null && Number.isFinite(Number(server.levelIndex))
        ? Math.min(19, Math.max(0, Math.floor(Number(server.levelIndex))))
        : null;
    if (li == null) {
      return { ok: false, error: 'no_pick', todayKey: server.todayKey || '' };
    }
    var dayMode =
      server.dayMode === 'heat' || server.dayMode === 'frontier'
        ? server.dayMode
        : server.brushMode
          ? 'heat'
          : 'frontier';
    return {
      ok: true,
      todayKey: server.todayKey || '',
      levelIndex: li,
      pickedL: li + 1,
      dayMode: dayMode,
      frontierLevel: server.frontierLevel != null ? server.frontierLevel : null,
      frontierL:
        server.frontierL != null
          ? server.frontierL
          : server.frontierLevel != null
            ? server.frontierLevel + 1
            : null,
      heatLevel: server.heatLevel != null ? server.heatLevel : null,
      heatL:
        server.heatL != null ? server.heatL : server.heatLevel != null ? server.heatLevel + 1 : null,
      brushMode: dayMode === 'heat' || !!server.brushMode,
      mode: server.mode || '',
      reason: server.reason || '',
      pickReason: server.pickReason || server.reason || '',
      reasonText: server.reasonText || '',
      enterBrush: !!server.enterBrush,
      brushPoolMax: server.brushPoolMax != null ? server.brushPoolMax : null,
      dayState: server.dayState || null,
      heatAvgSecAtStart: server.heatAvgSecAtStart,
      cohortLoaded: server.cohortLoaded,
      cellsSummary: server.cellsSummary || null,
      result: server.result || null,
    };
  }

  function pickCardHtml(title, block) {
    if (!block) {
      return (
        '<div class="jml-train-debug-card">' +
        '<h3>' +
        escapeHtml(title) +
        '</h3><div class="meta">无数据</div></div>'
      );
    }
    if (block.ok === false) {
      return (
        '<div class="jml-train-debug-card mismatch">' +
        '<h3>' +
        escapeHtml(title) +
        '</h3><div class="big">—</div><div class="meta">' +
        escapeHtml(block.error || 'failed') +
        '<br/>todayKey=' +
        escapeHtml(block.todayKey || '') +
        '</div></div>'
      );
    }
    var why =
      block.reason === 'task_open_training'
        ? '今日未完成四则的第一关'
        : block.reason === 'task_arith_done'
          ? '今日四则已完成，按优先级'
          : block.reason === 'task_not_refreshed'
            ? '今日未刷新任务，按优先级'
            : block.reasonText || block.pickReason || block.reason || '';
    return (
      '<div class="jml-train-debug-card">' +
      '<h3>' +
      escapeHtml(title) +
      '</h3><div class="big">L' +
      escapeHtml(String(block.pickedL)) +
      '</div><div class="meta">' +
      escapeHtml(why) +
      '<br/>来源 ' +
      escapeHtml(block.taskSource || '') +
      '<br/>todayKey=' +
      escapeHtml(block.todayKey || '') +
      '</div></div>'
    );
  }

  function recentTrainingTableHtml(list) {
    if (!list || !list.length) {
      return '<div class="jml-report-empty">近期无 training 局</div>';
    }
    var rows = list
      .map(function (r) {
        var da = r.dayStateAfter ? JSON.stringify(r.dayStateAfter) : '—';
        return (
          '<tr>' +
          '<td>' +
          escapeHtml(r.iso || formatDateTime(r.ts)) +
          '</td>' +
          '<td>L' +
          escapeHtml(String(r.L)) +
          '</td>' +
          '<td>' +
          escapeHtml(r.cleared ? 'Y' : 'N') +
          (r.abandoned ? ' /弃' : '') +
          '</td>' +
          '<td>' +
          escapeHtml(String(!!r.runBrushMode)) +
          '</td>' +
          '<td>' +
          escapeHtml(r.autoPickL != null ? 'L' + r.autoPickL : '—') +
          ' → ' +
          escapeHtml(r.pickedL != null ? 'L' + r.pickedL : '—') +
          (r.manualOverride ? ' (手改)' : '') +
          '</td>' +
          '<td>' +
          escapeHtml(r.pickReason || r.pickMode || '') +
          '</td>' +
          '<td>' +
          escapeHtml(r.entrySource || '') +
          '</td>' +
          '<td><code style="font-size:10px;word-break:break-all;">' +
          escapeHtml(da) +
          '</code></td>' +
          '</tr>'
        );
      })
      .join('');
    return (
      '<div class="jml-train-debug-table-wrap"><table>' +
      '<thead><tr>' +
      '<th>时间</th><th>关</th><th>过</th><th>刷</th><th>自动→实打</th><th>reason</th><th>entrySource</th><th>dayStateAfter</th>' +
      '</tr></thead><tbody>' +
      rows +
      '</tbody></table></div>'
    );
  }

  function renderTrainDebugPanel(payload) {
    var el = document.getElementById('jml-report-train-debug-body');
    if (!el) return;
    if (!payload) {
      renderTrainDebugPlaceholder('无 Debug 数据');
      return;
    }
    var server = summarizeServerPick(payload.server);

    el.innerHTML =
      '<div class="jml-train-debug">' +
      '<p class="jml-train-debug-hint">训练默认关与每日任务四则顺序一致（与学员端 <code>/api/user/…/training/next-level</code> 同口径）。今天刷新过且还有未完成四则，取列表第一关；否则按优先级现算。</p>' +
      '<div class="jml-train-debug-toolbar">' +
      '<button type="button" class="jml-btn" id="jml-train-debug-refresh">重新拉取</button>' +
      '<button type="button" class="jml-btn" id="jml-train-debug-copy">复制 JSON</button>' +
      '<span class="jml-train-debug-copy-ok" id="jml-train-debug-copy-status" hidden>已复制</span>' +
      '</div>' +
      '<div class="jml-train-debug-cards">' +
      pickCardHtml('服务器选关（学员端同口径）', server) +
      '<div class="jml-train-debug-card"><h3>档案</h3><div class="meta">levelTrainingCurrentL=' +
      escapeHtml(String(payload.levelTrainingCurrentL)) +
      '</div></div>' +
      '</div>' +
      '<h3 class="jml-report-h3" style="margin:8px 0 4px;font-size:14px;">近期 training 局</h3>' +
      recentTrainingTableHtml(payload.recentTraining) +
      '<h3 class="jml-report-h3" style="margin:8px 0 4px;font-size:14px;">完整 JSON</h3>' +
      '<pre class="jml-train-debug-pre" id="jml-train-debug-json">' +
      escapeHtml(JSON.stringify(payload, null, 2)) +
      '</pre>' +
      '</div>';
  }

  function fetchAndRenderTrainDebug() {
    var el = document.getElementById('jml-report-train-debug-body');
    if (!state.selectedUsername) {
      renderTrainDebugPlaceholder('请先选择学员');
      return Promise.resolve();
    }
    if (el) {
      el.innerHTML = '<div class="jml-report-empty">正在拉取训练选关…</div>';
    }
    return apiFetch(
      '/api/admin/user/' +
        encodeURIComponent(state.selectedUsername) +
        '/training/next-level-debug'
    )
      .then(function (apiData) {
        var server = apiData && apiData.server ? apiData.server : null;
        if (
          server &&
          server.ok !== false &&
          !server.reasonText &&
          window.JmlStatsHeatmap &&
          window.JmlStatsHeatmap.trainingNextLevelReasonText
        ) {
          server.reasonText = window.JmlStatsHeatmap.trainingNextLevelReasonText(
            server.result || server,
            getReportTrainingReasonLabels()
          );
        }
        state.serverTrainingPick = server;
        var payload = {
          ok: true,
          username: state.selectedUsername,
          at: new Date().toISOString(),
          apiAt: apiData && apiData.at,
          note: apiData && apiData.note,
          trainingDayMode: apiData && apiData.trainingDayMode,
          levelTrainingCurrentLevel: apiData && apiData.levelTrainingCurrentLevel,
          levelTrainingCurrentL: apiData && apiData.levelTrainingCurrentL,
          server: server,
          recentTraining: (apiData && apiData.recentTraining) || [],
        };
        state.trainDebugPayload = payload;
        renderTrainDebugPanel(payload);
        if (activeTabId() === 'stats') renderStatsPanel();
      })
      .catch(function (e) {
        state.trainDebugPayload = null;
        renderTrainDebugPlaceholder('拉取失败：' + (e.message || String(e)));
      });
  }

  function loadTrainDebug(forceReloadStudent) {
    if (!state.selectedUsername) {
      renderTrainDebugPlaceholder('请先选择学员');
      return Promise.resolve();
    }
    if (forceReloadStudent || state.loadedStudentUsername !== state.selectedUsername) {
      var el = document.getElementById('jml-report-train-debug-body');
      if (el) {
        el.innerHTML = '<div class="jml-report-empty">正在加载学员数据…</div>';
      }
      // loadStudentData 成功后若仍在本 Tab 会用工作台预载或再拉 debug
      return Promise.resolve(loadStudentData());
    }
    if (state.trainDebugPayload && !forceReloadStudent) {
      renderTrainDebugPanel(state.trainDebugPayload);
      return Promise.resolve();
    }
    return fetchAndRenderTrainDebug();
  }

  function clearPanels() {
    state.runs = [];
    state.runsModeFilter = '';
    state.runsTotal = 0;
    state.runsHasMore = false;
    state.runsLoadingMore = false;
    state.runsModeCounts = null;
    state.historyTotal = 0;
    state.historyHasMore = false;
    state.historyLoadingMore = false;
    state.userDetail = null;
    state.loadedStudentUsername = '';
    state.statsBuiltFor = '';
    state.agg = null;
    state.aggByCategory = {};
    state.chartModel = null;
    state.heat = null;
    state.heatByCategory = {};
    state.heatmapFromServer = false;
    state.workspaceHasExtras = false;
    state.trainDebugPayload = null;
    state.serverTrainingPick = null;
    state.serverCategoryNext = null;
    state.practiceAdvice = null;
    state.practiceAdviceError = '';
    state.practiceAdviceLoading = false;
    state.monthlyReports = [];
    state.monthlyReportsLatest = '';
    state.monthlyReportsCurrent = '';
    state.monthlyReportsError = '';
    state.monthlyReportsLoading = false;
    state.monthlySnapshots = [];
    state.monthlySnapshotsError = '';
    state.monthlySnapshotDetail = null;
    closeMonthlyReportView();
    renderRunsTable();
    renderTaskHistoryPanel();
    renderWrongBook();
    renderExpandWrongBook();
    renderStatsPanel();
    renderMonthlyReportPanel();
    renderTrainDebugPlaceholder('请先选择学员');
  }

  function isAdminInProgressMonth(monthKey) {
    return !!(monthKey && state.monthlyReportsCurrent && monthKey === state.monthlyReportsCurrent);
  }

  function canForceMonthlyReport(monthKey) {
    if (!monthKey) return false;
    if (monthKey === state.monthlyReportsLatest) return true;
    return isAdminInProgressMonth(monthKey);
  }

  function monthlyBadgeHtml(row) {
    if (row && (row.inProgress || row.adminOnly || isAdminInProgressMonth(row.monthKey))) {
      return '<span class="jml-monthly-badge jml-monthly-badge--unread">进行中·仅管理</span>';
    }
    if (!row || !row.generated) {
      return '<span class="jml-monthly-badge jml-monthly-badge--missing">未生成</span>';
    }
    if (row.needsFinalize) {
      return '<span class="jml-monthly-badge jml-monthly-badge--unread">待定稿</span>';
    }
    if (row.read) {
      return '<span class="jml-monthly-badge jml-monthly-badge--read">已读</span>';
    }
    return '<span class="jml-monthly-badge jml-monthly-badge--unread">未读</span>';
  }

  function formatSnapTs(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '—';
    return formatDateTime(ts);
  }

  function renderMonthlyReportPanel() {
    var el = document.getElementById('jml-report-monthly-body');
    if (!el) return;
    if (!state.selectedUsername) {
      el.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    var html = '';
    html +=
      '<h3 class="jml-advice-title" style="margin:0 0 8px;">月度报告图</h3>' +
      '<p class="jml-train-debug-hint">按月份倒序；含当月「进行中·仅管理」预览（相对上月末水位，学员端不可见；每次打开现算）。正式月未生成则汇总画布落盘；上一完整月与当月可强制重生。注册月之前不列出（无活动的注册后月份仍可出）。</p>';
    if (state.monthlyReportsLoading && !state.monthlyReports.length) {
      html += '<div class="jml-report-empty">月度报告加载中…</div>';
    } else if (state.monthlyReportsError && !state.monthlyReports.length) {
      html +=
        '<div class="jml-report-empty">' + escapeHtml(state.monthlyReportsError) + '</div>';
    } else {
      var rows = Array.isArray(state.monthlyReports) ? state.monthlyReports : [];
      if (!rows.length) {
        html +=
          '<div class="jml-report-empty">暂无月度报告行（注册月起才会出现上一完整月与当月预览）</div>';
      } else {
        html += '<div class="jml-monthly-list">';
        rows.forEach(function (row) {
          var title = row.fileName || row.monthKey || '—';
          var live = !!(row.inProgress || row.adminOnly || isAdminInProgressMonth(row.monthKey));
          var meta = live
            ? row.monthKey + ' · 管理端实时预览（学员不可见）'
            : row.generated
              ? row.monthKey + (row.readAt ? ' · 学员已读' : ' · 学员未读')
              : row.monthKey + ' · 点击生成';
          html +=
            '<div class="jml-monthly-row">' +
            '<div class="jml-monthly-row-main">' +
            '<button type="button" class="jml-monthly-link" data-monthly-open="' +
            escapeHtml(row.monthKey) +
            '">' +
            escapeHtml(title) +
            '</button>' +
            '<div class="jml-monthly-meta">' +
            escapeHtml(meta) +
            '</div></div>' +
            monthlyBadgeHtml(row) +
            '</div>';
        });
        html += '</div>';
      }
    }

    html +=
      '<h3 class="jml-advice-title" style="margin:20px 0 8px;">能力快照（局后写入）</h3>' +
      '<p class="jml-train-debug-hint">每局结束后只重算本局所属热图类别并合并；同时按概览口径刷新 progress（闯关/生存/质数/平方/整除/因倍/小数/拆括号；不含训练熟悉格数与徽章）。点击月份查看摘要。</p>';
    if (state.monthlySnapshotsError) {
      html +=
        '<div class="jml-report-empty">' + escapeHtml(state.monthlySnapshotsError) + '</div>';
    } else {
      var snaps = Array.isArray(state.monthlySnapshots) ? state.monthlySnapshots : [];
      if (!snaps.length) {
        html +=
          '<div class="jml-report-empty">尚无快照。该学员完成一局并成功上传后，这里会出现当月行。</div>';
      } else {
        html += '<div class="jml-monthly-list">';
        snaps.forEach(function (row) {
          html +=
            '<div class="jml-monthly-row">' +
            '<div class="jml-monthly-row-main">' +
            '<button type="button" class="jml-monthly-link" data-monthly-snap="' +
            escapeHtml(row.monthKey) +
            '">' +
            escapeHtml(row.monthKey) +
            '</button>' +
            '<div class="jml-monthly-meta">更新 ' +
            escapeHtml(formatSnapTs(row.updatedAt)) +
            ' · 末局 ' +
            escapeHtml(formatSnapTs(row.lastRunTs)) +
            '</div></div>' +
            '<span class="jml-monthly-badge jml-monthly-badge--read">有数据</span>' +
            '</div>';
        });
        html += '</div>';
      }
    }

    if (state.monthlySnapshotDetail && state.monthlySnapshotDetail.monthKey) {
      var d = state.monthlySnapshotDetail;
      html +=
        '<div class="jml-train-debug-card" style="margin-top:12px;">' +
        '<h3>快照 ' +
        escapeHtml(d.monthKey) +
        '</h3>' +
        '<div class="meta">updatedAt=' +
        escapeHtml(formatSnapTs(d.updatedAt)) +
        ' · lastRunTs=' +
        escapeHtml(formatSnapTs(d.lastRunTs)) +
        '</div>' +
        '<pre class="jml-train-debug-pre" style="max-height:320px;overflow:auto;">' +
        escapeHtml(
          JSON.stringify(
            {
              progress: d.progress,
              categorySummary: d.categorySummary,
              heatmapSample: d.heatmap,
            },
            null,
            2
          )
        ) +
        '</pre></div>';
    }

    el.innerHTML = html;
  }

  function loadMonthlySnapshots() {
    if (!state.selectedUsername) return Promise.resolve();
    var u = state.selectedUsername;
    return apiFetch('/api/admin/user/' + encodeURIComponent(u) + '/monthly-snapshots')
      .then(function (data) {
        if (state.selectedUsername !== u) return;
        state.monthlySnapshots = Array.isArray(data.months) ? data.months : [];
        state.monthlySnapshotsError = '';
      })
      .catch(function (e) {
        if (state.selectedUsername !== u) return;
        state.monthlySnapshots = [];
        state.monthlySnapshotsError = (e && e.message) || '能力快照加载失败';
      });
  }

  function loadMonthlySnapshotDetail(monthKey) {
    if (!state.selectedUsername || !monthKey) return Promise.resolve();
    var u = state.selectedUsername;
    return apiFetch(
      '/api/admin/user/' +
        encodeURIComponent(u) +
        '/monthly-snapshots/' +
        encodeURIComponent(monthKey)
    )
      .then(function (data) {
        if (state.selectedUsername !== u) return;
        state.monthlySnapshotDetail = data;
        renderMonthlyReportPanel();
      })
      .catch(function (e) {
        window.alert((e && e.message) || '快照详情加载失败');
      });
  }

  function loadMonthlyReports() {
    if (!state.selectedUsername) {
      renderMonthlyReportPanel();
      return Promise.resolve();
    }
    var u = state.selectedUsername;
    state.monthlyReportsLoading = true;
    state.monthlyReportsError = '';
    state.monthlySnapshotDetail = null;
    renderMonthlyReportPanel();
    return Promise.all([
      apiFetch('/api/admin/user/' + encodeURIComponent(u) + '/monthly-reports')
        .then(function (data) {
          if (state.selectedUsername !== u) return;
          state.monthlyReports = Array.isArray(data.reports) ? data.reports : [];
          state.monthlyReportsLatest = data.latestClosedMonthKey || '';
          state.monthlyReportsCurrent = data.currentMonthKey || '';
          state.monthlyReportsError = '';
        })
        .catch(function (e) {
          if (state.selectedUsername !== u) return;
          state.monthlyReports = [];
          state.monthlyReportsError = (e && e.message) || '月度报告加载失败';
        }),
      loadMonthlySnapshots(),
    ]).then(function () {
      if (state.selectedUsername !== u) return;
      state.monthlyReportsLoading = false;
      renderMonthlyReportPanel();
    });
  }

  function closeMonthlyReportView() {
    var overlay = document.getElementById('jml-monthly-report-view-overlay');
    if (overlay) overlay.hidden = true;
    state.monthlyView.monthKey = '';
    state.monthlyView.fileName = '';
    state.monthlyView.downloadFileName = '';
    state.monthlyView.dataUrl = '';
    state.monthlyView.canForce = false;
    state.monthlyView.busy = false;
  }

  function paintMonthlyReportView() {
    var title = document.getElementById('jml-monthly-report-view-title');
    var status = document.getElementById('jml-monthly-report-view-status');
    var img = document.getElementById('jml-monthly-report-view-img');
    var regen = document.getElementById('jml-monthly-report-view-regen');
    if (title) title.textContent = state.monthlyView.fileName || '月度报告';
    if (status) {
      if (!state.monthlyView.monthKey) {
        status.textContent = '';
      } else if (isAdminInProgressMonth(state.monthlyView.monthKey)) {
        status.textContent =
          state.monthlyView.monthKey + ' · 进行中预览（学员不可见；相对上月末）';
      } else {
        status.textContent = state.monthlyView.monthKey + '（管理端预览不计已读）';
      }
    }
    if (img) {
      img.src = state.monthlyView.dataUrl || '';
      img.alt = state.monthlyView.fileName || '';
    }
    if (regen) regen.hidden = !state.monthlyView.canForce;
  }

  function renderAndSaveMonthlyReport(monthKey, force) {
    var Fake = window.JmlMonthlyReportFake;
    var u = state.selectedUsername;
    return apiFetch(
      '/api/admin/user/' +
        encodeURIComponent(u) +
        '/monthly-reports/' +
        encodeURIComponent(monthKey) +
        '/data'
    ).then(function (payload) {
      return Fake.renderReportPng(payload).then(function (rendered) {
        return apiFetch(
          '/api/admin/user/' +
            encodeURIComponent(u) +
            '/monthly-reports/' +
            encodeURIComponent(monthKey),
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: Fake.dataUrlToBase64(rendered.dataUrl),
              force: !!force,
            }),
          }
        ).then(function () {
          state.monthlyView.dataUrl = rendered.dataUrl;
          // 管理端展示/下载始终用学员用户名，不用昵称 slug
          state.monthlyView.fileName =
            Fake.displayTitle(u, monthKey) ||
            Fake.displayFileName(u, monthKey) ||
            rendered.displayTitle ||
            rendered.fileName;
          state.monthlyView.downloadFileName =
            Fake.downloadFileName(u, monthKey) || rendered.downloadFileName;
          state.monthlyView.monthKey = monthKey;
          state.monthlyView.canForce = canForceMonthlyReport(monthKey);
          return { created: true };
        });
      });
    });
  }

  function ensureMonthlyReportForAdmin(monthKey, force) {
    var Fake = window.JmlMonthlyReportFake;
    if (!Fake || typeof Fake.renderReportPng !== 'function') {
      return Promise.reject(new Error('月报画布未加载'));
    }
    var u = state.selectedUsername;
    if (!u) return Promise.reject(new Error('未选择学员'));
    var statusEl = document.getElementById('jml-monthly-report-view-status');
    function setStatus(msg) {
      if (statusEl) statusEl.textContent = msg || '';
    }
    // 当月预览：始终现算；上月若 generatedAt 仍在报告月内（月中预览）→ 自动定稿重算
    var live = isAdminInProgressMonth(monthKey);
    var row = null;
    (state.monthlyReports || []).forEach(function (r) {
      if (r && r.monthKey === monthKey) row = r;
    });
    var finalize = !!(row && row.needsFinalize);
    var wantForce = !!force || live || finalize;
    if (!wantForce) {
      return apiFetch(
        '/api/admin/user/' +
          encodeURIComponent(u) +
          '/monthly-reports/' +
          encodeURIComponent(monthKey) +
          '/image'
      )
        .then(function (imgData) {
          state.monthlyView.dataUrl = 'data:image/png;base64,' + imgData.imageBase64;
          state.monthlyView.fileName =
            imgData.fileName || Fake.displayTitle(u, monthKey) || Fake.displayFileName(u, monthKey);
          state.monthlyView.downloadFileName =
            imgData.downloadFileName || Fake.downloadFileName(u, monthKey);
          state.monthlyView.monthKey = monthKey;
          state.monthlyView.canForce = canForceMonthlyReport(monthKey);
          return { created: false };
        })
        .catch(function () {
          setStatus('正在生成报告…');
          return renderAndSaveMonthlyReport(monthKey, false);
        });
    }
    setStatus(
      live ? '正在汇总当月实时数据…' : finalize ? '月中预览待定稿，正在按完整月重算…' : '正在重新生成…'
    );
    return renderAndSaveMonthlyReport(monthKey, true);
  }

  function openMonthlyReportView(monthKey) {
    if (!monthKey || !state.selectedUsername || state.monthlyView.busy) return;
    var overlay = document.getElementById('jml-monthly-report-view-overlay');
    if (overlay) overlay.hidden = false;
    state.monthlyView.busy = true;
    state.monthlyView.monthKey = monthKey;
    state.monthlyView.fileName = '';
    state.monthlyView.downloadFileName = '';
    state.monthlyView.dataUrl = '';
    state.monthlyView.canForce = canForceMonthlyReport(monthKey);
    paintMonthlyReportView();
    var statusEl = document.getElementById('jml-monthly-report-view-status');
    if (statusEl) statusEl.textContent = '加载中…';
    ensureMonthlyReportForAdmin(monthKey, false)
      .then(function () {
        paintMonthlyReportView();
        return loadMonthlyReports();
      })
      .catch(function (e) {
        if (statusEl) statusEl.textContent = (e && e.message) || '加载失败';
      })
      .then(function () {
        state.monthlyView.busy = false;
      });
  }

  function cohortGenerationFromMap(map) {
    var max = 0;
    Object.keys(map || {}).forEach(function (k) {
      var c = map[k];
      var b = c && Number(c.builtAt);
      if (Number.isFinite(b) && b > max) max = b;
    });
    return max;
  }

  function clearAllStudentBagCaches() {
    state.studentBagCache = Object.create(null);
    state.studentBagCacheOrder = [];
  }

  function applyCohortByCategory(map, opts) {
    opts = opts || {};
    var prev = Number(state.cohortGenerationMs) || 0;
    state.cohortByCategory = map && typeof map === 'object' ? map : {};
    state.cohort = state.cohortByCategory.arithmetic || null;
    var next = cohortGenerationFromMap(state.cohortByCategory);
    state.cohortGenerationMs = next;
    if (opts.invalidateBagsIfChanged && next > 0 && prev > 0 && next !== prev) {
      clearAllStudentBagCaches();
      state.loadedStatsCohortBuiltAt = 0;
    }
    return next;
  }

  function isCohortStaleForLoadedStats() {
    var live = Number(state.cohortGenerationMs) || 0;
    if (!(live > 0)) return false;
    var stamped = Number(state.loadedStatsCohortBuiltAt) || 0;
    return stamped !== live;
  }

  function isStudentBagCohortStale(bag) {
    var live = Number(state.cohortGenerationMs) || 0;
    if (!(live > 0) || !bag) return false;
    var stamped = Number(bag.cohortBuiltAt) || 0;
    return stamped !== live;
  }

  function arithmeticCohortBuiltAt() {
    var c = state.cohortByCategory && state.cohortByCategory.arithmetic;
    var b = c && Number(c.builtAt);
    if (Number.isFinite(b) && b > 0) return b;
    return Number(state.cohortGenerationMs) || 0;
  }

  function loadLevelCohort() {
    state.cohortError = '';
    return Promise.all([
      apiFetch('/api/admin/stats/level-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/decimal-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/perfect-square-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/divisibility-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/factors-multiples-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/expand-brackets-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
      apiFetch('/api/admin/stats/prime-composite-cohort').catch(function (e) {
        return { ok: false, error: e.message || String(e) };
      }),
    ])
      .then(function (results) {
        var level = results[0];
        var decimal = results[1];
        var perfectSquare = results[2];
        var divisibility = results[3];
        var factorsMultiples = results[4];
        var expandBrackets = results[5];
        var primeComposite = results[6];
        applyCohortByCategory(
          {
            arithmetic: level && level.ok ? level : null,
            decimal: decimal && decimal.ok ? decimal : null,
            perfectSquare: perfectSquare && perfectSquare.ok ? perfectSquare : null,
            divisibility: divisibility && divisibility.ok ? divisibility : null,
            factorsMultiples: factorsMultiples && factorsMultiples.ok ? factorsMultiples : null,
            expandBrackets: expandBrackets && expandBrackets.ok ? expandBrackets : null,
            primeComposite: primeComposite && primeComposite.ok ? primeComposite : null,
          },
          { invalidateBagsIfChanged: true }
        );
        var errs = [];
        if (!state.cohortByCategory.arithmetic) {
          errs.push('四则：' + ((level && level.error) || '常模接口返回异常'));
        }
        if (!state.cohortByCategory.perfectSquare) {
          errs.push('平方数：' + ((perfectSquare && perfectSquare.error) || '常模接口返回异常'));
        }
        if (!state.cohortByCategory.divisibility) {
          errs.push('整除：' + ((divisibility && divisibility.error) || '常模接口返回异常'));
        }
        if (!state.cohortByCategory.factorsMultiples) {
          errs.push(
            '因数倍数：' + ((factorsMultiples && factorsMultiples.error) || '常模接口返回异常')
          );
        }
        if (!state.cohortByCategory.decimal) {
          errs.push('小数：' + ((decimal && decimal.error) || '常模接口返回异常'));
        }
        if (!state.cohortByCategory.expandBrackets) {
          errs.push(
            '拆括号：' + ((expandBrackets && expandBrackets.error) || '常模接口返回异常')
          );
        }
        if (!state.cohortByCategory.primeComposite) {
          errs.push(
            '质数合数：' + ((primeComposite && primeComposite.error) || '常模接口返回异常')
          );
        }
        state.cohortError = errs.length ? errs.join('；') : '';
      })
      .catch(function (e) {
        state.cohort = null;
        state.cohortByCategory = {};
        state.cohortGenerationMs = 0;
        state.cohortError = e.message || String(e);
      })
      .then(function () {
        if (activeTabId() === 'stats' && state.selectedUsername) {
          renderStatsPanel();
        }
      });
  }

  function loadUserList() {
    showApiWarning();
    return apiFetch('/api/admin/user-list')
      .then(function (data) {
        state.usersAll = Array.isArray(data.users)
          ? data.users.map(normalizeUserRow).filter(function (u) { return !!u.username; })
          : [];
        state.loadError = '';
        var el = document.getElementById('jml-report-load-error');
        if (el) el.style.display = 'none';
        state.userScope = readStoredUserScope();
        updateScopeButtons();
        populateUserSelect(true);
      })
      .catch(function (e) {
        state.loadError = e.message || String(e);
        showGlobalError();
      });
  }

  function getUserFromUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      return (params.get('user') || '').trim();
    } catch (e) {
      return '';
    }
  }

  function findUserMeta(username) {
    if (!username) return null;
    for (var i = 0; i < state.usersAll.length; i += 1) {
      if (state.usersAll[i].username === username) return state.usersAll[i];
    }
    return null;
  }

  var STUDENT_BAG_CACHE_MAX = 12;

  function expectedStudentRevision(username) {
    if (!username) return 0;
    for (var i = 0; i < state.overviewRows.length; i += 1) {
      var row = state.overviewRows[i];
      if (row && row.username === username) {
        return Number(row.lastGameTs || row.createdAt) || 0;
      }
    }
    var meta = findUserMeta(username);
    return Number(meta && meta.lastGameTs) || 0;
  }

  /** 本地已加载/ bag 中的学员 revision（用于与线上 lastGameTs 对比） */
  function localStudentRevision(username) {
    if (!username) return 0;
    if (state.loadedStudentUsername === username && state.heatmapFromServer) {
      return (
        Number(state.statsRevision) ||
        Number(state.userDetail && state.userDetail.lastGameTs) ||
        0
      );
    }
    var bag = state.studentBagCache[username];
    if (bag && bag.heatmapFromServer) {
      return Number(bag.revision) || Number(bag.statsRevision) || 0;
    }
    return 0;
  }

  function hasStudentStatsCore(username) {
    if (!username) return false;
    if (state.loadedStudentUsername === username && state.heatmapFromServer) return true;
    var bag = state.studentBagCache[username];
    return !!(bag && bag.heatmapFromServer);
  }

  function hasStudentRuns(username) {
    if (!username) return false;
    if (state.loadedStudentUsername === username && state.runsLoadedFor === username) {
      return true;
    }
    var bag = state.studentBagCache[username];
    return !!(bag && bag.runsLoadedFor === username && Array.isArray(bag.runs));
  }

  function hasStudentUserDetail(username) {
    if (!username) return false;
    if (state.loadedStudentUsername === username && state.userDetail) return true;
    var bag = state.studentBagCache[username];
    return !!(bag && bag.username === username && bag.userDetail);
  }

  function hasStudentPracticeAdvice(username) {
    if (!username) return false;
    if (state.loadedStudentUsername === username && state.practiceAdvice) return true;
    var bag = state.studentBagCache[username];
    return !!(bag && bag.username === username && bag.practiceAdvice);
  }

  /** 当前 tab 是否已有够用的本地数据（不再要求 full） */
  function isStudentPackSufficientForTab(username, tab) {
    tab = tab || activeTabId();
    if (!username) return false;
    if (tab === 'runs') return hasStudentRuns(username);
    if (tab === 'wrong' || tab === 'expand-wrong') return hasStudentUserDetail(username);
    if (tab === 'task-history') return hasStudentPracticeAdvice(username);
    if (tab === 'train-debug') {
      return hasStudentStatsCore(username);
    }
    // stats 及其他个人 tab：有热图/agg 即可先画
    return hasStudentStatsCore(username);
  }

  /** @deprecated 兼容旧「整包齐全」判断；现按 tab 够用即可 */
  function isStudentPackComplete(username) {
    return isStudentPackSufficientForTab(username, activeTabId());
  }

  /**
   * 廉价探活：读档案 lastGameTs（不扫 runs）。
   * @returns {Promise<number>}
   */
  function fetchLiveStudentRevision(username) {
    if (!username) return Promise.resolve(0);
    return apiFetch('/api/admin/user/' + encodeURIComponent(username)).then(function (data) {
      var u = data && data.user ? data.user : null;
      if (!u) return 0;
      var ts = Number(u.lastGameTs) || 0;
      var meta = findUserMeta(username);
      if (meta) meta.lastGameTs = ts || Number(meta.lastGameTs) || 0;
      var row = findOverviewRow(username);
      if (row && ts > 0) row.lastGameTs = ts;
      return ts;
    });
  }

  /** 本地已有核心时，按 tab 补缺（runs / 档案 / 任务历史 / 训练调试），不重拉热图 */
  function fillMissingPartsForTab(username, tab) {
    tab = tab || activeTabId();
    if (!username || state.selectedUsername !== username) return Promise.resolve();
    if (tab === 'runs') {
      if (hasStudentRuns(username)) return Promise.resolve();
      if (state.loadedStudentUsername !== username) {
        tryAdoptStudentBagCache(username);
      }
      return loadStudentRunsOnly();
    }
    if (tab === 'wrong' || tab === 'expand-wrong') {
      if (hasStudentUserDetail(username)) return Promise.resolve();
      if (state.loadedStudentUsername !== username) {
        tryAdoptStudentBagCache(username);
      }
      return loadStudentUserOnly();
    }
    if (tab === 'task-history') {
      if (hasStudentPracticeAdvice(username)) return Promise.resolve();
      if (state.loadedStudentUsername !== username) {
        tryAdoptStudentBagCache(username);
      }
      return loadStudentData({ parts: 'practicePlan' });
    }
    if (tab === 'train-debug') {
      if (state.trainDebugPayload) return Promise.resolve();
      return fetchAndRenderTrainDebug();
    }
    return Promise.resolve();
  }

  function loadStudentUserOnly() {
    var u = state.selectedUsername;
    if (!u) return Promise.resolve();
    var ac = state.studentLoadAbort;
    var seq = state.studentLoadSeq;
    return fetchStudentWorkspace(u, 'user', ac && ac.signal)
      .then(function (data) {
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        if (data && data.user) {
          state.userDetail = data.user;
          if (!state.loadedStudentUsername) state.loadedStudentUsername = u;
          putStudentBagCache(u, snapshotStudentBag(u));
        }
        var tabNow = activeTabId();
        if (tabNow === 'wrong') renderWrongBook();
        else if (tabNow === 'expand-wrong') renderExpandWrongBook();
      })
      .catch(function (e) {
        if (isFetchAbortError(e)) return;
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        var errEl = document.getElementById('jml-report-student-error');
        if (errEl) {
          errEl.textContent = e.message || String(e);
          errEl.style.display = 'block';
        }
      });
  }

  /**
   * 选人 / 进个人 tab：
   * - 无本地缓存：跳过探活，按 tab 拉瘦包（统计=core+建议+选关；对局=runs）
   * - 有本地缓存：探活 lastGameTs，无新局则复用并按 tab 补缺
   */
  function ensureStudentPackFresh(username) {
    if (!username) return Promise.resolve({ ok: true, reused: false });
    var tab = activeTabId();
    var bag = state.studentBagCache[username];
    if (bag && isStudentBagCohortStale(bag)) {
      invalidateStudentBagCache(username);
      bag = null;
    }
    var inMem =
      state.loadedStudentUsername === username && !!state.heatmapFromServer;
    var hasLocal = inMem || !!(bag && bag.heatmapFromServer) || hasStudentRuns(username);

    if (!hasLocal) {
      return loadStudentData({ parts: workspacePartsForTab(tab) }).then(function () {
        if (state.selectedUsername !== username) return { ok: false, aborted: true };
        return fillMissingPartsForTab(username, tab).then(function () {
          return { ok: true, reused: false };
        });
      });
    }

    return fetchLiveStudentRevision(username)
      .then(function (liveRev) {
        if (state.selectedUsername !== username) {
          return { ok: false, aborted: true };
        }
        var localRev = localStudentRevision(username);
        inMem =
          state.loadedStudentUsername === username && !!state.heatmapFromServer;
        bag = state.studentBagCache[username];
        if (bag && isStudentBagCohortStale(bag)) {
          invalidateStudentBagCache(username);
          bag = null;
        }
        var hasBag = !!(bag && bag.heatmapFromServer);
        var cohortOk = !isCohortStaleForLoadedStats();
        var canReuse = (inMem && cohortOk) || hasBag || hasStudentRuns(username);
        var sameRev =
          liveRev === 0
            ? canReuse
            : localRev > 0
              ? liveRev === localRev
              : hasStudentRuns(username) && liveRev === expectedStudentRevision(username);

        if (canReuse && sameRev) {
          if (!inMem && hasBag) tryAdoptStudentBagCache(username);
          return fillMissingPartsForTab(username, tab).then(function () {
            return { ok: true, reused: true };
          });
        }

        if (hasBag && liveRev > 0 && localRev !== liveRev) {
          invalidateStudentBagCache(username);
        }
        if (inMem && !cohortOk) {
          return loadStudentData({ force: true }).then(function () {
            return { ok: true, reused: false };
          });
        }
        return loadStudentData({ parts: workspacePartsForTab(tab) }).then(function () {
          return fillMissingPartsForTab(username, tab).then(function () {
            return { ok: true, reused: false };
          });
        });
      })
      .catch(function () {
        if (state.selectedUsername !== username) {
          return { ok: false, aborted: true, probeFailed: true };
        }
        if (tryAdoptStudentBagCache(username) && isStudentPackSufficientForTab(username, tab)) {
          return fillMissingPartsForTab(username, tab).then(function () {
            return { ok: true, reused: true, probeFailed: true };
          });
        }
        return loadStudentData({ parts: workspacePartsForTab(tab) }).then(function () {
          return fillMissingPartsForTab(username, tab).then(function () {
            return { ok: true, reused: false, probeFailed: true };
          });
        });
      });
  }

  /** @deprecated 兼容旧名 */
  function ensureStudentHeatFresh(username) {
    return ensureStudentPackFresh(username);
  }

  function snapshotStudentBag(username) {
    var u = username || state.loadedStudentUsername;
    if (!u) return null;
    return {
      username: u,
      revision:
        Number(state.userDetail && state.userDetail.lastGameTs) ||
        Number(state.statsRevision) ||
        expectedStudentRevision(u) ||
        0,
      cohortBuiltAt:
        Number(state.loadedStatsCohortBuiltAt) || Number(state.cohortGenerationMs) || 0,
      runs: Array.isArray(state.runs) ? state.runs.slice() : [],
      runsLoadedFor: state.runsLoadedFor === u ? u : '',
      runsTotal: state.runsTotal || 0,
      runsHasMore: !!state.runsHasMore,
      runsModeFilter: state.runsModeFilter || '',
      runsModeCounts: state.runsModeCounts || null,
      historyTotal: state.historyTotal || 0,
      historyHasMore: !!state.historyHasMore,
      userDetail: state.userDetail,
      aggByCategory: state.aggByCategory || {},
      heat: state.heat,
      heatByCategory: state.heatByCategory || {},
      heatmapFromServer: !!state.heatmapFromServer,
      cohortByCategory: state.cohortByCategory || {},
      selectionHint: state.selectionHint,
      statsRevision: Number(state.statsRevision) || 0,
      statsBuiltFor: state.statsBuiltFor,
      agg: state.agg,
      chartModel: state.chartModel,
      statsLevelIndex: state.statsLevelIndex,
      chartCategoryId: state.chartCategoryId,
      expandedCategoryId: state.expandedCategoryId,
      workspaceHasExtras: !!state.workspaceHasExtras,
      practiceAdvice: state.practiceAdvice,
      practiceAdviceError: state.practiceAdviceError || '',
      trainDebugPayload: state.trainDebugPayload,
      serverTrainingPick: state.serverTrainingPick,
      serverCategoryNext: state.serverCategoryNext,
    };
  }

  function putStudentBagCache(username, bag) {
    if (!username || !bag) return;
    state.studentBagCache[username] = bag;
    var order = state.studentBagCacheOrder.filter(function (x) {
      return x !== username;
    });
    order.push(username);
    while (order.length > STUDENT_BAG_CACHE_MAX) {
      var drop = order.shift();
      if (drop && drop !== username) delete state.studentBagCache[drop];
    }
    state.studentBagCacheOrder = order;
  }

  function invalidateStudentBagCache(username) {
    if (!username) return;
    delete state.studentBagCache[username];
    state.studentBagCacheOrder = state.studentBagCacheOrder.filter(function (x) {
      return x !== username;
    });
  }

  function restoreStudentBag(bag) {
    if (!bag) return;
    state.runs = Array.isArray(bag.runs) ? bag.runs.slice() : [];
    state.runsLoadedFor = bag.runsLoadedFor || '';
    state.runsTotal = Number(bag.runsTotal) || state.runs.length || 0;
    state.runsHasMore = !!bag.runsHasMore;
    state.runsModeFilter = bag.runsModeFilter || '';
    state.runsModeCounts = bag.runsModeCounts || null;
    state.runsLoadingMore = false;
    state.historyTotal = Number(bag.historyTotal) || 0;
    state.historyHasMore = !!bag.historyHasMore;
    state.historyLoadingMore = false;
    state.userDetail = bag.userDetail || null;
    state.aggByCategory = bag.aggByCategory || {};
    state.heat = bag.heat || null;
    state.heatByCategory = bag.heatByCategory || {};
    state.heatmapFromServer = !!bag.heatmapFromServer;
    // 常模以页面当前世代为准，不把 bag 里旧常模盖回去
    if (!(Number(state.cohortGenerationMs) > 0) && bag.cohortByCategory) {
      applyCohortByCategory(bag.cohortByCategory, { invalidateBagsIfChanged: false });
    }
    state.loadedStatsCohortBuiltAt = Number(bag.cohortBuiltAt) || 0;
    state.selectionHint = bag.selectionHint || null;
    state.statsRevision = Number(bag.statsRevision) || Number(bag.revision) || 0;
    state.statsBuiltFor = bag.statsBuiltFor || '';
    state.agg = bag.agg || null;
    state.chartModel = bag.chartModel || null;
    state.statsLevelIndex = bag.statsLevelIndex || 0;
    state.chartCategoryId = bag.chartCategoryId || 'arithmetic';
    state.expandedCategoryId = bag.expandedCategoryId || 'arithmetic';
    state.workspaceHasExtras = !!bag.workspaceHasExtras;
    state.practiceAdvice = bag.practiceAdvice || null;
    state.practiceAdviceError = bag.practiceAdviceError || '';
    state.practiceAdviceLoading = false;
    state.trainDebugPayload = bag.trainDebugPayload || null;
    state.serverTrainingPick = bag.serverTrainingPick || null;
    state.serverCategoryNext = bag.serverCategoryNext || null;
    state.loadedStudentUsername = bag.username || '';
    if (state.practiceAdvice) {
      syncOverviewClearEstimateFromAdvice(bag.username || state.selectedUsername, state.practiceAdvice);
    }
  }

  /** @returns {boolean} 是否已用本地 bag 恢复 */
  function tryAdoptStudentBagCache(username) {
    if (!username) return false;
    var bag = state.studentBagCache[username];
    if (!bag || !bag.heatmapFromServer) return false;
    if (isStudentBagCohortStale(bag)) {
      invalidateStudentBagCache(username);
      return false;
    }
    var expect = expectedStudentRevision(username);
    var bagRev = Number(bag.revision) || Number(bag.statsRevision) || 0;
    // 概览/探活已有 lastGameTs 时必须一致（含 bagRev=0）
    if (expect > 0 && bagRev !== expect) return false;
    restoreStudentBag(bag);
    putStudentBagCache(username, bag);
    return true;
  }

  function showOverviewTabChrome() {
    document.querySelectorAll('.jml-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === 'overview');
    });
    document.querySelectorAll('.jml-tab-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== 'overview');
    });
  }

  function seedSelectWithUsername(username) {
    var sel = getUserSelect();
    if (!sel || !username) return;
    var found = false;
    for (var i = 0; i < sel.options.length; i += 1) {
      if (sel.options[i].value === username) {
        found = true;
        break;
      }
    }
    if (!found) {
      var o = document.createElement('option');
      o.value = username;
      o.textContent = username;
      sel.appendChild(o);
    }
    sel.value = username;
  }

  /** 概览点名/选人：页内进数据分析，保留筛选栏；href 仍可新标签打开 */
  function openStudentStatsFromOverview(username) {
    if (!username) return;
    state.selectedUsername = username;
    seedSelectWithUsername(username);
    syncUserQueryInUrl(username);
    switchTab('stats');
  }

  /**
   * 深链首屏：有 user 时默认进数据分析（可用 ?tab= 覆盖）。
   * 概览在后台拉全员，供切回时筛选/高亮。
   */
  function bootstrapDeepLink(username) {
    if (!username) return Promise.resolve();
    state.selectedUsername = username;
    seedSelectWithUsername(username);
    syncRefreshStudentBtn(false);
    var tab = getTabFromUrl() || 'stats';
    syncReportQueryInUrl({ username: username, tab: tab });
    void loadOverview({ force: false });
    if (tab === 'overview') {
      showOverviewTabChrome();
      return Promise.resolve();
    }
    switchTab(tab);
    return Promise.resolve();
  }

  /** @deprecated 兼容旧名 */
  function bootstrapDeepLinkOverview(username) {
    return bootstrapDeepLink(username);
  }

  /** user-list 回来后：校验学员、补全下拉；detail 放到空闲时再拉 */
  function finalizeDeepLinkAfterUserList(username) {
    if (!username) return;
    var meta = findUserMeta(username);
    var errEl = document.getElementById('jml-report-student-error');
    if (!meta) {
      if (errEl) {
        errEl.textContent = '链接中的学员不存在：' + username;
        errEl.style.display = 'block';
      }
      return;
    }
    if (errEl) {
      errEl.style.display = 'none';
      errEl.textContent = '';
    }
    if (state.userScope === 'vip' && meta.isVip !== true) {
      state.userScope = 'all';
      updateScopeButtons();
    }
    state.selectedUsername = username;
    populateUserSelect(true);
    var sel = getUserSelect();
    if (sel) sel.value = username;
    syncUserQueryInUrl(username);
    updateTitleCount();
    scheduleIdleStudentDetail();
  }

  function scheduleIdleStudentDetail() {
    if (!state.selectedUsername) return;
    if (state.loadedStudentUsername === state.selectedUsername) return;
    var run = function () {
      if (!state.selectedUsername) return;
      if (state.loadedStudentUsername === state.selectedUsername) return;
      void loadStudentData();
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout: 2500 });
    } else {
      setTimeout(run, 100);
    }
  }

  function applyUserFromUrl() {
    var target = getUserFromUrl();
    if (!target) {
      var tabOnly = getTabFromUrl();
      if (tabOnly && tabOnly !== 'overview') switchTab(tabOnly);
      return;
    }
    void bootstrapDeepLink(target);
    if (state.usersAll && state.usersAll.length) {
      finalizeDeepLinkAfterUserList(target);
    }
  }

  function attachTrainingPickReasonText(server) {
    if (
      server &&
      server.ok !== false &&
      !server.reasonText &&
      window.JmlStatsHeatmap &&
      window.JmlStatsHeatmap.trainingNextLevelReasonText
    ) {
      server.reasonText = window.JmlStatsHeatmap.trainingNextLevelReasonText(
        server.result || server,
        getReportTrainingReasonLabels()
      );
    }
    return server;
  }

  function applyPracticeAdvicePayload(data, opts) {
    opts = opts || {};
    if (!data || !data.ok) {
      if (!opts.appendHistory) {
        state.practiceAdvice = null;
        state.historyTotal = 0;
        state.historyHasMore = false;
      }
      return;
    }
    if (opts.appendHistory && state.practiceAdvice) {
      var prevHist =
        state.practiceAdvice.history && Array.isArray(state.practiceAdvice.history)
          ? state.practiceAdvice.history
          : [];
      var nextHist = Array.isArray(data.history) ? data.history : [];
      state.practiceAdvice = Object.assign({}, state.practiceAdvice, data, {
        history: prevHist.concat(nextHist),
      });
    } else {
      state.practiceAdvice = data;
    }
    state.practiceAdviceError = '';
    if (data.historyTotal != null && Number.isFinite(Number(data.historyTotal))) {
      state.historyTotal = Math.max(0, Math.floor(Number(data.historyTotal)));
    } else if (!opts.appendHistory) {
      var h = state.practiceAdvice && state.practiceAdvice.history;
      state.historyTotal = Array.isArray(h) ? h.length : 0;
    }
    if (typeof data.historyHasMore === 'boolean') {
      state.historyHasMore = data.historyHasMore;
    } else if (!opts.appendHistory) {
      state.historyHasMore = false;
    }
  }

  function applyWorkspaceExtras(data, u) {
    if (!data || state.selectedUsername !== u) return;
    var gotExtra = false;

    if (data.heatmap) applyServerHeatmapPayload(data.heatmap);

    if (data.aggByCategory && typeof data.aggByCategory === 'object') {
      state.aggByCategory = data.aggByCategory;
      state.statsBuiltFor = '';
    }

    var train = data.trainingNext;
    if (train) {
      gotExtra = true;
      if (train.server) {
        state.serverTrainingPick = attachTrainingPickReasonText(train.server);
        state.trainDebugPayload = {
          ok: true,
          username: u,
          at: train.at || data.at,
          note: train.note,
          trainingDayMode: train.trainingDayMode,
          levelTrainingCurrentLevel: train.levelTrainingCurrentLevel,
          levelTrainingCurrentL: train.levelTrainingCurrentL,
          server: state.serverTrainingPick,
          recentTraining: train.recentTraining || [],
        };
      }
    }

    if (data.categoryNext) {
      gotExtra = true;
      if (data.categoryNext.ok && data.categoryNext.byCategory) {
        state.serverCategoryNext = data.categoryNext.byCategory;
      } else {
        state.serverCategoryNext = null;
      }
    }

    if (data.practicePlan) {
      gotExtra = true;
      var plan = data.practicePlan;
      state.practiceAdviceLoading = false;
      if (plan && plan.ok) {
        applyPracticeAdvicePayload(plan, { appendHistory: false });
        syncOverviewClearEstimateFromAdvice(state.selectedUsername || data.username, plan);
      } else {
        state.practiceAdvice = null;
        state.practiceAdviceError = (plan && plan.error) || '任务单加载失败';
        state.historyTotal = 0;
        state.historyHasMore = false;
      }
    }

    if (gotExtra) state.workspaceHasExtras = true;
  }

  function isFetchAbortError(e) {
    if (!e) return false;
    if (e.name === 'AbortError') return true;
    var msg = String(e.message || e);
    return msg === 'The user aborted a request.' || /aborted/i.test(msg);
  }

  /**
   * 按 tab 瘦包：统计不带 runs；挑战记录只拉 runs；错题本只拉档案；任务历史只拉任务单。
   * 手动刷新也按当前 tab 拉（force 仅表示强制重算/清缓存），不再默认 full。
   */
  function workspacePartsForTab(tab) {
    tab = tab || activeTabId();
    if (tab === 'runs') return 'runs';
    if (tab === 'wrong' || tab === 'expand-wrong') return 'user';
    if (tab === 'task-history') return 'practicePlan';
    if (tab === 'train-debug') return 'core,practicePlan,trainingNext';
    // stats 默认：热图+折线+任务单+特殊选关；不含 runs / trainingNext
    return 'core,practicePlan,categoryNext';
  }

  function fetchStudentWorkspace(username, parts, signal, opts) {
    opts = opts || {};
    var q = '?parts=' + encodeURIComponent(parts || 'full');
    if (opts.force === true) q += '&force=1';
    var wantsRuns = /\b(full|runs)\b/.test(String(parts || ''));
    if (wantsRuns || opts.runsLimit != null || opts.runsOffset != null || opts.runsMode) {
      var lim =
        opts.runsLimit != null && Number.isFinite(Number(opts.runsLimit))
          ? Math.floor(Number(opts.runsLimit))
          : state.runsPageSize || 50;
      var off =
        opts.runsOffset != null && Number.isFinite(Number(opts.runsOffset))
          ? Math.max(0, Math.floor(Number(opts.runsOffset)))
          : 0;
      q += '&runsLimit=' + encodeURIComponent(String(lim));
      q += '&runsOffset=' + encodeURIComponent(String(off));
      var mode = opts.runsMode != null ? String(opts.runsMode) : state.runsModeFilter || '';
      if (mode) q += '&runsMode=' + encodeURIComponent(mode);
    }
    var wantsPlan = /\b(full|practicePlan|extras)\b/.test(String(parts || ''));
    if (wantsPlan || opts.historyLimit != null || opts.historyOffset != null) {
      var hLim =
        opts.historyLimit != null && Number.isFinite(Number(opts.historyLimit))
          ? Math.floor(Number(opts.historyLimit))
          : state.historyPageSize || 50;
      var hOff =
        opts.historyOffset != null && Number.isFinite(Number(opts.historyOffset))
          ? Math.max(0, Math.floor(Number(opts.historyOffset)))
          : 0;
      q += '&historyLimit=' + encodeURIComponent(String(hLim));
      q += '&historyOffset=' + encodeURIComponent(String(hOff));
    }
    return apiFetch('/api/admin/student-workspace/' + encodeURIComponent(username) + q, {
      signal: signal,
    });
  }

  function renderActiveStudentPanels() {
    var tab = activeTabId();
    if (tab === 'stats') {
      ensureStudentStatsBuilt();
      renderStatsPanel();
      redrawAllStatsCharts();
      return;
    }
    if (tab === 'runs') {
      renderRunsTable();
      return;
    }
    if (tab === 'wrong') {
      renderWrongBook();
      return;
    }
    if (tab === 'expand-wrong') {
      renderExpandWrongBook();
      return;
    }
    if (tab === 'task-history') {
      renderTaskHistoryPanel();
      return;
    }
    if (tab === 'train-debug') {
      if (state.trainDebugPayload) {
        renderTrainDebugPanel(state.trainDebugPayload);
      } else {
        void fetchAndRenderTrainDebug();
      }
      return;
    }
    if (tab === 'monthly-report') {
      void loadMonthlyReports();
      return;
    }
  }

  function applyRunsFromWorkspace(data, u, opts) {
    opts = opts || {};
    if (!data || !Object.prototype.hasOwnProperty.call(data, 'runs')) return;
    var runs = Array.isArray(data.runs) ? data.runs.slice() : [];
    if (runs.length > 1) {
      var needSort = false;
      for (var i = 1; i < runs.length; i += 1) {
        if ((runs[i - 1].ts || 0) < (runs[i].ts || 0)) {
          needSort = true;
          break;
        }
      }
      if (needSort) {
        runs.sort(function (a, b) {
          return (b.ts || 0) - (a.ts || 0);
        });
      }
    }
    if (opts.append) {
      state.runs = (Array.isArray(state.runs) ? state.runs : []).concat(runs);
    } else {
      state.runs = runs;
    }
    state.runsLoadedFor = u;
    if (data.runsTotal != null && Number.isFinite(Number(data.runsTotal))) {
      state.runsTotal = Math.max(0, Math.floor(Number(data.runsTotal)));
    } else if (!opts.append) {
      state.runsTotal = state.runs.length;
    }
    if (typeof data.runsHasMore === 'boolean') {
      state.runsHasMore = data.runsHasMore;
    } else if (!opts.append) {
      state.runsHasMore = false;
    }
    if (data.runsModeCounts && typeof data.runsModeCounts === 'object') {
      state.runsModeCounts = data.runsModeCounts;
    }
  }

  function applyStudentWorkspaceCore(data, u) {
    if (!data || state.selectedUsername !== u) return;
    if (Object.prototype.hasOwnProperty.call(data, 'runs')) {
      applyRunsFromWorkspace(data, u);
    } else if (state.loadedStudentUsername !== u) {
      state.runs = [];
      state.runsLoadedFor = '';
    }
    state.userDetail = data && data.user ? data.user : state.userDetail;
    state.statsBuiltFor = '';
    state.agg = null;
    state.selectionHint =
      data.selectionHint && typeof data.selectionHint === 'object'
        ? data.selectionHint
        : null;
    state.statsRevision =
      Number(data.statsRevision) ||
      Number(data.user && data.user.lastGameTs) ||
      expectedStudentRevision(u) ||
      0;
    if (data.aggByCategory && typeof data.aggByCategory === 'object') {
      state.aggByCategory = data.aggByCategory;
    } else if (Object.prototype.hasOwnProperty.call(data, 'aggByCategory')) {
      state.aggByCategory = {};
    }
    state.chartModel = null;
    if (data.heatmap) {
      applyServerHeatmapPayload(data.heatmap);
    } else if (data.parts && data.parts.heatmap) {
      state.heat = null;
      state.heatByCategory = {};
      state.heatmapFromServer = false;
    }
    state.loadedStudentUsername = u;
    applyWorkspaceExtras(data, u);
    putStudentBagCache(u, snapshotStudentBag(u));
  }

  function loadStudentWorkspaceExtras(u, seq, opts) {
    if (!u) return Promise.resolve();
    var ac = state.studentLoadAbort;
    return fetchStudentWorkspace(u, 'extras', ac && ac.signal, opts)
      .then(function (extra) {
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        applyWorkspaceExtras(extra, u);
        if (state.loadedStudentUsername === u) {
          putStudentBagCache(u, snapshotStudentBag(u));
        }
        if (activeTabId() === 'stats') {
          renderStatsPanel();
        } else if (activeTabId() === 'train-debug' && state.trainDebugPayload) {
          renderTrainDebugPanel(state.trainDebugPayload);
        }
      })
      .catch(function (e) {
        if (isFetchAbortError(e)) return;
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        state.practiceAdviceLoading = false;
        if (!state.practiceAdvice) {
          state.practiceAdviceError = (e && e.message) || '任务单加载失败';
        }
        if (activeTabId() === 'stats') renderStatsPanel();
      });
  }

  /** Y0 折线：用缓存/现算的 primeComposite agg（level 0） */
  function ensurePrimeAggFromRuns(runs) {
    var Agg = window.JmlStatsAggregate;
    if (!Agg) return null;
    if (state.aggByCategory && state.aggByCategory.primeComposite) {
      return state.aggByCategory.primeComposite;
    }
    if (typeof Agg.aggregatePrimeCompositeFromRuns !== 'function') return null;
    var agg = Agg.aggregatePrimeCompositeFromRuns(runs || state.runs || []);
    if (!state.aggByCategory) state.aggByCategory = {};
    state.aggByCategory.primeComposite = agg;
    return agg;
  }

  function buildPrimeY0ChartModel() {
    var Agg = window.JmlStatsAggregate;
    if (!Agg || typeof Agg.buildChartSeries !== 'function') return null;
    var agg = ensurePrimeAggFromRuns(state.runs);
    if (!agg || !agg.hasAny) return null;
    var opts =
      typeof Agg.chartSeriesOptsFromAgg === 'function'
        ? Agg.chartSeriesOptsFromAgg(agg, 0, { levelCount: 1 })
        : { levelCount: 1, minAttempts: 10, allowMissingSpeed: true };
    return Agg.buildChartSeries(agg.byDay, 0, opts);
  }

  function captureHeatSelection() {
    return {
      chartCategoryId: state.chartCategoryId || 'arithmetic',
      expandedCategoryId: state.expandedCategoryId || state.chartCategoryId || 'arithmetic',
      statsLevelIndex:
        state.statsLevelIndex != null && Number.isFinite(Number(state.statsLevelIndex))
          ? Number(state.statsLevelIndex)
          : 0,
    };
  }

  function ensureStudentStatsBuilt() {
    var u = state.loadedStudentUsername || state.selectedUsername;
    if (!u) return;
    if (!Array.isArray(state.runs)) state.runs = [];
    if (state.statsBuiltFor === u && state.aggByCategory && Object.keys(state.aggByCategory).length) {
      return;
    }
    var runs = state.runs;
    var Agg = window.JmlStatsAggregate;
    var HM = window.JmlStatsHeatmap;
    var hasServerAgg = state.aggByCategory && Object.keys(state.aggByCategory).length > 0;
    var keepSel = state.keepHeatSelection;
    state.keepHeatSelection = null;
    if (!hasServerAgg) {
      state.aggByCategory = {};
    }
    if (Agg && HM && HM.getHeatmapCategories) {
      if (!hasServerAgg && runs.length) {
        HM.getHeatmapCategories().forEach(function (cat) {
          state.aggByCategory[cat.id] = Agg.aggregateFromRuns(runs, {
            modes: cat.modes,
            levelCount: cat.levelCount,
          });
        });
        if (typeof Agg.aggregatePrimeCompositeFromRuns === 'function') {
          state.aggByCategory.primeComposite = Agg.aggregatePrimeCompositeFromRuns(runs);
        }
      }
      var keepCat =
        keepSel && keepSel.chartCategoryId
          ? String(keepSel.chartCategoryId)
          : '';
      var keepOk =
        !!keepCat &&
        !!(
          (state.heatByCategory && state.heatByCategory[keepCat]) ||
          (state.aggByCategory && state.aggByCategory[keepCat]) ||
          (keepCat === 'factorsMultiples' &&
            state.aggByCategory &&
            state.aggByCategory.primeComposite)
        );
      var sel;
      if (keepOk) {
        // 手动刷新等：保留用户当前点选，避免折线图跟着「最新一局」跳
        sel = {
          categoryId: keepCat,
          levelIndex:
            keepSel.statsLevelIndex != null && Number.isFinite(Number(keepSel.statsLevelIndex))
              ? Number(keepSel.statsLevelIndex)
              : 0,
        };
        state.expandedCategoryId =
          keepSel.expandedCategoryId || keepCat;
      } else {
        sel =
          state.selectionHint && state.selectionHint.categoryId
            ? {
                categoryId: state.selectionHint.categoryId,
                levelIndex:
                  state.selectionHint.levelIndex != null &&
                  Number.isFinite(Number(state.selectionHint.levelIndex))
                    ? Number(state.selectionHint.levelIndex)
                    : 0,
              }
            : HM.findLatestHeatmapRelatedSelection && runs.length
              ? HM.findLatestHeatmapRelatedSelection(runs)
              : { categoryId: 'arithmetic', levelIndex: 0 };
        state.expandedCategoryId = sel.categoryId;
      }
      state.chartCategoryId = sel.categoryId;
      var chartAgg = state.aggByCategory[sel.categoryId];
      var levelIdx = sel.levelIndex;
      var selectY0 = levelIdx === -1;
      if (levelIdx < 0) levelIdx = 0;
      if (!keepOk) {
        if (chartAgg && chartAgg.hasAny) {
          if (!(chartAgg.byLevel[levelIdx] && chartAgg.byLevel[levelIdx].total > 0)) {
            levelIdx = Agg.firstLevelWithData(chartAgg.byLevel);
          }
        } else {
          var cats = HM.getHeatmapCategories();
          for (var ci = 0; ci < cats.length; ci += 1) {
            var a = state.aggByCategory[cats[ci].id];
            if (a && a.hasAny) {
              state.expandedCategoryId = cats[ci].id;
              state.chartCategoryId = cats[ci].id;
              levelIdx = Agg.firstLevelWithData(a.byLevel);
              chartAgg = a;
              break;
            }
          }
        }
      }
      state.statsLevelIndex = selectY0 ? -1 : levelIdx;
      state.agg = selectY0
        ? state.aggByCategory.primeComposite || null
        : chartAgg || null;
      if (selectY0) {
        state.chartModel = buildPrimeY0ChartModel();
      } else {
        var chartCat = HM.getHeatmapCategory(state.chartCategoryId) || {};
        state.chartModel =
          chartAgg && chartAgg.hasAny
            ? Agg.buildChartSeries(
                chartAgg.byDay,
                levelIdx,
                typeof Agg.chartSeriesOptsFromAgg === 'function'
                  ? Agg.chartSeriesOptsFromAgg(chartAgg, levelIdx, {
                      levelCount: chartCat.levelCount || 20,
                    })
                  : { levelCount: chartCat.levelCount || 20 }
              )
            : null;
      }
    } else if (Agg) {
      var agg = hasServerAgg
        ? state.aggByCategory.arithmetic
        : Agg.aggregateFromRuns(runs);
      state.agg = agg;
      if (!hasServerAgg) state.aggByCategory = { arithmetic: agg };
      if (keepSel && keepSel.chartCategoryId === 'arithmetic') {
        state.statsLevelIndex =
          keepSel.statsLevelIndex != null && Number.isFinite(Number(keepSel.statsLevelIndex))
            ? Number(keepSel.statsLevelIndex)
            : Agg.firstLevelWithData(agg && agg.byLevel);
        state.chartCategoryId = 'arithmetic';
        state.expandedCategoryId = 'arithmetic';
        state.chartModel =
          agg && agg.hasAny
            ? Agg.buildChartSeries(agg.byDay, state.statsLevelIndex)
            : null;
      } else {
        var levelIdx2 = Agg.firstLevelWithData(agg && agg.byLevel);
        state.statsLevelIndex = levelIdx2;
        state.chartCategoryId = 'arithmetic';
        state.expandedCategoryId = 'arithmetic';
        state.chartModel =
          agg && agg.hasAny ? Agg.buildChartSeries(agg.byDay, levelIdx2) : null;
      }
    } else {
      state.agg = null;
      state.chartModel = null;
    }
    state.statsBuiltFor = u;
  }

  function loadStudentRunsOnly() {
    return loadStudentRunsPage({ append: false });
  }

  /** 挑战记录分页：append=false 重拉首页；true 续拉下一批 */
  function loadStudentRunsPage(opts) {
    opts = opts || {};
    var append = opts.append === true;
    var u = state.selectedUsername;
    if (!u) return Promise.resolve();
    if (append) {
      if (state.runsLoadingMore || !state.runsHasMore) return Promise.resolve();
      state.runsLoadingMore = true;
      if (activeTabId() === 'runs') renderRunsTable();
    } else {
      state.runsLoadingMore = false;
    }
    var ac = state.studentLoadAbort;
    var seq = state.studentLoadSeq;
    var offset = append ? (Array.isArray(state.runs) ? state.runs.length : 0) : 0;
    return fetchStudentWorkspace(u, 'runs', ac && ac.signal, {
      runsLimit: state.runsPageSize || 50,
      runsOffset: offset,
      runsMode: state.runsModeFilter || '',
    })
      .then(function (data) {
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        if (data && data.user) state.userDetail = data.user;
        applyRunsFromWorkspace(data, u, { append: append });
        state.runsLoadingMore = false;
        if (state.loadedStudentUsername === u) {
          putStudentBagCache(u, snapshotStudentBag(u));
        }
        var tabNow = activeTabId();
        if (tabNow === 'runs') renderRunsTable();
        else if (tabNow === 'wrong') renderWrongBook();
        else if (tabNow === 'expand-wrong') renderExpandWrongBook();
      })
      .catch(function (e) {
        state.runsLoadingMore = false;
        if (isFetchAbortError(e)) return;
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        if (activeTabId() === 'runs') renderRunsTable();
        var errEl = document.getElementById('jml-report-student-error');
        if (errEl) {
          errEl.textContent = e.message || String(e);
          errEl.style.display = 'block';
        }
      });
  }

  function loadStudentData(opts) {
    opts = opts || {};
    var force = opts.force === true;
    var u = state.selectedUsername;
    if (!u) {
      clearPanels();
      syncRefreshStudentBtn(false);
      return Promise.resolve();
    }
    var errEl = document.getElementById('jml-report-student-error');
    if (errEl) {
      errEl.style.display = 'none';
      errEl.textContent = '';
    }

    if (
      state.loadedStudentUsername &&
      state.loadedStudentUsername !== u &&
      state.heatmapFromServer
    ) {
      putStudentBagCache(
        state.loadedStudentUsername,
        snapshotStudentBag(state.loadedStudentUsername)
      );
    }

    var tab = activeTabId();
    if (!force && tryAdoptStudentBagCache(u) && isStudentPackSufficientForTab(u, tab)) {
      return fillMissingPartsForTab(u, tab).then(function () {
        renderActiveStudentPanels();
      });
    }

    // 同人仅缺 runs / 档案：不拆热图
    if (!force && state.loadedStudentUsername === u) {
      if (tab === 'runs' && state.heatmapFromServer && !hasStudentRuns(u)) {
        return loadStudentRunsOnly();
      }
      if ((tab === 'wrong' || tab === 'expand-wrong') && !hasStudentUserDetail(u)) {
        return loadStudentUserOnly();
      }
    }

    if (force) invalidateStudentBagCache(u);

    // 同人手动刷新且会重拉热图：保留当前热图点选，避免折线图无意义跳动
    var keepHeatSelection = null;
    var parts = opts.parts || workspacePartsForTab(tab);
    var wantsCore = /\b(full|core|heatmap)\b/.test(parts);
    var wantsRuns = /\b(full|runs)\b/.test(parts);
    var wantsPlan = /\b(full|practicePlan|extras)\b/.test(parts);
    if (
      force &&
      wantsCore &&
      state.loadedStudentUsername === u &&
      state.heatmapFromServer
    ) {
      keepHeatSelection = captureHeatSelection();
    }

    if (state.studentLoadAbort) {
      try {
        state.studentLoadAbort.abort();
      } catch (eAbort) {
        /* ignore */
      }
    }
    var ac =
      typeof AbortController !== 'undefined' ? new AbortController() : null;
    state.studentLoadAbort = ac;
    var seq = (state.studentLoadSeq = (state.studentLoadSeq || 0) + 1);
    var swapUser = state.loadedStudentUsername && state.loadedStudentUsername !== u;

    if (swapUser || (force && wantsCore)) {
      state.serverTrainingPick = null;
      state.serverCategoryNext = null;
      state.trainDebugPayload = null;
      state.workspaceHasExtras = false;
      state.selectionHint = null;
      state.heat = null;
      state.heatByCategory = {};
      state.heatmapFromServer = false;
      state.aggByCategory = {};
    }
    if (swapUser || (force && (wantsPlan || wantsCore))) {
      state.practiceAdvice = null;
      state.practiceAdviceError = '';
      state.historyTotal = 0;
      state.historyHasMore = false;
      state.historyLoadingMore = false;
      state.practiceAdviceLoading = wantsPlan || (force && wantsCore);
    } else if (wantsPlan) {
      state.practiceAdviceLoading = true;
    }
    if (swapUser || (force && wantsRuns)) {
      state.runs = [];
      state.runsLoadedFor = '';
      state.runsTotal = 0;
      state.runsHasMore = false;
      state.runsLoadingMore = false;
      if (swapUser) {
        state.runsModeFilter = '';
        state.runsModeCounts = null;
      }
    }
    state.keepHeatSelection = keepHeatSelection;

    return fetchStudentWorkspace(u, parts, ac && ac.signal, { force: force })
      .then(function (data) {
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        applyStudentWorkspaceCore(data, u);
        state.practiceAdviceLoading = false;
        renderActiveStudentPanels();
        if (activeTabId() === 'train-debug' && state.trainDebugPayload) {
          renderTrainDebugPanel(state.trainDebugPayload);
        }
      })
      .catch(function (e) {
        if (isFetchAbortError(e)) return;
        if (seq !== state.studentLoadSeq || state.selectedUsername !== u) return;
        state.practiceAdviceLoading = false;
        if (errEl) {
          errEl.textContent = e.message || String(e);
          errEl.style.display = 'block';
        }
        clearPanels();
      });
  }

  function formatTrainingSpeedSec(v) {
    if (v == null || !Number.isFinite(Number(v))) {
      return '<span class="jml-runs-pick-muted">—</span>';
    }
    return escapeHtml(String(Number(v)) + 's');
  }

  /** 训练 / 小数 / 平方数 / 整除 Z1–Z4 展示开局加权速与本局均速；闯关·生存·整除 Z5 为 — */
  function normalizeRunModeKey(mode) {
    return String(mode || '')
      .toLowerCase()
      .replace(/[_-]/g, '');
  }

  function runShowsHeatRunSpeed(r) {
    var m = normalizeRunModeKey(r && r.mode);
    if (m === 'training' || m === 'decimal' || m === 'perfectsquare' || m === 'factorsmultiples') {
      return true;
    }
    if (m === 'divisibility') {
      var lv =
        r.trainingMeta && Number.isFinite(Number(r.trainingMeta.pickedLevel))
          ? Number(r.trainingMeta.pickedLevel)
          : r.maxLevel != null && Number.isFinite(Number(r.maxLevel))
            ? Number(r.maxLevel)
            : null;
      // Z5 = levelIndex 4
      return !(lv != null && Math.floor(lv) >= 4);
    }
    return false;
  }

  function heatLevelCountForRun(r) {
    var m = normalizeRunModeKey(r && r.mode);
    if (m === 'decimal' || m === 'factorsmultiples') return 6;
    if (m === 'perfectsquare') return 4;
    if (m === 'divisibility') return 4;
    return 16;
  }

  function formatTrainingRunHeatSpeedCell(r) {
    if (!runShowsHeatRunSpeed(r)) {
      return '<span class="jml-runs-pick-muted">—</span>';
    }
    var m = r.trainingMeta;
    if (!m || typeof m !== 'object') {
      return '<span class="jml-runs-pick-muted" title="旧记录无速度快照">—</span>';
    }
    return formatTrainingSpeedSec(m.heatAvgSecAtStart);
  }

  function formatTrainingRunAvgSpeedCell(r) {
    if (!runShowsHeatRunSpeed(r)) {
      return '<span class="jml-runs-pick-muted">—</span>';
    }
    var m = r.trainingMeta;
    if (m && typeof m === 'object' && m.runAvgSec != null && Number.isFinite(Number(m.runAvgSec))) {
      return formatTrainingSpeedSec(m.runAvgSec);
    }
    var modeKey = normalizeRunModeKey(r && r.mode);
    var picked =
      m && Number.isFinite(Number(m.pickedLevel))
        ? Number(m.pickedLevel)
        : r.maxLevel != null && Number.isFinite(Number(r.maxLevel))
          ? Number(r.maxLevel)
          : null;
    // 二选一墙钟均速：质数 / 整除 Z1–Z4；因倍已改填空，不走此分支
    var choiceRunSpeed =
      modeKey === 'primecomposite' ||
      (modeKey === 'divisibility' && !(picked != null && Math.floor(picked) >= 4));
    if (choiceRunSpeed) {
      var nAtt = Array.isArray(r.attempts) ? r.attempts.length : 0;
      var dur =
        r.survivalTimeSec != null && Number.isFinite(Number(r.survivalTimeSec)) && Number(r.survivalTimeSec) > 0
          ? Number(r.survivalTimeSec)
          : r.durationSec != null && Number.isFinite(Number(r.durationSec)) && Number(r.durationSec) > 0
            ? Number(r.durationSec)
            : null;
      if (dur != null && nAtt > 0) {
        var sec = Math.round(((dur * 1000) / nAtt / 1000) * 10) / 10;
        if (sec > 0 && Number.isFinite(sec)) return formatTrainingSpeedSec(sec);
      }
    }
    // 工作台默认不带 attempts；仅在完整 detail 时现算（填空/四则按题）
    var Agg = window.JmlStatsAggregate;
    if (Agg && typeof Agg.geoMeanSecFromAttempts === 'function' && Array.isArray(r.attempts)) {
      var g = Agg.geoMeanSecFromAttempts(r.attempts, {
        levelIndex: picked != null ? picked : undefined,
        maxTimeSpentMs: Agg.DEFAULT_MAX_TIME_SPENT_MS || 60 * 1000,
        levelCount: heatLevelCountForRun(r),
      });
      if (g && g.avgSec != null) return formatTrainingSpeedSec(g.avgSec);
    }
    if (!m || typeof m !== 'object') {
      return '<span class="jml-runs-pick-muted" title="旧记录无速度快照">—</span>';
    }
    return formatTrainingSpeedSec(m.runAvgSec);
  }

  var DAILY_TASK_SPEED_ACC_MIN = 0.95;

  function formatDailyTaskPct(p) {
    if (p == null || !Number.isFinite(Number(p))) return '';
    return Math.round(Number(p) * 1000) / 10 + '%';
  }

  function formatDailyTaskSec(sec) {
    if (sec == null || !Number.isFinite(Number(sec))) return null;
    return Math.round(Number(sec) * 10) / 10;
  }

  function formatDailyTaskKindLabel(step) {
    if (!step) return '';
    if (step.action === 'level') {
      return step.scanKind === 'retry_clear' ? '冲榜闯关' : '闯关';
    }
    if (step.action === 'wrongbook') return '错题本';
    if (step.action === 'primeComposite') return '质数合数';
    var modeNames = {
      training: '四则训练',
      decimal: '小数',
      perfectSquare: '平方数',
      divisibility: '整除',
      factorsMultiples: '因数倍数',
      expandBrackets: '拆括号',
    };
    var modeName = modeNames[step.action] || '';
    if (modeName) {
      var lv = step.levelLabel || '';
      if (step.successKind === 'open_activate') {
        return modeName + (lv ? ' ' + lv + '（开新关）' : '（开新关）');
      }
      return lv ? modeName + ' ' + lv : modeName;
    }
    if (step.title) return String(step.title);
    return step.tileLabel || step.levelLabel || '';
  }

  function formatDailyTaskGoalText(step) {
    if (!step) return '';
    if (step.tileGoal) return String(step.tileGoal);
    if (
      step.action === 'wrongbook' ||
      step.successKind === 'wrongbook_session' ||
      step.successKind === 'wrongbook_clear'
    ) {
      return '完成一次练习';
    }
    if (step.successKind === 'level_reach') {
      if (step.scanKind === 'retry_clear') return '通关L16';
      return step.scanLevelLabel ? '过' + step.scanLevelLabel : '过关';
    }
    if (step.successKind === 'open_activate') return '1局或20题';
    if (step.successKind === 'speed_step') {
      var sec = formatDailyTaskSec(step.targetAvgSec);
      var acc = formatDailyTaskPct(DAILY_TASK_SPEED_ACC_MIN);
      if (sec != null) return '均速≤' + sec + 's 且准≥' + acc;
      return acc ? '均速↓ 且准≥' + acc : '均速↓';
    }
    var pTxt = formatDailyTaskPct(DAILY_TASK_SPEED_ACC_MIN);
    return pTxt ? '准≥' + pTxt : '准度↑';
  }

  function findAdviceTaskById(id) {
    if (!id || !state.practiceAdvice) return null;
    var lists = [state.practiceAdvice.history, state.practiceAdvice.queue];
    var i;
    var j;
    var list;
    var item;
    for (i = 0; i < lists.length; i += 1) {
      list = lists[i];
      if (!Array.isArray(list)) continue;
      for (j = 0; j < list.length; j += 1) {
        item = list[j];
        if (item && String(item.id) === String(id)) return item;
      }
    }
    return null;
  }

  function lookupDailyTaskForRun(r) {
    var m = r && r.trainingMeta;
    if (!m || typeof m !== 'object' || !m.dailyTask) return null;
    var info = m.dailyTaskInfo && typeof m.dailyTaskInfo === 'object' ? m.dailyTaskInfo : {};
    var fromAdvice = findAdviceTaskById(m.dailyTaskId);
    return {
      action: info.action || m.dailyTaskAction || (fromAdvice && fromAdvice.action) || '',
      successKind: info.successKind || (fromAdvice && fromAdvice.successKind) || '',
      scanKind: info.scanKind || (fromAdvice && fromAdvice.scanKind) || '',
      scanLevelLabel: info.scanLevelLabel || (fromAdvice && fromAdvice.scanLevelLabel) || '',
      levelLabel: info.levelLabel || (fromAdvice && fromAdvice.levelLabel) || '',
      targetP: info.targetP != null ? info.targetP : fromAdvice ? fromAdvice.targetP : null,
      targetAvgSec: info.targetAvgSec != null ? info.targetAvgSec : fromAdvice ? fromAdvice.targetAvgSec : null,
      tileGoal: info.tileGoal || (fromAdvice && fromAdvice.tileGoal) || '',
      tileLabel: info.tileLabel || (fromAdvice && fromAdvice.tileLabel) || '',
    };
  }

  function formatTrainingRunPickCell(r) {
    var m = r && r.trainingMeta;
    var task = lookupDailyTaskForRun(r);
    if (task) {
      var parts = ['任务模式'];
      var kind = formatDailyTaskKindLabel(task);
      var goal = formatDailyTaskGoalText(task);
      if (kind) parts.push(kind);
      if (goal) parts.push(goal);
      var taskTitle = parts.join(' · ');
      return (
        '<span class="jml-runs-pick" title="' +
        escapeHtml(taskTitle) +
        '">' +
        escapeHtml(taskTitle) +
        '</span>'
      );
    }
    if (String(r && r.mode ? r.mode : '').toLowerCase() !== 'training') {
      return '<span class="jml-runs-pick-muted">—</span>';
    }
    if (!m || typeof m !== 'object') {
      return '<span class="jml-runs-pick-muted" title="旧记录无选关诊断">—</span>';
    }
    var trainParts = [];
    var lv = Number(m.pickedLevel);
    if (Number.isFinite(lv) && lv >= 0) trainParts.push('L' + (lv + 1));
    trainParts.push(m.runBrushMode ? '刷热图' : '闯关');
    if (m.pickReason) trainParts.push(String(m.pickReason));
    if (m.entrySource) trainParts.push(String(m.entrySource));
    var title = trainParts.join(' · ');
    return (
      '<span class="jml-runs-pick" title="' +
      escapeHtml(title) +
      '">' +
      escapeHtml(title) +
      '</span>'
    );
  }

  function formatTaskHistoryTime(step) {
    if (!step) return '-';
    if (step.completedAt) {
      var formatted = formatDateTime(step.completedAt);
      if (formatted && formatted !== '-') return formatted;
    }
    if (step.chinaDay) return String(step.chinaDay);
    return '-';
  }

  function loadTaskHistoryMore() {
    var u = state.selectedUsername;
    if (!u || state.historyLoadingMore || !state.historyHasMore) return Promise.resolve();
    state.historyLoadingMore = true;
    renderTaskHistoryPanel();
    var offset =
      state.practiceAdvice && Array.isArray(state.practiceAdvice.history)
        ? state.practiceAdvice.history.length
        : 0;
    var path =
      '/api/admin/user/' +
      encodeURIComponent(u) +
      '/practice-plan?historyLimit=' +
      encodeURIComponent(String(state.historyPageSize || 50)) +
      '&historyOffset=' +
      encodeURIComponent(String(offset));
    return apiFetch(path)
      .then(function (data) {
        if (state.selectedUsername !== u) return;
        state.historyLoadingMore = false;
        if (data && data.ok) {
          applyPracticeAdvicePayload(data, { appendHistory: true });
        }
        renderTaskHistoryPanel();
      })
      .catch(function (e) {
        state.historyLoadingMore = false;
        if (state.selectedUsername !== u) return;
        renderTaskHistoryPanel();
        var errEl = document.getElementById('jml-report-student-error');
        if (errEl) {
          errEl.textContent = (e && e.message) || String(e);
          errEl.style.display = 'block';
        }
      });
  }

  function renderTaskHistoryPanel() {
    var wrap = document.getElementById('jml-report-task-history-body');
    if (!wrap) return;
    if (!state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    if (
      (state.loadedStudentUsername !== state.selectedUsername && !state.practiceAdvice) ||
      state.practiceAdviceLoading
    ) {
      wrap.innerHTML = '<div class="jml-report-empty">任务历史加载中…</div>';
      return;
    }
    if (state.practiceAdviceError && !state.practiceAdvice) {
      wrap.innerHTML =
        '<div class="jml-report-empty">' + escapeHtml(state.practiceAdviceError) + '</div>';
      return;
    }
    var advice = state.practiceAdvice;
    var history = advice && Array.isArray(advice.history) ? advice.history : [];
    var total = Number(state.historyTotal) || history.length || 0;
    if (!history.length && !state.historyLoadingMore) {
      wrap.innerHTML = '<div class="jml-report-empty">暂无已完成任务</div>';
      return;
    }
    var rows = history
      .map(function (step) {
        return (
          '<tr>' +
          '<td class="jml-task-history-col-time">' +
          escapeHtml(formatTaskHistoryTime(step)) +
          '</td>' +
          '<td class="jml-task-history-col-kind">' +
          escapeHtml(formatDailyTaskKindLabel(step)) +
          '</td>' +
          '<td class="jml-task-history-col-goal">' +
          escapeHtml(formatDailyTaskGoalText(step)) +
          '</td>' +
          '</tr>'
        );
      })
      .join('');
    var footer =
      '<div class="jml-runs-page-bar">' +
      '<span class="jml-runs-page-count">已加载 ' +
      history.length +
      (total > 0 ? ' / ' + total : '') +
      ' 条</span>' +
      (state.historyHasMore
        ? '<button type="button" class="jml-btn" id="jml-history-load-more"' +
          (state.historyLoadingMore ? ' disabled' : '') +
          '>' +
          (state.historyLoadingMore ? '加载中…' : '加载更多') +
          '</button>'
        : total > 0
          ? '<span class="jml-runs-page-done">已全部加载</span>'
          : '') +
      '</div>';
    wrap.innerHTML =
      '<p class="jml-task-history-summary">已完成 ' +
      escapeHtml(String(total > 0 ? total : history.length)) +
      '</p>' +
      '<div class="jml-report-table-wrap"><table class="jml-report-table jml-task-history-table">' +
      '<thead><tr><th>完成时间</th><th>种类</th><th>目标</th></tr></thead>' +
      '<tbody>' +
      rows +
      '</tbody></table></div>' +
      footer;
  }

  function formatRunWrongTotalCell(r) {
    var wrong =
      typeof r.wrongCount === 'number' && Number.isFinite(r.wrongCount)
        ? Math.max(0, Math.floor(r.wrongCount))
        : Array.isArray(r.wrongQuestionIds)
          ? r.wrongQuestionIds.length
          : 0;
    var total = null;
    if (r.attemptCount != null && Number.isFinite(Number(r.attemptCount))) {
      total = Math.max(0, Math.floor(Number(r.attemptCount)));
    } else if (Array.isArray(r.attempts) && r.attempts.length > 0) {
      total = r.attempts.length;
    }
    if (total == null) return escapeHtml(String(wrong));
    return escapeHtml(String(wrong) + '/' + String(total));
  }

  /** 用已有字段推断结束情况（不新增落库字段） */
  function formatRunEndStatusCell(r) {
    var metaAbandoned = !!(r.trainingMeta && r.trainingMeta.abandoned === true);
    var abandoned = r.abandoned === true || metaAbandoned;
    var comboOnly = r.comboOnly === true;
    var cleared = r.cleared === true;
    var label;
    var title;
    if (abandoned) {
      label = '中途放弃';
      title = 'abandoned=true';
    } else if (comboOnly) {
      label = '中途放弃（不计分）';
      title = 'comboOnly=true（生存/专项等旧放弃路径常无 abandoned）';
    } else if (cleared) {
      label = '正常结算·通关';
      title = 'cleared=true';
    } else {
      label = '正常结算';
      title = '正常结束（未标 abandoned / comboOnly）';
    }
    return (
      '<span class="jml-runs-end" title="' +
      escapeHtml(title) +
      '">' +
      escapeHtml(label) +
      '</span>'
    );
  }

  function runsModeOptionsHtml() {
    var filter = canonicalizeRunMode(state.runsModeFilter);
    var counts = state.runsModeCounts;
    var presentModes =
      counts && typeof counts === 'object'
        ? RUNS_MODE_FILTER_ORDER.filter(function (m) {
            return (Number(counts[m]) || 0) > 0;
          }).concat(
            Object.keys(counts).filter(function (m) {
              return RUNS_MODE_FILTER_ORDER.indexOf(m) < 0 && (Number(counts[m]) || 0) > 0;
            })
          )
        : listPresentRunModes(state.runs);
    if (filter && presentModes.indexOf(filter) < 0) {
      // 计数尚未回来时仍保留当前筛选项
      presentModes = presentModes.concat([filter]);
    }
    var allTotal = 0;
    if (counts && typeof counts === 'object') {
      Object.keys(counts).forEach(function (k) {
        allTotal += Number(counts[k]) || 0;
      });
    } else {
      allTotal = Number(state.runsTotal) || (state.runs && state.runs.length) || 0;
    }
    return (
      '<option value=""' +
      (!filter ? ' selected' : '') +
      '>全部（' +
      allTotal +
      '）</option>' +
      presentModes
        .map(function (m) {
          var n =
            counts && counts[m] != null
              ? Number(counts[m]) || 0
              : filterRunsByMode(state.runs, m).length;
          return (
            '<option value="' +
            escapeHtml(m) +
            '"' +
            (filter === m ? ' selected' : '') +
            '>' +
            escapeHtml(formatMode(m)) +
            '（' +
            n +
            '）</option>'
          );
        })
        .join('')
    );
  }

  function renderRunsTable() {
    var wrap = document.getElementById('jml-report-runs-body');
    if (!wrap) return;
    if (!state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    var runs = Array.isArray(state.runs) ? state.runs : [];
    var total = Number(state.runsTotal) || 0;
    var modeTh =
      '<th class="jml-runs-th-mode">' +
      '<select id="jml-runs-mode-filter" class="jml-runs-mode-filter" aria-label="按挑战类型筛选" title="按挑战类型筛选">' +
      runsModeOptionsHtml() +
      '</select></th>';
    var thead =
      '<thead><tr><th>日期时间</th>' +
      modeTh +
      '<th class="num">用时</th><th class="num">得分</th><th class="num" title="错误/作答题数">错误题数</th><th class="num">最高难度</th><th class="num">开局加权速</th><th class="num" title="仅答对几何均，剔除&gt;60s">本局均速</th><th>选关诊断</th><th title="由 abandoned / comboOnly / cleared 推断，无新字段">结束情况</th></tr></thead>';
    if (!runs.length && !state.runsLoadingMore) {
      wrap.innerHTML =
        '<div class="jml-report-table-wrap"><table class="jml-report-table jml-report-runs-table">' +
        thead +
        '<tbody><tr><td colspan="10" class="jml-report-empty-cell">' +
        (state.runsModeFilter ? '该类型暂无挑战记录' : '暂无挑战记录') +
        '</td></tr></tbody></table></div>';
      return;
    }
    var rows = runs
      .map(function (r) {
        var durationSec =
          r.durationSec != null && Number.isFinite(Number(r.durationSec))
            ? Number(r.durationSec)
            : r.survivalTimeSec != null && Number.isFinite(Number(r.survivalTimeSec))
              ? Number(r.survivalTimeSec)
              : NaN;
        var maxL = r.maxLevel != null ? Number(r.maxLevel) : -1;
        var maxDisplay = maxL >= 0 ? 'L' + (maxL + 1) : '-';
        return (
          '<tr>' +
          '<td class="jml-runs-col-time">' +
          escapeHtml(formatDateTime(r.ts)) +
          '</td>' +
          '<td class="jml-runs-col-mode">' +
          escapeHtml(formatMode(r.mode)) +
          '</td>' +
          '<td class="num jml-runs-col-dur">' +
          escapeHtml(formatDuration(durationSec)) +
          '</td>' +
          '<td class="num jml-runs-col-score">' +
          escapeHtml(String(r.score != null ? r.score : 0)) +
          '</td>' +
          '<td class="num jml-runs-col-wrong" title="错误题数 / 本局作答题数（attempts）">' +
          formatRunWrongTotalCell(r) +
          '</td>' +
          '<td class="num jml-runs-col-level">' +
          escapeHtml(maxDisplay) +
          '</td>' +
          '<td class="num jml-runs-col-heat-spd" title="开局时该关热图加权均时">' +
          formatTrainingRunHeatSpeedCell(r) +
          '</td>' +
          '<td class="num jml-runs-col-run-spd" title="本局几何均时（仅答对，≤60s）">' +
          formatTrainingRunAvgSpeedCell(r) +
          '</td>' +
          '<td class="jml-runs-col-pick">' +
          formatTrainingRunPickCell(r) +
          '</td>' +
          '<td class="jml-runs-col-end">' +
          formatRunEndStatusCell(r) +
          '</td>' +
          '</tr>'
        );
      })
      .join('');
    var footer =
      '<div class="jml-runs-page-bar">' +
      '<span class="jml-runs-page-count">已加载 ' +
      runs.length +
      (total > 0 ? ' / ' + total : '') +
      ' 条</span>' +
      (state.runsHasMore
        ? '<button type="button" class="jml-btn" id="jml-runs-load-more"' +
          (state.runsLoadingMore ? ' disabled' : '') +
          '>' +
          (state.runsLoadingMore ? '加载中…' : '加载更多') +
          '</button>'
        : total > 0
          ? '<span class="jml-runs-page-done">已全部加载</span>'
          : '') +
      '</div>';

    wrap.innerHTML =
      '<div class="jml-report-table-wrap"><table class="jml-report-table jml-report-runs-table">' +
      thead +
      '<tbody>' +
      rows +
      '</tbody></table></div>' +
      footer;
  }

  function renderWrongBook() {
    var wrap = document.getElementById('jml-report-wrong-body');
    if (!wrap) return;
    if (!state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    var user = state.userDetail || {};
    var wrongs = Array.isArray(user.wrongAnswers) ? user.wrongAnswers.slice() : [];
    if (!wrongs.length) {
      wrap.innerHTML = '<div class="jml-report-empty">暂无错题</div>';
      return;
    }
    wrongs.sort(function (a, b) {
      return (b.ts || 0) - (a.ts || 0);
    });
    wrap.innerHTML =
      '<div class="jml-report-summary">当前错题库存 ' +
      escapeHtml(String(wrongs.length)) +
      ' 条（最多 30；含学员端已清空的历史' +
      (user.wrongAnswersClearedBeforeTs
        ? '；清空游标 ts=' + escapeHtml(String(user.wrongAnswersClearedBeforeTs))
        : '') +
      '）</div>' +
      '<ul class="jml-wrong-list">' +
      wrongs
        .slice(0, 100)
        .map(function (w) {
          // 兼容小程序/H5 不同历史字段：question/q/text，userAnswer/wrongAnswer/studentAnswer
          var expr = w.question || w.q || w.text || '';
          var wrongAns = w.userAnswer != null
            ? w.userAnswer
            : (w.wrongAnswer != null
              ? w.wrongAnswer
              : (w.studentAnswer != null ? w.studentAnswer : ''));
          var rightAns = w.correctAnswer != null ? w.correctAnswer : (w.answer != null ? w.answer : '');
          if (!expr && rightAns !== '') {
            expr = '（旧记录缺少题干）';
          }
          var wrongAnsText = wrongAns === '' ? '（空）' : String(wrongAns);
          var rightAnsText = rightAns === '' ? '（空）' : String(rightAns);
          var meta = formatDateTime(w.ts);
          var levelMeta = formatWrongAnswerMeta(w);
          if (levelMeta) meta += ' · ' + levelMeta;
          return (
            '<li class="jml-wrong-item">' +
            '<div class="expr">' +
            escapeHtml(expr) +
            '</div>' +
            '<div>错误：<span style="color:#c62828;font-weight:600;">' +
            escapeHtml(wrongAnsText) +
            '</span>；正确：<span style="color:#2e7d32;font-weight:600;">' +
            escapeHtml(rightAnsText) +
            '</span></div>' +
            '<div class="meta">' +
            escapeHtml(meta) +
            '</div>' +
            '</li>'
          );
        })
        .join('') +
      '</ul>';
  }

  function renderExpandWrongBook() {
    var wrap = document.getElementById('jml-report-expand-wrong-body');
    if (!wrap) return;
    if (!state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    var user = state.userDetail || {};
    var wrongs = Array.isArray(user.expandBracketsWrongAnswers) ? user.expandBracketsWrongAnswers.slice() : [];
    if (!wrongs.length) {
      wrap.innerHTML = '<div class="jml-report-empty">暂无拆括号错题</div>';
      return;
    }
    wrongs.sort(function (a, b) {
      return (b.ts || 0) - (a.ts || 0);
    });
    wrap.innerHTML =
      '<div class="jml-report-summary">拆括号错题本共 ' +
      escapeHtml(String(wrongs.length)) +
      ' 条（每人最多保留 20 条，新错题顶替最旧）</' + 'div>' +
      '<ul class="jml-wrong-list">' +
      wrongs
        .slice(0, 20)
        .map(function (w) {
          var prompt = w.prompt || w.question || w.text || '';
          var studentAns = w.studentAnswer != null ? String(w.studentAnswer) : '';
          var rightAns = w.correctAnswer != null ? String(w.correctAnswer) : '';
          var meta =
            formatDateTime(w.ts) +
            (w.levelIndex != null && Number.isFinite(Number(w.levelIndex))
              ? ' · L' + (Number(w.levelIndex) + 1)
              : '');
    return (
            '<li class="jml-wrong-item">' +
            '<div class="expr">' +
            escapeHtml(prompt || '（无题干）') +
            '</div>' +
            '<' + 'div' + '>学员选项：<span style="color:#c62828;font-weight:600;">' +
            escapeHtml(studentAns || '（空）') +
            '</span></div>' +
            '<div>正确选项：<span style="color:#2e7d32;font-weight:600;">' +
            escapeHtml(rightAns || '（空）') +
            '</span></div>' +
            '<div class="meta">' +
            escapeHtml(meta) +
            '</div>' +
            '</li>'
          );
        })
        .join('') +
      '</ul>';
  }

  function heatmapCellInlineStyle(c) {
    if (c && typeof c.cellStyle === 'string' && c.cellStyle) return c.cellStyle;
    var HM = window.JmlStatsHeatmap;
    if (HM && typeof HM.heatmapCellInlineStyle === 'function') {
      return HM.heatmapCellInlineStyle(c) || '';
    }
    return '';
  }

  function heatCellsForDisplay(heat, categoryId) {
    var HM = window.JmlStatsHeatmap;
    if (HM && typeof HM.heatCellsForDisplay === 'function') {
      return HM.heatCellsForDisplay(heat, categoryId, { forceY0: true });
    }
    var cells = heat && Array.isArray(heat.cells) ? heat.cells.slice() : [];
    if (categoryId === 'factorsMultiples' && heat && heat.y0) {
      return [heat.y0].concat(cells);
    }
    return cells;
  }

  function buildHeatmapCellsHtmlForCategory(heat, categoryId, levelPrefix) {
    if (!heat) return '';
    var cells = heatCellsForDisplay(heat, categoryId);
    if (!cells.length && !(heat.y0 && categoryId === 'factorsMultiples')) return '';
    var lblAcc = rt('stats.heat.accuracy');
    var lblTime = rt('stats.heat.avgTimeCorrect');
    var lblW = rt('stats.heat.weighted');
    var prefix = levelPrefix || 'L';
    var chartCat = state.chartCategoryId;
    return cells
      .map(function (c) {
        var label =
          c && c.labelOverride
            ? String(c.labelOverride)
            : prefix + (c.levelIndex + 1);
        var cls = 'jml-heatmap-cell' + (c.active ? '' : ' inactive');
        var st = heatmapCellInlineStyle(c);
        var timeT =
          c.timePct != null
            ? rtf('stats.heat.speedPct', { pct: Math.round(c.timePct) })
            : c.active
              ? rt('stats.heat.speedPctDash')
              : '—';
        var nEffT =
          c.nEff != null && c.active ? rtf('stats.heat.nEff', { n: c.nEff }) : '';
        var ageT =
          c.active && c.ageDaysMin != null && c.ageDaysMax != null
            ? rtf('stats.heat.ageDays', { min: c.ageDaysMin, max: c.ageDaysMax })
            : '';
        var selCls =
          categoryId === chartCat && c.levelIndex === state.statsLevelIndex
            ? ' jml-heatmap-cell-selected'
            : '';
        var title = rtf('stats.heat.cellTitle', {
          label: label,
          p: c.pText != null ? String(c.pText) : '-',
          avg: c.avgSecText != null ? String(c.avgSecText) : '-',
        });
        var nMeta =
          c && c.sampleUnit === 'runs'
            ? (getReportLang() === 'en' ? 'Window runs n=' : '窗口局数 n=') +
              (c.n != null && Number.isFinite(c.n) ? c.n : 0)
            : (getReportLang() === 'en' ? 'Window n=' : '窗口題數 n=') +
              (c.n != null && Number.isFinite(c.n) ? c.n : 0);
        return (
          '<div class="' +
          cls +
          selCls +
          '"' +
          ' data-category-id="' +
          escapeHtml(categoryId) +
          '"' +
          ' data-level-index="' +
          c.levelIndex +
          '"' +
          (c.isPrimeY0 ? ' data-prime-y0="1"' : '') +
          ' role="button" tabindex="0"' +
          (st ? ' style="' + st + '"' : '') +
          ' title="' +
          escapeHtml(title) +
          '">' +
          '<div class="jml-heatmap-cell-label">' +
          escapeHtml(label) +
          '</div>' +
          '<div class="jml-heatmap-cell-metric"><span class="jml-heatmap-metric-label">' +
          escapeHtml(lblAcc) +
          '</span> ' +
          escapeHtml(c.pText != null ? String(c.pText) : '-') +
          ' <span class="jml-heatmap-cell-sub">' +
          escapeHtml(lblW) +
          '</span></div>' +
          '<div class="jml-heatmap-cell-metric"><span class="jml-heatmap-metric-label">' +
          escapeHtml(lblTime) +
          '</span> ' +
          escapeHtml(c.avgSecText != null ? c.avgSecText : '-') +
          ' <span class="jml-heatmap-cell-sub">' +
          escapeHtml(lblW) +
          '</span></div>' +
          '<div class="jml-heatmap-cell-meta">' +
          escapeHtml(nMeta) +
          '</div>' +
          '<div class="jml-heatmap-cell-meta">' +
          escapeHtml(timeT) +
          '</div>' +
          (nEffT ? '<div class="jml-heatmap-cell-meta">' + escapeHtml(nEffT) + '</div>' : '') +
          (ageT ? '<div class="jml-heatmap-cell-meta">' + escapeHtml(ageT) + '</div>' : '') +
          '</div>'
        );
      })
      .join('');
  }

  function applyServerHeatmapPayload(payload) {
    state.heatByCategory = {};
    state.heatmapFromServer = false;
    if (!payload || !payload.ok || !payload.byCategory) return false;
    Object.keys(payload.byCategory).forEach(function (id) {
      var block = payload.byCategory[id];
      if (block && block.heat) state.heatByCategory[id] = block.heat;
    });
    state.heatmapFromServer = Object.keys(state.heatByCategory).length > 0;
    state.heat = state.heatByCategory[state.chartCategoryId] || null;
    if (state.heatmapFromServer) {
      state.loadedStatsCohortBuiltAt = Number(state.cohortGenerationMs) || 0;
    }
    return state.heatmapFromServer;
  }

  function fetchServerHeatmapForSelectedUser() {
    if (!state.selectedUsername) return Promise.resolve(false);
    return apiFetch(
      '/api/admin/user/' + encodeURIComponent(state.selectedUsername) + '/heatmap'
    ).then(function (payload) {
      return applyServerHeatmapPayload(payload);
    });
  }

  function formatArithmeticNextBadgeHtml() {
    var sp = state.serverTrainingPick;
    if (sp && sp.ok !== false && sp.levelIndex != null && Number.isFinite(Number(sp.levelIndex))) {
      var recK = Math.min(19, Math.max(0, Math.floor(Number(sp.levelIndex))));
      var isBrush = !!(sp.brushMode || sp.dayMode === 'heat' || sp.mode === 'brush');
      var modeLabel = isBrush ? rt('stats.heat.mode.brush') : rt('stats.heat.mode.daily');
      return formatCategoryNextBadgeHtml('L' + (recK + 1), modeLabel, rt('stats.heat.legend.recommend'));
    }
    return formatCategoryNextPendingHtml('见「训练选关 Debug」');
  }

  function formatCategoryNextBadgeHtml(levelLabel, modeLabel, title) {
    return (
      '<span class="jml-heat-cat-next" title="' +
      escapeHtml(title || '') +
      '">' +
      escapeHtml(
        rtf('stats.heat.catNext', {
          label: levelLabel,
          mode: modeLabel,
        })
      ) +
      '</span>'
    );
  }

  function formatCategoryNextPendingHtml(title) {
    return (
      '<span class="jml-heat-cat-next jml-heat-cat-next-muted" title="' +
      escapeHtml(title || '') +
      '">' +
      escapeHtml(rt('stats.heat.catNextPending')) +
      '</span>'
    );
  }

  function formatSpecialCategoryNextBadgeHtml(categoryId, levelPrefix) {
    var map = state.serverCategoryNext;
    var pick = map && map[categoryId] ? map[categoryId] : null;
    if (!pick || pick.ok === false) {
      return formatCategoryNextPendingHtml(rt('stats.heat.catNextSpecialHint'));
    }
    if (pick.levelIndex == null || !Number.isFinite(Number(pick.levelIndex))) {
      return formatCategoryNextPendingHtml(String(pick.reason || ''));
    }
    var prefix = levelPrefix || 'L';
    var n = Math.max(0, Math.floor(Number(pick.levelIndex))) + 1;
    var isBrush = pick.mode === 'brush' || pick.cleared === true;
    var modeLabel = isBrush ? rt('stats.heat.mode.brush') : rt('stats.heat.mode.frontier');
    var title = isBrush
      ? rt('stats.heat.legend.recommendCleared')
      : rt('stats.heat.legend.recommendFrontier');
    return formatCategoryNextBadgeHtml(prefix + n, modeLabel, title);
  }

  function formatHeatCategoryNextBadgeHtml(cat) {
    if (!cat || !cat.id) return '';
    if (cat.id === 'arithmetic') return formatArithmeticNextBadgeHtml();
    if (
      cat.id === 'decimal' ||
      cat.id === 'perfectSquare' ||
      cat.id === 'divisibility' ||
      cat.id === 'factorsMultiples' ||
      cat.id === 'expandBrackets'
    ) {
      return formatSpecialCategoryNextBadgeHtml(cat.id, cat.levelPrefix || 'L');
    }
    return '';
  }

  function buildStatsHelpDetailsHtml() {
    var anyLegendHeat = null;
    var cats =
      window.JmlStatsHeatmap && window.JmlStatsHeatmap.getHeatmapCategories
        ? window.JmlStatsHeatmap.getHeatmapCategories()
        : [];
    cats.forEach(function (cat) {
      var heat = state.heatByCategory && state.heatByCategory[cat.id];
      if (heat && !anyLegendHeat) anyLegendHeat = heat;
    });
    var heat = anyLegendHeat || {
      personalWindowAttempts: 200,
      personalHalfLifeDays: 14,
      minAttempts: 10,
    };
    var chartCohort =
      (state.cohortByCategory && state.cohortByCategory[state.chartCategoryId]) || state.cohort;
    var capMs =
      chartCohort && Number(chartCohort.timeSpentMsCap) ? Number(chartCohort.timeSpentMsCap) : 60 * 1000;
    var capStr = capMs >= 60000 ? Math.round(capMs / 60000) + 'm' : Math.round(capMs / 1000) + 's';
    var capNote =
      chartCohort && chartCohort.timeSpentMsCapNote
        ? chartCohort.timeSpentMsCapNote
        : rtf('stats.heat.capNote', { cap: capStr });
    var legendBody = rtf('stats.heat.legend.body', {
      window: heat.personalWindowAttempts || 200,
      halfLife: heat.personalHalfLifeDays || 14,
      minAttempts: heat.minAttempts,
    });

    var body =
      '<p class="jml-stats-help-p">' +
      escapeHtml(rt('stats.report.intro')) +
      '</p>' +
      '<p class="jml-stats-help-p">' +
      '<strong>' +
      escapeHtml(rt('stats.heat.legend.title')) +
      '</strong>' +
      escapeHtml(legendBody) +
      '</p>' +
      '<p class="jml-stats-help-p">' +
      '<strong>' +
      escapeHtml(rt('stats.heat.legend.speedCap')) +
      '</strong>' +
      escapeHtml(capNote) +
      '</p>';

    if (chartCohort && chartCohort.builtAt) {
      body +=
        '<p class="jml-stats-help-p">' +
        '<strong>' +
        escapeHtml(rt('stats.heat.legend.cohortSnap')) +
        '</strong>' +
        escapeHtml(
          rtf('stats.heat.legend.cohortBuilt', {
            built: formatDateTime(chartCohort.builtAt),
            expires: formatDateTime(chartCohort.expiresAt),
          })
        ) +
        (chartCohort.servedFromCache
          ? ' ' + escapeHtml(rt('stats.heat.legend.cohortCache'))
          : ' ' + escapeHtml(rt('stats.heat.legend.cohortRebuilt'))) +
        '</p>';
    }

    var summaryMeta = '';
    if (chartCohort && chartCohort.builtAt) {
      summaryMeta =
        '<span class="jml-stats-help-meta">' +
        escapeHtml(
          rtf('stats.report.helpCohortBuilt', {
            built: formatDateTime(chartCohort.builtAt),
          })
        ) +
        '</span>';
    }

    return (
      '<details class="jml-stats-help">' +
      '<summary>' +
      '<span class="jml-stats-help-summary-main">' +
      escapeHtml(rt('stats.report.helpSummary')) +
      '</span>' +
      summaryMeta +
      '</summary>' +
      '<div class="jml-stats-help-body">' +
      body +
      '</div></details>'
    );
  }

  function buildHeatmapSectionHtml() {
    var HM = window.JmlStatsHeatmap;
    if (!HM || !HM.getHeatmapCategories) {
      return '<p class="jml-stats-cohort-warn">' + escapeHtml(rt('stats.heat.scriptMissing')) + '</p>';
    }
    if (!state.heatmapFromServer || !Object.keys(state.heatByCategory || {}).length) {
      return (
        '<p class="jml-stats-cohort-warn">热图格子由服务器计算；正在等待拉取或拉取失败。请刷新学员数据。</p>'
      );
    }

    var cats = HM.getHeatmapCategories();
    var anyLegendHeat = null;
    cats.forEach(function (cat) {
      var heat = state.heatByCategory[cat.id];
      if (heat && !anyLegendHeat) anyLegendHeat = heat;
    });
    state.heat = state.heatByCategory[state.chartCategoryId] || anyLegendHeat;

    var cohortWarn = '';
    if (state.cohortError) {
      cohortWarn =
        '<div class="jml-stats-cohort-warn"><strong>' +
        escapeHtml(rt('stats.heat.cohortWarn')) +
        '</strong> ' +
        escapeHtml(state.cohortError) +
        ' ' +
        escapeHtml(rt('stats.heat.cohortWarnTail')) +
        '</div>';
    }

    var catsHtml = cats
      .map(function (cat) {
        var cHeat = state.heatByCategory[cat.id];
        var open = state.expandedCategoryId === cat.id;
        var label = rt(cat.labelKey);
        if (!label || label === cat.labelKey) label = cat.labelFallback || cat.id;
        var nextBadge = formatHeatCategoryNextBadgeHtml(cat);
        return (
          '<div class="jml-heat-cat' +
          (open ? ' open' : '') +
          '" data-category-id="' +
          escapeHtml(cat.id) +
          '">' +
          '<button type="button" class="jml-heat-cat-toggle" data-category-id="' +
          escapeHtml(cat.id) +
          '" aria-expanded="' +
          (open ? 'true' : 'false') +
          '">' +
          '<span class="jml-heat-cat-title-row">' +
          '<span class="jml-heat-cat-name">' +
          escapeHtml(label) +
          '</span>' +
          nextBadge +
          '</span>' +
          '<span class="jml-heat-cat-chevron" aria-hidden="true">▶</span>' +
          '</button>' +
          '<div class="jml-heat-cat-body">' +
          '<div class="jml-heatmap-grid">' +
          buildHeatmapCellsHtmlForCategory(cHeat, cat.id, cat.levelPrefix) +
          '</div></div></div>'
        );
      })
      .join('');

    var debugPayload = {
      cohortByCategory: state.cohortByCategory,
      heatmapByCategory: state.heatByCategory,
      chartCategoryId: state.chartCategoryId,
      expandedCategoryId: state.expandedCategoryId,
      runsCount: state.runs.length,
    };
    var debugJson = '';
    try {
      debugJson = JSON.stringify(debugPayload, null, 2);
    } catch (e) {
      debugJson = String(e);
    }
    var debugBlock =
      '<details class="jml-stats-debug">' +
      '<summary>' +
      escapeHtml(rt('stats.report.debugSummary')) +
      '</summary>' +
      '<pre>' +
      escapeHtml(debugJson) +
      '</pre>' +
      '</details>';

    return (
      cohortWarn +
      '<div class="jml-heatmap-section">' +
      '<div class="jml-heatmap-categories" id="jml-heatmap-categories">' +
      catsHtml +
      '</div>' +
      debugBlock +
      '</div>'
    );
  }

  function anyStatsCategoryHasData() {
    var cats = Object.keys(state.aggByCategory || {});
    for (var i = 0; i < cats.length; i += 1) {
      var a = state.aggByCategory[cats[i]];
      if (a && a.hasAny) return true;
    }
    return !!(state.agg && state.agg.hasAny);
  }

  function fetchPracticeAdviceForSelectedUser(mode) {
    var u = state.selectedUsername;
    if (!u) return Promise.resolve();
    state.practiceAdviceLoading = true;
    state.practiceAdviceError = '';
    var histQ =
      '?historyLimit=' +
      encodeURIComponent(String(state.historyPageSize || 50)) +
      '&historyOffset=0';
    var path = '/api/admin/user/' + encodeURIComponent(u) + '/practice-plan' + histQ;
    var req;
    if (mode === true || mode === 'reset') {
      req = apiFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetIncomplete: true }),
      });
    } else if (mode === 'refresh') {
      req = apiFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    } else {
      req = apiFetch(path);
    }
    return req
      .then(function (data) {
        if (state.selectedUsername !== u) return;
        state.practiceAdviceLoading = false;
        if (data && data.ok) {
          applyPracticeAdvicePayload(data, { appendHistory: false });
          syncOverviewClearEstimateFromAdvice(u, data);
        } else {
          state.practiceAdvice = null;
          state.practiceAdviceError = (data && data.error) || '任务单加载失败';
          state.historyTotal = 0;
          state.historyHasMore = false;
        }
        // 选关诊断列可能依赖任务单；仅在挑战记录 Tab 时重画，避免整页卡顿
        if (activeTabId() === 'runs') renderRunsTable();
        if (activeTabId() === 'task-history') renderTaskHistoryPanel();
        renderTaskHistoryPanel();
        if (activeTabId() === 'stats') renderStatsPanel();
      })
      .catch(function (e) {
        if (state.selectedUsername !== u) return;
        state.practiceAdviceLoading = false;
        state.practiceAdvice = null;
        state.practiceAdviceError = (e && e.message) || '任务单加载失败';
        if (activeTabId() === 'runs') renderRunsTable();
        renderTaskHistoryPanel();
        if (activeTabId() === 'stats') renderStatsPanel();
      });
  }

  function buildPracticeAdviceBannerHtml() {
    if (state.practiceAdviceLoading && !state.practiceAdvice) {
      return (
        '<section class="jml-advice-banner jml-advice-banner--muted">' +
        '<h3 class="jml-advice-title">助手练习建议</h3>' +
        '<p>任务单加载中…</p></section>'
      );
    }
    if (state.practiceAdviceError && !state.practiceAdvice) {
      return (
        '<section class="jml-advice-banner jml-advice-banner--muted">' +
        '<h3 class="jml-advice-title">助手练习建议</h3>' +
        '<p>' +
        escapeHtml(state.practiceAdviceError) +
        '</p></section>'
      );
    }
    var advice = state.practiceAdvice;
    if (!advice) {
      return (
        '<section class="jml-advice-banner jml-advice-banner--muted">' +
        '<h3 class="jml-advice-title">助手练习建议</h3>' +
        '<p>等待任务单…</p></section>'
      );
    }
    var p = advice.primary || {};
    var reasons = (advice.reasons || [])
      .map(function (r) {
        return (
          '<li><code>' +
          escapeHtml(r.ruleId || '') +
          '</code> ' +
          escapeHtml(r.evidence || '') +
          (r.note ? '<span class="jml-advice-note"> · ' + escapeHtml(r.note) + '</span>' : '') +
          '</li>'
        );
      })
      .join('');
    var todayKey = advice.todayKey || '';
    var openSteps = (advice.queue || []).filter(function (s) {
      if (!s) return false;
      if (s.status === 'active' || s.status === 'pending') return true;
      if ((s.status === 'success' || s.status === 'fail') && todayKey && s.chinaDay === todayKey) {
        return true;
      }
      return false;
    });
    var doneSteps = (advice.queue || [])
      .filter(function (s) {
        if (!s || (s.status !== 'success' && s.status !== 'fail')) return false;
        if (todayKey && s.chinaDay === todayKey) return false;
        return true;
      })
      .reverse();
    function adviceTileHtml(step, empty) {
      if (empty) {
        return '<div class="jml-advice-tile jml-advice-tile--empty"></div>';
      }
      var st = step.status || 'pending';
      var lab = formatDailyTaskKindLabel(step) || step.tileLabel || step.levelLabel || '';
      var goal = formatDailyTaskGoalText(step) || step.tileGoal || '';
      var prog = step.tileProgress || '';
      var why = step.tileWhy || step.detail || '';
      return (
        '<div class="jml-advice-tile jml-advice-tile--' +
        escapeHtml(st) +
        '"' +
        (why ? ' title="' + escapeHtml(why) + '"' : '') +
        '>' +
        '<span class="jml-advice-tile-lab">' +
        escapeHtml(lab) +
        '</span>' +
        (goal ? '<span class="jml-advice-tile-goal">' + escapeHtml(goal) + '</span>' : '') +
        (prog ? '<span class="jml-advice-tile-prog">' + escapeHtml(prog) + '</span>' : '') +
        '</div>'
      );
    }
    function adviceTileRow(items) {
      var html = '';
      var i;
      for (i = 0; i < 5; i += 1) {
        html += items[i] ? adviceTileHtml(items[i], false) : adviceTileHtml(null, true);
      }
      return '<div class="jml-advice-tile-row">' + html + '</div>';
    }
    var queueHtml =
      '<p class="jml-advice-subh">今日任务（含留牌）</p>' +
      adviceTileRow(openSteps) +
      '<p class="jml-advice-subh">冷却归档</p>' +
      adviceTileRow(doneSteps);
    var profileLine = advice.profile
      ? '<p class="jml-advice-profile">' +
        escapeHtml(advice.profile.label || '') +
        ' · 底板 ' +
        escapeHtml(advice.profile.floorLabel || '') +
        (advice.plan && advice.plan.issuedAt
          ? ' · 开单 ' + escapeHtml(formatDateTime(advice.plan.issuedAt))
          : '') +
        '</p>'
      : '';
    var clearLine =
      advice.clearEstimate && advice.clearEstimate.copy
        ? '<p class="jml-advice-clear">' + escapeHtml(advice.clearEstimate.copy) + '</p>'
        : '';
    var dont =
      advice.dontOpenLabel
        ? '<p class="jml-advice-dont">不要开：' + escapeHtml(advice.dontOpenLabel) + '</p>'
        : advice.dontOpen && advice.dontOpen.length
          ? '<p class="jml-advice-dont">不要开：' + escapeHtml(advice.dontOpen.join('、')) + '</p>'
          : '';
    var unresolved = (advice.unresolved || [])
      .map(function (u) {
        return '<li>' + escapeHtml(u) + '</li>';
      })
      .join('');
    var events = (advice.planEvents || [])
      .slice()
      .reverse()
      .slice(0, 12)
      .map(function (ev) {
        return (
          '<li>' +
          escapeHtml(formatDateTime(ev.ts)) +
          ' · ' +
          escapeHtml(ev.type || '') +
          ' · ' +
          escapeHtml(ev.text || '') +
          '</li>'
        );
      })
      .join('');
    function formatAdviceGrade(val) {
      if (val === 0) return '学前';
      if (val === 13) return '成人';
      if (val != null && val !== '') return val + '年级';
      return '未填';
    }
    var realGradeVal = advice.realGrade != null ? advice.realGrade : advice.grade;
    var abilityGradeVal =
      advice.abilityGrade != null ? advice.abilityGrade : advice.grade;
    var gradeText = formatAdviceGrade(realGradeVal);
    var abilityText = formatAdviceGrade(abilityGradeVal);

    return (
      '<section class="jml-advice-banner">' +
      '<div class="jml-advice-head">' +
      '<h3 class="jml-advice-title">助手练习建议</h3>' +
      '<span class="jml-advice-ver">' +
      escapeHtml(advice.ruleVersion || '') +
      ' · 真实 ' +
      escapeHtml(gradeText) +
      ' · 能力 ' +
      escapeHtml(abilityText) +
      ' · 未达可再试 · 1～5 都能跟局 / 碰巧完成</span>' +
      '<button type="button" class="jml-btn jml-advice-refresh" id="jml-advice-refresh" title="先清积压；若今日尚未开单则按最新情况整单重开（一天一次）">刷新</button>' +
      '<button type="button" class="jml-btn jml-advice-reset" id="jml-advice-reset" title="立刻重算未完成（改规则后纠偏用），冷却窗保留">重新开单</button>' +
      '</div>' +
      '<p class="jml-advice-primary">' +
      escapeHtml(p.title || '') +
      '</p>' +
      profileLine +
      clearLine +
      queueHtml +
      '<p class="jml-advice-copy">' +
      escapeHtml(p.parentCopy || '') +
      '</p>' +
      dont +
      '<details class="jml-advice-details"><summary>详细原因（对照用）</summary>' +
      '<ul class="jml-advice-reasons">' +
      reasons +
      '</ul>' +
      (events ? '<p class="jml-advice-subh">任务单事件</p><ul>' + events + '</ul>' : '') +
      '<p class="jml-advice-subh">暂定、待主管判断矛盾再调</p><ul>' +
      unresolved +
      '</ul>' +
      '</details>' +
      '</section>'
    );
  }

  function renderStatsPanel() {
    var wrap = document.getElementById('jml-report-stats-body');
    if (!wrap) return;
    if (!state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">请先选择学员</div>';
      return;
    }
    if (state.loadedStudentUsername !== state.selectedUsername) {
      wrap.innerHTML = '<div class="jml-report-empty">学员数据加载中…</div>';
      return;
    }
    ensureStudentStatsBuilt();
    if (!anyStatsCategoryHasData()) {
      wrap.innerHTML =
        '<div class="jml-report-empty">暂无热图相关 attempts（四则 / 平方数 / 整除 / 因数倍数 / 小数）</div>';
      return;
    }

    var heatmapBlock = buildHeatmapSectionHtml();
    var helpBlock = buildStatsHelpDetailsHtml();
    var adviceBlock = buildPracticeAdviceBannerHtml();

    wrap.innerHTML =
      adviceBlock +
      helpBlock +
      '<div class="jml-stats-layout">' +
      '<div class="jml-stats-col-heat">' +
      heatmapBlock +
      '</div>' +
      '<div class="jml-stats-col-charts">' +
      '<h3 class="jml-report-h3" id="jml-stats-chart-heading"></h3>' +
      '<div class="jml-stats-chart-wrap"><canvas id="jml-stats-canvas"></canvas></div>' +
      '<h3 class="jml-report-h3" id="jml-cohort-box-heading"></h3>' +
      '<div class="jml-stats-chart-wrap jml-cohort-chart-wrap"><canvas id="jml-cohort-box-canvas"></canvas></div>' +
      '<h3 class="jml-report-h3" id="jml-cohort-hist-heading"></h3>' +
      '<div class="jml-stats-chart-wrap jml-cohort-chart-wrap"><canvas id="jml-cohort-hist-canvas"></canvas></div>' +
      '</div>' +
      '</div>';

    updateStatsChartHeadings();
    redrawAllStatsCharts();
  }

  function getHeatCellForLevel(levelIndex) {
    var heat =
      (state.heatByCategory && state.heatByCategory[state.chartCategoryId]) || state.heat;
    if (!heat) return null;
    if (levelIndex === -1 && heat.y0) return heat.y0;
    if (!Array.isArray(heat.cells)) return null;
    for (var i = 0; i < heat.cells.length; i += 1) {
      if (heat.cells[i].levelIndex === levelIndex) return heat.cells[i];
    }
    return null;
  }

  function getCohortRowForLevel(levelIndex) {
    var cohort =
      levelIndex === -1
        ? (state.cohortByCategory && state.cohortByCategory.primeComposite) || null
        : (state.cohortByCategory && state.cohortByCategory[state.chartCategoryId]) || state.cohort;
    if (!cohort || !Array.isArray(cohort.levels)) return null;
    if (levelIndex === -1) return cohort.levels[0] || null;
    for (var i = 0; i < cohort.levels.length; i += 1) {
      if (cohort.levels[i].levelIndex === levelIndex) return cohort.levels[i];
    }
    return cohort.levels[levelIndex] || null;
  }

  function reportChartLevelName() {
    var HM = window.JmlStatsHeatmap;
    var cat = HM && HM.getHeatmapCategory ? HM.getHeatmapCategory(state.chartCategoryId) : null;
    var li = state.statsLevelIndex;
    var catId = cat && cat.id ? cat.id : state.chartCategoryId;
    var prefix = (cat && cat.levelPrefix) || 'L';
    if (li === -1 || (catId === 'factorsMultiples' && li === -1)) {
      return getReportLang() === 'en' ? 'Y0 Prime' : 'Y0 质数合数';
    }
    if (catId === 'decimal') {
      return DECIMAL_LEVEL_NAMES[li] || 'D' + (li + 1);
    }
    if (catId === 'perfectSquare') {
      return PERFECT_SQUARE_LEVEL_NAMES[li] || prefix + (li + 1);
    }
    if (catId === 'divisibility') {
      return DIVISIBILITY_LEVEL_NAMES[li] || 'Z' + (li + 1);
    }
    if (catId === 'factorsMultiples') {
      return FACTORS_MULTIPLES_LEVEL_NAMES[li] || 'Y' + (li + 1);
    }
    if (catId === 'expandBrackets') {
      return EXPAND_BRACKETS_LEVEL_NAMES[li] || prefix + (li + 1);
    }
    return LEVEL_NAMES[li] || prefix + (li + 1);
  }

  function updateStatsChartHeadings() {
    var name = reportChartLevelName();
    var chartHeading = document.getElementById('jml-stats-chart-heading');
    if (chartHeading) {
      chartHeading.textContent = rtf('stats.report.chartHeading', { name: name });
    }
    var boxH = document.getElementById('jml-cohort-box-heading');
    if (boxH) {
      boxH.textContent = rtf('stats.report.boxHeading', { name: name });
    }
    var histH = document.getElementById('jml-cohort-hist-heading');
    if (histH) {
      histH.textContent = rtf('stats.report.histHeading', { name: name });
    }
  }

  function drawCohortDistributionCharts() {
    var Chart = window.JmlStatsChart;
    var HM = window.JmlStatsHeatmap;
    if (!Chart) return;
    var li = state.statsLevelIndex;
    var row = getCohortRowForLevel(li);
    var cell = getHeatCellForLevel(li);
    var lnQ = row && row.cohortLnTimeCorrect ? row.cohortLnTimeCorrect : null;
    var hist = row && row.cohortLnTimeHistogram ? row.cohortLnTimeHistogram : null;
    var studentSec = null;
    var studentPct = cell ? cell.timePct : null;
    if (cell && cell.meanLnCorrect != null && Number.isFinite(cell.meanLnCorrect)) {
      studentSec = Chart.lnToSec ? Chart.lnToSec(cell.meanLnCorrect) : Math.exp(cell.meanLnCorrect) / 1000;
    }
    if (
      studentPct == null &&
      HM &&
      typeof HM.percentileFromQuantileSummary === 'function' &&
      cell &&
      cell.meanLnCorrect != null &&
      lnQ
    ) {
      studentPct = HM.percentileFromQuantileSummary(cell.meanLnCorrect, lnQ);
    }

    var boxCanvas = document.getElementById('jml-cohort-box-canvas');
    if (boxCanvas && Chart.drawCohortQuantileBoxChart) {
      var bctx = boxCanvas.getContext('2d');
      if (bctx) {
        var bw = boxCanvas.parentElement ? boxCanvas.parentElement.clientWidth : 600;
        var bh = boxCanvas.parentElement ? boxCanvas.parentElement.clientHeight : 200;
        var bdpr = window.devicePixelRatio || 1;
        boxCanvas.width = Math.max(10, Math.floor(bw * bdpr));
        boxCanvas.height = Math.max(10, Math.floor(bh * bdpr));
        boxCanvas.style.width = bw + 'px';
        boxCanvas.style.height = bh + 'px';
        bctx.setTransform(bdpr, 0, 0, bdpr, 0, 0);
        Chart.drawCohortQuantileBoxChart(bctx, bw, bh, {
          quantiles: lnQ,
          studentSec: studentSec,
          studentPct: studentPct,
          sampleN: lnQ ? lnQ.n : null,
          labels: getReportChartLabels(),
        });
      }
    }

    var histCanvas = document.getElementById('jml-cohort-hist-canvas');
    if (histCanvas && Chart.drawCohortHistogramChart) {
      var hctx = histCanvas.getContext('2d');
      if (hctx) {
        var hw = histCanvas.parentElement ? histCanvas.parentElement.clientWidth : 600;
        var hh = histCanvas.parentElement ? histCanvas.parentElement.clientHeight : 200;
        var hdpr = window.devicePixelRatio || 1;
        histCanvas.width = Math.max(10, Math.floor(hw * hdpr));
        histCanvas.height = Math.max(10, Math.floor(hh * hdpr));
        histCanvas.style.width = hw + 'px';
        histCanvas.style.height = hh + 'px';
        hctx.setTransform(hdpr, 0, 0, hdpr, 0, 0);
        Chart.drawCohortHistogramChart(hctx, hw, hh, {
          histogram: hist,
          quantiles: lnQ,
          studentSec: studentSec,
          studentPct: studentPct,
          labels: getReportChartLabels(),
        });
      }
    }
  }

  function drawStatsChart() {
    var canvas = document.getElementById('jml-stats-canvas');
    if (!canvas) return;
    var model = state.chartModel;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var cssW = canvas.parentElement ? canvas.parentElement.clientWidth : 600;
    var cssH = canvas.parentElement ? canvas.parentElement.clientHeight : 220;
    var dpr = window.devicePixelRatio || 1;
    var bufW = Math.max(10, Math.floor(cssW * dpr));
    var bufH = Math.max(10, Math.floor(cssH * dpr));
    canvas.width = bufW;
    canvas.height = bufH;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.style.display = 'block';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!model) {
      ctx.clearRect(0, 0, cssW, cssH);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, cssW, cssH);
      ctx.fillStyle = '#90a4ae';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rt('stats.chart.noSeries'), cssW / 2, cssH / 2);
      return;
    }
    var payload = {
      dates: model.dates,
      errorRates: model.series.map(function (x) { return x.errorRate; }),
      avgSecs: model.series.map(function (x) { return x.avgSec; }),
      yMaxErr: model.yMaxErr,
      yMaxSec: model.yMaxSec,
      labels: getReportChartLabels(),
    };
    if (window.JmlStatsChart && window.JmlStatsChart.drawStatsDualAxisChart) {
      window.JmlStatsChart.drawStatsDualAxisChart(ctx, cssW, cssH, payload);
    }
  }

  function bindEvents() {
    document.querySelectorAll('.jml-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-tab'));
      });
    });
    var reportLangBtn = document.getElementById('jml-report-lang-btn');
    if (reportLangBtn && !reportLangBtn.dataset.bound) {
      reportLangBtn.dataset.bound = '1';
      reportLangBtn.addEventListener('click', function () {
        toggleReportLang();
      });
    }
    var trainDebugBody = document.getElementById('jml-report-train-debug-body');
    if (trainDebugBody && !trainDebugBody.dataset.debugBound) {
      trainDebugBody.dataset.debugBound = '1';
      trainDebugBody.addEventListener('click', function (ev) {
        var t = ev.target;
        if (!t || !t.id) return;
        if (t.id === 'jml-train-debug-refresh') {
          void loadTrainDebug(true);
          return;
        }
        if (t.id === 'jml-train-debug-copy') {
          var text = state.trainDebugPayload
            ? JSON.stringify(state.trainDebugPayload, null, 2)
            : '';
          var status = document.getElementById('jml-train-debug-copy-status');
          function showOk() {
            if (!status) return;
            status.hidden = false;
            setTimeout(function () {
              status.hidden = true;
            }, 1600);
          }
          if (!text) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(showOk).catch(function () {
              window.prompt('复制以下 JSON', text);
            });
          } else {
            window.prompt('复制以下 JSON', text);
          }
        }
      });
    }
    var monthlyBody = document.getElementById('jml-report-monthly-body');
    if (monthlyBody && !monthlyBody.dataset.monthlyBound) {
      monthlyBody.dataset.monthlyBound = '1';
      monthlyBody.addEventListener('click', function (ev) {
        var openBtn =
          ev.target && ev.target.closest ? ev.target.closest('[data-monthly-open]') : null;
        if (openBtn && monthlyBody.contains(openBtn)) {
          openMonthlyReportView(openBtn.getAttribute('data-monthly-open') || '');
          return;
        }
        var snapBtn =
          ev.target && ev.target.closest ? ev.target.closest('[data-monthly-snap]') : null;
        if (snapBtn && monthlyBody.contains(snapBtn)) {
          void loadMonthlySnapshotDetail(snapBtn.getAttribute('data-monthly-snap') || '');
        }
      });
    }
    var monthlyClose = document.getElementById('jml-monthly-report-view-close');
    if (monthlyClose && !monthlyClose.dataset.bound) {
      monthlyClose.dataset.bound = '1';
      monthlyClose.addEventListener('click', closeMonthlyReportView);
    }
    var monthlyOverlay = document.getElementById('jml-monthly-report-view-overlay');
    if (monthlyOverlay && !monthlyOverlay.dataset.bound) {
      monthlyOverlay.dataset.bound = '1';
      monthlyOverlay.addEventListener('click', function (ev) {
        if (ev.target === monthlyOverlay) closeMonthlyReportView();
      });
    }
    var monthlyDownload = document.getElementById('jml-monthly-report-view-download');
    if (monthlyDownload && !monthlyDownload.dataset.bound) {
      monthlyDownload.dataset.bound = '1';
      monthlyDownload.addEventListener('click', function () {
        if (!state.monthlyView.dataUrl) return;
        var Fake = window.JmlMonthlyReportFake;
        var name =
          state.monthlyView.downloadFileName ||
          (Fake && typeof Fake.downloadFileName === 'function'
            ? Fake.downloadFileName(state.selectedUsername, state.monthlyView.monthKey)
            : 'monthly-report.png');
        function fallbackA() {
          var a = document.createElement('a');
          a.href = state.monthlyView.dataUrl;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        if (Fake && typeof Fake.saveOrSharePng === 'function') {
          Fake.saveOrSharePng(state.monthlyView.dataUrl, name)
            .then(function (result) {
              if (result && result.aborted) return;
              if (result && result.method === 'download' && result.ok) {
                if (result.fallback || result.mobileWithoutShare) {
                  window.alert('也可长按上方图片，选择存到相册');
                }
              }
            })
            .catch(function () {
              if (Fake.triggerPngDownload) Fake.triggerPngDownload(state.monthlyView.dataUrl, name);
              else fallbackA();
            });
          return;
        }
        if (Fake && typeof Fake.triggerPngDownload === 'function') {
          Fake.triggerPngDownload(state.monthlyView.dataUrl, name);
          return;
        }
        fallbackA();
      });
    }
    var monthlyRegen = document.getElementById('jml-monthly-report-view-regen');
    if (monthlyRegen && !monthlyRegen.dataset.bound) {
      monthlyRegen.dataset.bound = '1';
      monthlyRegen.addEventListener('click', function () {
        if (!state.monthlyView.canForce || !state.monthlyView.monthKey || state.monthlyView.busy) return;
        state.monthlyView.busy = true;
        ensureMonthlyReportForAdmin(state.monthlyView.monthKey, true)
          .then(function () {
            paintMonthlyReportView();
            return loadMonthlyReports();
          })
          .catch(function (e) {
            var status = document.getElementById('jml-monthly-report-view-status');
            if (status) status.textContent = (e && e.message) || '重新生成失败';
          })
          .then(function () {
            state.monthlyView.busy = false;
          });
      });
    }
    var runsBody = document.getElementById('jml-report-runs-body');
    if (runsBody && !runsBody.dataset.modeFilterBound) {
      runsBody.dataset.modeFilterBound = '1';
      runsBody.addEventListener('change', function (ev) {
        var t = ev.target;
        if (!t || t.id !== 'jml-runs-mode-filter') return;
        var next = canonicalizeRunMode(t.value || '');
        if (next === (state.runsModeFilter || '')) return;
        state.runsModeFilter = next;
        state.runs = [];
        state.runsTotal = 0;
        state.runsHasMore = false;
        renderRunsTable();
        void loadStudentRunsPage({ append: false });
      });
      runsBody.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('#jml-runs-load-more') : null;
        if (!btn || !runsBody.contains(btn)) return;
        void loadStudentRunsPage({ append: true });
      });
    }
    var historyBody = document.getElementById('jml-report-task-history-body');
    if (historyBody && !historyBody.dataset.historyMoreBound) {
      historyBody.dataset.historyMoreBound = '1';
      historyBody.addEventListener('click', function (ev) {
        var btn =
          ev.target && ev.target.closest ? ev.target.closest('#jml-history-load-more') : null;
        if (!btn || !historyBody.contains(btn)) return;
        void loadTaskHistoryMore();
      });
    }
    var overviewBody = document.getElementById('jml-report-overview-body');
    if (overviewBody && !overviewBody.dataset.sortBound) {
      overviewBody.dataset.sortBound = '1';
      overviewBody.addEventListener('click', function (ev) {
        if (ev.target.closest('.jml-ov-col-drag')) return;
        var th = ev.target.closest('.jml-ov-sort-th');
        if (!th || !overviewBody.contains(th)) return;
        var key = th.getAttribute('data-sort-key');
        if (key) toggleOverviewSort(key);
      });
      overviewBody.addEventListener('dragstart', function (ev) {
        var handle = ev.target.closest('.jml-ov-col-drag');
        if (!handle || !overviewBody.contains(handle)) return;
        var th = handle.closest('th[data-col-id]');
        if (!th) return;
        var colId = th.getAttribute('data-col-id') || '';
        if (!colId) return;
        state.overviewColDragFrom = colId;
        th.classList.add('jml-ov-col-dragging');
        try {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/plain', colId);
        } catch (e) {
          /* ignore */
        }
      });
      overviewBody.addEventListener('dragend', function () {
        clearOverviewColDragIndicators(overviewBody);
        state.overviewColDragFrom = '';
      });
      overviewBody.addEventListener('dragover', function (ev) {
        var th = ev.target.closest('th[data-col-id]');
        if (!th || !overviewBody.contains(th)) return;
        if (!state.overviewColDragFrom) return;
        ev.preventDefault();
        try {
          ev.dataTransfer.dropEffect = 'move';
        } catch (e) {
          /* ignore */
        }
        var rect = th.getBoundingClientRect();
        var before = ev.clientX - rect.left < rect.width / 2;
        overviewBody.querySelectorAll('.jml-ov-col-th').forEach(function (el) {
          el.classList.toggle('jml-ov-col-drag-over-left', el === th && before);
          el.classList.toggle('jml-ov-col-drag-over-right', el === th && !before);
        });
      });
      overviewBody.addEventListener('drop', function (ev) {
        var th = ev.target.closest('th[data-col-id]');
        if (!th || !overviewBody.contains(th)) return;
        ev.preventDefault();
        var fromId = state.overviewColDragFrom || '';
        try {
          fromId = ev.dataTransfer.getData('text/plain') || fromId;
        } catch (e) {
          /* keep fromId */
        }
        var toId = th.getAttribute('data-col-id') || '';
        var rect = th.getBoundingClientRect();
        var before = ev.clientX - rect.left < rect.width / 2;
        clearOverviewColDragIndicators(overviewBody);
        state.overviewColDragFrom = '';
        if (fromId && toId && moveOverviewColumn(fromId, toId, before)) {
          renderOverviewTable();
        }
      });
      overviewBody.addEventListener('focusout', function (ev) {
        var input = ev.target;
        if (!input || !input.classList || !input.classList.contains('jml-ov-note-input')) return;
        if (!overviewBody.contains(input)) return;
        var username = input.getAttribute('data-username') || '';
        void setOverviewAdminNote(username, input.value, input);
      });
      overviewBody.addEventListener('keydown', function (ev) {
        var input = ev.target;
        if (!input || !input.classList || !input.classList.contains('jml-ov-note-input')) return;
        if (ev.key === 'Enter') {
          ev.preventDefault();
          input.blur();
        }
      });
      overviewBody.addEventListener('click', function (ev) {
        var a = ev.target && ev.target.closest ? ev.target.closest('a.jml-report-user-link') : null;
        if (!a || !overviewBody.contains(a)) return;
        if (ev.defaultPrevented) return;
        if (ev.button != null && ev.button !== 0) return;
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        var tr = a.closest('tr[data-username]');
        var username =
          (tr && tr.getAttribute('data-username')) ||
          a.getAttribute('data-username') ||
          '';
        if (!username) {
          try {
            username = new URL(a.href, window.location.href).searchParams.get('user') || '';
          } catch (e) {
            username = '';
          }
        }
        openStudentStatsFromOverview(username);
      });
    }
    var filter = getFilterInput();
    if (filter) {
      filter.addEventListener('input', function () {
        populateUserSelect(true);
        if (activeTabId() === 'overview') renderOverviewTable();
      });
    }
    document.querySelectorAll('.jml-report-scope-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var scope = btn.getAttribute('data-scope') || 'all';
        if (scope === state.userScope) return;
        setUserScope(scope, true);
      });
    });
    var sel = getUserSelect();
    if (sel) {
      sel.addEventListener('change', function () {
        state.selectedUsername = sel.value || '';
        syncUserQueryInUrl(state.selectedUsername);
        syncRefreshStudentBtn(true);
        if (!state.selectedUsername) {
          if (activeTabId() === 'overview') {
            renderOverviewTable();
          }
          var pAll = ensureOverviewForCurrentSelection(false);
          if (pAll && typeof pAll.finally === 'function') {
            pAll.finally(function () {
              syncRefreshStudentBtn(false);
            });
          } else {
            syncRefreshStudentBtn(false);
          }
          return;
        }
        // 概览页选人：页内跳转数据分析；其它 Tab 先探活再复用/重拉
        if (activeTabId() === 'overview') {
          openStudentStatsFromOverview(state.selectedUsername);
          syncRefreshStudentBtn(false);
          return;
        }
        var p = ensureStudentPackFresh(state.selectedUsername).then(function (res) {
          if (res && res.reused) renderActiveStudentPanels();
        });
        if (p && typeof p.finally === 'function') {
          p.finally(function () {
            syncRefreshStudentBtn(false);
          });
        } else {
          syncRefreshStudentBtn(false);
        }
      });
    }
    var refreshStudent = getRefreshStudentBtn();
    if (refreshStudent) {
      refreshStudent.addEventListener('click', function () {
        if (refreshStudent.disabled) return;
        var prevLabel = refreshStudent.textContent;
        refreshStudent.textContent = '刷新中…';
        syncRefreshStudentBtn(true);
        if (activeTabId() === 'overview') {
          var pOv = ensureOverviewForCurrentSelection(true);
          if (!pOv || typeof pOv.finally !== 'function') {
            refreshStudent.textContent = prevLabel;
            syncRefreshStudentBtn(false);
            return;
          }
          pOv.finally(function () {
            refreshStudent.textContent = prevLabel;
            syncRefreshStudentBtn(false);
          });
          return;
        }
        var p = loadStudentData({ force: true });
        if (!p || typeof p.finally !== 'function') {
          refreshStudent.textContent = prevLabel;
          syncRefreshStudentBtn(false);
          return;
        }
        p.finally(function () {
          refreshStudent.textContent = prevLabel;
          syncRefreshStudentBtn(false);
        });
      });
    }
    var statsBody = document.getElementById('jml-report-stats-body');
    if (statsBody) {
      statsBody.addEventListener('click', function (ev) {
        var toggle = ev.target.closest('.jml-heat-cat-toggle');
        var refreshAdvice = ev.target.closest('#jml-advice-refresh');
        if (refreshAdvice && statsBody.contains(refreshAdvice)) {
          ev.preventDefault();
          void fetchPracticeAdviceForSelectedUser('refresh');
          return;
        }
        var resetAdvice = ev.target.closest('#jml-advice-reset');
        if (resetAdvice && statsBody.contains(resetAdvice)) {
          ev.preventDefault();
          void fetchPracticeAdviceForSelectedUser(true);
          return;
        }
        if (toggle && statsBody.contains(toggle)) {
          var cid = toggle.getAttribute('data-category-id');
          if (!cid) return;
          if (state.expandedCategoryId === cid) {
            state.expandedCategoryId = null;
          } else {
            state.expandedCategoryId = cid;
          }
          statsBody.querySelectorAll('.jml-heat-cat').forEach(function (el) {
            var open = el.getAttribute('data-category-id') === state.expandedCategoryId;
            el.classList.toggle('open', open);
            var btn = el.querySelector('.jml-heat-cat-toggle');
            if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          });
          return;
        }
        var cell = ev.target.closest('.jml-heatmap-cell');
        if (!cell || !statsBody.contains(cell)) return;
        var AggInner = window.JmlStatsAggregate;
        var HM = window.JmlStatsHeatmap;
        if (!AggInner || !state.selectedUsername) return;
        var catId = cell.getAttribute('data-category-id') || 'arithmetic';
        var idx = parseInt(cell.getAttribute('data-level-index'), 10);
        var isPrimeY0 =
          cell.getAttribute('data-prime-y0') === '1' ||
          (catId === 'factorsMultiples' && idx === -1);
        var cat = HM && HM.getHeatmapCategory ? HM.getHeatmapCategory(catId) : null;
        var maxIdx = cat ? cat.levelCount - 1 : 19;
        if (!isPrimeY0 && (!Number.isFinite(idx) || idx < 0 || idx > maxIdx)) return;
        state.chartCategoryId = catId;
        state.statsLevelIndex = isPrimeY0 ? -1 : idx;
        state.heat = (state.heatByCategory && state.heatByCategory[catId]) || state.heat;
        state.agg = (state.aggByCategory && state.aggByCategory[catId]) || state.agg;
        state.cohort = isPrimeY0
          ? (state.cohortByCategory && state.cohortByCategory.primeComposite) || null
          : (state.cohortByCategory && state.cohortByCategory[catId]) || state.cohort;
        if (isPrimeY0) {
          state.agg = (state.aggByCategory && state.aggByCategory.primeComposite) || null;
          state.chartModel = buildPrimeY0ChartModel();
        } else if (state.agg && state.agg.hasAny) {
          state.chartModel = AggInner.buildChartSeries(
            state.agg.byDay,
            state.statsLevelIndex,
            typeof AggInner.chartSeriesOptsFromAgg === 'function'
              ? AggInner.chartSeriesOptsFromAgg(state.agg, state.statsLevelIndex, {
                  levelCount: cat ? cat.levelCount : 20,
                })
              : { levelCount: cat ? cat.levelCount : 20 }
          );
        } else {
          state.chartModel = null;
        }
        statsBody.querySelectorAll('.jml-heatmap-cell').forEach(function (el) {
          var elCat = el.getAttribute('data-category-id');
          var i = parseInt(el.getAttribute('data-level-index'), 10);
          el.classList.toggle(
            'jml-heatmap-cell-selected',
            elCat === state.chartCategoryId && i === state.statsLevelIndex
          );
        });
        updateStatsChartHeadings();
        redrawAllStatsCharts();
      });
    }
    window.addEventListener('resize', function () {
      if (activeTabId() !== 'stats') return;
      redrawAllStatsCharts();
    });
    var cohortRebuild = document.getElementById('jml-cohort-rebuild-btn');
    if (cohortRebuild) {
      cohortRebuild.addEventListener('click', function () {
        if (cohortRebuild.disabled) return;
        cohortRebuild.disabled = true;
        var prevLabel = cohortRebuild.textContent;
        cohortRebuild.textContent = '刷新中…';
        apiFetch('/api/admin/stats/level-cohort/rebuild', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
          .then(function (d) {
            applyCohortByCategory(
              {
                arithmetic: d && d.ok ? d : null,
                decimal: d && d.decimal && d.decimal.ok ? d.decimal : null,
                perfectSquare: d && d.perfectSquare && d.perfectSquare.ok ? d.perfectSquare : null,
                divisibility: d && d.divisibility && d.divisibility.ok ? d.divisibility : null,
                factorsMultiples:
                  d && d.factorsMultiples && d.factorsMultiples.ok ? d.factorsMultiples : null,
                expandBrackets:
                  d && d.expandBrackets && d.expandBrackets.ok ? d.expandBrackets : null,
                primeComposite:
                  d && d.primeComposite && d.primeComposite.ok ? d.primeComposite : null,
              },
              { invalidateBagsIfChanged: true }
            );
            clearAllStudentBagCaches();
            state.loadedStatsCohortBuiltAt = 0;
            state.cohortError = d && d.ok ? '' : '常模重建返回异常';
            if (state.selectedUsername) {
              return loadStudentData({ force: true });
            }
            if (activeTabId() === 'stats') renderStatsPanel();
            return null;
          })
          .catch(function (e) {
            state.cohortError = e.message || String(e);
            if (state.selectedUsername) renderStatsPanel();
          })
          .finally(function () {
            cohortRebuild.disabled = false;
            cohortRebuild.textContent = prevLabel;
          });
      });
    }
  }

  window.JmlReportPage = {
    init: function () {
      showApiWarning();
      syncReportDocumentLang();
      syncReportLangBtn();
      readStoredOverviewSort();
      state.overviewColOrder = readStoredOverviewColOrder();
      state.userScope = readStoredUserScope();
      updateScopeButtons();
      bindEvents();

      var urlUser = getUserFromUrl();
      // 深链：有 user 默认进数据分析；可用 ?tab= 覆盖
      if (urlUser) {
        void bootstrapDeepLink(urlUser);
      } else {
        var tabOnly = getTabFromUrl();
        if (tabOnly && tabOnly !== 'overview') {
          switchTab(tabOnly);
        } else {
          showOverviewTabChrome();
        }
      }

      // 其余冷启动并行后台做
      void loadReportI18n();
      void loadLevelCohort();
      loadUserList()
        .then(function () {
          updateTitleCount();
          if (urlUser) {
            finalizeDeepLinkAfterUserList(urlUser);
          } else {
            void ensureOverviewForCurrentSelection(false);
          }
        })
        .catch(function () {
          /* loadUserList 已 showGlobalError */
      });
    },
  };
})();

