/* 手牌解析: 和了判定, 分解, 向聴数, 待ち */
(function (g) {
  'use strict';
  const T = g.Tiles;

  function toCounts(types) {
    const c = new Array(34).fill(0);
    for (const t of types) c[t]++;
    return c;
  }
  const sum = (c) => c.reduce((a, b) => a + b, 0);

  function isKokushi(c) {
    if (sum(c) !== 14) return false;
    let pair = false;
    for (let t = 0; t < 34; t++) {
      const y = T.isYaochu(t);
      if (!y && c[t] > 0) return false;
      if (y) {
        if (c[t] === 0 || c[t] > 2) return false;
        if (c[t] === 2) {
          if (pair) return false;
          pair = true;
        }
      }
    }
    return pair;
  }

  function isChiitoi(c) {
    if (sum(c) !== 14) return false;
    let pairs = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] === 2) pairs++;
      else if (c[t] !== 0) return false;
    }
    return pairs === 7;
  }

  function extract(c, i, ms, res, pair) {
    while (i < 34 && c[i] === 0) i++;
    if (i === 34) {
      res.push({ pair, mentsu: ms.slice() });
      return;
    }
    if (c[i] >= 3) {
      c[i] -= 3;
      ms.push({ kind: 'koutsu', t: i });
      extract(c, i, ms, res, pair);
      ms.pop();
      c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] > 0 && c[i + 2] > 0) {
      c[i]--; c[i + 1]--; c[i + 2]--;
      ms.push({ kind: 'shuntsu', t: i });
      extract(c, i, ms, res, pair);
      ms.pop();
      c[i]++; c[i + 1]++; c[i + 2]++;
    }
  }

  /** 標準形 (n面子1雀頭) の全分解 */
  function decompose(counts) {
    const res = [];
    if (sum(counts) % 3 !== 2) return res;
    const c = counts.slice();
    for (let p = 0; p < 34; p++) {
      if (c[p] >= 2) {
        c[p] -= 2;
        extract(c, 0, [], res, p);
        c[p] += 2;
      }
    }
    // 重複除去
    const seen = new Set();
    return res.filter((d) => {
      const k = d.pair + '|' + d.mentsu.map((m) => m.kind[0] + m.t).sort().join(',');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  function hasStandard(c) {
    if (sum(c) % 3 !== 2) return false;
    const cc = c.slice();
    for (let p = 0; p < 34; p++) {
      if (cc[p] >= 2) {
        cc[p] -= 2;
        const r = [];
        extract(cc, 0, [], r, p);
        cc[p] += 2;
        if (r.length) return true;
      }
    }
    return false;
  }

  function isAgari(c, meldCount) {
    if (hasStandard(c)) return true;
    if (meldCount === 0 && (isChiitoi(c) || isKokushi(c))) return true;
    return false;
  }

  // ---------- 向聴数 ----------
  // 1つの色(数牌9種 or 字牌7種)で取りうる (面子, 塔子, 雀頭) の組をメモ化して列挙
  // メモは「色ごとの枚数を5進数にした整数」で引く (文字列化しないので速い)
  const suitMemo = new Array(1953125); // 5^9
  const honorMemo = new Array(78125); // 5^7
  function groupOptions(arr, isHonor) {
    const c = arr.slice();
    const n = c.length;
    const set = new Set();
    (function dfs(i, m, t, p) {
      while (i < n && c[i] === 0) i++;
      if (i >= n) { set.add(m * 100 + t * 10 + p); return; }
      if (c[i] >= 3) { c[i] -= 3; dfs(i, m + 1, t, p); c[i] += 3; }
      if (!isHonor && i <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; dfs(i, m + 1, t, p); c[i]++; c[i + 1]++; c[i + 2]++;
      }
      if (c[i] >= 2) {
        c[i] -= 2;
        if (!p) dfs(i, m, t, 1);
        dfs(i, m, t + 1, p);
        c[i] += 2;
      }
      if (!isHonor && i <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; dfs(i, m, t + 1, p); c[i]++; c[i + 1]++; }
      if (!isHonor && i <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; dfs(i, m, t + 1, p); c[i]++; c[i + 2]++; }
      c[i]--; dfs(i, m, t, p); c[i]++;
    })(0, 0, 0, 0);
    // 支配される組を除去
    const all = [...set].map((v) => [Math.floor(v / 100), Math.floor(v / 10) % 10, v % 10]);
    return all.filter((a) => !all.some((b) => b !== a && b[2] === a[2] && b[0] >= a[0] && b[1] >= a[1] &&
      (b[0] > a[0] || b[1] > a[1])));
  }
  function groupOf(counts, start, len) {
    let key = 0;
    for (let k = 0; k < len; k++) key = key * 5 + counts[start + k];
    const memo = len === 9 ? suitMemo : honorMemo;
    let r = memo[key];
    if (r === undefined) {
      r = groupOptions(counts.slice(start, start + len), len !== 9);
      memo[key] = r;
    }
    return r;
  }

  function shantenNormal(counts, meldCount) {
    const need = 4 - meldCount;
    const g0 = groupOf(counts, 0, 9), g1 = groupOf(counts, 9, 9), g2 = groupOf(counts, 18, 9), g3 = groupOf(counts, 27, 7);
    let min = 8;
    for (const a of g0) for (const b of g1) for (const c of g2) for (const d of g3) {
      const p = a[2] + b[2] + c[2] + d[2];
      if (p > 1) continue;
      let mm = a[0] + b[0] + c[0] + d[0];
      let t = a[1] + b[1] + c[1] + d[1];
      if (mm > need) mm = need;
      if (mm + t > need) t = need - mm;
      const s = 2 * (need - mm) - t - p;
      if (s < min) min = s;
    }
    return min;
  }

  function shantenChiitoi(c) {
    let pairs = 0, kinds = 0;
    for (let t = 0; t < 34; t++) {
      if (c[t] >= 1) kinds++;
      if (c[t] >= 2) pairs++;
    }
    return 6 - pairs + Math.max(0, 7 - kinds);
  }

  function shantenKokushi(c) {
    let kinds = 0, pair = 0;
    for (const t of T.YAOCHU) {
      if (c[t] >= 1) kinds++;
      if (c[t] >= 2) pair = 1;
    }
    return 13 - kinds - pair;
  }

  function shanten(c, meldCount) {
    let s = shantenNormal(c, meldCount);
    if (meldCount === 0) {
      s = Math.min(s, shantenChiitoi(c), shantenKokushi(c));
    }
    return s;
  }

  /** 13枚系 (3n+1) の待ち牌種 */
  function waits(c, meldCount) {
    const res = [];
    for (let t = 0; t < 34; t++) {
      if (c[t] >= 4) continue;
      c[t]++;
      if (isAgari(c, meldCount)) res.push(t);
      c[t]--;
    }
    return res;
  }

  /**
   * ツモった牌 w が「本当に」カンチャン/ペンチャンを埋めたか。
   * ツモ前の手牌の全ての読み方について、w をどう使うか (塔子を面子にする / 浮き牌にくっつける / 浮かせる)
   * を列挙し、ツモ後の形が一番良くなる使い方 (向聴数 → 面子数 → 残る両面の数) を選ぶ。
   * その一番良い使い方が全部「カンチャン/ペンチャンを面子にした」ものの時だけ判定する。
   *  例) 4456 + 5   → 456+浮き4 に 5 がくっついただけとも読める → 対象外
   *      44566 + 5  → 4_6 を埋めて 456,456 → カンチャン
   *      56789 + 7  → 56 を埋めても 89 を埋めても同じ → 両面とも読めるので対象外
   *      1245 + 3   → 123+45 (両面が残る) の方が 345+12 より良い → ペンチャン
   */
  function fillShape(c13, w, meldCount) {
    if (w >= 27) return null;
    const n = w % 9;
    const kan = n >= 1 && n <= 7 ? (w - 1) * 100 + (w + 1) : null;
    const pen = n === 2 ? (w - 2) * 100 + (w - 1) : n === 6 ? (w + 1) * 100 + (w + 2) : null;
    if (kan === null && pen === null) return null;
    const ryan = [];
    if (n >= 3) ryan.push((w - 2) * 100 + (w - 1));
    if (n <= 5) ryan.push((w + 1) * 100 + (w + 2));
    const mc = meldCount || 0;
    const after = c13.slice();
    after[w]++;
    if (shantenNormal(after, mc) >= shantenNormal(c13, mc)) return null;
    const need = 4 - mc;
    const isRyan = (x) => x < 10000 && x % 100 === Math.floor(x / 100) + 1 && Math.floor(x / 100) % 9 >= 1 && Math.floor(x / 100) % 9 <= 6;
    let best = null;
    const kinds = new Set();
    const consider = (m, tl, p, kind) => {
      const mm = Math.min(m, need);
      let t = tl.length;
      if (mm + t > need) t = need - mm;
      const sh = 2 * (need - mm) - t - p;
      const score = [sh, -m, -tl.filter(isRyan).length];
      let cmp = 0;
      if (best) for (let k = 0; k < 3 && !cmp; k++) cmp = score[k] - best[k];
      if (!best || cmp < 0) { best = score; kinds.clear(); }
      if (!best || cmp <= 0) kinds.add(kind);
    };
    const c = c13.slice();
    const ts = [], fl = [];
    (function dfs(i, m, p) {
      while (i < 34 && c[i] === 0) i++;
      if (i >= 34) {
        // w で塔子を面子にする
        ts.forEach((x, j) => {
          const rest = ts.slice(0, j).concat(ts.slice(j + 1));
          if (x === kan) consider(m + 1, rest, p, 'kan');
          else if (x === pen) consider(m + 1, rest, p, 'pen');
          else if (ryan.includes(x)) consider(m + 1, rest, p, 'ryan');
          else if (x === 10000 + w) consider(m + 1, rest, p, 'other');
        });
        // 浮き牌にくっつける / 浮かせる
        consider(m, ts, p, 'other');
        for (const f of fl) {
          if (f === w) {
            if (!p) consider(m, ts, 1, 'other');
            consider(m, ts.concat([10000 + w]), p, 'other');
          } else if (f < 27 && Math.floor(f / 9) === Math.floor(w / 9) && Math.abs(f - w) <= 2) {
            const lo = Math.min(f, w), hi = Math.max(f, w);
            consider(m, ts.concat([lo * 100 + hi]), p, 'other');
          }
        }
        return;
      }
      if (c[i] >= 3) { c[i] -= 3; dfs(i, m + 1, p); c[i] += 3; }
      if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
        c[i]--; c[i + 1]--; c[i + 2]--; dfs(i, m + 1, p); c[i]++; c[i + 1]++; c[i + 2]++;
      }
      if (c[i] >= 2) {
        c[i] -= 2;
        if (!p) dfs(i, m, 1);
        ts.push(10000 + i); dfs(i, m, p); ts.pop();
        c[i] += 2;
      }
      if (i < 27 && i % 9 <= 7 && c[i + 1]) { c[i]--; c[i + 1]--; ts.push(i * 100 + i + 1); dfs(i, m, p); ts.pop(); c[i]++; c[i + 1]++; }
      if (i < 27 && i % 9 <= 6 && c[i + 2]) { c[i]--; c[i + 2]--; ts.push(i * 100 + i + 2); dfs(i, m, p); ts.pop(); c[i]++; c[i + 2]++; }
      c[i]--; fl.push(i); dfs(i, m, p); fl.pop(); c[i]++;
    })(0, 0, 0);
    // 両面を埋めた/くっついただけ とも読めるなら対象外
    if (kinds.has('ryan') || kinds.has('other')) return null;
    if (kinds.has('pen')) return 'ペンチャン';
    if (kinds.has('kan')) return 'カンチャン';
    return null;
  }

  g.Hand = {
    toCounts, sum, isKokushi, isChiitoi, decompose, hasStandard, isAgari,
    shanten, shantenNormal, shantenChiitoi, shantenKokushi, waits, fillShape,
  };
})(typeof window !== 'undefined' ? window : globalThis);
