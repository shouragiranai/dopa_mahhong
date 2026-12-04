/* AI 対局シミュレーション本体 (ブラウザ / node 共通)
 * Sim.run(n, {mode, sanma, seed, onProgress, cancelled}) で n 半荘を CPU だけで回して成績を集計する。
 * mode: 'self' = 強化AIのみ / 'vs' = 強化AI 1人 vs 旧AI (強化AIの席は毎回ずらす)
 */
(function (g) {
  'use strict';

  function emptyStat() {
    return { games: 0, ranks: [0, 0, 0, 0], rankSum: 0, hands: 0, wins: 0, tsumo: 0, deals: 0, riichi: 0, calls: 0,
      winPts: 0, dealPts: 0, scoreSum: 0, busted: 0 };
  }

  function merge(a, b) {
    for (const k of Object.keys(a)) {
      if (Array.isArray(a[k])) a[k] = a[k].map((v, i) => v + b[k][i]); else a[k] += b[k];
    }
    return a;
  }

  function summary(s, N) {
    const pct = (x, d) => (d ? Math.round((x / d) * 10000) / 100 : 0);
    return {
      games: s.games, hands: s.hands,
      rankRate: s.ranks.slice(0, N).map((r) => pct(r, s.games)),
      avgRank: s.games ? Math.round((s.rankSum / s.games) * 1000) / 1000 : 0,
      winRate: pct(s.wins, s.hands), dealInRate: pct(s.deals, s.hands),
      riichiRate: pct(s.riichi, s.hands), callRate: pct(s.calls, s.hands),
      tsumoRate: pct(s.tsumo, s.wins),
      avgWin: s.wins ? Math.round(s.winPts / s.wins) : 0,
      avgDealIn: s.deals ? Math.round(s.dealPts / s.deals) : 0,
      avgScore: s.games ? Math.round(s.scoreSum / s.games) : 0,
      bustRate: pct(s.busted, s.games),
    };
  }

  async function run(n, o) {
    o = o || {};
    const mode = o.mode || 'self', sanma = !!o.sanma, seed = o.seed || 0;
    const NEW = g.AI, OLD = g.AILegacy;
    const st = { NEW: emptyStat(), OLD: emptyStat() };
    let cur = null, handHadCall = null;
    const ui = {
      speedFactor: () => 0, render() {}, onDiscard() {},
      async onHandStart() { for (const k of cur) st[k].hands++; handHadCall = new Set(); },
      async atomicRiichi(game, i) { st[cur[i]].riichi++; },
      async onNuki() {}, async onDraw() {},
      async onCall(game, i) { if (!handHadCall.has(i)) { handHadCall.add(i); st[cur[i]].calls++; } },
      async winEffect() {},
      async showWin(game, e) {
        const s = st[cur[e.who]];
        s.wins++; if (e.tsumo) s.tsumo++;
        s.winPts += e.delta[e.who] - (e.sticksGain || 0);
        if (!e.tsumo && e.from != null) { st[cur[e.from]].deals++; st[cur[e.from]].dealPts += -e.delta[e.from]; }
      },
      async showDraw() {}, async showFinal() {},
      async turnAction() { throw new Error('no human'); }, async callAction() { throw new Error('no human'); },
    };
    const N = sanma ? 3 : 4;
    for (let gi = 0; gi < n; gi++) {
      if (o.cancelled && o.cancelled()) break;
      const game = new g.Game(ui, { hanchan: true, sanma });
      cur = [];
      const newSeat = (seed + gi) % N;
      for (let i = 0; i < N; i++) {
        const label = mode === 'self' || i === newSeat ? 'NEW' : 'OLD';
        cur.push(label);
        game.players[i].human = false;
        game.players[i].ai = label === 'NEW' ? NEW : OLD;
      }
      await game.run();
      // 着順: 点数降順、同点は起家に近い方が上
      const order = game.players.map((p, i) => i).sort((a, b) => game.players[b].score - game.players[a].score || a - b);
      order.forEach((pi, r) => {
        const s = st[cur[pi]];
        s.games++; s.ranks[r]++; s.rankSum += r + 1; s.scoreSum += game.players[pi].score;
        if (game.players[pi].score < 0) s.busted++;
      });
      if (o.onProgress) await o.onProgress(gi + 1, st);
    }
    return st;
  }

  g.Sim = { run, merge, summary, emptyStat };
})(typeof window !== 'undefined' ? window : globalThis);
