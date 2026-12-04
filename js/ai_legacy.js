/* 旧AI (強化前)。成績比較のシミュレーション専用で、ゲームでは使わない */
(function (g) {
  'use strict';
  const T = g.Tiles, H = g.Hand;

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
    }
    for (const id of game.doraInd) v[T.tType(id)]++;
    for (const p of game.players) for (const id of p.nuki || []) v[30]++;
    // 三麻は2-8萬が存在しない
    if (game.sanma) for (let t = 1; t <= 7; t++) v[t] = 4;
    return v;
  }

  function ukeire(c, mc, sh, vis, own) {
    let n = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] >= 4) continue;
      c[t]++;
      const s = H.shanten(c, mc);
      c[t]--;
      if (s < sh) n += Math.max(0, 4 - own[t] - vis[t]);
    }
    return n;
  }

  function keepValue(game, p, t, c) {
    const seatT = 27 + game.seatWind(p.idx);
    const roundT = 27 + (game.roundWind % 4);
    let v = 0;
    const doras = game.doraInd.map((id) => T.doraFromIndicator(T.tType(id)));
    if (doras.includes(t)) v += 3;
    if (t >= 27) {
      const yakuhai = t >= 31 || t === seatT || t === roundT;
      v += c[t] >= 2 ? (yakuhai ? 6 : 2) : yakuhai ? 0.6 : -1;
    } else {
      const n = t % 9;
      v += n === 0 || n === 8 ? 0.3 : n === 1 || n === 7 ? 0.8 : 1.2;
      // 孤立度
      const near = (k) => (t + k >= 0 && t + k < 27 && Math.floor((t + k) / 9) === Math.floor(t / 9) ? c[t + k] : 0);
      v += (near(-1) + near(1)) * 0.5 + (near(-2) + near(2)) * 0.25;
    }
    return v;
  }

  function danger(game, pi, t) {
    const threats = game.players.filter((q) => q.idx !== pi && (q.riichi || q.riichiPending));
    let worst = 0;
    const vis = visibleCounts(game, pi);
    for (const r of threats) {
      let d;
      if (r.openRiichi) {
        d = game.waitsOf(r).includes(t) ? 100 : 0;
      } else if (r.discardTypes.has(t)) d = 0;
      else if (t >= 27) d = vis[t] >= 3 ? 0.3 : vis[t] >= 2 ? 1 : 3;
      else {
        const n = t % 9;
        const has = (x) => r.discardTypes.has(x);
        let suji = false;
        if (n <= 2) suji = has(t + 3);
        else if (n >= 6) suji = has(t - 3);
        else suji = has(t - 3) && has(t + 3);
        d = suji ? 2 : n === 0 || n === 8 ? 4 : 6;
      }
      worst = Math.max(worst, d);
    }
    return worst;
  }

  function chooseDiscard(game, pi, o) {
    const p = game.players[pi];
    const c = H.toCounts(p.hand.map(T.tType));
    const mc = p.melds.length;
    const vis = visibleCounts(game, pi);
    const forb = o.forbidden || new Set();
    const types = [...new Set(p.hand.map(T.tType))].filter((t) => !forb.has(t));
    const threats = game.players.some((q) => q.idx !== pi && (q.riichi || q.riichiPending));
    const curSh = H.shanten(c, mc);
    const cands = types.map((t) => {
      c[t]--;
      const sh = H.shanten(c, mc);
      const own = c.slice();
      const uk = sh <= 3 ? ukeire(c, mc, sh, vis, own) : 0;
      c[t]++;
      return { t, sh, uk, keep: keepValue(game, p, t, c), danger: threats ? danger(game, pi, t) : 0 };
    });
    const defend = threats && (curSh >= 2 || (curSh === 1 && Math.random() < 0.4));
    cands.sort((a, b) => {
      // オープン立直への放銃は役満なので絶対回避
      if ((a.danger >= 100) !== (b.danger >= 100)) return a.danger >= 100 ? 1 : -1;
      if (defend) {
        if (a.danger !== b.danger) return a.danger - b.danger;
      }
      if (a.sh !== b.sh) return a.sh - b.sh;
      if (threats && Math.abs(a.danger - b.danger) >= 4) return a.danger - b.danger;
      if (a.uk !== b.uk) return b.uk - a.uk;
      return a.keep - b.keep;
    });
    const best = cands[0];
    const ids = p.hand.filter((id) => T.tType(id) === best.t);
    let id = ids.find((x) => x === p.justDrew) || ids.find((x) => !T.isRedId(x)) || ids[0];
    return { id, sh: best.sh, uk: best.uk };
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
    for (const k of o.kans) {
      const c2 = c.slice();
      if (k.type === 'ankan') {
        c2[k.t] = 0;
        // 打牌前の14枚→カン後11枚(=打牌前相当)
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
      const open = ch.uk >= 5 && Math.random() < 0.3;
      return { type: 'discard', id: ch.id, riichi: true, open };
    }
    return { type: 'discard', id: ch.id };
  }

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

  function callAction(game, pi, o) {
    if (o.ron) return { type: 'ron' };
    const p = game.players[pi];
    if (p.riichi) return { type: 'skip' };
    const t = T.tType(o.tile);
    const c = H.toCounts(p.hand.map(T.tType));
    const mc = p.melds.length;
    const sh = H.shanten(c, mc);
    const threats = game.players.some((q) => q.idx !== pi && q.riichi);
    if (threats && sh >= 2) return { type: 'skip' };
    const seatT = 27 + game.seatWind(pi);
    const roundT = 27 + (game.roundWind % 4);
    const isYakuhai = (x) => x >= 31 || x === seatT || x === roundT;
    const meldTypes = p.melds.flatMap((m) => m.tiles.map(T.tType));
    const yakuhaiMeld = p.melds.some((m) => m.type !== 'chi' && isYakuhai(T.tType(m.tiles[0])));
    const yakuhaiPair = c.some((n, x) => n >= 2 && isYakuhai(x) && x !== t);
    const yaochuInHand = p.hand.filter((id) => T.isYaochu(T.tType(id))).length;
    const tanyaoPath = !T.isYaochu(t) && meldTypes.every((x) => !T.isYaochu(x)) && yaochuInHand <= 2;
    const all = p.hand.map(T.tType).concat(meldTypes);
    let honitsuPath = false;
    for (let s = 0; s < 3; s++) {
      const inS = all.filter((x) => x >= 27 || Math.floor(x / 9) === s).length;
      if (inS >= all.length - 2 && (t >= 27 || Math.floor(t / 9) === s)) honitsuPath = true;
    }
    const hasPath = yakuhaiMeld || yakuhaiPair || honitsuPath;

    if (o.pon) {
      const after = afterCallShanten(c, [t, t], mc);
      if (isYakuhai(t) && after <= sh) return { type: 'pon' };
      if ((hasPath || (tanyaoPath && T.tType(o.tile) === t)) && after < sh && sh <= 3) return { type: 'pon' };
    }
    if (o.chi && o.chi.length) {
      let best = null;
      for (const combo of o.chi) {
        const types = combo.ids.map(T.tType);
        const tan = tanyaoPath && types.every((x) => !T.isYaochu(x));
        if (!hasPath && !tan) continue;
        const after = afterCallShanten(c, types, mc);
        if (after < sh && (!best || after < best.after)) best = { combo, after };
      }
      if (best && sh <= 3) return { type: 'chi', combo: best.combo };
    }
    return { type: 'skip' };
  }

  g.AILegacy = { name: "旧AI", turnAction, callAction, visibleCounts, chooseDiscard };
})(typeof window !== 'undefined' ? window : globalThis);
