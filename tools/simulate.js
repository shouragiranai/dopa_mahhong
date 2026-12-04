// AI 対局シミュレーション (CPUコア数ぶん並列)
//   node tools/simulate.js <半荘数> [vs] [--sanma] [--write]
//   既定   … 強化AIだけで対局
//   vs     … 強化AI 1人 vs 旧AI 3人 (三麻は2人)。席は毎回ずらす
//   --write: 結果を js/stats.js に書き出す (タイトル画面の「AI成績」で表示)
//   AIP='{"riskW":7}' でパラメータを上書きして調整できる
const fs = require('fs'), vm = require('vm'), path = require('path');
const { fork } = require('child_process');
const os = require('os');
const ROOT = path.join(__dirname, '..');

function loadEngine() {
  for (const f of ['tiles.js', 'hand.js', 'score.js', 'ai.js', 'ai_legacy.js', 'game.js', 'sim.js']) {
    vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), { filename: f });
  }
  if (process.env.AIP) Object.assign(globalThis.AI.P, JSON.parse(process.env.AIP));
}

if (process.argv[2] === '__worker') {
  const [n, mode, sanma, seed] = [+process.argv[3], process.argv[4], process.argv[5] === '1', +process.argv[6]];
  loadEngine();
  Sim.run(n, { mode, sanma, seed }).then((st) => { process.send(st); process.exit(0); })
    .catch((e) => { console.error(e); process.exit(1); });
} else {
  loadEngine();
  const args = process.argv.slice(2);
  const total = +args.find((a) => /^\d+$/.test(a)) || 100;
  const mode = args.includes('vs') ? 'vs' : 'self';
  const sanma = args.includes('--sanma');
  const write = args.includes('--write');
  const W = Math.min(os.cpus().length, total);
  const t0 = Date.now();
  const jobs = [];
  for (let w = 0; w < W; w++) {
    const n = Math.floor(total / W) + (w < total % W ? 1 : 0);
    jobs.push(new Promise((res, rej) => {
      const c = fork(__filename, ['__worker', n, mode, sanma ? '1' : '0', w * 7919]);
      c.on('message', res);
      c.on('exit', (code) => code && rej(new Error('worker failed ' + code)));
    }));
  }
  Promise.all(jobs).then((parts) => {
    const all = parts.reduce((a, b) => ({ NEW: Sim.merge(a.NEW, b.NEW), OLD: Sim.merge(a.OLD, b.OLD) }));
    const N = sanma ? 3 : 4;
    const res = { mode, sanma, hanchan: total, sec: Math.round((Date.now() - t0) / 1000), NEW: Sim.summary(all.NEW, N) };
    if (mode === 'vs') res.OLD = Sim.summary(all.OLD, N);
    console.log(JSON.stringify(res));
    if (write) {
      const file = path.join(ROOT, 'js', 'stats.js');
      let cur = {};
      if (fs.existsSync(file)) {
        const m = fs.readFileSync(file, 'utf8').match(/AI_STATS = (\{[\s\S]*\});/);
        if (m) cur = JSON.parse(m[1]);
      }
      const key = (sanma ? 'sanma' : 'yonma') + '_' + mode;
      res.date = new Date().toISOString().slice(0, 10);
      cur[key] = res;
      fs.writeFileSync(file, '/* tools/simulate.js --write で生成 */\nwindow.AI_STATS = ' + JSON.stringify(cur, null, 1) + ';\n');
      console.log('wrote', file, key);
    }
  }).catch((e) => { console.error(e); process.exit(1); });
}
