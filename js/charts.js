/* =========================================================================
   CLIMATE INC. — CHART RENDERERS (hand-rolled SVG, no dependencies)
   ========================================================================= */
(function (root) {
  'use strict';
  let uid = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function riskColor(risk) {
    const t = clamp((risk - 30) / 50, 0, 1);
    const hue = 150 - Math.pow(t, 0.8) * 150;
    const sat = 62 + t * 22;
    const light = 58 + t * 4;
    return `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${light.toFixed(0)}%)`;
  }

  function lineChart(opts) {
    const o = Object.assign({
      width: 320, height: 145, labels: [], series: [], band: null,
      yMin: 20, yMax: 100, yTicks: null, labelEvery: 1,
      showGrid: true, showLast: true, area: false, id: null
    }, opts || {});
    const id = o.id || ('c' + (++uid));
    const pad = { l: 27, r: 12, t: 10, b: 21 };
    const w = o.width, h = o.height;
    const iw = w - pad.l - pad.r;
    const ih = h - pad.t - pad.b;
    const n = Math.max(2, o.labels.length || (o.series[0] ? o.series[0].values.length : 2));
    const x = (i) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * iw);
    const y = (v) => pad.t + (1 - (clamp(v, o.yMin, o.yMax) - o.yMin) / (o.yMax - o.yMin)) * ih;
    const ticks = o.yTicks || [20, 40, 60, 80, 100].filter((t) => t >= o.yMin && t <= o.yMax);
    let s = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="氣候風險趨勢圖" xmlns="http://www.w3.org/2000/svg">`;

    // grid + y axis labels
    if (o.showGrid) {
      for (const t of ticks) {
        const yy = y(t);
        s += `<line class="chart-grid" x1="${pad.l}" y1="${yy.toFixed(2)}" x2="${w - pad.r}" y2="${yy.toFixed(2)}"/>`;
        s += `<text class="chart-axis" x="${pad.l - 6}" y="${(yy + 2.5).toFixed(2)}" text-anchor="end">${t}</text>`;
      }
    }

    // x labels
    const every = o.labelEvery || 1;
    o.labels.forEach((lab, i) => {
      if (i % every !== 0 && i !== o.labels.length - 1) return;
      s += `<text class="chart-axis" x="${x(i).toFixed(2)}" y="${h - 5}" text-anchor="middle">${lab}</text>`;
    });

    // uncertainty band
    if (o.band && o.band.lower && o.band.upper) {
      let pts = '';
      o.band.upper.forEach((v, i) => { pts += `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)} `; });
      for (let i = o.band.lower.length - 1; i >= 0; i--) pts += `L${x(i).toFixed(2)},${y(o.band.lower[i]).toFixed(2)} `;
      s += `<path d="${pts}Z" fill="${o.band.color || 'rgba(255,200,87,.10)'}" stroke="none"/>`;
    }

    // area under first series
    if (o.area && o.series[0]) {
      const v0 = o.series[0].values;
      let d = `M${x(0).toFixed(2)},${y(v0[0]).toFixed(2)} `;
      v0.forEach((v, i) => { if (i) d += `L${x(i).toFixed(2)},${y(v).toFixed(2)} `; });
      d += `L${x(v0.length - 1).toFixed(2)},${y(o.yMin).toFixed(2)} L${x(0).toFixed(2)},${y(o.yMin).toFixed(2)} Z`;
      s += `<defs><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${o.series[0].color || '#6fe3ff'}" stop-opacity=".22"/>
        <stop offset="1" stop-color="${o.series[0].color || '#6fe3ff'}" stop-opacity="0"/>
      </linearGradient></defs>`;
      s += `<path d="${d}" fill="url(#${id}g)" stroke="none"/>`;
    }

    // lines
    o.series.forEach((ser) => {
      const vals = ser.values;
      let d = '';
      vals.forEach((v, i) => { d += `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)} `; });
      s += `<path d="${d}" fill="none" stroke="${ser.color || '#6fe3ff'}" stroke-width="${ser.width || 1.8}"
        stroke-linecap="round" stroke-linejoin="round" ${ser.dash ? `stroke-dasharray="${ser.dash}"` : ''} opacity="${ser.opacity == null ? 1 : ser.opacity}"/>`;
      if (ser.dots) {
        vals.forEach((v, i) => {
          s += `<circle cx="${x(i).toFixed(2)}" cy="${y(v).toFixed(2)}" r="1.6" fill="${ser.color || '#6fe3ff'}"/>`;
        });
      }
      if (o.showLast) {
        const li = vals.length - 1;
        const lx = x(li), ly = y(vals[li]);
        s += `<circle cx="${lx.toFixed(2)}" cy="${ly.toFixed(2)}" r="2.8" fill="${ser.color || '#6fe3ff'}" stroke="#06101a" stroke-width="1.2"/>`;
        if (ser.endLabel) {
          const anchor = lx > w - 46 ? 'end' : 'start';
          s += `<text class="chart-label" x="${(lx + (anchor === 'end' ? -5 : 5)).toFixed(2)}" y="${(ly - 5).toFixed(2)}" text-anchor="${anchor}" fill="${ser.color || '#6fe3ff'}">${ser.endLabel}</text>`;
        }
      }
    });

    s += '</svg>';
    return s;
  }

  function historyChart(history, opts) {
    const o = opts || {};
    if (!history || !history.length) return '<div class="empty">尚未產生年度紀錄</div>';
    const labels = history.map((h) => String(h.year).slice(2));
    const values = history.map((h) => h.risk);
    return lineChart({
      width: o.width || 520,
      height: o.height || 190,
      labels,
      yMin: 20, yMax: 100,
      labelEvery: 1,
      series: [{ values, color: '#ffc857', width: 2, dots: false, endLabel: Math.round(values[values.length - 1]) }],
      area: true,
      showLast: true
    });
  }

  function miniBar(value, max, color, width, height) {
    const w = width || 100, h = height || 4;
    const pct = clamp(value / (max || 100), 0, 1) * w;
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><rect width="${w}" height="${h}" fill="rgba(255,255,255,.07)"/><rect width="${pct.toFixed(1)}" height="${h}" fill="${color || '#6fe3ff'}"/></svg>`;
  }

  root.Charts = { lineChart, historyChart, riskColor, miniBar };
})(typeof window !== 'undefined' ? window : globalThis);
