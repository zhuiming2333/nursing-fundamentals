/* 护理学导论 · 学习站  app.js */
(function () {
  'use strict';

  var D = window.NURSING || {};
  var CHAPTERS = D.chapters || [];
  var UNDER = D.understand || {};
  var LECS = D.lectures || {};
  var QUIZ = D.quiz || [];
  var FILL = D.fill || [];
  var SHORT = D.short || [];
  var TABLES = D.tables || [];
  var MNEM = D.mnemonics || [];

  /* ---------- 存储 ---------- */
  var LS = 'nursing.v1';
  var S = loadStore();

  function loadStore() {
    var base = { srs: {}, days: {}, prefs: { theme: 'light', newPerDay: 20 }, mk: {}, last: null, wrong: {} };
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return base;
      var o = JSON.parse(raw);
      base.srs = o.srs || {};
      base.days = o.days || {};
      base.prefs = Object.assign(base.prefs, o.prefs || {});
      base.mk = o.mk || {};
      base.last = o.last || null;
      base.wrong = o.wrong || {};
      return base;
    } catch (e) { return base; }
  }
  function save() {
    try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  }
  function dayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function bump(kind) {
    var k = dayKey();
    if (!S.days[k]) S.days[k] = { r: 0, q: 0 };
    if (kind === 'r') S.days[k].r++;
    if (kind === 'q') S.days[k].q++;
  }
  function streak() {
    var n = 0, d = new Date();
    for (var i = 0; i < 400; i++) {
      var k = dayKey(d);
      var v = S.days[k];
      if (v && (v.r + v.q) > 0) { n++; d.setDate(d.getDate() - 1); }
      else if (i === 0) { d.setDate(d.getDate() - 1); }
      else break;
    }
    return n;
  }

  /* ---------- 索引 ---------- */
  var ALL = [], BYID = {}, CHOF = {};
  CHAPTERS.forEach(function (ch) {
    var list = UNDER[ch.id] || [];
    CHOF[ch.id] = { id: ch.id, title: ch.title, cards: list };
    list.forEach(function (c, i) {
      c.ch = c.ch || ch.id;
      c.idx = i;
      ALL.push(c);
      BYID[c.id] = c;
    });
  });

  var BYQUIZ = {};
  QUIZ.forEach(function (q) { BYQUIZ[q.id] = q; });

  var IV = [0.007, 1, 3, 7, 16, 35];
  function st(id) {
    var c = S.srs[id];
    if (!c || !c.n) return { b: 0, n: 0, d: 0, lvl: 0 };
    var lvl = c.b >= 3 ? 2 : (c.b > 0 ? 1 : 0);
    return { b: c.b, n: c.n, d: c.d, lvl: lvl };
  }
  function isDue(id) {
    var c = S.srs[id];
    return c && c.n > 0 && c.d <= Date.now();
  }
  function isNew(id) { return !S.srs[id] || !S.srs[id].n; }
  function mastered() { return ALL.filter(function (c) { var s = st(c.id); return s.lvl === 2; }).length; }
  function rateCard(id, lvl) {
    var c = S.srs[id] || (S.srs[id] = { b: 0, d: 0, n: 0 });
    var now = Date.now();
    if (lvl === 0) { c.b = 0; c.d = now + 600000; }
    else if (lvl === 1) { c.b = c.b >= 3 ? 2 : 1; c.d = now + 86400000; }
    else { c.b = Math.min(5, (c.b || 0) + 1); c.d = now + IV[c.b] * 86400000; }
    c.n = (c.n || 0) + 1; c.t = now;
    bump('r'); save();
  }

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._tm); t._tm = setTimeout(function () { t.classList.remove('on'); }, 1800);
  }
  function go(path) {
    if (location.hash === '#' + path) render();
    else location.hash = path;
  }
  function chTitle(id) { return (CHOF[id] || {}).title || id; }
  function chapNo(id) { var i = CHAPTERS.findIndex(function (c) { return c.id === id; }); return i < 0 ? '' : ('0' + (i + 1)).slice(-2); }

  /* ---------- 顶部 ---------- */
  function paintTop() {
    var m = mastered(), total = ALL.length || 1;
    var pct = Math.round(m / total * 100);
    $('#mcount').textContent = m + ' / ' + total;
    var fg = $('#ringfg');
    if (fg) fg.setAttribute('style', 'stroke-dasharray:100;stroke-dashoffset:' + (100 - pct));
    $('#ringtx').textContent = pct + '%';
    var due = ALL.filter(function (c) { return isDue(c.id); }).length;
    $('#hstat').textContent = due > 0 ? ('待复习 ' + due) : '今日已清空';
  }
  function paintTabs(route) {
    var tabs = document.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      var p = tabs[i].getAttribute('data-path');
      var on = route === p || (p !== '/home' && route.indexOf(p) === 0) || (p === '/home' && (route.indexOf('/ch/') === 0 || route.indexOf('/k/') === 0));
      tabs[i].classList.toggle('on', on);
    }
  }

  /* ---------- 首页 ---------- */
  function viewHome() {
    var m = mastered(), total = ALL.length;
    var today = S.days[dayKey()] || { r: 0, q: 0 };
    var due = ALL.filter(function (c) { return isDue(c.id); }).length;
    var h = [];
    h.push('<div class="eyebrow">知识型记忆系统 · 10 章 · ' + total + ' 个考点</div>');
    h.push('<h1 class="hero">把这一门课，<em>背成自己的</em></h1>');
    h.push('<p class="lede">每个考点拆成五块：一句话说清是什么、为什么是这样、一个具体场面、一个记忆钩子、考场怎么踩分。先读懂，再靠间隔重复刷到不忘，最后用练习验伤。</p>');
    h.push('<button class="sprint" data-act="go" data-arg="/crash"><span class="sk">考前冲刺</span><span class="st">119 条考点，一遍扫完</span><span class="sa">→</span></button>');
    h.push('<div class="stats">');
    h.push('<div class="stat"><b>' + total + '</b><span>考点总数</span></div>');
    h.push('<div class="stat"><b>' + m + '</b><span>已掌握</span></div>');
    h.push('<div class="stat"><b>' + (today.r + today.q) + '</b><span>今日已学</span></div>');
    h.push('<div class="stat"><b>' + (streak() || 0) + '</b><span>连续天数</span></div>');
    h.push('</div>');

    if (S.last && BYID[S.last.id]) {
      var lc = BYID[S.last.id];
      h.push('<button class="btn primary" data-act="go" data-arg="/k/' + lc.id + '" style="margin-bottom:8px">继续上次：' + esc(lc.q) + ' →</button>');
    }

    h.push('<div class="sect-h"><h2>按章读</h2><i></i><span>每章 ' + (CHAPTERS.length ? Math.round(total / CHAPTERS.length) : 0) + ' 个左右</span></div>');
    h.push('<div class="chaps">');
    CHAPTERS.forEach(function (ch) {
      var list = CHOF[ch.id].cards;
      var mm = list.filter(function (c) { return st(c.id).lvl === 2; }).length;
      var pct = list.length ? Math.round(mm / list.length * 100) : 0;
      h.push('<button class="chap" data-act="go" data-arg="/ch/' + ch.id + '">');
      h.push('<span class="num">' + chapNo(ch.id) + '</span>');
      h.push('<div class="ct">' + esc(ch.title) + '</div>');
      h.push('<div class="cm"><span>' + list.length + ' 个考点</span><b>' + mm + '/' + list.length + '</b></div>');
      h.push('<div class="bar"><i style="width:' + pct + '%"></i></div>');
      h.push('</button>');
    });
    h.push('</div>');

    h.push('<div class="sect-h"><h2>怎么用</h2><i></i></div>');
    h.push('<div class="note" style="border-style:solid;border-radius:12px;padding:16px 18px;background:var(--paper-2);box-shadow:var(--shadow)">');
    h.push('<b style="color:var(--ink)">① 读懂</b> 进任意一章，把考点卡从头看一遍，重点看「为什么」和「例子」——理解过的内容，记得住。<br>');
    h.push('<b style="color:var(--ink)">② 复习</b> 每天点「今日复习」，按记忆情况三档打分。说「记得」的会越推越远，说「不记得」的当天再来一遍。<br>');
    h.push('<b style="color:var(--ink)">③ 练习</b> 选择题、填空题、简答题各刷一轮，做错的当场看解析，记下来的再回卡片补。');
    h.push('</div>');
    return h.join('');
  }

  /* ---------- 章节 ---------- */
  function viewChapter(cid) {
    var ch = CHOF[cid];
    if (!ch) return '<div class="empty"><h3>这一章还没内容</h3></div>';
    var list = ch.cards;
    var mm = list.filter(function (c) { return st(c.id).lvl === 2; }).length;
    var h = [];
    h.push('<button class="back" data-act="go" data-arg="/home">← 全部章节</button>');
    h.push('<div class="chhead"><h1>' + chapNo(cid) + '　' + esc(ch.title) + '</h1></div>');
    h.push('<div class="chsub"><span>' + list.length + ' 个考点</span><span>已掌握 ' + mm + '</span><span><a data-act="go" data-arg="/crash/' + cid + '" style="border-bottom:1px solid var(--line)">只看这章考点 →</a></span><span>可读讲解 <a data-act="go" data-arg="/lecture/' + cid + '" style="border-bottom:1px solid var(--line)">本章串讲 →</a></span></div>');
    h.push('<div class="klist">');
    list.forEach(function (c, i) {
      var s = st(c.id);
      var dot = s.lvl === 2 ? ' l2' : (s.lvl === 1 ? ' l1' : '');
      h.push('<button class="krow" data-act="go" data-arg="/k/' + c.id + '">');
      h.push('<span class="kno">' + (i + 1) + '</span>');
      h.push('<span class="ktx"><span class="kq">' + esc(c.q) + '</span><span class="kt">' + esc(c.title || '') + '</span></span>');
      h.push('<span class="dot' + dot + '"></span>');
      h.push('</button>');
    });
    h.push('</div>');
    return h.join('');
  }

  /* ---------- 知识卡 ---------- */
  function cardHTML(c, opt) {
    opt = opt || {};
    var s = st(c.id);
    var li = (CHOF[c.ch] || {}).cards || [];
    var h = [];
    h.push('<div class="card">');
    h.push('<div class="cardtop"><span class="tag red">' + esc(c.tag || '考点') + '</span>');
    h.push('<span class="tag">' + chapNo(c.ch) + ' · ' + (c.idx + 1) + '/' + li.length + '</span>');
    h.push('<span class="cardch">' + esc(chTitle(c.ch)) + '</span></div>');
    h.push('<div class="cardq" style="margin-bottom:4px">' + esc(c.q) + '</div>');
    h.push('<h1 class="cardtitle">' + esc(c.title || c.q) + '</h1>');
    h.push('<div class="cardone">' + esc(c.one || '') + '</div>');

    if (c.why) h.push('<div class="sec p-why"><div class="sec-h">为什么是这样</div><p>' + esc(c.why) + '</p></div>');
    if (c.eg) h.push('<div class="sec p-eg"><div class="sec-h">举个场面</div><p>' + esc(c.eg) + '</p></div>');
    if (c.hook) h.push('<div class="hook"><b>记忆钩子</b>' + esc(c.hook) + '</div>');
    if (c.exam) h.push('<div class="sec p-exam"><div class="sec-h">考场怎么答</div><p>' + esc(c.exam) + '</p></div>');

    if (c.pts && c.pts.length) {
      var mk = S.mk[c.id] || [];
      h.push('<div class="sec"><div class="sec-h">默写要点 · 点一下打勾</div><ul class="pts">');
      c.pts.forEach(function (p, i) {
        h.push('<li class="' + (mk.indexOf(i) >= 0 ? 'on' : '') + '" data-act="pt" data-arg="' + c.id + '" data-i="' + i + '"><span class="bx">✓</span><span>' + esc(p) + '</span></li>');
      });
      h.push('</ul></div>');
    }

    h.push('<div class="rate">');
    h.push('<button class="rbtn bad" data-act="rate" data-arg="' + c.id + '" data-lvl="0">不记得<span>10 分钟后再来</span></button>');
    h.push('<button class="rbtn mid" data-act="rate" data-arg="' + c.id + '" data-lvl="1">有点模糊<span>明天再问一次</span></button>');
    h.push('<button class="rbtn good" data-act="rate" data-arg="' + c.id + '" data-lvl="2">记得<span>间隔拉长</span></button>');
    h.push('</div>');

    h.push('<div class="cardfoot">');
    if (!opt.review) {
      h.push('<button class="btn ghost" data-act="go" data-arg="/ch/' + c.ch + '">← 回到本章</button>');
      h.push('<span style="font-size:11.5px;color:var(--ink-3)">状态：' + (s.lvl === 2 ? '已掌握' : s.lvl === 1 ? '在学' : '未学') + (s.n ? ' · 复习 ' + s.n + ' 次' : '') + '</span>');
      h.push('<span class="nav2">');
      var prev = li[c.idx - 1], next = li[c.idx + 1];
      if (prev) h.push('<button class="btn" data-act="go" data-arg="/k/' + prev.id + '">上一张</button>');
      if (next) h.push('<button class="btn" data-act="go" data-arg="/k/' + next.id + '">下一张</button>');
      h.push('</span>');
    }
    h.push('</div></div>');
    return h.join('');
  }

  function viewCard(id) {
    var c = BYID[id];
    if (!c) return '<div class="empty"><h3>找不到这张卡</h3><p>可能链接已过期。<a data-act="go" data-arg="/home">回首页</a></p></div>';
    S.last = { id: id, t: Date.now() }; save();
    var li = CHOF[c.ch].cards;
    var h = [];
    h.push('<button class="back" data-act="go" data-arg="/ch/' + c.ch + '">← ' + esc(chTitle(c.ch)) + '</button>');
    h.push(cardHTML(c, {}));
    h.push('<div class="note" style="display:flex;justify-content:space-between;gap:10px"><span>快捷键：← → 翻张　1 2 3 打分</span><span>' + (c.idx + 1) + ' / ' + li.length + '</span></div>');
    return h.join('');
  }

  /* ---------- 今日复习 ---------- */
  var RQ = { list: [], i: 0, built: false };
  function buildQueue() {
    var now = Date.now();
    var due = [], fresh = [];
    ALL.forEach(function (c) {
      var r = S.srs[c.id];
      if (!r || !r.n) fresh.push(c);
      else if (r.d <= now) due.push(c);
    });
    due.sort(function (a, b) { return (S.srs[a.id].d || 0) - (S.srs[b.id].d || 0); });
    var cap = S.prefs.newPerDay || 20;
    RQ.list = due.concat(fresh.slice(0, cap));
    RQ.i = 0; RQ.built = true;
  }
  function nextDueText() {
    var n = 1e15;
    ALL.forEach(function (c) { var r = S.srs[c.id]; if (r && r.n && r.d < n) n = r.d; });
    if (n === 1e15) return '暂无排期';
    var dif = Math.max(0, n - Date.now());
    var hh = Math.floor(dif / 3600000), mm = Math.floor(dif % 3600000 / 60000);
    if (hh <= 0) return mm + ' 分钟后';
    if (hh < 24) return hh + ' 小时后';
    return Math.floor(hh / 24) + ' 天后';
  }
  function viewReview() {
    if (!RQ.built) buildQueue();
    var h = [];
    if (RQ.i >= RQ.list.length) {
      var m = mastered(), total = ALL.length;
      h.push('<div class="empty"><div class="big">✓</div><h3>' + (total ? '这一轮清空了' : '还没有内容') + '</h3>');
      h.push('<p>' + (total ? ('已掌握 ' + m + '/' + total + '，下一张卡大约 ' + nextDueText() + ' 到期。') : '等内容写进来。') + '</p>');
      h.push('<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">');
      h.push('<button class="btn primary" data-act="go" data-arg="/quiz">去刷题 →</button>');
      h.push('<button class="btn" data-act="requeue">再刷一轮到期卡</button>');
      h.push('<button class="btn ghost" data-act="go" data-arg="/home">回首页</button>');
      h.push('</div></div>');
      return h.join('');
    }
    var c = RQ.list[RQ.i];
    var pct = Math.round(RQ.i / RQ.list.length * 100);
    h.push('<div class="prog"><span>' + (RQ.i + 1) + ' / ' + RQ.list.length + '</span><div class="bar"><i style="width:' + pct + '%"></i></div><span>今日 ' + ((S.days[dayKey()] || {}).r || 0) + ' 张</span></div>');
    h.push(cardHTML(c, { review: true }));
    h.push('<div class="note" style="display:flex;justify-content:space-between;gap:10px"><span>诚实一点，别给自己放水　1 不记得 · 2 模糊 · 3 记得</span><span>' + (isNew(c.id) ? '新卡' : '到期') + '</span></div>');
    return h.join('');
  }

  /* ---------- 练习 ---------- */
  var QZ = { mode: 'mcq', i: 0, answered: false, ok: 0, done: 0, wrong: [] };
  var CR = { open: {}, all: false };
  function qset() {
    if (QZ.mode === 'mcq') return QUIZ;
    if (QZ.mode === 'fill') return FILL;
    return SHORT;
  }
  function viewQuiz() {
    var h = [];
    h.push('<div class="chhead"><h1>练习</h1></div>');
    h.push('<div class="chsub"><span>选择 ' + QUIZ.length + '</span><span>填空 ' + FILL.length + '</span><span>简答 ' + SHORT.length + '</span></div>');
    h.push('<div class="seg">');
    h.push('<button class="' + (QZ.mode === 'mcq' ? 'on' : '') + '" data-act="mode" data-arg="mcq">选择题</button>');
    h.push('<button class="' + (QZ.mode === 'fill' ? 'on' : '') + '" data-act="mode" data-arg="fill">填空题</button>');
    h.push('<button class="' + (QZ.mode === 'short' ? 'on' : '') + '" data-act="mode" data-arg="short">简答题</button>');
    h.push('</div>');

    var set = qset();
    h.push('<button class="drillbtn" data-act="go" data-arg="/drill"><span class="dk">刷题模式</span><span class="dt">随机连刷 ' + QUIZ.length + ' 道题，答错自动进错题本</span><span class="da">→</span></button>');
    if (!set.length) return h.join('') + '<div class="empty"><h3>这一组还没题目</h3></div>';
    if (QZ.i >= set.length) {
      var acc = QZ.done ? Math.round(QZ.ok / QZ.done * 100) : 0;
      h.push('<div class="qbox"><div class="empty" style="padding:20px 0"><div class="big">' + (acc >= 80 ? '✓' : '·') + '</div><h3>这一组做完了</h3><p>答对 ' + QZ.ok + ' / ' + QZ.done + '　正确率 ' + acc + '%</p>');
      h.push('<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn primary" data-act="restart">再刷一遍</button><button class="btn" data-act="go" data-arg="/review">去今日复习</button></div></div></div>');
      return h.join('');
    }
    var q = set[QZ.i];
    h.push('<div class="prog"><span>' + (QZ.i + 1) + ' / ' + set.length + '</span><div class="bar"><i style="width:' + Math.round(QZ.i / set.length * 100) + '%"></i></div><span>' + (QZ.done ? '正确率 ' + Math.round(QZ.ok / QZ.done * 100) + '%' : '') + '</span></div>');
    h.push('<div class="qbox">');
    h.push('<div class="qmeta"><span class="tag">' + chapNo(q.ch) + ' · ' + esc(chTitle(q.ch)) + '</span></div>');
    h.push('<div class="qstem"><span class="qn">' + (QZ.i + 1) + '.</span>' + esc(q.q) + '</div>');

    if (QZ.mode === 'mcq') {
      var ans = q.ans;
      h.push('<div id="opts">');
      (q.opts || []).forEach(function (o, i) {
        var cls = 'opt';
        if (QZ.answered) {
          if (i === ans) cls += ' right';
          else if (i === QZ.pick) cls += ' wrong';
          else cls += ' dim';
        }
        h.push('<button class="' + cls + '" data-act="opt" data-arg="' + i + '"><span class="k">' + 'ABCDE'[i] + '</span>' + esc(o) + '</button>');
      });
      h.push('</div>');
    } else if (QZ.mode === 'fill') {
      h.push('<div class="fillrow"><input id="fin" placeholder="写下你的答案，可写多个，用顿号隔开" autocomplete="off"' + (QZ.answered ? ' disabled' : '') + ' value="' + esc(QZ.typed || '') + '"><button class="btn primary" data-act="submit" ' + (QZ.answered ? 'disabled' : '') + '>提交</button></div>');
    } else {
      h.push('<div class="note" style="margin-top:0">先在纸上或心里答一遍，再点开对照要点自评。答题要点写出 60% 以上就算过。</div>');
      h.push('<div style="margin-top:12px"><button class="btn primary" data-act="reveal">' + (QZ.answered ? '已显示要点' : '显示要点，自评') + '</button></div>');
    }

    if (QZ.answered) {
      var good = QZ.lastOk;
      h.push('<div class="fb ' + (good ? 'good' : 'bad') + '"><b>' + (good ? '✔ 对了' : '✗ 再想想') + (QZ.mode === 'mcq' ? '' : '　参考答案：' + esc(q.ansText || q.ans)) + '</b>' + esc(q.why || '') + '</div>');
      if (QZ.mode === 'short' && q.pts) {
        h.push('<div class="shortpts"><div class="sec-h" style="margin-bottom:8px">答题要点</div><ul class="pts">');
        q.pts.forEach(function (p) { h.push('<li><span class="bx">✓</span><span>' + esc(p) + '</span></li>'); });
        h.push('</ul></div>');
      }
      h.push('<div style="margin-top:16px;display:flex;gap:10px"><button class="btn primary" data-act="nextq">' + (QZ.i + 1 >= set.length ? '看结果 →' : '下一题 →') + '</button></div>');
    }
    h.push('</div>');
    return h.join('');
  }
  function norm(s) {
    return String(s || '').replace(/[\s　]/g, '').replace(/[，,。.；;、：:（）()「」『』""''/|]/g, '').toLowerCase();
  }


  /* ---------- 刷题模式 ---------- */
  var DR = { on: false, list: [], i: 0, answered: false, pick: null, ok: 0, done: 0, wrong: [], size: 20, scop: 'all', only: false, tick: 0, lastOk: false };
  function wrongIds() {
    var w = S.wrong || {}, out = [];
    for (var k in w) if (BYQUIZ[k]) out.push(k);
    return out;
  }
  function drillPool() {
    var pool = QUIZ.filter(function (q) {
      if (DR.scop !== 'all' && q.ch !== DR.scop) return false;
      if (DR.only && !(S.wrong && S.wrong[q.id])) return false;
      return true;
    });
    return pool;
  }
  function shuffle(a) {
    var arr = a.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function startDrill() {
    var pool = shuffle(drillPool());
    if (!pool.length) { toast('这一组还没有题'); return; }
    if (DR.size > 0) pool = pool.slice(0, DR.size);
    DR.list = pool; DR.i = 0; DR.ok = 0; DR.done = 0; DR.wrong = [];
    DR.answered = false; DR.pick = null; DR.on = true; DR.tick++;
    render();
  }
  function nextDrill() {
    DR.tick++;
    DR.i++; DR.answered = false; DR.pick = null;
    render();
  }
  function drillSetup() {
    var pool = drillPool(), n = pool.length;
    var ids = wrongIds().length;
    var h = [];
    h.push('<div class="eyebrow">刷题模式</div>');
    h.push('<h1 class="hero" style="font-size:clamp(24px,4.4vw,32px);margin-bottom:6px">一次刷到底</h1>');
    h.push('<p class="lede" style="margin-bottom:20px">不按章节一题一题磨，直接从题库里抽题连刷：答完立刻进下一题，答错的自动进错题本，回头只刷错的那几道。</p>');
    h.push('<div class="eyebrow" style="margin-bottom:8px">练哪几章</div>');
    h.push('<div class="cseg">');
    h.push('<button class="' + (DR.scop === 'all' ? 'on' : '') + '" data-act="dscope" data-arg="all">全部</button>');
    CHAPTERS.forEach(function (ch) {
      h.push('<button class="' + (DR.scop === ch.id ? 'on' : '') + '" data-act="dscope" data-arg="' + ch.id + '">' + chapNo(ch.id) + '</button>');
    });
    h.push('</div>');
    h.push('<div class="eyebrow" style="margin:22px 0 8px">刷多少题</div>');
    h.push('<div class="seg">');
    [[20, '20 题'], [50, '50 题'], [0, '全部']].forEach(function (o) {
      h.push('<button class="' + (DR.size === o[0] ? 'on' : '') + '" data-act="dsize" data-arg="' + o[0] + '">' + o[1] + '</button>');
    });
    h.push('</div>');
    h.push('<button class="srow drillonly' + (DR.only ? ' on' : '') + '" data-act="donly"><span class="sl">只刷错题<i id="wn">错题本里现在有 ' + ids + ' 道</i></span><span class="sw' + (DR.only ? ' on' : '') + '"></span></button>');
    h.push('<div class="drinfo">这一轮 <b>' + Math.min(DR.size || n, n) + '</b> 道 · 题库共 ' + QUIZ.length + ' 道' + (DR.only ? '（只算错题）' : '') + '</div>');
    h.push('<div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" data-act="dstart">开始刷题 →</button><button class="btn" data-act="go" data-arg="/quiz">回练习</button></div>');
    if (!n) h.push('<div class="note" style="margin-top:16px">这一组没有题——换一章，或者关掉「只刷错题」。</div>');
    return h.join('');
  }
  function drillRun() {
    var q = DR.list[DR.i];
    var total = DR.list.length;
    var h = [];
    h.push('<div class="prog"><span>' + (DR.i + 1) + ' / ' + total + '</span><div class="bar"><i style="width:' + Math.round(DR.i / total * 100) + '%"></i></div><span>' + (DR.done ? '正确率 ' + Math.round(DR.ok / DR.done * 100) + '%' : '') + '</span></div>');
    h.push('<div class="qbox">');
    h.push('<div class="qmeta"><span class="tag">' + chapNo(q.ch) + ' · ' + esc(chTitle(q.ch)) + '</span><span class="tag" style="margin-left:6px">' + (DR.only ? '错题' : '刷题') + '</span></div>');
    h.push('<div class="qstem"><span class="qn">' + (DR.i + 1) + '.</span>' + esc(q.q) + '</div>');
    h.push('<div id="opts">');
    (q.opts || []).forEach(function (o, i) {
      var cls = 'opt';
      if (DR.answered) {
        if (i === q.ans) cls += ' right';
        else if (i === DR.pick) cls += ' wrong';
        else cls += ' dim';
      }
      h.push('<button class="' + cls + '" data-act="dopt" data-arg="' + i + '"><span class="k">' + 'ABCD'[i] + '</span>' + esc(o) + '</button>');
    });
    h.push('</div>');
    if (DR.answered) {
      h.push('<div class="fb ' + (DR.lastOk ? 'good' : 'bad') + '"><b>' + (DR.lastOk ? '✔ 对了' : '✗ 错了，记下来') + '</b>' + esc(q.why || '') + '</div>');
      h.push('<div style="margin-top:14px;display:flex;gap:10px;align-items:center"><button class="btn primary" data-act="dnext">' + (DR.i + 1 >= total ? '看结果 →' : '下一题 →') + '</button><span style="font-size:11.5px;color:var(--ink-3)">看完解析再点「下一题」，或直接按 Enter</span></div>');
    }
    h.push('</div>');
    h.push('<div class="note" style="margin-top:20px;display:flex;justify-content:space-between;gap:10px"><span>快捷键 A B C D 选答案</span><button class="btn" data-act="go" data-arg="/quiz" style="height:32px;font-size:12.5px">退出刷题</button></div>');
    return h.join('');
  }
  function drillDone() {
    var acc = DR.done ? Math.round(DR.ok / DR.done * 100) : 0;
    var h = [];
    h.push('<div class="qbox"><div class="empty" style="padding:24px 0"><div class="big">' + (acc >= 80 ? '✓' : '·') + '</div>');
    h.push('<h3>这一轮刷完了</h3><p>答对 ' + DR.ok + ' / ' + DR.done + '　正确率 ' + acc + '%</p>');
    h.push('<p style="font-size:13px">' + (DR.wrong.length ? '错的 ' + DR.wrong.length + ' 道已经进错题本，回头只刷它们。' : '全对，这一段可以放下了。') + '</p>');
    h.push('<div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px">');
    if (DR.wrong.length) h.push('<button class="btn primary" data-act="donlystart">只刷这 ' + DR.wrong.length + ' 道错题</button>');
    h.push('<button class="btn" data-act="dstart">再抽一轮</button>');
    h.push('<button class="btn" data-act="dstop">回练习</button>');
    h.push('</div></div></div>');
    if (DR.wrong.length) {
      h.push('<div class="sect-h" style="margin-top:26px"><h2>这轮错的题</h2><i></i><span>' + DR.wrong.length + ' 道</span></div>');
      h.push('<div class="klist">');
      DR.wrong.forEach(function (id) {
        var q = BYQUIZ[id]; if (!q) return;
        h.push('<div class="krow" style="cursor:default"><span class="kn">' + chapNo(q.ch) + '</span><span class="ktx"><span class="kq">' + esc(q.q) + '</span><span class="kt">' + esc((q.opts || [])[q.ans] || '') + '　·　' + esc(q.why || '') + '</span></span></div>');
      });
      h.push('</div>');
    }
    return h.join('');
  }
  function viewDrill() {
    if (!DR.on) return drillSetup();
    if (DR.i >= DR.list.length) return drillDone();
    return drillRun();
  }

  /* ---------- 讲解 ---------- */
  function viewLecture(cid) {
    cid = cid || (CHAPTERS[0] && CHAPTERS[0].id);
    var L = LECS[cid];
    var h = [];
    h.push('<div class="eyebrow">本章串讲</div>');
    h.push('<div class="seg" style="flex-wrap:nowrap;overflow-x:auto;display:flex;max-width:100%">');
    CHAPTERS.forEach(function (ch) {
      h.push('<button class="' + (ch.id === cid ? 'on' : '') + '" data-act="go" data-arg="/lecture/' + ch.id + '" style="white-space:nowrap">' + chapNo(ch.id) + '</button>');
    });
    h.push('</div>');
    if (!L) {
      h.push('<div class="empty"><h3>这一章还没写讲解</h3><p>可以先看考点卡。</p><button class="btn" data-act="go" data-arg="/ch/' + cid + '">去读考点 →</button></div>');
      return h.join('');
    }
    h.push('<article class="lec">');
    h.push('<div class="eyebrow">' + chapNo(cid) + ' · ' + esc(chTitle(cid)) + '</div>');
    h.push('<h1>' + esc(L.title) + '</h1>');
    if (L.hook) h.push('<div class="lh">整章一条线：' + esc(L.hook) + '</div>');
    (L.sections || []).forEach(function (s) {
      h.push('<section><h2>' + esc(s.h) + '</h2><p>' + esc(s.b) + '</p></section>');
    });
    if (L.pitfalls && L.pitfalls.length) {
      h.push('<div class="pit"><h3>最容易答错的几处</h3><dl>');
      L.pitfalls.forEach(function (p) {
        h.push('<dt>' + esc(p.t) + '</dt><dd>' + esc(p.d) + '</dd>');
      });
      h.push('</dl></div>');
    }
    h.push('</article>');
    h.push('<div class="note" style="display:flex;justify-content:space-between;gap:10px;margin-top:18px"><span>读完再回考点卡自测一遍，效果最好</span><button class="btn" data-act="go" data-arg="/ch/' + cid + '">本章考点 →</button></div>');
    return h.join('');
  }

  /* ---------- 考前冲刺 ---------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function viewCrash(cid) {
    var list = cid ? [CHOF[cid]] : CHAPTERS.map(function (ch) { return CHOF[ch.id]; });
    var total = 0;
    CHAPTERS.forEach(function (ch) { total += CHOF[ch.id].cards.length; });
    var h = [];
    h.push('<div class="eyebrow">考前冲刺 · 只看考点</div>');
    h.push('<h1 class="hero" style="font-size:clamp(24px,4.4vw,32px);margin-bottom:6px">' + (cid ? esc(chTitle(cid)) : '一百一十九条，一遍扫完') + '</h1>');
    h.push('<p class="lede" style="margin-bottom:18px">每行就是一条考点：前一句是它到底是什么，后面跟的是要背的关键词。想细看再点开——为什么这么讲、病房里什么样、考场怎么答，都还在。</p>');
    h.push('<div class="cseg">');
    h.push('<button class="' + (cid ? '' : 'on') + '" data-act="go" data-arg="/crash">全部</button>');
    CHAPTERS.forEach(function (ch) {
      h.push('<button class="' + (cid === ch.id ? 'on' : '') + '" data-act="go" data-arg="/crash/' + ch.id + '">' + chapNo(ch.id) + '</button>');
    });
    h.push('</div>');
    h.push('<div class="crbar"><button class="btn" data-act="crashall" style="height:32px;font-size:12.5px">' + (CR.all ? '全部收起' : '全部展开') + '</button><span>' + total + ' 条 · 点一行可单独展开</span></div>');
    list.forEach(function (ch) {
      var cards = ch.cards;
      h.push('<div class="crh"><span class="cn">' + chapNo(ch.id) + '</span><h2>' + esc(ch.title) + '</h2><i></i><span>' + cards.length + ' 条</span></div>');
      cards.forEach(function (c, i) {
        var open = !!CR.open[c.id];
        h.push('<div class="cw">');
        h.push('<button class="cr' + (open ? ' open' : '') + '" data-act="crash" data-arg="' + c.id + '">');
        h.push('<span class="ci">' + pad2(i + 1) + '</span>');
        h.push('<span class="cb"><span class="cq">' + esc(c.one || c.title || c.q) + '</span>');
        if (c.pts && c.pts.length) h.push('<span class="ck">' + c.pts.map(esc).join(' · ') + '</span>');
        h.push('</span><span class="cx">' + (open ? '▴' : '▾') + '</span></button>');
        if (open) {
          h.push('<div class="crx">');
          h.push('<p><b>题目</b>' + esc(c.q) + '</p>');
          if (c.why) h.push('<p><b>为什么</b>' + esc(c.why) + '</p>');
          if (c.eg) h.push('<p><b>场面</b>' + esc(c.eg) + '</p>');
          if (c.hook) h.push('<p><b>钩子</b>' + esc(c.hook) + '</p>');
          if (c.exam) h.push('<p><b>考场</b>' + esc(c.exam) + '</p>');
          h.push('<a data-act="go" data-arg="/k/' + c.id + '">完整卡片、打分 →</a>');
          h.push('</div>');
        }
        h.push('</div>');
      });
    });
    h.push('<div class="note" style="margin-top:28px">扫完了还发慌：去「速查」过一遍 12 张辨析表（三阶段、四种理论、三级预防、文化休克这几张最容易混），再拿「练习」做十道选择找手感。</div>');
    return h.join('');
  }

  /* ---------- 速查 ---------- */
  function viewRef() {
    var h = [];
    h.push('<div class="eyebrow">速查 · 考前翻一页</div>');
    h.push('<h1 class="hero" style="font-size:clamp(24px,4vw,32px)">辨析表与口诀</h1>');
    h.push('<p class="lede" style="margin-bottom:26px">容易混的概念放一起，左右一对比就分得开；口诀是最后一道保险，考场上脑子空了先想口诀。</p>');
    TABLES.forEach(function (t, ti) {
      h.push('<div class="sect-h"><h2>' + esc(t.title) + '</h2><i></i><span>' + (t.note ? '' : '') + '</span></div>');
      h.push('<div class="tblwrap"><table class="tbl"><thead><tr>');
      (t.cols || []).forEach(function (c) { h.push('<th>' + esc(c) + '</th>'); });
      h.push('</tr></thead><tbody>');
      (t.rows || []).forEach(function (r) {
        h.push('<tr>');
        r.forEach(function (cell, ci) { h.push('<td data-label="' + esc((t.cols || [])[ci] || '') + '">' + esc(cell) + '</td>'); });
        h.push('</tr>');
      });
      h.push('</tbody></table></div>');
      if (t.note) h.push('<div class="tblnote">' + esc(t.note) + '</div>');
    });
    if (MNEM.length) {
      h.push('<div class="sect-h"><h2>口诀速记</h2><i></i><span>共 ' + MNEM.length + ' 条</span></div>');
      h.push('<div class="mnem">');
      MNEM.forEach(function (m) {
        h.push('<div class="mrow"><b>' + esc(m.key) + '</b><span>' + esc(m.text) + '</span></div>');
      });
      h.push('</div>');
    }
    return h.join('');
  }

  /* ---------- 设置 ---------- */
  function openSettings() {
    var mask = document.createElement('div');
    mask.className = 'mask';
    mask.innerHTML = settingsHTML();
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask) close();
      var t = e.target.closest('[data-sact]');
      if (!t) return;
      var a = t.getAttribute('data-sact');
      if (a === 'theme') { S.prefs.theme = S.prefs.theme === 'dark' ? 'light' : 'dark'; applyTheme(); save(); t.classList.toggle('on'); }
      if (a === 'export') exportProgress();
      if (a === 'import') $('#impfile').click();
      if (a === 'reset') {
        if (confirm('清空全部学习进度？此操作不能撤销。')) { S.srs = {}; S.days = {}; S.mk = {}; S.wrong = {}; S.last = null; save(); location.reload(); }
      }
      if (a === 'close') close();
    });
    var rng = $('#newper', mask);
    if (rng) rng.addEventListener('input', function () { S.prefs.newPerDay = +this.value; this.nextElementSibling.textContent = this.value + ' 张'; save(); });
    function close() { mask.remove(); }
  }
  function settingsHTML() {
    var dark = S.prefs.theme === 'dark';
    var h = [];
    h.push('<div class="sheet">');
    h.push('<h3>设置</h3><div class="sh">进度只存在这台设备上，不会上传</div>');
    h.push('<div class="srow"><div class="sl">深色模式<i>夜里刷题不刺眼</i></div><button class="sw ' + (dark ? 'on' : '') + '" data-sact="theme"></button></div>');
    h.push('<div class="srow"><div class="sl">每日新卡上限<i>没学过的卡每天最多加这么多</i></div><input type="range" min="5" max="40" step="5" value="' + (S.prefs.newPerDay || 20) + '" id="newper"><span style="font-size:12px;color:var(--ink-3);min-width:38px;text-align:right">' + (S.prefs.newPerDay || 20) + ' 张</span></div>');
    h.push('<div class="srow"><div class="sl">导出进度<i>换设备、备份用</i></div><button class="btn" data-sact="export" style="height:34px;font-size:12.5px">导出 JSON</button></div>');
    h.push('<div class="srow"><div class="sl">导入进度<i>会被当前进度覆盖</i></div><button class="btn" data-sact="import" style="height:34px;font-size:12.5px">选文件</button><input type="file" id="impfile" accept="application/json" style="display:none"></div>');
    h.push('<div class="srow"><div class="sl" style="color:var(--accent)">清空全部进度<i>卡片状态、勾选、错题都会清掉</i></div><button class="btn" data-sact="reset" style="height:34px;font-size:12.5px">清空</button></div>');
    h.push('<div class="sheetfoot"><button class="btn primary" data-sact="close">完成</button></div>');
    h.push('</div>');
    return h.join('');
  }
  function exportProgress() {
    var blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nursing-progress-' + dayKey() + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('已导出');
  }
  function applyTheme() {
    document.documentElement.setAttribute('data-theme', S.prefs.theme === 'dark' ? 'dark' : 'light');
  }

  /* ---------- 路由 ---------- */
  function route() {
    var h = location.hash || '#/home';
    return h.replace(/^#/, '') || '/home';
  }
  function render() {
    var r = route();
    var view = $('#view');
    var parts = r.split('/').filter(Boolean);
    var out = '';
    if (parts[0] === 'home' || !parts[0]) out = viewHome();
    else if (parts[0] === 'ch') out = viewChapter(parts[1]);
    else if (parts[0] === 'k') out = viewCard(parts[1]);
    else if (parts[0] === 'review') out = viewReview();
    else if (parts[0] === 'quiz') out = viewQuiz();
    else if (parts[0] === 'drill') out = viewDrill();
    else if (parts[0] === 'lecture') out = viewLecture(parts[1]);
    else if (parts[0] === 'crash') out = viewCrash(parts[1]);
    else if (parts[0] === 'ref') out = viewRef();
    else out = viewHome();
    view.innerHTML = out;
    paintTop(); paintTabs(r);
    document.title = '护理学导论 · ' + ({ home: '读懂考点', review: '今日复习', quiz: '练习', crash: '考前冲刺', drill: '刷题模式', lecture: '章末串讲', ref: '速查' }[parts[0]] || '学习站');
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    var cur = ALL.find(function (c) { return r.indexOf('/k/' + c.id) === 0; });
    if (cur) { S.last = { id: cur.id, t: Date.now() }; save(); }
  }

  /* ---------- 事件 ---------- */
  function bind() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-act]');
      if (!el) return;
      var act = el.getAttribute('data-act');
      var arg = el.getAttribute('data-arg');

      if (act === 'go') { go(arg); return; }

      if (act === 'crash') { CR.open[arg] = !CR.open[arg]; render(); return; }
      if (act === 'crashall') {
        CR.all = !CR.all; CR.open = {};
        if (CR.all) ALL.forEach(function (c) { CR.open[c.id] = true; });
        render(); return;
      }

      if (act === 'pt') {
        var id = arg, i = +el.getAttribute('data-i');
        var mk = S.mk[id] || (S.mk[id] = []);
        var k = mk.indexOf(i);
        if (k >= 0) mk.splice(k, 1); else mk.push(i);
        el.classList.toggle('on'); save(); return;
      }

      if (act === 'rate') {
        var cid = arg, lvl = +el.getAttribute('data-lvl');
        rateCard(cid, lvl);
        if (route().indexOf('/review') === 0) {
          RQ.i++;
          if (RQ.i < RQ.list.length) { render(); } else { render(); }
        } else {
          toast(lvl === 2 ? '记下了，' + IV[Math.min(5, (S.srs[cid].b || 1))] + ' 天后再见' : lvl === 1 ? '明天再问一次' : '10 分钟后再来一次');
          paintTop();
          var li = CHOF[BYID[cid].ch].cards;
          var nx = li[BYID[cid].idx + 1];
          if (nx) setTimeout(function () { go('/k/' + nx.id); }, 620);
        }
        return;
      }

      if (act === 'dscope') { DR.scop = arg; render(); return; }
      if (act === 'dsize') { DR.size = +arg; render(); return; }
      if (act === 'donly') { DR.only = !DR.only; render(); return; }
      if (act === 'dstart') { DR.on = true; startDrill(); return; }
      if (act === 'donlystart') { DR.on = true; DR.only = true; startDrill(); return; }
      if (act === 'dstop') { DR.on = false; render(); return; }
      if (act === 'dnext') { nextDrill(); return; }
      if (act === 'dopt') {
        if (DR.answered) return;
        var dq = DR.list[DR.i]; if (!dq) return;
        var di = +arg;
        DR.pick = di; DR.answered = true; DR.done++;
        DR.lastOk = di === dq.ans;
        if (DR.lastOk) {
          DR.ok++;
          if (S.wrong && S.wrong[dq.id]) delete S.wrong[dq.id];
        } else {
          DR.wrong.push(dq.id);
          var pw = (S.wrong && S.wrong[dq.id]) || {};
          S.wrong[dq.id] = { t: Date.now(), n: (pw.n || 0) + 1 };
        }
        bump('q'); save(); render();
        return;
      }
      if (act === 'mode') { QZ = { mode: arg, i: 0, answered: false, ok: 0, done: 0, wrong: [], pick: null }; render(); return; }
      if (act === 'restart') { QZ = { mode: QZ.mode, i: 0, answered: false, ok: 0, done: 0, wrong: [], pick: null }; render(); return; }
      if (act === 'requeue') { RQ.built = false; buildQueue(); render(); return; }

      if (act === 'opt') {
        if (QZ.answered) return;
        var set = qset(), q = set[QZ.i];
        var idx = +arg, ans = q.ans;
        QZ.pick = idx; QZ.answered = true; QZ.done++;
        QZ.lastOk = idx === ans;
        if (QZ.lastOk) { QZ.ok++; if (S.wrong[q.id]) delete S.wrong[q.id]; }
        else {
          QZ.wrong.push(q.id);
          var pv = S.wrong[q.id] || {};
          S.wrong[q.id] = { t: Date.now(), n: (pv.n || 0) + 1 };
        }
        bump('q'); save();
        render(); return;
      }
      if (act === 'submit') {
        if (QZ.answered) return;
        var inp = $('#fin'); if (!inp) return;
        var txt = inp.value.trim(); if (!txt) { toast('先写点什么'); return; }
        var q2 = qset()[QZ.i];
        var cand = Array.isArray(q2.ans) ? q2.ans : [q2.ans];
        var ut = norm(txt);
        var ok = cand.some(function (c) {
          var cc = norm(c);
          return ut && cc && (ut.indexOf(cc) >= 0 || cc.indexOf(ut) >= 0 || cc === ut);
        });
        if (!ok) {
          var parts2 = ut.split(/[、,，;；\/]+/).filter(Boolean);
          ok = parts2.some(function (p) { return cand.some(function (c) { var cc = norm(c); return cc && p && (cc.indexOf(p) >= 0 || p.indexOf(cc) >= 0); }); });
        }
        QZ.typed = txt; QZ.answered = true; QZ.lastOk = ok; QZ.done++;
        if (ok) { QZ.ok++; if (S.wrong[q2.id]) delete S.wrong[q2.id]; }
        else {
          QZ.wrong.push(q2.id);
          var pf = S.wrong[q2.id] || {};
          S.wrong[q2.id] = { t: Date.now(), n: (pf.n || 0) + 1 };
        }
        bump('q'); save(); render(); return;
      }
      if (act === 'reveal') { QZ.answered = true; QZ.done++; QZ.lastOk = true; QZ.ok++; bump('q'); save(); render(); return; }
      if (act === 'nextq') { QZ.i++; QZ.answered = false; QZ.pick = null; QZ.typed = ''; render(); return; }
    });

    document.addEventListener('keydown', function (e) {
      var r = route();
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
        if (e.key === 'Enter' && r.indexOf('/quiz') === 0) { var s = document.querySelector('[data-act=submit]'); if (s) s.click(); }
        return;
      }
      if (r.indexOf('/k/') === 0) {
        var id = r.slice(3);
        var c = BYID[id]; if (!c) return;
        if (e.key === '1' || e.key === '2' || e.key === '3') { e.preventDefault(); rateCard(id, +e.key - 1); toast('已记录'); render(); }
        if (e.key === 'ArrowRight') { var nx = CHOF[c.ch].cards[c.idx + 1]; if (nx) go('/k/' + nx.id); }
        if (e.key === 'ArrowLeft') { var pv = CHOF[c.ch].cards[c.idx - 1]; if (pv) go('/k/' + pv.id); }
      }
      if (r.indexOf('/drill') === 0 && DR.on && DR.answered) {
        if (e.key === 'Enter') { e.preventDefault(); var dn = document.querySelector('[data-act=dnext]'); if (dn) dn.click(); return; }
      }
      if (r.indexOf('/drill') === 0 && DR.on && !DR.answered && DR.i < DR.list.length) {
        var k = e.key.toLowerCase();
        var mi = 'abcd'.indexOf(k);
        if (mi >= 0) { e.preventDefault(); var btn = document.querySelector('[data-act=dopt][data-arg="' + mi + '"]'); if (btn) btn.click(); return; }
        if (e.key === 'Enter') { var nb = document.querySelector('[data-act=dnext]'); if (nb) nb.click(); return; }
      }
      if (r.indexOf('/review') === 0) {
        if (e.key === '1' || e.key === '2' || e.key === '3') {
          var cur = RQ.list[RQ.i]; if (!cur) return;
          e.preventDefault(); rateCard(cur.id, +e.key - 1); RQ.i++; render();
        }
      }
    });

    var imp = null;
    document.addEventListener('change', function (e) {
      if (e.target.id === 'impfile') {
        var f = e.target.files[0]; if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            var o = JSON.parse(fr.result);
            if (!o || typeof o !== 'object' || !o.srs) throw new Error('bad');
            S = Object.assign({ srs: {}, days: {}, prefs: { theme: 'light', newPerDay: 20 }, mk: {}, last: null, wrong: {} }, o);
            save(); location.reload();
          } catch (err) { toast('文件不对，导入失败'); }
        };
        fr.readAsText(f);
      }
    });

    $('#btnset').addEventListener('click', openSettings);
    $('#btnmode').addEventListener('click', function () {
      S.prefs.theme = S.prefs.theme === 'dark' ? 'light' : 'dark';
      applyTheme(); save();
    });
    window.addEventListener('hashchange', render);
  }

  /* ---------- 启动 ---------- */
  applyTheme();
  if (!location.hash) location.replace('#/home');
  bind();
  render();
  paintTop();
  window.NG = { S: S, ALL: ALL, save: save };
})();
