/* =========================================================================
   CLIMATE INC. — GAME DATA
   All numbers are fictional game-balance values, not real climate forecasts.
   ========================================================================= */
(function (root) {
  'use strict';

  const REGIONS = [
    {
      id: 'asia', name: '亞洲', en: 'ASIA', code: 'AS',
      risk: 46, exposure: 85, economy: 72, preparedness: 42, resilience: 58,
      population: '4.7B', share: 0.28,
      accent: '#ff9f68',
      label: { x: 752, y: 188 }, hotspot: { x: 726, y: 196 },
      blurb: '人口最密集，熱浪、洪水與糧食壓力相互疊加。',
      hazards: ['熱浪', '洪水', '糧食']
    },
    {
      id: 'europe', name: '歐洲', en: 'EUROPE', code: 'EU',
      risk: 38, exposure: 62, economy: 88, preparedness: 68, resilience: 66,
      population: '0.75B', share: 0.16,
      accent: '#7fd4ff',
      label: { x: 540, y: 112 }, hotspot: { x: 532, y: 126 },
      blurb: '基礎設施成熟，但乾旱與電網壓力正在侵蝕緩衝能力。',
      hazards: ['乾旱', '熱浪', '電網']
    },
    {
      id: 'africa', name: '非洲', en: 'AFRICA', code: 'AF',
      risk: 52, exposure: 78, economy: 38, preparedness: 30, resilience: 44,
      population: '1.4B', share: 0.14,
      accent: '#ffc857',
      label: { x: 552, y: 262 }, hotspot: { x: 566, y: 246 },
      blurb: '水資源與糧食系統最脆弱，調適資金缺口最大。',
      hazards: ['乾旱', '水資源', '糧食']
    },
    {
      id: 'namerica', name: '北美洲', en: 'NORTH AMERICA', code: 'NA',
      risk: 41, exposure: 60, economy: 92, preparedness: 62, resilience: 61,
      population: '0.6B', share: 0.15,
      accent: '#9aa7ff',
      label: { x: 208, y: 128 }, hotspot: { x: 198, y: 146 },
      blurb: '野火季延長、西部水資源緊張，保險體系承受壓力。',
      hazards: ['野火', '熱浪', '乾旱']
    },
    {
      id: 'samerica', name: '南美洲', en: 'SOUTH AMERICA', code: 'SA',
      risk: 44, exposure: 55, economy: 52, preparedness: 40, resilience: 72,
      population: '0.45B', share: 0.09,
      accent: '#5ee6a8',
      label: { x: 326, y: 306 }, hotspot: { x: 336, y: 286 },
      blurb: '亞馬遜是地球的碳匯，也是整個區域的氣候引擎。',
      hazards: ['雨林退化', '乾旱', '洪水']
    },
    {
      id: 'oceania', name: '大洋洲', en: 'OCEANIA', code: 'OC',
      risk: 35, exposure: 38, economy: 80, preparedness: 58, resilience: 63,
      population: '0.045B', share: 0.03,
      accent: '#b28dff',
      label: { x: 858, y: 342 }, hotspot: { x: 846, y: 330 },
      blurb: '沿海聚落面對海平面上升與風暴潮的第一排。',
      hazards: ['海岸洪水', '高溫', '乾旱']
    }
  ];

  const TECH_CATS = [
    { id: 'forecast', name: '氣候預測', en: 'FORECAST', glyph: '◎', color: '#7fd4ff', desc: '看得更遠，才能更早行動。' },
    { id: 'restore', name: '環境修復', en: 'RESTORATION', glyph: '❖', color: '#5ee6a8', desc: '修復地球本身的緩衝能力。' },
    { id: 'energy', name: '能源革命', en: 'ENERGY', glyph: '↯', color: '#ffc857', desc: '切斷碳排壓力的來源。' },
    { id: 'defense', name: '災害防禦', en: 'DEFENSE', glyph: '⬢', color: '#ff9f68', desc: '在衝擊抵達之前做好準備。' }
  ];

  const TECHS = [
    {
      id: 'satellite', cat: 'forecast', pos: [0, 0], name: '衛星氣候監測', en: 'ORBITAL CLIMATE ARRAY',
      cost: { funds: 15, research: 10 }, requires: [],
      effectText: '事件損害 −8%・預測精度提升',
      desc: '部署新一代地球觀測衛星，即時追蹤海溫、雲層與地表熱異常。',
      effects: { damage: { all: 0.08 }, forecast: 1 }
    },
    {
      id: 'ai-model', cat: 'forecast', pos: [0, 1], name: 'AI 氣候模型', en: 'NEURAL CLIMATE MODEL',
      cost: { funds: 25, research: 18 }, requires: ['satellite'],
      effectText: '事件損害 −5%・每年科研 +1・解鎖情境比較',
      desc: '以歷史觀測與物理約束訓練的神經網絡，能比傳統模型更早捕捉異常。',
      effects: { damage: { all: 0.05 }, perTurn: { research: 1 }, forecast: 1, unlock: 'scenario' }
    },
    {
      id: 'early-warning', cat: 'forecast', pos: [0, 2], name: '極端氣候早期預警', en: 'EARLY WARNING GRID',
      cost: { funds: 30, research: 22 }, requires: ['satellite'],
      effectText: '事件損害 −15%・每年風險 −0.1',
      desc: '把預測轉譯成社區看得懂的行動指令：撤離、停工、供水與醫療調度。',
      effects: { damage: { all: 0.15 }, perTurn: { risk: -0.1 }, forecast: 1 }
    },
    {
      id: 'digital-twin', cat: 'forecast', pos: [0, 3], name: '全球氣候數位孿生', en: 'PLANETARY DIGITAL TWIN',
      cost: { funds: 40, research: 30 }, requires: ['ai-model'],
      effectText: '政策效果 +15%・每年科研 +1',
      desc: '在虛擬地球上預演每一項政策，讓決策者看見代價與副作用。',
      effects: { policyBoost: 0.15, perTurn: { research: 1 }, forecast: 1, unlock: 'scenario' }
    },
    {
      id: 'forest', cat: 'restore', pos: [1, 0], name: '森林復育', en: 'FOREST REGENERATION',
      cost: { funds: 20, research: 12 }, requires: [],
      effectText: '每年全球韌性 +0.8・碳排 −0.5',
      desc: '從退化林地開始，重建土壤、水源與生物多樣性。',
      effects: { perTurn: { resilience: 0.8, carbon: -0.5 } }
    },
    {
      id: 'ocean', cat: 'restore', pos: [1, 1], name: '海洋生態保護', en: 'OCEAN SANCTUARY',
      cost: { funds: 25, research: 15 }, requires: [],
      effectText: '每年全球韌性 +0.6・穩定 +0.4',
      desc: '設立海洋保護區，恢復漁業資源與沿海防護。',
      effects: { perTurn: { resilience: 0.6, stability: 0.4 } }
    },
    {
      id: 'soil-carbon', cat: 'restore', pos: [1, 2], name: '土壤碳封存', en: 'SOIL CARBON SINK',
      cost: { funds: 30, research: 20 }, requires: ['forest'],
      effectText: '每年碳排 −1.2・韌性 +0.3',
      desc: '把碳鎖回農田與草原，同時改善土壤保水能力。',
      effects: { perTurn: { carbon: -1.2, resilience: 0.3 } }
    },
    {
      id: 'eco-restore', cat: 'restore', pos: [1, 3], name: '大規模生態復原', en: 'BIOSPHERE RESTORATION',
      cost: { funds: 45, research: 32 }, requires: ['forest', 'ocean'],
      effectText: '每年韌性 +1.2・風險 −0.4',
      desc: '跨流域、跨國界的生態走廊，讓自然重新成為基礎設施。',
      effects: { perTurn: { resilience: 1.2, risk: -0.4 } }
    },
    {
      id: 'solar', cat: 'energy', pos: [2, 0], name: '太陽能普及', en: 'SOLAR UBIQUITY',
      cost: { funds: 20, research: 12 }, requires: [],
      effectText: '每年碳排 −1.8・資金 +2',
      desc: '分散式太陽能與社區電網，讓清潔電力成為最便宜的選項。',
      effects: { perTurn: { carbon: -1.8, funds: 2 } }
    },
    {
      id: 'wind', cat: 'energy', pos: [2, 1], name: '風力發電', en: 'WIND CORRIDORS',
      cost: { funds: 20, research: 12 }, requires: [],
      effectText: '每年碳排 −1.6',
      desc: '離岸風場與陸域風廊，補上夜間與冬季的電力缺口。',
      effects: { perTurn: { carbon: -1.6 } }
    },
    {
      id: 'smart-grid', cat: 'energy', pos: [2, 2], name: '智慧電網', en: 'ADAPTIVE GRID',
      cost: { funds: 30, research: 20 }, requires: ['solar', 'wind'],
      effectText: '每年碳排 −1.0・穩定 +0.4・資金 +2',
      desc: '用 AI 調度再生能源，降低尖峰負載與停電風險。',
      effects: { perTurn: { carbon: -1.0, stability: 0.4, funds: 2 } }
    },
    {
      id: 'storage', cat: 'energy', pos: [2, 3], name: '儲能技術突破', en: 'GRID-SCALE STORAGE',
      cost: { funds: 40, research: 28 }, requires: ['smart-grid'],
      effectText: '每年碳排 −2.0・風險 −0.2',
      desc: '長時儲能讓再生能源跨越日夜與季節，真正取代化石基載。',
      effects: { perTurn: { carbon: -2.0, risk: -0.2 } }
    },
    {
      id: 'flood', cat: 'defense', pos: [3, 0], name: '智慧防洪系統', en: 'SMART FLOODWORKS',
      cost: { funds: 20, research: 12 }, requires: [],
      effectText: '洪水損害 −35%・每年防災 +0.5',
      desc: '感測器、滯洪空間與可調式堤防組成的城市防洪網。',
      effects: { damage: { flood: 0.35 }, perTurn: { preparedness: 0.5 } }
    },
    {
      id: 'cooling', cat: 'defense', pos: [3, 1], name: '城市降溫系統', en: 'URBAN COOLING',
      cost: { funds: 20, research: 12 }, requires: [],
      effectText: '熱浪損害 −35%・每年防災 +0.5',
      desc: '冷卻廊道、反射屋頂與公共避暑空間，對抗都市熱島。',
      effects: { damage: { heat: 0.35 }, perTurn: { preparedness: 0.5 } }
    },
    {
      id: 'water', cat: 'defense', pos: [3, 2], name: '水資源循環', en: 'CLOSED-LOOP WATER',
      cost: { funds: 25, research: 15 }, requires: [],
      effectText: '乾旱損害 −35%・每年韌性 +0.4',
      desc: '再生水、雨水收集與智慧漏損管理，讓每一滴水被重複使用。',
      effects: { damage: { drought: 0.35 }, perTurn: { resilience: 0.4 } }
    },
    {
      id: 'global-network', cat: 'defense', pos: [3, 3], name: '全球防災網絡', en: 'GLOBAL RESILIENCE NET',
      cost: { funds: 40, research: 25 }, requires: ['flood', 'cooling'],
      effectText: '合作 +2/年・跨區損害 −10%・穩定 +0.5',
      desc: '跨區域的救援、糧食與醫療調度系統，讓災難不再孤立。',
      effects: { damage: { all: 0.1 }, perTurn: { cooperation: 2, stability: 0.5 } }
    }
  ];

  const POLICIES = [
    {
      id: 'carbon-tax', name: '碳定價機制', en: 'CARBON PRICING', glyph: '⌬',
      cost: { funds: 25, cooperation: 5 }, ap: 1,
      desc: '對高碳產業課徵碳費，把外部成本寫進每一次交易。',
      instant: { stability: -2, carbon: -3 },
      perTurn: { carbon: -2.2, funds: 3, stability: -0.2 },
      effectText: '立即碳排 −3、穩定 −2；每年碳排 −2.2、資金 +3、穩定 −0.2'
    },
    {
      id: 'green-stimulus', name: '綠色振興方案', en: 'GREEN STIMULUS', glyph: '◈',
      cost: { funds: 35 }, ap: 1,
      desc: '大規模公共投資，創造就業並加速低碳轉型。',
      instant: { stability: 5 },
      perTurn: { stability: 0.3, funds: 1 },
      effectText: '立即穩定 +5；每年穩定 +0.3、資金 +1'
    },
    {
      id: 'summit', name: '國際合作峰會', en: 'COOPERATION SUMMIT', glyph: '⌘',
      cost: { funds: 15 }, ap: 1, repeatable: true, max: 3,
      desc: '把各國拉回談判桌，協調減碳目標與災害互助。',
      instant: { cooperation: 12 },
      effectText: '立即合作 +12（每次遞減）'
    },
    {
      id: 'adaptation-fund', name: '全球調適基金', en: 'ADAPTATION FUND', glyph: '⬡',
      cost: { funds: 30, cooperation: 10 }, ap: 1,
      desc: '優先支援高風險地區的防災、供水與糧食系統。',
      instant: { preparednessAll: 5, resilienceAll: 2 },
      effectText: '所有區域防災 +5・韌性 +2'
    },
    {
      id: 'food-reserve', name: '全球糧食儲備', en: 'FOOD RESERVE', glyph: '▤',
      cost: { funds: 20 }, ap: 1,
      desc: '建立跨區域糧食緩衝，抑制價格震盪與恐慌。',
      instant: { stability: 3 },
      perTurn: { stability: 0.2, resilience: 0.2 },
      flags: ['foodReserve'],
      effectText: '立即穩定 +3；每年穩定 +0.2、韌性 +0.2'
    },
    {
      id: 'refugee-program', name: '氣候移民安置計畫', en: 'CLIMATE RELOCATION', glyph: '⇄',
      cost: { funds: 25, cooperation: 8 }, ap: 1,
      desc: '為被迫遷移的社區提供住房、工作與法律保障。',
      instant: { stability: 4 },
      perTurn: { stability: 0.35, cooperation: 0.5 },
      effectText: '立即穩定 +4；每年穩定 +0.35、合作 +0.5'
    }
  ];

  const REGION_ACTIONS = [
    {
      id: 'infrastructure', name: '防災基礎建設', en: 'RESILIENT INFRA', glyph: '▣',
      cost: { funds: 20 }, ap: 1,
      effect: { preparedness: 8, risk: -4, stability: 0.5, economy: 1 },
      effectText: '防災 +8・風險 −4'
    },
    {
      id: 'restoration', name: '生態復育工程', en: 'ECOSYSTEM REPAIR', glyph: '❖',
      cost: { funds: 18 }, ap: 1,
      effect: { resilience: 6, risk: -2, carbon: -0.8, economy: 1 },
      effectText: '韌性 +6・風險 −2・碳排 −0.8'
    },
    {
      id: 'social', name: '社會韌性計畫', en: 'SOCIAL RESILIENCE', glyph: '◉',
      cost: { funds: 15 }, ap: 1,
      effect: { resilience: 3, stability: 1.5, economy: 2 },
      effectText: '韌性 +3・穩定 +1.5・經濟 +2'
    }
  ];

  const PHASES = [
    { name: '危機萌芽', en: 'EMERGENCE', range: '2026–2027', desc: '異常開始出現，世界仍有時間準備。', color: '#5ee6a8' },
    { name: '危機擴散', en: 'ESCALATION', range: '2028–2029', desc: '多區域同時受壓，資源開始不夠用。', color: '#ffc857' },
    { name: '全球衝擊', en: 'COLLISION', range: '2030–2032', desc: '經濟、糧食與氣候風險開始連鎖。', color: '#ff9f68' },
    { name: '人類的抉擇', en: 'THE CHOICE', range: '2033–2035', desc: '十年累積的選擇，決定了最終的未來。', color: '#ff4d5e' }
  ];

  const ENDINGS = [
    {
      grade: 'S', title: '地球重生', en: 'PLANET REBORN', color: '#5ee6a8',
      desc: '全球氣候風險被壓回安全範圍，生態系統重新展現韌性。人類證明了自己不只是危機的製造者，也是修復者。'
    },
    {
      grade: 'A', title: '成功轉型', en: 'THE TRANSITION', color: '#7fd4ff',
      desc: '低碳文明已經站穩腳步，但部分地區仍在為過去的排放付出代價。這是一場勝利，也是一份未完成的功課。'
    },
    {
      grade: 'B', title: '勉強生存', en: 'FRAGILE SURVIVAL', color: '#ffc857',
      desc: '人類文明維持運作，但氣候風險仍高於安全線。每一次極端事件，都可能把系統推向臨界點。'
    },
    {
      grade: 'C', title: '文明衰退', en: 'THE LONG DECLINE', color: '#ff9f68',
      desc: '氣候災害造成重大的社會與經濟衝擊。城市仍在運作，但信任、制度與生活品質已明顯倒退。'
    },
    {
      grade: 'F', title: '最後防線失守', en: 'SYSTEM FAILURE', color: '#ff4d5e',
      desc: '全球系統失去穩定。你未能在十年內完成管理任務。歷史將記住這個年份——不是因為一場災難，而是因為一連串錯過的選擇。'
    }
  ];

  /* ----------------------------- EVENTS ----------------------------- */
  const EVENTS = [
    {
      id: 'heat-asia', year: 2026, code: 'EVT-001', region: 'asia', hazard: 'heat', severity: '高風險',
      title: '亞洲極端高溫警報', date: '2026.06',
      desc: '南亞與東亞多個城市連續十二天突破 45°C。電網負載創下歷史新高，醫院湧入熱衰竭病患，部分地區夜間溫度仍居高不下。',
      impacts: ['農業產量下降', '電力需求暴增', '戶外勞動被迫停擺'],
      ai: '衛星資料顯示熱穹頂將停留 6–8 天。若無降溫與預警措施，區域風險可能在兩年內再上升 4–7 點。',
      base: { risk: 8, stability: -5, economy: -3, carbon: 1, resilience: -1 },
      options: [
        {
          label: '啟動城市降溫系統', tag: '科技', requires: 'cooling', cost: { funds: 6 },
          mitigation: 0.82, effect: { preparedness: 2, stability: 1 },
          outcome: '冷卻廊道與反射屋頂迅速降低市中心體感溫度，急診量明顯下降。'
        },
        {
          label: '發布高溫預警與停工令', tag: '政策', cost: { funds: 14 },
          mitigation: 0.58, effect: { stability: 2, preparedness: 1 },
          outcome: '停工避免了大量傷亡，但供應鏈短暫中斷，經濟付出代價。'
        },
        {
          label: '投入醫療與救援資源', tag: '救援', cost: { funds: 20 },
          mitigation: 0.45, effect: { stability: 3, resilience: 1 },
          outcome: '緊急醫療隊進駐重災區，死亡人數受到控制，社區信心回升。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 3, stability: -3 },
          outcome: '資源被保留下來，但熱浪在沒有防護的社區留下深刻傷痕。'
        }
      ]
    },
    {
      id: 'drought-europe', year: 2027, code: 'EVT-002', region: 'europe', hazard: 'drought', severity: '高風險',
      title: '歐洲乾旱與電網壓力', date: '2027.07',
      desc: '萊茵河水位降至歷史低點，冷卻水不足使多座電廠降載；南歐水庫蓄水量跌破 25%，城市開始限制用水。',
      impacts: ['內河航運受阻', '電價飆升', '農業灌溉中斷'],
      ai: '乾旱與電力需求形成正回饋迴路。若不行動，歐洲風險在三年內可能突破 55。',
      base: { risk: 7, stability: -4, economy: -3, carbon: 0, resilience: -1 },
      options: [
        {
          label: '啟動水資源循環', tag: '科技', requires: 'water', cost: { funds: 8 },
          mitigation: 0.78, effect: { resilience: 2, preparedness: 2 },
          outcome: '再生水與智慧漏損管理上線，城市供水壓力明顯緩解。'
        },
        {
          label: '緊急跨國供水', tag: '合作', cost: { funds: 18, cooperation: 6 },
          mitigation: 0.58, effect: { stability: 2 }, global: { cooperation: 4 },
          outcome: '跨國輸水與電網互助啟動，區域緊張情勢降溫。'
        },
        {
          label: '限制工業用水', tag: '取捨', cost: { funds: 8 },
          mitigation: 0.45, effect: { economy: -3, stability: 1, carbon: 1 },
          outcome: '民用水供應穩定，但工業產能下滑，復甦時間被拉長。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 3, stability: -2 },
          outcome: '水庫繼續下探，地方政府被迫自行宣布緊急狀態。'
        }
      ]
    },
    {
      id: 'fire-na', year: 2028, code: 'EVT-003', region: 'namerica', hazard: 'fire', severity: '極高風險',
      title: '北美森林火災季', date: '2028.08',
      desc: '乾雷暴點燃西部山區，煙霾籠罩多個城市。消防資源瀕臨極限，數十萬人收到撤離通知。',
      impacts: ['空氣品質惡化', '保險理賠暴增', '森林碳匯逆轉'],
      ai: '火季比歷史平均提前六週。若暖化趨勢不變，2030 年前大規模火災可能成為常態。',
      base: { risk: 9, stability: -5, economy: -4, carbon: 3, resilience: -2 },
      options: [
        {
          label: '部署衛星火點監測', tag: '科技', requires: 'satellite', cost: { funds: 10 },
          mitigation: 0.72, effect: { preparedness: 3 },
          outcome: '衛星在起火 20 分鐘內定位熱點，消防隊在火勢擴大前完成壓制。'
        },
        {
          label: '跨州消防動員', tag: '救援', cost: { funds: 22 },
          mitigation: 0.58, effect: { stability: 2, economy: -1 },
          outcome: '跨州消防隊與空中滅火機進駐，保住主要城鎮。'
        },
        {
          label: '社區疏散與空氣淨化', tag: '政策', cost: { funds: 18 },
          mitigation: 0.48, effect: { stability: 3, resilience: 1 },
          outcome: '大規模疏散避免了傷亡，但數十萬人仍被迫離開家園。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 4, stability: -3, carbon: 2 },
          outcome: '火勢蔓延至更多社區，煙霾持續數週，碳排進一步攀升。'
        }
      ]
    },
    {
      id: 'water-africa', year: 2029, code: 'EVT-004', region: 'africa', hazard: 'drought', severity: '極高風險',
      title: '非洲水資源危機', date: '2029.04',
      desc: '東非連續第三個雨季失敗，超過 4,000 萬人面臨糧食與飲水不安全。區域經濟與醫療系統同時告急。',
      impacts: ['糧食價格失控', '人口被迫遷移', '區域治理失穩'],
      ai: '這是目前全球風險最高的區域。若不行動，非洲風險可能在一年內突破 65。',
      base: { risk: 10, stability: -6, economy: -4, carbon: 0, resilience: -2 },
      options: [
        {
          label: '啟用地下水與水資源循環', tag: '科技', requires: 'water', cost: { funds: 12 },
          mitigation: 0.78, effect: { resilience: 3, preparedness: 2 },
          outcome: '太陽能抽水與再生水系統讓數百萬人重新取得安全飲水。'
        },
        {
          label: '國際糧食與飲水援助', tag: '合作', cost: { funds: 26, cooperation: 4 },
          mitigation: 0.66, effect: { stability: 3 }, global: { cooperation: 3 },
          outcome: '國際援助車隊抵達，飢荒風險下降，但依賴性也隨之上升。'
        },
        {
          label: '太陽能抽水與社區儲水', tag: '投資', cost: { funds: 20 },
          mitigation: 0.52, effect: { resilience: 2, preparedness: 2, carbon: -1 },
          outcome: '社區儲水與太陽能抽水站開始運作，逐步建立在地韌性。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 4, stability: -4 },
          outcome: '人道危機擴大，區域不穩定開始向鄰近地區外溢。'
        }
      ]
    },
    {
      id: 'amazon', year: 2030, code: 'EVT-005', region: 'samerica', hazard: 'fire', severity: '極高風險',
      title: '亞馬遜雨林退化', date: '2030.09',
      desc: '監測顯示雨林東南部已失去部分恢復能力，碳排放首次超過吸收量。科學家警告臨界點正在逼近。',
      impacts: ['全球碳匯減弱', '區域降雨模式改變', '生物多樣性崩解'],
      ai: '一旦跨越臨界點，逆轉需要數十年。這是少數「錯過就無法回頭」的決策窗口。',
      base: { risk: 10, stability: -5, economy: -3, carbon: 5, resilience: -3 },
      options: [
        {
          label: '大規模生態復育', tag: '科技', requires: 'eco-restore', cost: { funds: 15 },
          mitigation: 0.78, effect: { resilience: 4, carbon: -3 },
          outcome: '跨國生態走廊啟動，雨林邊緣開始出現恢復跡象。'
        },
        {
          label: '跨國雨林保護協議', tag: '合作', cost: { funds: 24, cooperation: 8 },
          mitigation: 0.62, effect: { resilience: 2 }, global: { cooperation: 6 },
          outcome: '流域國家共同簽署保護協議，非法砍伐在數月內明顯下降。'
        },
        {
          label: '衛星監測與執法', tag: '科技', requires: 'satellite', cost: { funds: 12 },
          mitigation: 0.52, effect: { preparedness: 2, carbon: -1 },
          outcome: '衛星即時通報讓執法單位精準打擊非法伐木，但恢復仍然緩慢。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 4, carbon: 4, stability: -2 },
          outcome: '雨林繼續退縮，全球碳排壓力顯著上升。'
        }
      ]
    },
    {
      id: 'cyclone-oceania', year: 2031, code: 'EVT-006', region: 'oceania', hazard: 'flood', severity: '高風險',
      title: '大洋洲海岸風暴', date: '2031.02',
      desc: '海平面上升叠加風暴潮，多個低窪沿海社區被迫撤離。港口、供水與通訊同時中斷。',
      impacts: ['沿海社區撤離', '港口與供應鏈中斷', '保險市場撤退'],
      ai: '海岸風險正在從「偶發」變成「常態」。退縮與防護的選擇，將決定未來三十年的損失曲線。',
      base: { risk: 9, stability: -5, economy: -4, carbon: 0, resilience: -2 },
      options: [
        {
          label: '智慧防洪系統', tag: '科技', requires: 'flood', cost: { funds: 8 },
          mitigation: 0.82, effect: { preparedness: 3 },
          outcome: '可調式堤防與即時感測器成功擋下風暴潮，傷亡降至最低。'
        },
        {
          label: '海岸退縮與社區搬遷', tag: '取捨', cost: { funds: 28 },
          mitigation: 0.66, effect: { stability: 4, resilience: 1 },
          outcome: '居民有序遷往高地，雖然告別家園，但避免了未來的重複災難。'
        },
        {
          label: '緊急海堤與救援', tag: '救援', cost: { funds: 20 },
          mitigation: 0.52, effect: { preparedness: 2, stability: 2 },
          outcome: '臨時海堤與救援隊控制住災情，但長期風險仍然存在。'
        },
        {
          label: '暫不處理，保留資源', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 4, stability: -3, economy: -2 },
          outcome: '沿海社區受創，重建成本遠高於事前防護。'
        }
      ]
    },
    {
      id: 'food-global', year: 2032, code: 'EVT-007', region: 'global', hazard: 'food', severity: '全球風險',
      title: '全球糧食價格震盪', date: '2032.05',
      desc: '多個主要糧食產區同時減產，糧價指數一年內上漲 38%。城市出現恐慌性搶購，社會情緒迅速升溫。',
      impacts: ['糧價指數 +38%', '城市恐慌搶購', '開發中國家財政惡化'],
      ai: '糧食系統的連鎖反應比氣候本身更快。若穩定度跌破 55，後續政策執行成本將大幅上升。',
      base: { risk: 4, stability: -8, economy: -4, carbon: 0, resilience: -1 },
      options: [
        {
label: '釋放全球糧食儲備', tag: '政策', requiresPolicy: 'foodReserve', cost: { funds: 18 },
          mitigation: 0.68, effect: { stability: 4 }, global: { stability: 2 },
          outcome: '儲備糧迅速投放市場，價格在數週內回穩，恐慌開始消退。'
        },
        {
          label: '啟動氣候智慧農業計畫', tag: '投資', cost: { funds: 30 },
          mitigation: 0.52, effect: { resilience: 2 }, global: { resilience: 2, stability: 2 },
          outcome: '耐旱品種與精準灌溉開始推廣，糧食系統的長期韌性提升。'
        },
        {
          label: '協調出口限制與人道走廊', tag: '合作', cost: { cooperation: 10 },
          mitigation: 0.46, effect: { stability: 2 }, global: { cooperation: -3, stability: 1 },
          outcome: '人道走廊維持基本糧食流通，但出口國之間的信任受到損害。'
        },
        {
          label: '暫不處理，交給市場', tag: '風險', cost: {},
          mitigation: 0, penalty: { stability: -5, risk: 2 },
          outcome: '糧價繼續攀升，多地爆發抗議，政府在危機中失去主動權。'
        }
      ]
    },
    {
      id: 'geoengineering', year: 2033, code: 'EVT-008', region: 'global', hazard: 'geo', severity: '文明級抉擇',
      title: '太陽輻射管理爭議', date: '2033.03',
      desc: '一份外洩報告顯示，單方面部署平流層氣溶膠可在兩年內壓低全球均溫，但可能擾亂區域降雨，且一旦停止將造成快速反彈。',
      impacts: ['可在短期壓低均溫', '區域降雨模式可能改變', '國際治理出現分裂'],
      ai: '這不是單純的技術問題，而是風險分配問題：降溫的好處是全球的，副作用卻可能集中在少數地區。',
      base: { risk: 3, stability: -2, carbon: 0, resilience: 0 },
      options: [
        {
          label: '批准有限度部署', tag: '高風險', cost: { funds: 45, research: 10 },
          mitigation: 0, effect: {}, global: { risk: -9, resilience: -4, stability: -2, carbon: 0 },
          outcome: '全球均溫在一年內下降 0.4°C，但季風降雨出現異常，鄰國提出強烈抗議。'
        },
        {
          label: '禁止單方面部署，加速減碳', tag: '治理', cost: { funds: 20 },
          mitigation: 0.4, effect: {}, global: { stability: 3, cooperation: 5, carbon: -2 },
          outcome: '國際社會維持禁令，資源轉向減碳與調適。短期代價較高，但風險更可控。'
        },
        {
          label: '成立國際科學評估小組', tag: '研究', cost: { research: 15 },
          mitigation: 0.2, effect: {}, global: { cooperation: 6, risk: 1 },
          outcome: '評估小組成立，決策被延後。科學不確定性仍然存在。'
        },
        {
          label: '不介入，讓各國自行決定', tag: '風險', cost: {},
          mitigation: 0, penalty: { stability: -3, risk: 2, cooperation: -4 },
          outcome: '沒有共識的地球工程競賽開始，國際信任快速流失。'
        }
      ]
    },
    {
      id: 'permafrost', year: 2034, code: 'EVT-009', region: 'global', hazard: 'tipping', severity: '臨界事件',
      title: '北極永凍土甲烷釋放', date: '2034.06',
      desc: '西伯利亞監測站偵測到甲烷濃度異常飆升。永凍土融化可能已觸發自我強化的碳回饋，臨界點或許已被跨越。',
      impacts: ['額外溫室氣體釋放', '全球暖化速度加快', '科學預測區間擴大'],
      ai: '這是模型中最不確定的情境。即使立刻停止排放，已釋放的甲烷仍會持續影響氣候數十年。',
      base: { risk: 8, stability: -4, carbon: 8, resilience: -2 },
      options: [
        {
          label: '啟動土壤碳封存', tag: '科技', requires: 'soil-carbon', cost: { funds: 12 },
          mitigation: 0.72, effect: { carbon: -4, resilience: 1 },
          outcome: '大規模土壤碳封存與凍土監測啟動，部分回饋被減緩。'
        },
        {
          label: '全球甲烷監測與封堵', tag: '合作', cost: { funds: 30, research: 10 },
          mitigation: 0.52, effect: { stability: 1 }, global: { carbon: -2, cooperation: 3 },
          outcome: '國際監測網捕捉到主要洩漏點，減排效果有限但至關重要。'
        },
        {
label: '緊急地球工程降溫', tag: '高風險', requiresPolicy: 'geoDeployed', cost: { funds: 35 },
          mitigation: 0.62, effect: { risk: -3, resilience: -3 },
          outcome: '平流層氣溶膠緊急部署，溫度上升暫時放緩，但生態副作用開始浮現。'
        },
        {
          label: '暫不處理，接受不確定性', tag: '風險', cost: {},
          mitigation: 0, penalty: { risk: 5, carbon: 3, stability: -2 },
          outcome: '甲烷持續釋放，全球暖化路徑進一步偏離安全範圍。'
        }
      ]
    },
    {
      id: 'final-summit', year: 2035, code: 'EVT-010', region: 'global', hazard: 'final', severity: '最終決策',
      title: '地球最後防線峰會', date: '2035.01',
      desc: '十年期限的最後一年。各國領袖齊聚全球氣候管理中心，等待你提出最終方案。這一刻，將決定人類文明的下一個世紀。',
      impacts: ['十年成果的總驗收', '剩餘資源的最後配置', '歷史將記住這個選擇'],
      ai: '所有模型都指向同一個結論：最後一年的選擇無法彌補前十年的全部錯誤，但它可以決定崩潰的速度，或重生的起點。',
      base: { risk: 0, stability: 0, carbon: 0, resilience: 0 },
      options: [
        {
          label: '全球緊急動員計畫', tag: '總動員', cost: { funds: 50, cooperation: 25 },
          mitigation: 0, effect: {}, global: { riskAll: -7, preparednessAll: 5, stability: 6, resilienceAll: 2 },
          outcome: '所有國家進入緊急動員狀態，防災、糧食與醫療系統被重新整合。'
        },
        {
          label: '啟動文明備援網絡', tag: '備援', cost: { funds: 70 },
          mitigation: 0, effect: {}, global: { stability: 12, resilienceAll: 3, risk: 2 },
          outcome: '糧食、能源與知識備援網絡啟動。即使最壞情況發生，人類也不會失去全部。'
        },
        {
          label: '最後的減碳衝刺', tag: '減碳', cost: { funds: 40, research: 15 },
          mitigation: 0, effect: {}, global: { carbon: -12, risk: -4, stability: 2 },
          outcome: '全球進入最後的減碳衝刺，排放曲線終於開始明顯下彎。'
        },
        {
          label: '把資源留給人類社會', tag: '取捨', cost: {},
          mitigation: 0, effect: {}, global: { stability: 4, funds: 10 },
          outcome: '你選擇優先照顧人民。短期穩定上升，但氣候帳單仍然存在。'
        }
      ]
    }
  ];

  const HEADLINES = [
    { year: 2026, text: '全球氣候管理中心正式啟動 CLIMATE INC. 計畫。' },
    { year: 2027, text: '歐洲乾旱進入第三個月，萊茵河航運量下降四成。' },
    { year: 2028, text: '北美野火季提前六週報到，多州宣布緊急狀態。' },
    { year: 2029, text: '東非糧食危機擴大，國際組織呼籲立即援助。' },
    { year: 2030, text: '亞馬遜監測站警告：雨林碳匯可能已經翻轉。' },
    { year: 2031, text: '南太平洋風暴潮侵襲低窪島國，沿海社區被迫撤離。' },
    { year: 2032, text: '全球糧價指數創下歷史新高，多國限制糧食出口。' },
    { year: 2033, text: '地球工程外洩文件引發國際爭議，各國立場分歧。' },
    { year: 2034, text: '北極甲烷濃度異常，科學界呼籲啟動緊急應變。' },
    { year: 2035, text: '十年期限的最後一年。全球領袖齊聚氣候管理中心。' }
  ];

  /* 年度結算畫面底部的一句小字。純文字，不參與任何數值計算。 */
  const EPIGRAPHS = [
    '我們從風暴中來，也將在風暴中尋找出路',
    '文明的偉大不在征服自然，而在學會與自然共存',
    '明日的災難，往往始於今日未曾作出的決定',
    '未來不是等待被揭曉的答案，而是等待被選擇的可能',
    '我們無法選擇風暴何時到來，但能決定迎接它的，是一個怎樣的世界',
    '縱使舊日世界走向終章，唯有薪火不曾熄滅'
  ];

  root.GAME_DATA = {
    REGIONS, TECHS, TECH_CATS, POLICIES, REGION_ACTIONS,
    EVENTS, ENDINGS, PHASES, HEADLINES, EPIGRAPHS,
    INITIAL: {
      year: 2026, turnIndex: 0, ap: 3, apMax: 3,
      funds: 140, research: 24, cooperation: 40,
      stability: 88, carbon: 58
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
