/* 演出 (ドパ / アトミックリーチ / 流れ星ツモ / ロン) */
(function (g) {
  'use strict';
  const T = g.Tiles;
  const SFX = () => g.Sound.SFX;

  const FX = {
    layer: null,
    init() { this.layer = document.getElementById('fx'); },
    sc() { return (g.UI && g.UI.scale) || 1; },
    sp() { return (g.UI && g.UI.speedFactor()) || 1; },
    wait(ms) { return new Promise((r) => setTimeout(r, ms)); },
    el(cls, css, html) {
      const d = document.createElement('div');
      d.className = cls;
      if (css) Object.assign(d.style, css);
      if (html) d.innerHTML = html;
      this.layer.appendChild(d);
      return d;
    },
    center(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; },
    screenCenter() { return { x: innerWidth / 2, y: innerHeight / 2 }; },
    rm(...els) { els.forEach((e) => e && e.remove()); },

    shake(power, dur) {
      const vp = document.getElementById('viewport');
      if (!vp) return;
      const kf = [];
      for (let i = 0; i <= 10; i++) {
        const k = (1 - i / 10) * power;
        kf.push({ transform: `translate(${(Math.random() * 2 - 1) * k}px, ${(Math.random() * 2 - 1) * k}px)` });
      }
      kf[10] = { transform: 'translate(0,0)' };
      vp.animate(kf, { duration: dur || 400, easing: 'linear' });
    },

    flash(color, dur, op) {
      const f = this.el('fx-flash', { background: color || '#fff' });
      f.animate([{ opacity: op == null ? 1 : op }, { opacity: 0 }], { duration: dur || 500, easing: 'ease-out' }).onfinish = () => f.remove();
    },

    burst(x, y, o) {
      o = o || {};
      const n = o.n || 30;
      const colors = o.colors || ['#ffe14d', '#ff4fd8', '#4ff0ff', '#fff'];
      const s = this.sc();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const dist = (o.spread || 220) * (0.4 + Math.random() * 0.8) * s;
        const size = (o.size || 9) * (0.5 + Math.random()) * s;
        const shape = o.shape || (Math.random() < 0.5 ? 'star' : 'dot');
        const p = this.el('fx-p fx-' + shape, {
          left: x + 'px', top: y + 'px', width: size + 'px', height: size + 'px',
          background: colors[i % colors.length], color: colors[i % colors.length],
        });
        const dx = Math.cos(a) * dist, dy = Math.sin(a) * dist + (o.gravity || 0) * s;
        const dur = (o.dur || 900) * (0.6 + Math.random() * 0.6);
        p.animate([
          { transform: 'translate(-50%,-50%) scale(1) rotate(0deg)', opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.2) rotate(${Math.random() * 720}deg)`, opacity: 0 },
        ], { duration: dur, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => p.remove();
      }
    },

    ring(x, y, o) {
      o = o || {};
      const s = this.sc();
      const size = (o.size || 60) * s;
      const r = this.el('fx-ring', {
        left: x + 'px', top: y + 'px', width: size + 'px', height: size + 'px',
        borderColor: o.color || '#fff', borderWidth: (o.width || 6) * s + 'px',
        boxShadow: `0 0 ${20 * s}px ${o.color || '#fff'}, inset 0 0 ${20 * s}px ${o.color || '#fff'}`,
      });
      r.animate([
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 1 },
        { transform: `translate(-50%,-50%) scale(${o.scale || 6})`, opacity: 0 },
      ], { duration: o.dur || 700, delay: o.delay || 0, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'backwards' }).onfinish = () => r.remove();
    },

    text(str, o) {
      o = o || {};
      const s = this.sc();
      const p = o.pos || this.screenCenter();
      const t = this.el('fx-text ' + (o.cls || ''), { left: p.x + 'px', top: p.y + 'px', fontSize: (o.size || 120) * s + 'px' });
      t.textContent = str;
      t.dataset.text = str;
      const hold = o.hold || 700;
      const anim = t.animate([
        { transform: `translate(-50%,-50%) scale(${o.from || 3})`, opacity: 0 },
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.18 },
        { transform: `translate(-50%,-50%) scale(${o.mid || 1.06})`, opacity: 1, offset: 0.8 },
        { transform: `translate(-50%,${o.exitY || -60}%) scale(${o.out || 1.2})`, opacity: 0 },
      ], { duration: hold + 600, easing: 'cubic-bezier(.2,.9,.3,1)' });
      anim.onfinish = () => t.remove();
      return t;
    },

    tileFly(tileId, sz) {
      const w = this.el('fx-tile');
      w.appendChild(T.tileElement(tileId, { sz: sz || 'hand' }));
      return w;
    },

    // ---------- カンチャン・ペンチャンのドパ演出 ----------
    async dopa(tileId, targetEl, label) {
      const s = this.sc();
      const tr = targetEl.getBoundingClientRect();
      const tc = this.center(tr);
      const ts = tr.width ? tr.width / 58 : s;
      const st = { x: innerWidth / 2, y: innerHeight * 0.38 };
      SFX().spin();
      const glow = this.el('fx-dopa-glow', { left: st.x + 'px', top: st.y + 'px', width: 240 * s + 'px', height: 240 * s + 'px' });
      glow.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.3) rotate(0)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.2) rotate(180deg)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(.4) rotate(360deg)' }], { duration: 700 }).onfinish = () => glow.remove();
      const w = this.tileFly(tileId);
      w.classList.add('fx-tile-glow');
      const a = w.animate([
        { transform: `translate(${st.x}px,${st.y}px) translate(-50%,-50%) perspective(600px) scale(${s * 2.4}) rotateY(0deg) rotateZ(-25deg)`, opacity: 0 },
        { transform: `translate(${st.x}px,${st.y}px) translate(-50%,-50%) perspective(600px) scale(${s * 2.6}) rotateY(360deg) rotateZ(10deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${tc.x}px,${tc.y}px) translate(-50%,-50%) perspective(600px) scale(${ts}) rotateY(1440deg) rotateZ(0deg)`, opacity: 1 },
      ], { duration: 820, easing: 'cubic-bezier(.55,0,.35,1)' });
      await a.finished;
      w.remove();
      targetEl.style.visibility = '';
      targetEl.classList.add('dopa-hit');
      setTimeout(() => targetEl.classList.remove('dopa-hit'), 900);
      SFX().dopa(1);
      this.flash('radial-gradient(circle at ' + tc.x + 'px ' + tc.y + 'px, rgba(255,240,120,.9), rgba(255,80,220,.3) 40%, transparent 70%)', 450);
      this.ring(tc.x, tc.y, { color: '#ffe14d', size: 70, scale: 5 });
      this.ring(tc.x, tc.y, { color: '#ff4fd8', size: 70, scale: 7, delay: 90 });
      this.burst(tc.x, tc.y, { n: 46, spread: 260, gravity: -40 });
      this.shake(9, 380);
      this.text('キュイーン!!', { pos: { x: tc.x, y: tc.y - 120 * s }, size: 92, cls: 'fx-dopa-text', hold: 520, from: 2.2 });
      if (label) this.text(label + '!', { pos: { x: tc.x, y: tc.y - 210 * s }, size: 40, cls: 'fx-dopa-sub', hold: 600, from: 0.4 });
      await this.wait(420);
    },

    // ---------- アトミックリーチ ----------
    async atomic(originEl, open, name, pi) {
      const s = this.sc();
      const oc = originEl ? this.center(originEl.getBoundingClientRect()) : this.screenCenter();
      const dark = this.el('fx-dark');
      dark.animate([{ opacity: 0 }, { opacity: 0.9 }], { duration: 300, fill: 'forwards' });
      SFX().atomicCharge();
      g.Sound.line(pi || 0, open ? 'oriichi' : 'riichi');
      const core = this.el('fx-core', { left: oc.x + 'px', top: oc.y + 'px', width: 90 * s + 'px', height: 90 * s + 'px' });
      core.animate([
        { transform: 'translate(-50%,-50%) scale(.1)', opacity: 0.2 },
        { transform: 'translate(-50%,-50%) scale(.9)', opacity: 1, offset: 0.5 },
        { transform: 'translate(-50%,-50%) scale(.6)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 1 },
      ], { duration: 1250, fill: 'forwards', easing: 'ease-in' });
      const label = this.el('fx-charge-text', { left: oc.x + 'px', top: oc.y - 95 * s + 'px', fontSize: 30 * s + 'px' });
      label.textContent = (name ? name + ' ' : '') + 'CHARGING...';
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = (260 + Math.random() * 320) * s;
        const size = (4 + Math.random() * 7) * s;
        const p = this.el('fx-p fx-dot', {
          left: oc.x + 'px', top: oc.y + 'px', width: size + 'px', height: size + 'px',
          background: i % 2 ? '#7df9ff' : '#c86bff', color: i % 2 ? '#7df9ff' : '#c86bff',
        });
        p.animate([
          { transform: `translate(calc(-50% + ${Math.cos(a) * r}px), calc(-50% + ${Math.sin(a) * r}px))`, opacity: 0 },
          { opacity: 1, offset: 0.3 },
          { transform: 'translate(-50%,-50%)', opacity: 0.9 },
        ], { duration: 650 + Math.random() * 500, delay: Math.random() * 300, easing: 'cubic-bezier(.6,0,1,.6)', fill: 'backwards' }).onfinish = () => p.remove();
      }
      await this.wait(1250);
      label.remove();
      // 爆発
      SFX().atomicBoom();
      this.flash('#fff', 700);
      const sphere = this.el('fx-sphere', { left: oc.x + 'px', top: oc.y + 'px', width: 120 * s + 'px', height: 120 * s + 'px' });
      sphere.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
        { transform: 'translate(-50%,-50%) scale(9)', opacity: 0.95, offset: 0.35 },
        { transform: 'translate(-50%,-50%) scale(16)', opacity: 0 },
      ], { duration: 1700, easing: 'cubic-bezier(.1,.8,.3,1)' }).onfinish = () => sphere.remove();
      core.remove();
      // きのこ雲 (ネオン)
      const stem = this.el('fx-stem', { left: oc.x + 'px', top: oc.y + 'px', width: 70 * s + 'px', height: 320 * s + 'px' });
      stem.animate([
        { transform: 'translate(-50%,-100%) scaleY(0)', opacity: 0 },
        { transform: 'translate(-50%,-100%) scaleY(1)', opacity: 0.9, offset: 0.4 },
        { transform: 'translate(-50%,-100%) scaleY(1.1)', opacity: 0 },
      ], { duration: 1900, easing: 'ease-out' }).onfinish = () => stem.remove();
      const cap = this.el('fx-cap', { left: oc.x + 'px', top: oc.y + 'px', width: 380 * s + 'px', height: 190 * s + 'px' });
      cap.animate([
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 },
        { transform: `translate(-50%, calc(-50% - ${320 * s}px)) scale(1)`, opacity: 1, offset: 0.4 },
        { transform: `translate(-50%, calc(-50% - ${380 * s}px)) scale(1.3)`, opacity: 0 },
      ], { duration: 1900, easing: 'ease-out' }).onfinish = () => cap.remove();
      for (let i = 0; i < 4; i++) this.ring(oc.x, oc.y, { color: i % 2 ? '#7df9ff' : '#d27bff', size: 120, scale: 14, dur: 1100, delay: i * 120, width: 10 });
      this.burst(oc.x, oc.y, { n: 90, spread: 700, size: 12, colors: ['#7df9ff', '#c86bff', '#fff', '#ff5fd2'], dur: 1300 });
      this.shake(30, 1000);
      this.text(open ? 'OPEN ATOMIC' : 'ATOMIC', { size: 150, cls: 'fx-atomic-text', hold: 1100, pos: { x: innerWidth / 2, y: innerHeight * 0.42 } });
      this.text(open ? 'オープン・アトミックリーチ' : 'アトミックリーチ', { size: 56, cls: 'fx-atomic-sub', hold: 1100, from: 0.3, pos: { x: innerWidth / 2, y: innerHeight * 0.42 + 120 * s } });
      await this.wait(1300);
      dark.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 400 }).onfinish = () => dark.remove();
      await this.wait(350);
    },

    // ---------- 流れ星ツモ ----------
    async tsumoStar(tileId, targetRect, o) {
      o = o || {};
      const s = this.sc();
      const tc = this.center(targetRect);
      const night = this.el('fx-night');
      night.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'forwards' });
      for (let i = 0; i < 40; i++) {
        const st = this.el('fx-twinkle', { left: Math.random() * innerWidth + 'px', top: Math.random() * innerHeight * 0.7 + 'px', width: 3 * s + 'px', height: 3 * s + 'px' });
        st.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0.2 }, { opacity: 1 }, { opacity: 0 }], { duration: 2400, delay: Math.random() * 400 }).onfinish = () => st.remove();
      }
      await this.wait(250);
      SFX().starFall();
      const start = { x: tc.x + innerWidth * 0.55, y: -160 * s };
      const dx = tc.x - start.x, dy = tc.y - start.y;
      const ang = Math.atan2(dy, dx);
      const star = this.tileFly(tileId);
      star.classList.add('fx-star-tile');
      const tail = this.el('fx-tail', { width: 520 * s + 'px', height: 26 * s + 'px' });
      const dur = 950;
      const t0 = performance.now();
      await new Promise((res) => {
        const step = (now) => {
          let k = Math.min(1, (now - t0) / dur);
          const e = k * k * (1.6 - 0.6 * k);
          const x = start.x + dx * e, y = start.y + dy * e;
          star.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s * (1.8 - 0.8 * e)}) rotate(${e * 720}deg)`;
          tail.style.transform = `translate(${x}px,${y}px) rotate(${ang}rad) translate(-100%,-50%)`;
          if (Math.random() < 0.9) {
            const sp = this.el('fx-p fx-star', {
              left: x + (Math.random() - 0.5) * 30 * s + 'px', top: y + (Math.random() - 0.5) * 30 * s + 'px',
              width: (6 + Math.random() * 10) * s + 'px', height: (6 + Math.random() * 10) * s + 'px',
              background: ['#fff6a8', '#9ff3ff', '#ffffff', '#ffb3f0'][Math.floor(Math.random() * 4)],
            });
            sp.animate([{ opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }, { opacity: 0, transform: `translate(calc(-50% + ${(Math.random() - 0.5) * 60}px), calc(-50% + ${20 + Math.random() * 40}px)) scale(.2)` }], { duration: 700 }).onfinish = () => sp.remove();
          }
          if (k < 1) requestAnimationFrame(step);
          else res();
        };
        requestAnimationFrame(step);
      });
      star.remove();
      tail.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).onfinish = () => tail.remove();
      if (o.fallOnly) {
        // ツモ牌が手牌に着地しただけ (和了演出はツモボタンを押してから)
        SFX().dopa(1);
        for (let i = 0; i < 2; i++) this.ring(tc.x, tc.y, { color: ['#fff6a8', '#9ff3ff'][i], size: 70, scale: 3.5, delay: i * 90, dur: 650 });
        this.burst(tc.x, tc.y, { n: 26, spread: 160, shape: 'star', colors: ['#fff6a8', '#9ff3ff', '#fff'], size: 10, dur: 800 });
        night.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500 }).onfinish = () => night.remove();
        await this.wait(250);
        return;
      }
      await this.tsumoBoom(targetRect, o, night);
    },

    // ツモ和了の爆発 (流れ星が落ちた後)
    async tsumoBoom(targetRect, o, night) {
      o = o || {};
      const tc = this.center(targetRect);
      if (!night) {
        night = this.el('fx-night');
        night.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, fill: 'forwards' });
      }
      SFX().winImpact(o.big);
      this.flash('radial-gradient(circle at ' + tc.x + 'px ' + tc.y + 'px, #fff, rgba(255,230,120,.8) 30%, rgba(120,220,255,.2) 60%, transparent)', 800);
      for (let i = 0; i < 3; i++) this.ring(tc.x, tc.y, { color: ['#fff6a8', '#9ff3ff', '#ff9cf0'][i], size: 80, scale: 9, delay: i * 110, dur: 900 });
      this.burst(tc.x, tc.y, { n: 80, spread: 420, shape: 'star', colors: ['#fff6a8', '#9ff3ff', '#fff', '#ffb3f0'], size: 14, dur: 1200 });
      this.shake(16, 500);
      if (o.shape) this.text(o.shape + '!', { pos: { x: innerWidth / 2, y: innerHeight * 0.26 }, size: 46, cls: 'fx-dopa-sub', hold: 1000, from: 0.4 });
      this.text('ツモ', { size: 190, cls: 'fx-tsumo-text', hold: 1000, pos: { x: innerWidth / 2, y: innerHeight * 0.42 } });
      await this.wait(1350);
      night.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400 }).onfinish = () => night.remove();
      await this.wait(200);
    },

    // ---------- ロン ----------
    async ron(srcEl, targetRect, tileId, o) {
      o = o || {};
      const s = this.sc();
      const sc = srcEl ? this.center(srcEl.getBoundingClientRect()) : this.screenCenter();
      const tc = this.center(targetRect);
      SFX().ronSlash();
      const red = this.el('fx-ron-bg');
      red.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration: 2000 }).onfinish = () => red.remove();
      const lines = this.el('fx-speed');
      lines.animate([{ opacity: 0, transform: 'translate(-50%,-50%) rotate(0) scale(1.4)' }, { opacity: 1, offset: 0.15 }, { opacity: 0.8, offset: 0.8 }, { opacity: 0, transform: 'translate(-50%,-50%) rotate(25deg) scale(1)' }], { duration: 1900 }).onfinish = () => lines.remove();
      // 牌が吸い込まれる
      const tw = this.tileFly(tileId);
      tw.classList.add('fx-ron-tile');
      const fly = tw.animate([
        { transform: `translate(${sc.x}px,${sc.y}px) translate(-50%,-50%) scale(${s * 0.6}) rotate(0)` },
        { transform: `translate(${sc.x}px,${sc.y - 40 * s}px) translate(-50%,-50%) scale(${s * 2.8}) rotate(-12deg)`, offset: 0.35 },
        { transform: `translate(${tc.x}px,${tc.y}px) translate(-50%,-50%) scale(${s * 1.2}) rotate(360deg)` },
      ], { duration: 650, easing: 'cubic-bezier(.7,0,.3,1)' });
      // 斬撃
      for (let i = 0; i < 3; i++) {
        const sl = this.el('fx-slash', { top: innerHeight * (0.3 + i * 0.18) + 'px', height: 10 * s + 'px' });
        sl.animate([{ transform: `rotate(${-18 + i * 14}deg) scaleX(0)`, opacity: 1 }, { transform: `rotate(${-18 + i * 14}deg) scaleX(1)`, opacity: 1, offset: 0.4 }, { transform: `rotate(${-18 + i * 14}deg) scaleX(1)`, opacity: 0 }], { duration: 420, delay: 120 + i * 90, fill: 'backwards' }).onfinish = () => sl.remove();
      }
      await fly.finished;
      tw.remove();
      SFX().winImpact(o.big);
      this.flash('#ff2a55', 300, 0.6);
      this.flash('#fff', 500, 0.8);
      this.shake(24, 600);
      for (let i = 0; i < 3; i++) this.ring(tc.x, tc.y, { color: ['#ff3d6e', '#ffd23f', '#fff'][i], size: 80, scale: 10, delay: i * 90, dur: 800, width: 9 });
      this.burst(tc.x, tc.y, { n: 70, spread: 480, shape: 'shard', colors: ['#ff3d6e', '#ffd23f', '#fff', '#ff8a3d'], size: 16, dur: 1000 });
      if (o.shape) this.text(o.shape + '!', { pos: { x: innerWidth / 2, y: innerHeight * 0.26 }, size: 46, cls: 'fx-dopa-sub', hold: 900, from: 0.4 });
      this.text('ロン', { size: 210, cls: 'fx-ron-text', hold: 900, from: 4, pos: { x: innerWidth / 2, y: innerHeight * 0.42 } });
      await this.wait(1300);
    },

    callout(text, rect, cls) {
      const s = this.sc();
      const c = rect ? this.center(rect) : this.screenCenter();
      this.text(text, { pos: c, size: 64, cls: 'fx-call ' + (cls || ''), hold: 450, from: 2.2, exitY: -80 });
      this.burst(c.x, c.y, { n: 16, spread: 120 * s, size: 7 });
    },

    async banner(main, sub) {
      const s = this.sc();
      const b = this.el('fx-banner', {}, `<div class="b-main" style="font-size:${70 * s}px">${main}</div><div class="b-sub" style="font-size:${24 * s}px">${sub || ''}</div>`);
      const a = b.animate([
        { transform: 'translate(-50%,-50%) skewX(-12deg) translateX(-60vw)', opacity: 0 },
        { transform: 'translate(-50%,-50%) skewX(-12deg)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%,-50%) skewX(-12deg) scale(1.03)', opacity: 1, offset: 0.75 },
        { transform: 'translate(-50%,-50%) skewX(-12deg) translateX(60vw)', opacity: 0 },
      ], { duration: 1500 * Math.max(0.5, this.sp()), easing: 'cubic-bezier(.2,.8,.3,1)' });
      await a.finished;
      b.remove();
    },
  };

  g.FX = FX;
})(window);
