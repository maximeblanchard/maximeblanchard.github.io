(function () {
    'use strict';

    // Constante de conversion : 1 CFM = 1.699 m³/h
    const CFM_TO_M3H = 1.699;
    const MIN_RPM = 200;

    // Préréglages réalistes pour les tailles standard de ventilateurs PC (base 25 mm)
    const PRESETS = [
        { size: 40,  rpm: 5000, db: 21, m3h: 10.5 },
        { size: 60,  rpm: 2800, db: 21, m3h: 27.5 },
        { size: 80,  rpm: 2200, db: 21, m3h: 50.0 },
        { size: 92,  rpm: 1850, db: 21, m3h: 72.0 },
        { size: 120, rpm: 1600, db: 21, m3h: 95.0 },
        { size: 140, rpm: 1200, db: 21, m3h: 128.0 },
        { size: 200, rpm: 850,  db: 21, m3h: 165.0 }
    ];

    // Épaisseurs standard de ventilateurs PC et facteurs d'ajustement par rapport à 25 mm
    const THICKNESS_PRESETS = [
        { mm: 15, tag: 'Slim',  flowFactor: 0.78, rpmFactor: 1.15, dbDelta: 1.5 },
        { mm: 25, tag: 'Std',   flowFactor: 1.00, rpmFactor: 1.00, dbDelta: 0.0 },
        { mm: 30, tag: 'Perf',  flowFactor: 1.14, rpmFactor: 1.05, dbDelta: 0.5 },
        { mm: 38, tag: 'Indus', flowFactor: 1.35, rpmFactor: 1.35, dbDelta: 6.0 }
    ];

    // État de l'application
    const state = {
        refSize: 120,
        refThickness: 25,
        refRpm: 1600,
        refDb: 21,
        refM3h: 95,
        simRpm: 1200,
        comparisons: []
    };

    // Références DOM
    const el = {
        presetButtons: document.getElementById('presetButtons'),
        thicknessPresetButtons: document.getElementById('thicknessPresetButtons'),
        refSize: document.getElementById('refSize'),
        refThickness: document.getElementById('refThickness'),
        refRpm: document.getElementById('refRpm'),
        refDb: document.getElementById('refDb'),
        refM3h: document.getElementById('refM3h'),
        refCfm: document.getElementById('refCfm'),
        simRpmInput: document.getElementById('simRpmInput'),
        simRpmSlider: document.getElementById('simRpmSlider'),
        sliderMinLabel: document.getElementById('sliderMinLabel'),
        sliderRefLabel: document.getElementById('sliderRefLabel'),
        sliderMaxLabel: document.getElementById('sliderMaxLabel'),
        resetToRefBtn: document.getElementById('resetToRefBtn'),
        resM3h: document.getElementById('resM3h'),
        resCfm: document.getElementById('resCfm'),
        resDb: document.getElementById('resDb'),
        noiseBadge: document.getElementById('noiseBadge'),
        noiseDelta: document.getElementById('noiseDelta'),
        resPressure: document.getElementById('resPressure'),
        addCompareBtn: document.getElementById('addCompareBtn'),
        clearCompareBtn: document.getElementById('clearCompareBtn'),
        compareTableBody: document.getElementById('compareTableBody'),
        chartContainer: document.getElementById('chartContainer'),
        perfChart: document.getElementById('perfChart'),
        fanIcon: document.getElementById('fanIcon')
    };

    // Calcul des performances à une vitesse donnée selon les lois d'affinité
    function calculateAtRpm(rpm) {
        const safeRefRpm = Math.max(1, state.refRpm);
        const safeRpm = Math.max(1, rpm);
        const ratio = safeRpm / safeRefRpm;

        const m3h = state.refM3h * ratio;
        const cfm = m3h / CFM_TO_M3H;
        const db = state.refDb + 50 * Math.log10(ratio);
        const pressurePct = Math.pow(ratio, 2) * 100;

        return { m3h, cfm, db, pressurePct, ratio };
    }

    // Détermine le badge visuel selon le niveau sonore en dB(A)
    function getNoiseCategory(db) {
        if (db < 15) {
            return { label: 'Inaudible', badgeClass: 'badge-inaudible' };
        }
        if (db <= 22) {
            return { label: 'Très silencieux', badgeClass: 'badge-silent' };
        }
        if (db <= 30) {
            return { label: 'Audible', badgeClass: 'badge-audible' };
        }
        return { label: 'Bruyant', badgeClass: 'badge-loud' };
    }

    // Calcule la borne maximale du slider
    function getSliderMax() {
        return Math.max(Math.round(state.refRpm * 1.5), 1500);
    }

    // Applique un préréglage taille + épaisseur
    function applyPreset(sizePreset, thicknessPreset) {
        state.refSize = sizePreset.size;
        state.refThickness = thicknessPreset.mm;
        state.refRpm = Math.round((sizePreset.rpm * thicknessPreset.rpmFactor) / 50) * 50;
        state.refDb = Number((sizePreset.db + thicknessPreset.dbDelta).toFixed(1));
        state.refM3h = Number((sizePreset.m3h * thicknessPreset.flowFactor).toFixed(1));
        state.simRpm = state.refRpm;

        syncInputsFromState();
        renderPresets();
        renderThicknessPresets();
        updateAll();
    }

    // Génère les boutons de préréglages de tailles standard
    function renderPresets() {
        el.presetButtons.innerHTML = '';
        PRESETS.forEach((preset) => {
            const isActive = Number(state.refSize) === preset.size;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = `${preset.size} mm`;
            btn.className = isActive ? 'preset-btn active' : 'preset-btn';
            btn.addEventListener('click', () => {
                const tPreset = THICKNESS_PRESETS.find((t) => t.mm === Number(state.refThickness)) || THICKNESS_PRESETS[1];
                applyPreset(preset, tPreset);
            });
            el.presetButtons.appendChild(btn);
        });
    }

    // Génère les boutons d'épaisseurs standard
    function renderThicknessPresets() {
        el.thicknessPresetButtons.innerHTML = '';
        THICKNESS_PRESETS.forEach((tPreset) => {
            const isActive = Number(state.refThickness) === tPreset.mm;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = isActive ? 'thickness-btn active' : 'thickness-btn';
            btn.innerHTML = `<span class="thickness-btn-mm">${tPreset.mm} mm</span><span class="thickness-btn-tag">${tPreset.tag}</span>`;
            btn.addEventListener('click', () => {
                const sPreset = PRESETS.find((p) => p.size === Number(state.refSize));
                if (sPreset) {
                    applyPreset(sPreset, tPreset);
                } else {
                    const prevT = THICKNESS_PRESETS.find((t) => t.mm === Number(state.refThickness)) || THICKNESS_PRESETS[1];
                    const flowRatio = tPreset.flowFactor / prevT.flowFactor;
                    const rpmRatio = tPreset.rpmFactor / prevT.rpmFactor;
                    state.refThickness = tPreset.mm;
                    state.refRpm = Math.max(300, Math.round((state.refRpm * rpmRatio) / 50) * 50);
                    state.refDb = Number((state.refDb + (tPreset.dbDelta - prevT.dbDelta)).toFixed(1));
                    state.refM3h = Number((state.refM3h * flowRatio).toFixed(1));
                    state.simRpm = state.refRpm;
                    syncInputsFromState();
                    renderThicknessPresets();
                    updateAll();
                }
            });
            el.thicknessPresetButtons.appendChild(btn);
        });
    }

    // Synchronise les champs d'entrée avec l'état
    function syncInputsFromState() {
        el.refSize.value = state.refSize;
        el.refThickness.value = state.refThickness;
        el.refRpm.value = state.refRpm;
        el.refDb.value = state.refDb;
        el.refM3h.value = Number(state.refM3h.toFixed(1));
        el.refCfm.value = Number((state.refM3h / CFM_TO_M3H).toFixed(1));

        const maxRpm = getSliderMax();
        el.simRpmSlider.min = MIN_RPM;
        el.simRpmSlider.max = maxRpm;
        el.simRpmInput.max = maxRpm;

        state.simRpm = Math.min(maxRpm, Math.max(MIN_RPM, state.simRpm));

        el.simRpmSlider.value = state.simRpm;
        el.simRpmInput.value = state.simRpm;
        el.sliderRefLabel.textContent = state.refRpm;
        el.sliderMaxLabel.textContent = `${maxRpm} RPM`;
    }

    // Met à jour l'affichage des résultats et le graphique
    function updateAll() {
        const res = calculateAtRpm(state.simRpm);

        el.resM3h.textContent = res.m3h.toFixed(1);
        el.resCfm.textContent = res.cfm.toFixed(1);
        el.resDb.textContent = res.db.toFixed(1);
        el.resPressure.textContent = Math.round(res.pressurePct);

        const deltaDb = res.db - state.refDb;
        const sign = deltaDb > 0 ? '+' : '';
        el.noiseDelta.textContent = `${sign}${deltaDb.toFixed(1)} dB vs nominal`;

        const cat = getNoiseCategory(res.db);
        el.noiseBadge.textContent = cat.label;
        el.noiseBadge.className = `noise-badge ${cat.badgeClass}`;

        drawChart();
    }

    // Dessin du graphique interactif sur Canvas (HDPI / Retina ready)
    function drawChart() {
        const canvas = el.perfChart;
        const container = el.chartContainer;
        const rect = container.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);

        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        const w = rect.width;
        const h = rect.height;

        const pad = { top: 22, right: 54, bottom: 34, left: 52 };
        const plotW = w - pad.left - pad.right;
        const plotH = h - pad.top - pad.bottom;

        ctx.clearRect(0, 0, w, h);

        const minRpm = MIN_RPM;
        const maxRpm = getSliderMax();

        const maxM3h = Math.max(10, calculateAtRpm(maxRpm).m3h * 1.1);
        const minDb = 0;
        const maxDb = Math.max(45, Math.ceil(calculateAtRpm(maxRpm).db / 10) * 10 + 5);

        const xForRpm = (rpm) => pad.left + ((rpm - minRpm) / (maxRpm - minRpm)) * plotW;
        const yForM3h = (m3h) => pad.top + plotH - (m3h / maxM3h) * plotH;
        const yForDb = (db) => {
            const clamped = Math.max(minDb, Math.min(maxDb, db));
            return pad.top + plotH - ((clamped - minDb) / (maxDb - minDb)) * plotH;
        };

        // Grille horizontale et étiquettes Y (Gauche : m³/h, Droite : dB(A))
        ctx.lineWidth = 1;
        ctx.font = '11px "JetBrains Mono", monospace';
        const steps = 4;

        for (let i = 0; i <= steps; i++) {
            const ratio = i / steps;
            const y = pad.top + plotH - ratio * plotH;

            ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
            ctx.beginPath();
            ctx.moveTo(pad.left, y);
            ctx.lineTo(w - pad.right, y);
            ctx.stroke();

            const valM3h = (maxM3h * ratio).toFixed(0);
            ctx.fillStyle = '#38bdf8';
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.fillText(valM3h, pad.left - 8, y);

            const valDb = (minDb + (maxDb - minDb) * ratio).toFixed(0);
            ctx.fillStyle = '#fbbf24';
            ctx.textAlign = 'left';
            ctx.fillText(`${valDb} dB`, w - pad.right + 8, y);
        }

        // Étiquettes axe X (RPM)
        const xSteps = 4;
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (let i = 0; i <= xSteps; i++) {
            const rpmVal = Math.round(minRpm + ((maxRpm - minRpm) * i) / xSteps);
            const x = xForRpm(rpmVal);
            ctx.fillText(`${rpmVal}`, x, pad.top + plotH + 10);
        }

        // Ligne verticale du point nominal (référence) si dans la plage affichée
        if (state.refRpm >= minRpm && state.refRpm <= maxRpm) {
            const refX = xForRpm(state.refRpm);
            ctx.save();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.beginPath();
            ctx.moveTo(refX, pad.top);
            ctx.lineTo(refX, pad.top + plotH);
            ctx.stroke();
            ctx.restore();
        }

        // Courbe 1 : Débit d'air (m³/h) - linéaire
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        const samples = 80;
        for (let i = 0; i <= samples; i++) {
            const r = minRpm + ((maxRpm - minRpm) * i) / samples;
            const { m3h } = calculateAtRpm(r);
            const x = xForRpm(r);
            const y = yForM3h(m3h);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Courbe 2 : Bruit (dB(A)) - logarithmique
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i <= samples; i++) {
            const r = minRpm + ((maxRpm - minRpm) * i) / samples;
            const { db } = calculateAtRpm(r);
            const x = xForRpm(r);
            const y = yForDb(db);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Curseur en direct pour la vitesse simulée
        const clampedSimRpm = Math.min(maxRpm, Math.max(minRpm, state.simRpm));
        const cur = calculateAtRpm(clampedSimRpm);
        const curX = xForRpm(clampedSimRpm);
        const curYM3h = yForM3h(cur.m3h);
        const curYDb = yForDb(cur.db);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(curX, pad.top);
        ctx.lineTo(curX, pad.top + plotH);
        ctx.stroke();

        // Point sur la courbe Débit
        ctx.fillStyle = '#0b1120';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(curX, curYM3h, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Point sur la courbe Bruit
        ctx.fillStyle = '#0b1120';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(curX, curYDb, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    // Rendu du tableau comparateur
    function renderCompareTable() {
        el.compareTableBody.innerHTML = '';

        if (state.comparisons.length === 0) {
            el.clearCompareBtn.classList.add('hidden');
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 7;
            td.className = 'empty-row-cell';
            td.innerHTML = 'Aucune configuration enregistrée. Cliquez sur <strong class="text-slate-300">« Ajouter au comparateur »</strong> pour comparer plusieurs réglages.';
            tr.appendChild(td);
            el.compareTableBody.appendChild(tr);
            return;
        }

        el.clearCompareBtn.classList.remove('hidden');

        state.comparisons.forEach((item) => {
            const cat = getNoiseCategory(item.db);
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="font-mono font-semibold text-white">${item.size} × ${item.thickness} mm</td>
                <td class="font-mono text-slate-200">${item.rpm} RPM</td>
                <td class="font-mono text-sky font-semibold">${item.m3h.toFixed(1)} m³/h</td>
                <td class="font-mono text-slate-300">${item.cfm.toFixed(1)} CFM</td>
                <td>
                    <div class="flex-center-gap">
                        <span class="font-mono text-amber font-semibold">${item.db.toFixed(1)} dB(A)</span>
                        <span class="noise-badge-sm ${cat.badgeClass}">${cat.label}</span>
                    </div>
                </td>
                <td class="font-mono text-violet">${Math.round(item.pressurePct)}%</td>
                <td class="text-right">
                    <button type="button" data-id="${item.id}" class="delete-row-btn" title="Supprimer" aria-label="Supprimer la configuration">
                        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                    </button>
                </td>
            `;
            el.compareTableBody.appendChild(tr);
        });

        el.compareTableBody.querySelectorAll('.delete-row-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                const id = Number(e.currentTarget.getAttribute('data-id'));
                state.comparisons = state.comparisons.filter((c) => c.id !== id);
                renderCompareTable();
            });
        });
    }

    // Animation subtile de l'icône ventilateur proportionnelle aux RPM
    let fanAngle = 0;
    let lastTime = performance.now();
    function animateFan(now) {
        const dt = (now - lastTime) / 1000;
        lastTime = now;
        const degPerSec = Math.min(720, (state.simRpm / 1000) * 180);
        fanAngle = (fanAngle + degPerSec * dt) % 360;
        el.fanIcon.style.transform = `rotate(${fanAngle}deg)`;
        requestAnimationFrame(animateFan);
    }

    // Écouteurs d'événements : champs de référence
    el.refSize.addEventListener('input', () => {
        const v = parseFloat(el.refSize.value);
        if (!isNaN(v) && v > 0) {
            state.refSize = v;
            renderPresets();
            updateAll();
        }
    });

    el.refThickness.addEventListener('input', () => {
        const v = parseFloat(el.refThickness.value);
        if (!isNaN(v) && v > 0) {
            state.refThickness = v;
            renderThicknessPresets();
            updateAll();
        }
    });

    el.refRpm.addEventListener('input', () => {
        const v = parseFloat(el.refRpm.value);
        if (!isNaN(v) && v >= 100) {
            state.refRpm = v;
            const maxRpm = getSliderMax();
            el.simRpmSlider.max = maxRpm;
            el.simRpmInput.max = maxRpm;
            el.sliderRefLabel.textContent = state.refRpm;
            el.sliderMaxLabel.textContent = `${maxRpm} RPM`;
            if (state.simRpm > maxRpm) {
                state.simRpm = maxRpm;
                el.simRpmSlider.value = state.simRpm;
                el.simRpmInput.value = state.simRpm;
            }
            updateAll();
        }
    });

    el.refDb.addEventListener('input', () => {
        const v = parseFloat(el.refDb.value);
        if (!isNaN(v)) {
            state.refDb = v;
            updateAll();
        }
    });

    el.refM3h.addEventListener('input', () => {
        const v = parseFloat(el.refM3h.value);
        if (!isNaN(v) && v >= 0) {
            state.refM3h = v;
            el.refCfm.value = Number((v / CFM_TO_M3H).toFixed(1));
            updateAll();
        }
    });

    el.refCfm.addEventListener('input', () => {
        const v = parseFloat(el.refCfm.value);
        if (!isNaN(v) && v >= 0) {
            state.refM3h = v * CFM_TO_M3H;
            el.refM3h.value = Number(state.refM3h.toFixed(1));
            updateAll();
        }
    });

    // Écouteurs : réglage dynamique des RPM
    el.simRpmSlider.addEventListener('input', () => {
        state.simRpm = parseInt(el.simRpmSlider.value, 10);
        el.simRpmInput.value = state.simRpm;
        updateAll();
    });

    el.simRpmInput.addEventListener('input', () => {
        const v = parseInt(el.simRpmInput.value, 10);
        if (!isNaN(v) && v >= 100) {
            const maxRpm = getSliderMax();
            state.simRpm = Math.min(maxRpm, Math.max(MIN_RPM, v));
            el.simRpmSlider.value = state.simRpm;
            updateAll();
        }
    });

    el.resetToRefBtn.addEventListener('click', () => {
        const maxRpm = getSliderMax();
        state.simRpm = Math.min(maxRpm, Math.max(MIN_RPM, state.refRpm));
        el.simRpmSlider.value = state.simRpm;
        el.simRpmInput.value = state.simRpm;
        updateAll();
    });

    // Écouteurs : Comparateur
    el.addCompareBtn.addEventListener('click', () => {
        const res = calculateAtRpm(state.simRpm);
        state.comparisons.push({
            id: Date.now() + Math.random(),
            size: state.refSize,
            thickness: state.refThickness,
            rpm: state.simRpm,
            m3h: res.m3h,
            cfm: res.cfm,
            db: res.db,
            pressurePct: res.pressurePct
        });
        renderCompareTable();
    });

    el.clearCompareBtn.addEventListener('click', () => {
        state.comparisons = [];
        renderCompareTable();
    });

    // Redessin automatique du graphique lors du redimensionnement
    window.addEventListener('resize', drawChart);

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        const isServed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (!isServed) return;

        navigator.serviceWorker.register('./sw.js').catch((error) => {
            console.warn('Échec enregistrement service worker:', error);
        });
    }

    // Initialisation au chargement
    window.addEventListener('DOMContentLoaded', () => {
        syncInputsFromState();
        renderPresets();
        renderThicknessPresets();
        updateAll();
        renderCompareTable();
        requestAnimationFrame(animateFan);
        registerServiceWorker();
    });
})();
