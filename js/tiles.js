/* 牌の定義と描画 (オリジナルSVG) */
(function (g) {
  'use strict';

  // 牌種 0-8: 萬子, 9-17: 筒子, 18-26: 索子, 27-30: 東南西北, 31-33: 白發中
  // 牌ID 0-135: type = id >> 2, 5の0番コピーは赤ドラ
  const HONOR = ['東', '南', '西', '北', '白', '發', '中'];
  const KANJI = ['一', '二', '三', '四', '伍', '六', '七', '八', '九'];
  const KANJI_PLAIN = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
  const SUIT_JP = ['萬', '筒', '索'];
  const YAOCHU = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

  const tType = (id) => id >> 2;
  const isRedId = (id) => {
    const t = id >> 2;
    return (t === 4 || t === 13 || t === 22) && (id & 3) === 0;
  };
  const isHonor = (t) => t >= 27;
  const isTerminal = (t) => t < 27 && (t % 9 === 0 || t % 9 === 8);
  const isYaochu = (t) => isHonor(t) || isTerminal(t);
  const isDragon = (t) => t >= 31;
  const isWind = (t) => t >= 27 && t <= 30;
  const suitOf = (t) => (t < 27 ? Math.floor(t / 9) : 3);
  const numOf = (t) => (t < 27 ? (t % 9) + 1 : 0);

  function doraFromIndicator(t) {
    if (t < 27) return Math.floor(t / 9) * 9 + ((t % 9) + 1) % 9;
    if (t <= 30) return 27 + ((t - 27 + 1) % 4);
    return 31 + ((t - 31 + 1) % 3);
  }

  function tileJP(t) {
    if (t < 27) return KANJI_PLAIN[t % 9] + SUIT_JP[Math.floor(t / 9)];
    return HONOR[t - 27];
  }

  // ---------- SVG ----------
  const C = { blue: '#1d4f9c', red: '#d3122c', green: '#0f7d47', navy: '#151a3a', gold: '#c99a1b' };
  const FONT = "font-family=\"'Noto Serif JP','Hiragino Mincho ProN','Yu Mincho','MS Mincho',serif\" font-weight=\"900\"";

  function circ(cx, cy, r, col) {
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${(r * 0.74).toFixed(2)}" fill="#fffaf0"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${(r * 0.52).toFixed(2)}" fill="${col}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${(r * 0.2).toFixed(2)}" fill="#fffaf0"/>`;
  }

  const PIN = {
    2: [[30, 21, 11.5, 'g'], [30, 59, 11.5, 'b']],
    3: [[15, 17, 9, 'b'], [30, 40, 9, 'r'], [45, 63, 9, 'g']],
    4: [[18, 22, 10, 'b'], [42, 22, 10, 'g'], [18, 58, 10, 'g'], [42, 58, 10, 'b']],
    5: [[16, 18, 9, 'b'], [44, 18, 9, 'g'], [30, 40, 9, 'r'], [16, 62, 9, 'g'], [44, 62, 9, 'b']],
    6: [[19, 15, 8, 'g'], [41, 15, 8, 'g'], [19, 42, 8, 'r'], [41, 42, 8, 'r'], [19, 65, 8, 'r'], [41, 65, 8, 'r']],
    7: [[13, 12, 6.5, 'g'], [30, 19, 6.5, 'g'], [47, 26, 6.5, 'g'], [19, 47, 7.5, 'r'], [41, 47, 7.5, 'r'], [19, 67, 7.5, 'r'], [41, 67, 7.5, 'r']],
    8: [[19, 11, 7.2, 'b'], [41, 11, 7.2, 'b'], [19, 30.5, 7.2, 'b'], [41, 30.5, 7.2, 'b'], [19, 50, 7.2, 'b'], [41, 50, 7.2, 'b'], [19, 69.5, 7.2, 'b'], [41, 69.5, 7.2, 'b']],
    9: [[14, 15, 7.5, 'b'], [30, 15, 7.5, 'b'], [46, 15, 7.5, 'b'], [14, 40, 7.5, 'r'], [30, 40, 7.5, 'r'], [46, 40, 7.5, 'r'], [14, 65, 7.5, 'g'], [30, 65, 7.5, 'g'], [46, 65, 7.5, 'g']],
  };
  const SOU = {
    2: [[30, 22, 'g'], [30, 58, 'b']],
    3: [[30, 22, 'g'], [18, 58, 'g'], [42, 58, 'g']],
    4: [[19, 22, 'g'], [41, 22, 'b'], [19, 58, 'b'], [41, 58, 'g']],
    5: [[16, 22, 'g'], [44, 22, 'b'], [30, 40, 'r'], [16, 58, 'b'], [44, 58, 'g']],
    6: [[15, 22, 'g'], [30, 22, 'g'], [45, 22, 'g'], [15, 58, 'b'], [30, 58, 'b'], [45, 58, 'b']],
    7: [[30, 13, 'r', 16], [15, 42, 'g', 18], [30, 42, 'g', 18], [45, 42, 'g', 18], [15, 66, 'b', 18], [30, 66, 'b', 18], [45, 66, 'b', 18]],
    // 8索は伝統的な「上がM・下がW」の形 (中央2本を斜めに)
    8: [[10, 23, 'g', 28], [23, 23, 'g', 30, 24], [37, 23, 'g', 30, -24], [50, 23, 'g', 28],
        [10, 58, 'b', 28], [23, 58, 'b', 30, -24], [37, 58, 'b', 30, 24], [50, 58, 'b', 28]],
    9: [[15, 14, 'g', 18], [30, 14, 'r', 18], [45, 14, 'g', 18], [15, 40, 'g', 18], [30, 40, 'r', 18], [45, 40, 'g', 18], [15, 66, 'b', 18], [30, 66, 'r', 18], [45, 66, 'b', 18]],
  };
  const COL = { g: C.green, b: C.blue, r: C.red };

  function stick(cx, cy, col, h, a) {
    if (a) return `<g transform="rotate(${a} ${cx} ${cy})">${stick(cx, cy, col, h)}</g>`;
    h = h || 20;
    const w = 7, x = cx - w / 2, y = cy - h / 2;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${col}"/>` +
      `<rect x="${x + 1.2}" y="${cy - 1}" width="${w - 2.4}" height="2" fill="#fffaf0"/>` +
      `<rect x="${cx - 0.8}" y="${y + 2.2}" width="1.6" height="${h / 2 - 4}" fill="#fffaf0" opacity=".55"/>` +
      `<rect x="${cx - 0.8}" y="${cy + 1.8}" width="1.6" height="${h / 2 - 4}" fill="#fffaf0" opacity=".55"/>`;
  }

  function svgBody(t, red) {
    if (t < 9) {
      const n = t % 9;
      const top = red ? C.red : C.navy;
      return `<text x="30" y="35" font-size="29" text-anchor="middle" fill="${top}" ${FONT}>${KANJI[n]}</text>` +
        `<text x="30" y="73" font-size="33" text-anchor="middle" fill="${C.red}" ${FONT}>萬</text>`;
    }
    if (t < 18) {
      const n = (t % 9) + 1;
      if (n === 1) {
        return `<circle cx="30" cy="40" r="22" fill="${C.green}"/><circle cx="30" cy="40" r="18.5" fill="#fffaf0"/>` +
          `<circle cx="30" cy="40" r="16" fill="${C.blue}"/><circle cx="30" cy="40" r="12" fill="#fffaf0"/>` +
          `<circle cx="30" cy="40" r="9.5" fill="${C.red}"/><circle cx="30" cy="40" r="4" fill="#fffaf0"/>` +
          [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
            const rad = (a * Math.PI) / 180;
            return `<circle cx="${(30 + Math.cos(rad) * 14).toFixed(2)}" cy="${(40 + Math.sin(rad) * 14).toFixed(2)}" r="1.4" fill="#fffaf0"/>`;
          }).join('');
      }
      return PIN[n].map(([x, y, r, c]) => circ(x, y, r, red ? C.red : COL[c])).join('');
    }
    if (t < 27) {
      const n = (t % 9) + 1;
      if (n === 1) {
        return `<path d="M18 60 L8 76 L30 66 L52 76 L42 60Z" fill="${C.blue}"/>` +
          `<path d="M22 62 L16 74 L30 66 L44 74 L38 62Z" fill="${C.red}" opacity=".85"/>` +
          `<ellipse cx="30" cy="45" rx="13" ry="17" fill="${C.green}"/>` +
          `<ellipse cx="30" cy="48" rx="7" ry="10" fill="#fffaf0" opacity=".35"/>` +
          `<circle cx="30" cy="22" r="8.5" fill="${C.green}"/>` +
          `<circle cx="33" cy="20" r="2.2" fill="#fffaf0"/><circle cx="33.5" cy="20" r="1" fill="${C.navy}"/>` +
          `<path d="M37 21 L46 23.5 L37 26Z" fill="${C.red}"/>` +
          `<path d="M27 13 L24 5 L30 11 L32 4 L33 13Z" fill="${C.red}"/>`;
      }
      return SOU[n].map(([x, y, c, h, a]) => stick(x, y, red ? C.red : COL[c], h, a)).join('');
    }
    if (t === 31) {
      return `<rect x="11" y="13" width="38" height="54" rx="4" fill="none" stroke="${C.blue}" stroke-width="3.5"/>` +
        `<rect x="16" y="18" width="28" height="44" rx="2" fill="none" stroke="${C.blue}" stroke-width="1.2"/>`;
    }
    const col = t === 32 ? C.green : t === 33 ? C.red : C.navy;
    return `<text x="30" y="56" font-size="44" text-anchor="middle" fill="${col}" ${FONT}>${HONOR[t - 27]}</text>`;
  }

  const svgCache = new Map();
  function tileSVG(t, red) {
    const k = t * 2 + (red ? 1 : 0);
    if (!svgCache.has(k)) {
      svgCache.set(k, `<svg viewBox="0 0 60 80" preserveAspectRatio="xMidYMid meet">${svgBody(t, red)}</svg>`);
    }
    return svgCache.get(k);
  }

  /**
   * 牌のHTML
   * @param {number} id 牌ID (opts.type=true なら牌種)
   * @param {object} o { sz, side, back, cls, type, attrs }
   */
  function tileHTML(id, o) {
    o = o || {};
    const cls = ['tile', 'sz-' + (o.sz || 'pond')];
    if (o.side) cls.push('side');
    if (o.cls) cls.push(o.cls);
    let inner = '';
    if (o.back) {
      cls.push('back');
    } else {
      const t = o.type ? id : id >> 2;
      const red = !o.type && isRedId(id);
      if (red) cls.push('red');
      if (o.dora && (o.dora(t) || red)) cls.push('dora');
      inner = tileSVG(t, red);
    }
    const data = o.type || o.back ? '' : ` data-id="${id}"`;
    return `<div class="${cls.join(' ')}"${data}${o.attrs || ''}>${inner}</div>`;
  }

  function tileElement(id, o) {
    const d = document.createElement('div');
    d.innerHTML = tileHTML(id, o);
    return d.firstChild;
  }

  g.Tiles = {
    HONOR, YAOCHU, tType, isRedId, isHonor, isTerminal, isYaochu, isDragon, isWind,
    suitOf, numOf, doraFromIndicator, tileJP, tileSVG, tileHTML, tileElement,
  };
})(typeof window !== 'undefined' ? window : globalThis);
