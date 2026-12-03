// node tests/shanten.test.js -- 高速版向聴数を素朴な全探索と突き合わせる
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['tiles.js', 'hand.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
function naive(counts, meldCount) {
  const c = counts.slice(); const need = 4 - meldCount; let min = 8;
  (function dfs(i, m, t, p) {
    while (i < 34 && c[i] === 0) i++;
    if (i >= 34) { let mm = Math.min(m, need), tt = t; if (mm + tt > need) tt = need - mm; min = Math.min(min, 2 * (need - mm) - tt - p); return; }
    if (c[i] >= 3) { c[i] -= 3; dfs(i, m + 1, t, p); c[i] += 3; }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; dfs(i, m + 1, t, p); c[i]++; c[i + 1]++; c[i + 2]++; }
    if (c[i] >= 2) { c[i] -= 2; if (!p) dfs(i, m, t, 1); dfs(i, m, t + 1, p); c[i] += 2; }
    if (i < 27 && i % 9 <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; dfs(i, m, t + 1, p); c[i]++; c[i + 1]++; }
    if (i < 27 && i % 9 <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; dfs(i, m, t + 1, p); c[i]++; c[i + 2]++; }
    c[i]--; dfs(i, m, t, p); c[i]++;
  })(0, 0, 0, 0);
  return min;
}
let bad = 0;
for (let k = 0; k < 3000; k++) {
  const pool = k % 3 === 0 ? 36 : 136; // 1/3は清一色寄り
  const mc = k % 5 === 0 ? 1 : 0; const n = (k % 2 ? 14 : 13) - mc * 3;
  const ids = Array.from({ length: pool }, (_, i) => i).sort(() => Math.random() - .5).slice(0, n);
  const c = Hand.toCounts(ids.map(i => i >> 2));
  const a = Hand.shantenNormal(c, mc), b = naive(c, mc);
  if (a !== b) { bad++; if (bad < 5) console.log('MISMATCH', ids.map(i => i >> 2).sort((x, y) => x - y).join(','), a, b); }
}
console.log(bad ? bad + ' mismatches' : 'shanten OK'); process.exit(bad ? 1 : 0);
