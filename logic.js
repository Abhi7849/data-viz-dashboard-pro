/* Pure data logic for Data Viz Dashboard Pro — no DOM, Node-testable. */
(function (root) {
  'use strict';

  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    const src = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (let i = 0; i < src.length; i++) {
      const c = src[i];
      if (inQuotes) {
        if (c === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    const clean = rows.filter(r => r.some(v => String(v).trim() !== ''));
    if (!clean.length) return { headers: [], records: [] };
    const headers = clean[0].map((h, i) => String(h).trim() || ('col_' + (i + 1)));
    const records = clean.slice(1).map(r => {
      const rec = {};
      headers.forEach((h, i) => { rec[h] = r[i] === undefined ? '' : String(r[i]).trim(); });
      return rec;
    });
    return { headers, records };
  }

  function toNumber(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(String(v).replace(/[$,%\s]/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  function inferType(records, col) {
    let numeric = 0, dates = 0, total = 0;
    for (const r of records) {
      const v = r[col];
      if (v === '' || v === null || v === undefined) continue;
      total++;
      if (toNumber(v) !== null) numeric++;
      else if (!Number.isNaN(Date.parse(v))) dates++;
    }
    if (!total) return 'empty';
    if (numeric / total >= 0.8) return 'numeric';
    if (dates / total >= 0.8) return 'date';
    return 'categorical';
  }

  function numericValues(records, col) {
    const out = [];
    records.forEach((r, i) => {
      const n = toNumber(r[col]);
      if (n !== null) out.push({ index: i, value: n });
    });
    return out;
  }

  function quantile(sorted, q) {
    if (!sorted.length) return null;
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos), rest = pos - base;
    return sorted[base + 1] !== undefined
      ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
      : sorted[base];
  }

  function stats(values) {
    const nums = values.filter(v => Number.isFinite(v)).slice().sort((a, b) => a - b);
    if (!nums.length) return null;
    const n = nums.length;
    const mean = nums.reduce((a, b) => a + b, 0) / n;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
    const q1 = quantile(nums, 0.25), q3 = quantile(nums, 0.75);
    return {
      count: n, mean, median: quantile(nums, 0.5),
      min: nums[0], max: nums[n - 1], q1, q3, iqr: q3 - q1,
      std: Math.sqrt(variance), sum: nums.reduce((a, b) => a + b, 0),
    };
  }

  function correlation(xs, ys) {
    const pairs = [];
    for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
      if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) pairs.push([xs[i], ys[i]]);
    }
    if (pairs.length < 3) return null;
    const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length;
    const my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
    let num = 0, dx = 0, dy = 0;
    for (const [x, y] of pairs) { num += (x - mx) * (y - my); dx += (x - mx) ** 2; dy += (y - my) ** 2; }
    if (!dx || !dy) return null;
    return num / Math.sqrt(dx * dy);
  }

  function correlationMatrix(records, numericCols) {
    const series = {};
    for (const col of numericCols) {
      series[col] = records.map(r => {
        const n = toNumber(r[col]);
        return n === null ? NaN : n;
      });
    }
    const matrix = {};
    for (const a of numericCols) {
      matrix[a] = {};
      for (const b of numericCols) {
        matrix[a][b] = a === b ? 1 : correlation(series[a], series[b]);
      }
    }
    return matrix;
  }

  function outliers(records, col) {
    const entries = numericValues(records, col);
    const s = stats(entries.map(e => e.value));
    if (!s || entries.length < 4) return [];
    const lo = s.q1 - 1.5 * s.iqr, hi = s.q3 + 1.5 * s.iqr;
    return entries
      .filter(e => e.value < lo || e.value > hi)
      .map(e => ({
        index: e.index, value: e.value,
        zScore: s.std ? (e.value - s.mean) / s.std : 0,
        record: records[e.index],
      }));
  }

  function histogram(values, bins) {
    const nums = values.filter(Number.isFinite);
    if (!nums.length) return [];
    const min = Math.min(...nums), max = Math.max(...nums);
    const count = bins || Math.max(5, Math.min(20, Math.ceil(Math.sqrt(nums.length))));
    if (min === max) return [{ from: min, to: max, count: nums.length }];
    const width = (max - min) / count;
    const out = Array.from({ length: count }, (_, i) => ({
      from: min + i * width, to: min + (i + 1) * width, count: 0,
    }));
    for (const v of nums) {
      let idx = Math.floor((v - min) / width);
      if (idx >= count) idx = count - 1;
      out[idx].count++;
    }
    return out;
  }

  function groupAggregate(records, groupCol, valueCol, agg) {
    const groups = new Map();
    for (const r of records) {
      const key = String(r[groupCol] ?? '(blank)');
      if (!groups.has(key)) groups.set(key, []);
      const n = valueCol ? toNumber(r[valueCol]) : 1;
      if (n !== null) groups.get(key).push(n);
    }
    const result = [];
    for (const [key, vals] of groups) {
      let value;
      if (agg === 'sum') value = vals.reduce((a, b) => a + b, 0);
      else if (agg === 'mean') value = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      else if (agg === 'max') value = vals.length ? Math.max(...vals) : 0;
      else if (agg === 'min') value = vals.length ? Math.min(...vals) : 0;
      else value = vals.length; // count
      result.push({ key, value, n: vals.length });
    }
    return result.sort((a, b) => b.value - a.value);
  }

  function linearRegression(xs, ys) {
    const pairs = [];
    for (let i = 0; i < Math.min(xs.length, ys.length); i++) {
      if (Number.isFinite(xs[i]) && Number.isFinite(ys[i])) pairs.push([xs[i], ys[i]]);
    }
    if (pairs.length < 2) return null;
    const mx = pairs.reduce((a, p) => a + p[0], 0) / pairs.length;
    const my = pairs.reduce((a, p) => a + p[1], 0) / pairs.length;
    let num = 0, den = 0;
    for (const [x, y] of pairs) { num += (x - mx) * (y - my); den += (x - mx) ** 2; }
    if (!den) return null;
    const slope = num / den;
    const intercept = my - slope * mx;
    const r = correlation(xs, ys);
    return { slope, intercept, r, r2: r === null ? null : r * r };
  }

  function profile(records, headers) {
    return headers.map(col => {
      const type = inferType(records, col);
      const missing = records.filter(r => r[col] === '' || r[col] == null).length;
      const unique = new Set(records.map(r => r[col])).size;
      const entry = { column: col, type, missing, unique };
      if (type === 'numeric') {
        entry.stats = stats(numericValues(records, col).map(e => e.value));
        entry.outlierCount = outliers(records, col).length;
      } else if (type === 'categorical') {
        entry.top = groupAggregate(records, col, null, 'count').slice(0, 5);
      }
      return entry;
    });
  }

  function insights(records, headers) {
    const out = [];
    const prof = profile(records, headers);
    const numericCols = prof.filter(p => p.type === 'numeric').map(p => p.column);
    out.push(records.length + ' rows × ' + headers.length + ' columns (' +
      numericCols.length + ' numeric).');
    for (const p of prof) {
      if (p.missing) out.push('⚠️ "' + p.column + '" has ' + p.missing + ' missing value(s).');
      if (p.outlierCount) out.push('🔍 "' + p.column + '" has ' + p.outlierCount + ' outlier(s) by IQR rule.');
      if (p.type === 'categorical' && p.top && p.top.length) {
        out.push('🏷️ Most common "' + p.column + '": ' + p.top[0].key + ' (' + p.top[0].value + ').');
      }
    }
    const matrix = correlationMatrix(records, numericCols);
    let best = null;
    for (let i = 0; i < numericCols.length; i++) {
      for (let j = i + 1; j < numericCols.length; j++) {
        const r = matrix[numericCols[i]][numericCols[j]];
        if (r !== null && (!best || Math.abs(r) > Math.abs(best.r))) {
          best = { a: numericCols[i], b: numericCols[j], r };
        }
      }
    }
    if (best && Math.abs(best.r) >= 0.5) {
      out.push('📈 Strongest correlation: "' + best.a + '" ↔ "' + best.b +
        '" (r = ' + best.r.toFixed(2) + ').');
    }
    return out;
  }

  const api = {
    parseCSV, toNumber, inferType, numericValues, quantile, stats,
    correlation, correlationMatrix, outliers, histogram,
    groupAggregate, linearRegression, profile, insights,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DataLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
