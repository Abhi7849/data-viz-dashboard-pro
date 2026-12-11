'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../logic.js');

const CSV = 'name,age,score,city\n"Asha, A",21,88,Bengaluru\nRavi,23,92,Delhi\nMeena,22,85,Bengaluru\nKiran,24,95,Delhi\nZed,99,40,Delhi\n';

test('parseCSV handles quotes and commas', () => {
  const { headers, records } = L.parseCSV(CSV);
  assert.deepStrictEqual(headers, ['name', 'age', 'score', 'city']);
  assert.strictEqual(records.length, 5);
  assert.strictEqual(records[0].name, 'Asha, A');
});

test('inferType and stats', () => {
  const { records } = L.parseCSV(CSV);
  assert.strictEqual(L.inferType(records, 'age'), 'numeric');
  assert.strictEqual(L.inferType(records, 'city'), 'categorical');
  const s = L.stats([1, 2, 3, 4, 5]);
  assert.strictEqual(s.mean, 3);
  assert.strictEqual(s.median, 3);
  assert.strictEqual(s.q1, 2);
  assert.strictEqual(s.iqr, 2);
});

test('correlation and regression', () => {
  assert.ok(Math.abs(L.correlation([1, 2, 3, 4], [2, 4, 6, 8]) - 1) < 1e-9);
  assert.ok(L.correlation([1, 2, 3, 4], [8, 6, 4, 2]) < -0.99);
  const reg = L.linearRegression([1, 2, 3], [3, 5, 7]);
  assert.strictEqual(reg.slope, 2);
  assert.strictEqual(reg.intercept, 1);
  assert.ok(Math.abs(reg.r2 - 1) < 1e-9);
});

test('outliers by IQR', () => {
  const { records } = L.parseCSV(CSV);
  const found = L.outliers(records, 'age');
  assert.strictEqual(found.length, 1);
  assert.strictEqual(found[0].value, 99);
});

test('histogram bins sum to n', () => {
  const bins = L.histogram([1, 2, 2, 3, 9, 10], 5);
  assert.strictEqual(bins.reduce((a, b) => a + b.count, 0), 6);
});

test('groupAggregate sum/mean/count', () => {
  const { records } = L.parseCSV(CSV);
  const byCity = L.groupAggregate(records, 'city', 'score', 'mean');
  assert.strictEqual(byCity[0].key, 'Bengaluru'); // 86.5 vs Delhi 75.67
  const counts = L.groupAggregate(records, 'city', null, 'count');
  assert.strictEqual(counts.find(c => c.key === 'Delhi').value, 3);
});

test('profile and insights', () => {
  const { headers, records } = L.parseCSV(CSV);
  const prof = L.profile(records, headers);
  assert.strictEqual(prof.find(p => p.column === 'age').outlierCount, 1);
  const text = L.insights(records, headers).join(' ');
  assert.match(text, /5 rows/);
  assert.match(text, /outlier/);
});

test('missing values and toNumber', () => {
  assert.strictEqual(L.toNumber('$1,200'), 1200);
  assert.strictEqual(L.toNumber(''), null);
  const { headers, records } = L.parseCSV('a,b\n1,\n2,3\n');
  assert.strictEqual(L.profile(records, headers).find(p => p.column === 'b').missing, 1);
});
