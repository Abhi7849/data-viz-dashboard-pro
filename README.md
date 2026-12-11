# 📊 Data Viz Dashboard Pro

![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-yellow)
![Dependencies](https://img.shields.io/badge/dependencies-none-brightgreen)
![License](https://img.shields.io/badge/license-MIT-green)

Upload any CSV and instantly get **auto insights, charts, a correlation
heatmap, outlier detection and an exportable report** — entirely in your
browser. No libraries, no server, your data never leaves your device.

## ✨ Features

- **CSV upload or paste** — proper quoted-field parsing, type inference
  (numeric / categorical / date), missing-value detection
- **Auto insights** — row/column summary, missing values, outliers,
  most-common categories, strongest correlation
- **Chart builder (Canvas)** — bar, line, scatter with regression trendline
  (r, R²), histogram, pie; group-by with mean/sum/count/min/max
- **Correlation heatmap** — Pearson matrix for all numeric columns
- **Outlier detection** — IQR rule with z-scores, per column
- **Column profile** — mean, median, quartiles, std, unique/missing counts
- **Export** — standalone HTML report, JSON summary, chart PNG
- **Sample dataset** built in (student study/sleep/score data)

## 🚀 Run it

```bash
python3 -m http.server 8000
# open http://localhost:8000  →  "Try sample data" or upload examples/students.csv
```

Or just open `index.html` in a browser.

## 🧠 Architecture

```
logic.js   pure data maths (CSV, stats, correlation, outliers, regression)
           — no DOM, unit-tested in Node
app.js     UI + Canvas rendering + export
index.html / style.css
tests/logic.test.js
examples/students.csv
```

Keeping the maths DOM-free means every number on the dashboard is covered
by tests, not just eyeballed.

## 🧪 Tests

```bash
node --test tests/logic.test.js   # 8 tests
```

## 🔮 Extension ideas

- Date-axis time-series charts with rolling averages
- K-means clustering scatter view
- Drag-and-drop multiple CSVs with join on a key column
- Dark/light theme toggle

MIT © Abhishek Pradhan G
