/**
 * 后台管理：账号 / 年级设置 / 头像 / 备份（调用 server/server.js 的 /api/admin/*）
 * 迁入自小程序版管理端，按当前 H5 后端接口做了适配。
 */
(function () {
  var Cur = window.JmlCurriculumSettings || null;

  /** 学员年级下拉：0=学前，1–12 为年级，13=成人 */
  var GRADE_OPTIONS =
    (Cur && Cur.GRADE_OPTIONS) ||
    (function () {
      var arr = [{ value: 0, label: '学前' }];
      for (var _g = 1; _g <= 12; _g++) arr.push({ value: _g, label: String(_g) });
      arr.push({ value: 13, label: '成人' });
      return arr;
    })();

  /** 关卡同步年级：不含成人 */
  var CURRICULUM_GRADE_OPTIONS =
    (Cur && Cur.CURRICULUM_GRADE_OPTIONS) ||
    GRADE_OPTIONS.filter(function (opt) {
      return opt.value <= 12;
    });

  var state = {
    users: [],
    sortKey: 'lastGameTs',
    sortDir: -1,
    curriculum: null,
    avatars: [],
    selectedAvatarId: '',
    avatarDragFrom: -1,
    i18n: null,
    feedback: [],
    feedbackUnreadOnly: false,
    gradeBulkUpgrade: null,
  };

  var FEEDBACK_CATEGORY_LABELS = {
    bug: 'Bug',
    suggestion: '建议',
    account: '账号',
    other: '其他',
  };

  function apiBase() {
    var base = (window.__JML_API_BASE__ || window.API_BASE_URL || '').trim();
    return base.replace(/\/+$/, '');
  }

  function adminPin() {
    return (window.__JML_ADMIN_PIN__ || '').trim();
  }

  function setStatus(msg, kind) {
    var el = document.getElementById('jml-status');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'jml-status' + (kind ? ' ' + kind : '');
  }

  function showApiWarning() {
    var w = document.getElementById('jml-api-warning');
    if (!w) return;
    w.hidden = !!apiBase();
  }

  async function apiFetch(path, options) {
    var base = apiBase();
    if (!base) throw new Error('未配置 API 地址');
    var headers = Object.assign(
      {
        'X-Admin-Pin': adminPin(),
      },
      (options && options.headers) || {},
    );
    if (options && options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    var opts = Object.assign({}, options || {}, { headers: headers });
    var res = await fetch(base + path, opts);
    var data = null;
    try {
      data = await res.json();
    } catch (e) {
      data = { ok: false, error: '响应不是 JSON' };
    }
    if (!res.ok) {
      var err = new Error((data && data.error) || ('请求失败：' + res.status));
      err.data = data;
      err.status = res.status;
      throw err;
    }
    if (data && data.ok === false) {
      throw new Error(data.error || '操作失败');
    }
    return data;
  }

  function formatDateTime(ts) {
    if (!ts) return '-';
    var d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '-';
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    var hh = String(d.getHours()).padStart(2, '0');
    var mm = String(d.getMinutes()).padStart(2, '0');
    return y + '-' + m + '-' + day + ' ' + hh + ':' + mm;
  }

  function sortUsers() {
    var list = state.users.slice();
    var key = state.sortKey;
    var dir = state.sortDir;
    list.sort(function (a, b) {
      var va;
      var vb;
      if (key === 'username') {
        va = (a.username || '').toLowerCase();
        vb = (b.username || '').toLowerCase();
        if (va < vb) return -1 * dir;
        if (va > vb) return 1 * dir;
        return 0;
      }
      va = key === 'lastGameTs' ? (a.lastGameTs || a.createdAt || 0) : (a.totalScore != null ? a.totalScore : 0);
      vb = key === 'lastGameTs' ? (b.lastGameTs || b.createdAt || 0) : (b.totalScore != null ? b.totalScore : 0);
      return (va - vb) * dir;
    });
    return list;
  }

  function updateSortHeaders() {
    document.querySelectorAll('.jml-user-table th.sortable').forEach(function (th) {
      var k = th.getAttribute('data-sort');
      var icon = '';
      if (k === state.sortKey) icon = state.sortDir < 0 ? ' ↓' : ' ↑';
      th.textContent = th.getAttribute('data-label') + icon;
    });
  }

  async function setUserTester(username, isTester) {
    if (!username) return;
    setStatus('更新测试员标记…', '');
    try {
      await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isTester: !!isTester }),
      });
      var u = state.users.find(function (x) {
        return x.username === username;
      });
      if (u) u.isTester = !!isTester;
      setStatus((isTester ? '已设为测试员：' : '已取消测试员：') + username, 'ok');
      renderUsersTable();
    } catch (e) {
      setStatus(e.message || '更新失败', 'err');
      renderUsersTable();
    }
  }

  async function setUserVip(username, isVip) {
    if (!username) return;
    setStatus('更新 VIP 标记…', '');
    try {
      await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isVip: !!isVip }),
      });
      var u = state.users.find(function (x) {
        return x.username === username;
      });
      if (u) u.isVip = !!isVip;
      setStatus((isVip ? '已设为 VIP：' : '已取消 VIP：') + username, 'ok');
      renderUsersTable();
    } catch (e) {
      setStatus(e.message || '更新失败', 'err');
      renderUsersTable();
    }
  }

  async function setUserGrade(username, grade) {
    if (!username) return;
    setStatus('更新年级…', '');
    try {
      await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grade: grade }),
      });
      var u = state.users.find(function (x) {
        return x.username === username;
      });
      if (u) u.grade = grade;
      setStatus('已更新年级：' + username, 'ok');
    } catch (e) {
      setStatus(e.message || '更新年级失败', 'err');
      renderUsersTable();
    }
  }

  async function setUserAdminNote(username, adminNote) {
    if (!username) return;
    setStatus('更新备注…', '');
    try {
      await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminNote: adminNote }),
      });
      var u = state.users.find(function (x) {
        return x.username === username;
      });
      if (u) u.adminNote = adminNote;
      setStatus('已更新备注：' + username, 'ok');
    } catch (e) {
      setStatus(e.message || '更新备注失败', 'err');
      renderUsersTable();
    }
  }

  function renderUsersTable() {
    var tbody = document.getElementById('jml-users-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    updateSortHeaders();
    var list = sortUsers();
    if (!list.length) {
      var tr = document.createElement('tr');
      var td = document.createElement('td');
      td.colSpan = 10;
      td.style.textAlign = 'center';
      td.style.color = '#64748b';
      td.style.padding = '24px';
      td.textContent = '暂无学员，请点击「创建账户」添加。';
      tr.appendChild(td);
      tbody.appendChild(tr);
      return;
    }
    list.forEach(function (u) {
      var username = u.username || '';
      var tr = document.createElement('tr');
      function tdText(text, cls) {
        var td = document.createElement('td');
        if (cls) td.className = cls;
        td.textContent = text;
        return td;
      }
      var tdUser = document.createElement('td');
      var userLink = document.createElement('a');
      userLink.className = 'jml-user-report-link';
      userLink.href =
        '../report/index.html?user=' +
        encodeURIComponent(username) +
        '&tab=stats';

      userLink.textContent = username || '';
      userLink.title = '查看学员数据';
      tdUser.appendChild(userLink);
      tr.appendChild(tdUser);

      var tdGrade = document.createElement('td');
      tdGrade.className = 'jml-col-grade';
      var gradeSelect = document.createElement('select');
      gradeSelect.setAttribute('aria-label', '年级：' + username);
      var gradeEmpty = document.createElement('option');
      gradeEmpty.value = '';
      gradeEmpty.textContent = '—';
      gradeSelect.appendChild(gradeEmpty);
      GRADE_OPTIONS.forEach(function (opt) {
        var o = document.createElement('option');
        o.value = String(opt.value);
        o.textContent = opt.label;
        gradeSelect.appendChild(o);
      });
      var currentGrade = Number(u.grade);
      if (Number.isInteger(currentGrade) && currentGrade >= 0 && currentGrade <= 13) {
        gradeSelect.value = String(currentGrade);
      } else {
        gradeSelect.value = '';
      }
      gradeSelect.addEventListener('change', function () {
        var raw = gradeSelect.value;
        var nextGrade = raw === '' ? null : Number(raw);
        gradeSelect.disabled = true;
        setUserGrade(username, nextGrade).finally(function () {
          gradeSelect.disabled = false;
        });
      });
      tdGrade.appendChild(gradeSelect);
      tr.appendChild(tdGrade);

      var tdNote = document.createElement('td');
      tdNote.className = 'jml-col-admin-note';
      var noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.maxLength = 20;
      noteInput.placeholder = '备注';
      noteInput.value = typeof u.adminNote === 'string' ? u.adminNote : '';
      noteInput.setAttribute('aria-label', '备注：' + username);
      noteInput.addEventListener('blur', function () {
        var next = noteInput.value.trim();
        var prev = typeof u.adminNote === 'string' ? u.adminNote.trim() : '';
        if (next === prev) return;
        noteInput.disabled = true;
        setUserAdminNote(username, next).finally(function () {
          noteInput.disabled = false;
        });
      });
      tdNote.appendChild(noteInput);
      tr.appendChild(tdNote);

      var tdPwd = document.createElement('td');
      tdPwd.className = 'pwd-mask';
      tdPwd.textContent = '****';
      tr.appendChild(tdPwd);
      tr.appendChild(tdText((u.nickname && String(u.nickname).trim()) || '-', ''));
      tr.appendChild(tdText(formatDateTime(u.lastGameTs || u.createdAt), ''));
      tr.appendChild(tdText(u.totalScore != null ? String(u.totalScore) : '0', 'num'));

      var tdTester = document.createElement('td');
      tdTester.className = 'jml-col-tester';
      var testerLabel = document.createElement('label');
      testerLabel.className = 'jml-tester-switch';
      testerLabel.title = '开启后，该账号在拆括号内测时可看到错误选项后的错因编号；排行榜可查看完整榜单';
      var testerInput = document.createElement('input');
      testerInput.type = 'checkbox';
      testerInput.checked = u.isTester === true;
      testerInput.setAttribute('aria-label', '测试员：' + (u.username || ''));
      var testerUi = document.createElement('span');
      testerUi.className = 'jml-tester-switch-ui';
      testerUi.setAttribute('aria-hidden', 'true');
      testerLabel.appendChild(testerInput);
      testerLabel.appendChild(testerUi);
      testerInput.addEventListener('change', function () {
        var want = testerInput.checked;
        testerInput.disabled = true;
        setUserTester(username, want).finally(function () {
          testerInput.disabled = false;
        });
      });
      tdTester.appendChild(testerLabel);
      tr.appendChild(tdTester);

      var tdVip = document.createElement('td');
      tdVip.className = 'jml-col-vip';
      var vipLabel = document.createElement('label');
      vipLabel.className = 'jml-vip-switch';
      vipLabel.title = 'VIP 用户标记，仅管理端可见';
      var vipInput = document.createElement('input');
      vipInput.type = 'checkbox';
      vipInput.checked = u.isVip === true;
      vipInput.setAttribute('aria-label', 'VIP：' + (u.username || ''));
      var vipUi = document.createElement('span');
      vipUi.className = 'jml-vip-switch-ui';
      vipUi.setAttribute('aria-hidden', 'true');
      vipLabel.appendChild(vipInput);
      vipLabel.appendChild(vipUi);
      vipInput.addEventListener('change', function () {
        var want = vipInput.checked;
        vipInput.disabled = true;
        setUserVip(username, want).finally(function () {
          vipInput.disabled = false;
        });
      });
      tdVip.appendChild(vipLabel);
      tr.appendChild(tdVip);

      var tdAct = document.createElement('td');
      tdAct.className = 'jml-actions-wrap';
      var wrap = document.createElement('div');
      wrap.className = 'jml-actions';
      var det = document.createElement('details');
      var sum = document.createElement('summary');
      sum.textContent = '操作 ▾';
      det.appendChild(sum);
      var menu = document.createElement('div');
      menu.className = 'jml-menu';

      function menuBtn(label, onClick, danger) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = label;
        if (danger) b.className = 'danger';
        b.addEventListener('click', function (e) {
          e.preventDefault();
          det.removeAttribute('open');
          onClick();
        });
        return b;
      }

      menu.appendChild(menuBtn('重置密码', function () { openResetPasswordModal(username); }));
      menu.appendChild(menuBtn('修改积分', function () { openScoreModal(username, u.totalScore != null ? u.totalScore : 0); }));
      menu.appendChild(menuBtn('删除账户', function () { openDeleteModal(username); }, true));

      det.appendChild(menu);
      det.addEventListener('toggle', function () {
        if (det.open) {
          document.querySelectorAll('.jml-actions details').forEach(function (other) {
            if (other !== det) other.removeAttribute('open');
          });
        }
      });
      wrap.appendChild(det);
      tdAct.appendChild(wrap);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });
  }

  async function loadUsers() {
    showApiWarning();
    if (!apiBase()) {
      setStatus('请先配置 API 地址（docs/config.js）。', 'err');
      return;
    }
    setStatus('加载学员中…', '');
    try {
      var data = await apiFetch('/api/admin/users', { method: 'GET' });
      state.users = Array.isArray(data.users) ? data.users : [];
      state.gradeBulkUpgrade = data.gradeBulkUpgrade || null;
      syncGradeBulkUpgradeUi();
      setStatus('已加载 ' + state.users.length + ' 个账户', 'ok');
      renderUsersTable();
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  function syncGradeBulkUpgradeUi() {
    var btn = document.getElementById('jml-btn-bulk-upgrade-grade');
    var hint = document.getElementById('jml-grade-bulk-hint');
    var st = state.gradeBulkUpgrade;
    if (btn) {
      btn.disabled = !!(st && st.canUpgrade === false);
    }
    if (!hint) return;
    if (!st) {
      hint.textContent = '';
      return;
    }
    if (st.canUpgrade) {
      hint.textContent = st.lastAtDate
        ? '上次升级：' + st.lastAtDate + '（本学年可再升）'
        : '本学年尚未升级';
    } else {
      hint.textContent =
        '上次升级：' +
        (st.lastAtDate || '—') +
        ' · 下次解禁：' +
        (st.nextUnlockDate || '—');
    }
  }

  function countGradedUsersForBulk() {
    var upgraded = 0;
    var cleared = 0;
    (state.users || []).forEach(function (u) {
      if (!u) return;
      var g = u.grade;
      if (g === null || g === undefined || g === '') return;
      var n = Number(g);
      if (!Number.isInteger(n) || n < 0 || n > 13) return;
      if (n === 0 || n === 13) return;
      if (n === 12) cleared += 1;
      else upgraded += 1;
    });
    return { willBump: upgraded, willClear12: cleared };
  }

  async function bulkUpgradeGrades() {
    var st = state.gradeBulkUpgrade;
    if (st && st.canUpgrade === false) {
      window.alert(
        '本学年已升级过（' +
          (st.lastAtDate || '—') +
          '）。\n下次解禁：' +
          (st.nextUnlockDate || '—')
      );
      return;
    }
    var counts = countGradedUsersForBulk();
    var total = counts.willBump + counts.willClear12;
    if (total <= 0) {
      window.alert('没有已选年级的学员，无需升级。');
      return;
    }
    var msg =
      '将把所有已选年级的学员升一级：\n' +
      '· 升一级：约 ' +
      counts.willBump +
      ' 人\n' +
      '· 12 年级清空为「—」：约 ' +
      counts.willClear12 +
      ' 人\n' +
      '· 学前、成人、未选年级的不变\n\n' +
      '每个学年（9/1–次年8/31）只能成功一次。\n确认执行？';
    if (!window.confirm(msg)) return;
    setStatus('一键升级年级中…', '');
    var btn = document.getElementById('jml-btn-bulk-upgrade-grade');
    if (btn) btn.disabled = true;
    try {
      var data = await apiFetch('/api/admin/users/bulk-upgrade-grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (data && data.gradeBulkUpgrade) state.gradeBulkUpgrade = data.gradeBulkUpgrade;
      syncGradeBulkUpgradeUi();
      await loadUsers();
      setStatus(
        '升级完成：升一级 ' +
          ((data.upgraded || 0) - (data.clearedFrom12 || 0)) +
          ' 人，12→清空 ' +
          (data.clearedFrom12 || 0) +
          ' 人，未选跳过 ' +
          (data.skippedUnset || 0) +
          '，学前 ' +
          (data.skippedPreschool || 0) +
          '，成人 ' +
          (data.skippedAdult || 0),
        'ok'
      );
    } catch (e) {
      var payload = e && e.data ? e.data : null;
      if (payload && payload.gradeBulkUpgrade) {
        state.gradeBulkUpgrade = payload.gradeBulkUpgrade;
        syncGradeBulkUpgradeUi();
      }
      setStatus(e.message || '一键升级失败', 'err');
      if (btn && !(state.gradeBulkUpgrade && state.gradeBulkUpgrade.canUpgrade === false)) {
        btn.disabled = false;
      }
    }
  }

  function feedbackCategoryLabel(cat) {
    return FEEDBACK_CATEGORY_LABELS[cat] || cat || '-';
  }

  function truncateFeedbackMessage(msg, maxLen) {
    var s = String(msg || '');
    if (s.length <= maxLen) return s;
    return s.slice(0, maxLen) + '…';
  }

  function renderFeedbackTable() {
    var tbody = document.getElementById('jml-feedback-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    var list = (state.feedback || []).slice();
    if (state.feedbackUnreadOnly) {
      list = list.filter(function (x) { return !x.read; });
    }
    if (!list.length) {
      var trEmpty = document.createElement('tr');
      var tdEmpty = document.createElement('td');
      tdEmpty.colSpan = 7;
      tdEmpty.textContent = state.feedbackUnreadOnly ? '暂无未读反馈。' : '暂无用户反馈。';
      trEmpty.appendChild(tdEmpty);
      tbody.appendChild(trEmpty);
      return;
    }
    list.forEach(function (item) {
      var tr = document.createElement('tr');
      if (!item.read) tr.className = 'jml-feedback-unread';
      var tdTime = document.createElement('td');
      tdTime.textContent = formatDateTime(item.createdAt);
      tr.appendChild(tdTime);
      var tdUser = document.createElement('td');
      tdUser.textContent = item.username || '-';
      tr.appendChild(tdUser);
      var tdCat = document.createElement('td');
      tdCat.textContent = feedbackCategoryLabel(item.category);
      tr.appendChild(tdCat);
      var tdMsg = document.createElement('td');
      tdMsg.className = 'jml-feedback-message';
      tdMsg.title = item.message || '';
      tdMsg.textContent = truncateFeedbackMessage(item.message, 120);
      tr.appendChild(tdMsg);
      var tdEmail = document.createElement('td');
      var email = String(item.contactEmail || '').trim();
      if (email) {
        var mailLink = document.createElement('a');
        mailLink.href = 'mailto:' + encodeURIComponent(email)
          + '?subject=' + encodeURIComponent('Re: Jarvis Math Lab 用户反馈')
          + '&body=' + encodeURIComponent('您好，\n\n关于您提交的反馈：\n\n');
        mailLink.textContent = email;
        mailLink.className = 'jml-feedback-mail';
        tdEmail.appendChild(mailLink);
      } else {
        tdEmail.textContent = '-';
      }
      tr.appendChild(tdEmail);
      var tdRead = document.createElement('td');
      tdRead.textContent = item.read ? '已读' : '未读';
      tr.appendChild(tdRead);
      var tdAct = document.createElement('td');
      var actWrap = document.createElement('div');
      actWrap.className = 'jml-feedback-actions';
      if (email) {
        var replyBtn = document.createElement('a');
        replyBtn.href = 'mailto:' + encodeURIComponent(email)
          + '?subject=' + encodeURIComponent('Re: Jarvis Math Lab 用户反馈')
          + '&body=' + encodeURIComponent('您好，\n\n关于您提交的反馈：\n\n');
        replyBtn.className = 'jml-btn jml-btn-sm';
        replyBtn.textContent = '回复';
        actWrap.appendChild(replyBtn);
      }
      if (!item.read) {
        var readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.className = 'jml-btn jml-btn-sm';
        readBtn.textContent = '标已读';
        readBtn.addEventListener('click', function () {
          markFeedbackRead(item.id, true);
        });
        actWrap.appendChild(readBtn);
      } else {
        var unreadBtn = document.createElement('button');
        unreadBtn.type = 'button';
        unreadBtn.className = 'jml-btn jml-btn-sm';
        unreadBtn.textContent = '标未读';
        unreadBtn.addEventListener('click', function () {
          markFeedbackRead(item.id, false);
        });
        actWrap.appendChild(unreadBtn);
      }
      tdAct.appendChild(actWrap);
      tr.appendChild(tdAct);
      tbody.appendChild(tr);
    });
  }

  function countFeedbackUnread(list) {
    return (list || []).filter(function (x) { return !x.read; }).length;
  }

  function updateFeedbackTabBadge(unread) {
    var badge = document.getElementById('jml-feedback-tab-badge');
    if (!badge) return;
    var n = Number(unread) || 0;
    if (n <= 0) {
      badge.hidden = true;
      badge.textContent = '';
      badge.removeAttribute('aria-label');
      return;
    }
    badge.hidden = false;
    badge.textContent = n > 99 ? '99+' : String(n);
    badge.setAttribute('aria-label', '未读反馈 ' + n + ' 条');
  }

  async function refreshFeedbackUnreadBadge() {
    if (!apiBase()) return;
    try {
      var data = await apiFetch('/api/admin/feedback', { method: 'GET' });
      state.feedback = Array.isArray(data.items) ? data.items : [];
      updateFeedbackTabBadge(countFeedbackUnread(state.feedback));
    } catch (e) {
      /* 角标加载失败时静默，不影响其它 Tab */
    }
  }

  async function loadFeedback() {
    showApiWarning();
    if (!apiBase()) {
      setStatus('请先配置 API 地址（docs/config.js）。', 'err');
      return;
    }
    setStatus('加载反馈中…', '');
    try {
      var data = await apiFetch('/api/admin/feedback', { method: 'GET' });
      state.feedback = Array.isArray(data.items) ? data.items : [];
      var unread = countFeedbackUnread(state.feedback);
      updateFeedbackTabBadge(unread);
      setStatus('已加载 ' + state.feedback.length + ' 条反馈（未读 ' + unread + '）', 'ok');
      renderFeedbackTable();
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  async function markFeedbackRead(id, read) {
    if (!id) return;
    try {
      await apiFetch('/api/admin/feedback/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify({ read: !!read }),
      });
      state.feedback = (state.feedback || []).map(function (x) {
        if (x.id === id) return Object.assign({}, x, { read: !!read });
        return x;
      });
      renderFeedbackTable();
      var unread = countFeedbackUnread(state.feedback);
      updateFeedbackTabBadge(unread);
      setStatus(read ? '已标记为已读（未读 ' + unread + '）' : '已标记为未读', 'ok');
    } catch (e) {
      setStatus(e.message || '更新失败', 'err');
    }
  }

  function activeTabId() {
    var btn = document.querySelector('.jml-tab.active');
    return btn ? btn.getAttribute('data-tab') : 'accounts';
  }

  function switchTab(id) {
    document.querySelectorAll('.jml-tab').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === id);
    });
    document.querySelectorAll('.jml-tab-panel').forEach(function (p) {
      p.classList.toggle('hidden', p.getAttribute('data-panel') !== id);
    });
    if (id === 'achievements' && typeof JmlAdminAchievements !== 'undefined') {
      JmlAdminAchievements.onTabShow();
    }
    if (id === 'traffic' && typeof JmlAdminTraffic !== 'undefined') {
      JmlAdminTraffic.onTabShow();
    }
  }

  var modal = document.getElementById('jml-modal-overlay');
  var modalTitle = document.getElementById('jml-modal-title');
  var modalBody = document.getElementById('jml-modal-body');
  var modalActions = document.getElementById('jml-modal-actions');

  function closeModal() {
    if (modal) modal.hidden = true;
    if (modalBody) modalBody.innerHTML = '';
    if (modalActions) modalActions.innerHTML = '';
  }

  function openModal(title, bodyHtml, actions) {
    if (!modal || !modalTitle || !modalBody || !modalActions) return;
    modalTitle.textContent = title;
    modalBody.innerHTML = bodyHtml;
    modalActions.innerHTML = '';
    (actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'jml-btn' + (a.primary ? ' jml-btn-primary' : '') + (a.danger ? ' jml-btn-danger' : '');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        if (a.onClick) a.onClick();
      });
      modalActions.appendChild(b);
    });
    modal.hidden = false;
  }

  function fieldHtml(id, label, inputHtml) {
    return '<div class="jml-field"><label for="' + id + '">' + label + '</label>' + inputHtml + '</div>';
  }

  function isValidAdminUsername(s) {
    if (typeof s !== 'string' || s.length < 2 || s.length > 13) return false;
    return /^[a-zA-Z0-9_]+$/.test(s);
  }

  function openCreateUserModal() {
    openModal(
      '创建账户',
      fieldHtml('jml-new-user', '用户名', '<input id="jml-new-user" type="text" autocomplete="off" maxlength="13" placeholder="2-13位，字母数字下划线" />') +
        fieldHtml('jml-new-pass', '密码', '<input id="jml-new-pass" type="text" autocomplete="new-password" />'),
      [
        { label: '取消', onClick: closeModal },
        {
          label: '创建',
          primary: true,
          onClick: async function () {
            var u = (document.getElementById('jml-new-user').value || '').trim();
            var p = (document.getElementById('jml-new-pass').value || '').trim();
            if (!u || !p) return;
            if (!isValidAdminUsername(u)) {
              setStatus('用户名 2-13 位，仅支持字母、数字、下划线', 'err');
              return;
            }
            try {
              setStatus('创建中…', '');
              await apiFetch('/api/admin/users', { method: 'POST', body: JSON.stringify({ username: u, password: p }) });
              closeModal();
              await loadUsers();
            } catch (e) {
              setStatus(e.message || '创建失败', 'err');
            }
          },
        },
      ],
    );
  }

  function openResetPasswordModal(username) {
    openModal(
      '重置密码',
      '<div class="muted" style="margin:0 0 10px;">用户：<code>' + username + '</code></div>' +
        fieldHtml('jml-reset-pass', '新密码', '<input id="jml-reset-pass" type="text" autocomplete="new-password" />'),
      [
        { label: '取消', onClick: closeModal },
        {
          label: '保存',
          primary: true,
          onClick: async function () {
            var p = (document.getElementById('jml-reset-pass').value || '').trim();
            if (!p) return;
            try {
              setStatus('保存中…', '');
              await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
                method: 'PUT',
                body: JSON.stringify({ password: p }),
              });
              closeModal();
              await loadUsers();
            } catch (e) {
              setStatus(e.message || '保存失败', 'err');
            }
          },
        },
      ],
    );
  }

  function openScoreModal(username, curScore) {
    openModal(
      '修改积分',
      '<div class="muted" style="margin:0 0 10px;">用户：<code>' + username + '</code></div>' +
        fieldHtml('jml-score', '总积分', '<input id="jml-score" type="number" value="' + String(curScore || 0) + '" />'),
      [
        { label: '取消', onClick: closeModal },
        {
          label: '保存',
          primary: true,
          onClick: async function () {
            var v = Number(document.getElementById('jml-score').value);
            if (!Number.isFinite(v)) return;
            try {
              setStatus('保存中…', '');
              await apiFetch('/api/admin/users/' + encodeURIComponent(username), {
                method: 'PUT',
                body: JSON.stringify({ totalScore: Math.max(0, Math.floor(v)) }),
              });
              closeModal();
              await loadUsers();
            } catch (e) {
              setStatus(e.message || '保存失败', 'err');
            }
          },
        },
      ],
    );
  }

  function openDeleteModal(username) {
    openModal(
      '删除账户',
      '<div class="muted" style="margin:0;line-height:1.55;">' +
        '确认删除 <code>' + username + '</code>？此操作<strong>不可撤销</strong>。' +
        '</div>' +
        '<ul class="muted" style="margin:10px 0 0;padding-left:1.2em;line-height:1.5;font-size:0.9rem;">' +
        '<li>学员档案（积分、成就、进度、错题等）</li>' +
        '<li>完整练习记录（runs）</li>' +
        '<li>生存榜 / 闯关达人榜 / 质数达人榜 / 整除达人榜中的该用户条目</li>' +
        '<li>该用户提交的反馈</li>' +
        '</ul>' +
        '<p class="muted" style="margin:10px 0 0;font-size:0.85rem;">建议先在「系统备份」中下载全部备份。</p>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: '删除',
          danger: true,
          onClick: async function () {
            try {
              setStatus('删除中…', '');
              var data = await apiFetch('/api/admin/users/' + encodeURIComponent(username), { method: 'DELETE' });
              closeModal();
              await loadUsers();
              var p = data && data.purged ? data.purged : {};
              var parts = ['账户已删除：' + username];
              if (p.runs != null) parts.push('runs ' + p.runs + ' 条');
              if (p.feedback != null && p.feedback > 0) parts.push('反馈 ' + p.feedback + ' 条');
              if ((p.survivalRanking || 0) + (p.levelRanking || 0) + (p.primeRanking || 0) > 0) {
                parts.push('榜单 ' + ((p.survivalRanking || 0) + (p.levelRanking || 0) + (p.primeRanking || 0)) + ' 条');
              }
              setStatus(parts.join('；'), 'ok');
            } catch (e) {
              setStatus(e.message || '删除失败', 'err');
            }
          },
        },
      ],
    );
  }

  function gradeSelect(selected) {
    var sel = document.createElement('select');
    sel.className = 'jml-sync-grade';
    sel.setAttribute('data-k', 'syncGrade');
    var want = Number(selected);
    if (Number.isInteger(want) && want > 12) want = 12;
    CURRICULUM_GRADE_OPTIONS.forEach(function (opt) {
      var o = document.createElement('option');
      o.value = String(opt.value);
      o.textContent = opt.label;
      if (want === opt.value) o.selected = true;
      sel.appendChild(o);
    });
    return sel;
  }

  function difficultyInput(selected) {
    var inp = document.createElement('input');
    inp.type = 'text';
    inp.inputMode = 'numeric';
    inp.maxLength = 1;
    inp.className = 'jml-difficulty';
    inp.setAttribute('data-k', 'difficulty');
    inp.setAttribute('aria-label', '难度 0–9，空着当 0');
    inp.placeholder = '0';
    var n =
      Cur && typeof Cur.clampDifficulty === 'function'
        ? Cur.clampDifficulty(selected)
        : Math.max(0, Math.min(9, Math.floor(Number(selected) || 0)));
    inp.value = n === 0 ? '' : String(n);
    inp.addEventListener('input', function () {
      var raw = String(inp.value || '').replace(/[^\d]/g, '');
      if (raw.length > 1) raw = raw.slice(-1);
      if (raw !== '' && Number(raw) > 9) raw = '9';
      inp.value = raw;
    });
    return inp;
  }

  function renderCurriculum(curriculum) {
    var root = document.getElementById('jml-curriculum-root');
    if (!root || !Cur) return;
    root.innerHTML = '';
    var meta = Cur.MODE_META_UI || [];
    meta.forEach(function (m) {
      var fold = document.createElement('details');
      fold.className = 'jml-curriculum-fold';
      fold.setAttribute('data-mode', m.id);
      if (m.open) fold.open = true;
      var sum = document.createElement('summary');
      var rows = (curriculum && curriculum[m.id]) || [];
      sum.textContent = m.label + '（' + rows.length + '）';
      fold.appendChild(sum);

      var wrap = document.createElement('div');
      wrap.className = 'jml-table-wrap';
      var table = document.createElement('table');
      table.className = 'jml-level-table';
      table.innerHTML =
        '<thead><tr>' +
        '<th class="jml-col-rank">关卡</th>' +
        '<th class="jml-col-desc">说明（繁體中文）</th>' +
        '<th class="jml-col-desc-en">Description (English)</th>' +
        '<th>同步年级</th>' +
        '<th title="0–9；空着当 0。rem = 同步年级 + 难度/10">难度</th>' +
        '<th>进度外</th>' +
        '</tr></thead>';
      var tbody = document.createElement('tbody');
      rows.forEach(function (row) {
        var tr = document.createElement('tr');
        tr.setAttribute('data-level-index', String(row.levelIndex));
        function td(el) {
          var cell = document.createElement('td');
          if (typeof el === 'string') cell.textContent = el;
          else cell.appendChild(el);
          tr.appendChild(cell);
        }
        td(row.code || String(row.levelIndex));
        var zh = document.createElement('input');
        zh.type = 'text';
        zh.value = row.descZhHant || '';
        zh.setAttribute('data-k', 'descZhHant');
        td(zh);
        var en = document.createElement('input');
        en.type = 'text';
        en.value = row.descEn || '';
        en.setAttribute('data-k', 'descEn');
        td(en);
        td(gradeSelect(row.syncGrade));
        td(difficultyInput(row.difficulty));
        var cbWrap = document.createElement('label');
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'jml-out-of-path';
        cb.setAttribute('data-k', 'outOfPath');
        cb.checked = !!row.outOfPath;
        cbWrap.appendChild(cb);
        td(cbWrap);
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      fold.appendChild(wrap);
      root.appendChild(fold);
    });
  }

  function collectCurriculumFromDom() {
    if (!Cur) return null;
    var root = document.getElementById('jml-curriculum-root');
    if (!root) return null;
    var curriculum = {};
    (Cur.MODE_META_UI || []).forEach(function (m) {
      var fold = root.querySelector('details[data-mode="' + m.id + '"]');
      var defs = (Cur.DEFAULT_CURRICULUM && Cur.DEFAULT_CURRICULUM[m.id]) || [];
      var list = [];
      if (fold) {
        Array.prototype.forEach.call(fold.querySelectorAll('tbody tr'), function (tr, i) {
          var def = defs[i] || {};
          var levelIndex =
            tr.getAttribute('data-level-index') != null
              ? Number(tr.getAttribute('data-level-index'))
              : def.levelIndex;
          var out = {
            code: def.code || '',
            levelIndex: levelIndex,
            syncGrade: def.syncGrade != null ? def.syncGrade : 0,
            difficulty: 0,
            outOfPath: false,
            descZhHant: '',
            descEn: '',
          };
          Array.prototype.forEach.call(tr.querySelectorAll('[data-k]'), function (el) {
            var k = el.getAttribute('data-k');
            if (k === 'descZhHant' || k === 'descEn') out[k] = String(el.value || '').trim();
            if (k === 'syncGrade') {
              var sg = Math.floor(Number(el.value) || 0);
              out.syncGrade = sg > 12 ? 12 : sg < 0 ? 0 : sg;
            }
            if (k === 'difficulty') {
              var raw = String(el.value || '').trim();
              out.difficulty =
                raw === ''
                  ? 0
                  : Cur && typeof Cur.clampDifficulty === 'function'
                    ? Cur.clampDifficulty(raw)
                    : Math.max(0, Math.min(9, Math.floor(Number(raw) || 0)));
            }
            if (k === 'outOfPath') out.outOfPath = !!el.checked;
          });
          list.push(out);
        });
      }
      curriculum[m.id] = list;
    });
    return curriculum;
  }

  async function loadLevels() {
    setStatus('加载年级设置中…', '');
    try {
      var data = await apiFetch('/api/admin/settings', { method: 'GET' });
      var normalized = Cur ? Cur.normalize(data.settings || {}) : { curriculum: {} };
      state.curriculum = normalized.curriculum;
      renderCurriculum(state.curriculum);
      setStatus('年级设置已加载', 'ok');
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  function resetLevelsToDefaults() {
    if (!Cur) {
      setStatus('缺少 curriculum-settings', 'err');
      return;
    }
    state.curriculum = Cur.defaultCurriculum();
    renderCurriculum(state.curriculum);
    setStatus('已恢复内置默认（未保存）', 'ok');
  }

  async function saveLevels() {
    if (!Cur) {
      setStatus('缺少 curriculum-settings', 'err');
      return;
    }
    var curriculum = collectCurriculumFromDom();
    if (!curriculum) return;
    setStatus('保存中…', '');
    try {
      var data = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ curriculum: curriculum }),
      });
      var normalized = Cur.normalize((data && data.settings) || { curriculum: curriculum });
      state.curriculum = normalized.curriculum;
      renderCurriculum(state.curriculum);
      setStatus('已保存', 'ok');
    } catch (e) {
      setStatus(e.message || '保存失败', 'err');
    }
  }

  function avatarRowHtml(a, idx) {
    var checked = state.selectedAvatarId && a.id === state.selectedAvatarId ? ' checked' : '';
    var img = a.imageUrl ? String(a.imageUrl) : '';
    var thumb = img ? '<img class="jml-avatar-thumb" src="' + img + '" />' : '<div class="jml-avatar-thumb"></div>';
    var enabledText = a.enabled !== false ? '启用' : '停用';
    var enabledCls = a.enabled !== false ? 'ok' : 'off';
    return (
      '<tr class="jml-avatar-row" draggable="true" data-id="' +
      escapeHtml(a.id) +
      '">' +
      '<td><input class="jml-avatar-select" type="radio" name="jml-avatar-selected" value="' +
      escapeHtml(a.id) +
      '"' +
      checked +
      ' /></td>' +
      '<td class="num">' +
      String(idx + 1) +
      '<span class="jml-avatar-drag-handle" title="拖拽排序">⠿</span></td>' +
      '<td>' +
      thumb +
      '</td>' +
      '<td><div class="jml-avatar-name-text">' + escapeHtml(a.name || '') + '</div></td>' +
      '<td class="num">' + escapeHtml(String(a.unlockLevel != null ? a.unlockLevel : 1)) + '</td>' +
      '<td><span class="jml-badge ' + enabledCls + '">' + enabledText + '</span></td>' +
      '</tr>'
    );
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function enforceAvatarOrdering() {
    // 规则：启用在前；按解锁等级升序；同等级保持当前相对顺序（可通过拖拽改变）
    var list = state.avatars || [];
    var seq = new Map();
    list.forEach(function (x, i) {
      seq.set(x && x.id, i);
    });
    list.sort(function (a, b) {
      var ea = a && a.enabled !== false ? 1 : 0;
      var eb = b && b.enabled !== false ? 1 : 0;
      if (ea !== eb) return eb - ea;
      var sa = Number(a && a.unlockLevel) || 1;
      var sb = Number(b && b.unlockLevel) || 1;
      if (sa !== sb) return sa - sb;
      var ia = seq.get(a && a.id);
      var ib = seq.get(b && b.id);
      ia = typeof ia === 'number' ? ia : 0;
      ib = typeof ib === 'number' ? ib : 0;
      return ia - ib;
    });
  }

  function wireAvatarRowDnD(tbody) {
    if (!tbody) return;
    tbody.querySelectorAll('tr.jml-avatar-row').forEach(function (tr) {
      tr.addEventListener('dragstart', function () {
        state.avatarDragFrom = Array.from(tbody.children).indexOf(tr);
        tr.classList.add('dragging');
      });
      tr.addEventListener('dragend', function () {
        tr.classList.remove('dragging');
        tbody.querySelectorAll('tr').forEach(function (x) {
          x.classList.remove('drag-over-top');
          x.classList.remove('drag-over-bottom');
        });
      });
      tr.addEventListener('dragover', function (e) {
        e.preventDefault();
        var rect = tr.getBoundingClientRect();
        var before = (e.clientY - rect.top) < rect.height / 2;
        tr.classList.toggle('drag-over-top', before);
        tr.classList.toggle('drag-over-bottom', !before);
      });
      tr.addEventListener('dragleave', function () {
        tr.classList.remove('drag-over-top');
        tr.classList.remove('drag-over-bottom');
      });
      tr.addEventListener('drop', function (e) {
        e.preventDefault();
        var from = state.avatarDragFrom;
        if (from < 0) return;
        var rows = Array.from(tbody.children);
        var to = rows.indexOf(tr);
        if (to < 0 || to === from) return;
        var rect = tr.getBoundingClientRect();
        var before = (e.clientY - rect.top) < rect.height / 2;
        var item = state.avatars.splice(from, 1)[0];
        var insertAt = before ? to : to + 1;
        if (insertAt > state.avatars.length) insertAt = state.avatars.length;
        state.avatars.splice(insertAt, 0, item);
        // 若跨等级组拖拽，会被自动重排回规则顺序
        var targetId = tr.getAttribute('data-id') || '';
        var targetItem = state.avatars.find(function (x) { return x && x.id === targetId; });
        var srcLevel = Number(item && item.unlockLevel) || 1;
        var tgtLevel = Number(targetItem && targetItem.unlockLevel) || 1;
        if (srcLevel !== tgtLevel) {
          setStatus('拖拽仅用于同等级内排序；已自动重排', 'err');
        }
        enforceAvatarOrdering();
        renderAvatarsTable();
        openModal(
          '保存排序',
          '<div class="muted" style="margin:0;line-height:1.55;">你刚调整了头像顺序。是否立即保存到服务器？</div>',
          [
            { label: '取消', onClick: closeModal },
            {
              label: '保存',
              primary: true,
              onClick: async function () {
                closeModal();
                await saveAvatars();
              },
            },
          ],
        );
      });
    });
  }

  function syncSelectedAvatarIdFromDom() {
    var sel = document.querySelector('input[name="jml-avatar-selected"]:checked');
    state.selectedAvatarId = sel ? sel.value : state.selectedAvatarId;
  }

  function renderAvatarsTable() {
    var tbody = document.getElementById('jml-avatars-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!state.avatars.length) {
      tbody.innerHTML =
        '<tr><td colspan="6" style="text-align:center;color:#64748b;padding:24px;">暂无头像。可以点击「上传头像」或「批量导入」。</td></tr>';
      return;
    }
    tbody.innerHTML = state.avatars.map(function (a, i) { return avatarRowHtml(a, i); }).join('');
    tbody.querySelectorAll('input.jml-avatar-select').forEach(function (r) {
      r.addEventListener('change', function () {
        state.selectedAvatarId = r.value;
      });
    });
    wireAvatarRowDnD(tbody);
  }

  async function loadAvatars() {
    setStatus('加载头像中…', '');
    try {
      var data = await apiFetch('/api/admin/avatars', { method: 'GET' });
      state.avatars = Array.isArray(data.avatars) ? data.avatars : [];
      enforceAvatarOrdering();
      setStatus('头像已加载', 'ok');
      renderAvatarsTable();
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  async function saveAvatars() {
    syncSelectedAvatarIdFromDom();
    enforceAvatarOrdering();
    setStatus('保存头像中…', '');
    try {
      // order 字段仅用于“同等级内的手动排序”
      var orderWithin = {};
      state.avatars.forEach(function (a) {
        var key = (a && a.enabled !== false ? '1' : '0') + '_' + String(Number(a && a.unlockLevel) || 1);
        orderWithin[key] = orderWithin[key] || 0;
        a.__orderWithin = orderWithin[key];
        orderWithin[key] += 1;
      });
      var payload = {
        avatars: state.avatars.map(function (a, i) {
          return {
            id: a.id,
            name: a.name || '',
            unlockLevel: Math.max(1, Math.floor(Number(a.unlockLevel) || 1)),
            order: Number.isFinite(Number(a.__orderWithin)) ? Number(a.__orderWithin) : 0,
            enabled: a.enabled !== false,
          };
        }),
      };
      var data = await apiFetch('/api/admin/avatars', { method: 'PUT', body: JSON.stringify(payload) });
      state.avatars = Array.isArray(data.avatars) ? data.avatars : state.avatars;
      state.avatars.forEach(function (a) { delete a.__orderWithin; });
      enforceAvatarOrdering();
      setStatus('头像已保存', 'ok');
      renderAvatarsTable();
    } catch (e) {
      setStatus(e.message || '保存失败', 'err');
    }
  }

  function openAvatarUploadModal() {
    openModal(
      '上传头像',
      '<div class="muted" style="margin:0 0 10px;">选择图片后自动压缩为 256×256 再上传（png/jpg/webp）。</div>' +
        '<div class="jml-field"><input id="jml-avatar-file" type="file" accept="image/*" /></div>' +
        fieldHtml('jml-avatar-name', '头像名', '<input id="jml-avatar-name" type="text" />') +
        fieldHtml('jml-avatar-unlock', '解锁等级', '<input id="jml-avatar-unlock" type="number" min="1" step="1" value="1" />'),
      [
        { label: '取消', onClick: closeModal },
        {
          label: '上传',
          primary: true,
          onClick: async function () {
            var fileInput = document.getElementById('jml-avatar-file');
            var f = fileInput && fileInput.files && fileInput.files[0];
            if (!f) return;
            var name = (document.getElementById('jml-avatar-name').value || '').trim();
            var unlock = Math.max(1, Math.floor(Number(document.getElementById('jml-avatar-unlock').value) || 1));
            try {
              setStatus('第 1/2 步：正在读取并压缩图片（256×256）…', '');
              var normalized = await normalizeUploadFile(f);
              var kb = Math.max(1, Math.round((normalized.bytes || 0) / 1024));
              setStatus('第 2/2 步：压缩完成（约 ' + kb + 'KB），正在上传到服务器…', '');
              await apiFetch('/api/admin/avatars/upload', {
                method: 'POST',
                body: JSON.stringify({ name: name, unlockLevel: unlock, dataUrl: normalized.dataUrl }),
              });
              closeModal();
              await loadAvatars();
              setStatus(
                '上传完成 · ' +
                  (window.JmlAdminImageNormalize
                    ? window.JmlAdminImageNormalize.formatNormalizeStatus(normalized)
                    : '上传成功'),
                'ok',
              );
            } catch (e) {
              setStatus(e.message || '上传失败', 'err');
            }
          },
        },
      ],
    );
  }

  function normalizeUploadFile(file) {
    if (!window.JmlAdminImageNormalize || typeof window.JmlAdminImageNormalize.normalizeImageFile !== 'function') {
      return Promise.reject(new Error('图片处理模块未加载'));
    }
    return window.JmlAdminImageNormalize.normalizeImageFile(file, { size: 256, maxBytes: 80000 });
  }

  function openAvatarEditSelectedModal() {
    syncSelectedAvatarIdFromDom();
    var id = state.selectedAvatarId;
    if (!id) {
      setStatus('请先选择一个头像', 'err');
      return;
    }
    var item = state.avatars.find(function (x) { return x.id === id; });
    if (!item) return;
    openModal(
      '修改头像图片',
      '<div class="muted" style="margin:0 0 10px;">所选：<code>' + escapeHtml(item.name || item.id) + '</code></div>' +
        '<div class="jml-field"><input id="jml-avatar-replace-file" type="file" accept="image/*" /></div>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: '替换',
          primary: true,
          onClick: async function () {
            var fileInput = document.getElementById('jml-avatar-replace-file');
            var f = fileInput && fileInput.files && fileInput.files[0];
            if (!f) return;
            try {
              setStatus('第 1/2 步：正在读取并压缩图片（256×256）…', '');
              var normalized = await normalizeUploadFile(f);
              var kb = Math.max(1, Math.round((normalized.bytes || 0) / 1024));
              setStatus('第 2/2 步：压缩完成（约 ' + kb + 'KB），正在上传到服务器…', '');
              await apiFetch('/api/admin/avatars/' + encodeURIComponent(id) + '/replace-image', {
                method: 'POST',
                body: JSON.stringify({ dataUrl: normalized.dataUrl }),
              });
              closeModal();
              await loadAvatars();
              setStatus(
                '替换完成 · ' +
                  (window.JmlAdminImageNormalize
                    ? window.JmlAdminImageNormalize.formatNormalizeStatus(normalized)
                    : '替换成功'),
                'ok',
              );
            } catch (e) {
              setStatus(e.message || '替换失败', 'err');
            }
          },
        },
      ],
    );
  }

  function openAvatarMetaEditModal() {
    syncSelectedAvatarIdFromDom();
    var id = state.selectedAvatarId;
    if (!id) {
      setStatus('请先选择一个头像', 'err');
      return;
    }
    var item = state.avatars.find(function (x) { return x.id === id; });
    if (!item) return;
    openModal(
      '修改所选头像',
      fieldHtml('jml-avatar-meta-name', '头像名', '<input id="jml-avatar-meta-name" type="text" value="' + escapeHtml(item.name || '') + '" />') +
        fieldHtml('jml-avatar-meta-unlock', '解锁等级', '<input id="jml-avatar-meta-unlock" type="number" min="1" step="1" value="' + String(item.unlockLevel != null ? item.unlockLevel : 1) + '" />') +
        '<div class="jml-field"><label><input id="jml-avatar-meta-enabled" type="checkbox"' + (item.enabled !== false ? ' checked' : '') + ' /> 启用</label></div>' +
        '<div class="muted" style="margin-top:6px;">提示：保存后将立即写入服务器。</div>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: '保存',
          primary: true,
          onClick: async function () {
            var name = (document.getElementById('jml-avatar-meta-name').value || '').trim();
            var unlock = Math.max(1, Math.floor(Number(document.getElementById('jml-avatar-meta-unlock').value) || 1));
            var enabled = !!document.getElementById('jml-avatar-meta-enabled').checked;
            item.name = name || item.name;
            item.unlockLevel = unlock;
            item.enabled = enabled;
            closeModal();
            await saveAvatars();
          },
        },
      ],
    );
  }

  async function deleteSelectedAvatar() {
    syncSelectedAvatarIdFromDom();
    var id = state.selectedAvatarId;
    if (!id) {
      setStatus('请先选择一个头像', 'err');
      return;
    }
    var item = state.avatars.find(function (x) { return x.id === id; });
    openModal(
      '删除头像',
      '<div class="muted" style="margin:0;">确认删除 <code>' + escapeHtml((item && (item.name || item.id)) || id) + '</code>？</div>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: '删除',
          danger: true,
          onClick: async function () {
            try {
              setStatus('删除中…', '');
              await apiFetch('/api/admin/avatars/' + encodeURIComponent(id), { method: 'DELETE' });
              closeModal();
              state.selectedAvatarId = '';
              await loadAvatars();
            } catch (e) {
              setStatus(e.message || '删除失败', 'err');
            }
          },
        },
      ],
    );
  }

  function confirmInitAvatarsFromProfile() {
    openModal(
      '批量导入头像',
      '<div class="muted" style="margin:0 0 10px;line-height:1.55;">' +
        '请先把要导入的头像图片放到项目根目录的：<br/>' +
        '<code>pictures/profile/</code><br/>' +
        '支持 <code>png/jpg/jpeg/webp</code>。<br/>' +
        '<br/>' +
        '确认后系统会扫描该目录并把新图片导入到头像库（写入 <code>avatars.json</code> 并复制到 <code>avatar-assets</code>）。' +
      '</div>',
      [
        { label: '取消', onClick: closeModal },
        {
          label: '确认导入',
          primary: true,
          onClick: async function () {
            closeModal();
            setStatus('导入中…', '');
            try {
              await apiFetch('/api/admin/avatars/init-legacy', { method: 'POST' });
              await loadAvatars();
              setStatus('导入完成', 'ok');
            } catch (e) {
              setStatus(e.message || '导入失败', 'err');
            }
          },
        },
      ],
    );
  }

  async function doBackup() {
    try {
      var base = apiBase();
      if (!base) throw new Error('未配置 API');
      setStatus('正在打包备份（含图片资源，可能较慢）…', '');
      var url = base + '/api/admin/backup';
      var res = await fetch(url, { headers: { 'X-Admin-Pin': adminPin() } });
      if (!res.ok) throw new Error('备份失败：' + res.status);
      var blob = await res.blob();
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'jarvis-math-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
      setStatus('已下载备份（约 ' + Math.max(1, Math.round(blob.size / 1024)) + ' KB）', 'ok');
    } catch (e) {
      setStatus(e.message || '备份失败', 'err');
    }
  }

  function summarizeBackupKeys(json) {
    var keys = [];
    if (!json || typeof json !== 'object') return keys;
    [
      'users',
      'runs',
      'settings',
      'i18n',
      'feedback',
      'achievementsCatalog',
      'survivalRanking',
      'levelRanking',
      'primePerfectRanking',
      'divisibilityPerfectRanking',
      'avatars',
      'avatarAssets',
      'achievementAssets',
    ].forEach(function (k) {
      if (json[k] != null) keys.push(k);
    });
    return keys;
  }

  async function doRestore(file) {
    try {
      if (!file) return;
      setStatus('读取备份文件中…', '');
      var text = await file.text();
      var json = JSON.parse(text);
      var keys = summarizeBackupKeys(json);
      if (!keys.length) {
        setStatus('备份文件无可识别字段', 'err');
        return;
      }
      var ver = json.schemaVersion != null ? String(json.schemaVersion) : '1（旧版）';
      var msg =
        '将覆盖线上对应数据，是否继续？\n\n'
        + 'schema: ' + ver + '\n'
        + '将恢复：' + keys.join(', ') + '\n\n'
        + '建议确认这是近期备份。恢复后请刷新各 Tab；若含 runs，请再刷新全体常模。';
      if (!confirm(msg)) {
        setStatus('已取消恢复', '');
        return;
      }
      setStatus('恢复中…', '');
      var data = await apiFetch('/api/admin/restore', { method: 'POST', body: JSON.stringify(json) });
      var parts = ['已恢复'];
      if (data && Array.isArray(data.restored) && data.restored.length) {
        parts.push('写入：' + data.restored.join(', '));
      }
      if (data && Array.isArray(data.notes) && data.notes.length) {
        parts.push(data.notes.join('；'));
      }
      parts.push('请刷新各 Tab');
      setStatus(parts.join('。'), 'ok');
      loadUsers();
    } catch (e) {
      setStatus(e.message || '恢复失败', 'err');
    }
  }

  async function backfillMonthlyEverAccurateAll() {
    try {
      var msg =
        '将补齐月度快照热图继承（不重算热图）。\n\n' +
        '· 缺自然月：用上月完整热图副本\n' +
        '· 本月缺类：从上月拷入\n' +
        '· 并打 everAccurate（曾达标）与 bestAvgSec（历史最快均速）\n' +
        '默认补到上一完整自然月。\n\n' +
        '回填后请到报表对上月报点「重新生成」。是否继续？';
      if (!confirm(msg)) return;
      setStatus('补齐快照热图继承中…', '');
      var data = await apiFetch('/api/admin/maintenance/backfill-monthly-ever-accurate', {
        method: 'POST',
        body: '{}',
      });
      if (!data || data.ok !== true) throw new Error((data && data.error) || '回填失败');
      setStatus(
        '快照继承补齐完成：学员 ' +
          (data.usersScanned || 0) +
          ' · 新建月 ' +
          (data.monthsCreated || 0) +
          ' · 更新月 ' +
          (data.monthsUpdated || 0) +
          ' · 补类 ' +
          (data.categoriesFilled || 0) +
          ' · 新打标格 ' +
          (data.cellsNewlyTrue || 0) +
          (data.throughMonthKey ? ' · 至 ' + data.throughMonthKey : ''),
        'ok'
      );
    } catch (e) {
      setStatus(e.message || '回填失败', 'err');
    }
  }

  async function rebuildMonthlySnapshotsAll() {
    try {
      var msg =
        '将重建全体学员的月度能力快照（覆盖已有快照）。\n\n' +
        '热图：每月每类取末局，用截至该时刻的 runs 重算并覆盖。\n' +
        'progress：按该月末局 asOf 从 runs 倒推概览同口径水位。\n\n' +
        '学员多时可能较慢。操作前请先备份。是否继续？';
      if (!confirm(msg)) return;
      setStatus('重建全体月度快照中…', '');
      var data = await apiFetch('/api/admin/maintenance/rebuild-monthly-snapshots-testers', {
        method: 'POST',
        body: '{}',
      });
      if (!data || data.ok !== true) throw new Error((data && data.error) || '重建失败');
      var scanned = data.usersScanned != null ? data.usersScanned : data.testersScanned || 0;
      setStatus(
        '快照重建完成：学员 ' +
          scanned +
          ' · 写入月行 ' +
          (data.monthsWritten || 0) +
          ' · 类别块 ' +
          (data.categoryWrites || 0) +
          (data.errors && data.errors.length ? ' · 部分错误 ' + data.errors.length : ''),
        data.errors && data.errors.length ? 'err' : 'ok'
      );
    } catch (e) {
      setStatus(e.message || '重建失败', 'err');
    }
  }

  function formatDecreaseToLevelLines(data) {
    var rows = Array.isArray(data.decreaseToLevelOrdered) ? data.decreaseToLevelOrdered : [];
    if (!rows.length && data.decreaseToLevel && typeof data.decreaseToLevel === 'object') {
      rows = Object.keys(data.decreaseToLevel)
        .sort()
        .map(function (k) {
          return { level: k, count: data.decreaseToLevel[k] };
        });
    }
    if (!rows.length) return '（无降档）';
    return rows
      .map(function (row) {
        return row.level + ' × ' + row.count;
      })
      .join('，');
  }

  function formatL17UnlockBackfillStatus(data, applied) {
    return (
      (applied ? '训练解锁重算完成' : '训练解锁预览') +
      '：学员 ' +
      (data.usersScanned || 0) +
      ' · 改动 ' +
      (data.changedCount || 0) +
      ' · 补旗 ' +
      (data.flagFromRuns || 0) +
      ' · 升 ' +
      (data.unlockIncreased || 0) +
      ' · 降 ' +
      (data.unlockDecreased || 0) +
      ' · 修 tip ' +
      (data.tipFixed || 0) +
      ' · 降到：' +
      formatDecreaseToLevelLines(data)
    );
  }

  async function backfillPrimeCompositePlayed() {
    try {
      if (
        !confirm(
          '将预览：按 runs 重算全员质数合数「玩过/通关」索引。\n\n' +
            '玩过 = 至少一局 attempts≥10；通关 = cleared/perfect/score≥250。\n' +
            '不会立刻写盘。操作前请先备份。是否继续预览？'
        )
      ) {
        return;
      }
      setStatus('质数玩过重算预览中…', '');
      var preview = await apiFetch('/api/admin/maintenance/backfill-prime-composite-played', {
        method: 'POST',
        body: JSON.stringify({ dryRun: true }),
      });
      if (!preview || preview.ok !== true) {
        throw new Error((preview && preview.error) || '预览失败');
      }
      setStatus(
        (preview.dryRun ? '【预览】' : '【已写入】') +
          '质数玩过：变更 ' +
          (preview.changedCount || 0) +
          ' · 玩过 true→false ' +
          (preview.playedTrueToFalse || 0) +
          ' · false→true ' +
          (preview.playedFalseToTrue || 0) +
          ' · 通关旗修正 ' +
          (preview.clearedFixed || 0) +
          ' · 未变 ' +
          (preview.unchanged || 0),
        'ok'
      );
      if (!(preview.changedCount > 0)) return;
      if (
        !confirm(
          '预览需改 ' +
            preview.changedCount +
            ' 人\n玩过 true→false ' +
            (preview.playedTrueToFalse || 0) +
            ' · false→true ' +
            (preview.playedFalseToTrue || 0) +
            ' · 通关旗修正 ' +
            (preview.clearedFixed || 0) +
            '\n\n确认写盘？'
        )
      ) {
        return;
      }
      setStatus('质数玩过重算写入中…', '');
      var applied = await apiFetch('/api/admin/maintenance/backfill-prime-composite-played', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false }),
      });
      if (!applied || applied.ok !== true) {
        throw new Error((applied && applied.error) || '回填失败');
      }
      setStatus(
        '【已写入】质数玩过：变更 ' +
          (applied.changedCount || 0) +
          ' · 玩过 true→false ' +
          (applied.playedTrueToFalse || 0) +
          ' · false→true ' +
          (applied.playedFalseToTrue || 0) +
          ' · 通关旗修正 ' +
          (applied.clearedFixed || 0),
        'ok'
      );
    } catch (e) {
      setStatus(e.message || '回填失败', 'err');
    }
  }

  function formatArithShiftStatus(data, written) {
    if (data && data.alreadyDone) return '隐藏档下标迁移已做过，未再改写。';
    var s = (data && data.stats) || {};
    return (
      (written ? '【已写入】' : '【预览】') +
      '隐藏档下标迁移：用户 ' +
      (s.usersTouched || 0) +
      ' · runs 文件 ' +
      (s.runsTouched || 0) +
      ' · 局/近局 ' +
      (s.runRecordsShifted || 0) +
      ' · 错题 ' +
      (s.wrongShifted || 0) +
      ' · tip ' +
      (s.tipShifted || 0) +
      ' · 解锁抬顶 ' +
      (s.unlockRaised || 0) +
      ' · 任务单 ' +
      (s.plansTouched || 0) +
      ' · 月快照 ' +
      (s.snapshotsTouched || 0) +
      (s.settingsChanged ? ' · 课表将改' : '') +
      (data && data.backupPath ? ' · 备份 ' + data.backupPath : '')
    );
  }

  async function shiftArithHiddenIndex() {
    try {
      if (
        !confirm(
          '将预览：把旧训练隐藏档下标 16–18 迁到 17–19。\n\n' +
            '新 L17 留给减法。已开隐藏档的解锁记到新顶。\n' +
            '不会立刻写盘。操作前请先备份。是否继续预览？'
        )
      ) {
        return;
      }
      setStatus('隐藏档下标迁移预览中…', '');
      var preview = await apiFetch('/api/admin/maintenance/shift-arith-hidden-index', {
        method: 'POST',
        body: JSON.stringify({ dryRun: true }),
      });
      if (!preview || preview.ok !== true) {
        throw new Error((preview && preview.error) || '预览失败');
      }
      setStatus(formatArithShiftStatus(preview, false), 'ok');
      if (preview.alreadyDone) return;
      if (
        !confirm(
          formatArithShiftStatus(preview, false) + '\n\n确认写盘？写盘后不可自动撤销，只能靠备份恢复。'
        )
      ) {
        return;
      }
      setStatus('隐藏档下标迁移写入中…', '');
      var applied = await apiFetch('/api/admin/maintenance/shift-arith-hidden-index', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false }),
      });
      if (!applied || applied.ok !== true) {
        throw new Error((applied && applied.error) || '迁移失败');
      }
      setStatus(formatArithShiftStatus(applied, true), 'ok');
    } catch (e) {
      setStatus(e.message || '迁移失败', 'err');
    }
  }

  async function backfillTrainingL17Unlock() {
    try {
      if (
        !confirm(
          '将预览：按证据重算全员训练 unlockedMax（只升不降）。\n\n' +
            'L16 通关只认本关 cleared 局；L16+ 错≤1 可抬到隐藏档顶。已有水位保留。不再用 tip=-1。\n' +
            '不会立刻写盘。操作前请先备份。是否继续预览？'
        )
      ) {
        return;
      }
      setStatus('训练解锁重算预览中…', '');
      var preview = await apiFetch('/api/admin/maintenance/backfill-training-l17-unlock', {
        method: 'POST',
        body: JSON.stringify({ dryRun: true }),
      });
      if (!preview || preview.ok !== true) {
        throw new Error((preview && preview.error) || '预览失败');
      }
      setStatus(formatL17UnlockBackfillStatus(preview, false), 'ok');
      if (!(preview.changedCount > 0)) return;
      var decLines = formatDecreaseToLevelLines(preview);
      if (
        !confirm(
          '预览需改 ' +
            preview.changedCount +
            ' 人\n' +
            '升 ' +
            (preview.unlockIncreased || 0) +
            ' · 降 ' +
            (preview.unlockDecreased || 0) +
            ' · 补旗 ' +
            (preview.flagFromRuns || 0) +
            ' · 修 tip ' +
            (preview.tipFixed || 0) +
            '\n\n降到各等级：\n' +
            decLines +
            '\n\n确认写盘？'
        )
      ) {
        return;
      }
      setStatus('训练解锁重算写入中…', '');
      var applied = await apiFetch('/api/admin/maintenance/backfill-training-l17-unlock', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false }),
      });
      if (!applied || applied.ok !== true) {
        throw new Error((applied && applied.error) || '回填失败');
      }
      setStatus(formatL17UnlockBackfillStatus(applied, true), 'ok');
    } catch (e) {
      setStatus(e.message || '回填失败', 'err');
    }
  }

  var I18N_GROUP_ORDER = [
    'login',
    'home',
    'dailyTasks',
    'game',
    'stats',
    'ranking',
    'wrongbook',
    'wrongPractice',
    'expand',
    'dec',
    'div',
    'fm',
    'ps',
    'prime',
    'memoryTraining',
    'monthlyReport',
    'avatar',
    'modal',
    'toast',
    'recent',
    'grade',
    'lang',
    'softkbd',
    'mode',
    'display',
    'guest',
    'trial',
    'error',
    'api',
    'dev',
  ];

  var I18N_GROUP_LABELS = {
    login: '登录注册',
    home: '首页',
    dailyTasks: '每日任务',
    game: '对局',
    stats: '数据统计',
    ranking: '排行榜',
    wrongbook: '错题本',
    wrongPractice: '错题练习',
    expand: '拆括号',
    dec: '小数运算',
    div: '整除',
    fm: '因数倍数',
    ps: '平方数',
    prime: '质数合数',
    memoryTraining: '记忆训练',
    monthlyReport: '月度报告',
    avatar: '头像',
    modal: '弹窗',
    toast: '提示条',
    recent: '最近记录',
    grade: '年级',
    lang: '语言',
    softkbd: '数字键盘',
    mode: '进行中模式名',
    display: '显示名',
    guest: '游客',
    trial: '试用',
    error: '通用错误',
    api: '接口提示',
    dev: '开发提示',
  };

  var I18N_SUBGROUP_LABELS = {
    'dailyTasks.badge': '结果徽章',
    'dailyTasks.done': '全部完成',
    'dailyTasks.goal': '任务目标',
    'dailyTasks.grade': '选择年级',
    'dailyTasks.label': '任务名称',
    'dailyTasks.over': '任务结算',
    'dailyTasks.preview': '开打前预览',
    'dailyTasks.prog': '进度文字',
    'dec.level': '关卡说明',
    'div.level': '关卡说明',
    'expand.choice': '选项',
    'expand.end': '结算页',
    'expand.go': '过程提示',
    'expand.level': '关卡说明',
    'expand.result': '本局结果',
    'expand.th': '记录表头',
    'expand.ui': '界面',
    'fm.level': '关卡说明',
    'game.answer': '作答区',
    'game.btn': '按钮',
    'game.celebrate': '通关庆祝',
    'game.display': '数字格式',
    'game.feedback': '对错反馈',
    'game.over': '本局结束',
    'game.runDraft': '未完成局',
    'game.status': '局内状态',
    'game.subtitle': '模式说明',
    'game.timer': '计时',
    'game.training': '训练模式',
    'home.avatar': '头像',
    'home.badge': '角标',
    'home.btn': '按钮',
    'home.coach': '新手引导',
    'home.contact': '联系我们',
    'home.group': '模式分组',
    'home.guide': '游戏说明入口',
    'home.menu': '菜单',
    'home.mode': '模式名称',
    'home.playerLevel': '等级条',
    'home.score': '积分',
    'home.soon': '未开放提示',
    'login.error': '错误提示',
    'login.password': '密码框',
    'login.register': '注册',
    'login.username': '用户名框',
    'memoryTraining.end': '结算页',
    'memoryTraining.fail': '出题失败',
    'memoryTraining.feedback': '对错反馈',
    'memoryTraining.kind': '训练种类',
    'memoryTraining.level': '关卡名',
    'memoryTraining.prestart': '开打前',
    'memoryTraining.prompt': '作答提示',
    'memoryTraining.status': '局内状态',
    'memoryTraining.th': '记录表头',
    'modal.nickname': '修改昵称',
    'modal.password': '修改密码',
    'mode.running': '进行中',
    'prime.btn': '按钮',
    'prime.header': '题头',
    'ps.level': '关卡说明',
    'ranking.demo': '示例数据',
    'ranking.gate': '上榜门槛',
    'ranking.hint': '榜单说明',
    'ranking.th': '表头',
    'recent.th': '表头',
    'recent.title': '标题',
    'stats.cat': '分类名',
    'stats.chart': '图表',
    'stats.heat': '热图',
    'stats.level': '难度选择',
    'stats.report': '报表标题',
    'stats.th': '表头',
    'stats.training': '训练选关',
    'wrongbook.tab': '分类页签',
  };

  var I18N_THIRD_LABELS = {
    'home.contact.category': '反馈分类',
    'home.coach.grade': '选年级',
    'home.coach.level': '先闯关',
    'home.coach.tasks': '每日任务',
    'game.runDraft.mode': '模式名',
    'ranking.hint.combo': '连击榜',
    'ranking.hint.score': '等级榜',
    'ranking.hint.survival': '生存榜',
    'ranking.hint.levelClear': '闯关达人',
    'ranking.hint.prime': '质数达人',
    'ranking.hint.divisibility': '整除达人加载',
    'ranking.hint.divisibilityPerfect': '整除达人',
    'ranking.hint.streak': '耐力榜',
    'ranking.hint.taskMaster': '任务达人',
    'ranking.hint.tabLoading': '切换榜单加载中',
    'stats.heat.legend': '图例',
    'stats.training.reason': '选关原因',
  };

  var i18nOpenMap = {};
  var i18nEditorBound = false;

  function i18nMaps() {
    if (!state.i18n || typeof state.i18n !== 'object') {
      state.i18n = { zhHant: {}, en: {} };
    }
    if (!state.i18n.zhHant || typeof state.i18n.zhHant !== 'object') state.i18n.zhHant = {};
    if (!state.i18n.en || typeof state.i18n.en !== 'object') state.i18n.en = {};
    return state.i18n;
  }

  function i18nAllKeys() {
    var maps = i18nMaps();
    var seen = {};
    Object.keys(maps.zhHant).forEach(function (k) {
      seen[k] = true;
    });
    Object.keys(maps.en).forEach(function (k) {
      seen[k] = true;
    });
    return Object.keys(seen).sort();
  }

  function i18nPreview(text, fallback) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) s = String(fallback || '');
    if (s.length > 48) s = s.slice(0, 48) + '…';
    return s;
  }

  function i18nGroupLabel(id) {
    return I18N_GROUP_LABELS[id] || id;
  }

  function i18nSubgroupLabel(groupId, subId, sampleKey) {
    var mapped = I18N_SUBGROUP_LABELS[groupId + '.' + subId];
    if (mapped) return mapped;
    var maps = i18nMaps();
    var exact = maps.zhHant[groupId + '.' + subId];
    if (exact) return i18nPreview(exact, subId);
    if (sampleKey && maps.zhHant[sampleKey]) return i18nPreview(maps.zhHant[sampleKey], subId);
    return subId;
  }

  function i18nThirdLabel(prefix, sampleKey) {
    var mapped = I18N_THIRD_LABELS[prefix];
    if (mapped) return mapped;
    var maps = i18nMaps();
    if (maps.zhHant[prefix]) return i18nPreview(maps.zhHant[prefix], prefix);
    if (sampleKey && maps.zhHant[sampleKey]) return i18nPreview(maps.zhHant[sampleKey], prefix);
    return prefix.split('.').pop();
  }

  function makeI18nFold(tagClass, foldId, title, count) {
    var fold = document.createElement('details');
    fold.className = tagClass;
    fold.setAttribute('data-fold', foldId);
    if (i18nOpenMap[foldId]) fold.open = true;
    var sum = document.createElement('summary');
    sum.textContent = title + '（' + count + '）';
    fold.appendChild(sum);
    var body = document.createElement('div');
    body.className = 'jml-i18n-fold-body';
    fold.appendChild(body);
    return { fold: fold, body: body };
  }

  function makeI18nLeaf(key) {
    var maps = i18nMaps();
    var zh = maps.zhHant[key] != null ? String(maps.zhHant[key]) : '';
    var en = maps.en[key] != null ? String(maps.en[key]) : '';
    var fold = document.createElement('details');
    fold.className = 'jml-i18n-leaf-fold';
    fold.setAttribute('data-fold', 'leaf:' + key);
    fold.setAttribute('data-i18n-leaf', key);
    if (i18nOpenMap['leaf:' + key]) fold.open = true;
    var sum = document.createElement('summary');
    var title = document.createElement('span');
    title.className = 'jml-i18n-leaf-title';
    title.textContent = i18nPreview(zh, key);
    var keyEl = document.createElement('span');
    keyEl.className = 'jml-i18n-leaf-key';
    keyEl.textContent = key;
    sum.appendChild(title);
    sum.appendChild(keyEl);
    fold.appendChild(sum);

    var fields = document.createElement('div');
    fields.className = 'jml-i18n-leaf-fields';
    [
      { lang: 'zhHant', label: '繁體中文', value: zh },
      { lang: 'en', label: 'English', value: en },
    ].forEach(function (item) {
      var wrap = document.createElement('label');
      wrap.className = 'jml-i18n-leaf-field';
      wrap.appendChild(document.createTextNode(item.label));
      var ta = document.createElement('textarea');
      ta.setAttribute('data-i18n-key', key);
      ta.setAttribute('data-i18n-lang', item.lang);
      ta.spellcheck = false;
      ta.value = item.value;
      ta.rows = item.value.indexOf('\n') >= 0 || item.value.length > 60 ? 4 : 2;
      wrap.appendChild(ta);
      fields.appendChild(wrap);
    });
    fold.appendChild(fields);
    return fold;
  }

  function appendI18nLeaves(parent, keys) {
    keys.forEach(function (key) {
      parent.appendChild(makeI18nLeaf(key));
    });
  }

  function renderI18nEditor() {
    var root = document.getElementById('jml-i18n-root');
    if (!root) return;
    bindI18nEditorEvents();
    root.innerHTML = '';
    var keys = i18nAllKeys();
    if (!keys.length) {
      var empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = '还没有文案。';
      root.appendChild(empty);
      return;
    }

    var tree = {};
    keys.forEach(function (key) {
      var parts = key.split('.');
      var g1 = parts[0] || key;
      if (!tree[g1]) tree[g1] = { leaves: [], groups: {} };
      if (parts.length <= 2) {
        tree[g1].leaves.push(key);
        return;
      }
      var g2 = parts[1];
      if (!tree[g1].groups[g2]) tree[g1].groups[g2] = { leaves: [], groups: {} };
      if (parts.length === 3) {
        tree[g1].groups[g2].leaves.push(key);
        return;
      }
      var g3 = parts[2];
      if (!tree[g1].groups[g2].groups[g3]) tree[g1].groups[g2].groups[g3] = [];
      tree[g1].groups[g2].groups[g3].push(key);
    });

    var groupIds = Object.keys(tree);
    groupIds.sort(function (a, b) {
      var ia = I18N_GROUP_ORDER.indexOf(a);
      var ib = I18N_GROUP_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      if (ia !== ib) return ia - ib;
      return a < b ? -1 : a > b ? 1 : 0;
    });

    groupIds.forEach(function (g1) {
      var node = tree[g1];
      var count =
        node.leaves.length +
        Object.keys(node.groups).reduce(function (sum, g2) {
          var sub = node.groups[g2];
          return (
            sum +
            sub.leaves.length +
            Object.keys(sub.groups).reduce(function (n, g3) {
              return n + sub.groups[g3].length;
            }, 0)
          );
        }, 0);
      var made = makeI18nFold('jml-i18n-fold', 'g1:' + g1, i18nGroupLabel(g1), count);
      appendI18nLeaves(made.body, node.leaves);
      Object.keys(node.groups)
        .sort()
        .forEach(function (g2) {
          var sub = node.groups[g2];
          var thirdIds = Object.keys(sub.groups);
          var subCount =
            sub.leaves.length +
            thirdIds.reduce(function (n, g3) {
              return n + sub.groups[g3].length;
            }, 0);
          var sample = sub.leaves[0] || (thirdIds[0] && sub.groups[thirdIds[0]][0]) || '';
          var subMade = makeI18nFold(
            'jml-i18n-subfold',
            'g2:' + g1 + '.' + g2,
            i18nSubgroupLabel(g1, g2, sample),
            subCount
          );
          appendI18nLeaves(subMade.body, sub.leaves);
          thirdIds.sort().forEach(function (g3) {
            var leafKeys = sub.groups[g3];
            var thirdMade = makeI18nFold(
              'jml-i18n-subfold',
              'g3:' + g1 + '.' + g2 + '.' + g3,
              i18nThirdLabel(g1 + '.' + g2 + '.' + g3, leafKeys[0]),
              leafKeys.length
            );
            appendI18nLeaves(thirdMade.body, leafKeys);
            subMade.body.appendChild(thirdMade.fold);
          });
          made.body.appendChild(subMade.fold);
        });
      root.appendChild(made.fold);
    });
  }

  function bindI18nEditorEvents() {
    var root = document.getElementById('jml-i18n-root');
    if (!root || i18nEditorBound) return;
    i18nEditorBound = true;
    root.addEventListener(
      'toggle',
      function (e) {
        var fold = e.target;
        if (!fold || fold.tagName !== 'DETAILS') return;
        var id = fold.getAttribute('data-fold');
        if (!id) return;
        i18nOpenMap[id] = !!fold.open;
      },
      true
    );
    root.addEventListener('input', function (e) {
      var ta = e.target;
      if (!ta || ta.tagName !== 'TEXTAREA') return;
      var key = ta.getAttribute('data-i18n-key');
      var lang = ta.getAttribute('data-i18n-lang');
      if (!key || !lang) return;
      var maps = i18nMaps();
      if (!maps[lang]) maps[lang] = {};
      maps[lang][key] = ta.value;
      if (lang === 'zhHant') {
        var leaf = ta.closest('[data-i18n-leaf]');
        var title = leaf && leaf.querySelector('.jml-i18n-leaf-title');
        if (title) title.textContent = i18nPreview(ta.value, key);
      }
    });
  }

  async function loadI18n() {
    setStatus('加载文案中…', '');
    try {
      var data = await apiFetch('/api/admin/i18n', { method: 'GET' });
      state.i18n = data && data.i18n ? data.i18n : { zhHant: {}, en: {} };
      renderI18nEditor();
      setStatus('文案已加载', 'ok');
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  async function saveI18n() {
    var maps = i18nMaps();
    setStatus('保存文案中…', '');
    try {
      var payload = { i18n: { zhHant: maps.zhHant || {}, en: maps.en || {} } };
      var data = await apiFetch('/api/admin/i18n', { method: 'PUT', body: JSON.stringify(payload) });
      state.i18n = data && data.i18n ? data.i18n : payload.i18n;
      renderI18nEditor();
      setStatus('文案已保存', 'ok');
    } catch (e) {
      setStatus(e.message || '保存失败', 'err');
    }
  }

  function fillGameGuideForm(guide, fromDefault) {
    var g = guide || {};
    var titles = g.titleByLang || {};
    var bodies = g.bodyByLang || {};
    var titleZh = document.getElementById('jml-game-guide-title-zh');
    var titleEn = document.getElementById('jml-game-guide-title-en');
    var bodyZh = document.getElementById('jml-game-guide-body-zh');
    var bodyEn = document.getElementById('jml-game-guide-body-en');
    var meta = document.getElementById('jml-game-guide-meta');
    if (titleZh) titleZh.value = titles.zhHant || '';
    if (titleEn) titleEn.value = titles.en || '';
    if (bodyZh) bodyZh.value = bodies.zhHant || '';
    if (bodyEn) bodyEn.value = bodies.en || '';
    if (meta) {
      var parts = [];
      parts.push(fromDefault ? '当前：内置默认稿（尚未自定义）' : '当前：已保存自定义稿');
      if (g.updatedAt) {
        try {
          parts.push('更新于 ' + new Date(g.updatedAt).toLocaleString());
        } catch (e) {}
      }
      meta.textContent = ' · ' + parts.join(' · ');
    }
  }

  async function loadGameGuide() {
    setStatus('加载游戏说明…', '');
    try {
      var data = await apiFetch('/api/admin/game-guide', { method: 'GET' });
      fillGameGuideForm(data && data.guide, !!(data && data.fromDefault));
      setStatus(data && data.fromDefault ? '已加载默认游戏说明' : '游戏说明已加载', 'ok');
    } catch (e) {
      setStatus(e.message || '加载失败', 'err');
    }
  }

  async function saveGameGuide() {
    var titleZh = document.getElementById('jml-game-guide-title-zh');
    var titleEn = document.getElementById('jml-game-guide-title-en');
    var bodyZh = document.getElementById('jml-game-guide-body-zh');
    var bodyEn = document.getElementById('jml-game-guide-body-en');
    var payload = {
      titleByLang: {
        zhHant: titleZh ? titleZh.value : '',
        en: titleEn ? titleEn.value : '',
      },
      bodyByLang: {
        zhHant: bodyZh ? bodyZh.value : '',
        en: bodyEn ? bodyEn.value : '',
      },
    };
    setStatus('保存游戏说明…', '');
    try {
      var data = await apiFetch('/api/admin/game-guide', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      fillGameGuideForm(data && data.guide, false);
      setStatus('游戏说明已保存', 'ok');
    } catch (e) {
      setStatus(e.message || '保存失败', 'err');
    }
  }

  async function resetGameGuide() {
    if (!window.confirm('恢复内置默认稿？将删除服务器上的自定义 game-guide.json。')) return;
    setStatus('恢复默认游戏说明…', '');
    try {
      var data = await apiFetch('/api/admin/game-guide/reset', {
        method: 'POST',
        body: '{}',
      });
      fillGameGuideForm(data && data.guide, true);
      setStatus('已恢复默认游戏说明', 'ok');
    } catch (e) {
      setStatus(e.message || '恢复失败', 'err');
    }
  }

  function renderAdminVersion() {
    var el = document.getElementById('jml-admin-version');
    if (!el) return;
    var rev =
      typeof window.JML_ADMIN_STATIC_REV === 'string' && window.JML_ADMIN_STATIC_REV
        ? window.JML_ADMIN_STATIC_REV
        : '?';
    var ver =
      typeof window.JML_APP_VERSION === 'string' && window.JML_APP_VERSION
        ? window.JML_APP_VERSION
        : 'v?';
    var build =
      typeof window.JML_BUILD_ID === 'string' && window.JML_BUILD_ID
        ? window.JML_BUILD_ID
        : '';
    el.textContent = '管理端 static-' + rev + ' · ' + ver + (build ? ' · ' + build : '');
  }

  function bindEvents() {
    document.querySelectorAll('.jml-tab').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-tab');
        switchTab(id);
        if (id === 'accounts') loadUsers();
        if (id === 'levels') loadLevels();
        if (id === 'avatars') loadAvatars();
        if (id === 'i18n') loadI18n();
        if (id === 'gameGuide') loadGameGuide();
        if (id === 'feedback') loadFeedback();
        if (id === 'worksheet' && typeof JmlAdminWorksheet !== 'undefined') JmlAdminWorksheet.init();
      });
    });

    var createBtn = document.getElementById('jml-btn-create-user');
    if (createBtn) createBtn.addEventListener('click', openCreateUserModal);
    var refreshBtn = document.getElementById('jml-btn-refresh-users');
    if (refreshBtn) refreshBtn.addEventListener('click', loadUsers);
    var bulkGradeBtn = document.getElementById('jml-btn-bulk-upgrade-grade');
    if (bulkGradeBtn) bulkGradeBtn.addEventListener('click', bulkUpgradeGrades);
    var refreshFeedbackBtn = document.getElementById('jml-btn-refresh-feedback');
    if (refreshFeedbackBtn) refreshFeedbackBtn.addEventListener('click', loadFeedback);
    var feedbackUnreadOnly = document.getElementById('jml-feedback-unread-only');
    if (feedbackUnreadOnly) {
      feedbackUnreadOnly.addEventListener('change', function () {
        state.feedbackUnreadOnly = !!feedbackUnreadOnly.checked;
        renderFeedbackTable();
      });
    }

    document.querySelectorAll('.jml-user-table th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var k = th.getAttribute('data-sort');
        if (!k) return;
        if (state.sortKey === k) {
          state.sortDir *= -1;
        } else {
          state.sortKey = k;
          state.sortDir = -1;
        }
        renderUsersTable();
      });
    });

    var saveLevelsBtn = document.getElementById('jml-btn-save-levels');
    if (saveLevelsBtn) saveLevelsBtn.addEventListener('click', saveLevels);
    var resetLevelsBtn = document.getElementById('jml-btn-reset-levels');
    if (resetLevelsBtn) resetLevelsBtn.addEventListener('click', resetLevelsToDefaults);

    var avatarInitBtn = document.getElementById('jml-btn-avatar-init');
    if (avatarInitBtn) avatarInitBtn.addEventListener('click', confirmInitAvatarsFromProfile);
    var avatarUploadBtn = document.getElementById('jml-btn-avatar-upload');
    if (avatarUploadBtn) avatarUploadBtn.addEventListener('click', openAvatarUploadModal);
    var avatarEditBtn = document.getElementById('jml-btn-avatar-edit-selected');
    if (avatarEditBtn) avatarEditBtn.addEventListener('click', openAvatarMetaEditModal);
    var avatarReplaceBtn = document.getElementById('jml-btn-avatar-replace-selected');
    if (avatarReplaceBtn) avatarReplaceBtn.addEventListener('click', openAvatarEditSelectedModal);
    var avatarDeleteBtn = document.getElementById('jml-btn-avatar-delete-selected');
    if (avatarDeleteBtn) avatarDeleteBtn.addEventListener('click', deleteSelectedAvatar);

    // 头像变更只通过命令保存（避免误操作/忘记保存）

    var backupBtn = document.getElementById('jml-btn-backup');
    if (backupBtn) backupBtn.addEventListener('click', doBackup);
    var restoreBtn = document.getElementById('jml-btn-restore');
    var restoreInput = document.getElementById('jml-restore-file');
    if (restoreBtn && restoreInput) {
      restoreBtn.addEventListener('click', function () { restoreInput.click(); });
      restoreInput.addEventListener('change', function () {
        var f = restoreInput.files && restoreInput.files[0];
        restoreInput.value = '';
        doRestore(f);
      });
    }

    var backfillEverAccurateBtn = document.getElementById('jml-btn-backfill-monthly-ever-accurate');
    if (backfillEverAccurateBtn) {
      backfillEverAccurateBtn.addEventListener('click', backfillMonthlyEverAccurateAll);
    }
    var rebuildMonthlySnapshotsBtn = document.getElementById('jml-btn-rebuild-monthly-snapshots');
    if (rebuildMonthlySnapshotsBtn) {
      rebuildMonthlySnapshotsBtn.addEventListener('click', rebuildMonthlySnapshotsAll);
    }
    var shiftArithBtn = document.getElementById('jml-btn-shift-arith-hidden-index');
    if (shiftArithBtn) {
      shiftArithBtn.addEventListener('click', shiftArithHiddenIndex);
    }
    var backfillL17UnlockBtn = document.getElementById('jml-btn-backfill-training-l17-unlock');
    if (backfillL17UnlockBtn) {
      backfillL17UnlockBtn.addEventListener('click', backfillTrainingL17Unlock);
    }
    var backfillPrimePlayedBtn = document.getElementById('jml-btn-backfill-prime-played');
    if (backfillPrimePlayedBtn) {
      backfillPrimePlayedBtn.addEventListener('click', backfillPrimeCompositePlayed);
    }
    var loadI18nBtn = document.getElementById('jml-btn-load-i18n');
    if (loadI18nBtn) loadI18nBtn.addEventListener('click', loadI18n);
    var saveI18nBtn = document.getElementById('jml-btn-save-i18n');
    if (saveI18nBtn) saveI18nBtn.addEventListener('click', saveI18n);
    var loadGameGuideBtn = document.getElementById('jml-btn-load-game-guide');
    if (loadGameGuideBtn) loadGameGuideBtn.addEventListener('click', loadGameGuide);
    var saveGameGuideBtn = document.getElementById('jml-btn-save-game-guide');
    if (saveGameGuideBtn) saveGameGuideBtn.addEventListener('click', saveGameGuide);
    var resetGameGuideBtn = document.getElementById('jml-btn-reset-game-guide');
    if (resetGameGuideBtn) resetGameGuideBtn.addEventListener('click', resetGameGuide);

    if (modal) {
      modal.addEventListener('click', function (e) {
        if (e.target === modal) closeModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeModal();
    });
  }

  window.JmlAdminPanel = {
    init: function () {
      renderAdminVersion();
      showApiWarning();
      bindEvents();
      if (typeof JmlAdminWorksheet !== 'undefined') JmlAdminWorksheet.init();
      if (typeof JmlAdminAchievements !== 'undefined') JmlAdminAchievements.init();
      if (typeof JmlAdminTraffic !== 'undefined') JmlAdminTraffic.init();
      // 默认加载账号列表；并行拉取反馈未读角标
      loadUsers();
      refreshFeedbackUnreadBadge();
    },
  };
})();

