/* =========================================================================
   CLIMATE INC. — SIMULATION ENGINE
   Pure logic, no DOM. Runs in the browser and in Node for balance testing.
   ========================================================================= */
(function (root) {
  'use strict';

  const D = root.GAME_DATA;

  /* ------------------------------ utils ------------------------------ */
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const round1 = (v) => Math.round(v * 10) / 10;
  const clone = (obj) => JSON.parse(JSON.stringify(obj));

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const regionById = (id) => D.REGIONS.find((r) => r.id === id);
  const techById = (id) => D.TECHS.find((t) => t.id === id);
  const policyById = (id) => D.POLICIES.find((p) => p.id === id);
  const actionById = (id) => D.REGION_ACTIONS.find((a) => a.id === id);

  function phaseIndexForYear(year) {
    if (year <= 2027) return 0;
    if (year <= 2029) return 1;
    if (year <= 2032) return 2;
    return 3;
  }

  function phaseForYear(year) {
    return D.PHASES[phaseIndexForYear(year)];
  }

  /* ------------------------------ state ------------------------------ */
  function newGame(seed) {
    const regions = {};
    D.REGIONS.forEach((r) => {
      regions[r.id] = {
        id: r.id,
        risk: r.risk,
        exposure: r.exposure,
        economy: r.economy,
        preparedness: r.preparedness,
        resilience: r.resilience,
        riskHistory: [r.risk]
      };
    });
    return {
      seed: seed || 20260101,
      rng: seed || 20260101,
      year: D.INITIAL.year,
      turnIndex: 0,
      ap: D.INITIAL.ap,
      apMax: D.INITIAL.apMax,
      funds: D.INITIAL.funds,
      research: D.INITIAL.research,
      cooperation: D.INITIAL.cooperation,
      stability: D.INITIAL.stability,
      carbon: D.INITIAL.carbon,
      regions,
      techs: [],
      policies: [],
      flags: {},
      stats: {
        techSpend: 0, regionSpend: 0, policySpend: 0,
        techPurchases: [], regionActions: [], policyPurchases: [],
        events: [], apSpent: 0
      },
      history: [],
      log: [],
      currentEvent: D.EVENTS.length ? D.EVENTS[0].id : null,
      gameOver: false,
      collapse: false,
      ending: null,
      lastEventRegion: null
    };
  }

  function indicators(state) {
    const regions = Object.values(state.regions);
    const w = regions.reduce((s, r) => s + r.exposure, 0);
    const risk = regions.reduce((s, r) => s + r.risk * r.exposure, 0) / w;
    const resilience = regions.reduce((s, r) => s + r.resilience, 0) / regions.length;
    return {
      risk: round1(risk),
      resilience: round1(resilience),
      stability: round1(state.stability),
      carbon: round1(state.carbon),
      funds: state.funds,
      research: state.research,
      cooperation: state.cooperation,
      ap: state.ap
    };
  }

  /* --------------------------- tech / policy -------------------------- */
  function aggregateEffects(state) {
    const out = {
      damage: { all: 0, heat: 0, flood: 0, drought: 0, fire: 0, food: 0, tipping: 0, geo: 0, final: 0 },
      perTurn: { carbon: 0, funds: 0, research: 0, cooperation: 0, stability: 0, resilience: 0, preparedness: 0, risk: 0 },
      policyBoost: 0,
      forecast: 0,
      unlock: {}
    };
    for (const id of state.techs) {
      const t = techById(id);
      if (!t) continue;
      const e = t.effects || {};
      if (e.damage) for (const k in e.damage) out.damage[k] += e.damage[k];
      if (e.perTurn) for (const k in e.perTurn) out.perTurn[k] += e.perTurn[k];
      if (e.policyBoost) out.policyBoost += e.policyBoost;
      if (e.forecast) out.forecast += e.forecast;
      if (e.unlock) out.unlock[e.unlock] = true;
    }
    for (const id of state.policies) {
      const p = policyById(id);
      if (!p || !p.perTurn) continue;
      for (const k in p.perTurn) out.perTurn[k] += p.perTurn[k];
    }
    return out;
  }

  function techsAvailable(state, category) {
    return D.TECHS.filter((t) => !category || t.cat === category).map((t) => {
      const owned = state.techs.includes(t.id);
      const missing = t.requires.filter((r) => !state.techs.includes(r));
      return {
        tech: t,
        owned,
        missing,
        available: !owned && missing.length === 0,
        affordable: state.funds >= t.cost.funds && state.research >= t.cost.research
      };
    });
  }

  function canResearch(state, techId) {
    const t = techById(techId);
    if (!t) return { ok: false, reason: '未知科技' };
    if (state.techs.includes(techId)) return { ok: false, reason: '已研發' };
    const missing = t.requires.filter((r) => !state.techs.includes(r));
    if (missing.length) return { ok: false, reason: '需要：' + missing.map((r) => techById(r).name).join('、') };
    if (state.ap < 1) return { ok: false, reason: '行動點不足' };
    if (state.funds < t.cost.funds) return { ok: false, reason: '資金不足' };
    if (state.research < t.cost.research) return { ok: false, reason: '科研點數不足' };
    return { ok: true };
  }

  function research(state, techId) {
    const check = canResearch(state, techId);
    if (!check.ok) return { ok: false, reason: check.reason };
    const t = techById(techId);
    state.funds -= t.cost.funds;
    state.research -= t.cost.research;
    state.ap -= 1;
    state.techs.push(techId);
    state.stats.techSpend += t.cost.funds;
    state.stats.techPurchases.push({ id: techId, year: state.year });
    state.stats.apSpent += 1;
    addLog(state, 'tech', `完成研發：${t.name}`, t.effectText);
    return { ok: true, tech: t };
  }

  function policyCount(state, policyId) {
    return state.policies.filter((id) => id === policyId).length;
  }

  function canEnactPolicy(state, policyId) {
    const p = policyById(policyId);
    if (!p) return { ok: false, reason: '未知政策' };
    const count = policyCount(state, policyId);
    if (!p.repeatable && count > 0) return { ok: false, reason: '已執行' };
    if (p.repeatable && count >= p.max) return { ok: false, reason: '已達執行上限' };
    if (state.ap < (p.ap || 1)) return { ok: false, reason: '行動點不足' };
    if (state.funds < (p.cost.funds || 0)) return { ok: false, reason: '資金不足' };
    if (state.cooperation < (p.cost.cooperation || 0)) return { ok: false, reason: '國際合作不足' };
    return { ok: true };
  }

  function enactPolicy(state, policyId) {
    const check = canEnactPolicy(state, policyId);
    if (!check.ok) return { ok: false, reason: check.reason };
    const p = policyById(policyId);
    const count = policyCount(state, policyId);
    const boost = 1 + aggregateEffects(state).policyBoost;
    state.funds -= p.cost.funds || 0;
    state.cooperation -= p.cost.cooperation || 0;
    state.ap -= p.ap || 1;
    state.policies.push(policyId);
    state.stats.policySpend += p.cost.funds || 0;
    state.stats.policyPurchases.push({ id: policyId, year: state.year });
    state.stats.apSpent += p.ap || 1;
    if (p.instant) {
      if (p.instant.stability) state.stability += p.instant.stability;
      if (p.instant.carbon) state.carbon += p.instant.carbon;
      if (p.instant.cooperation) state.cooperation += p.instant.cooperation * (p.repeatable ? Math.pow(0.75, count) : 1);
      if (p.instant.preparednessAll) for (const r of Object.values(state.regions)) r.preparedness += p.instant.preparednessAll * boost;
      if (p.instant.resilienceAll) for (const r of Object.values(state.regions)) r.resilience += p.instant.resilienceAll * boost;
    }
    if (p.flags) p.flags.forEach((f) => { state.flags[f] = true; });
    clampState(state);
    addLog(state, 'policy', `啟動政策：${p.name}`, p.effectText);
    return { ok: true, policy: p };
  }

  function regionActionCost(state, regionId, actionId) {
    const a = actionById(actionId);
    const count = state.stats.regionActions.filter((x) => x.region === regionId && x.id === actionId).length;
    return {
      funds: Math.round(a.cost.funds * (1 + count * 0.18)),
      multiplier: Math.max(0.35, Math.pow(0.82, count)),
      count
    };
  }

  function regionEffectText(action, multiplier, boost) {
    const m = (multiplier || 1) * (boost || 1);
    const e = action.effect || {};
    const labels = [
      ['preparedness', '防災'],
      ['risk', '風險'],
      ['resilience', '韌性'],
      ['carbon', '碳排'],
      ['stability', '穩定'],
      ['economy', '經濟']
    ];
    const parts = [];
    for (const [key, label] of labels) {
      const v = (e[key] || 0) * m;
      if (!v) continue;
      const n = Math.abs(v).toFixed(1).replace(/\.0$/, '');
      parts.push(`${label} ${v > 0 ? '+' : '−'}${n}`);
    }
    return parts.join('・');
  }

  function canInvestRegion(state, regionId, actionId) {
    const a = actionById(actionId);
    if (!a) return { ok: false, reason: '未知行動' };
    if (!state.regions[regionId]) return { ok: false, reason: '未知區域' };
    if (state.ap < 1) return { ok: false, reason: '行動點不足' };
    const cost = regionActionCost(state, regionId, actionId).funds;
    if (state.funds < cost) return { ok: false, reason: '資金不足' };
    return { ok: true };
  }

  function investRegion(state, regionId, actionId) {
    const check = canInvestRegion(state, regionId, actionId);
    if (!check.ok) return { ok: false, reason: check.reason };
    const a = actionById(actionId);
    const r = state.regions[regionId];
    const cost = regionActionCost(state, regionId, actionId);
    const boost = 1 + aggregateEffects(state).policyBoost;
    state.funds -= cost.funds;
    state.ap -= 1;
    state.stats.regionSpend += cost.funds;
    state.stats.regionActions.push({ region: regionId, id: actionId, year: state.year });
    state.stats.apSpent += 1;
    const e = a.effect;
    if (e.preparedness) r.preparedness += e.preparedness * cost.multiplier * boost;
    if (e.resilience) r.resilience += e.resilience * cost.multiplier * boost;
    if (e.risk) r.risk += e.risk * cost.multiplier * boost;
    if (e.economy) r.economy += e.economy * cost.multiplier * boost;
    if (e.carbon) state.carbon += e.carbon * cost.multiplier * boost;
    if (e.stability) state.stability += e.stability * cost.multiplier * boost;
    clampState(state);
    addLog(state, 'region', `區域投資：${regionById(regionId).name}・${a.name}`,
      `投入 ${cost.funds} 資金，${regionEffectText(a, cost.multiplier, boost)}`);
    return { ok: true, action: a, cost: cost.funds };
  }

  /* ------------------------------ physics ----------------------------- */
  function applyPhysics(state, opts) {
    opts = opts || {};
    const fx = aggregateEffects(state);
    const phaseIdx = phaseIndexForYear(state.year);
    const phasePressure = [0.3, 0.65, 1.0, 1.4][phaseIdx];

    // Carbon: business-as-usual emissions plus all tech / policy reductions.
    const carbonDelta = 2.2 + fx.perTurn.carbon;
    state.carbon += carbonDelta;

    // Global tech adaptation bonuses (applied per region).
    for (const r of Object.values(state.regions)) {
      r.preparedness += fx.perTurn.preparedness;
      r.resilience += fx.perTurn.resilience;
    }

    // Regional risk drift.
    const shock = opts.shock || 0;
    for (const r of Object.values(state.regions)) {
      const base = 1.4 + state.carbon * 0.03 + phasePressure + shock;
      const mitigation =
        r.preparedness * 0.035 +
        r.resilience * 0.012 +
        state.cooperation * 0.008;
      // perTurn.risk 是「每年風險的增減量」（負值代表降低），直接加到風險上。
      // 不能放進 mitigation：base - mitigation 會把負值再減一次，變成風險上升。
      // Deterministic pseudo-noise: stable across reloads, varies by year & region.
      const idx = D.REGIONS.findIndex((x) => x.id === r.id);
      const seeded = Math.sin((state.seed + state.turnIndex * 137 + idx * 53) * 12.9898) * 43758.5453;
      const noise = opts.deterministic ? 0 : (seeded - Math.floor(seeded) - 0.5) * 1.5;
      r.risk += base - mitigation + (fx.perTurn.risk || 0) + noise;
      r.risk = clamp(r.risk, 0, 100);
    }

    // Stability drift (uses post-drift global risk).
    const ind = indicators(state);
    const stabilityDelta =
      0.4 +
      fx.perTurn.stability +
      (ind.resilience - 55) * 0.02 -
      Math.max(0, ind.risk - 42) * 0.06 -
      Math.max(0, ind.carbon - 55) * 0.02 -
      Math.max(0, 55 - state.cooperation) * 0.04;
    state.stability += stabilityDelta;

    // Cooperation per-turn tech/policy gains are income, not weather.
    clampState(state);

    // Keep per-region risk history (one entry per simulated year).
    for (const r of Object.values(state.regions)) {
      r.riskHistory.push(round1(r.risk));
      if (r.riskHistory.length > 14) r.riskHistory.shift();
    }

    return {
      carbonDelta: round1(carbonDelta),
      stabilityDelta: round1(stabilityDelta),
      phaseIndex: phaseIdx
    };
  }

  function clampState(state) {
    state.funds = Math.max(0, Math.round(state.funds));
    state.research = Math.max(0, Math.round(state.research));
    state.cooperation = clamp(Math.round(state.cooperation), 0, 100);
    state.stability = clamp(state.stability, 0, 100);
    state.carbon = clamp(state.carbon, 0, 100);
    for (const r of Object.values(state.regions)) {
      r.risk = clamp(r.risk, 0, 100);
      r.resilience = clamp(r.resilience, 0, 100);
      r.preparedness = clamp(r.preparedness, 0, 100);
      r.economy = clamp(r.economy, 0, 100);
    }
  }

  function incomeFor(state) {
    const fx = aggregateEffects(state);
    const ind = indicators(state);
    const funds =
      30 +
      Math.floor(state.cooperation / 10) +
      Math.floor((state.stability - 50) / 8) +
      fx.perTurn.funds -
      (ind.risk > 65 ? 4 : 0);
    const research = 10 + fx.perTurn.research + Math.floor(state.cooperation / 25);
    const cooperation =
      3 + fx.perTurn.cooperation +
      (state.stability > 75 ? 1 : 0) -
      (ind.risk > 70 ? 2 : 0);
    return {
      funds: Math.max(8, Math.round(funds)),
      research: Math.max(3, Math.round(research)),
      cooperation: Math.round(cooperation)
    };
  }

  function incomeBreakdown(state) {
    const fx = aggregateEffects(state);
    const ind = indicators(state);
    return [
      { label: '基礎年度預算', value: 30 },
      { label: '國際合作', value: Math.floor(state.cooperation / 10) },
      { label: '文明穩定', value: Math.floor((state.stability - 50) / 8) },
      { label: '科技與政策', value: Math.round(fx.perTurn.funds) },
      { label: '氣候損失', value: ind.risk > 65 ? -4 : 0 }
    ].filter((x) => x.value !== 0);
  }

  function snapshot(state) {
    const ind = indicators(state);
    return {
      year: state.year,
      risk: ind.risk,
      resilience: ind.resilience,
      stability: ind.stability,
      carbon: ind.carbon,
      funds: state.funds,
      research: state.research,
      cooperation: state.cooperation,
      regions: Object.fromEntries(Object.entries(state.regions).map(([id, r]) => [id, {
        risk: round1(r.risk), resilience: round1(r.resilience), preparedness: round1(r.preparedness)
      }])),
      techs: state.techs.length,
      event: state.currentEvent ? state.currentEvent.id : null
    };
  }

  function addLog(state, type, title, detail) {
    state.log.unshift({ year: state.year, type, title, detail });
    if (state.log.length > 60) state.log.pop();
  }

  function checkCollapse(state) {
    const ind = indicators(state);
    if (state.stability <= 12) return { collapsed: true, reason: '文明穩定度崩潰' };
    if (ind.risk >= 96) return { collapsed: true, reason: '全球氣候風險失控' };
    const worst = Object.values(state.regions).sort((a, b) => b.risk - a.risk)[0];
    if (worst && worst.risk >= 99) return { collapsed: true, reason: regionById(worst.id).name + '區域系統崩潰' };
    return { collapsed: false };
  }

  /* ------------------------------ events ------------------------------ */
  function eventForYear(year) {
    return D.EVENTS.find((e) => e.year === year) || null;
  }

  function eventDamageReduction(state, hazard) {
    const fx = aggregateEffects(state);
    return clamp((fx.damage.all || 0) + (fx.damage[hazard] || 0), 0, 0.6);
  }

  function optionAvailable(state, event, opt) {
    if (opt.requires && !state.techs.includes(opt.requires)) {
      return { ok: false, reason: '需要科技：' + techById(opt.requires).name };
    }
    if (opt.requiresPolicy && !state.flags[opt.requiresPolicy]) {
      const p = D.POLICIES.find((x) => x.id === opt.requiresPolicy || (x.flags || []).includes(opt.requiresPolicy)) ||
        (opt.requiresPolicy === 'geoDeployed' ? { name: '地球工程部署' } : null);
      return { ok: false, reason: '需要政策：' + (p ? p.name : opt.requiresPolicy) };
    }
    if (opt.cost) {
      if (opt.cost.funds && state.funds < opt.cost.funds) return { ok: false, reason: '資金不足' };
      if (opt.cost.research && state.research < opt.cost.research) return { ok: false, reason: '科研點數不足' };
      if (opt.cost.cooperation && state.cooperation < opt.cost.cooperation) return { ok: false, reason: '國際合作不足' };
    }
    return { ok: true };
  }

  function eventInfo(state, event) {
    const reduction = eventDamageReduction(state, event.hazard);
    const region = event.region !== 'global' ? state.regions[event.region] : null;
    const prep = region ? clamp(region.preparedness / 350, 0, 0.25) : 0.05;
    const coop = clamp(state.cooperation / 800, 0, 0.12);
    const options = event.options.map((opt, i) => {
      const av = optionAvailable(state, event, opt);
      const total = clamp(reduction + prep + coop + (opt.mitigation || 0), 0, 0.92);
      // 預覽＝在複本上真的跑一次同一段結算程式（含選項本身的全球風險、
      // 韌性懲罰與 clamp），才不會和實際結果對不上。
      const sim = clone(state);
      const simBefore = indicators(sim);
      const simRegionBefore = event.region !== 'global' ? sim.regions[event.region].risk : null;
      applyEventOption(sim, event, i, total);
      const projectedRisk = event.region !== 'global'
        ? sim.regions[event.region].risk - simRegionBefore
        : indicators(sim).risk - simBefore.risk;
      return {
        index: i, opt, available: av.ok, reason: av.reason,
        totalMitigation: total, projectedRisk: round1(projectedRisk)
      };
    });
    let suggested = -1;
    let best = -Infinity;
    for (const o of options) {
      if (!o.available) continue;
      let value = (o.opt.mitigation || 0) * 10 + (o.opt.effect ? (o.opt.effect.stability || 0) * 1.4 + (o.opt.effect.resilience || 0) * 1.2 : 0) +
        (o.opt.global ? (o.opt.global.stability || 0) * 1.2 + (o.opt.global.resilienceAll || 0) * 2 : 0);
      const cost = (o.opt.cost && (o.opt.cost.funds || 0)) || 0;
      value -= cost * 0.09;
      if (value > best) { best = value; suggested = o.index; }
    }
    return { event, options, suggested, reduction, prep, coop };
  }

  /* Apply one option's costs and effects to state. `total` is passed in so
     eventInfo() can preview an option through exactly the same code path. */
  function applyEventOption(state, event, optionIndex, total) {
    const opt = event.options[optionIndex];
    const before = indicators(state);
    const beforeRegion = event.region !== 'global' ? { ...state.regions[event.region] } : null;

    // Pay costs.
    if (opt.cost) {
      state.funds -= opt.cost.funds || 0;
      state.research -= opt.cost.research || 0;
      state.cooperation -= opt.cost.cooperation || 0;
    }

    const base = event.base;
    if (event.region !== 'global') {
      const r = state.regions[event.region];
      r.risk += base.risk * (1 - total);
      r.resilience += base.resilience * (1 - total);
      r.economy += base.economy * (1 - total);
      state.stability += base.stability * (1 - total);
      state.carbon += base.carbon * (1 - total);
    } else {
      const gRisk = base.risk * (1 - total);
      for (const r of Object.values(state.regions)) r.risk += gRisk * 0.45;
      state.stability += base.stability * (1 - total);
      state.carbon += base.carbon * (1 - total);
      for (const r of Object.values(state.regions)) r.resilience += base.resilience * (1 - total) * 0.3;
    }

    // Option-specific effects.
    if (opt.effect) {
      const e = opt.effect;
      if (event.region !== 'global') {
        const r = state.regions[event.region];
        if (e.risk) r.risk += e.risk;
        if (e.resilience) r.resilience += e.resilience;
        if (e.preparedness) r.preparedness += e.preparedness;
        if (e.economy) r.economy += e.economy;
      } else {
        if (e.risk) for (const r of Object.values(state.regions)) r.risk += e.risk * 0.5;
        if (e.resilience) for (const r of Object.values(state.regions)) r.resilience += e.resilience * 0.5;
        if (e.preparedness) for (const r of Object.values(state.regions)) r.preparedness += e.preparedness * 0.5;
      }
      if (e.stability) state.stability += e.stability;
      if (e.carbon) state.carbon += e.carbon;
    }
    if (opt.global) {
      const g = opt.global;
      if (g.risk) for (const r of Object.values(state.regions)) r.risk += g.risk * 0.45;
      if (g.riskAll) for (const r of Object.values(state.regions)) r.risk += g.riskAll;
      if (g.preparednessAll) for (const r of Object.values(state.regions)) r.preparedness += g.preparednessAll;
      if (g.resilienceAll) for (const r of Object.values(state.regions)) r.resilience += g.resilienceAll;
      // 全球事件的 resilience 是直接加在各區域的韌性上（指標是六區平均）。
      // 以前只處理 resilienceAll，像地球工程的 −4 就被 silently 丟掉了。
      if (g.resilience) for (const r of Object.values(state.regions)) r.resilience += g.resilience;
      if (g.stability) state.stability += g.stability;
      if (g.carbon) state.carbon += g.carbon;
      if (g.cooperation) state.cooperation += g.cooperation;
      if (g.funds) state.funds += g.funds;
    }
    if (opt.penalty) {
      const p = opt.penalty;
      if (event.region !== 'global') {
        const r = state.regions[event.region];
        if (p.risk) r.risk += p.risk;
        if (p.resilience) r.resilience += p.resilience;
      } else {
        if (p.risk) for (const r of Object.values(state.regions)) r.risk += p.risk * 0.5;
      }
      if (p.stability) state.stability += p.stability;
      if (p.carbon) state.carbon += p.carbon;
      if (p.cooperation) state.cooperation += p.cooperation;
    }
    if (event.id === 'geoengineering' && optionIndex === 0) {
      state.flags.geoDeployed = true;
    }
    clampState(state);
    const after = indicators(state);
    return { opt, before, beforeRegion, after };
  }

  function resolveEvent(state, event, optionIndex) {
    const info = eventInfo(state, event);
    const entry = info.options[optionIndex];
    if (!entry) return { ok: false, reason: '無效選項' };
    if (!entry.available) return { ok: false, reason: entry.reason };
    const step = applyEventOption(state, event, optionIndex, entry.totalMitigation);
    const { opt, before, beforeRegion, after } = step;
    const result = {
      ok: true,
      event,
      option: opt,
      outcome: opt.outcome,
      before,
      after,
      globalDelta: {
        risk: round1(after.risk - before.risk),
        stability: round1(after.stability - before.stability),
        carbon: round1(after.carbon - before.carbon),
        resilience: round1(after.resilience - before.resilience)
      },
      regionDelta: beforeRegion ? {
        risk: round1(state.regions[event.region].risk - beforeRegion.risk),
        resilience: round1(state.regions[event.region].resilience - beforeRegion.resilience),
        preparedness: round1(state.regions[event.region].preparedness - beforeRegion.preparedness),
        economy: round1(state.regions[event.region].economy - beforeRegion.economy)
      } : null
    };
    state.stats.events.push({
      id: event.id, choice: optionIndex, label: opt.label, year: event.year,
      riskDelta: result.globalDelta.risk, stabilityDelta: result.globalDelta.stability
    });
    state.lastEventRegion = event.region;
    state.currentEvent = null;
    addLog(state, 'event', `${event.title} — ${opt.label}`, opt.outcome);
    return result;
  }

  /* ------------------------------ turn ------------------------------- */
  function endYear(state) {
    if (state.gameOver) return { ok: false, reason: '遊戲已結束' };
    if (state.currentEvent) return { ok: false, reason: '請先處理當前事件' };
    const yearBefore = state.year;
    const before = indicators(state);
    const phaseIdx = phaseIndexForYear(yearBefore);
    const unusedAp = Math.max(0, state.ap || 0);
    const apGrant = unusedAp * 4;
    if (apGrant > 0) {
      state.funds += apGrant;
      addLog(state, 'year', `未用行動點轉換`, `${unusedAp} 點 → 資金 +${apGrant}`);
    }

    // The year's climate outcomes resolve.
    const physics = applyPhysics(state, { deterministic: false });
    const collapse = checkCollapse(state);

    // A collapsed system ends the run immediately, before the next budget year.
    if (collapse.collapsed) {
      state.gameOver = true;
      state.collapse = true;
      state.history.push(snapshot(state));
      state.ending = computeEnding(state);
      return {
        ok: true, finished: true, yearBefore, yearAfter: state.year,
        before, after: indicators(state), physics, collapse, ending: state.ending,
        unusedAp, apGrant
      };
    }

    state.turnIndex += 1;
    const finished = state.turnIndex >= 10;

    if (!finished) {
      state.year += 1;
      const inc = incomeFor(state);
      state.funds += inc.funds;
      state.research += inc.research;
      state.cooperation += inc.cooperation;
      state.stats.lastIncome = inc;
      state.ap = state.apMax;
      clampState(state);
      const snap = snapshot(state);
      snap.year = yearBefore;
      state.history.push(snap);
      const nextEvent = eventForYear(state.year);
      state.currentEvent = nextEvent ? nextEvent.id : null;
      addLog(state, 'year', `${state.year} 年度開始`, `資金 +${inc.funds}・科研 +${inc.research}・合作 +${inc.cooperation}`);
      return {
        ok: true, finished: false, yearBefore, yearAfter: state.year,
        before, after: indicators(state), physics, collapse, income: inc,
        nextEvent, historySnapshot: snap, unusedAp, apGrant
      };
    } else {
      state.year = 2035;
      const snap = snapshot(state);
      snap.year = 2035;
      state.history.push(snap);
      state.gameOver = true;
      state.collapse = collapse.collapsed;
      state.ending = computeEnding(state);
      return {
        ok: true, finished: true, yearBefore, yearAfter: 2035,
        before, after: indicators(state), physics, collapse, ending: state.ending,
        unusedAp, apGrant
      };
    }
  }

  /* --------------------------- projections --------------------------- */
  function projectRisk(state, years, mode) {
    const sim = clone(state);
    sim.rngNoise = null;
    const out = [indicators(sim).risk];
    const extraAdapt = mode === 'action' ? 0.9 : 0;
    const extraCarbon = mode === 'action' ? -3.5 : 0;
    for (let i = 0; i < years; i++) {
      // Expected event pressure, not random disasters.
      const phase = phaseIndexForYear(sim.year);
      const expected = [0.4, 0.7, 1.0, 1.3][phase];
      if (mode === 'action') {
        sim.carbon += extraCarbon;
        for (const r of Object.values(sim.regions)) r.resilience += extraAdapt;
      }
      applyPhysics(sim, { deterministic: true, shock: expected });
      out.push(indicators(sim).risk);
      sim.year += 1;
    }
    return out;
  }

  function forecastBand(state) {
    const fx = aggregateEffects(state);
    const conf = clamp(fx.forecast / 4, 0, 1);
    return {
      start: 6 - conf * 3.5,
      growth: 1.6 - conf * 1.1,
      confidence: conf,
      label: conf > 0.7 ? '高' : conf > 0.35 ? '中' : '低'
    };
  }

  /* ---------------------------- AI advisor --------------------------- */
  function advisor(state, kind, regionId) {
    const ind = indicators(state);
    const worst = Object.values(state.regions).sort((a, b) => b.risk - a.risk);
    const fx = aggregateEffects(state);
    const confidence = fx.forecast >= 3 ? '高' : fx.forecast >= 1 ? '中' : '低';
    const forecast = projectRisk(state, 5, 'current');
    const actionForecast = projectRisk(state, 5, 'action');

    if (kind === 'danger') {
      const a = regionById(worst[0].id), b = regionById(worst[1].id);
      return {
        title: '高風險區域掃描',
        body: `目前最危險的是${a.name}（風險 ${Math.round(worst[0].risk)}）與${b.name}（風險 ${Math.round(worst[1].risk)}）。${a.name}的防災能力為 ${Math.round(worst[0].preparedness)}，人口暴露程度 ${worst[0].exposure}；一旦發生事件，緩衝空間有限。`,
        bullets: [
          `${a.name}：風險 ${Math.round(worst[0].risk)} / 防災 ${Math.round(worst[0].preparedness)} / 韌性 ${Math.round(worst[0].resilience)}`,
          `${b.name}：風險 ${Math.round(worst[1].risk)} / 防災 ${Math.round(worst[1].preparedness)} / 韌性 ${Math.round(worst[1].resilience)}`,
          `建議優先投入防災基建或生態復育，避免下一次事件直接擊穿緩衝。`
        ],
        confidence, tone: 'danger'
      };
    }
    if (kind === 'tech') {
      const available = techsAvailable(state).filter((t) => t.available && t.affordable);
      let pick = available[0];
      if (available.length) {
        if (!state.techs.some((t) => t.cat === 'forecast')) {
          pick = available.find((t) => t.tech.id === 'satellite') || pick;
        } else if (ind.carbon > 65) {
          pick = available.find((t) => t.tech.cat === 'energy') || pick;
        } else if (worst[0].risk > 60) {
          pick = available.find((t) => t.tech.cat === 'defense') || pick;
        }
      }
      if (!pick) {
        const locked = techsAvailable(state).filter((t) => !t.owned).slice(0, 2);
        return {
          title: '研發路徑建議',
          body: `目前沒有同時符合前置條件與預算的科技。下一個關鍵節點是${locked.map((x) => x.tech.name).join('或')}，建議先累積科研點數或解鎖前置技術。`,
          bullets: ['科研點數每年約 +8～+10，資金則受穩定度影響。', '優先投資能降低事件損害的技術，比事後救援更便宜。'],
          confidence, tone: 'info'
        };
      }
      const t = pick.tech;
      return {
        title: '優先研發建議',
        body: `建議優先研發「${t.name}」。${t.desc} 預期效果：${t.effectText}。目前資金 ${state.funds}、科研 ${state.research}，完成後仍有 ${state.funds - t.cost.funds} 資金可運用。`,
        bullets: [
          `成本：${t.cost.funds} 資金 / ${t.cost.research} 科研`,
          `類別：${D.TECH_CATS.find((c) => c.id === t.cat).name}`,
          `研發後每年可多累積的效益會隨時間複利。`
        ],
        confidence, tone: 'info', techId: t.id
      };
    }
    if (kind === 'future') {
      const decline = Math.round((forecast[forecast.length - 1] - forecast[0]) * 10) / 10;
      return {
        title: '五年情境推演',
        body: `在目前政策與技術條件下，全球氣候風險可能在 ${forecast[0]} → ${forecast[forecast.length - 1]} 之間變動（模型推演，非真實預測）。若不採取額外行動，風險將上升約 ${decline > 0 ? decline : 0} 點；若加速減碳與調適，可能壓低至 ${actionForecast[actionForecast.length - 1]}。`,
        bullets: [
          `目前軌跡：${forecast.map((x) => Math.round(x)).join(' → ')}`,
          `積極情境：${actionForecast.map((x) => Math.round(x)).join(' → ')}`,
          `不確定性：${confidence}（${fx.forecast >= 3 ? '模型與衛星資料完整' : '缺乏足夠預測技術'}）`
        ],
        confidence, tone: 'info'
      };
    }
    if (kind === 'region' && regionId) {
      const r = state.regions[regionId];
      const def = regionById(regionId);
      const drivers = [];
      if (state.carbon > 60) drivers.push('全球碳排壓力偏高，持續推升區域基線風險');
      if (r.preparedness < 45) drivers.push('防災能力不足，事件發生時缺乏緩衝');
      if (r.resilience < 50) drivers.push('生態與社會韌性偏低，恢復速度較慢');
      if (r.exposure > 75) drivers.push('人口暴露程度高，同樣的氣候衝擊會造成更大損失');
      if (!drivers.length) drivers.push('目前風險主要由全球氣候慣性與累積排放驅動');
      return {
        title: `${def.name}風險診斷`,
        body: `${def.name}目前氣候風險 ${Math.round(r.risk)}，防災能力 ${Math.round(r.preparedness)}，環境韌性 ${Math.round(r.resilience)}。${drivers[0]}。`,
        bullets: [
          ...drivers.slice(0, 3),
          `建議：${r.preparedness < 50 ? '優先補強防災基建' : r.resilience < 55 ? '投資生態復育與社會韌性' : '維持監測，將資源留給更高風險區域'}。`
        ],
        confidence, tone: r.risk > 60 ? 'danger' : 'info'
      };
    }
    return {
      title: '全球態勢摘要',
      body: `目前全球氣候風險 ${ind.risk}，環境韌性 ${ind.resilience}，文明穩定度 ${ind.stability}，碳排壓力 ${ind.carbon}。最需要關注的是${regionById(worst[0].id).name}。`,
      bullets: [
        `剩餘行動點 ${state.ap}／${state.apMax}`,
        `資金 ${state.funds}・科研 ${state.research}・合作 ${state.cooperation}`,
        `未來五年風險推演：${forecast.map((x) => Math.round(x)).join(' → ')}`
      ],
      confidence, tone: 'info'
    };
  }

  /* ----------------------------- scoring ----------------------------- */
  function scoreState(state) {
    const ind = indicators(state);
    const climate = clamp(100 - ind.risk * 1.2, 0, 100);
    const resilience = clamp(ind.resilience, 0, 100);
    const stability = clamp(ind.stability, 0, 100);
    const carbon = clamp(100 - ind.carbon, 0, 100);
    const penalty = Object.values(state.regions).reduce((s, r) => s + Math.max(0, r.risk - 70) * 0.35, 0);
    const score = climate * 0.36 + resilience * 0.22 + stability * 0.24 + carbon * 0.18 - penalty;
    return {
      score: round1(clamp(score, 0, 100)),
      parts: { climate: round1(climate), resilience, stability, carbon, penalty: round1(penalty) },
      indicators: ind
    };
  }

  function gradeFor(state, score) {
    const ind = indicators(state);
    if (state.collapse) return D.ENDINGS[4];
    if (ind.stability < 30 || ind.risk >= 90 || score < 40) return D.ENDINGS[4];
    if (score >= 69 && ind.risk <= 46 && ind.stability >= 70 && ind.carbon <= 45) return D.ENDINGS[0];
    if (score >= 65 && ind.risk <= 52 && ind.stability >= 60) return D.ENDINGS[1];
    if (score >= 52 && ind.risk <= 70 && ind.stability >= 45) return D.ENDINGS[2];
    return D.ENDINGS[3];
  }

  function computeEnding(state) {
    const sc = scoreState(state);
    const ending = gradeFor(state, sc.score);
    return {
      ...ending,
      score: sc.score,
      parts: sc.parts,
      indicators: sc.indicators,
      year: state.year,
      collapse: state.collapse
    };
  }

  /* -------------------------- counterfactuals ------------------------ */
  function simulateAlternative(techIds, shock, years) {
    const sim = newGame(424242);
    sim.techs = techIds.slice();
    sim.rngNoise = null;
    // Simulate without event system, using an average shock instead.
    for (let i = 0; i < (years || 10); i++) {
      // Cover the cost of the strategy in a stylized way: it uses public money.
      applyPhysics(sim, { deterministic: true, shock: shock });
      sim.year += 1;
    }
    clampState(sim);
    const sc = scoreState(sim);
    return {
      score: sc.score,
      risk: indicators(sim).risk,
      resilience: indicators(sim).resilience,
      stability: indicators(sim).stability,
      carbon: indicators(sim).carbon,
      parts: sc.parts
    };
  }

  function counterfactuals(state) {
    const actualScore = scoreState(state);
    const actual = {
      score: actualScore.score,
      risk: actualScore.indicators.risk,
      resilience: actualScore.indicators.resilience,
      stability: actualScore.indicators.stability,
      carbon: actualScore.indicators.carbon
    };
    const none = simulateAlternative([], 2.4);
    const warning = simulateAlternative(['satellite', 'ai-model', 'early-warning'], 0.9);
    const energy = simulateAlternative(['solar', 'wind', 'smart-grid', 'storage'], 2.4);
    const restore = simulateAlternative(['forest', 'ocean', 'soil-carbon', 'eco-restore'], 2.0);
    return { actual, none, warning, energy, restore };
  }

  function report(state) {
    const history = state.history.slice();
    const finalSnap = snapshot(state);
    if (!history.length || history[history.length - 1].year !== finalSnap.year) history.push(finalSnap);
    let worst = history[0];
    for (const h of history) if (h.risk > worst.risk) worst = h;
    const regionImpact = D.REGIONS.map((r) => {
      const start = r.risk;
      const end = state.regions[r.id].risk;
      return { id: r.id, name: r.name, start, end, delta: round1(end - start) };
    }).sort((a, b) => b.delta - a.delta);
    const techCount = {};
    for (const p of state.stats.techPurchases) {
      techCount[techById(p.id).cat] = (techCount[techById(p.id).cat] || 0) + 1;
    }
    let topCat = null, topN = 0;
    for (const k in techCount) if (techCount[k] > topN) { topN = techCount[k]; topCat = k; }
    const catName = topCat ? D.TECH_CATS.find((c) => c.id === topCat).name : '尚未投入';
    // 「緩解」看的是玩家實際選了什麼，不是風險剛好只漲一點就當作有功。
    // 有緩解效果 = 選項的 mitigation > 0，或選項本身帶有降低風險的 effect／global 效果。
    const mitigated = state.stats.events.filter((e) => {
      const ev = D.EVENTS.find((x) => x.id === e.id);
      const opt = ev && ev.options[e.choice];
      if (!opt) return false;
      const viaMitigation = (opt.mitigation || 0) > 0;
      const viaEffect = !!(opt.effect && (opt.effect.risk || 0) < 0);
      const viaGlobal = !!(opt.global && ((opt.global.risk || 0) < 0 || (opt.global.riskAll || 0) < 0));
      return viaMitigation || viaEffect || viaGlobal;
    }).length;
    return {
      history,
      worst,
      regionImpact,
      topCat: catName,
      techCount,
      eventCount: state.stats.events.length,
      mitigated,
      counterfactuals: counterfactuals(state),
      score: scoreState(state),
      ending: state.ending || computeEnding(state)
    };
  }

  root.Engine = {
    newGame, clone, indicators, phaseIndexForYear, phaseForYear,
    aggregateEffects, techsAvailable, canResearch, research,
    canEnactPolicy, enactPolicy, policyCount, policyById,
    regionActionCost, regionEffectText, canInvestRegion, investRegion, actionById,
    applyPhysics, incomeFor, incomeBreakdown, snapshot, addLog,
    eventForYear, eventInfo, resolveEvent, eventDamageReduction, optionAvailable,
    endYear, checkCollapse, projectRisk, forecastBand,
    advisor, scoreState, computeEnding, counterfactuals, simulateAlternative, report,
    clampState, techById, regionById
  };
})(typeof window !== 'undefined' ? window : globalThis);
