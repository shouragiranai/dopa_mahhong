/* タイトル画面の「AI成績」: 事前シミュレーション結果 (js/stats.js) の表示と、ブラウザ内での追加シミュレーション */
(function (g) {
  'use strict';
  let tab = 'yonma';
  let running = null; // { cancel: bool }
  const live = {}; // ブラウザで回した結果 key -> {NEW, OLD} の生データ

  const fmt = (x, d = 2) => (x == null ? '-' : Number(x).toFixed(d));
  const pts = (x) => (x == null ? '-' : Math.round(x).toLocaleString());

  function rankBar(rr) {
    const cls = ['r1', 'r2', 'r3', 'r4'];
    return '<div class="rbar">' + rr.map((v, i) =>
      '<span class="' + cls[i] + '" style="width:' + v + '%">' + (v >= 9 ? (i + 1) + '位 ' + fmt(v, 1) + '%' : '') + '</span>').join('') + '</div>';
  }

  // 1列 = 1 AI
  function table(cols, N) {
    const rows = [
      ['対戦数', (s, c) => c.hanchan.toLocaleString() + ' 半荘'],
      ['局数', (s) => s.hands.toLocaleString()],
      ...Array.from({ length: N }, (_, i) => [(i + 1) + '位率', (s) => fmt(s.rankRate[i]) + '%', i === 0 ? 'hi' : i === N - 1 ? 'lo' : '']),
      ['平均着順', (s) => fmt(s.avgRank, 3), 'key'],
      ['和了率', (s) => fmt(s.winRate) + '%', 'key'],
      ['放銃率', (s) => fmt(s.dealInRate) + '%', 'key'],
      ['立直率', (s) => fmt(s.riichiRate) + '%'],
      ['副露率', (s) => fmt(s.callRate) + '%'],
      ['ツモ率 (和了中)', (s) => fmt(s.tsumoRate) + '%'],
      ['平均打点', (s) => pts(s.avgWin)],
      ['平均放銃点', (s) => pts(s.avgDealIn)],
      ['平均最終持ち点', (s) => pts(s.avgScore)],
      ['飛び率', (s) => fmt(s.bustRate) + '%'],
    ];
    let h = '<table class="stbl"><tr><th></th>' + cols.map((c) => '<th>' + c.name + '</th>').join('') + '</tr>';
    for (const [label, f, cls] of rows) {
      h += '<tr class="' + (cls || '') + '"><td>' + label + '</td>' + cols.map((c) => '<td>' + f(c.s, c) + '</td>').join('') + '</tr>';
    }
    return h + '</table>';
  }

  function section(title, note, res, N) {
    if (!res) return '<div class="ssec"><h3>' + title + '</h3><p class="snote">まだデータがありません</p></div>';
    const hanchan = res.hanchan || (res.OLD ? res.NEW.games : res.NEW.games / N);
    const cols = [{ name: '強化AI', s: res.NEW, hanchan }];
    if (res.OLD) cols.push({ name: '旧AI', s: res.OLD, hanchan });
    let h = '<div class="ssec"><h3>' + title + '</h3><p class="snote">' + note + '</p>';
    h += '<div class="rbars">' + cols.map((c) => '<div class="rrow"><b>' + c.name + '</b>' + rankBar(c.s.rankRate) + '</div>').join('') + '</div>';
    h += table(cols, N);
    if (res.OLD) {
      const d = res.OLD.avgRank - res.NEW.avgRank;
      h += '<p class="sdiff">平均着順 <b>' + (d >= 0 ? d.toFixed(3) + ' 良い' : (-d).toFixed(3) + ' 悪い') + '</b> (理論値 ' + ((N + 1) / 2).toFixed(1) + ')</p>';
    }
    return h + '</div>';
  }

  function render() {
    const el = document.getElementById('aistats');
    const S = g.AI_STATS || {};
    const N = tab === 'sanma' ? 3 : 4;
    const pre = (k) => S[tab + '_' + k];
    const self = pre('self'), vs = pre('vs');
    const liveSelf = live[tab + '_self'], liveVs = live[tab + '_vs'];
    const sum = (r) => r && { NEW: g.Sim.summary(r.NEW, N), OLD: r.OLD.games ? g.Sim.summary(r.OLD, N) : null };
    let h = '<div class="spanel"><button class="sclose" aria-label="閉じる">×</button>';
    h += '<h2>AI成績</h2><div class="stabs">' +
      '<button data-tab="yonma" class="' + (tab === 'yonma' ? 'on' : '') + '">四麻</button>' +
      '<button data-tab="sanma" class="' + (tab === 'sanma' ? 'on' : '') + '">三麻</button></div>';
    h += '<p class="snote">CPUだけで半荘戦を自動対局させた結果です。和了率・放銃率は1局あたりの割合。</p>';
    h += '<div class="sgrid">';
    h += section('強化AI 同士', self ? self.hanchan.toLocaleString() + '半荘 (' + self.date + ' 集計) ・ 全員同じAIなので着順率は均等。和了率・放銃率・打点を見る用' : '', self, N);
    h += section('強化AI vs 旧AI', vs ? '強化AI 1人 vs 旧AI ' + (N - 1) + '人 ・ ' + vs.hanchan.toLocaleString() + '半荘 (' + vs.date + ' 集計)' : '', vs, N);
    h += '</div>';
    h += '<div class="slive"><h3>このブラウザで追加シミュレーション</h3>' +
      '<div class="sbtns">' +
      '<button data-run="self">強化AI同士 100半荘</button>' +
      '<button data-run="vs">強化AI vs 旧AI 100半荘</button>' +
      (running ? '<button data-stop="1" class="stop">停止</button>' : '') +
      '</div><div class="sprog"><div class="sprog-bar" style="width:0%"></div><span></span></div>';
    if (liveSelf) h += section('強化AI 同士 (ブラウザ)', '累計 ' + liveSelf.NEW.games / N + '半荘', sum(liveSelf), N);
    if (liveVs) h += section('強化AI vs 旧AI (ブラウザ)', '累計 ' + liveVs.NEW.games + '半荘', sum(liveVs), N);
    h += '</div></div>';
    el.innerHTML = h;
  }

  async function runLive(mode) {
    if (running) return;
    const N = tab === 'sanma' ? 3 : 4;
    const key = tab + '_' + mode;
    const sanma = tab === 'sanma';
    const total = 100;
    running = { cancel: false };
    const base = live[key] || { NEW: g.Sim.emptyStat(), OLD: g.Sim.emptyStat() };
    render();
    const bar = () => document.querySelector('#aistats .sprog-bar');
    const lab = () => document.querySelector('#aistats .sprog span');
    const t0 = performance.now();
    const st = await g.Sim.run(total, {
      mode, sanma, seed: Math.floor(Math.random() * N),
      cancelled: () => running.cancel,
      onProgress: async (i) => {
        if (bar()) bar().style.width = (i / total) * 100 + '%';
        if (lab()) lab().textContent = i + ' / ' + total + ' 半荘  (' + ((performance.now() - t0) / 1000).toFixed(1) + '秒)';
        await new Promise((r) => setTimeout(r, 0)); // 画面を固めない
      },
    });
    live[key] = { NEW: g.Sim.merge(base.NEW, st.NEW), OLD: g.Sim.merge(base.OLD, st.OLD) };
    running = null;
    if (!document.getElementById('aistats').classList.contains('hidden')) render();
  }

  function open() {
    const el = document.getElementById('aistats');
    el.classList.remove('hidden');
    render();
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('btn-stats');
    const el = document.getElementById('aistats');
    if (!btn || !el) return;
    btn.addEventListener('click', open);
    el.addEventListener('click', (e) => {
      const t = e.target.closest('button');
      if (e.target === el || (t && t.classList.contains('sclose'))) {
        if (running) running.cancel = true;
        el.classList.add('hidden');
        return;
      }
      if (!t) return;
      if (t.dataset.tab && !running) { tab = t.dataset.tab; render(); }
      if (t.dataset.run) runLive(t.dataset.run);
      if (t.dataset.stop && running) running.cancel = true;
    });
  });

  g.StatsView = { open };
})(window);
