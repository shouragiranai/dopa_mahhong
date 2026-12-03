// node tests/score.test.js
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['tiles.js', 'hand.js', 'score.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'));
const { Tiles: T, Hand: H, Score: S } = globalThis;
// "123m456p789s11z" style -> ids (uses copies 1.. to avoid red unless '0')
function parse(str) {
  const used = {}; const ids = [];
  const re = /([0-9]+)([mpsz])/g; let m;
  while ((m = re.exec(str))) {
    for (const ch of m[1]) {
      let n = +ch, red = n === 0; if (red) n = 5;
      const t = m[2] === 'z' ? 26 + n : { m: 0, p: 9, s: 18 }[m[2]] + n - 1;
      if (red) { ids.push(t * 4); continue; }
      used[t] = used[t] || 0; const order = (t===4||t===13||t===22) ? [1,2,3,0] : [1,2,3,0]; ids.push(t * 4 + order[used[t]++]);
    }
  }
  return ids;
}
function ev(hand, win, o = {}) {
  const ids = parse(hand); const w = parse(win)[0];
  // replace a matching id in hand with win id
  return S.evaluate(Object.assign({ hand: ids, melds: [], winTile: ids.find(i => (i >> 2) === (w >> 2)), isTsumo: false, seatWind: 1, roundWind: 0, doraInd: [], uraInd: [] }, o));
}
let fail = 0;
function check(name, r, han, fu, base, yakuNames) {
  const got = r ? `${r.han}han ${r.fu}fu base${r.base} [${r.yaku.map(y => y.name + (y.yakuman ? '*' + y.yakuman : y.han)).join(',')}]` : 'null';
  let ok = r && (han == null || r.han === han) && (fu == null || r.fu === fu) && (base == null || r.base === base);
  if (ok && yakuNames) ok = yakuNames.every(n => r.yaku.some(y => y.name === n));
  if (han === null && fu === null && base === null && !yakuNames) ok = r === null;
  console.log((ok ? 'OK  ' : 'FAIL') + ' ' + name + ': ' + got);
  if (!ok) fail++;
}
check('pinfu tanyao ron', ev('234m567p234s66s345p', '3p', { }), 2, 30, 480, ['平和', '断么九']);
check('pinfu tsumo', ev('234m567p234s66s345p', '3p', { isTsumo: true }), 3, 20, 640, ['平和', '門前清自摸和']);
check('chiitoi', ev('1122m3344p5566s77z', '7z'), 2, 25, 400, ['七対子']);
check('kokushi13', ev('19m19p19s12345677z', '7z'), null, null, 16000, ['国士無双十三面']);
check('suuankou tanki', ev('111m222p333s444s55z', '5z', { isTsumo: true }), null, null, 16000, ['四暗刻単騎']);
check('no yaku', ev('123m456p789s11z234p', '2p', { }), null, null, null);
check('daisharin', ev('22334455667788p', '8p'), null, null, 8000, ['大車輪']);
check('daichisei', ev('11223344556677z', '7z'), null, null, 16000, ['大七星']);
check('chuuren junsei', ev('11123456789999m', '9m'), null, null, 16000, ['純正九蓮宝燈']);
check('sanrenkou', ev('222333444m567p11z', '1z', { riichi: true }), null, null, null, ['三連刻']);
check('isshoku sanjun open', S.evaluate({hand: parse('123m123m456p99s'), melds:[{type:'chi',tiles:parse('123m')}], winTile: parse('6p')[0], isTsumo:true, seatWind:1, roundWind:0, doraInd:[], uraInd:[]}), null, null, null, ['一色三順']);
check('uumensai', ev('123m456p789s111z55z', '5z'), null, null, null, ['五門斉']);
check('chinitsu ittsu', ev('123456789m11155m', '5m', {isTsumo:true}), null, null, null, ['清一色', '一気通貫']);
check('kokuiisou', ev('222444888p11122z', '1z'), null, null, 8000, ['黒一色']);
check('open riichi deal-in', ev('234m567p234s66s345p', '3p', { riichi: true, openRiichi: true, dealtIntoOpenRiichi: true }), null, null, 8000, ['オープン立直放銃']);
console.log(S.payment(2000, false, true), S.payment(960, false, false), S.payment(2000, true, true));
console.log('shanten tenpai', H.shanten(H.toCounts(parse('123m456p789s1z234p').map(i=>i>>2)), 0));
console.log(fail ? fail + ' FAILED' : 'ALL OK'); process.exit(fail ? 1 : 0);
