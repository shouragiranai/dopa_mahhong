// node tests/shape.test.js -- カンチャン/ペンチャン「ドパ」判定
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['tiles.js', 'hand.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
// 萬子は1-9、その他は字牌で埋める(浮き牌)
function counts(nums, filler) { const c = new Array(34).fill(0); for (const n of nums) c[n - 1]++; for (const t of filler) c[t]++; return c; }
const cases = [
  ['4456 + 5 (456+浮き4)', [4, 4, 5, 6], 5, null],
  ['44566 + 5 (456+4_6)', [4, 4, 5, 6, 6], 5, 'カンチャン'],
  ['35 + 4', [3, 5], 4, 'カンチャン'],
  ['12 + 3', [1, 2], 3, 'ペンチャン'],
  ['89 + 7', [8, 9], 7, 'ペンチャン'],
  ['34 + 5 (両面)', [3, 4], 5, null],
  ['345 + 4 (くっつき)', [3, 4, 5], 4, null],
  ['3456 + 5 (34+56読みでなく 345+6 / 456+3)', [3, 4, 5, 6], 5, null],
  ['2357 + 4 (23+57読み→両面が埋まっただけ)', [2, 3, 5, 7], 4, null],
  ['13 + 2 (単独カンチャン)', [1, 3], 2, 'カンチャン'],
  ['3579 + 8 (35+79 → 7_9)', [3, 5, 7, 9], 8, 'カンチャン'],
  ['56789 + 7 (56+789 と見れば両面)', [5, 6, 7, 8, 9], 7, null],
  ['4578 + 6 (45+78 の両面)', [4, 5, 7, 8], 6, null],
  ['1235 + 4 (123+浮き5 にくっついただけ)', [1, 2, 3, 5], 4, null],
  ['5689 + 7 (789+56 で両面が残る → 89 を埋めた)', [5, 6, 8, 9], 7, 'ペンチャン'],
  ['1245 + 3 (123+45 で両面が残る → 12 を埋めた)', [1, 2, 4, 5], 3, 'ペンチャン'],
  ['2346 + 5 (234+6 にくっつく / 46 を埋めると 23 が残る)', [2, 3, 4, 6], 5, null],
  ['1289 + 3 (12 ペンチャン)', [1, 2, 8, 9], 3, 'ペンチャン'],
];
let fail = 0;
for (const [name, nums, w, want] of cases) {
  // 13枚になるよう字牌のトイツ/浮きで埋める(面子にならないよう全部別の字牌+1組)
  const fill = [27, 28, 29, 30, 31, 32, 33, 27, 28, 29, 30, 31, 32].slice(0, 13 - nums.length);
  const got = Hand.fillShape(counts(nums, fill), w - 1, 0);
  const ok = got === want; if (!ok) fail++;
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + ' -> ' + got);
}
console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
