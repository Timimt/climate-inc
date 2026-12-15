/* =========================================================================
   CLIMATE INC. — COMMAND CENTER UI
   ========================================================================= */
(function () {
  'use strict';

  const D = window.GAME_DATA;
  const E = window.Engine;
  const C = window.Charts;
  const SAVE_KEY = 'climate-inc-save-v1';
  const SOUND_KEY = 'climate-inc-sound-v1';

  const SFX = (() => {
    let ctx = null;
    let enabled = true;
    const LEVEL = 3.4;
    try { enabled = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { /* ignore */ }

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch (e) { return null; }
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function tone(freq, to, dur, type, gain, delay) {
      if (!enabled) return;
      const ac = ensure();
      if (!ac) return;
      const at = ac.currentTime + (delay || 0);
      const osc = ac.createOscillator();
      const amp = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, at);
      if (to && to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + dur);
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, (gain || 0.02) * LEVEL), at + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(amp).connect(ac.destination);
      osc.start(at);
      osc.stop(at + dur + 0.03);
    }

    function noise(dur, gain, from, to, delay) {
      if (!enabled) return;
      const ac = ensure();
      if (!ac) return;
      const at = ac.currentTime + (delay || 0);
      const frames = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buffer = ac.createBuffer(1, frames, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
      const src = ac.createBufferSource();
      src.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(from, at);
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), at + dur);
      const amp = ac.createGain();
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.exponentialRampToValueAtTime(gain * LEVEL, at + 0.06);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(filter).connect(amp).connect(ac.destination);
      src.start(at);
    }

    return {
      get enabled() { return enabled; },
      get state() { return ctx ? ctx.state : 'none'; },
      unlock() { if (enabled) ensure(); },
      toggle() {
        enabled = !enabled;
        try { localStorage.setItem(SOUND_KEY, enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
        if (enabled) { ensure(); tone(520, 700, 0.07, 'triangle', 0.02); }
        return enabled;
      },
      click() { tone(520, 620, 0.045, 'triangle', 0.014); },
      tab() { tone(360, 430, 0.055, 'sine', 0.016); },
      success() { tone(520, 660, 0.09, 'triangle', 0.022); tone(780, 980, 0.12, 'sine', 0.018, 0.07); },
      error() { tone(180, 120, 0.14, 'square', 0.018); },
      alert() {
        tone(110, 62, 0.95, 'sine', 0.05, 0);
        tone(55, 55, 2.7, 'sine', 0.012, 0.05);
        tone(164, 164, 2.7, 'triangle', 0.013, 0.05);
        tone(246, 196, 0.5, 'triangle', 0.025, 0.18);
        noise(1.7, 0.013, 220, 1600, 0.15);
        [0.35, 0.75, 1.15, 1.55, 1.95, 2.35].forEach((d, i) => {
          tone(i % 2 ? 1568 : 1320, i % 2 ? 1568 : 1320, 0.04, 'triangle', 0.012, d);
        });
        tone(330, 196, 0.55, 'triangle', 0.03, 1.15);
        tone(72, 46, 0.55, 'sine', 0.035, 2.35);
      },
      year() { tone(240, 180, 0.2, 'triangle', 0.022); },
      ending() { [392, 523, 659, 784].forEach((f, i) => tone(f, f, 0.22, 'sine', 0.018, i * 0.09)); }
    };
  })();
  window.__climateSFX = SFX;

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round1 = (v) => Math.round(v * 10) / 10;
  const fmt = (v) => (Math.round(v * 10) / 10).toFixed(1);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let state = null;
  let ui = {
    tab: 'tech', techCat: 'forecast', selectedRegion: 'asia',
    scenario: 'current', yearStart: null, eventInfo: null,
    treeOpen: false, advisorKind: 'overview', lastNewsFlash: null, emergencyTechId: null
  };
  let mapBuilt = false;
  let newsFlashTimer = null;
  let newsFlashHideTimer = null;
  let lastEpigraph = -1;

  /* 年度結算底部的一行小字：從 D.EPIGRAPHS 隨機挑一句，並盡量不與上一次重複。 */
  function pickEpigraph() {
    const list = D.EPIGRAPHS;
    if (!list || !list.length) return '';
    let i = Math.floor(Math.random() * list.length);
    if (list.length > 1 && i === lastEpigraph) {
      i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    lastEpigraph = i;
    return list[i];
  }

  /* ------------------------------ boot / save ------------------------------ */
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1 || !parsed.state || !parsed.state.regions) return null;
      return parsed.state;
    } catch (e) { return null; }
  }

  function save() {
    if (!state) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, state })); } catch (e) { /* quota / private mode */ }
  }

  function clearSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ignore */ }
  }

  function updateSoundBtn() {
    const btn = $('#soundBtn');
    if (!btn) return;
    btn.setAttribute('aria-pressed', SFX.enabled ? 'true' : 'false');
    btn.title = SFX.enabled ? '音效：開' : '音效：關';
    btn.innerHTML = `<svg class="icon"><use href="#${SFX.enabled ? 'i-sound' : 'i-muted'}"/></svg>`;
  }

  function init() {
    const saved = loadSave();
    const continueBtn = $('#continueBtn');
    if (saved) {
      if (saved.gameOver) continueBtn.textContent = '查看十年報告';
      continueBtn.classList.remove('hidden');
      continueBtn.addEventListener('click', () => startGame(saved));
    }

    $('#startBtn').addEventListener('click', () => {
      clearSave();
      startGame(null);
    });

    $('#advisorBtn').addEventListener('click', () => openAdvisor('overview'));
    $('#helpBtn').addEventListener('click', openHelp);
    $('#restartBtn').addEventListener('click', openRestartConfirm);
    $('#soundBtn').addEventListener('click', () => {
      const on = SFX.toggle();
      updateSoundBtn();
      showToast(on ? '音效已開啟' : '音效已關閉', on ? 'good' : '');
    });
    updateSoundBtn();
    $('#endYearBtn').addEventListener('click', onEndYear);

    $('#rightTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      ui.tab = b.dataset.tab;
      SFX.tab();
      renderRight(true);
    });

    $('#rightBody').addEventListener('click', onRightClick);
    $('#forecastCard').addEventListener('click', (e) => {
      const b = e.target.closest('[data-scenario]');
      if (!b) return;
      ui.scenario = b.dataset.scenario;
      renderLeft();
    });
    $('#regionStrip').addEventListener('click', (e) => {
      const b = e.target.closest('[data-region]');
      if (!b) return;
      selectRegion(b.dataset.region);
    });

    $('#worldmap').addEventListener('click', (e) => {
      const g = e.target.closest('[data-region]');
      if (g) selectRegion(g.dataset.region);
    });
    $('#worldmap').addEventListener('mousemove', onMapHover);
    $('#worldmap').addEventListener('mouseleave', hideTooltip);

    $('#modalRoot').addEventListener('click', onModalClick);
    $('#reportRoot').addEventListener('click', onReportClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });
    document.addEventListener('keydown', () => SFX.unlock(), { once: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) SFX.unlock(); });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && !b.disabled && b.id !== 'soundBtn') SFX.click();
    });
    window.addEventListener('resize', drawTreeLines);
    window.addEventListener('beforeunload', save);
  }

  function startGame(saved) {
    closeModal();
    resetNewsFlash();
    $('#reportRoot').innerHTML = '';
    document.body.classList.remove('report-open');

    state = saved ? saved : E.newGame(20260101 + Math.floor(Math.random() * 9000));
    ui = {
      tab: 'tech', techCat: 'forecast', selectedRegion: 'asia',
      scenario: 'current', yearStart: E.indicators(state), eventInfo: null,
      treeOpen: false, advisorKind: 'overview', lastNewsFlash: null, emergencyTechId: null
    };

    const boot = $('#boot');
    boot.style.transition = 'opacity .45s ease';
    boot.style.opacity = '0';
    setTimeout(() => {
      boot.classList.add('hidden');
      $('#app').classList.remove('hidden');
      buildMapSvg();
      renderAll();
      save();
      if (state.gameOver) {
        openEnding();
      } else if (state.currentEvent) {
        setTimeout(openCurrentEvent, 700);
      }
    }, 460);
  }

  /* ------------------------------ render all ------------------------------ */
  function renderAll() {
    if (!state) return;
    const ind = E.indicators(state);
    renderIndicators(ind);
    renderPhaseBar();
    renderTopMeta();
    renderTimeline();
    renderMap(ind);
    renderLeft();
    renderRight();
    renderBottom();
    if (state.gameOver) $('#endYearBtn').textContent = '查看十年報告';
  }

  function renderTopMeta() {
    $('#yearLabel').textContent = state.year;
    $('#feedYear').textContent = state.year;
    const p = E.phaseForYear(state.year);
    $('#phaseLabel').textContent = p.name;
  }

  function renderIndicators(ind) {
    const start = ui.yearStart || ind;
    const cards = [
      { key: 'risk', label: '全球氣候風險', icon: 'i-temp', value: fmt(ind.risk), unit: '/100', pct: ind.risk, color: C.riskColor(ind.risk), delta: ind.risk - start.risk, goodDown: true },
      { key: 'res', label: '環境韌性', icon: 'i-leaf', value: fmt(ind.resilience), unit: '/100', pct: ind.resilience, color: '#5ee6a8', delta: ind.resilience - start.resilience, goodDown: false },
      { key: 'stab', label: '文明穩定度', icon: 'i-city', value: fmt(ind.stability), unit: '/100', pct: ind.stability, color: '#7fd4ff', delta: ind.stability - start.stability, goodDown: false },
      { key: 'carbon', label: '全球碳排壓力', icon: 'i-carbon', value: fmt(ind.carbon), unit: '/100', pct: ind.carbon, color: '#ff9f68', delta: ind.carbon - start.carbon, goodDown: true }
    ];
    let html = '';
    for (const c of cards) {
      html += `<div class="ind" style="--ind-c:${c.color}">
        <div class="ind-top"><span>${c.label}</span><svg class="icon"><use href="#${c.icon}"/></svg></div>
        <div class="ind-value"><b>${c.value}</b><span class="unit">${c.unit}</span>${deltaHTML(c.delta, c.goodDown)}</div>
        <div class="ind-bar"><i style="width:${clamp(c.pct, 0, 100)}%"></i></div>
      </div>`;
    }
    html += `<div class="ind resources" style="--ind-c:#ffc857">
      <div class="ind-top"><span>剩餘資源</span><svg class="icon"><use href="#i-coin"/></svg></div>
      <div class="ind-value"><b>${state.funds}</b><span class="unit">FUNDS</span></div>
      <div class="mini-res"><span>科研 <b>${state.research}</b></span><span>合作 <b>${state.cooperation}</b></span></div>
      <div class="ind-bar"><i style="width:${clamp(state.funds / 250 * 100, 0, 100)}%"></i></div>
    </div>`;
    $('#indicators').innerHTML = html;
  }

  function deltaHTML(d, goodDown) {
    const v = round1(d);
    if (Math.abs(v) < 0.05) return '<span class="ind-delta">±0.0</span>';
    const good = goodDown ? v < 0 : v > 0;
    return `<span class="ind-delta ${good ? 'good' : 'bad'}">${v > 0 ? '+' : ''}${v.toFixed(1)}</span>`;
  }

  function renderPhaseBar() {
    const pidx = E.phaseIndexForYear(state.year);
    let html = '';
    D.PHASES.forEach((p, i) => {
      const cls = i < pidx ? 'done' : i === pidx ? 'current' : 'future';
      html += `<div class="phase-step ${cls}"><i></i><b>${p.name}</b><small>${p.range}</small></div>`;
    });
    $('#phaseTrack').innerHTML = html;

    let pips = '';
    for (let i = 0; i < state.apMax; i++) pips += `<span class="${i < state.ap ? 'on' : ''}"></span>`;
    $('#apPips').innerHTML = pips;

    const btn = $('#endYearBtn');
    if (state.gameOver) {
      btn.textContent = '查看十年報告';
      btn.disabled = false;
    } else if (state.currentEvent) {
      btn.innerHTML = '處理年度事件 <svg class="icon"><use href="#i-arrow"/></svg>';
      btn.disabled = false;
    } else {
      btn.innerHTML = '結束年度 <svg class="icon"><use href="#i-arrow"/></svg>';
      btn.disabled = false;
    }
  }

  function renderTimeline() {
    const byYear = {};
    for (const h of state.history) byYear[h.year] = h;
    let html = '';
    for (let y = 2026; y <= 2035; y++) {
      const h = byYear[y];
      const cls = y < state.year ? 'past' : y === state.year ? 'current' : 'future';
      const title = h ? `風險 ${fmt(h.risk)} / 韌性 ${fmt(h.resilience)}` : '尚未紀錄';
      html += `<div class="tl-year ${cls}" title="${title}"><span>${String(y).slice(2)}</span><i style="background:${h ? C.riskColor(h.risk) : ''}"></i></div>`;
    }
    $('#timeline').innerHTML = html;
  }

  function renderBottom() {
    const last = state.log[0];
    if (!last) {
      $('#logline').innerHTML = `<span class="log-year">2026</span><span class="log-tag">SYSTEM</span><span class="log-text">等待管理員下達第一項指令……</span>`;
      return;
    }
    const tag = last.type === 'event' ? 'EVENT' : last.type === 'tech' ? 'R&D' : last.type === 'policy' ? 'POLICY' : last.type === 'region' ? 'REGION' : 'SYSTEM';
    $('#logline').innerHTML = `<span class="log-year">${last.year}</span><span class="log-tag">${tag}</span><span class="log-text">${esc(last.title)}</span>`;
  }

  /* ------------------------------ map ------------------------------ */
  function buildMapSvg() {
    const svg = $('#worldmap');
    let s = '';
    s += `<defs>
      <radialGradient id="mapGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="rgba(255,77,94,.22)"/>
        <stop offset="100%" stop-color="rgba(255,77,94,0)"/>
      </radialGradient>
    </defs>`;
    s += '<g class="graticule">';
    for (let x = 100; x < 1000; x += 100) s += `<line x1="${x}" y1="30" x2="${x}" y2="490"/>`;
    for (let y = 70; y < 520; y += 75) s += `<line x1="18" y1="${y}" x2="982" y2="${y}"/>`;
    s += '</g>';

    const hitRadius = { asia: 84, europe: 56, africa: 70, namerica: 88, samerica: 58, oceania: 56 };
    D.REGIONS.forEach((r, ri) => {
      const color = C.riskColor(r.risk);
      s += `<g class="map-region" data-region="${r.id}" style="--risk-c:${color}">`;
      const dots = window.MAP_DOTS || [];
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        if (d[2] !== ri) continue;
        s += `<circle cx="${d[0]}" cy="${d[1]}" r="${i % 9 === 0 ? 2.35 : 1.95}" opacity="${i % 4 === 0 ? 0.88 : 0.62}"/>`;
      }
      const rr = Math.round(24 + r.risk * 0.62);
      s += `<circle class="hotspot" cx="${r.hotspot.x}" cy="${r.hotspot.y}" r="${rr}" fill="none"/>`;
      s += `<circle class="region-hit" cx="${r.hotspot.x}" cy="${r.hotspot.y}" r="${hitRadius[r.id] || 64}" fill="transparent"/>`;
      s += '</g>';
    });

    D.REGIONS.forEach((r) => {
      const color = C.riskColor(r.risk);
      const anchor = r.label.x > 820 ? 'end' : 'start';
      const dx = anchor === 'end' ? -10 : 10;
      s += `<g class="region-label" data-region="${r.id}" style="--risk-c:${color}">
        <line x1="${r.label.x}" y1="${r.label.y}" x2="${r.label.x + dx * 0.7}" y2="${r.label.y - 13}" class="label-line"/>
        <circle cx="${r.label.x + dx * 0.7}" cy="${r.label.y - 13}" r="2.4" class="label-dot"/>
        <text x="${r.label.x + dx}" y="${r.label.y - 10}" text-anchor="${anchor}" class="label-name">${r.name}</text>
        <text x="${r.label.x + dx}" y="${r.label.y + 3}" text-anchor="${anchor}" class="label-risk">${Math.round(r.risk)}</text>
      </g>`;
    });
    svg.innerHTML = s;
    mapBuilt = true;
  }

  function renderMap(ind) {
    if (!mapBuilt) buildMapSvg();
    const svg = $('#worldmap');
    D.REGIONS.forEach((r) => {
      const reg = state.regions[r.id];
      const color = C.riskColor(reg.risk);
      const g = svg.querySelector(`.map-region[data-region="${r.id}"]`);
      const label = svg.querySelector(`.region-label[data-region="${r.id}"]`);
      if (g) {
        g.style.setProperty('--risk-c', color);
        g.classList.toggle('selected', ui.selectedRegion === r.id);
        g.classList.toggle('critical', reg.risk >= 66);
      }
      if (label) {
        label.style.setProperty('--risk-c', color);
        label.classList.toggle('selected', ui.selectedRegion === r.id);
        const t = label.querySelector('.label-risk');
        if (t) t.textContent = Math.round(reg.risk);
      }
    });

    $('#mapGlobalRisk').textContent = fmt(ind.risk);
    const delta = round1(ind.risk - (ui.yearStart ? ui.yearStart.risk : ind.risk));
    $('#mapGlobalDelta').textContent = `${delta > 0 ? '+' : ''}${delta.toFixed(1)} / 本年`;
    $('#mapGlobalDelta').style.color = delta > 1 ? 'var(--red)' : delta < -1 ? 'var(--green)' : 'var(--muted)';
    $('#mapGlobalDelta').style.display = 'block';

    const sel = state.regions[ui.selectedRegion];
    const def = E.regionById(ui.selectedRegion);
    $('#mapSelection').innerHTML = `<div class="sel-top"><b>${def.name} / ${def.en}</b><span class="sel-risk" style="color:${C.riskColor(sel.risk)}">${Math.round(sel.risk)}</span></div>
      <small>點擊區域查看詳細資料與投資選項</small>
      <div class="sel-bars">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => `<i class="${i < Math.round(sel.risk / 10) ? 'on' : ''}"></i>`).join('')}</div>`;

    let strip = '';
    D.REGIONS.forEach((r) => {
      const rr = state.regions[r.id];
      strip += `<button class="region-chip ${ui.selectedRegion === r.id ? 'active' : ''}" data-region="${r.id}" style="--risk-c:${C.riskColor(rr.risk)}">
        <div class="rc-top"><b>${r.name}</b><span class="rc-risk">${Math.round(rr.risk)}</span></div>
        <div class="rc-bar"><i style="width:${clamp(rr.risk, 0, 100)}%"></i></div>
      </button>`;
    });
    $('#regionStrip').innerHTML = strip;
  }

  function onMapHover(e) {
    const g = e.target.closest('[data-region]');
    if (!g) { hideTooltip(); return; }
    const id = g.dataset.region;
    const r = state.regions[id];
    const def = E.regionById(id);
    const tip = $('#mapTooltip');
    tip.innerHTML = `<b>${def.name} <span style="color:${C.riskColor(r.risk)}">${Math.round(r.risk)}</span></b>
      <span>防災 ${Math.round(r.preparedness)} · 韌性 ${Math.round(r.resilience)}</span><br/>
      <span>經濟 ${Math.round(r.economy)} · 暴露 ${r.exposure}</span>`;
    tip.classList.remove('hidden');
    const x = Math.min(e.clientX + 16, window.innerWidth - 190);
    const y = Math.min(e.clientY + 16, window.innerHeight - 92);
    tip.style.left = x + 'px';
    tip.style.top = y + 'px';
  }

  function hideTooltip() { $('#mapTooltip').classList.add('hidden'); }

  function selectRegion(id) {
    ui.selectedRegion = id;
    ui.tab = 'region';
    renderMap(E.indicators(state));
    renderRight(true);
  }

  /* ------------------------------ left column ------------------------------ */
  function renderLeft() {
    if (!state) return;
    const ind = E.indicators(state);
    const years = Math.max(1, Math.min(5, 2035 - state.year));
    const current = E.projectRisk(state, years, 'current');
    const action = E.projectRisk(state, years, 'action');
    const bandInfo = E.forecastBand(state);
    const labels = [];
    for (let i = 0; i <= years; i++) labels.push(String(state.year + i));
    const upper = current.map((v, i) => clamp(v + bandInfo.start + bandInfo.growth * i, 0, 100));
    const lower = current.map((v, i) => clamp(v - bandInfo.start - bandInfo.growth * i, 0, 100));
    const target = ui.scenario === 'action' ? action[action.length - 1] : current[current.length - 1];
    const delta = target - ind.risk;
    const chart = C.lineChart({
      width: 246, height: 118, labels, yMin: 20, yMax: 100,
      band: { lower, upper, color: 'rgba(255,200,87,.08)' },
      series: [
        { values: action, color: '#5ee6a8', width: 1.4, dash: '4 3', opacity: 0.8 },
        { values: current, color: '#ffc857', width: 2, endLabel: Math.round(current[current.length - 1]) }
      ]
    });

    $('#forecastCard').innerHTML = `
      <div class="block-head"><span><i class="live-dot"></i> AI CLIMATE FORECAST</span><span>v2.6</span></div>
      <div class="forecast-top">
        <div class="forecast-risk"><small>${state.year + years} 預測風險</small>
          <b style="color:${C.riskColor(target)}">${fmt(target)}<span>/100</span></b>
          <span class="trend" style="color:${delta > 2 ? 'var(--red)' : 'var(--green)'}">${delta > 0 ? '↗' : '↘'} ${Math.abs(delta).toFixed(1)}</span>
        </div>
        <div class="confidence">信心度<b>${bandInfo.label}</b>±${Math.round(bandInfo.start + bandInfo.growth * years)}</div>
      </div>
      <div class="chart-holder">${chart}</div>
      <div class="scenario-toggle">
        <button class="${ui.scenario === 'current' ? 'active' : ''}" data-scenario="current">目前軌跡</button>
        <button class="${ui.scenario === 'action' ? 'active' : ''}" data-scenario="action">積極行動</button>
      </div>
      <div class="forecast-note"><b>${ui.scenario === 'action' ? '若加速減碳與調適' : '若不採取額外行動'}</b>，${state.year + years} 年風險約 ${fmt(target)}。此為遊戲模型推演，非真實氣候預測。</div>
    `;

    const headlines = D.HEADLINES.filter((h) => h.year <= state.year).slice(-3).reverse();
    let news = '';
    if (state.currentEvent) {
      const ev = E.eventForYear(state.year);
      if (ev) news += `<div class="news-item hot"><span class="news-year">${state.year}</span><p>【年度事件】${esc(ev.title)}——${esc(ev.desc.slice(0, 48))}…</p></div>`;
    }
    const lastEvent = state.stats.events[state.stats.events.length - 1];
    if (!state.currentEvent && lastEvent && lastEvent.year === state.year) {
      const ev = D.EVENTS.find((x) => x.id === lastEvent.id);
      if (ev) news += `<div class="news-item hot"><span class="news-year">${state.year}</span><p>【事件處置】${esc(ev.title)}——${esc(lastEvent.label)}</p></div>`;
    }
    for (const h of headlines) {
      news += `<div class="news-item ${h.year === state.year ? 'hot' : ''}"><span class="news-year">${h.year}</span><p>${esc(h.text)}</p></div>`;
    }
    $('#newsList').innerHTML = news;

    const worst = Object.values(state.regions).sort((a, b) => b.risk - a.risk)[0];
    const wdef = E.regionById(worst.id);
    $('#advisorTeaser').innerHTML = `
      <div class="block-head"><span><i class="live-dot"></i> CLIMATE INTELLIGENCE</span><span>ADVISOR</span></div>
      <div class="advisor-row">
        <div class="advisor-orb"><svg class="icon"><use href="#i-spark"/></svg></div>
        <div><b>AI 顧問待命中</b><span>目前最需關注：${wdef.name}</span></div>
      </div>
      <button class="btn btn-ghost btn-sm" id="askAdvisorBtn">詢問 AI 顧問 <svg class="icon"><use href="#i-arrow"/></svg></button>
    `;
    const ask = $('#askAdvisorBtn');
    if (ask) ask.addEventListener('click', () => openAdvisor('overview'));
  }

  /* ------------------------------ right column ------------------------------ */
  function renderRight(resetScroll) {
    if (!state) return;
    const body = $('#rightBody');
    const scroll = resetScroll ? 0 : body.scrollTop;
    $$('#rightTabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));

    if (ui.tab === 'tech') body.innerHTML = techTabHTML();
    else if (ui.tab === 'policy') body.innerHTML = policyTabHTML();
    else body.innerHTML = regionTabHTML();
    body.scrollTop = scroll;
  }

  function techTabHTML() {
    const cat = D.TECH_CATS.find((c) => c.id === ui.techCat) || D.TECH_CATS[0];
    const items = E.techsAvailable(state, cat.id);
    let cards = '';
    for (const it of items) {
      const t = it.tech;
      const can = E.canResearch(state, t.id);
      const status = it.owned ? '已部署' : (it.available ? '可研發' : '鎖定');
      const cls = it.owned ? 'owned' : (it.available ? 'available' : 'locked');
      let btn = '';
      if (!it.owned) {
        const disabled = !can.ok || state.ap < 1;
        btn = `<button class="btn btn-sm ${can.ok ? 'btn-primary' : 'btn-ghost'}" data-research="${t.id}" ${disabled ? 'disabled' : ''}>${it.available ? '研發' : '未解鎖'}</button>`;
      } else {
        btn = `<span class="tech-status owned">✓ 已部署</span>`;
      }
      cards += `<div class="tech-card ${it.owned ? 'owned' : ''} ${it.available ? '' : 'locked'}" style="--cat-c:${cat.color}">
        <div class="tech-top">
          <span class="tech-glyph">${cat.glyph}</span>
          <div class="tech-name"><b>${t.name}</b><small>${t.en}</small></div>
          <span class="tech-status ${cls}">${status}</span>
        </div>
        <p class="tech-effect">${t.effectText}</p>
        ${it.available || it.owned ? '' : `<div class="tech-req"><svg class="icon"><use href="#i-lock"/></svg>需要：${it.missing.map((id) => E.techById(id).name).join('、')}</div>`}
        <div class="tech-bottom">
          <span class="tech-cost"><b>$${t.cost.funds}</b><span class="r">◇${t.cost.research}</span></span>
          ${btn}
        </div>
      </div>`;
    }
    const cats = D.TECH_CATS.map((c) => `<button class="cat-tab ${c.id === cat.id ? 'active' : ''}" data-cat="${c.id}" style="--cat-c:${c.color}"><span class="glyph">${c.glyph}</span>${c.name}</button>`).join('');
    return `${pendingEventHTML()}<div class="section-label"><span>RESEARCH / ${cat.en}</span><button class="link-btn" data-tree-open>完整科技樹 →</button></div>
      <div class="cat-tabs">${cats}</div>
      <div class="tech-list">${cards}</div>`;
  }

  function policyTabHTML() {
    let cards = '';
    for (const p of D.POLICIES) {
      const check = E.canEnactPolicy(state, p.id);
      const count = E.policyCount(state, p.id);
      const active = count > 0;
      const effectLines = p.effectText ? p.effectText.split('；').map((s) => `<span>${s}</span>`).join('') : '';
      cards += `<div class="policy-card ${active ? 'active' : ''}">
        <div class="policy-top">
          <span class="policy-glyph">${p.glyph}</span>
          <div class="policy-name"><b>${p.name}</b><small>${p.en}</small></div>
          ${active ? `<span class="policy-count">${p.repeatable ? `${count}/${p.max}` : '已執行'}</span>` : ''}
        </div>
        <p>${p.desc}</p>
        ${effectLines ? `<p class="policy-effect">${effectLines}</p>` : ''}
        <div class="policy-bottom">
          <span class="tech-cost"><b>$${p.cost.funds || 0}</b>${p.cost.cooperation ? `<span class="r">🤝${p.cost.cooperation}</span>` : ''}</span>
          <button class="btn btn-sm ${check.ok ? 'btn-primary' : 'btn-ghost'}" data-policy="${p.id}" ${check.ok ? '' : 'disabled'}>${check.ok ? '執行' : check.reason}</button>
        </div>
      </div>`;
    }
    return `<div class="section-label"><span>POLICY / 全球政策</span><span>${state.ap} AP 可用</span></div>
      <div class="policy-list">${cards}</div>`;
  }

  function regionTabHTML() {
    const r = state.regions[ui.selectedRegion];
    const def = E.regionById(ui.selectedRegion);
    const sel = D.REGIONS.map((x) => `<button class="${x.id === ui.selectedRegion ? 'on' : ''}" data-region-select="${x.id}" style="--risk-c:${C.riskColor(state.regions[x.id].risk)}"><i></i>${x.name}</button>`).join('');
    const policyBoost = 1 + E.aggregateEffects(state).policyBoost;
    let actions = '';
    for (const a of D.REGION_ACTIONS) {
      const c = E.regionActionCost(state, ui.selectedRegion, a.id);
      const can = E.canInvestRegion(state, ui.selectedRegion, a.id);
      const effectScale = c.multiplier * policyBoost;
      const effectText = E.regionEffectText(a, c.multiplier, policyBoost);
      const scaleParts = [];
      if (c.count > 0) scaleParts.push(`下一次：第 ${c.count + 1} 次（已投資 ${c.count} 次）`);
      if (policyBoost !== 1) scaleParts.push(`含政策加成 ×${policyBoost.toFixed(2)}`);
      const scaleNote = (c.count > 0 || policyBoost !== 1)
        ? `<span class="diminish">（${scaleParts.join('・')}・實際效果 ×${effectScale.toFixed(2)}）</span>`
        : '';
      actions += `<div class="action-card">
        <div class="action-top"><span class="glyph">${a.glyph}</span><b>${a.name}</b><span class="action-cost">$${c.funds}</span></div>
        <p>${effectText}${scaleNote}</p>
        <div class="action-bottom">
          <span class="action-return">${def.name} · 立即生效</span>
          <button class="btn btn-sm ${can.ok ? 'btn-primary' : 'btn-ghost'}" data-region-action="${a.id}" ${can.ok ? '' : 'disabled'}>${can.ok ? '投資' : can.reason}</button>
        </div>
      </div>`;
    }
    return `<div class="section-label"><span>REGION / 區域管理</span><span>${state.ap} AP 可用</span></div>
      <div class="region-select">${sel}</div>
      <div class="region-detail-head">
        <div class="region-code">${def.code}</div>
        <div><h3>${def.name}</h3><small>${def.en} · 人口 ${def.population}</small></div>
        <div class="region-risk-big"><b style="color:${C.riskColor(r.risk)}">${Math.round(r.risk)}</b><small>RISK</small></div>
      </div>
      <p class="region-blurb">${def.blurb}</p>
      <div class="stat-grid">
        <div class="stat-cell"><span>防災能力</span><b>${Math.round(r.preparedness)}</b></div>
        <div class="stat-cell"><span>環境韌性</span><b>${Math.round(r.resilience)}</b></div>
        <div class="stat-cell"><span>經濟承受力</span><b>${Math.round(r.economy)}</b></div>
        <div class="stat-cell"><span>人口暴露</span><b>${r.exposure}</b></div>
      </div>
      <div class="section-label" style="margin-top:2px"><span>INVEST / 立即投資</span></div>
      <div class="action-list">${actions}</div>`;
  }

  function onRightClick(e) {
    const research = e.target.closest('[data-research]');
    if (research) return doResearch(research.dataset.research);
    const policy = e.target.closest('[data-policy]');
    if (policy) return doPolicy(policy.dataset.policy);
    const regionAction = e.target.closest('[data-region-action]');
    if (regionAction) return doRegionAction(regionAction.dataset.regionAction);
    const cat = e.target.closest('[data-cat]');
    if (cat) { ui.techCat = cat.dataset.cat; SFX.tab(); renderRight(true); return; }
    const region = e.target.closest('[data-region-select]');
    if (region) { selectRegion(region.dataset.regionSelect); return; }
    const returnEvent = e.target.closest('[data-return-event]');
    if (returnEvent) { openCurrentEvent(); return; }
    const tree = e.target.closest('[data-tree-open]');
    if (tree) { ui.emergencyTechId = null; return openTechTree(); }
  }

  function doResearch(id) {
    if (state.gameOver) return showToast('十年模擬已結束，請查看報告或重新開始', 'bad');
    const res = E.research(state, id);
    if (!res.ok) return showToast(res.reason, 'bad');
    SFX.success();
    save();
    renderAll();
    showToast(`研發完成：${res.tech.name}`, 'good');
    if (ui.treeOpen) refreshTechTree();
  }

  function doPolicy(id) {
    if (state.gameOver) return showToast('十年模擬已結束，請查看報告或重新開始', 'bad');
    const res = E.enactPolicy(state, id);
    if (!res.ok) return showToast(res.reason, 'bad');
    SFX.success();
    save();
    renderAll();
    showToast(`政策啟動：${res.policy.name}`, 'good');
  }

  function doRegionAction(id) {
    if (state.gameOver) return showToast('十年模擬已結束，請查看報告或重新開始', 'bad');
    const res = E.investRegion(state, ui.selectedRegion, id);
    if (!res.ok) return showToast(res.reason, 'bad');
    SFX.success();
    save();
    renderAll();
    const done = state.stats.regionActions.filter((x) => x.region === ui.selectedRegion && x.id === id).length;
    showToast(`已投資 ${E.regionById(ui.selectedRegion).name}：${res.action.name}（第 ${done} 次）`, 'good');
  }

  /* ------------------------------ event flow ------------------------------ */
  function resetNewsFlash() {
    clearTimeout(newsFlashTimer);
    clearTimeout(newsFlashHideTimer);
    newsFlashTimer = null;
    newsFlashHideTimer = null;
    const el = $('#newsFlash');
    if (el) el.classList.remove('show', 'hide');
  }

  function playNewsFlash(ev, done) {
    const el = $('#newsFlash');
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || reduce) {
      if (done) done();
      return;
    }
    const region = ev.region === 'global' ? '全球' : E.regionById(ev.region).name;
    $('#nfMeta').textContent = `${state.year} 年度事件 · ${region} · ${ev.severity}`;
    $('#nfTitle').textContent = ev.title;
    el.setAttribute('aria-hidden', 'false');
    el.classList.remove('show', 'hide');
    void el.offsetWidth;
    el.classList.add('show');
    SFX.alert();

    clearTimeout(newsFlashTimer);
    clearTimeout(newsFlashHideTimer);
    newsFlashHideTimer = setTimeout(() => {
      el.classList.remove('show');
      el.classList.add('hide');
    }, 2680);
    newsFlashTimer = setTimeout(() => {
      el.classList.remove('show', 'hide');
      el.setAttribute('aria-hidden', 'true');
      newsFlashTimer = null;
      newsFlashHideTimer = null;
      if (done) done();
    }, 3020);
  }

  function openCurrentEvent() {
    if (!state || state.gameOver) return;
    const ev = E.eventForYear(state.year) || D.EVENTS.find((x) => x.id === state.currentEvent);
    if (!ev) return;
    const info = E.eventInfo(state, ev);
    const key = `${state.year}:${ev.id}`;
    const open = () => {
      ui.eventInfo = info;
      openModal(eventModalHTML(ev, info), { className: 'modal event-modal' });
    };
    if (ui.lastNewsFlash === key) {
      resetNewsFlash();
      open();
      return;
    }
    ui.lastNewsFlash = key;
    playNewsFlash(ev, open);
  }

  function pendingEventHTML() {
    if (!state || !state.currentEvent) return '';
    const ev = E.eventForYear(state.year) || D.EVENTS.find((x) => x.id === state.currentEvent);
    if (!ev) return '';
    return `<div class="pending-event-banner">
      <span class="peb-kicker">EVENT PENDING</span>
      <b>${esc(ev.title)}</b>
      <small>事件尚未處理；可先完成研發，再返回這裡決策。</small>
      <button type="button" class="btn btn-sm btn-primary" data-return-event>返回事件決策</button>
    </div>`;
  }

  function damageBand(total) {
    const m = Number(total) || 0;
    if (m >= 0.75) return { key: 'low', label: '低' };
    if (m >= 0.50) return { key: 'medium', label: '中' };
    return { key: 'high', label: '高' };
  }

  function emergencyResearchGap(techId, opt) {
    const tech = E.techById(techId);
    if (!tech) return null;
    const missingPrereq = tech.requires.filter((r) => !state.techs.includes(r));
    const shortfalls = [];
    if (state.ap < 1) shortfalls.push('行動點不足（需 1 AP）');
    if (state.funds < tech.cost.funds) shortfalls.push(`資金不足（尚缺 $${tech.cost.funds - state.funds}）`);
    if (state.research < tech.cost.research) shortfalls.push(`科研點不足（尚缺 ${tech.cost.research - state.research}）`);
    const post = [];
    if (missingPrereq.length === 0 && shortfalls.length === 0) {
      const c = opt.cost || {};
      const fundsAfter = state.funds - tech.cost.funds;
      const researchAfter = state.research - tech.cost.research;
      if ((c.funds || 0) > fundsAfter) post.push(`資金仍缺 $${(c.funds || 0) - fundsAfter}`);
      if ((c.research || 0) > researchAfter) post.push(`科研點仍缺 ${(c.research || 0) - researchAfter}`);
      if ((c.cooperation || 0) > state.cooperation) post.push(`國際合作仍缺 ${(c.cooperation || 0) - state.cooperation}`);
    }
    return {
      tech, missingPrereq, shortfalls, post,
      ready: missingPrereq.length === 0 && shortfalls.length === 0 && post.length === 0
    };
  }

  function eventModalHTML(ev, info) {
    const sevClass = ev.severity.includes('全球') || ev.severity.includes('文明') || ev.severity.includes('最終') ? 'sev-global' : ev.severity.includes('極高') || ev.severity.includes('臨界') ? 'sev-critical' : 'sev-high';
    const region = ev.region === 'global' ? '全球' : E.regionById(ev.region).name;
    const options = info.options.map((o) => {
      const opt = o.opt;
      const tag = opt.tag || '行動';
      const tagCls = tag === '風險' ? 'risk' : '';
      const c = opt.cost || {};
      const costs = [];
      if (c.funds) costs.push(`<span>$${c.funds}</span>`);
      if (c.cooperation) costs.push(`<span class="coop">🤝${c.cooperation}</span>`);
      if (c.research) costs.push(`<span class="res">◇${c.research}</span>`);
      const dmg = damageBand(o.totalMitigation);
      const top = `<div class="opt-top"><span class="opt-tag ${tagCls}">${tag}</span><span class="opt-dmg ${dmg.key}" title="依遊戲模型估算的損害程度，非精確保證"><b>預估損害：${dmg.label}</b><span class="dmg-bars" aria-hidden="true"><i></i><i></i><i></i></span></span></div>`;
      const base = `<b>${opt.label}</b>
        <div class="opt-cost">${costs.join('') || '<span style="color:var(--muted)">無需資源</span>'}</div>`;

      // 科技門檻：明示可緊急研發；資源不足時只顯示缺口，不給誤導性的行動按鈕。
      if (opt.requires && !state.techs.includes(opt.requires)) {
        const em = emergencyResearchGap(opt.requires, opt);
        if (em) {
          let status = '';
          if (em.ready) {
            status = `<div class="opt-emergency"><span class="em-cost">研發 $${em.tech.cost.funds} · ◇${em.tech.cost.research} · 1 AP</span><button type="button" class="btn btn-sm btn-primary" data-emergency-research="${em.tech.id}">前往研發 →</button></div>`;
          } else if (em.missingPrereq.length) {
            const prereq = em.missingPrereq.map((id) => E.techById(id).name).join('、');
            const shortage = em.shortfalls.concat(em.post);
            status = `<div class="opt-shortage">需先研發：${prereq}</div>` +
              (shortage.length
                ? `<div class="opt-shortage"><b>資源不足</b>：${shortage.join('、')}</div>`
                : `<div class="opt-emergency"><span class="em-cost">先完成前置科技</span><button type="button" class="btn btn-sm btn-ghost" data-emergency-research="${em.tech.id}">查看研發路徑</button></div>`);
          } else {
            const shortage = em.shortfalls.concat(em.post);
            status = `<div class="opt-shortage"><b>資源不足</b>：${shortage.join('、')}</div>`;
          }
          return `<div class="option-card locked-tech">
            ${top}${base}
            <div class="opt-lock">🔒 尚未研發：${em.tech.name}</div>
            ${status}
          </div>`;
        }
      }

      const disabled = !o.available;
      return `<button type="button" class="option-card ${o.index === info.suggested && o.available ? 'recommended' : ''}" data-opt="${o.index}" ${disabled ? 'disabled' : ''}>
        ${top}${base}
        ${disabled ? `<div class="opt-lock">🔒 ${o.reason}</div>` : `<div class="opt-est" title="依目前狀態試算，已含選項本身的風險效果">預估${ev.region === 'global' ? '全球' : '區域'}風險 ${o.projectedRisk > 0 ? '+' : ''}${o.projectedRisk.toFixed(1)}</div>`}
      </button>`;
    }).join('');

    const protection = `科技防護 −${Math.round(info.reduction * 100)}% · 在地準備 −${Math.round(info.prep * 100)}% · 國際合作 −${Math.round(info.coop * 100)}%`;
    return `<button class="modal-close" data-close aria-label="關閉" title="暫時關閉視窗，事件仍會保留"><svg class="icon"><use href="#i-close"/></svg></button>
      <div class="ev-head">
        <div class="ev-meta"><span class="ev-code">${ev.code}</span><span class="sev ${sevClass}">${ev.severity}</span><span>${ev.date}</span><span>/ ${region}</span></div>
        <h2>${ev.title}</h2>
        <div class="ev-sub">${ev.hazard.toUpperCase()} ALERT · 事件將對區域狀態造成即時影響</div>
      </div>
      <div class="ev-body">
        <div class="ev-left">
          <p class="ev-desc">${ev.desc}</p>
          <div class="impact-title">POSSIBLE IMPACTS</div>
          <ul class="impact-list">${ev.impacts.map((x) => `<li>${x}</li>`).join('')}</ul>
          <div class="ai-box">
            <div class="ai-box-head"><svg class="icon"><use href="#i-spark"/></svg> AI PREDICTIVE ANALYSIS</div>
            <p>${ev.ai}</p>
            <div class="ai-note">目前防護傘：${protection}。數值為遊戲模型估算，存在不確定性。</div>
          </div>
        </div>
        <div class="ev-right">
          <div class="opt-title"><b>管理員，你要如何處理？</b><span>選擇一項行動</span></div>
          <div class="options">${options}</div>
          <div class="ev-footnote">尚未準備好？關閉視窗後可先前往科技樹；事件會保留到處理為止。</div>
        </div>
      </div>`;
  }

  function chooseEvent(index) {
    if (!state || state.gameOver) return;
    const ev = E.eventForYear(state.year) || D.EVENTS.find((x) => x.id === state.currentEvent);
    if (!ev) return;
    const info = E.eventInfo(state, ev);
    const o = info.options[index];
    if (!o) return;
    if (!o.available) return showToast(o.reason, 'bad');
    const res = E.resolveEvent(state, ev, index);
    if (!res.ok) return showToast(res.reason, 'bad');
    ui.emergencyTechId = null;
    SFX.success();
    save();
    renderAll();
    showOutcome(res);
  }

  function showOutcome(res) {
    const gd = res.globalDelta;
    const rd = res.regionDelta;
    const cells = [
      { label: '全球風險', v: gd.risk, goodDown: true },
      { label: '文明穩定', v: gd.stability, goodDown: false },
      { label: '碳排壓力', v: gd.carbon, goodDown: true }
    ];
    if (rd) cells.push({ label: '區域風險', v: rd.risk, goodDown: true });
    else cells.push({ label: '環境韌性', v: gd.resilience, goodDown: false });
    const grid = cells.map((c) => {
      const good = c.goodDown ? c.v < 0 : c.v > 0;
      const cls = Math.abs(c.v) < 0.05 ? 'neutral' : good ? 'good' : 'bad';
      return `<div class="delta-cell"><span>${c.label}</span><b class="${cls}">${c.v > 0 ? '+' : ''}${c.v.toFixed(1)}</b></div>`;
    }).join('');
    const html = `<div class="outcome-modal modal">
      <div class="outcome-icon"><svg class="icon"><use href="#i-check"/></svg></div>
      <div class="eyebrow" style="justify-content:center">DECISION EXECUTED</div>
      <h3>${res.option.label}</h3>
      <p class="outcome-text">${res.outcome}</p>
      <div class="delta-grid">${grid}</div>
      <button class="btn btn-primary" data-close data-autofocus>返回指揮中心 <svg class="icon"><use href="#i-arrow"/></svg></button>
    </div>`;
    openModal(html, { raw: true });
  }

  /* ------------------------------ end year ------------------------------ */
  function onEndYear() {
    if (!state) return;
    if (state.gameOver) return openEnding();
    if (state.currentEvent) return openCurrentEvent();
    if (state.ap > 0) {
      openModal(`<div class="summary-modal modal" style="width:min(520px,100%)">
        <div class="summary-head"><div><div class="eyebrow">END TURN</div><h3>仍有行動點未使用</h3></div><div class="summary-year">${state.ap}</div></div>
        <p class="summary-note">你還有 ${state.ap} 點行動點。結束年度後，每點會轉為 $4 緊急預算（共 $${state.ap * 4}），氣候模擬會繼續推進。確定要現在結束年度嗎？</p>
        <div class="summary-actions"><button class="btn btn-ghost" data-close>繼續規劃</button><button class="btn btn-primary" data-confirm-end data-autofocus>結束年度</button></div>
      </div>`, { raw: true });
      return;
    }
    doEndYear();
  }

  function doEndYear() {
    closeModal();
    SFX.year();
    const res = E.endYear(state);
    if (!res.ok) return showToast(res.reason, 'bad');
    save();
    ui.yearStart = E.indicators(state);
    renderAll();
    if (res.finished) {
      setTimeout(openEnding, 450);
    } else {
      openYearSummary(res);
    }
  }

  function openYearSummary(res) {
    const b = res.before, a = res.after;
    const rows = [
      { label: '全球氣候風險', v: a.risk - b.risk, goodDown: true, val: a.risk },
      { label: '文明穩定度', v: a.stability - b.stability, goodDown: false, val: a.stability },
      { label: '環境韌性', v: a.resilience - b.resilience, goodDown: false, val: a.resilience },
      { label: '碳排壓力', v: a.carbon - b.carbon, goodDown: true, val: a.carbon }
    ];
    const rowHTML = rows.map((r) => {
      const good = r.goodDown ? r.v < 0 : r.v > 0;
      const cls = Math.abs(r.v) < 0.05 ? '' : good ? 'good' : 'bad';
      return `<div class="summary-row"><span>${r.label}</span><b class="${cls}">${r.v > 0 ? '+' : ''}${r.v.toFixed(1)} <span style="color:var(--muted)">→ ${r.val.toFixed(1)}</span></b></div>`;
    }).join('');
    const phaseChanged = E.phaseIndexForYear(res.yearAfter) !== E.phaseIndexForYear(res.yearBefore);
    const phase = E.phaseForYear(res.yearAfter);
    openModal(`<div class="summary-modal modal">
      <div class="summary-head">
        <div><div class="eyebrow">YEAR ${res.yearBefore} COMPLETE</div><h3>${res.yearBefore} 年度結算</h3></div>
        <div class="summary-year">${String(res.yearBefore).slice(2)}→${String(res.yearAfter).slice(2)}</div>
      </div>
      <div class="summary-grid">
        <div class="summary-box"><h4>CLIMATE OUTCOME</h4>${rowHTML}</div>
        <div class="summary-box"><h4>NEXT YEAR BUDGET</h4>
          <div class="summary-row"><span>資金</span><b class="good">+${res.income.funds}</b></div>
          <div class="summary-row"><span>科研點數</span><b class="good">+${res.income.research}</b></div>
          <div class="summary-row"><span>國際合作</span><b class="good">+${res.income.cooperation}</b></div>
          ${res.apGrant ? `<div class="summary-row"><span>未用 AP ×${res.unusedAp}</span><b class="good">+$${res.apGrant}</b></div>` : ''}
          <div class="summary-row"><span>行動點重設</span><b>${state.apMax} AP</b></div>
        </div>
      </div>
      <p class="summary-note">${phaseChanged ? `⚠ 進入新階段：<b style="color:${phase.color}">${phase.name}</b>。${phase.desc}` : '氣候系統具有慣性：今年的政策效果會在未來數年逐步顯現。'}</p>
      <div class="summary-actions"><button class="btn btn-primary" data-summary-continue data-autofocus>${state.currentEvent ? `處理 ${state.year} 年度事件` : `進入 ${state.year} 年`} <svg class="icon"><use href="#i-arrow"/></svg></button></div>
      <p class="summary-epigraph">「${pickEpigraph()}」</p>
    </div>`, { raw: true });
  }

  /* ------------------------------ advisor ------------------------------ */
  function openAdvisor(kind) {
    const questions = [
      { id: 'danger', label: '現在最危險的區域？' },
      { id: 'tech', label: '優先研發什麼？' },
      { id: 'future', label: '五年後會怎樣？' },
      { id: 'region', label: `${E.regionById(ui.selectedRegion).name}風險診斷` },
      { id: 'overview', label: '全球態勢摘要' }
    ];
    const qs = questions.map((q) => `<button class="advisor-q ${q.id === kind ? 'active' : ''}" data-advisor-q="${q.id}">${q.label}</button>`).join('');
    openModal(`<div class="advisor-modal modal">
      <button class="modal-close" data-close aria-label="關閉"><svg class="icon"><use href="#i-close"/></svg></button>
      <div class="advisor-head">
        <div class="advisor-orb"><svg class="icon"><use href="#i-spark"/></svg></div>
        <div><h3>AI 氣候顧問</h3><small>CLIMATE INTELLIGENCE / DECISION SUPPORT</small></div>
      </div>
      <div class="advisor-body">
        <div class="advisor-questions">${qs}</div>
        <div class="advisor-answer" id="advisorAnswer"></div>
        <div class="advisor-disclaimer">本顧問以遊戲內數值與预设規則生成建議，不是真實 AI 模型，也不構成真實氣候預測或政策建議。</div>
      </div>
    </div>`, { raw: true });
    askAdvisor(kind);
  }

  function askAdvisor(kind) {
    ui.advisorKind = kind;
    $$('.advisor-q').forEach((b) => b.classList.toggle('active', b.dataset.advisorQ === kind));
    const box = $('#advisorAnswer');
    if (!box) return;
    box.innerHTML = `<div class="typing"><i></i><i></i><i></i></div><div style="font-size:9px;color:var(--muted);margin-top:3px">正在分析全球態勢……</div>`;
    const answer = E.advisor(state, kind, ui.selectedRegion);
    setTimeout(() => {
      if (!document.body.contains(box)) return;
      const bullets = (answer.bullets || []).map((b) => `<li>${b}</li>`).join('');
      box.innerHTML = `<div class="aa-title"><svg class="icon"><use href="#i-spark"/></svg>${answer.title}</div>
        <p>${answer.body}</p>
        ${bullets ? `<ul>${bullets}</ul>` : ''}
        <div class="aa-meta"><span class="aa-confidence">信心度：${answer.confidence}</span><span>·</span><span>基於 ${state.year} 年遊戲狀態</span></div>`;
    }, 420);
  }

  /* ------------------------------ tech tree ------------------------------ */
  function beginEmergencyResearch(techId) {
    const t = E.techById(techId);
    if (!t) return;
    ui.tab = 'tech';
    ui.techCat = t.cat;
    ui.emergencyTechId = techId;
    closeModal();
    renderRight(true);
    save();
    openTechTree();
  }

  function openTechTree() {
    ui.treeOpen = true;
    let eventBar = '';
    if (state && state.currentEvent) {
      const ev = E.eventForYear(state.year) || D.EVENTS.find((x) => x.id === state.currentEvent);
      if (ev) {
        eventBar = `<div class="tree-event-return">
          <span>事件尚待處理：<b>${esc(ev.title)}</b></span>
          <button type="button" class="btn btn-sm btn-primary" data-return-event>返回事件決策</button>
        </div>`;
      }
    }
    openModal(`<div class="tree-modal modal">
      <button class="modal-close" data-close aria-label="關閉"><svg class="icon"><use href="#i-close"/></svg></button>
      ${eventBar}
      <div class="tree-head">
        <div><div class="eyebrow">TECHNOLOGY TREE</div><h3>全球研發路線</h3></div>
        <div class="tree-legend"><span><i style="background:#5ee6a8"></i>已部署</span><span><i style="background:#6fe3ff"></i>可研發</span><span><i style="background:#3b5266"></i>未解鎖</span></div>
      </div>
      <div class="tree-wrap" id="treeWrap">${treeContentHTML()}</div>
    </div>`, { raw: true });
    requestAnimationFrame(drawTreeLines);
    if (ui.emergencyTechId) {
      setTimeout(() => {
        const target = $(`#treeWrap [data-tree-tech="${ui.emergencyTechId}"]`);
        if (target) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 80);
    }
  }

  function treeContentHTML() {
    const cats = D.TECH_CATS.map((c) => `<div class="tree-cat-head" style="--cat-c:${c.color}"><i></i><b>${c.glyph} ${c.name}</b><span style="margin-left:auto;color:#4d667d">${c.en}</span></div>`).join('');
    let cards = '';
    for (const t of D.TECHS) {
      const cat = D.TECH_CATS.find((c) => c.id === t.cat);
      const owned = state.techs.includes(t.id);
      const missing = t.requires.filter((r) => !state.techs.includes(r));
      const available = !owned && missing.length === 0;
      const can = E.canResearch(state, t.id);
      const cls = owned ? 'owned' : available ? 'available' : 'locked';
      cards += `<button class="tree-card ${cls} ${t.id === ui.emergencyTechId ? 'emergency-target' : ''}" data-tree-tech="${t.id}" style="grid-column:${t.pos[0] + 1};grid-row:${t.pos[1] + 1};--cat-c:${cat.color}">
        <span class="tc-glyph">${cat.glyph}</span>
        <b>${t.name}</b>
        <small>${t.en}</small>
        <div class="tc-cost">$${t.cost.funds} <span style="color:#6fe3ff">◇${t.cost.research}</span></div>
        <div class="tc-state ${owned ? '' : available ? '' : 'locked'}">${owned ? '✓ 已部署' : available ? (can.ok ? '可研發' : '資源不足') : '需要 ' + missing.map((x) => E.techById(x).name).join('、')}</div>
      </button>`;
    }
    return `<div class="tree-cats">${cats}</div>
      <div class="tree-grid">
        <svg class="tree-lines" id="treeLines"></svg>
        ${cards}
      </div>`;
  }

  function drawTreeLines() {
    const wrap = $('#treeWrap');
    const grid = wrap && wrap.querySelector('.tree-grid');
    const svg = wrap && wrap.querySelector('#treeLines');
    if (!grid || !svg) return;
    const gr = grid.getBoundingClientRect();
    const w = grid.clientWidth, h = grid.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    let out = '';
    for (const t of D.TECHS) {
      const b = grid.querySelector(`[data-tree-tech="${t.id}"]`);
      if (!b) continue;
      const br = b.getBoundingClientRect();
      for (const req of t.requires) {
        const a = grid.querySelector(`[data-tree-tech="${req}"]`);
        if (!a) continue;
        const ar = a.getBoundingClientRect();
        const x1 = ar.left - gr.left + ar.width / 2;
        const y1 = ar.top - gr.top + ar.height;
        const x2 = br.left - gr.left + br.width / 2;
        const y2 = br.top - gr.top;
        const owned = state.techs.includes(req);
        const stroke = owned ? 'rgba(94,230,168,.6)' : 'rgba(122,181,255,.4)';
        const dash = owned ? '' : ' stroke-dasharray="5 4"';
        let d;
        if (Math.abs(x1 - x2) < 1) {
          d = `M${x1} ${y1} L${x2} ${y2}`;
        } else {
          const midY = y1 + (y2 - y1) * 0.5;
          d = `M${x1} ${y1} L${x1} ${midY} L${x2} ${midY} L${x2} ${y2}`;
        }
        out += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="1.4"${dash}/>`;
      }
    }
    svg.innerHTML = out;
  }

  function refreshTechTree() {
    const wrap = $('#treeWrap');
    if (wrap) {
      wrap.innerHTML = treeContentHTML();
      requestAnimationFrame(drawTreeLines);
    }
  }

  /* ------------------------------ modals ------------------------------ */
  function openModal(html, opts) {
    opts = opts || {};
    let content = html;
    let cls = opts.className || 'modal';
    if (opts.raw) {
      content = html;
    } else {
      content = `<div class="${cls}" role="dialog" aria-modal="true">${html}</div>`;
    }
    const root = $('#modalRoot');
    if (opts.raw) {
      root.innerHTML = `<div class="modal-backdrop">${content}</div>`;
    } else {
      root.innerHTML = `<div class="modal-backdrop">${content}</div>`;
    }
    document.body.classList.add('modal-open');
    setTimeout(() => {
      const focus = root.querySelector('[data-autofocus]')
        || root.querySelector('button.option-card:not([disabled]), .tree-card.available, .btn-primary:not([disabled])')
        || root.querySelector('button:not([disabled]):not(.modal-close)');
      if (focus) focus.focus({ preventScroll: true });
    }, 60);
  }

  function closeModal() {
    $('#modalRoot').innerHTML = '';
    document.body.classList.remove('modal-open');
    ui.eventInfo = null;
    ui.treeOpen = false;
  }

  function onModalClick(e) {
    if (e.target.classList.contains('modal-backdrop')) { closeModal(); return; }
    const close = e.target.closest('[data-close]');
    if (close) { closeModal(); return; }
    const opt = e.target.closest('[data-opt]');
    if (opt) { chooseEvent(Number(opt.dataset.opt)); return; }
    const confirmEnd = e.target.closest('[data-confirm-end]');
    if (confirmEnd) { closeModal(); doEndYear(); return; }
    const summary = e.target.closest('[data-summary-continue]');
    if (summary) {
      closeModal();
      if (state.currentEvent) setTimeout(openCurrentEvent, 260);
      return;
    }
    const q = e.target.closest('[data-advisor-q]');
    if (q) { askAdvisor(q.dataset.advisorQ); return; }
    const returnEvent = e.target.closest('[data-return-event]');
    if (returnEvent) { closeModal(); openCurrentEvent(); return; }
    const emergency = e.target.closest('[data-emergency-research]');
    if (emergency) { beginEmergencyResearch(emergency.dataset.emergencyResearch); return; }
    const treeTech = e.target.closest('[data-tree-tech]');
    if (treeTech) {
      const id = treeTech.dataset.treeTech;
      const t = E.techById(id);
      if (state.techs.includes(id)) return showToast('此科技已部署', 'warn');
      const can = E.canResearch(state, id);
      if (!can.ok) return showToast(can.reason, 'bad');
      doResearch(id);
      return;
    }
    const restart = e.target.closest('[data-restart-confirm]');
    if (restart) {
      clearSave();
      closeModal();
      startGame(null);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      if ($('#reportRoot').innerHTML) { closeReport(); return; }
      if ($('#modalRoot').innerHTML) closeModal();
      return;
    }
    if (e.key >= '1' && e.key <= '4') {
      // 數字對應「原始選項編號」。被科技鎖住的選項不會渲染成 [data-opt] 按鈕，
      // 所以不能拿壓縮後的按鈕清單索引去對應；直接交給 chooseEvent（它會擋不可用選項）。
      const options = $$('#modalRoot [data-opt]');
      if (options.length) {
        chooseEvent(Number(e.key) - 1);
      }
    }
  }

  /* ------------------------------ help / restart ------------------------------ */
  function openHelp() {
    openModal(`<div class="modal summary-modal" style="width:min(660px,100%)">
      <button class="modal-close" data-close><svg class="icon"><use href="#i-close"/></svg></button>
      <div class="eyebrow">MISSION BRIEFING</div>
      <h3 style="margin:5px 0 12px;font-size:22px">地球管理員任務簡報</h3>
      <div class="summary-box" style="margin-bottom:8px"><h4>每年流程</h4>
        <div class="summary-row"><span>1. 處理年度氣候事件</span><b>事件不消耗行動點</b></div>
        <div class="summary-row"><span>2. 投資科技 / 政策 / 區域</span><b>每項 1 AP</b></div>
        <div class="summary-row"><span>3. 結束年度，觸發氣候模擬</span><b>3 AP / 年</b></div>
      </div>
      <div class="summary-box" style="margin-bottom:8px"><h4>核心取捨</h4>
        <div class="summary-row"><span>短期救援 vs 長期減碳</span><b>資源有限</b></div>
        <div class="summary-row"><span>防災投資 vs 生態修復</span><b>效果會延遲</b></div>
        <div class="summary-row"><span>全球合作 vs 區域自保</span><b>連鎖危機</b></div>
      </div>
      <p class="summary-note">點擊地圖區域可查看風險與投資選項。AI 顧問提供的是遊戲內模擬建議，不是真實氣候預測。目標：在 2035 年前壓低全球風險，維持文明穩定。</p>
      <div class="summary-actions"><button class="btn btn-primary" data-close>了解，開始管理</button></div>
    </div>`, { raw: true });
  }

  function openRestartConfirm() {
    openModal(`<div class="modal summary-modal" style="width:min(500px,100%)">
      <div class="eyebrow">RESET SIMULATION</div>
      <h3 style="margin:5px 0 8px;font-size:20px">重新開始十年模擬？</h3>
      <p class="summary-note">目前進度、科技與歷史紀錄都會被清除。此操作無法復原。</p>
      <div class="summary-actions"><button class="btn btn-ghost" data-close>取消</button><button class="btn btn-danger" data-restart-confirm data-autofocus>確認重新開始</button></div>
    </div>`, { raw: true });
  }

  /* ------------------------------ report / ending ------------------------------ */
  function openEnding() {
    if (!state) return;
    SFX.ending();
    if (!state.ending) state.ending = E.computeEnding(state);
    const rep = E.report(state);
    const end = state.ending;
    const gradeColor = end.color;
    const history = rep.history || [];
    const historySvg = C.historyChart(history, { width: 620, height: 210 });
    const regionBars = (rep.regionImpact || []).map((r) => {
      const endRisk = clamp(state.regions[r.id].risk, 0, 100);
      const startRisk = clamp(r.start, 0, 100);
      return `<div class="hbar">
        <span class="hb-name">${r.name}</span>
        <div class="hb-track"><i style="width:${endRisk}%;background:${C.riskColor(endRisk)}"></i><span class="hb-start" style="left:${startRisk}%"></span></div>
        <span class="hb-val ${r.delta > 0 ? 'bad' : ''}">${r.delta > 0 ? '+' : ''}${r.delta.toFixed(1)}</span>
      </div>`;
    }).join('');

    const cf = rep.counterfactuals;
    const cfRows = [
      { key: 'actual', name: '你的治理路線', d: cf.actual },
      { key: 'none', name: '完全不行動', d: cf.none },
      { key: 'warning', name: '早期預警優先', d: cf.warning },
      { key: 'energy', name: '能源轉型優先', d: cf.energy },
      { key: 'restore', name: '生態復原優先', d: cf.restore }
    ].map((x) => `<div class="cf-row ${x.key === 'actual' ? 'actual' : ''}">
      <span class="cf-name">${x.name}</span>
      <div class="cf-bar"><i style="width:${clamp(x.d.risk, 0, 100)}%;background:${x.key === 'actual' ? 'var(--cyan)' : C.riskColor(x.d.risk)}"></i></div>
      <div class="cf-score"><b>${x.d.risk.toFixed(0)}</b><small>分數 ${x.d.score.toFixed(0)}</small></div>
    </div>`).join('');

    const events = (state.stats.events || []).map((e) => {
      const ev = D.EVENTS.find((x) => x.id === e.id);
      return `<div class="event-log-row"><span class="el-year">${e.year}</span><span class="el-title">${ev ? ev.title : e.id}</span><span class="el-choice">${e.label}</span></div>`;
    }).join('');

    const kpis = `<div class="report-kpis">
      <div class="report-kpi"><span>最高風險年度</span><b>${rep.worst ? rep.worst.year : state.year}</b><small>風險 ${rep.worst ? fmt(rep.worst.risk) : '—'}</small></div>
      <div class="report-kpi"><span>投入最多領域</span><b style="font-size:13px">${rep.topCat}</b><small>${state.techs.length} 項科技</small></div>
      <div class="report-kpi" title="選擇具緩解效果（可降低風險）選項的事件比例"><span>事件緩解率</span><b>${rep.eventCount ? Math.round(rep.mitigated / rep.eventCount * 100) : 0}%</b><small>${rep.mitigated} / ${rep.eventCount} 次</small></div>
      <div class="report-kpi"><span>最終評分</span><b>${end.score.toFixed(1)}</b><small>${end.grade} 級結局</small></div>
    </div>`;

    const parts = [
      { label: '氣候控制', v: end.parts.climate },
      { label: '環境韌性', v: end.parts.resilience },
      { label: '文明穩定', v: end.parts.stability },
      { label: '碳排控制', v: end.parts.carbon }
    ].map((p) => `<div class="hbar"><span class="hb-name">${p.label}</span><div class="hb-track"><i style="width:${clamp(p.v, 0, 100)}%;background:${p.v > 65 ? 'var(--green)' : p.v > 40 ? 'var(--amber)' : 'var(--red)'}"></i></div><span class="hb-val">${p.v.toFixed(0)}</span></div>`).join('');

    const html = `<div class="report-screen" id="reportScreen">
      <div class="report-inner">
        <div class="report-hero">
          <div class="grade-block" style="--grade-c:${gradeColor}"><span class="grade">${end.grade}</span><small>ENDING / 2035</small></div>
          <div class="report-title">
            <div class="eyebrow">FINAL ASSESSMENT / GLOBAL CLIMATE MANAGEMENT CENTER</div>
            <h1>${end.title}</h1>
            <p>${end.desc}</p>
          </div>
          <div class="score-ring" style="--p:${clamp(end.score, 0, 100)};--c:${gradeColor}">
            <div class="score-inner"><b>${end.score.toFixed(1)}</b><small>FINAL SCORE</small></div>
          </div>
        </div>

        <div class="report-grid">
          <div>
            <div class="report-section"><h2>十年風險曲線 <span>GLOBAL RISK / 2026–2035</span></h2><div class="chart-holder">${historySvg}</div></div>
            <div class="report-section"><h2>區域影響 <span>Δ RISK</span></h2><div class="hbar-list">${regionBars}</div></div>
            <div class="report-section"><h2>反事實模擬 <span>COUNTERFACTUAL / MODEL ONLY</span></h2>
              <div class="cf-list">${cfRows}</div>
              <p class="summary-note" style="margin-top:10px">以上為同一氣候模型下的假設性推演，不是已證實的真實未來。實際結果仍取決於人類的選擇。</p>
            </div>
          </div>
          <div>
            <div class="report-section"><h2>治理畫像 <span>GOVERNANCE</span></h2>${kpis}</div>
            <div class="report-section"><h2>指標拆解 <span>SCORE BREAKDOWN</span></h2><div class="hbar-list">${parts}</div>
              <p class="summary-note" style="margin-top:9px">評分綜合氣候風險、環境韌性、文明穩定與碳排壓力，並對高風險區域施加懲罰。</p>
            </div>
            <div class="report-section"><h2>決策年表 <span>DECISION LOG</span></h2><div class="event-log">${events || '<p class="summary-note">沒有事件紀錄。</p>'}</div></div>
          </div>
        </div>

        <div class="report-disclaimer">本作所有數值、AI 分析、預測與反事實模擬皆為遊戲設計，不是真實氣候觀測或預測。氣候科學涉及自然變異、排放情境與模型不確定性；真實政策決策應參考 IPCC、NASA、NOAA、Copernicus 等機構的公開資料。</div>
        <div class="report-actions">
          <button class="btn btn-ghost" data-report-close>返回指揮中心</button>
          <button class="btn btn-ghost" data-report-print><svg class="icon"><use href="#i-report"/></svg> 列印 / 儲存 PDF</button>
          <button class="btn btn-primary" data-report-restart>重新開始十年模擬 <svg class="icon"><use href="#i-arrow"/></svg></button>
        </div>
        <div class="report-footer"><span>CLIMATE INC. // EARTH STATUS: ${end.grade === 'S' ? 'STABLE' : end.grade === 'F' ? 'FAILED' : 'FRAGILE'}</span><span>2026—2035 / GLOBAL CLIMATE MANAGEMENT CENTER</span></div>
      </div>
    </div>`;
    $('#reportRoot').innerHTML = html;
    document.body.classList.add('report-open');
    $('#reportRoot').scrollTop = 0;
  }

  function closeReport() {
    $('#reportRoot').innerHTML = '';
    document.body.classList.remove('report-open');
  }

  function onReportClick(e) {
    if (e.target.closest('[data-report-close]')) return closeReport();
    if (e.target.closest('[data-report-print]')) return window.print();
    if (e.target.closest('[data-report-restart]')) {
      return openRestartConfirm();
    }
  }

  /* ------------------------------ toast ------------------------------ */
  function showToast(msg, type) {
    if (type === 'bad') SFX.error();
    const root = $('#toastRoot');
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  /* ------------------------------ start ------------------------------ */
  document.addEventListener('DOMContentLoaded', init);
})();
