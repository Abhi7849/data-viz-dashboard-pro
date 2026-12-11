'use strict';
/* UI layer: rendering + canvas charts. All maths lives in logic.js. */
const L = window.DataLogic;
let state = { headers: [], records: [], name: '' };

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (n === null || n === undefined || Number.isNaN(n)) ? '—'
  : Math.abs(n) >= 1000 ? n.toLocaleString(undefined, { maximumFractionDigits: 1 })
  : String(Math.round(n * 100) / 100);

const SAMPLE = `student,city,study_hours,sleep_hours,score,attendance
Asha,Bengaluru,5,7,88,92
Ravi,Delhi,3,6,72,80
Meena,Bengaluru,6,7.5,94,96
Kiran,Delhi,2,5,61,70
Divya,Chennai,4.5,7,85,90
Arjun,Chennai,1,4,45,55
Priya,Bengaluru,5.5,8,91,95
Rohan,Delhi,3.5,6.5,78,84
Sneha,Chennai,6.5,7,96,98
Vikram,Bengaluru,4,6,82,88
Ananya,Delhi,5,7.2,89,93
Manav,Chennai,20,3,99,100`;

function loadCSV(text, name) {
  const { headers, records } = L.parseCSV(text);
  if (!headers.length || !records.length) {
    $('fileInfo').textContent = '⚠️ Could not parse that CSV (need a header row + data).';
    return;
  }
  state = { headers, records, name };
  $('fileInfo').textContent = `${name}: ${records.length} rows × ${headers.length} columns`;
  $('dashboard').hidden = false;
  buildSelectors();
  renderAll();
}

function numericCols() {
  return state.headers.filter(h => L.inferType(state.records, h) === 'numeric');
}
function categoricalCols() {
  return state.headers.filter(h => L.inferType(state.records, h) === 'categorical');
}

function buildSelectors() {
  const nums = numericCols(), cats = categoricalCols();
  $('xCol').innerHTML = state.headers.map(h => `<option>${esc(h)}</option>`).join('');
  $('yCol').innerHTML = nums.map(h => `<option>${esc(h)}</option>`).join('');
  if (cats.length) $('xCol').value = cats[0];
  if (nums.length) $('yCol').value = nums[nums.length - 1];
}

function renderAll() {
  $('insights').innerHTML = L.insights(state.records, state.headers)
    .map(i => `<li>${esc(i)}</li>`).join('');
  drawChart();
  renderHeatmap();
  renderOutliers();
  renderProfile();
  renderPreview();
}

/* ---------- canvas helpers ---------- */
function axes(ctx, W, H, pad, maxY, minY = 0) {
  ctx.strokeStyle = '#334155'; ctx.fillStyle = '#94a3b8'; ctx.font = '12px system-ui';
  ctx.beginPath();
  ctx.moveTo(pad, 10); ctx.lineTo(pad, H - pad); ctx.lineTo(W - 10, H - pad); ctx.stroke();
  for (let i = 0; i <= 4; i++) {
    const v = minY + (maxY - minY) * i / 4;
    const y = H - pad - (H - pad - 20) * i / 4;
    ctx.fillText(fmt(v), 4, y + 4);
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - 10, y); ctx.stroke();
  }
}
const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#34d399', '#f472b6', '#a78bfa', '#f87171', '#2dd4bf'];

function drawChart() {
  const canvas = $('mainChart'), ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height, pad = 56;
  ctx.clearRect(0, 0, W, H);
  const type = $('chartType').value, x = $('xCol').value, y = $('yCol').value, agg = $('agg').value;
  let note = '';

  if (type === 'scatter') {
    const xs = state.records.map(r => L.toNumber(r[x]) ?? NaN);
    const ys = state.records.map(r => L.toNumber(r[y]) ?? NaN);
    const pts = xs.map((v, i) => [v, ys[i]]).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!pts.length) { note = 'Scatter needs two numeric columns.'; }
    else {
      const minX = Math.min(...pts.map(p => p[0])), maxX = Math.max(...pts.map(p => p[0]));
      const minY = Math.min(...pts.map(p => p[1])), maxY = Math.max(...pts.map(p => p[1]));
      axes(ctx, W, H, pad, maxY, minY);
      const px = v => pad + (W - pad - 20) * (v - minX) / ((maxX - minX) || 1);
      const py = v => H - pad - (H - pad - 20) * (v - minY) / ((maxY - minY) || 1);
      ctx.fillStyle = COLORS[1];
      for (const [vx, vy] of pts) { ctx.beginPath(); ctx.arc(px(vx), py(vy), 4, 0, 7); ctx.fill(); }
      const reg = L.linearRegression(xs, ys);
      if (reg) {
        ctx.strokeStyle = COLORS[2]; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(px(minX), py(reg.slope * minX + reg.intercept));
        ctx.lineTo(px(maxX), py(reg.slope * maxX + reg.intercept)); ctx.stroke();
        note = `${y} vs ${x}: r = ${fmt(reg.r)}, R² = ${fmt(reg.r2)}, trend y = ${fmt(reg.slope)}x + ${fmt(reg.intercept)}`;
      }
    }
  } else if (type === 'histogram') {
    const bins = L.histogram(state.records.map(r => L.toNumber(r[y])).filter(v => v !== null));
    const maxC = Math.max(...bins.map(b => b.count), 1);
    axes(ctx, W, H, pad, maxC);
    const bw = (W - pad - 20) / bins.length;
    bins.forEach((b, i) => {
      const h = (H - pad - 20) * b.count / maxC;
      ctx.fillStyle = COLORS[0];
      ctx.fillRect(pad + i * bw + 2, H - pad - h, bw - 4, h);
      ctx.fillStyle = '#94a3b8'; ctx.font = '11px system-ui';
      ctx.fillText(fmt(b.from), pad + i * bw + 2, H - pad + 16);
    });
    note = `Distribution of ${y} in ${bins.length} bins.`;
  } else {
    const groups = L.groupAggregate(state.records, x, agg === 'count' ? null : y, agg).slice(0, 14);
    if (type === 'pie') {
      const total = groups.reduce((a, g) => a + Math.max(g.value, 0), 0) || 1;
      let angle = -Math.PI / 2;
      const cx = W / 2 - 120, cy = H / 2, radius = Math.min(H, W) / 2 - 30;
      groups.forEach((g, i) => {
        const slice = Math.max(g.value, 0) / total * Math.PI * 2;
        ctx.fillStyle = COLORS[i % COLORS.length];
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, angle, angle + slice); ctx.fill();
        ctx.fillText(`${g.key} ${(g.value / total * 100).toFixed(1)}%`, cx + radius + 24, 40 + i * 22);
        angle += slice;
      });
      note = `Share of ${agg}(${y}) by ${x}.`;
    } else {
      const maxV = Math.max(...groups.map(g => g.value), 1);
      const minV = Math.min(0, ...groups.map(g => g.value));
      axes(ctx, W, H, pad, maxV, minV);
      const bw = (W - pad - 20) / Math.max(groups.length, 1);
      const yPos = v => H - pad - (H - pad - 20) * (v - minV) / ((maxV - minV) || 1);
      if (type === 'line') {
        ctx.strokeStyle = COLORS[1]; ctx.lineWidth = 2.5; ctx.beginPath();
        groups.forEach((g, i) => {
          const px = pad + bw * (i + 0.5), py = yPos(g.value);
          i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
        });
        ctx.stroke();
        ctx.fillStyle = COLORS[2];
        groups.forEach((g, i) => { ctx.beginPath(); ctx.arc(pad + bw * (i + 0.5), yPos(g.value), 4, 0, 7); ctx.fill(); });
      } else {
        groups.forEach((g, i) => {
          ctx.fillStyle = COLORS[i % COLORS.length];
          ctx.fillRect(pad + i * bw + 4, yPos(g.value), bw - 8, yPos(0) - yPos(g.value));
        });
      }
      ctx.fillStyle = '#94a3b8'; ctx.font = '11px system-ui';
      groups.forEach((g, i) => ctx.fillText(String(g.key).slice(0, 12), pad + i * bw + 4, H - pad + 16));
      note = `${agg}(${agg === 'count' ? 'rows' : y}) by ${x} — top ${groups.length} groups.`;
    }
  }
  $('chartNote').textContent = note;
}

/* ---------- tables ---------- */
function renderHeatmap() {
  const cols = numericCols();
  if (cols.length < 2) { $('heatmap').innerHTML = '<p class="muted">Need 2+ numeric columns.</p>'; return; }
  const matrix = L.correlationMatrix(state.records, cols);
  let html = '<table><tr><th></th>' + cols.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>';
  for (const a of cols) {
    html += `<tr><th>${esc(a)}</th>`;
    for (const b of cols) {
      const r = matrix[a][b];
      const bg = r === null ? '#334155'
        : r >= 0 ? `rgba(99,102,241,${Math.abs(r).toFixed(2)})`
        : `rgba(248,113,113,${Math.abs(r).toFixed(2)})`;
      html += `<td style="background:${bg}">${r === null ? '—' : r.toFixed(2)}</td>`;
    }
    html += '</tr>';
  }
  $('heatmap').innerHTML = html + '</table>';
}

function renderOutliers() {
  const rows = [];
  for (const col of numericCols()) {
    for (const o of L.outliers(state.records, col)) {
      rows.push(`<tr><td>${esc(col)}</td><td>${o.index + 1}</td><td>${fmt(o.value)}</td><td>${fmt(o.zScore)}</td></tr>`);
    }
  }
  $('outliers').innerHTML = rows.length
    ? '<table><tr><th>Column</th><th>Row</th><th>Value</th><th>z-score</th></tr>' + rows.join('') + '</table>'
    : '<p class="muted">No outliers detected 🎉</p>';
}

function renderProfile() {
  const prof = L.profile(state.records, state.headers);
  let html = '<table><tr><th>Column</th><th>Type</th><th>Missing</th><th>Unique</th>' +
    '<th>Mean</th><th>Median</th><th>Min</th><th>Max</th><th>Std</th></tr>';
  for (const p of prof) {
    const s = p.stats;
    html += `<tr><td>${esc(p.column)}</td><td>${p.type}</td><td>${p.missing}</td><td>${p.unique}</td>` +
      `<td>${s ? fmt(s.mean) : '—'}</td><td>${s ? fmt(s.median) : '—'}</td>` +
      `<td>${s ? fmt(s.min) : '—'}</td><td>${s ? fmt(s.max) : '—'}</td><td>${s ? fmt(s.std) : '—'}</td></tr>`;
  }
  $('profile').innerHTML = html + '</table>';
}

function renderPreview() {
  const rows = state.records.slice(0, 15);
  let html = '<table><tr>' + state.headers.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>';
  for (const r of rows) html += '<tr>' + state.headers.map(h => `<td>${esc(r[h])}</td>`).join('') + '</tr>';
  $('preview').innerHTML = html + '</table>' +
    (state.records.length > 15 ? `<p class="muted">Showing 15 of ${state.records.length} rows.</p>` : '');
}

/* ---------- export ---------- */
function download(filename, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function summaryJSON() {
  return {
    file: state.name, rows: state.records.length, columns: state.headers,
    profile: L.profile(state.records, state.headers),
    correlations: L.correlationMatrix(state.records, numericCols()),
    insights: L.insights(state.records, state.headers),
  };
}

$('exportJson').addEventListener('click', () =>
  download('dashboard-summary.json', JSON.stringify(summaryJSON(), null, 2), 'application/json'));
$('exportHtml').addEventListener('click', () => {
  const s = summaryJSON();
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Data Report</title>
<style>body{font-family:system-ui;max-width:820px;margin:2rem auto;padding:0 1rem;line-height:1.55}
table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:.35rem .6rem}</style></head><body>
<h1>📊 Data Report — ${esc(state.name)}</h1><p>${s.rows} rows × ${s.columns.length} columns</p>
<h2>Insights</h2><ul>${s.insights.map(i => `<li>${esc(i)}</li>`).join('')}</ul>
<h2>Column profile</h2>${$('profile').innerHTML}
<h2>Correlations</h2>${$('heatmap').innerHTML}
<footer>Generated by Data Viz Dashboard Pro (in-browser).</footer></body></html>`;
  download('dashboard-report.html', html, 'text/html');
});
$('exportPng').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = $('mainChart').toDataURL('image/png');
  a.download = 'chart.png';
  a.click();
});

/* ---------- events ---------- */
$('fileInput').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  file.text().then(text => loadCSV(text, file.name));
});
$('sampleBtn').addEventListener('click', () => loadCSV(SAMPLE, 'sample-students.csv'));
$('pasteBtn').addEventListener('click', () => loadCSV($('pasteArea').value, 'pasted.csv'));
for (const id of ['chartType', 'xCol', 'yCol', 'agg']) {
  $(id).addEventListener('change', drawChart);
}
