/* CPU思考 (強化版)
 * 打牌は「攻撃の価値 (向聴数・受け入れ・打点) − 放銃リスク (危険度 × 相手の脅威)」で選ぶ。
 * 危険度は 現物 / リーチ後の通過牌 / 筋 / 壁(ノーチャンス) / ワンチャンス / 字牌の見え枚数 / ドラ で見積もる。
 */
(function (g) {
  'use strict';
  const T = g.Tiles, H = g.Hand;

  // シミュレーションで調整したパラメータ
  const P = {
    riskW: 6, // 危険度1あたりの減点
    dealerMul: 1.4, // 親リーチは痛い
    openThreat3: 0.3, // 3副露の脅威度
    openThreat2: 0, // 2副露の脅威度 (下げた方が成績が良かった)
    openRiichiRate: 0.08, // オープンリーチする割合 (待ちが多い時だけ)
  };

  function visibleCounts(game, pi) {
    const v = new Array(34).fill(0);
    for (const p of game.players) {
      for (const d of p.discards) if (!d.called) v[T.tType(d.id)]++;
      for (const m of p.melds) {
        for (const id of m.tiles) v[T.tType(id)]++;
      }
      if (p.idx !== pi && p.openRiichi && (p.riichi || p.riichiPending)) {
        for (const id of p.hand) v[T.tType(id)]++;
      }
      v[30] += (p.nuki || []).length;
    }
    for (const id of game.doraInd) v[T.tType(id)]++;
    // 三麻は2-8萬が存在しない
    if (game.sanma) for (let t = 1; t <= 7; t++) v[t] = 4;
    return v;
  }

  function ukeire(c, mc, sh, vis, own) {
    let n = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] >= 4) continue;
      const rest = 4 - own[t] - vis[t];
      if (rest <= 0) continue;
      c[t]++;
      const s = H.shanten(c, mc);
      c[t]--;
      if (s < sh) n += rest;
    }
    return n;
  }

  const yakuhaiOf = (game, pi) => {
    const seatT = 27 + game.seatWind(pi);
    const roundT = 27 + (game.roundWind % 4);
    return (x) => x >= 31 || x === seatT || x === roundT;
  };

  /** 打点の目安 (翻) */
  function valueHan(game, p, c) {
    const doras = game.doraInd.map((id) => T.doraFromIndicator(T.tType(id)));
    const allIds = p.hand.concat(...p.melds.map((m) => m.tiles));
    let han = 0;
    for (const id of allIds) {
      const t = T.tType(id);
      han += doras.filter((d) => d === t).length;
      if (T.isRedId(id)) han++;
    }
    han += (p.nuki || []).length * (1 + doras.filter((d) => d === 30).length);
    const yh = yakuhaiOf(game, p.idx);
    for (const m of p.melds) if (m.type !== 'chi' && yh(T.tType(m.tiles[0]))) han++;
    for (let t = 27; t < 34; t++) if (c[t] >= 3 && yh(t)) han++;
    if (p.melds.length === 0) han++; // リーチ分
    return han;
  }

  // ---------- 守備 ----------
  function threatsOf(game, pi) {
    const res = [];
    for (const q of game.players) {
      if (q.idx === pi) continue;
      const mul = q.idx === game.dealer ? P.dealerMul : 1;
      if (q.riichi || q.riichiPending) res.push({ q, level: mul, riichi: true });
      else if (q.melds.length >= 3) res.push({ q, level: P.openThreat3 * mul });
      else if (q.melds.length === 2 && q.discards.length >= 8) res.push({ q, level: P.openThreat2 * mul });
    }
    return res;
  }

  /** 牌 t の q に対する危険度 (0〜10)。オープンリーチの当たり牌は 100 */
  function dangerVs(game, q, t, vis, doras) {
    if (q.openRiichi && (q.riichi || q.riichiPending)) return game.waitsOf(q).includes(t) ? 100 : 0;
    if (q.discardTypes.has(t)) return 0; // 現物
    if (q.safeAfterRiichi && q.safeAfterRiichi.has(t)) return 0; // リーチ後に見逃した牌
    const isDora = doras.includes(t);
    let d;
    if (t >= 27) {
      const seen = vis[t];
      d = seen >= 3 ? 0.2 : seen === 2 ? 1.2 : seen === 1 ? 2.4 : 3.2;
    } else {
      const n = t % 9;
      const has = (x) => q.discardTypes.has(x);
      // 両面で t に当たる形が「壁」で消えているか
      const gone = (x) => x < 0 || x > 8 || vis[t - n + x] >= 4;
      const oneCh = (x) => x >= 0 && x <= 8 && vis[t - n + x] === 3;
      let sujiLo = n - 3 < 0 || has(t - 3); // t-3 が現物 → (t-2,t-1) 両面は無い
      let sujiHi = n + 3 > 8 || has(t + 3);
      // 壁: t-1 か t-2 が4枚見え → 下側の両面なし
      if (n >= 1 && (gone(n - 1) || gone(n - 2))) sujiLo = true;
      if (n <= 7 && (gone(n + 1) || gone(n + 2))) sujiHi = true;
      if (sujiLo && sujiHi) {
        // 両面には当たらない: 単騎・シャンポン・カンチャン・ペンチャン
        d = n === 0 || n === 8 ? 1.0 : n === 1 || n === 7 ? 1.6 : 2.2;
      } else if (sujiLo || sujiHi) {
        d = n === 0 || n === 8 ? 2.5 : n === 1 || n === 7 ? 4 : 5;
      } else {
        d = n === 1 || n === 7 ? 6.5 : 8;
      }
      if (!(sujiLo && sujiHi) && ((n >= 1 && oneCh(n - 1)) || (n <= 7 && oneCh(n + 1)))) d *= 0.75;
      if (vis[t] >= 3) d *= 0.6; // 残り1枚: シャンポン・単騎がほぼ無い
    }
    if (isDora) d *= 1.3;
    return d;
  }

  function riskOf(game, pi, t, threats, vis, doras) {
    let r = 0;
    for (const th of threats) {
      const d = dangerVs(game, th.q, t, vis, doras);
      if (d >= 100) return 1e6;
      r += d * th.level;
    }
    return r;
  }

  // ---------- 打牌選択 ----------
  function keepValue(game, p, t, c) {
    const yh = yakuhaiOf(game, p.idx);
    let v = 0;
    const doras = game.doraInd.map((id) => T.doraFromIndicator(T.tType(id)));
    if (doras.includes(t)) v += 3;
    if (t >= 27) {
      v += c[t] >= 2 ? (yh(t) ? 6 : 2) : yh(t) ? 0.6 : -1;
    } else {
      const n = t % 9;
      v += n === 0 || n === 8 ? 0.3 : n === 1 || n === 7 ? 0.8 : 1.2;
      const near = (k) => (t + k >= 0 && t + k < 27 && Math.floor((t + k) / 9) === Math.floor(t / 9) ? c[t + k] : 0);
      v += (near(-1) + near(1)) * 0.5 + (near(-2) + near(2)) * 0.25;
    }
    return v;
  }

  function attackScore(sh, uk, han) {
    if (sh <= 0) return 100 + 2.5 * Math.min(uk, 16) + 6 * han;
    if (sh === 1) return 55 + 1.0 * Math.min(uk, 40) + 3 * han;
    if (sh === 2) return 30 + 0.4 * uk + han;
    return 15 - 3 * (sh - 3) + 0.2 * uk;
  }

  function chooseDiscard(game, pi, o) {
    const p = game.players[pi];
    const c = H.toCounts(p.hand.map(T.tType));
    const mc = p.melds.length;
    const vis = visibleCounts(game, pi);
    const forb = o.forbidden || new Set();
    const types = [...new Set(p.hand.map(T.tType))].filter((t) => !forb.has(t));
    const threats = threatsOf(game, pi);
    const doras = game.doraInd.map((id) => T.doraFromIndicator(T.tType(id)));
    let best = null;
    for (const t of types) {
      c[t]--;
      const sh = H.shanten(c, mc);
      const uk = sh <= 3 ? ukeire(c, mc, sh, vis, c) : 0;
      const han = valueHan(game, p, c);
      const keep = keepValue(game, p, t, c);
      c[t]++;
      const risk = threats.length ? riskOf(game, pi, t, threats, vis, doras) : 0;
      const score = attackScore(sh, uk, han) - P.riskW * risk - 0.3 * keep;
      if (!best || score > best.score) best = { t, sh, uk, score, risk };
    }
    const ids = p.hand.filter((id) => T.tType(id) === best.t);
    const id = ids.find((x) => x === p.justDrew) || ids.find((x) => !T.isRedId(x)) || ids[0];
    return { id, sh: best.sh, uk: best.uk, risk: best.risk };
  }

  /** 役ありでダマ満貫以上ならダマ、それ以外はリーチ */
  function wantDama(game, pi, discardId) {
    const S = g.Score;
    if (!S) return false;
    const p = game.players[pi];
    const hand = p.hand.filter((x) => x !== discardId);
    const c = H.toCounts(hand.map(T.tType));
    const ws = H.waits(c, p.melds.length);
    let bestBase = 0;
    for (const w of ws) {
      const wid = w * 4 + 3; // 赤でない代表ID
      const r = S.evaluate({
        hand: hand.concat([wid]), melds: p.melds, winTile: wid, isTsumo: false,
        seatWind: game.seatWind(pi), roundWind: game.roundWind % 4,
        doraInd: game.doraInd.map(T.tType), uraInd: [], nuki: (p.nuki || []).length,
      });
      if (!r) return false; // 役なしの待ちがある → リーチ
      bestBase = Math.max(bestBase, r.base);
    }
    return bestBase >= 2000;
  }

  function turnAction(game, pi, o) {
    const p = game.players[pi];
    if (o.tsumo) return { type: 'tsumo' };
    if (o.nuki) {
      // 国士を狙っている時以外は北を抜く
      const c0 = H.toCounts(p.hand.map(T.tType));
      if (p.riichi || p.melds.length || H.shantenKokushi(c0) > 2) return { type: 'nuki' };
    }
    if (o.kyushu) {
      const c = H.toCounts(p.hand.map(T.tType));
      if (H.shantenKokushi(c) > 3) return { type: 'kyushu' };
    }
    if (p.riichi) {
      if (o.kans.length) return o.kans[0];
      return { type: 'discard', id: o.drawn };
    }
    const c = H.toCounts(p.hand.map(T.tType));
    const mc = p.melds.length;
    const sh = H.shanten(c, mc);
    const threatened = threatsOf(game, pi).some((th) => th.riichi);
    for (const k of o.kans) {
      if (threatened) break; // 相手リーチ中はドラを増やさない
      const c2 = c.slice();
      if (k.type === 'ankan') {
        c2[k.t] = 0;
        let best = 99;
        for (let t = 0; t < 34; t++) if (c2[t]) { c2[t]--; best = Math.min(best, H.shanten(c2, mc + 1)); c2[t]++; }
        if (best <= sh) return k;
      } else {
        c2[k.t]--;
        let best = 99;
        for (let t = 0; t < 34; t++) if (c2[t]) { c2[t]--; best = Math.min(best, H.shanten(c2, mc)); c2[t]++; }
        if (best <= sh && sh <= 1) return k;
      }
    }
    const ch = chooseDiscard(game, pi, o);
    if (ch.sh === 0 && o.riichi.has(T.tType(ch.id))) {
      if (wantDama(game, pi, ch.id)) return { type: 'discard', id: ch.id };
      const open = ch.uk >= 7 && Math.random() < P.openRiichiRate;
      return { type: 'discard', id: ch.id, riichi: true, open };
    }
    return { type: 'discard', id: ch.id };
  }

  // ---------- 鳴き ----------
  function afterCallShanten(c, removeTypes, mc) {
    const c2 = c.slice();
    for (const t of removeTypes) c2[t]--;
    let best = 99;
    for (let t = 0; t < 34; t++) {
      if (!c2[t]) continue;
      c2[t]--;
      best = Math.min(best, H.shanten(c2, mc + 1));
      c2[t]++;
    }
    return best;
  }

  /** 鳴いた後も役が見込めるか */
  function yakuPath(game, pi, p, c, called, isPon) {
    const yh = yakuhaiOf(game, pi);
    const meldTypes = p.melds.flatMap((m) => m.tiles.map(T.tType));
    if (isPon && yh(called[0])) return 'yakuhai';
    if (p.melds.some((m) => m.type !== 'chi' && yh(T.tType(m.tiles[0])))) return 'yakuhai';
    for (let t = 27; t < 34; t++) if (yh(t) && c[t] >= 3) return 'yakuhai';
    const handTypes = [];
    c.forEach((n, t) => { for (let k = 0; k < n; k++) handTypes.push(t); });
    const after = handTypes.concat(meldTypes, called);
    // 断么九: 么九牌が手牌に1枚以下 (すぐ切れる)
    if (called.every((x) => !T.isYaochu(x)) && meldTypes.every((x) => !T.isYaochu(x)) &&
      handTypes.filter((x) => T.isYaochu(x)).length <= 1) return 'tanyao';
    // 混一色/清一色: 1色+字牌以外が2枚以下
    for (let s = 0; s < 3; s++) {
      const off = after.filter((x) => x < 27 && Math.floor(x / 9) !== s).length;
      const meldOff = meldTypes.concat(called).some((x) => x < 27 && Math.floor(x / 9) !== s);
      if (!meldOff && off <= 2) return 'honitsu';
    }
    // 対々和: ポンのみで対子が多い
    if (isPon && p.melds.every((m) => m.type !== 'chi')) {
      const pairs = c.filter((n) => n >= 2).length;
      if (pairs + p.melds.length >= 4) return 'toitoi';
    }
    // 役牌の対子があれば後で鳴ける
    for (let t = 27; t < 34; t++) if (yh(t) && c[t] === 2 && !(isPon && called[0] === t)) return 'yakuhai-pair';
    return null;
  }

  function callAction(game, pi, o) {
    if (o.ron) return { type: 'ron' };
    const p = game.players[pi];
    if (p.riichi) return { type: 'skip' };
    const t = T.tType(o.tile);
    const c = H.toCounts(p.hand.map(T.tType));
    const mc = p.melds.length;
    const sh = H.shanten(c, mc);
    const threatened = threatsOf(game, pi).some((th) => th.riichi);
    const yh = yakuhaiOf(game, pi);

    let best = null;
    const consider = (type, removeTypes, extra) => {
      const after = afterCallShanten(c, removeTypes, mc);
      if (after >= sh && !(type === 'pon' && yh(t) && after <= sh)) return;
      if (threatened && after > 0) return; // リーチ者がいる時は聴牌になる鳴きだけ
      const path = yakuPath(game, pi, p, c, removeTypes.concat([t]), type === 'pon');
      if (!path) return;
      if (path === 'yakuhai-pair' && after > 1) return;
      if (after > 2 && !(type === 'pon' && yh(t))) return; // 遠すぎる鳴きはしない
      if (!best || after < best.after) best = Object.assign({ type, after }, extra || {});
    };
    if (o.pon) consider('pon', [t, t]);
    if (o.chi && o.chi.length) {
      for (const combo of o.chi) consider('chi', combo.ids.map(T.tType), { combo });
    }
    if (!best) return { type: 'skip' };
    return best.type === 'chi' ? { type: 'chi', combo: best.combo } : { type: 'pon' };
  }

  g.AI = { name: '強化AI', P, turnAction, callAction, visibleCounts, chooseDiscard, dangerVs, threatsOf };
})(typeof window !== 'undefined' ? window : globalThis);
