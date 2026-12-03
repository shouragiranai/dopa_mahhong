/* 役判定・符計算・点数計算 (ローカル役込み) */
(function (g) {
  'use strict';
  const T = g.Tiles;
  const H = g.Hand;
  const WIND = ['東', '南', '西', '北'];
  const GREEN = new Set([19, 20, 21, 23, 25, 32]);
  const BENIKUJAKU = new Set([18, 22, 24, 26, 33]);
  const KOKUIISOU = new Set([10, 12, 16, 27, 28, 29, 30]);

  const Y = (name, han, yakuman, extra) => Object.assign({ name, han, yakuman: yakuman || 0 }, extra || {});
  const ceil10 = (x) => Math.ceil(x / 10) * 10;
  const ceil100 = (x) => Math.ceil(x / 100) * 100;

  function calcBase(han, fu) {
    if (han >= 13) return 8000;
    if (han >= 11) return 6000;
    if (han >= 8) return 4000;
    if (han >= 6) return 3000;
    const b = fu * Math.pow(2, han + 2);
    if (han >= 5 || b > 2000) return 2000;
    return b;
  }

  function rankLabel(r) {
    if (r.yakuman) {
      return ['', '役満', 'ダブル役満', 'トリプル役満', '四倍役満', '五倍役満', '六倍役満'][Math.min(r.yakuman, 6)];
    }
    if (r.han >= 13) return '数え役満';
    if (r.han >= 11) return '三倍満';
    if (r.han >= 8) return '倍満';
    if (r.han >= 6) return '跳満';
    if (r.base >= 2000) return '満貫';
    return '';
  }

  /** 状況役 (形に依存しない) */
  function situational(ctx, menzen) {
    const r = [];
    if (ctx.openRiichi) r.push(ctx.doubleRiichi ? Y('ダブルオープン立直', 3) : Y('オープン立直', 2));
    else if (ctx.doubleRiichi) r.push(Y('ダブル立直', 2));
    else if (ctx.riichi) r.push(Y('立直', 1));
    if (ctx.ippatsu && ctx.riichi) r.push(Y('一発', 1));
    if (menzen && ctx.isTsumo) r.push(Y('門前清自摸和', 1));
    if (ctx.rinshan) r.push(Y('嶺上開花', 1));
    if (ctx.chankan) r.push(Y('槍槓', 1));
    if (ctx.haitei) r.push(Y('海底摸月', 1));
    if (ctx.houtei) r.push(Y('河底撈魚', 1));
    if (ctx.tsubame) r.push(Y('燕返し', 1, 0, { local: true }));
    if (ctx.kanburi) r.push(Y('槓振り', 1, 0, { local: true }));
    if (ctx.renhou) r.push(Y('人和', 5, 0, { local: true }));
    return r;
  }

  function situationalYakuman(ctx) {
    const r = [];
    if (ctx.tenhou) r.push(Y('天和', 0, 1));
    if (ctx.chiihou) r.push(Y('地和', 0, 1));
    if (ctx.doubleRiichi && (ctx.haitei || ctx.houtei)) r.push(Y('石の上にも三年', 0, 1, { local: true }));
    if (ctx.dealtIntoOpenRiichi) r.push(Y('オープン立直放銃', 0, 1, { local: true }));
    return r;
  }

  /** 牌の構成だけで決まる役満 */
  function tileSetYakuman(ctx, allTypes, c, noMelds, chiitoi) {
    const r = [];
    if (allTypes.every((t) => t >= 27)) {
      r.push(chiitoi ? Y('大七星', 0, 2, { local: true }) : Y('字一色', 0, 1));
    }
    if (allTypes.every((t) => GREEN.has(t))) r.push(Y('緑一色', 0, 1));
    if (allTypes.every((t) => T.isTerminal(t))) r.push(Y('清老頭', 0, 1));
    if (allTypes.every((t) => BENIKUJAKU.has(t))) r.push(Y('紅孔雀', 0, 1, { local: true }));
    if (allTypes.every((t) => KOKUIISOU.has(t))) r.push(Y('黒一色', 0, 1, { local: true }));
    if (noMelds) {
      const names = ['大数隣', '大車輪', '大竹林'];
      for (let s = 0; s < 3; s++) {
        let ok = true;
        for (let n = 1; n <= 7; n++) if (c[s * 9 + n] !== 2) ok = false;
        if (ok && H.sum(c) === 14) r.push(Y(names[s], 0, 1, { local: true }));
      }
    }
    return r;
  }

  function doraCount(ctx, allTypes, allIds) {
    const count = (inds) => inds.reduce((a, ind) => {
      const d = T.doraFromIndicator(ind);
      return a + allTypes.filter((t) => t === d).length;
    }, 0);
    // 抜きドラ: 抜いた北1枚につき1翻。北がドラ/裏ドラならその分も乗る
    const nuki = ctx.nuki || 0;
    const northHits = (inds) => inds.filter((ind) => T.doraFromIndicator(ind) === 30).length * nuki;
    return {
      dora: count(ctx.doraInd || []) + northHits(ctx.doraInd || []),
      ura: ctx.riichi ? count(ctx.uraInd || []) + northHits(ctx.uraInd || []) : 0,
      aka: allIds.filter(T.isRedId).length,
      nuki,
    };
  }

  function build(ctx, yaku, fu, ymList, info, form) {
    if (ymList.length) {
      const n = ymList.reduce((a, y) => a + y.yakuman, 0);
      const r = { yaku: ymList, yakuman: n, han: 0, fu: 0, base: 8000 * n, form, wait: info.wait };
      r.label = rankLabel(r);
      return r;
    }
    const hanNoDora = yaku.reduce((a, y) => a + y.han, 0);
    if (hanNoDora <= 0) return null;
    const list = yaku.slice();
    const d = info.dora;
    if (d.dora) list.push(Y('ドラ', d.dora, 0, { dora: true }));
    if (d.aka) list.push(Y('赤ドラ', d.aka, 0, { dora: true }));
    if (d.ura) list.push(Y('裏ドラ', d.ura, 0, { dora: true }));
    if (d.nuki) list.push(Y('抜きドラ', d.nuki, 0, { dora: true }));
    const han = hanNoDora + d.dora + d.aka + d.ura + (d.nuki || 0);
    const r = { yaku: list, yakuman: 0, han, fu, base: calcBase(han, fu), form, wait: info.wait };
    r.label = rankLabel(r);
    return r;
  }

  function better(a, b) {
    if (!b) return a;
    if (!a) return b;
    if (a.base !== b.base) return a.base > b.base ? a : b;
    if (a.han !== b.han) return a.han > b.han ? a : b;
    return a.fu >= b.fu ? a : b;
  }

  function waitTypeOf(m, w) {
    const pos = w - m.t;
    if (pos === 1) return 'kanchan';
    if (pos === 0) return m.t % 9 === 6 ? 'penchan' : 'ryanmen';
    return m.t % 9 === 0 ? 'penchan' : 'ryanmen';
  }

  /**
   * 和了評価
   * ctx: { hand:[ids 和了牌込み], melds:[{type,tiles}], winTile:id, isTsumo, seatWind, roundWind,
   *        riichi, doubleRiichi, openRiichi, ippatsu, haitei, houtei, rinshan, chankan,
   *        tenhou, chiihou, renhou, tsubame, kanburi, dealtIntoOpenRiichi, doraInd:[types], uraInd:[types] }
   * 役がなければ null
   */
  function evaluate(ctx) {
    const handTypes = ctx.hand.map(T.tType);
    const c = H.toCounts(handTypes);
    const w = T.tType(ctx.winTile);
    const meldSets = ctx.melds.map((m) => {
      const ts = m.tiles.map(T.tType);
      return {
        kind: m.type === 'chi' ? 'shuntsu' : m.type === 'pon' ? 'koutsu' : 'kantsu',
        t: Math.min.apply(null, ts),
        concealed: m.type === 'ankan',
        called: m.type !== 'ankan',
      };
    });
    const menzen = meldSets.every((s) => !s.called);
    const allIds = ctx.hand.concat.apply(ctx.hand, ctx.melds.map((m) => m.tiles));
    const allTypes = allIds.map(T.tType);
    const dora = doraCount(ctx, allTypes, allIds);
    const seatT = 27 + ctx.seatWind;
    const roundT = 27 + ctx.roundWind;
    const sitY = situational(ctx, menzen);
    const sitYM = situationalYakuman(ctx);
    const noMelds = ctx.melds.length === 0;
    let best = null;

    // 国士無双
    if (noMelds && H.isKokushi(c)) {
      const before = c.slice();
      before[w]--;
      const juusan = T.YAOCHU.every((t) => before[t] === 1);
      const ym = [juusan ? Y('国士無双十三面', 0, 2) : Y('国士無双', 0, 1)].concat(sitYM);
      best = better(best, build(ctx, [], 0, ym, { dora, wait: juusan ? 'juusan' : 'tanki' }, 'kokushi'));
    }

    // 七対子
    if (noMelds && H.isChiitoi(c)) {
      const ym = tileSetYakuman(ctx, allTypes, c, true, true).concat(sitYM);
      const yaku = sitY.slice();
      yaku.push(Y('七対子', 2));
      addTileYaku(yaku, allTypes, true, true);
      best = better(best, build(ctx, yaku, 25, ym, { dora, wait: 'tanki' }, 'chiitoi'));
    }

    // 標準形
    const decs = H.decompose(c);
    for (const d of decs) {
      const placements = [];
      if (d.pair === w) placements.push({ wait: 'tanki', idx: -1 });
      d.mentsu.forEach((m, i) => {
        if (m.kind === 'koutsu' && m.t === w) placements.push({ wait: 'shanpon', idx: i });
        if (m.kind === 'shuntsu' && m.t <= w && w <= m.t + 2) placements.push({ wait: waitTypeOf(m, w), idx: i });
      });
      for (const pl of placements) {
        const sets = d.mentsu.map((m, i) => ({
          kind: m.kind,
          t: m.t,
          concealed: !(m.kind === 'koutsu' && !ctx.isTsumo && i === pl.idx),
          called: false,
        })).concat(meldSets);
        const f = { sets, pair: d.pair, wait: pl.wait };
        const r = evalStandard(ctx, f, { menzen, allTypes, c, seatT, roundT, sitY, sitYM, dora, noMelds, meldSets });
        best = better(best, r);
      }
    }
    return best;
  }

  function addTileYaku(yaku, allTypes, menzen, chiitoi) {
    if (allTypes.every((t) => !T.isYaochu(t))) yaku.push(Y('断么九', 1));
    const hasHonor = allTypes.some((t) => t >= 27);
    const hasTerm = allTypes.some(T.isTerminal);
    if (allTypes.every(T.isYaochu) && hasHonor && hasTerm) yaku.push(Y('混老頭', 2));
    const suits = new Set(allTypes.filter((t) => t < 27).map(T.suitOf));
    if (suits.size === 1) {
      if (hasHonor) yaku.push(Y('混一色', menzen ? 3 : 2));
      else yaku.push(Y('清一色', menzen ? 6 : 5));
    }
    // 五門斉
    const kinds = new Set(allTypes.map((t) => (t < 27 ? T.suitOf(t) : t <= 30 ? 3 : 4)));
    if (kinds.size === 5) yaku.push(Y('五門斉', 2, 0, { local: true }));
  }

  function evalStandard(ctx, f, info) {
    const { menzen, allTypes, c, seatT, roundT } = info;
    const sets = f.sets;
    const pair = f.pair;
    const shuntsu = sets.filter((s) => s.kind === 'shuntsu');
    const kous = sets.filter((s) => s.kind !== 'shuntsu');
    const kans = sets.filter((s) => s.kind === 'kantsu');
    const ankou = kous.filter((s) => s.concealed).length;
    const kouT = new Set(kous.map((s) => s.t));
    const shunT = shuntsu.map((s) => s.t);
    const hasShun = (t) => shunT.includes(t);

    // ---- 役満 ----
    const ym = tileSetYakuman(ctx, allTypes, c, info.noMelds, false).concat(info.sitYM);
    const dragonK = kous.filter((s) => s.t >= 31).length;
    if (dragonK === 3) ym.push(Y('大三元', 0, 1));
    const windK = kous.filter((s) => s.t >= 27 && s.t <= 30).length;
    if (windK === 4) ym.push(Y('大四喜', 0, 2));
    else if (windK === 3 && pair >= 27 && pair <= 30) ym.push(Y('小四喜', 0, 1));
    if (ankou === 4) ym.push(f.wait === 'tanki' ? Y('四暗刻単騎', 0, 2) : Y('四暗刻', 0, 1));
    if (kans.length === 4) ym.push(Y('四槓子', 0, 1));
    if (menzen && info.meldSets.length === 0) {
      for (let s = 0; s < 3; s++) {
        const n = [];
        let total = 0;
        for (let k = 0; k < 9; k++) { n.push(c[s * 9 + k]); total += c[s * 9 + k]; }
        if (total !== 14) continue;
        if (n[0] >= 3 && n[8] >= 3 && n.slice(1, 8).every((x) => x >= 1)) {
          const w = T.tType(ctx.winTile);
          const b = n.slice();
          b[w - s * 9]--;
          const jun = [3, 1, 1, 1, 1, 1, 1, 1, 3].every((x, i) => b[i] === x);
          ym.push(jun ? Y('純正九蓮宝燈', 0, 2) : Y('九蓮宝燈', 0, 1));
        }
      }
    }
    let renkou = 0;
    for (let t = 0; t < 27; t++) {
      if (t % 9 <= 5 && [0, 1, 2, 3].every((k) => kouT.has(t + k))) renkou = 4;
      else if (renkou < 3 && t % 9 <= 6 && [0, 1, 2].every((k) => kouT.has(t + k))) renkou = 3;
    }
    if (renkou === 4) ym.push(Y('四連刻', 0, 1, { local: true }));

    // ---- 通常役 ----
    const yaku = info.sitY.slice();
    const isYakuhai = (t) => t >= 31 || t === seatT || t === roundT;
    const pinfu = menzen && shuntsu.length === 4 && !isYakuhai(pair) && f.wait === 'ryanmen';
    if (pinfu) yaku.push(Y('平和', 1));
    // 一盃口 / 二盃口 / 一色三順
    const sc = {};
    for (const t of shunT) sc[t] = (sc[t] || 0) + 1;
    const sanjun = Object.values(sc).some((x) => x === 3);
    if (sanjun) {
      yaku.push(Y('一色三順', menzen ? 3 : 2, 0, { local: true }));
    } else if (menzen) {
      const pk = Object.values(sc).reduce((a, x) => a + Math.floor(x / 2), 0);
      if (pk >= 2) yaku.push(Y('二盃口', 3));
      else if (pk === 1) yaku.push(Y('一盃口', 1));
    }
    for (const s of kous) {
      if (s.t >= 31) yaku.push(Y('役牌 ' + T.HONOR[s.t - 27], 1));
      if (s.t === seatT) yaku.push(Y('自風 ' + WIND[s.t - 27], 1));
      if (s.t === roundT) yaku.push(Y('場風 ' + WIND[s.t - 27], 1));
    }
    for (let n = 0; n < 7; n++) {
      if (hasShun(n) && hasShun(n + 9) && hasShun(n + 18)) { yaku.push(Y('三色同順', menzen ? 2 : 1)); break; }
    }
    for (let s = 0; s < 3; s++) {
      if (hasShun(s * 9) && hasShun(s * 9 + 3) && hasShun(s * 9 + 6)) { yaku.push(Y('一気通貫', menzen ? 2 : 1)); break; }
    }
    const setYao = (s) => (s.kind === 'shuntsu' ? s.t % 9 === 0 || s.t % 9 === 6 : T.isYaochu(s.t));
    if (shuntsu.length > 0 && sets.every(setYao) && T.isYaochu(pair)) {
      if (allTypes.some((t) => t >= 27)) yaku.push(Y('混全帯么九', menzen ? 2 : 1));
      else yaku.push(Y('純全帯么九', menzen ? 3 : 2));
    }
    if (kous.length === 4) yaku.push(Y('対々和', 2));
    if (ankou === 3) yaku.push(Y('三暗刻', 2));
    if (kans.length === 3) yaku.push(Y('三槓子', 2));
    for (let n = 0; n < 9; n++) {
      if (kouT.has(n) && kouT.has(n + 9) && kouT.has(n + 18)) { yaku.push(Y('三色同刻', 2)); break; }
    }
    if (dragonK === 2 && pair >= 31) yaku.push(Y('小三元', 2));
    if (renkou === 3) yaku.push(Y('三連刻', 2, 0, { local: true }));
    if (info.meldSets.length === 4 && info.meldSets.every((s) => s.called)) {
      yaku.push(Y('十二落抬', 1, 0, { local: true }));
    }
    addTileYaku(yaku, allTypes, menzen, false);

    // ---- 符 ----
    let fu;
    if (pinfu) fu = ctx.isTsumo ? 20 : 30;
    else {
      fu = 20;
      if (menzen && !ctx.isTsumo) fu += 10;
      if (ctx.isTsumo) fu += 2;
      if (f.wait === 'kanchan' || f.wait === 'penchan' || f.wait === 'tanki') fu += 2;
      if (pair >= 31) fu += 2;
      if (pair === seatT) fu += 2;
      if (pair === roundT) fu += 2;
      for (const s of kous) {
        let v = 2;
        if (T.isYaochu(s.t)) v *= 2;
        if (s.concealed) v *= 2;
        if (s.kind === 'kantsu') v *= 4;
        fu += v;
      }
      fu = ceil10(fu);
      if (fu === 20) fu = 30;
    }
    return build(ctx, yaku, fu, ym, { dora: info.dora, wait: f.wait }, 'standard');
  }

  /** 支払い計算 */
  function payment(base, isDealer, isTsumo, sanma) {
    if (isTsumo && sanma) {
      // 三麻ツモ損なし: 北家の分を2人で折半
      if (isDealer) {
        const each = ceil100(base * 3);
        return { dealer: each, child: each, total: each * 2, text: `${each}オール` };
      }
      const d = ceil100(base * 2.5), ch = ceil100(base * 1.5);
      return { dealer: d, child: ch, total: d + ch, text: `${ch}/${d}` };
    }
    if (isTsumo) {
      if (isDealer) {
        const each = ceil100(base * 2);
        return { dealer: each, child: each, total: each * 3, text: `${each}オール` };
      }
      const d = ceil100(base * 2), ch = ceil100(base);
      return { dealer: d, child: ch, total: d + ch * 2, text: `${ch}/${d}` };
    }
    const v = ceil100(base * (isDealer ? 6 : 4));
    return { ron: v, total: v, text: `${v}` };
  }

  g.Score = { evaluate, calcBase, payment, rankLabel, ceil100 };
})(typeof window !== 'undefined' ? window : globalThis);
