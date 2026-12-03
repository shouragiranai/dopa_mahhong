/* 画面描画と操作 */
(function (g) {
  'use strict';
  const T = g.Tiles, H = g.Hand, FX = g.FX, Snd = g.Sound;
  const WIND = ['東', '南', '西', '北'];
  const $ = (s, r) => (r || document).querySelector(s);
  const ANGLE = [0, -90, 180, 90];
  const countsOf = (ids) => H.toCounts(ids.map(T.tType));

  const UI = {
    scale: 1,
    speed: 1,
    game: null,
    pending: null,
    hoverId: null,
    autoNuki: true,
    selId: null,

    speedFactor() { return this.speed; },

    init() {
      FX.init();
      const table = $('#table');
      for (let r = 0; r < 4; r++) {
        const s = document.createElement('div');
        s.className = 'seat';
        s.dataset.p = r;
        s.style.transform = `rotate(${ANGLE[r]}deg)`;
        s.innerHTML = '<div class="pond"></div><div class="stick"></div>' +
          '<div class="sinfo"><span class="swind"></span><span class="sname"></span><span class="sscore"></span></div>' +
          (r === 0 ? '' : '<div class="ohand"><div class="htiles"></div><div class="melds"></div></div>');
        table.appendChild(s);
      }
      this.fit();
      addEventListener('resize', () => this.fit());
      // 対局中に切り替えられる 鳴きなし / 自動和了
      $('#tg-nocall').addEventListener('click', () => {
        this.noCalls = !this.noCalls;
        Snd.SFX.click();
        this.syncToggles();
        // 鳴き確認中に押したらそのままスキップ
        const pend = this.pending;
        if (this.noCalls && pend && pend.kind === 'call' && !pend.opts.ron) pend.resolve({ type: 'skip' });
      });
      $('#tg-nuki').addEventListener('click', () => {
        this.autoNuki = !this.autoNuki;
        Snd.SFX.click();
        this.syncToggles();
        const pend = this.pending;
        if (this.autoNuki && pend && pend.kind === 'turn' && pend.opts.nuki && !pend.opts.tsumo) pend.resolve({ type: 'nuki' });
      });
      $('#tg-autowin').addEventListener('click', () => {
        this.autoTsumo = this.autoRon = !this.autoRon;
        Snd.SFX.click();
        this.syncToggles();
        const pend = this.pending;
        if (this.autoRon && pend && pend.kind === 'call' && pend.opts.ron) pend.resolve({ type: 'ron' });
        else if (this.autoRon && pend && pend.kind === 'turn' && pend.opts.tsumo) pend.resolve({ type: 'tsumo' });
      });
      const hand = $('#myhand');
      hand.addEventListener('click', (e) => {
        const t = e.target.closest('.tile');
        if (t && t.dataset.id) this.onHandClick(+t.dataset.id);
      });
      hand.addEventListener('mouseover', (e) => {
        const t = e.target.closest('.tile');
        if (t && t.dataset.id && +t.dataset.id !== this.hoverId) {
          this.hoverId = +t.dataset.id;
          this.updateHint();
        }
      });
      hand.addEventListener('mouseleave', () => { this.hoverId = null; this.updateHint(); });
    },

    syncToggles() {
      $('#tg-nocall').classList.toggle('on', !!this.noCalls);
      $('#tg-autowin').classList.toggle('on', !!this.autoRon);
      $('#tg-nuki').classList.toggle('on', !!this.autoNuki);
    },

    fit() {
      const iw = innerWidth, ih = innerHeight;
      const portrait = ih > iw * 1.1;
      const wide = !portrait && iw >= ih * 1.4;
      document.body.classList.toggle('portrait', portrait);
      document.body.classList.toggle('wide', wide);
      let W = 1280, Hh = 960;
      if (portrait) { W = 960; Hh = 1300; }
      else if (wide) { W = 1600; Hh = Math.round(Math.min(1000, Math.max(720, W * ih / iw))); }
      this.scale = Math.min(iw / W, ih / Hh);
      const st = $('#stage'), tb = $('#table');
      st.style.width = W + 'px';
      st.style.height = Hh + 'px';
      st.style.transform = `scale(${this.scale})`;
      st.style.left = (iw - W * this.scale) / 2 + 'px';
      st.style.top = (ih - Hh * this.scale) / 2 + 'px';
      tb.style.transform = tb.style.top = tb.style.left = '';
      if (this.game && this.game.players) this.render(this.game);
      if (!wide) return;
      // 横長: 卓を奥に傾けて縮め、下に大きな手牌のスペースを作る
      const avail = Hh - 176;
      const tilt = 'perspective(2400px) rotateX(16deg)';
      tb.style.left = (W - 960) / 2 + 'px';
      tb.style.top = '0px';
      tb.style.transform = tilt;
      let r = tb.getBoundingClientRect();
      // 卓の外周の空き(上端の少しと、牌のない自分側の手前)は画面外・手牌バーの裏に隠す
      const T0 = 0.03, T1 = 0.91;
      const k = Math.min(avail / ((T1 - T0) * r.height / this.scale), 1040 / (r.width / this.scale), 1.3);
      tb.style.transform = `scale(${k}) ${tilt}`;
      r = tb.getBoundingClientRect();
      const top = (r.top - st.getBoundingClientRect().top) / this.scale;
      const vh = r.height / this.scale;
      tb.style.top = 2 + Math.max(0, (avail - (T1 - T0) * vh) / 2) - top - T0 * vh + 'px';
    },

    // ---------------- 描画 ----------------
    doraFn(game) {
      const ds = game.doraInd.map((id) => T.doraFromIndicator(T.tType(id)));
      return (t) => ds.includes(t);
    },

    /** プレイヤー番号 → 画面上の席 (三麻は対面が空席: 自分/下家/上家) */
    vs(pi) {
      return this.game && this.game.sanma ? [0, 1, 3][pi] : pi;
    },

    render(game) {
      this.game = game;
      document.body.classList.toggle('sanma', !!game.sanma);
      const dora = this.doraFn(game);
      for (let i = 0; i < game.players.length; i++) {
        const p = game.players[i];
        const seat = $(`.seat[data-p="${this.vs(i)}"]`);
        seat.querySelector('.pond').innerHTML = this.pondHTML(p, game, dora);
        seat.querySelector('.stick').className = 'stick' + (p.riichi ? ' on' : '');
        seat.querySelector('.swind').textContent = WIND[game.seatWind(i)];
        seat.querySelector('.swind').className = 'swind' + (i === game.dealer ? ' dealer' : '');
        seat.querySelector('.sname').textContent = p.name;
        seat.querySelector('.sscore').textContent = p.score;
        seat.querySelector('.sinfo').classList.toggle('active', game.current === i);
        if (i !== 0) {
          seat.querySelector('.htiles').innerHTML = this.oppHandHTML(p, game, dora);
          seat.querySelector('.melds').innerHTML = this.meldsHTML(p, 'opp', dora);
        }
      }
      // 中央
      $('#c-round').textContent = game.roundLabel();
      $('#c-honba').textContent = `${game.honba}本場  供託${game.sticks}`;
      $('#c-wall').textContent = `残り ${game.wall.length}`;
      let ind = '';
      for (let k = 0; k < 5; k++) {
        ind += k < game.doraInd.length ? T.tileHTML(game.doraInd[k], { sz: 'dp' }) : T.tileHTML(0, { sz: 'dp', back: true });
      }
      $('#dp-ind').innerHTML = ind;
      $('#dp-dora').innerHTML = game.doraInd.map((id) => T.tileHTML(T.doraFromIndicator(T.tType(id)), { sz: 'dp', type: true, cls: 'dora-glow' })).join('');
      this.renderOpenWaits(game);
      this.renderMyHand(game);
    },

    // オープンリーチの待ちを大きく表示
    renderOpenWaits(game) {
      this.owCache = this.owCache || {};
      let html = '';
      game.players.forEach((p, i) => {
        if (!(p.openRiichi && (p.riichi || p.riichiPending))) { delete this.owCache[i]; return; }
        if (p.hand.length % 3 === 1) this.owCache[i] = H.waits(countsOf(p.hand), p.melds.length);
        const ws = this.owCache[i];
        if (!ws) return;
        const tiles = ws.map((t) => `<span class="owt">${T.tileHTML(t, { sz: 'ow', type: true })}<b>残${this.remaining(game, t)}</b></span>`).join('');
        html += `<div class="owait s${this.vs(i)}"><div class="owl">${p.name}<span>オープン待ち</span></div><div class="owtiles">${tiles}</div></div>`;
      });
      $('#owaits').innerHTML = html;
    },

    pondHTML(p, game, dora) {
      const vis = [];
      let side = false;
      p.discards.forEach((d) => {
        if (d.riichi) side = true;
        if (d.called) return;
        vis.push({ d, side });
        side = false;
      });
      let html = '';
      // 横画面は実卓と同じく3段目から横に伸ばす (雀魂風)
      const wide = document.body.classList.contains('wide');
      for (let r = 0, i = 0; i < vis.length; r++) {
        const n = wide && r >= 2 ? 8 : 6;
        const row = vis.slice(i, i + n);
        i += n;
        html += '<div class="prow">';
        for (const v of row) {
          const last = game.lastDiscard && game.lastDiscard.id === v.d.id;
          html += T.tileHTML(v.d.id, { sz: 'pond', side: v.side, dora, cls: (last ? 'last ' : '') + (v.d.tsumogiri ? 'tg' : '') });
        }
        html += '</div>';
      }
      return html;
    },

    oppHandHTML(p, game, dora) {
      const show = game.reveal || ((p.riichi || p.riichiPending) && p.openRiichi) || this.debugOpen;
      const ids = p.hand.slice();
      let drawn = null;
      if (p.justDrew != null && ids.includes(p.justDrew)) {
        ids.splice(ids.indexOf(p.justDrew), 1);
        drawn = p.justDrew;
      }
      let h = ids.map((id) => T.tileHTML(id, { sz: 'opp', back: !show, dora })).join('');
      if (drawn != null) h += '<span class="gap"></span>' + T.tileHTML(drawn, { sz: 'opp', back: !show, dora, cls: 'drawn' });
      return h;
    },

    meldsHTML(p, sz, dora) {
      // 抜きドラ (北) は鳴き牌の横に並べる
      const nuki = p.nuki && p.nuki.length ? `<div class="meld nuki">${p.nuki.map((id) => T.tileHTML(id, { sz, dora })).join('')}</div>` : '';
      return nuki + p.melds.map((m) => {
        let h = '<div class="meld">';
        if (m.type === 'ankan') {
          const ids = m.tiles;
          h += T.tileHTML(ids[0], { sz, back: true }) + T.tileHTML(ids[1], { sz, dora }) + T.tileHTML(ids[2], { sz, dora }) + T.tileHTML(ids[3], { sz, back: true });
        } else {
          const others = m.tiles.filter((id) => id !== m.calledId && id !== m.addedId).sort((a, b) => a - b);
          const pos = m.fromRel === 3 ? 0 : m.fromRel === 2 ? 1 : others.length;
          const seq = others.map((id) => T.tileHTML(id, { sz, dora }));
          let called = T.tileHTML(m.calledId, { sz, side: true, dora });
          if (m.addedId != null) called = '<div class="kstack">' + called + T.tileHTML(m.addedId, { sz, side: true, dora }) + '</div>';
          seq.splice(pos, 0, called);
          h += seq.join('');
        }
        return h + '</div>';
      }).join('');
    },

    renderMyHand(game) {
      const p = game.players[0];
      const pend = this.pending && this.pending.kind === 'turn' ? this.pending : null;
      const o = pend ? pend.opts : null;
      const ids = p.hand.slice();
      let drawn = null;
      if (p.justDrew != null && ids.includes(p.justDrew)) {
        ids.splice(ids.indexOf(p.justDrew), 1);
        drawn = p.justDrew;
      }
      const dora = this.doraFn(game);
      const good = pend ? this.tenpaiDiscards(p) : new Set();
      const tileFor = (id, extra) => {
        const t = T.tType(id);
        const cls = [extra || ''];
        if (pend) {
          let ok = true;
          if (o.riichiLocked && id !== o.drawn) ok = false;
          if (pend.riichiMode && !o.riichi.has(t)) ok = false;
          if (o.forbidden && o.forbidden.has(t)) ok = false;
          cls.push(ok ? 'can' : 'dim');
          if (ok && good.has(t) && !o.riichiLocked) cls.push('good');
        }
        if (this.hideId === id) cls.push('hidden');
        if (pend && this.selId === id) cls.push('sel');
        return T.tileHTML(id, { sz: 'hand', dora, cls: cls.join(' ') });
      };
      let h = ids.map((id) => tileFor(id)).join('');
      if (drawn != null) h += '<span class="gap"></span>' + tileFor(drawn, 'drawn');
      $('#myhand').innerHTML = h;
      $('#mymelds').innerHTML = this.meldsHTML(p, 'meld', dora);
      $('#mybar').classList.toggle('myturn', !!pend);
      $('#mybar').classList.toggle('riichi', !!(p.riichi || p.riichiPending));
      this.updateHint();
    },

    tenpaiDiscards(p) {
      const set = new Set();
      if (p.hand.length % 3 !== 2) return set;
      const c = countsOf(p.hand);
      for (let t = 0; t < 34; t++) {
        if (!c[t]) continue;
        c[t]--;
        if (H.shanten(c, p.melds.length) === 0) set.add(t);
        c[t]++;
      }
      return set;
    },

    remaining(game, t) {
      const v = g.AI.visibleCounts(game, 0);
      const own = countsOf(game.players[0].hand);
      return Math.max(0, 4 - v[t] - own[t]);
    },

    waitsHTML(game, waits) {
      return waits.map((t) => `<span class="wt">${T.tileHTML(t, { sz: 'ind', type: true })}<b>${this.remaining(game, t)}</b></span>`).join('');
    },

    updateHint() {
      const game = this.game;
      const el = $('#hint');
      if (!game || !game.players) { el.innerHTML = ''; return; }
      const p = game.players[0];
      const mc = p.melds.length;
      const hid = this.hoverId != null ? this.hoverId : this.selId;
      if (p.hand.length % 3 === 2 && hid != null && p.hand.includes(hid)) {
        const c = countsOf(p.hand);
        c[T.tType(hid)]--;
        const sh = H.shanten(c, mc);
        if (sh === 0) {
          const w = H.waits(c, mc);
          const fur = w.some((t) => p.discardTypes.has(t) || t === T.tType(hid));
          el.innerHTML = `<div class="hint-title">切ると <b class="tp">聴牌</b>${fur ? ' <span class="fur">フリテン</span>' : ''}</div><div class="waits">${this.waitsHTML(game, w)}</div>`;
        } else {
          el.innerHTML = `<div class="hint-title">切ると <b>${sh}向聴</b></div>`;
        }
        return;
      }
      if (p.hand.length % 3 === 1) {
        const c = countsOf(p.hand);
        if (H.shanten(c, mc) === 0) {
          const w = H.waits(c, mc);
          const fur = game.isFuriten ? game.isFuriten(p) : false;
          el.innerHTML = `<div class="hint-title"><b class="tp">聴牌</b>${fur ? ' <span class="fur">フリテン</span>' : ''}</div><div class="waits">${this.waitsHTML(game, w)}</div>`;
          return;
        }
      }
      el.innerHTML = '';
    },

    seatHandRect(pi) {
      if (pi === 0) return $('#myhand').getBoundingClientRect();
      const el = $(`.seat[data-p="${this.vs(pi)}"] .ohand`);
      return el.getBoundingClientRect();
    },
    lastPondEl(pi) {
      const els = document.querySelectorAll(`.seat[data-p="${this.vs(pi)}"] .pond .tile`);
      return els[els.length - 1] || null;
    },

    // ---------------- イベント ----------------
    async onHandStart(game) {
      this.render(game);
      const p0 = game.players[0];
      Snd.SFX.call();
      await FX.banner(game.roundLabel(), `${game.honba}本場 ・ あなたは${WIND[game.seatWind(0)]}家${game.dealer === 0 ? '(親)' : ''}`);
      void p0;
    },

    async onDraw(game, pi, drawn, before) {
      const p = game.players[pi];
      if (pi !== 0) {
        this.render(game);
        return;
      }
      Snd.SFX.draw();
      const mc = p.melds.length;
      const shBefore = H.shanten(before, mc);
      const shAfter = H.shanten(countsOf(p.hand), mc);
      const shape = shAfter >= 0 ? H.fillShape(before, T.tType(drawn), mc) : null;
      if (shape) {
        this.hideId = drawn;
        this.render(game);
        const el = $(`#myhand .tile[data-id="${drawn}"]`);
        this.hideId = null;
        if (el) {
          el.style.visibility = 'hidden';
          el.classList.remove('hidden');
          await FX.dopa(drawn, el, shape);
        }
        this.render(game);
      } else {
        this.render(game);
        if (shAfter === 0 && shBefore > 0 && p.hand.length % 3 === 2) {
          // 聴牌が取れるようになった時
          Snd.SFX.tenpai();
        }
      }
    },

    onDiscard(game, pi) {
      Snd.SFX.discard();
      this.render(game);
    },

    async atomicRiichi(game, pi, open) {
      this.render(game);
      await FX.atomic(this.lastPondEl(pi), open, game.players[pi].name, pi);
      this.render(game);
    },

    async onNuki(game, pi) {
      Snd.SFX.call();
      Snd.line(pi, 'nuki');
      this.render(game);
      FX.callout('北', this.seatHandRect(pi), 'c-pon');
      await new Promise((r) => setTimeout(r, 450 * this.speed));
    },

    async onCall(game, pi, type, info) {
      const names = { pon: 'ポン', chi: 'チー', minkan: 'カン', ankan: 'カン', kakan: 'カン' };
      Snd.SFX.call();
      Snd.line(pi, type === 'pon' || type === 'chi' ? type : 'kan');
      this.render(game);
      FX.callout(names[type], this.seatHandRect(pi), 'c-' + type);
      // チーでカンチャン・ペンチャンが埋まってもキュイーンは無し (ツモで埋めた時だけ)
      await new Promise((r) => setTimeout(r, 500 * this.speed));
    },

    async winEffect(game, w) {
      const shapeMap = { kanchan: 'カンチャン', penchan: 'ペンチャン' };
      const shape = shapeMap[w.result.wait] || null;
      const big = w.result.base >= 2000;
      if (w.tsumo) {
        Snd.line(w.who, 'tsumo');
        let rect;
        if (w.who === 0 && this.starId === w.tile) {
          // 流れ星はツモった時に落ちてきているので、ここでは和了の爆発だけ
          const el = $(`#myhand .tile[data-id="${w.tile}"]`);
          rect = el ? el.getBoundingClientRect() : this.seatHandRect(0);
          await FX.tsumoBoom(rect, { big, shape });
        } else {
          if (w.who === 0) {
            const el = $(`#myhand .tile[data-id="${w.tile}"]`);
            if (el) el.style.visibility = 'hidden';
            rect = el ? el.getBoundingClientRect() : this.seatHandRect(0);
          } else rect = this.seatHandRect(w.who);
          await FX.tsumoStar(w.tile, rect, { big, shape });
        }
        if (shape) Snd.SFX.dopa(2);
      } else {
        Snd.line(w.who, 'ron');
        await FX.ron(this.lastPondEl(w.from), this.seatHandRect(w.who), w.tile, { big, shape });
        if (shape) Snd.SFX.dopa(2);
      }
    },

    // ---------------- 人間の操作 ----------------
    btn(label, cls, fn, html) {
      const b = document.createElement('button');
      b.className = 'abtn ' + (cls || '');
      b.innerHTML = html || label;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        Snd.SFX.click();
        fn();
      });
      $('#actions').appendChild(b);
      return b;
    },
    clearActions() { $('#actions').innerHTML = ''; },

    async turnAction(game, pi, o) {
      // ツモ和了できる牌を引いたら、ボタンを出す前に流れ星が落ちてくる
      if (o.tsumo && o.drawn != null && this.starId !== o.drawn) {
        this.starId = o.drawn;
        this.render(game);
        const el = $(`#myhand .tile[data-id="${o.drawn}"]`);
        if (el) el.style.visibility = 'hidden';
        await FX.tsumoStar(o.drawn, el ? el.getBoundingClientRect() : this.seatHandRect(0), { fallOnly: true });
        if (el) el.style.visibility = '';
        this.render(game);
      }
      return new Promise((resolve) => {
        const done = (a) => {
          this.pending = null;
          this.selId = null;
          this.clearActions();
          this.render(game);
          resolve(a);
        };
        this.pending = { kind: 'turn', opts: o, resolve: done, riichiMode: null };
        const p = game.players[0];
        // 北は自動で抜く (和了れる時は和了を優先して手動)
        if (o.nuki && this.autoNuki && !o.tsumo) {
          this.render(game);
          setTimeout(() => done({ type: 'nuki' }), 250 * this.speed);
          return;
        }
        if (o.riichiLocked && !o.tsumo && !o.kans.length && !o.nuki) {
          this.render(game);
          setTimeout(() => done({ type: 'discard', id: o.drawn }), 450 * this.speed);
          return;
        }
        if (this.autoTsumo && o.tsumo) { done({ type: 'tsumo' }); return; }
        this.setTurnButtons(game, o);
        this.render(game);
        void p;
      });
    },

    setTurnButtons(game, o) {
      this.clearActions();
      const pend = this.pending;
      if (pend.riichiMode) {
        this.btn('キャンセル', 'gray', () => { pend.riichiMode = null; this.selId = null; this.setTurnButtons(game, o); this.render(game); });
        $('#actions').insertAdjacentHTML('afterbegin', '<div class="amsg">リーチ宣言牌を選んでください</div>');
        return;
      }
      if (o.tsumo) this.btn('ツモ', 'tsumo', () => pend.resolve({ type: 'tsumo' }));
      if (o.nuki) this.btn('北', 'kan', () => pend.resolve({ type: 'nuki' }), '北 抜き');
      if (o.riichi.size && !o.riichiLocked) {
        this.btn('リーチ', 'riichi', () => { pend.riichiMode = 'normal'; this.selId = null; this.setTurnButtons(game, o); this.render(game); });
        this.btn('オープンリーチ', 'oriichi', () => { pend.riichiMode = 'open'; this.selId = null; this.setTurnButtons(game, o); this.render(game); });
      }
      for (const k of o.kans) {
        this.btn('カン', 'kan', () => pend.resolve(k), `カン ${T.tileHTML(k.t, { sz: 'ind', type: true })}`);
      }
      if (o.kyushu) this.btn('九種九牌', 'gray', () => pend.resolve({ type: 'kyushu' }));
      if (o.riichiLocked && (o.tsumo || o.kans.length)) this.btn('ツモ切り', 'gray', () => pend.resolve({ type: 'discard', id: o.drawn }));
    },

    onHandClick(id) {
      const pend = this.pending;
      if (!pend || pend.kind !== 'turn') return;
      const o = pend.opts;
      const t = T.tType(id);
      if (o.riichiLocked && id !== o.drawn) return;
      if (o.forbidden && o.forbidden.has(t)) { this.toast('喰い替えになるので切れません'); return; }
      if (pend.riichiMode && !o.riichi.has(t)) { this.toast('その牌ではリーチできません'); return; }
      // 誤打牌防止: 1回目で浮かせて、同じ牌をもう一度押したら切る
      if (this.selId !== id) {
        this.selId = id;
        Snd.SFX.click();
        this.renderMyHand(this.game);
        return;
      }
      this.selId = null;
      if (pend.riichiMode) {
        pend.resolve({ type: 'discard', id, riichi: true, open: pend.riichiMode === 'open' });
        return;
      }
      pend.resolve({ type: 'discard', id });
    },

    callAction(game, pi, o) {
      return new Promise((resolve) => {
        if (this.autoRon && o.ron) { resolve({ type: 'ron' }); return; }
        if (this.noCalls && !o.ron) { resolve({ type: 'skip' }); return; }
        const done = (a) => { this.pending = null; this.clearActions(); resolve(a); };
        this.pending = { kind: 'call', opts: o, resolve: done };
        const last = this.lastPondEl(o.from);
        if (last) last.classList.add('callable');
        const tileH = T.tileHTML(o.tile, { sz: 'ind' });
        if (o.ron) this.btn('ロン', 'ron', () => done({ type: 'ron' }), `ロン ${tileH}`);
        if (o.kan) this.btn('カン', 'kan', () => done({ type: 'kan' }));
        if (o.pon) this.btn('ポン', 'pon', () => done({ type: 'pon' }));
        if (o.chi.length === 1) this.btn('チー', 'chi', () => done({ type: 'chi', combo: o.chi[0] }));
        else if (o.chi.length > 1) {
          for (const combo of o.chi) {
            const ts = combo.ids.map((id) => T.tileHTML(id, { sz: 'ind' })).join('');
            this.btn('チー', 'chi', () => done({ type: 'chi', combo }), `チー ${ts}`);
          }
        }
        this.btn('スキップ', 'gray', () => done({ type: 'skip' }));
      });
    },

    toast(msg) {
      const t = document.createElement('div');
      t.className = 'toast';
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(() => t.remove(), 1600);
    },

    // ---------------- 結果画面 ----------------
    modal(html) {
      const m = $('#modal');
      m.innerHTML = `<div class="mwrap">${html}</div>`;
      m.classList.remove('hidden');
      return m;
    },
    closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; },

    scoreRows(game, before, delta) {
      return game.players.map((p, i) => {
        const d = delta[i];
        const ds = d > 0 ? `<span class="plus">+${d}</span>` : d < 0 ? `<span class="minus">${d}</span>` : '<span class="zero">±0</span>';
        return `<div class="srow"><span class="sw">${WIND[game.seatWind(i)]}</span><span class="sn">${p.name}</span><span class="sb">${before[i]}</span>${ds}<span class="sa">→ ${p.score}</span></div>`;
      }).join('');
    },

    handResultHTML(game, p, winTile, isTsumo) {
      const dora = this.doraFn(game);
      const ids = p.hand.filter((id) => !(isTsumo && id === winTile)).slice().sort((a, b) => a - b);
      let h = ids.map((id) => T.tileHTML(id, { sz: 'res', dora })).join('');
      if (winTile != null) h += '<span class="gap"></span>' + T.tileHTML(winTile, { sz: 'res', dora, cls: 'wintile' });
      h += '<span class="gap"></span>' + this.meldsHTML(p, 'res', dora);
      return h;
    },

    async showWin(game, e, before) {
      const p = game.players[e.who];
      const r = e.result;
      const sp = this.speed;
      const title = e.tsumo ? `${p.name} ツモ和了` : `${p.name} ロン和了 ← ${game.players[e.from].name}`;
      const uraShow = p.riichi;
      const indH = (arr, n) => arr.slice(0, n).map((id) => T.tileHTML(id, { sz: 'ind' })).join('');
      const yakuRows = r.yaku.map((y) => `<div class="yrow ${y.yakuman ? 'ym' : ''} ${y.local ? 'local' : ''} ${y.dora ? 'dorarow' : ''}"><span class="yn">${y.name}${y.local ? '<i>ローカル</i>' : ''}</span><span class="yh">${y.yakuman ? (y.yakuman > 1 ? y.yakuman + '倍役満' : '役満') : y.han + '翻'}</span></div>`).join('');
      const fuHan = r.yakuman ? '' : `${r.fu}符 ${r.han}翻`;
      const pointText = e.tsumo ? e.pay.text : e.pay.text;
      const total = e.pay.total + (e.tsumo ? e.honba * 300 : e.honba * 300);
      const m = this.modal(`
        <div class="result ${r.yakuman ? 'yakuman' : ''}">
          <div class="r-title">${title}</div>
          <div class="r-hand">${this.handResultHTML(game, p, e.tile, e.tsumo)}</div>
          <div class="r-dora"><span>ドラ</span>${indH(game.doraInd, 5)}${uraShow ? `<span>裏ドラ</span>${indH(game.uraInd, game.doraInd.length)}` : ''}</div>
          <div class="r-yaku">${yakuRows}</div>
          <div class="r-sum"><span class="r-fh">${fuHan}</span><span class="r-label"></span></div>
          <div class="r-points"><span class="num">0</span><span class="r-pt">点</span> <span class="r-sub">${pointText}${e.honba ? ` +${e.honba}本場` : ''}${e.sticksGain ? ` +供託${e.sticksGain}` : ''}</span></div>
          <div class="r-scores">${this.scoreRows(game, before, e.delta)}</div>
          <button class="nextbtn">次へ ▶</button>
        </div>`);
      const rows = m.querySelectorAll('.yrow');
      const nextBtn = m.querySelector('.nextbtn');
      let skip = false;
      const wait = (ms) => new Promise((res) => setTimeout(res, skip ? 0 : ms * sp));
      m.querySelector('.result').addEventListener('click', (ev) => { if (ev.target !== nextBtn) skip = true; });
      await wait(250);
      for (let i = 0; i < rows.length; i++) {
        rows[i].classList.add('show');
        if (!skip) {
          Snd.SFX.yakuDing(i);
          const rc = rows[i].getBoundingClientRect();
          FX.burst(rc.right - 30, rc.top + rc.height / 2, { n: 10, spread: 70, size: 6 });
        }
        await wait(r.yakuman ? 520 : 300);
      }
      m.querySelector('.r-sum').classList.add('show');
      // 点数カウントアップ
      const num = m.querySelector('.num');
      const steps = 24;
      for (let k = 1; k <= steps; k++) {
        num.textContent = Math.round((total * k) / steps);
        if (!skip) Snd.SFX.tick();
        await wait(28);
      }
      num.textContent = total;
      const label = r.label;
      if (label) {
        const lv = r.yakuman ? 6 : ['', '満貫', '跳満', '倍満', '三倍満', '数え役満'].indexOf(label);
        const le = m.querySelector('.r-label');
        le.textContent = label + '!'.repeat(Math.max(1, Math.min(5, lv)));
        le.classList.add('show', 'lv' + lv);
        const rc = le.getBoundingClientRect();
        if (r.yakuman) {
          Snd.SFX.yakuman();
          FX.flash('#fff', 700);
          FX.shake(26, 900);
          FX.burst(innerWidth / 2, innerHeight / 2, { n: 140, spread: 800, size: 14, dur: 1600 });
          for (let i = 0; i < 5; i++) FX.ring(innerWidth / 2, innerHeight / 2, { color: ['#ffd700', '#ff4fd8', '#4ff0ff', '#fff', '#ff3d6e'][i], size: 100, scale: 12, delay: i * 140, dur: 1100 });
        } else {
          Snd.SFX.rankUp(lv);
          FX.burst(rc.left + rc.width / 2, rc.top + rc.height / 2, { n: 24 + lv * 14, spread: 200 + lv * 60, size: 10 });
          FX.shake(4 + lv * 3, 400);
        }
        Snd.line(e.who, r.yakuman ? 'yakuman' : { 満貫: 'mangan', 跳満: 'haneman', 倍満: 'baiman', 三倍満: 'sanbaiman', 数え役満: 'kazoe' }[label]);
      }
      m.querySelector('.r-scores').classList.add('show');
      nextBtn.classList.add('show');
      await new Promise((res) => nextBtn.addEventListener('click', () => { Snd.SFX.click(); res(); }, { once: true }));
      this.closeModal();
    },

    async showDraw(game, info) {
      const sp = this.speed;
      Snd.SFX.draw_game();
      if (info.kind === '流局') Snd.line(0, 'ryuukyoku');
      let body = '';
      if (info.tenpai) {
        body = '<div class="d-list">' + game.players.map((p, i) => {
          const tp = info.tenpai[i];
          const ng = info.nagashi && info.nagashi.includes(i);
          let wt = '';
          if (tp) {
            const ws = H.waits(countsOf(p.hand), p.melds.length);
            wt = `<span class="dwait"><span class="dwl">待ち</span>${ws.map((t) => T.tileHTML(t, { sz: 'dw', type: true })).join('')}</span>`;
          }
          return `<div class="drow ${tp ? 'tp' : ''}"><span class="dn">${p.name}</span><span class="ds">${ng ? '流し満貫' : tp ? '聴牌' : 'ノーテン'}</span>${wt}` +
            (tp ? `<div class="dh">${this.handResultHTML(game, p, null, false)}</div>` : '') + '</div>';
        }).join('') + '</div>';
      } else if (info.who >= 0) {
        body = `<div class="d-list"><div class="drow tp"><span class="dn">${game.players[info.who].name}</span><div class="dh">${this.handResultHTML(game, game.players[info.who], null, false)}</div></div></div>`;
      }
      const m = this.modal(`
        <div class="result draw">
          <div class="r-title big">${info.kind}</div>
          ${body}
          <div class="r-scores show">${this.scoreRows(game, info.before, info.delta)}</div>
          <button class="nextbtn show">次へ ▶</button>
        </div>`);
      await new Promise((res) => setTimeout(res, 300 * sp));
      await new Promise((res) => m.querySelector('.nextbtn').addEventListener('click', () => { Snd.SFX.click(); res(); }, { once: true }));
      this.closeModal();
    },

    async showFinal(game) {
      const rank = game.ranking();
      Snd.SFX.winImpact(true);
      const me = rank.findIndex((p) => p.human);
      const msgs = ['脳汁MAX!! 完全勝利!!', 'ナイスドパミン! 2着!', 'まだまだドパれる…3着', '次はもっとドパろう…4着'];
      const m = this.modal(`
        <div class="result final">
          <div class="r-title big">対局終了</div>
          <div class="f-msg">${msgs[me]}</div>
          <div class="f-list">${rank.map((p, i) => `<div class="frow r${i + 1} ${p.human ? 'me' : ''}"><span class="fr">${i + 1}位</span><span class="fn">${p.name}</span><span class="fs">${p.score}</span></div>`).join('')}</div>
          <button class="nextbtn show">タイトルへ</button>
        </div>`);
      if (me === 0) {
        FX.burst(innerWidth / 2, innerHeight / 2, { n: 150, spread: 800, size: 14, dur: 1800 });
        Snd.SFX.yakuman();
      }
      await new Promise((res) => m.querySelector('.nextbtn').addEventListener('click', res, { once: true }));
      location.reload();
    },
  };

  g.UI = UI;
})(window);
