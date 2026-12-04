/* 対局エンジン */
(function (g) {
  'use strict';
  const T = g.Tiles, H = g.Hand, S = g.Score;
  const CPU_NAMES = ['ドパ美', 'ネオン丸', 'ギガ太'];

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const sortIds = (ids) => ids.sort((a, b) => (a >> 2) - (b >> 2) || a - b);
  const countsOf = (ids) => H.toCounts(ids.map(T.tType));

  class Game {
    constructor(ui, opts) {
      this.ui = ui;
      this.opts = opts || {};
      // 三麻 (雀魂ルール): 35000点持ち40000点返し / 2-8萬なし / チーなし / 北抜き / ツモ損なし
      this.sanma = !!this.opts.sanma;
      this.N = this.sanma ? 3 : 4;
      T.sanma = this.sanma;
      this.startScore = this.sanma ? 35000 : 25000;
      this.target = this.sanma ? 40000 : 30000;
      this.players = Array.from({ length: this.N }, (_, i) => ({
        idx: i, human: i === 0, name: i === 0 ? 'あなた' : CPU_NAMES[i - 1], score: this.startScore,
        hand: [], melds: [], discards: [], discardTypes: new Set(), nuki: [],
      }));
      this.lengthWinds = this.opts.hanchan ? 2 : 1;
      this.roundWind = 0;
      this.handNo = 0;
      this.honba = 0;
      this.sticks = 0;
      this.dealer = Math.floor(Math.random() * this.N);
      this.startDealer = this.dealer;
      this.over = false;
      this.wall = [];
      this.dead = [];
      this.doraInd = [];
      this.uraInd = [];
      this.reveal = false;
      this.current = this.dealer;
    }

    sleep(ms) {
      const f = this.ui.speedFactor();
      if (!f) return Promise.resolve(); // シミュレーションは待たない
      return new Promise((r) => setTimeout(r, ms * f));
    }
    seatWind(i) { return (i - this.dealer + this.N) % this.N; }
    /** 鳴いた相手の向き (1:下家 2:対面 3:上家)。三麻は対面がいない */
    relSeat(from, to) {
      const r = (from - to + this.N) % this.N;
      return this.sanma && r === 2 ? 3 : r;
    }
    roundLabel() {
      return ['東', '南', '西', '北'][this.roundWind % 4] + (this.handNo + 1) + '局';
    }

    async run() {
      while (!this.over) {
        const res = await this.playHand();
        this.advance(res);
      }
      // 供託はトップへ
      if (this.sticks) {
        const top = this.ranking()[0];
        top.score += this.sticks * 1000;
        this.sticks = 0;
      }
      await this.ui.showFinal(this);
    }

    ranking() {
      return this.players.slice().sort((a, b) => b.score - a.score ||
        ((a.idx - this.startDealer + this.N) % this.N) - ((b.idx - this.startDealer + this.N) % this.N));
    }

    advance(res) {
      const renchan = res.type === 'win' ? res.dealerWon : res.type === 'draw' ? res.dealerTenpai : true;
      if (res.type === 'win') this.honba = renchan ? this.honba + 1 : 0;
      else this.honba++;
      if (this.players.some((p) => p.score < 0)) { this.over = true; return; }
      const rank = this.ranking();
      const topScore = rank[0].score;
      const isLast = this.roundWind === this.lengthWinds - 1 && this.handNo === this.N - 1;
      const extension = this.roundWind >= this.lengthWinds;
      if (extension && topScore >= this.target) { this.over = true; return; }
      if (isLast) {
        if (!renchan && topScore >= this.target) { this.over = true; return; }
        if (renchan && rank[0].idx === this.dealer && topScore >= this.target) { this.over = true; return; }
      }
      if (!renchan) {
        this.dealer = (this.dealer + 1) % this.N;
        this.handNo++;
        if (this.handNo === this.N) {
          this.handNo = 0;
          this.roundWind++;
          if (this.roundWind > this.lengthWinds) this.over = true; // 延長は1風まで
        }
      }
    }

    // ---------------- 局 ----------------
    async playHand() {
      let all = Array.from({ length: 136 }, (_, i) => i);
      if (this.sanma) all = all.filter((id) => { const t = T.tType(id); return t === 0 || t > 7; });
      const wall = shuffle(all);
      this.dead = wall.splice(wall.length - 14, 14);
      this.wall = wall;
      // 嶺上牌 (dead[0..3]) は引くたびに海底側から補充する
      this.rinshan = this.dead.slice(0, 4);
      this.doraInd = [this.dead[4]];
      this.uraInd = [this.dead[9]];
      this.rinshanIdx = 0;
      this.kanCount = 0;
      this.kanOwners = [];
      this.anyCall = false;
      this.reveal = false;
      this.lastDiscard = null;
      for (const p of this.players) {
        Object.assign(p, {
          hand: [], melds: [], discards: [], discardTypes: new Set(),
          riichi: false, doubleRiichi: false, openRiichi: false, riichiPending: false, ippatsu: false,
          tempFuriten: false, riichiFuriten: false, drawCount: 0, justDrew: null, kuikae: null, nagashiOk: true, nuki: [],
          safeAfterRiichi: new Set(),
        });
      }
      for (let k = 0; k < 13; k++) {
        for (let i = 0; i < this.N; i++) this.players[(this.dealer + i) % this.N].hand.push(this.wall.shift());
      }
      for (const p of this.players) sortIds(p.hand);
      this.current = this.dealer;
      this.ui.render(this);
      await this.ui.onHandStart(this);
      return this.loop();
    }

    async loop() {
      let cur = this.dealer;
      let mode = 'draw'; // draw | rinshan | discardOnly
      let afterKan = false;
      let fromNuki = false;
      for (;;) {
        const p = this.players[cur];
        this.current = cur;
        let drawn = null, isRinshan = false;
        if (mode === 'draw' || mode === 'rinshan') {
          if (mode === 'draw') {
            if (this.wall.length === 0) return this.exhaustiveDraw();
            drawn = this.wall.shift();
            afterKan = false;
          } else {
            drawn = this.rinshan.shift();
            if (this.wall.length) this.rinshan.push(this.wall.pop());
            isRinshan = true;
            afterKan = !fromNuki;
          }
          const before = countsOf(p.hand);
          p.hand.push(drawn);
          p.justDrew = drawn;
          if (!fromNuki) p.drawCount++;
          fromNuki = false;
          p.tempFuriten = false;
          p.kuikae = null;
          await this.ui.onDraw(this, cur, drawn, before);
        }

        const opts = this.turnOptions(cur, drawn, isRinshan);
        const act = p.human ? await this.ui.turnAction(this, cur, opts) : await this.aiTurn(cur, opts);

        if (opts.tsumo && act.type !== 'tsumo' && p.riichi) p.riichiFuriten = true;
        if (act.type === 'tsumo' && opts.tsumo) {
          return this.finishWins([{ who: cur, tsumo: true, tile: drawn, result: opts.tsumo }]);
        }
        if (act.type === 'kyushu' && opts.kyushu) return this.abortive('九種九牌', cur);
        if (act.type === 'nuki' && opts.nuki) {
          // 北抜き: 抜きドラにして嶺上牌をツモる (一発は消えない)
          const nid = p.hand.includes(drawn) && T.tType(drawn) === 30 ? drawn : p.hand.find((x) => T.tType(x) === 30);
          p.hand.splice(p.hand.indexOf(nid), 1);
          sortIds(p.hand);
          p.nuki.push(nid);
          p.justDrew = null;
          await this.ui.onNuki(this, cur, nid);
          mode = 'rinshan';
          fromNuki = true;
          continue;
        }
        if (act.type === 'ankan' || act.type === 'kakan') {
          const r = await this.doKan(cur, act);
          if (r) return r;
          mode = 'rinshan';
          continue;
        }

        // ---- 打牌 ----
        const id = act.id;
        const declaring = !!act.riichi && opts.riichi.has(T.tType(id));
        const doubleCand = p.discards.length === 0 && !this.anyCall;
        p.hand.splice(p.hand.indexOf(id), 1);
        sortIds(p.hand);
        const t = T.tType(id);
        p.discards.push({ id, riichi: declaring, called: false, tsumogiri: id === p.justDrew });
        p.discardTypes.add(t);
        // リーチ者が見逃した牌はその人に対して安全 (同巡・リーチ後フリテン)
        for (const q of this.players) if (q !== p && q.riichi) q.safeAfterRiichi.add(t);
        if (!T.isYaochu(t)) p.nagashiOk = false;
        p.justDrew = null;
        p.kuikae = null;
        if (p.riichi) p.ippatsu = false;
        this.lastDiscard = { who: cur, id };
        if (declaring) {
          p.riichiPending = true;
          p.openRiichi = !!act.open;
        }
        this.ui.onDiscard(this, cur, id);
        if (declaring) await this.ui.atomicRiichi(this, cur, !!act.open);
        else await this.sleep(p.human ? 120 : 250);

        const resp = await this.collectResponses(cur, id, 'discard', { tsubame: declaring, kanburi: afterKan });
        const rons = resp.filter((r) => r.action.type === 'ron');
        if (rons.length >= 3) return this.abortive('三家和', -1);
        if (rons.length) {
          return this.finishWins(rons.map((r) => ({ who: r.who, from: cur, tsumo: false, tile: id, result: r.opts.ron })));
        }
        if (declaring) {
          p.riichi = true;
          p.riichiPending = false;
          p.doubleRiichi = doubleCand;
          p.ippatsu = true;
          p.score -= 1000;
          this.sticks++;
          this.ui.render(this);
        }
        if (!this.sanma && this.players.every((q) => q.riichi)) return this.abortive('四家立直', -1);
        if (!this.sanma && !this.anyCall && this.players.every((q) => q.discards.length === 1)) {
          const ft = this.players.map((q) => T.tType(q.discards[0].id));
          if (ft[0] >= 27 && ft[0] <= 30 && ft.every((x) => x === ft[0])) return this.abortive('四風連打', -1);
        }
        if (this.kanCount === 4 && new Set(this.kanOwners).size > 1) return this.abortive('四開槓', -1);

        const calls = resp.filter((r) => r.action.type !== 'skip');
        const call = calls.find((r) => r.action.type === 'pon' || r.action.type === 'kan') ||
          calls.find((r) => r.action.type === 'chi');
        if (call) {
          await this.doCall(call.who, cur, id, call.action, call.opts);
          cur = call.who;
          mode = call.action.type === 'kan' ? 'rinshan' : 'discardOnly';
          continue;
        }
        cur = (cur + 1) % this.N;
        mode = 'draw';
      }
    }

    turnOptions(cur, drawn, isRinshan) {
      const p = this.players[cur];
      const o = {
        drawn, tsumo: null, riichi: new Set(), kans: [], kyushu: false, nuki: false,
        forbidden: p.kuikae, riichiLocked: p.riichi,
      };
      if (drawn == null) return o;
      // 北抜き (リーチ後はツモった北だけ)
      if (this.sanma && this.wall.length > 0 && p.hand.some((id) => T.tType(id) === 30)) {
        o.nuki = !p.riichi || T.tType(drawn) === 30;
      }
      const c = countsOf(p.hand);
      const mc = p.melds.length;
      if (H.isAgari(c, mc)) {
        const first = !this.anyCall && p.drawCount === 1 && p.discards.length === 0;
        o.tsumo = this.evalWin(cur, drawn, true, {
          rinshan: isRinshan,
          tenhou: first && cur === this.dealer,
          chiihou: first && cur !== this.dealer,
        });
      }
      if (!this.anyCall && p.discards.length === 0 && p.drawCount === 1) {
        const kinds = T.YAOCHU.filter((t) => c[t] > 0).length;
        o.kyushu = kinds >= 9;
      }
      if (!p.riichi && p.melds.every((m) => m.type === 'ankan') && p.score >= 1000 && this.wall.length >= this.N) {
        for (let t = 0; t < 34; t++) {
          if (!c[t]) continue;
          c[t]--;
          if (H.shanten(c, mc) === 0) o.riichi.add(t);
          c[t]++;
        }
      }
      if (this.kanCount < 4 && this.wall.length > 0) {
        for (let t = 0; t < 34; t++) {
          if (c[t] !== 4) continue;
          if (p.riichi) {
            if (T.tType(drawn) !== t) continue;
            const c13 = c.slice(); c13[t]--;
            const w1 = H.waits(c13, mc).join(',');
            const c10 = c.slice(); c10[t] = 0;
            const w2 = H.waits(c10, mc + 1).join(',');
            if (w1 !== w2 || !w1) continue;
          }
          o.kans.push({ type: 'ankan', t });
        }
        if (!p.riichi) {
          for (const m of p.melds) {
            const mt = T.tType(m.tiles[0]);
            if (m.type === 'pon' && c[mt] > 0) o.kans.push({ type: 'kakan', t: mt });
          }
        }
      }
      return o;
    }

    evalWin(pi, tileId, isTsumo, f) {
      f = f || {};
      const p = this.players[pi];
      const hand = isTsumo ? p.hand.slice() : p.hand.concat([tileId]);
      return S.evaluate({
        hand, melds: p.melds, winTile: tileId, isTsumo,
        seatWind: this.seatWind(pi), roundWind: this.roundWind % 4,
        riichi: p.riichi, doubleRiichi: p.doubleRiichi, openRiichi: p.openRiichi && p.riichi,
        ippatsu: p.ippatsu,
        haitei: isTsumo && this.wall.length === 0 && !f.rinshan,
        houtei: !isTsumo && this.wall.length === 0 && !f.chankan,
        rinshan: !!f.rinshan, chankan: !!f.chankan, tenhou: !!f.tenhou, chiihou: !!f.chiihou,
        renhou: !!f.renhou, tsubame: !!f.tsubame, kanburi: !!f.kanburi,
        dealtIntoOpenRiichi: !!f.dealtIntoOpenRiichi,
        doraInd: this.doraInd.map(T.tType),
        uraInd: this.uraInd.map(T.tType),
        nuki: p.nuki.length,
      });
    }

    waitsOf(p) {
      if (p.hand.length % 3 !== 1) return [];
      return H.waits(countsOf(p.hand), p.melds.length);
    }

    isFuriten(p) {
      if (p.tempFuriten || p.riichiFuriten) return true;
      return this.waitsOf(p).some((t) => p.discardTypes.has(t));
    }

    pickIds(p, t, n) {
      const ids = p.hand.filter((id) => T.tType(id) === t).sort((a, b) => (T.isRedId(b) ? 1 : 0) - (T.isRedId(a) ? 1 : 0));
      return ids.slice(0, n);
    }

    hasDiscardAfter(p, removeIds, forbidden) {
      const rest = p.hand.filter((id) => !removeIds.includes(id));
      return rest.some((id) => !forbidden.has(T.tType(id)));
    }

    async collectResponses(from, tileId, mode, flags) {
      const t = T.tType(tileId);
      const list = [];
      for (let k = 1; k < this.N; k++) {
        const qi = (from + k) % this.N;
        const q = this.players[qi];
        const o = { tile: tileId, from, ron: null, pon: false, kan: false, chi: [], mode };
        const c = countsOf(q.hand);
        c[t]++;
        if (H.isAgari(c, q.melds.length) && !(mode === 'ankan' && !(q.melds.length === 0 && H.isKokushi(c)))) {
          if (!this.isFuriten(q)) {
            const renhou = !this.anyCall && q.drawCount === 0 && qi !== this.dealer;
            const discarder = this.players[from];
            o.ron = this.evalWin(qi, tileId, false, {
              chankan: mode !== 'discard',
              tsubame: flags.tsubame, kanburi: flags.kanburi, renhou,
              dealtIntoOpenRiichi: q.openRiichi && q.riichi && !discarder.riichi,
            });
          }
          o.couldWin = true;
        }
        c[t]--;
        if (mode === 'discard' && !q.riichi && this.wall.length > 0) {
          if (c[t] >= 2) {
            const ids = this.pickIds(q, t, 2);
            o.pon = this.hasDiscardAfter(q, ids, new Set([t]));
            o.ponIds = ids;
          }
          if (c[t] >= 3 && this.kanCount < 4) o.kan = true;
          if (k === 1 && t < 27 && !this.sanma) {
            const s = Math.floor(t / 9);
            const same = (x) => x >= 0 && x < 27 && Math.floor(x / 9) === s;
            const pats = [[t - 2, t - 1], [t - 1, t + 1], [t + 1, t + 2]];
            for (const [a, b] of pats) {
              if (!same(a) || !same(b) || !c[a] || !c[b]) continue;
              const ids = [this.pickIds(q, a, 1)[0], this.pickIds(q, b, 1)[0]];
              const forb = new Set([t]);
              if (a === t + 1 && same(t + 3)) forb.add(t + 3);
              if (b === t - 1 && same(t - 3)) forb.add(t - 3);
              if (this.hasDiscardAfter(q, ids, forb)) o.chi.push({ ids, forbidden: forb });
            }
          }
        }
        if (o.ron || o.pon || o.kan || o.chi.length) list.push({ who: qi, opts: o });
        else if (o.couldWin && q.riichi) q.riichiFuriten = true; // 見逃し扱い
        else if (o.couldWin) q.tempFuriten = true;
      }
      // 判断
      for (const r of list) {
        const q = this.players[r.who];
        if (!q.human) r.action = (q.ai || g.AI).callAction(this, r.who, r.opts);
      }
      for (const r of list) {
        const q = this.players[r.who];
        if (q.human) r.action = await this.ui.callAction(this, r.who, r.opts);
        if (!r.action) r.action = { type: 'skip' };
        if (r.action.type === 'ron' && !r.opts.ron) r.action = { type: 'skip' };
        if (r.opts.ron && r.action.type !== 'ron') {
          q.tempFuriten = true;
          if (q.riichi) q.riichiFuriten = true;
        }
      }
      return list;
    }

    async doCall(qi, from, tileId, action, opts) {
      const q = this.players[qi];
      const fp = this.players[from];
      const d = fp.discards[fp.discards.length - 1];
      d.called = true;
      fp.nagashiOk = false;
      const t = T.tType(tileId);
      let ids, type, forb = null, shape = null;
      if (action.type === 'pon') { ids = opts.ponIds; type = 'pon'; forb = new Set([t]); }
      else if (action.type === 'kan') { ids = this.pickIds(q, t, 3); type = 'minkan'; }
      else {
        const combo = action.combo || opts.chi[0];
        ids = combo.ids;
        type = 'chi';
        forb = combo.forbidden;
        const [a, b] = ids.map(T.tType).sort((x, y) => x - y);
        if (b - a === 2) shape = 'カンチャン';
        else if ((a % 9 === 0 && t % 9 === 2) || (b % 9 === 8 && t % 9 === 6)) shape = 'ペンチャン';
      }
      for (const id of ids) q.hand.splice(q.hand.indexOf(id), 1);
      q.melds.push({ type, tiles: ids.concat([tileId]), calledId: tileId, fromRel: this.relSeat(from, qi) });
      q.kuikae = forb;
      this.anyCall = true;
      for (const p of this.players) p.ippatsu = false;
      if (type === 'minkan') {
        this.kanCount++;
        this.kanOwners.push(qi);
      }
      this.lastDiscard = null;
      await this.ui.onCall(this, qi, type, { shape, tileId });
      if (type === 'minkan') {
        this.doraInd.push(this.dead[4 + this.kanCount]);
        this.uraInd.push(this.dead[9 + this.kanCount]);
        this.ui.render(this);
      }
    }

    async doKan(cur, act) {
      const p = this.players[cur];
      const t = act.t;
      let tileId;
      if (act.type === 'ankan') {
        const ids = p.hand.filter((id) => T.tType(id) === t);
        for (const id of ids) p.hand.splice(p.hand.indexOf(id), 1);
        p.melds.push({ type: 'ankan', tiles: ids });
        tileId = ids[0];
      } else {
        const m = p.melds.find((x) => x.type === 'pon' && T.tType(x.tiles[0]) === t);
        tileId = p.hand.find((id) => T.tType(id) === t);
        p.hand.splice(p.hand.indexOf(tileId), 1);
        m.type = 'kakan';
        m.tiles.push(tileId);
        m.addedId = tileId;
      }
      p.justDrew = null;
      sortIds(p.hand);
      this.kanCount++;
      this.kanOwners.push(cur);
      this.anyCall = true;
      for (const q of this.players) q.ippatsu = false;
      await this.ui.onCall(this, cur, act.type, { tileId });
      const resp = await this.collectResponses(cur, tileId, act.type === 'ankan' ? 'ankan' : 'chankan', {});
      const rons = resp.filter((r) => r.action.type === 'ron');
      if (rons.length) {
        return this.finishWins(rons.map((r) => ({ who: r.who, from: cur, tsumo: false, tile: tileId, result: r.opts.ron, chankan: true })));
      }
      this.doraInd.push(this.dead[4 + this.kanCount]);
      this.uraInd.push(this.dead[9 + this.kanCount]);
      this.ui.render(this);
      return null;
    }

    async aiTurn(cur, opts) {
      await this.sleep(380);
      return (this.players[cur].ai || g.AI).turnAction(this, cur, opts);
    }

    // ---------------- 精算 ----------------
    async finishWins(wins) {
      if (wins.length > 1) {
        const from = wins[0].from;
        wins.sort((a, b) => ((a.who - from + this.N) % this.N) - ((b.who - from + this.N) % this.N));
      }
      const entries = [];
      wins.forEach((w, i) => {
        const isDealer = w.who === this.dealer;
        const pay = S.payment(w.result.base, isDealer, w.tsumo, this.sanma);
        const hb = i === 0 ? this.honba : 0;
        const d = new Array(this.N).fill(0);
        if (w.tsumo) {
          for (let o = 0; o < this.N; o++) {
            if (o === w.who) continue;
            const amt = (isDealer || o === this.dealer ? pay.dealer : pay.child) + hb * 100;
            d[o] -= amt;
            d[w.who] += amt;
          }
        } else {
          const amt = pay.ron + hb * 100 * (this.N - 1);
          d[w.from] -= amt;
          d[w.who] += amt;
        }
        let sticks = 0;
        if (i === 0) {
          sticks = this.sticks * 1000;
          d[w.who] += sticks;
          this.sticks = 0;
        }
        entries.push(Object.assign({}, w, { pay, delta: d, honba: hb, sticksGain: sticks, isDealer }));
      });
      for (const w of wins) await this.ui.winEffect(this, w);
      this.reveal = true;
      this.ui.render(this);
      for (const e of entries) {
        const before = this.players.map((p) => p.score);
        this.players.forEach((p, i) => { p.score += e.delta[i]; });
        await this.ui.showWin(this, e, before);
      }
      return { type: 'win', dealerWon: wins.some((w) => w.who === this.dealer) };
    }

    async exhaustiveDraw() {
      this.reveal = true;
      const tenpai = this.players.map((p) => H.shanten(countsOf(p.hand), p.melds.length) === 0);
      const nagashi = this.players.filter((p) => p.nagashiOk && p.discards.length > 0).map((p) => p.idx);
      const d = new Array(this.N).fill(0);
      if (nagashi.length) {
        for (const ni of nagashi) {
          const isDealer = ni === this.dealer;
          const pay = S.payment(2000, isDealer, true, this.sanma);
          for (let o = 0; o < this.N; o++) {
            if (o === ni) continue;
            const amt = isDealer || o === this.dealer ? pay.dealer : pay.child;
            d[o] -= amt;
            d[ni] += amt;
          }
        }
      } else {
        const n = tenpai.filter(Boolean).length;
        // ノーテン罰符: 4人は3000点、三麻は2000点
        const pool = this.sanma ? 2000 : 3000;
        if (n > 0 && n < this.N) {
          tenpai.forEach((tp, i) => { d[i] += tp ? pool / n : -pool / (this.N - n); });
        }
      }
      const before = this.players.map((p) => p.score);
      this.players.forEach((p, i) => { p.score += d[i]; });
      this.ui.render(this);
      await this.ui.showDraw(this, { kind: nagashi.length ? '流し満貫' : '流局', tenpai, delta: d, before, nagashi });
      return { type: 'draw', dealerTenpai: tenpai[this.dealer] };
    }

    async abortive(kind, who) {
      this.reveal = true;
      this.ui.render(this);
      const before = this.players.map((p) => p.score);
      await this.ui.showDraw(this, { kind, who, abort: true, delta: new Array(this.N).fill(0), before, tenpai: null });
      return { type: 'abort' };
    }
  }

  g.Game = Game;
  g.GameUtil = { sortIds, countsOf };
})(typeof window !== 'undefined' ? window : globalThis);
