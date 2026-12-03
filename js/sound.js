/* 効果音 (Web Audioで全部合成) + 読み上げ */
(function (g) {
  'use strict';
  let ctx = null, master = null, verb = null, noiseBuf = null;
  const S = { enabled: true, voice: true };

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    master.connect(comp).connect(ctx.destination);
    // リバーブ
    verb = ctx.createConvolver();
    const len = ctx.sampleRate * 2.4;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    verb.buffer = ir;
    const vg = ctx.createGain();
    vg.gain.value = 0.35;
    verb.connect(vg).connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }

  const now = () => ctx.currentTime;
  const ok = () => S.enabled && ctx;

  function out(node, wet) {
    node.connect(master);
    if (wet) {
      const s = ctx.createGain();
      s.gain.value = wet;
      node.connect(s).connect(verb);
    }
  }

  function tone(o) {
    // o: {type, f, f2, t, dur, vol, attack, wet, curve}
    const t0 = now() + (o.t || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) {
      if (o.lin) osc.frequency.linearRampToValueAtTime(o.f2, t0 + o.dur);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + o.dur);
    }
    if (o.detune) osc.detune.value = o.detune;
    const gn = ctx.createGain();
    const v = o.vol == null ? 0.3 : o.vol;
    const a = o.attack || 0.005;
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(v, t0 + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(gn);
    let last = gn;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      gn.connect(f);
      last = f;
    }
    out(last, o.wet);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.05);
  }

  function noise(o) {
    const t0 = now() + (o.t || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.ftype || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, t0);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + o.dur);
    f.Q.value = o.q || 1;
    const gn = ctx.createGain();
    const v = o.vol == null ? 0.3 : o.vol;
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(v, t0 + (o.attack || 0.005));
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f).connect(gn);
    out(gn, o.wet);
    src.start(t0);
    src.stop(t0 + o.dur + 0.05);
  }

  const note = (n) => 440 * Math.pow(2, (n - 69) / 12);

  const SFX = {
    click() {
      if (!ok()) return;
      noise({ f: 2400, q: 2, dur: 0.05, vol: 0.25 });
      tone({ type: 'triangle', f: 900, f2: 500, dur: 0.06, vol: 0.12 });
    },
    discard() {
      if (!ok()) return;
      noise({ f: 1800, q: 3, dur: 0.07, vol: 0.4 });
      tone({ type: 'square', f: 220, f2: 140, dur: 0.06, vol: 0.08, lp: 1200 });
    },
    draw() {
      if (!ok()) return;
      noise({ f: 3500, q: 4, dur: 0.04, vol: 0.12 });
    },
    hover() {
      if (!ok()) return;
      tone({ type: 'sine', f: 1500, dur: 0.04, vol: 0.04 });
    },
    // キュイーン (パチンコ風の鋭い上昇音 → 伸び)。rise: 上昇にかける秒数
    kyuin(rise, hold) {
      if (!ok()) return;
      rise = rise || 0.55;
      hold = hold || 0.9;
      const t0 = now();
      const top = 2700;
      const mk = (type, mul, vol, detune) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.detune.value = detune || 0;
        o.frequency.setValueAtTime(380 * mul, t0);
        o.frequency.exponentialRampToValueAtTime(top * 0.85 * mul, t0 + rise * 0.8);
        o.frequency.exponentialRampToValueAtTime(top * mul, t0 + rise);
        o.frequency.linearRampToValueAtTime(top * 1.03 * mul, t0 + rise + hold);
        // ビブラート (だんだん速く深く)
        const lfo = ctx.createOscillator();
        lfo.frequency.setValueAtTime(9, t0);
        lfo.frequency.linearRampToValueAtTime(32, t0 + rise);
        const ld = ctx.createGain();
        ld.gain.setValueAtTime(5 * mul, t0);
        ld.gain.linearRampToValueAtTime(70 * mul, t0 + rise + 0.1);
        lfo.connect(ld).connect(o.frequency);
        const gn = ctx.createGain();
        gn.gain.setValueAtTime(0.0001, t0);
        gn.gain.exponentialRampToValueAtTime(vol * 0.5, t0 + 0.04);
        gn.gain.exponentialRampToValueAtTime(vol, t0 + rise);
        gn.gain.setValueAtTime(vol, t0 + rise + hold * 0.45);
        gn.gain.exponentialRampToValueAtTime(0.0001, t0 + rise + hold);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 7000;
        o.connect(gn).connect(f);
        out(f, 0.45);
        const end = t0 + rise + hold + 0.05;
        o.start(t0); lfo.start(t0); o.stop(end); lfo.stop(end);
      };
      mk('sawtooth', 1, 0.11, 0);
      mk('square', 1, 0.06, 12);
      mk('sine', 0.5, 0.16, 0);
      mk('triangle', 2, 0.035, -8);
      // 立ち上がりの「キュ」
      noise({ f: 5000, f2: 9000, q: 3, dur: 0.12, vol: 0.18 });
      // 伸びの頂点でキラッ
      [96, 100, 103, 108].forEach((n, i) => tone({ type: 'triangle', f: note(n), dur: 0.4, vol: 0.07, t: rise + i * 0.05, wet: 0.6 }));
    },
    // 着地 (演出で牌が手牌に入った瞬間)
    dopa(power) {
      if (!ok()) return;
      if (power > 1) { SFX.kyuin(0.4, 1.0); return; }
      tone({ type: 'sine', f: 120, f2: 50, dur: 0.25, vol: 0.4 });
      [88, 91, 96, 100, 103].forEach((n, i) => tone({ type: 'triangle', f: note(n), dur: 0.3, vol: 0.1, t: i * 0.04, wet: 0.5 }));
    },
    spin() {
      if (!ok()) return;
      SFX.kyuin(0.62, 0.95);
    },
    call() {
      if (!ok()) return;
      tone({ type: 'square', f: note(76), dur: 0.08, vol: 0.12, lp: 3000 });
      tone({ type: 'square', f: note(83), dur: 0.2, vol: 0.12, t: 0.07, lp: 3000, wet: 0.3 });
      noise({ f: 800, dur: 0.12, vol: 0.3 });
    },
    // アトミック: チャージ
    atomicCharge() {
      if (!ok()) return;
      tone({ type: 'sawtooth', f: 50, f2: 600, dur: 1.3, vol: 0.18, attack: 1.0, lp: 1800 });
      tone({ type: 'sawtooth', f: 51, f2: 610, dur: 1.3, vol: 0.12, attack: 1.0, lp: 1800, detune: 15 });
      noise({ f: 200, f2: 6000, q: 2, dur: 1.3, vol: 0.25, attack: 1.1 });
      for (let i = 0; i < 10; i++) {
        tone({ type: 'sine', f: note(60 + i * 3), dur: 0.12, vol: 0.06, t: i * 0.11 });
      }
    },
    // アトミック: 爆発
    atomicBoom() {
      if (!ok()) return;
      tone({ type: 'sine', f: 110, f2: 22, dur: 2.6, vol: 0.95 });
      tone({ type: 'triangle', f: 70, f2: 30, dur: 2.0, vol: 0.5 });
      noise({ ftype: 'lowpass', f: 3000, f2: 120, dur: 2.8, vol: 0.9, wet: 0.8 });
      noise({ f: 6000, q: 0.6, dur: 0.6, vol: 0.4 });
      [48, 55, 60, 64, 67, 72].forEach((n) => tone({ type: 'sawtooth', f: note(n), dur: 2.2, vol: 0.05, t: 0.25, attack: 0.2, lp: 2200, wet: 0.8 }));
    },
    // 流れ星
    starFall() {
      if (!ok()) return;
      tone({ type: 'sine', f: 2600, f2: 300, dur: 0.95, vol: 0.2 });
      tone({ type: 'triangle', f: 5200, f2: 700, dur: 0.95, vol: 0.06 });
      noise({ f: 6000, f2: 500, q: 3, dur: 1.0, vol: 0.25, attack: 0.2 });
      for (let i = 0; i < 12; i++) tone({ type: 'sine', f: note(96 + (i % 5) * 2), dur: 0.15, vol: 0.05, t: i * 0.075, wet: 0.6 });
    },
    winImpact(big) {
      if (!ok()) return;
      tone({ type: 'sine', f: 140, f2: 38, dur: 0.8, vol: 0.9 });
      noise({ ftype: 'lowpass', f: 2500, f2: 200, dur: 0.6, vol: 0.7, wet: 0.5 });
      noise({ f: 5000, q: 1, dur: 0.25, vol: 0.35 });
      const chord = big ? [60, 64, 67, 72, 76, 79, 84] : [60, 64, 67, 72, 76];
      chord.forEach((n, i) => {
        tone({ type: 'sawtooth', f: note(n), dur: 1.6, vol: 0.07, t: 0.08 + i * 0.03, lp: 3500, wet: 0.7 });
        tone({ type: 'triangle', f: note(n + 12), dur: 1.2, vol: 0.06, t: 0.08 + i * 0.03, wet: 0.7 });
      });
    },
    ronSlash() {
      if (!ok()) return;
      noise({ f: 8000, f2: 1200, q: 2, dur: 0.22, vol: 0.5 });
      tone({ type: 'square', f: 3200, f2: 800, dur: 0.15, vol: 0.12, lp: 6000 });
      tone({ type: 'sawtooth', f: 90, f2: 40, dur: 0.4, vol: 0.4, t: 0.12 });
    },
    yakuDing(i) {
      if (!ok()) return;
      const n = 72 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][Math.min(i, 14)];
      tone({ type: 'triangle', f: note(n), dur: 0.4, vol: 0.2, wet: 0.5 });
      tone({ type: 'sine', f: note(n + 12), dur: 0.25, vol: 0.08 });
      noise({ f: 7000, q: 4, dur: 0.05, vol: 0.08 });
    },
    tick() {
      if (!ok()) return;
      tone({ type: 'square', f: 1800, dur: 0.025, vol: 0.04, lp: 5000 });
    },
    rankUp(level) {
      if (!ok()) return;
      const base = 60 + level * 2;
      [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => {
        tone({ type: 'sawtooth', f: note(base + n), dur: 1.0, vol: 0.08, t: i * 0.06, lp: 4000, wet: 0.7 });
      });
      tone({ type: 'sine', f: 80, f2: 40, dur: 0.6, vol: 0.6 });
      noise({ f: 6000, q: 0.8, dur: 0.4, vol: 0.2, t: 0.1, wet: 0.6 });
    },
    yakuman() {
      if (!ok()) return;
      SFX.atomicBoom();
      [[60, 64, 67], [62, 66, 69], [64, 68, 71], [67, 71, 74, 79]].forEach((ch, i) => {
        ch.forEach((n) => tone({ type: 'sawtooth', f: note(n), dur: 0.9, vol: 0.06, t: 0.3 + i * 0.28, lp: 4000, wet: 0.8 }));
      });
    },
    tenpai() {
      if (!ok()) return;
      [79, 84, 88].forEach((n, i) => tone({ type: 'triangle', f: note(n), dur: 0.3, vol: 0.12, t: i * 0.06, wet: 0.4 }));
    },
    draw_game() {
      if (!ok()) return;
      [67, 63, 60].forEach((n, i) => tone({ type: 'triangle', f: note(n), dur: 0.6, vol: 0.15, t: i * 0.18, wet: 0.5 }));
    },
  };

  // ---------- キャラボイス (事前生成した音声ファイル) ----------
  const VOICE_KEYS = ['riichi', 'oriichi', 'tsumo', 'ron', 'pon', 'chi', 'kan', 'dopa',
    'mangan', 'haneman', 'baiman', 'sanbaiman', 'yakuman', 'kazoe', 'ryuukyoku', 'nuki'];
  // 席 → ボイス (0 = あなた: タイトルで選択)
  const CPU_VOICE = { 1: 'dopami', 2: 'neon', 3: 'giga' };
  S.myVoice = 'kawaii';
  const cache = {};
  function profileOf(pi) { return pi === 0 ? S.myVoice : CPU_VOICE[pi]; }
  function audioFor(profile, key) {
    const k = profile + '_' + key;
    if (!cache[k]) {
      const a = new Audio('voice/' + k + '.mp3');
      a.preload = 'auto';
      cache[k] = a;
    }
    return cache[k];
  }
  function loadVoices() {
    for (const pr of [S.myVoice, 'dopami', 'neon', 'giga']) for (const k of VOICE_KEYS) audioFor(pr, k);
  }
  /** pi: 席番号, key: セリフ */
  function line(pi, key) {
    if (!S.voice || VOICE_KEYS.indexOf(key) < 0) return;
    try {
      const a = audioFor(profileOf(pi), key).cloneNode();
      a.volume = 1;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* ignore */ }
  }
  function say() { /* 旧: 合成音声は廃止 */ }

  g.Sound = Object.assign(S, { init, SFX, say, line, loadVoices, VOICE_KEYS });
})(typeof window !== 'undefined' ? window : globalThis);
