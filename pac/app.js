// ════════════════════════════════════════════════════════════════
//  BASE DE DONNÉES MODÈLES
//  Chaque modèle déclare ses points d'ancrage EN 14511 réels.
//  Le moteur thermodynamique est générique — seuls ces paramètres
//  varient d'un modèle à l'autre.
// ════════════════════════════════════════════════════════════════
const MODELS = {

  cu3z68cbe: {
    name: "CU-3Z68CBE",
    label: "3Z68 · 6,8 kW",
    // ── Points d'ancrage EN 14511 officiels Panasonic ──
    heat: {
      cop_nominal:    4.25,   // COP à T_ext=7°C / T_int=20°C
      t_ext_nominal:  7,
      t_int_ref:      20,     // T_int de référence EN 14511
      q_at_minus7:    7.05,   // kW à T_ext=−7°C (déclaré)
      q_max:          10.4,   // capacité max déclarée
      t_ext_min:     -15,
      t_ext_max:      24,
      t_int_min:      16,
      t_int_max:      26,
      dCOP_dTint:    -0.06,   // dégradation COP par °C d'écart consigne
    },
    cool: {
      eer_nominal:    3.91,   // EER à T_ext=35°C / T_int=27°C
      t_ext_nominal:  35,
      t_int_ref:      27,
      q_max:          8.0,
      t_ext_min:     -10,
      t_ext_max:      46,
      t_int_min:      18,
      t_int_max:      30,
      dEER_dTint:    -0.05,
    },
    scop: 4.60, seer: 8.20,
    q_heat_nom: 8.5, q_cool_nom: 6.8,
    p_max_heat: 2.5, p_max_cool: 2.5,
  },

  cu5z90cbe: {
    name: "CU-5Z90CBE",
    label: "5Z90 · 9,0 kW",
    // ── Points d'ancrage EN 14511 officiels Panasonic ──
    heat: {
      cop_nominal:    4.84,   // COP nominal EN 14511 (déclaré fiche officielle)
      t_ext_nominal:  7,
      t_int_ref:      20,
      q_at_minus7:    8.62,   // kW à −7°C (déclaré fiche officielle)
      q_max:          14.5,   // capacité max déclarée
      t_ext_min:     -15,
      t_ext_max:      24,
      t_int_min:      16,
      t_int_max:      26,
      dCOP_dTint:    -0.06,
    },
    cool: {
      eer_nominal:    4.02,   // EER nominal EN 14511 (déclaré fiche officielle)
      t_ext_nominal:  35,
      t_int_ref:      27,
      q_max:          11.5,
      t_ext_min:     -10,
      t_ext_max:      46,
      t_int_min:      18,
      t_int_max:      30,
      dEER_dTint:    -0.05,
    },
    scop: 4.68, seer: 8.50,
    q_heat_nom: 10.4, q_cool_nom: 9.0,
    p_max_heat: 4.5,  p_max_cool: 4.0,
  },

};

// ════════════════════════════════════════════════════════════════
//  ÉTAT
// ════════════════════════════════════════════════════════════════
let currentModel = 'cu3z68cbe';
let mode = 'heating';

// ════════════════════════════════════════════════════════════════
//  PHYSIQUE GÉNÉRIQUE
// ════════════════════════════════════════════════════════════════

function wetBulb(T, HR) {
  // Approximation de Stull (2011) — précision ±0.3°C
  return T * Math.atan(0.151977 * Math.sqrt(HR + 8.313659))
    + Math.atan(T + HR)
    - Math.atan(HR - 1.676331)
    + 0.00391838 * Math.pow(HR, 1.5) * Math.atan(0.023101 * HR)
    - 4.686035;
}

// ── η calibré dynamiquement sur le point nominal du modèle ──
function calibrateEta(params) {
  // COP_carnot au point nominal
  const T_hot_nom  = params.t_int_ref + 273.15 + 5;
  const T_cold_nom = params.t_ext_nominal + 273.15 - 3;
  const COP_carnot_nom = T_hot_nom / Math.max(T_hot_nom - T_cold_nom, 1);
  return params.cop_nominal / COP_carnot_nom;
}

function calibrateEtaCool(params) {
  const T_hot_nom  = params.t_ext_nominal + 273.15 + 3;
  const T_cold_nom = params.t_int_ref + 273.15 - 5;
  const EER_carnot_nom = T_cold_nom / Math.max(T_hot_nom - T_cold_nom, 1);
  return params.eer_nominal / EER_carnot_nom;
}

function computeHeating(T_ext, T_int, HR, P_abs, mdl) {
  const p = mdl.heat;
  if (T_ext < p.t_ext_min || T_ext > p.t_ext_max) return null;

  const eta = calibrateEta(p);
  const T_hot  = T_int + 273.15 + 5;
  const T_cold = T_ext + 273.15 - 3;
  const COP_carnot = T_hot / Math.max(T_hot - T_cold, 1);
  let COP_base = eta * COP_carnot;

  // Correction consigne
  COP_base += (T_int - p.t_int_ref) * p.dCOP_dTint;

  // Correction dégivrage
  let k_deg = 0;
  const inDefrost = T_ext >= -5 && T_ext <= 8;
  if (inDefrost && HR > 70) {
    const sat_T  = 1 - Math.abs(T_ext - 1) / 7;
    const sat_HR = Math.min((HR - 70) / 30, 1);
    k_deg = 0.15 * Math.max(sat_T, 0) * sat_HR;
  }

  const COP_nd    = Math.max(COP_base, 1.0);
  const COP_final = Math.max(COP_base * (1 - k_deg), 1.0);
  const Q = Math.min(COP_final * P_abs, p.q_max);

  return {
    COP: COP_final, COP_nd, k_deg,
    Q, T_wb: wetBulb(T_ext, HR).toFixed(1),
    inDefrost,
    warning: T_ext < -10 ? 'Proche limite opérationnelle (−15°C)' : null
  };
}

function computeCooling(T_ext, T_int, HR, P_abs, mdl) {
  const p = mdl.cool;
  if (T_ext < p.t_ext_min || T_ext > p.t_ext_max) return null;

  const eta = calibrateEtaCool(p);
  const T_hot  = T_ext + 273.15 + 3;
  const T_cold = T_int + 273.15 - 5;
  const EER_carnot = T_cold / Math.max(T_hot - T_cold, 1);
  let EER_base = eta * EER_carnot;

  // Correction consigne
  EER_base += (T_int - p.t_int_ref) * p.dEER_dTint;

  // Correction bulbe humide (faible)
  const T_wb   = wetBulb(T_int, HR);
  EER_base += (T_wb - 19) * (-0.015);

  const EER_final = Math.max(EER_base, 1.0);
  const Q = Math.min(EER_final * P_abs, p.q_max);

  return {
    COP: EER_final, Q,
    T_wb: T_wb.toFixed(1),
    k_deg: 0, inDefrost: false,
    warning: T_ext > 43 ? 'Proche limite opérationnelle (46°C)' : null
  };
}

function buildCurve(T_int, HR, mdl) {
  const pts = [], ptsND = [];
  const isHeat = mode === 'heating';
  if (isHeat) {
    const p = mdl.heat;
    for (let t = p.t_ext_min; t <= p.t_ext_max; t += 0.5) {
      const r = computeHeating(t, T_int, HR, 1, mdl);
      pts.push(r ? +r.COP.toFixed(3) : null);
      ptsND.push(r ? +r.COP_nd.toFixed(3) : null);
    }
  } else {
    const p = mdl.cool;
    for (let t = p.t_ext_min; t <= p.t_ext_max; t += 0.5) {
      const r = computeCooling(t, T_int, HR, 1, mdl);
      pts.push(r ? +r.COP.toFixed(3) : null);
      ptsND.push(null);
    }
  }
  return { pts, ptsND };
}

function getLabels(mdl) {
  const arr = [];
  const p = mode === 'heating' ? mdl.heat : mdl.cool;
  for (let t = p.t_ext_min; t <= p.t_ext_max; t += 0.5) arr.push(t.toFixed(1));
  return arr;
}

// ════════════════════════════════════════════════════════════════
//  CHART.JS
// ════════════════════════════════════════════════════════════════
const ctx = document.getElementById('myChart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      { label: 'COP', data: [], borderColor: '#f7a84e', borderWidth: 2.5, pointRadius: 0, tension: 0.3, spanGaps: true },
      { label: 'COP sans dégivrage', data: [], borderColor: '#7a96ae', borderWidth: 1.5, borderDash: [5,4], pointRadius: 0, tension: 0.3, spanGaps: true },
      { label: 'T_ext actuelle', data: [], borderColor: '#f76e6e', backgroundColor: '#f76e6e', pointRadius: 7, pointStyle: 'circle', showLine: false, type: 'scatter' }
    ]
  },
  options: {
    responsive: true, maintainAspectRatio: true,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { labels: { color: '#8baabf', font: { size: 11 }, filter: i => i.text !== 'T_ext actuelle' } },
      tooltip: {
        backgroundColor: '#162230', borderColor: '#1e3448', borderWidth: 1,
        titleColor: '#8baabf', bodyColor: '#e8f0f7',
        callbacks: {
          title: items => `T_ext = ${items[0].label}°C`,
          label: item => item.datasetIndex < 2
            ? ` ${item.dataset.label} : ${item.raw !== null ? item.raw.toFixed(2) : '—'}`
            : null
        }
      }
    },
    scales: {
      x: { ticks: { color:'#8baabf', font:{size:11}, maxTicksLimit:12 }, grid: { color:'#1e3448' },
           title: { display:true, text:'T_ext (°C)', color:'#8baabf', font:{size:11} } },
      y: { ticks: { color:'#8baabf', font:{size:11} }, grid: { color:'#1e3448' }, min: 1,
           title: { display:true, text:'COP / EER', color:'#8baabf', font:{size:11} } }
    }
  }
});

// ════════════════════════════════════════════════════════════════
//  UPDATE PRINCIPAL
// ════════════════════════════════════════════════════════════════
function update() {
  const mdl    = MODELS[currentModel];
  const isHeat = mode === 'heating';
  const P_abs  = parseFloat(document.getElementById('sl-pabs').value);
  const T_ext  = parseFloat(document.getElementById('sl-text').value);
  const T_int  = parseFloat(document.getElementById('sl-tint').value);
  const HR     = parseFloat(document.getElementById('sl-hr').value);

  // Labels sliders
  document.getElementById('val-pabs').textContent = P_abs.toFixed(2) + ' kW';
  document.getElementById('val-text').textContent = T_ext.toFixed(1) + '°C';
  document.getElementById('val-tint').textContent = T_int.toFixed(1) + '°C';
  document.getElementById('val-hr').textContent   = HR + '%';

  // Couleur accent T_ext selon mode
  document.getElementById('sl-text').style.accentColor = isHeat ? 'var(--amber)' : 'var(--blue)';
  document.getElementById('val-text').style.color       = isHeat ? 'var(--amber)' : 'var(--blue)';

  const result = isHeat
    ? computeHeating(T_ext, T_int, HR, P_abs, mdl)
    : computeCooling(T_ext, T_int, HR, P_abs, mdl);

  const rPanel = document.getElementById('result-panel');
  const oorEl  = document.getElementById('alert-oor');
  const defEl  = document.getElementById('alert-defrost');
  const limEl  = document.getElementById('alert-limit');

  if (!result) {
    rPanel.style.display = 'none';
    oorEl.style.display  = 'block';
    defEl.style.display  = 'none';
    limEl.style.display  = 'none';
  } else {
    rPanel.style.display = 'block';
    oorEl.style.display  = 'none';

    document.getElementById('cop-label').textContent = isHeat ? 'COP' : 'EER';
    document.getElementById('cop-value').textContent = result.COP.toFixed(2);
    document.getElementById('cop-value').style.color = isHeat ? 'var(--amber)' : 'var(--blue)';
    document.getElementById('cop-unit').textContent  = isHeat ? 'W_th / W_él' : 'W_fr / W_él';
    document.getElementById('cop-sub').textContent   = result.k_deg > 0 ? `Sans dégivrage : ${result.COP_nd.toFixed(2)}` : '';
    document.getElementById('q-value').textContent   = result.Q.toFixed(2);
    document.getElementById('q-unit').textContent    = isHeat ? 'kW thermiques chauds' : 'kW frigorifiques';
    document.getElementById('q-sub').textContent     = `Pour ${P_abs.toFixed(2)} kW absorbés`;

    const ref = isHeat ? (mdl.heat.t_int_ref) : (mdl.cool.t_int_ref);
    document.getElementById('detail-line1').innerHTML =
      `<span>T_ext</span> = ${T_ext}°C &nbsp;·&nbsp; <span>T_int</span> = ${T_int}°C &nbsp;·&nbsp; <span>HR</span> = ${HR}% &nbsp;·&nbsp; <span>T_wb</span> ≈ ${result.T_wb}°C`;
    document.getElementById('detail-line2').innerHTML =
      `<span>Modèle</span> : ${mdl.name} &nbsp;·&nbsp; <span>ΔT consigne</span> = ${Math.abs(T_int - ref).toFixed(1)}°C`
      + (result.k_deg > 0 ? ` &nbsp;·&nbsp; <span style="color:var(--amber)">k_dégivrage = ${(result.k_deg*100).toFixed(1)}%</span>` : '');
    document.getElementById('formula').innerHTML =
      `Q = ${isHeat?'COP':'EER'} × P_abs = ${result.COP.toFixed(2)} × ${P_abs.toFixed(2)} kW = <strong style="color:var(--green)">${result.Q.toFixed(2)} kW</strong>`;

    // Defrost alert
    defEl.style.display = (isHeat && result.inDefrost && HR > 70) ? 'block' : 'none';
    if (isHeat && result.inDefrost && HR > 70) {
      document.getElementById('defrost-detail').innerHTML =
        `T_ext = ${T_ext}°C, HR = ${HR}% → correction dégivrage appliquée<br>Perte estimée : <strong>−${(result.k_deg*100).toFixed(1)}%</strong> du COP théorique`;
    }

    limEl.style.display = result.warning ? 'block' : 'none';
    if (result.warning) limEl.textContent = '⚠️ ' + result.warning;

    document.getElementById('reliability').innerHTML =
      `<strong>Fiabilité :</strong> estimation calibrée sur les points EN 14511 officiels ${mdl.name}. Précision ±10–15 %. Valeurs intermédiaires interpolées.`
      + (isHeat && HR > 70 && result.inDefrost ? ' Correction dégivrage appliquée (modèle simplifié).' : '');
  }

  // ── Courbe ──
  const labels = getLabels(mdl);
  const { pts, ptsND } = buildCurve(T_int, HR, mdl);
  chart.data.labels = labels;
  chart.data.datasets[0].data        = pts;
  chart.data.datasets[0].label       = isHeat ? 'COP' : 'EER';
  chart.data.datasets[0].borderColor = isHeat ? 'var(--amber)' : 'var(--blue)';
  chart.data.datasets[1].data        = isHeat ? ptsND : [];
  chart.data.datasets[1].hidden      = !isHeat;

  // Point rouge
  if (result) {
    chart.data.datasets[2].data = [{ x: T_ext.toFixed(1), y: +result.COP.toFixed(3) }];
  } else {
    chart.data.datasets[2].data = [];
  }

  document.getElementById('chart-title').textContent =
    `Courbe ${isHeat?'COP':'EER'} — ${mdl.name} · consigne ${T_int}°C, HR ${HR}%`;

  chart.update('none');
}

// ════════════════════════════════════════════════════════════════
//  SÉLECTION MODÈLE
// ════════════════════════════════════════════════════════════════
function selectModel(id) {
  currentModel = id;
  document.getElementById('mbtn-cu3z68').className = 'model-btn' + (id === 'cu3z68cbe' ? ' active' : '');
  document.getElementById('mbtn-cu5z90').className = 'model-btn' + (id === 'cu5z90cbe' ? ' active' : '');

  const mdl = MODELS[id];

  // KPIs
  document.getElementById('kpi-scop').textContent  = mdl.scop.toFixed(2).replace('.',',');
  document.getElementById('kpi-seer').textContent  = mdl.seer.toFixed(2).replace('.',',');
  document.getElementById('kpi-cop').textContent   = mdl.heat.cop_nominal.toFixed(2).replace('.',',');
  document.getElementById('kpi-eer').textContent   = mdl.cool.eer_nominal.toFixed(2).replace('.',',');
  document.getElementById('kpi-qheat').textContent = mdl.q_heat_nom.toFixed(1).replace('.',',');
  document.getElementById('kpi-qcool').textContent = mdl.q_cool_nom.toFixed(1).replace('.',',');

  // Adapter la puissance max du slider selon le modèle
  document.getElementById('sl-pabs').max = mode === 'heating' ? mdl.p_max_heat : mdl.p_max_cool;
  const cur = parseFloat(document.getElementById('sl-pabs').value);
  const mx  = mode === 'heating' ? mdl.p_max_heat : mdl.p_max_cool;
  if (cur > mx) document.getElementById('sl-pabs').value = mx;

  update();
}

// ════════════════════════════════════════════════════════════════
//  MODE SWITCH
// ════════════════════════════════════════════════════════════════
function setMode(m) {
  mode = m;
  const isHeat = m === 'heating';
  const mdl = MODELS[currentModel];

  document.getElementById('btn-heat').className = isHeat ? 'active-heat' : '';
  document.getElementById('btn-cool').className = !isHeat ? 'active-cool' : '';

  const slText = document.getElementById('sl-text');
  const slTint = document.getElementById('sl-tint');
  const p = isHeat ? mdl.heat : mdl.cool;

  slText.min = p.t_ext_min; slText.max = p.t_ext_max;
  if (parseFloat(slText.value) > p.t_ext_max) slText.value = isHeat ? 7 : 35;
  if (parseFloat(slText.value) < p.t_ext_min) slText.value = isHeat ? 7 : 35;

  slTint.min = p.t_int_min; slTint.max = p.t_int_max;
  const tintCur = parseFloat(slTint.value);
  if (tintCur < p.t_int_min) slTint.value = p.t_int_ref;
  if (tintCur > p.t_int_max) slTint.value = p.t_int_ref;

  document.getElementById('sl-pabs').max = isHeat ? mdl.p_max_heat : mdl.p_max_cool;

  document.getElementById('hint-text').textContent = isHeat
    ? `Plage opérationnelle : ${p.t_ext_min}°C → +${p.t_ext_max}°C`
    : `Plage opérationnelle : +${p.t_ext_min}°C → +${p.t_ext_max}°C`;
  document.getElementById('hint-tint').textContent = `Référence EN 14511 = ${p.t_int_ref}°C — l'écart dégrade légèrement le ${isHeat?'COP':'EER'}`;
  document.getElementById('hint-hr').textContent   = isHeat
    ? 'Impact fort entre −5°C et +8°C (dégivrage)'
    : 'Impact faible en climatisation (±2%)';

  update();
}


// ── Event Listeners (CSP-safe) ──
document.getElementById('mbtn-cu3z68').addEventListener('click', () => selectModel('cu3z68cbe'));
document.getElementById('mbtn-cu5z90').addEventListener('click', () => selectModel('cu5z90cbe'));
document.getElementById('btn-heat').addEventListener('click', () => setMode('heating'));
document.getElementById('btn-cool').addEventListener('click', () => setMode('cooling'));
['sl-pabs', 'sl-text', 'sl-tint', 'sl-hr'].forEach((id) => {
  document.getElementById(id).addEventListener('input', update);
});

// ── Init ──
update();

if ('serviceWorker' in navigator) {
  const isServed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (isServed) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW PAC:', err));
    });
  }
}
