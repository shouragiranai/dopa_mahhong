// node tests/sim.js [games] [sanma]  -- 全員CPUで対局を回して例外・点数整合性を確認
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['tiles.js', 'hand.js', 'score.js', 'ai.js', 'game.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
const SANMA = process.argv[3] === 'sanma';
const stats = { nuki: 0, wins: 0, tsumo: 0, ron: 0, draws: 0, aborts: {}, yaku: {}, riichi: 0, open: 0, calls: {}, hands: 0 };
const ui = {
  speedFactor: () => 0, render() {}, async onHandStart() { stats.hands++; }, onDiscard() {},
  async atomicRiichi(g, i, open) { stats.riichi++; if (open) stats.open++; },
  async onNuki(g, i) { stats.nuki++; },
  async onDraw(g, i, drawn) { if (SANMA && drawn >> 2 >= 1 && drawn >> 2 <= 7) throw new Error('2-8萬が出た'); },
  async onCall(g, i, type) { stats.calls[type] = (stats.calls[type] || 0) + 1; },
  async winEffect() {}, async showWin(g, e) {
    stats.wins++; e.tsumo ? stats.tsumo++ : stats.ron++;
    for (const y of e.result.yaku) stats.yaku[y.name] = (stats.yaku[y.name] || 0) + 1;
  },
  async showDraw(g, info) { if (info.abort) stats.aborts[info.kind] = (stats.aborts[info.kind] || 0) + 1; else stats.draws++; },
  async showFinal() {}, async turnAction() { throw new Error('no human'); }, async callAction() { throw new Error('no human'); },
};
(async () => {
  const N = +process.argv[2] || 20; const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const g = new Game(ui, { hanchan: true, sanma: SANMA });
    g.players[0].human = false;
    await g.run();
    const total = g.players.reduce((a, p) => a + p.score, 0) + g.sticks * 1000;
    if (total !== g.startScore * g.N) { console.log('SCORE MISMATCH', total, g.players.map(p => p.score)); process.exit(1); }
  }
  console.log(JSON.stringify(stats, null, 0));
  console.log('ms/hand', ((Date.now() - t0) / stats.hands).toFixed(1));
})().catch(e => { console.error(e); process.exit(1); });
