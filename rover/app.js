    (function () {
      'use strict';

      // =========================================================
      // 1. MOTOR PRESETS DATABASE
      // =========================================================
      const MOTOR_PRESETS = {
        ga25_282: {
          name: 'GA25-370 12V (282 tr/min)',
          shortName: 'GA25-370',
          vNom: 12.0,
          rpmNoLoad: 282,
          torqueNomKgCm: 0.50,
          torqueStallKgCm: 1.70,
          iNoLoadMa: 120,
          iNomMa: 450,
          iStallMa: 1300
        },
        tt_yellow: {
          name: 'Moteur TT Jaune 6V (1:48)',
          shortName: 'TT Jaune',
          vNom: 6.0,
          rpmNoLoad: 200,
          torqueNomKgCm: 0.20,
          torqueStallKgCm: 0.80,
          iNoLoadMa: 100,
          iNomMa: 250,
          iStallMa: 800
        },
        ga25_130: {
          name: 'GA25-370 12V (130 tr/min)',
          shortName: 'GA25-130',
          vNom: 12.0,
          rpmNoLoad: 130,
          torqueNomKgCm: 1.10,
          torqueStallKgCm: 3.60,
          iNoLoadMa: 120,
          iNomMa: 450,
          iStallMa: 1300
        },
        ga25_620: {
          name: 'GA25-370 12V (620 tr/min)',
          shortName: 'GA25-620',
          vNom: 12.0,
          rpmNoLoad: 620,
          torqueNomKgCm: 0.22,
          torqueStallKgCm: 0.80,
          iNoLoadMa: 120,
          iNomMa: 450,
          iStallMa: 1300
        },
        jgb37_330: {
          name: 'JGB37-520 12V (330 tr/min)',
          shortName: 'JGB37-520',
          vNom: 12.0,
          rpmNoLoad: 330,
          torqueNomKgCm: 1.50,
          torqueStallKgCm: 5.50,
          iNoLoadMa: 150,
          iNomMa: 700,
          iStallMa: 2800
        }
      };

      const G = 9.81; // m/s^2
      const KGCM_TO_NM = 0.0980665;

      // =========================================================
      // 2. APPLICATION STATE
      // =========================================================
      const state = {
        presetKey: 'ga25_282',
        motor: { ...MOTOR_PRESETS.ga25_282 },
        numMotors: 4,
        voltage: 12.0,
        wheelDiaMm: 67,
        tireWidthMm: 26,
        massKg: 1.6,
        steering: 'skid', // 'skid' | 'ackermann'
        grassMode: 'short', // 'short' (2cm) | 'tall' (5cm)
        testSlopeDeg: 15
      };

      // Live animation speeds (m/s) for the 4 cards
      const animState = {
        flatMs: 0,
        carpetMs: 0,
        grassMs: 0,
        slopeMs: 0,
        offsets: { flat: 0, carpet: 0, grass: 0, slope: 0 },
        angles: { flat: 0, carpet: 0, grass: 0, slope: 0 },
        lastTime: performance.now()
      };

      // =========================================================
      // 3. DOM ELEMENTS
      // =========================================================
      const el = {
        motorPreset: document.getElementById('motorPreset'),
        customMotorPanel: document.getElementById('customMotorPanel'),
        customVnom: document.getElementById('customVnom'),
        customRpm: document.getElementById('customRpm'),
        customStallTorque: document.getElementById('customStallTorque'),
        customNoLoadI: document.getElementById('customNoLoadI'),
        customStallI: document.getElementById('customStallI'),

        specRpm: document.getElementById('specRpm'),
        specStallTorque: document.getElementById('specStallTorque'),
        specStallCurrent: document.getElementById('specStallCurrent'),

        btn2WD: document.getElementById('btn2WD'),
        btn4WD: document.getElementById('btn4WD'),
        voltageSlider: document.getElementById('voltageSlider'),
        voltageVal: document.getElementById('voltageVal'),
        voltageNote: document.getElementById('voltageNote'),
        wheelDiaSlider: document.getElementById('wheelDiaSlider'),
        wheelDiaVal: document.getElementById('wheelDiaVal'),
        tireWidthSlider: document.getElementById('tireWidthSlider'),
        tireWidthVal: document.getElementById('tireWidthVal'),
        massSlider: document.getElementById('massSlider'),
        massVal: document.getElementById('massVal'),
        btnSkid: document.getElementById('btnSkid'),
        btnAckermann: document.getElementById('btnAckermann'),
        steeringHint: document.getElementById('steeringHint'),
        btnReset: document.getElementById('btnReset'),
        headerSummaryBadge: document.getElementById('headerSummaryBadge'),

        // KPIs
        kpiNoLoadSpeed: document.getElementById('kpiNoLoadSpeed'),
        kpiFlatKmh: document.getElementById('kpiFlatKmh'),
        kpiFlatMs: document.getElementById('kpiFlatMs'),
        kpiSpeedDelta: document.getElementById('kpiSpeedDelta'),
        kpiMotorCountLabel: document.getElementById('kpiMotorCountLabel'),
        kpiTractionContN: document.getElementById('kpiTractionContN'),
        kpiTractionContKg: document.getElementById('kpiTractionContKg'),
        kpiTractionPeak: document.getElementById('kpiTractionPeak'),
        kpiEffBadge: document.getElementById('kpiEffBadge'),
        kpiPelecTotal: document.getElementById('kpiPelecTotal'),
        kpiPmecaTotal: document.getElementById('kpiPmecaTotal'),
        kpiEffBar: document.getElementById('kpiEffBar'),
        kpiCurrentCruise: document.getElementById('kpiCurrentCruise'),
        kpiCurrentPeak: document.getElementById('kpiCurrentPeak'),

        // Schematic
        schematicClearance: document.getElementById('schematicClearance'),
        schematicMaxSlope: document.getElementById('schematicMaxSlope'),
        schematicMaxStep: document.getElementById('schematicMaxStep'),
        svgChassisGroup: document.getElementById('svgChassisGroup'),
        realWheelRear: document.getElementById('realWheelRear'),
        realWheelFront: document.getElementById('realWheelFront'),
        clearanceLine: document.getElementById('clearanceLine'),
        clearanceText: document.getElementById('clearanceText'),
        wheelDiaSvgText: document.getElementById('wheelDiaSvgText'),

        // Terrain Cards
        btnGrassShort: document.getElementById('btnGrassShort'),
        btnGrassTall: document.getElementById('btnGrassTall'),
        slopeTestSlider: document.getElementById('slopeTestSlider'),
        slopeTestVal: document.getElementById('slopeTestVal'),
        slopeRampGroup: document.getElementById('slopeRampGroup'),
        svgMaxSlopeLabel: document.getElementById('svgMaxSlopeLabel'),
        svgMaxStepLabel: document.getElementById('svgMaxStepLabel'),

        // Chart
        perfChartCanvas: document.getElementById('perfChartCanvas')
      };

      // =========================================================
      // 4. PHYSICS ENGINE
      // =========================================================

      /**
       * Returns voltage-scaled motor parameters
       */
      function getScaledMotor(motor, voltage) {
        const ratio = Math.max(0.1, voltage / motor.vNom);
        const rpmNoLoad = motor.rpmNoLoad * ratio;
        const omegaNoLoad = (rpmNoLoad * 2 * Math.PI) / 60; // rad/s
        const torqueStallNm = motor.torqueStallKgCm * KGCM_TO_NM * ratio;
        const torqueNomNm = (motor.torqueNomKgCm || motor.torqueStallKgCm * 0.3) * KGCM_TO_NM * ratio;
        const iNoLoadA = (motor.iNoLoadMa / 1000) * (0.7 + 0.3 * ratio);
        const iStallA = (motor.iStallMa / 1000) * ratio;

        return {
          ratio,
          rpmNoLoad,
          omegaNoLoad,
          torqueStallNm,
          torqueNomNm,
          iNoLoadA,
          iStallA
        };
      }

      /**
       * Calculates performance for a given terrain & wheel diameter
       */
      function evaluateTerrain(params, crrBase, slopeDeg, terrainType) {
        const { motor, numMotors, voltage, wheelDiaMm, tireWidthMm, massKg } = params;
        const m = getScaledMotor(motor, voltage);
        const R = wheelDiaMm / 2000; // meters
        const theta = (slopeDeg * Math.PI) / 180;

        // Effective Crr adjusted by wheel diameter and tire width
        let crr = crrBase;
        if (terrainType === 'carpet') {
          crr = crrBase * Math.pow(67 / wheelDiaMm, 0.35);
        } else if (terrainType === 'grass_short') {
          // Larger wheel rolls much easier over grass; wider tire reduces sinkage
          crr = crrBase * Math.pow(67 / wheelDiaMm, 0.55) * (1 - (tireWidthMm - 26) * 0.004);
        } else if (terrainType === 'grass_tall') {
          // Tall grass (50mm): if clearance is very low, drag increases sharply
          const clearanceMm = Math.max(8, wheelDiaMm * 0.36);
          const dragFactor = clearanceMm < 35 ? 1 + (35 - clearanceMm) * 0.035 : 1.0;
          crr = crrBase * Math.pow(67 / wheelDiaMm, 0.6) * dragFactor * (1 - (tireWidthMm - 26) * 0.005);
        }
        crr = Math.max(0.015, crr);

        // Total resisting force (N)
        const fRes = massKg * G * (crr * Math.cos(theta) + Math.sin(theta));
        // Required torque per motor (N·m)
        const torqueReq = (fRes * R) / numMotors;
        // Load ratio (0 to 1+)
        const loadRatio = torqueReq / m.torqueStallNm;

        // Grip limit check on slope
        const mu = numMotors === 4 ? 0.78 : 0.42;
        const maxGripForce = massKg * G * Math.cos(theta) * mu;
        const gripExceeded = fRes > maxGripForce && slopeDeg > 0;

        let omega = 0;
        let currentPerMotorA = m.iStallA;
        let stalled = false;

        if (loadRatio >= 0.98 || gripExceeded) {
          stalled = true;
          omega = 0;
          currentPerMotorA = gripExceeded ? m.iNoLoadA + (m.iStallA - m.iNoLoadA) * Math.min(0.95, loadRatio) : m.iStallA;
        } else {
          omega = m.omegaNoLoad * (1 - loadRatio);
          currentPerMotorA = m.iNoLoadA + (m.iStallA - m.iNoLoadA) * loadRatio;
        }

        const speedMs = omega * R;
        const speedKmh = speedMs * 3.6;
        const pElecPerMotor = voltage * currentPerMotorA;
        const pElecTotal = pElecPerMotor * numMotors;
        const pMecaPerMotor = stalled ? 0 : torqueReq * omega;
        const pMecaTotal = pMecaPerMotor * numMotors;
        const efficiencyPct = pElecTotal > 0 ? Math.min(85, (pMecaTotal / pElecTotal) * 100) : 0;

        // Status classification
        let status = 'Fluide';
        if (stalled) {
          status = 'Bloqué';
        } else if (loadRatio > 0.55 || speedKmh < 0.8) {
          status = 'Force / Lent';
        }

        return {
          speedMs,
          speedKmh,
          currentPerMotorMa: currentPerMotorA * 1000,
          currentTotalA: currentPerMotorA * numMotors,
          pElecPerMotor,
          pElecTotal,
          pMecaTotal,
          efficiencyPct,
          loadPct: Math.min(100, Math.round(loadRatio * 100)),
          stalled,
          status
        };
      }

      /**
       * Computes max climbable slope (deg & %) and max step height (mm)
       */
      function computeClimbingLimits(params) {
        const { motor, numMotors, voltage, wheelDiaMm, massKg } = params;
        const m = getScaledMotor(motor, voltage);
        const R = wheelDiaMm / 2000;
        const crr = 0.035; // ramp surface
        const mu = numMotors === 4 ? 0.78 : 0.42;

        // Binary search / iterate angle from 0 to 50 deg
        let maxDeg = 0;
        for (let deg = 1; deg <= 50; deg += 0.5) {
          const rad = (deg * Math.PI) / 180;
          const fReq = massKg * G * (crr * Math.cos(rad) + Math.sin(rad));
          const fMotorMax = (numMotors * m.torqueStallNm * 0.85) / R; // 85% stall usable
          const fGripMax = massKg * G * Math.cos(rad) * mu;
          if (fReq <= fMotorMax && fReq <= fGripMax) {
            maxDeg = deg;
          } else {
            break;
          }
        }
        const maxPct = Math.round(Math.tan((maxDeg * Math.PI) / 180) * 100);

        // Max step obstacle height (mm)
        // Geometric + torque limit: 4WD can climb up to ~38% of radius if torque allows, 2WD ~22%
        const radiusMm = wheelDiaMm / 2;
        const fPeakTotal = (numMotors * m.torqueStallNm) / R;
        const torqueWeightRatio = fPeakTotal / (massKg * G);
        const driveFactor = numMotors === 4 ? 0.42 : 0.22;
        const stepMm = Math.round(
          Math.min(radiusMm * driveFactor, radiusMm * 0.35 * Math.min(1.4, torqueWeightRatio))
        );

        return {
          maxSlopeDeg: Math.round(maxDeg),
          maxSlopePct: maxPct,
          maxStepMm: Math.max(2, stepMm)
        };
      }

      // =========================================================
      // 5. UI UPDATE FUNCTIONS
      // =========================================================

      function setBadgeStyle(badgeEl, status) {
        badgeEl.textContent = status;
        badgeEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ';
        if (status === 'Fluide') {
          badgeEl.className += 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
        } else if (status === 'Force / Lent') {
          badgeEl.className += 'bg-amber-500/15 text-amber-400 border-amber-500/30';
        } else {
          badgeEl.className += 'bg-rose-500/15 text-rose-400 border-rose-500/30';
        }
      }

      function updateTerrainCard(prefix, res) {
        const badge = document.getElementById('badge' + prefix);
        setBadgeStyle(badge, res.status);

        document.getElementById(prefix.toLowerCase() + 'Speed').textContent =
          res.stalled ? '0.00 km/h' : res.speedKmh.toFixed(2) + ' km/h';
        document.getElementById(prefix.toLowerCase() + 'Ms').textContent =
          res.stalled ? '0.00 m/s' : res.speedMs.toFixed(2) + ' m/s';
        document.getElementById(prefix.toLowerCase() + 'Current').textContent =
          Math.round(res.currentPerMotorMa) + ' mA';
        document.getElementById(prefix.toLowerCase() + 'Power').textContent =
          res.pElecTotal.toFixed(1) + ' W tot';

        const loadEl = document.getElementById(prefix.toLowerCase() + 'Load');
        const barEl = document.getElementById(prefix.toLowerCase() + 'LoadBar');
        loadEl.textContent = res.loadPct + '%';
        barEl.style.width = res.loadPct + '%';

        const colorClass =
          res.loadPct > 75 ? 'text-rose-400' : res.loadPct > 45 ? 'text-amber-400' : 'text-emerald-400';
        const barClass =
          res.loadPct > 75 ? 'bg-rose-500' : res.loadPct > 45 ? 'bg-amber-400' : 'bg-emerald-400';
        loadEl.className = 'font-bold ' + colorClass;
        barEl.className = 'h-full transition-all duration-200 ' + barClass;
      }

      function updateSchematic(limits) {
        const dia = state.wheelDiaMm;
        const rPx = dia / 2; // 1 mm = 1 px in SVG viewBox (67mm -> r=33.5px)
        const groundY = 142;
        const wheelCy = groundY - rPx;

        // Update real wheels
        [el.realWheelRear, el.realWheelFront].forEach((g, idx) => {
          const cx = idx === 0 ? 235 : 405;
          const outer = g.children[0];
          const rim = g.children[1];
          const hub = g.children[2];
          outer.setAttribute('cy', wheelCy);
          outer.setAttribute('r', Math.max(16, rPx - 2.5));
          rim.setAttribute('cy', wheelCy);
          rim.setAttribute('r', Math.max(9, rPx * 0.54));
          hub.setAttribute('cy', wheelCy);
        });

        // Move chassis vertically with wheel center
        const deltaY = wheelCy - 108.5;
        el.svgChassisGroup.setAttribute('transform', `translate(0, ${deltaY})`);

        // Ground clearance (approximate: chassis bottom at y=96+deltaY)
        const chassisBottomY = 96 + deltaY;
        const clearanceMm = Math.max(6, Math.round(groundY - chassisBottomY));
        el.schematicClearance.textContent = clearanceMm + ' mm';
        el.schematicMaxSlope.textContent = `${limits.maxSlopeDeg}° (${limits.maxSlopePct}%)`;
        el.schematicMaxStep.textContent = limits.maxStepMm + ' mm';

        el.clearanceLine.setAttribute('y1', chassisBottomY);
        el.clearanceText.setAttribute('y', (chassisBottomY + groundY) / 2 + 4);
        el.clearanceText.textContent = clearanceMm + ' mm';
        el.wheelDiaSvgText.textContent = `Ø ${dia} mm`;
      }

      function updateGrassVisualScale() {
        // Draw grass blades scaled relative to wheel diameter
        const container = document.getElementById('grassBlades');
        container.innerHTML = '';
        const grassMm = state.grassMode === 'short' ? 20 : 50;
        // Wheel visual diameter in card SVG is 26px -> represents state.wheelDiaMm
        const pxPerMm = 26 / state.wheelDiaMm;
        const bladeHeightPx = Math.min(48, Math.max(6, grassMm * pxPerMm));

        for (let x = 4; x < 320; x += 9) {
          const h = bladeHeightPx * (0.75 + ((x * 17) % 10) * 0.04);
          const lean = ((x % 3) - 1) * 4;
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', `M ${x} 78 Q ${x + lean} ${78 - h * 0.6} ${x + lean * 1.4} ${78 - h}`);
          path.setAttribute('stroke', state.grassMode === 'short' ? '#22c55e' : '#16a34a');
          path.setAttribute('stroke-width', '1.8');
          path.setAttribute('fill', 'none');
          path.setAttribute('opacity', '0.85');
          container.appendChild(path);
        }
      }

      function updateAll() {
        const mScaled = getScaledMotor(state.motor, state.voltage);
        const R = state.wheelDiaMm / 2000;

        // Header summary
        el.headerSummaryBadge.textContent = `${state.numMotors}× ${state.motor.shortName || 'Perso'} • ${state.voltage.toFixed(1)}V • Ø${state.wheelDiaMm}mm`;

        // Motor specs summary
        el.specRpm.textContent = Math.round(mScaled.rpmNoLoad) + ' rpm';
        el.specStallTorque.textContent = (mScaled.torqueStallNm / KGCM_TO_NM).toFixed(2) + ' kg·cm';
        el.specStallCurrent.textContent = Math.round(mScaled.iStallA * 1000) + ' mA';

        // Voltage note
        const vPct = Math.round((state.voltage / state.motor.vNom) * 100);
        el.voltageNote.textContent = `${vPct}% tension nominale`;
        el.voltageNote.className =
          vPct > 115 ? 'text-amber-400 font-semibold' : vPct < 75 ? 'text-rose-400' : 'text-slate-400';

        // Steering hint
        if (state.steering === 'skid') {
          if (state.tireWidthMm > 32) {
            el.steeringHint.textContent =
              `Attention : pneus de ${state.tireWidthMm} mm en direction différentielle → fort ripage en virage (+30 à +50% de courant en rotation).`;
            el.steeringHint.className =
              'text-[11px] text-amber-300 leading-relaxed bg-amber-500/10 rounded-lg p-2.5 border border-amber-500/30';
          } else {
            el.steeringHint.textContent =
              `Direction différentielle avec pneus de ${state.tireWidthMm} mm : bon compromis pour pivoter sans trop forcer sur les moteurs.`;
            el.steeringHint.className =
              'text-[11px] text-slate-400 leading-relaxed bg-slate-950/70 rounded-lg p-2.5 border border-slate-800/80';
          }
        } else {
          el.steeringHint.textContent =
            'Direction avant (Ackermann) : aucun ripage en virage, vous pouvez utiliser des pneus larges sans pénalité de courant.';
          el.steeringHint.className =
            'text-[11px] text-emerald-300/90 leading-relaxed bg-emerald-500/10 rounded-lg p-2.5 border border-emerald-500/30';
        }

        // Evaluate 4 Terrains
        const resFlat = evaluateTerrain(state, 0.025, 0, 'flat');
        const resCarpet = evaluateTerrain(state, 0.09, 0, 'carpet');
        const grassCrr = state.grassMode === 'short' ? 0.16 : 0.28;
        const grassType = state.grassMode === 'short' ? 'grass_short' : 'grass_tall';
        const resGrass = evaluateTerrain(state, grassCrr, 0, grassType);
        const resSlope = evaluateTerrain(state, 0.035, state.testSlopeDeg, 'flat');

        const limits = computeClimbingLimits(state);

        // Update KPI Banner
        const noLoadKmh = mScaled.omegaNoLoad * R * 3.6;
        el.kpiNoLoadSpeed.textContent = `Vide: ${noLoadKmh.toFixed(2)} km/h`;
        el.kpiFlatKmh.textContent = resFlat.speedKmh.toFixed(2);
        el.kpiFlatMs.textContent = `${resFlat.speedMs.toFixed(2)} m/s`;

        // Compare vs 4x TT Yellow 6V on 67mm (~2.35 km/h flat)
        const refFlatKmh = 2.35;
        const deltaPct = Math.round(((resFlat.speedKmh - refFlatKmh) / refFlatKmh) * 100);
        el.kpiSpeedDelta.textContent = `${deltaPct >= 0 ? '+' : ''}${deltaPct}% vs TT 67mm`;
        el.kpiSpeedDelta.className = deltaPct >= 0 ? 'text-emerald-400' : 'text-amber-400';

        // Traction forces
        const fContN = (state.numMotors * mScaled.torqueNomNm) / R;
        const fPeakN = (state.numMotors * mScaled.torqueStallNm) / R;
        el.kpiMotorCountLabel.textContent = `${state.numMotors} moteurs`;
        el.kpiTractionContN.textContent = fContN.toFixed(2);
        el.kpiTractionContKg.textContent = `~${(fContN / G).toFixed(2)} kgf`;
        el.kpiTractionPeak.textContent = `Pic: ${fPeakN.toFixed(1)} N (${(fPeakN / G).toFixed(1)} kgf)`;

        // Power & Efficiency (Flat)
        el.kpiPelecTotal.textContent = resFlat.pElecTotal.toFixed(1);
        el.kpiPmecaTotal.textContent = resFlat.pMecaTotal.toFixed(1);
        el.kpiEffBadge.textContent = `Rend. ${Math.round(resFlat.efficiencyPct)}%`;
        el.kpiEffBar.style.width = `${Math.min(100, Math.round(resFlat.efficiencyPct))}%`;
        el.kpiCurrentCruise.textContent = `${Math.round(resFlat.currentPerMotorMa)} mA/mot (${resFlat.currentTotalA.toFixed(2)} A tot)`;
        const stallTotalA = mScaled.iStallA * state.numMotors;
        el.kpiCurrentPeak.textContent = `Blocage: ${stallTotalA.toFixed(1)} A`;

        // Update Schematic
        updateSchematic(limits);

        // Update Terrain Cards
        updateTerrainCard('Flat', resFlat);
        updateTerrainCard('Carpet', resCarpet);
        updateTerrainCard('Grass', resGrass);
        updateTerrainCard('Slope', resSlope);

        // Update Slope SVG tilt & labels
        el.slopeRampGroup.setAttribute('transform', `rotate(${-state.testSlopeDeg}, 160, 72)`);
        const slopePct = Math.round(Math.tan((state.testSlopeDeg * Math.PI) / 180) * 100);
        el.slopeTestVal.textContent = `${state.testSlopeDeg}° (${slopePct}%)`;
        el.svgMaxSlopeLabel.textContent = `Max: ${limits.maxSlopeDeg}° (${limits.maxSlopePct}%)`;
        el.svgMaxStepLabel.textContent = `Marche: ${limits.maxStepMm} mm`;

        // Update Grass visual blades
        updateGrassVisualScale();

        // Update animation velocities
        animState.flatMs = resFlat.stalled ? 0 : resFlat.speedMs;
        animState.carpetMs = resCarpet.stalled ? 0 : resCarpet.speedMs;
        animState.grassMs = resGrass.stalled ? 0 : resGrass.speedMs;
        animState.slopeMs = resSlope.stalled ? 0 : resSlope.speedMs;

        // Redraw Chart
        drawChart();
      }

      // =========================================================
      // 6. INTERACTIVE CANVAS CHART
      // =========================================================
      function drawChart() {
        const canvas = el.perfChartCanvas;
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);

        const W = rect.width;
        const H = rect.height;
        const pad = { top: 20, right: 44, bottom: 32, left: 44 };
        const plotW = W - pad.left - pad.right;
        const plotH = H - pad.top - pad.bottom;

        ctx.clearRect(0, 0, W, H);

        // Sample data from 45mm to 140mm
        const minDia = 45;
        const maxDia = 140;
        const points = [];
        let maxSpeed = 6; // minimum y-axis scale for km/h
        const maxSlopeScale = 45; // degrees

        const grassCrr = state.grassMode === 'short' ? 0.16 : 0.28;
        const grassType = state.grassMode === 'short' ? 'grass_short' : 'grass_tall';

        for (let d = minDia; d <= maxDia; d += 2.5) {
          const p = { ...state, wheelDiaMm: d };
          const flat = evaluateTerrain(p, 0.025, 0, 'flat');
          const grass = evaluateTerrain(p, grassCrr, 0, grassType);
          const lim = computeClimbingLimits(p);
          if (flat.speedKmh > maxSpeed) maxSpeed = Math.ceil(flat.speedKmh + 1);
          points.push({
            d,
            flatKmh: flat.speedKmh,
            grassKmh: grass.speedKmh,
            maxSlope: lim.maxSlopeDeg
          });
        }

        const xOf = (d) => pad.left + ((d - minDia) / (maxDia - minDia)) * plotW;
        const ySpeed = (v) => pad.top + plotH - (v / maxSpeed) * plotH;
        const ySlope = (deg) => pad.top + plotH - (Math.min(maxSlopeScale, deg) / maxSlopeScale) * plotH;

        // 1. Sweet spot shaded zone (85mm - 100mm)
        const sx1 = xOf(85);
        const sx2 = xOf(100);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.fillRect(sx1, pad.top, sx2 - sx1, plotH);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx1, pad.top);
        ctx.lineTo(sx1, pad.top + plotH);
        ctx.moveTo(sx2, pad.top);
        ctx.lineTo(sx2, pad.top + plotH);
        ctx.stroke();
        ctx.setLineDash([]);

        // Sweet spot label
        ctx.fillStyle = '#34d399';
        ctx.font = '600 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('OPTIMAL', (sx1 + sx2) / 2, pad.top + 12);

        // 2. Horizontal grid lines & Y-axes
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1;
        ctx.font = '10px JetBrains Mono, monospace';
        const steps = 4;
        for (let i = 0; i <= steps; i++) {
          const y = pad.top + (plotH / steps) * i;
          ctx.beginPath();
          ctx.moveTo(pad.left, y);
          ctx.lineTo(pad.left + plotW, y);
          ctx.stroke();

          // Left Y-axis (km/h)
          const spdVal = (maxSpeed * (1 - i / steps)).toFixed(1);
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'right';
          ctx.fillText(spdVal, pad.left - 6, y + 3);

          // Right Y-axis (deg)
          const degVal = Math.round(maxSlopeScale * (1 - i / steps)) + '°';
          ctx.fillStyle = '#fbbf24';
          ctx.textAlign = 'left';
          ctx.fillText(degVal, pad.left + plotW + 6, y + 3);
        }

        // X-axis ticks
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'center';
        [50, 67, 85, 100, 120, 140].forEach((d) => {
          const x = xOf(d);
          ctx.fillText(d + 'mm', x, H - 10);
        });

        // Axis titles
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.fillText('km/h', 4, 12);
        ctx.fillStyle = '#fbbf24';
        ctx.textAlign = 'right';
        ctx.fillText('Pente °', W - 4, 12);

        // 3. Draw curves
        function drawLine(getter, yFn, color) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          points.forEach((pt, idx) => {
            const x = xOf(pt.d);
            const y = yFn(getter(pt));
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }

        drawLine((p) => p.flatKmh, ySpeed, '#22d3ee');
        drawLine((p) => p.grassKmh, ySpeed, '#34d399');
        drawLine((p) => p.maxSlope, ySlope, '#fbbf24');

        // 4. Current wheel diameter vertical marker
        const curX = xOf(state.wheelDiaMm);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(curX, pad.top);
        ctx.lineTo(curX, pad.top + plotH);
        ctx.stroke();
        ctx.setLineDash([]);

        // Marker badge
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.roundRect(curX - 22, pad.top + plotH - 20, 44, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#082f49';
        ctx.font = 'bold 10px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(state.wheelDiaMm + 'mm', curX, pad.top + plotH - 9);
      }

      // =========================================================
      // 7. SVG ANIMATION LOOP
      // =========================================================
      function initGroundDecorations() {
        // Flat floor tiles
        const flatG = document.getElementById('flatGround');
        for (let i = 0; i < 14; i++) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', i * 30);
          line.setAttribute('y1', '78');
          line.setAttribute('x2', i * 30 - 12);
          line.setAttribute('y2', '96');
          line.setAttribute('class', 'flat-tick');
          flatG.appendChild(line);
        }

        // Carpet fibers
        const carpetG = document.getElementById('carpetGround');
        for (let i = 0; i < 40; i++) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', i * 9);
          line.setAttribute('y1', '78');
          line.setAttribute('x2', i * 9 + 2);
          line.setAttribute('y2', '73');
          line.setAttribute('stroke', '#818cf8');
          line.setAttribute('stroke-width', '1.5');
          line.setAttribute('class', 'carpet-tick');
          carpetG.appendChild(line);
        }

        // Slope ramp ticks
        const slopeG = document.getElementById('slopeGroundTicks');
        for (let i = 0; i < 16; i++) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', i * 26 - 20);
          line.setAttribute('y1', '72');
          line.setAttribute('x2', i * 26 - 26);
          line.setAttribute('y2', '82');
          line.setAttribute('stroke', '#b45309');
          line.setAttribute('stroke-width', '1.5');
          line.setAttribute('class', 'slope-tick');
          slopeG.appendChild(line);
        }
      }

      function animateLoop(now) {
        const dt = Math.min(0.05, (now - animState.lastTime) / 1000);
        animState.lastTime = now;

        const pxPerMeter = 65; // visual speed scaling

        // Rotate wheels & scroll ground for each scene
        const scenes = [
          { key: 'flat', speed: animState.flatMs, w1: 'flatWheel1', w2: 'flatWheel2', cx1: 135, cx2: 185, cy: 64, tickClass: '.flat-tick', spacing: 30, count: 14 },
          { key: 'carpet', speed: animState.carpetMs, w1: 'carpetWheel1', w2: 'carpetWheel2', cx1: 135, cx2: 185, cy: 64, tickClass: '.carpet-tick', spacing: 9, count: 40 },
          { key: 'grass', speed: animState.grassMs, w1: 'grassWheel1', w2: 'grassWheel2', cx1: 135, cx2: 185, cy: 64, tickClass: null },
          { key: 'slope', speed: animState.slopeMs, w1: 'slopeWheel1', w2: 'slopeWheel2', cx1: 133, cx2: 181, cy: 59, tickClass: '.slope-tick', spacing: 26, count: 16 }
        ];

        scenes.forEach((s) => {
          const distPx = s.speed * pxPerMeter * dt;
          animState.offsets[s.key] = (animState.offsets[s.key] + distPx) % (s.spacing || 30);
          animState.angles[s.key] = (animState.angles[s.key] + distPx * 4.5) % 360;

          const w1 = document.getElementById(s.w1);
          const w2 = document.getElementById(s.w2);
          if (w1 && w2) {
            w1.setAttribute('transform', `translate(${s.cx1}, ${s.cy}) rotate(${animState.angles[s.key]})`);
            w2.setAttribute('transform', `translate(${s.cx2}, ${s.cy}) rotate(${animState.angles[s.key]})`);
          }

          if (s.tickClass) {
            const ticks = document.querySelectorAll(s.tickClass);
            const off = animState.offsets[s.key];
            ticks.forEach((t, idx) => {
              const x = idx * s.spacing - off;
              t.setAttribute('x1', x);
              t.setAttribute('x2', s.key === 'carpet' ? x + 2 : x - 8);
            });
          }
        });

        requestAnimationFrame(animateLoop);
      }

      // =========================================================
      // 8. EVENT LISTENERS
      // =========================================================
      el.motorPreset.addEventListener('change', (e) => {
        const key = e.target.value;
        state.presetKey = key;
        if (key === 'custom') {
          el.customMotorPanel.classList.remove('hidden');
          readCustomMotor();
        } else {
          el.customMotorPanel.classList.add('hidden');
          state.motor = { ...MOTOR_PRESETS[key] };
          state.voltage = state.motor.vNom;
          el.voltageSlider.value = state.voltage;
          el.voltageVal.textContent = state.voltage.toFixed(1) + ' V';
        }
        updateAll();
      });

      function readCustomMotor() {
        const vNom = Math.max(3, parseFloat(el.customVnom.value) || 12);
        const rpm = Math.max(10, parseFloat(el.customRpm.value) || 282);
        const stallT = Math.max(0.1, parseFloat(el.customStallTorque.value) || 1.7);
        const iNoLoad = Math.max(10, parseFloat(el.customNoLoadI.value) || 120);
        const iStall = Math.max(iNoLoad + 50, parseFloat(el.customStallI.value) || 1300);

        state.motor = {
          name: 'Moteur Personnalisé',
          shortName: 'Perso',
          vNom,
          rpmNoLoad: rpm,
          torqueNomKgCm: stallT * 0.3,
          torqueStallKgCm: stallT,
          iNoLoadMa: iNoLoad,
          iNomMa: iNoLoad + (iStall - iNoLoad) * 0.3,
          iStallMa: iStall
        };
      }

      [el.customVnom, el.customRpm, el.customStallTorque, el.customNoLoadI, el.customStallI].forEach((inp) => {
        inp.addEventListener('input', () => {
          if (state.presetKey === 'custom') {
            readCustomMotor();
            updateAll();
          }
        });
      });

      // 2WD / 4WD toggles
      function setDriveMode(n) {
        state.numMotors = n;
        const active = 'py-2 px-3 rounded-xl text-xs font-semibold border transition-all bg-cyan-500/15 border-cyan-500 text-cyan-300 shadow-sm shadow-cyan-500/20';
        const inactive = 'py-2 px-3 rounded-xl text-xs font-semibold border transition-all bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200';
        el.btn2WD.className = n === 2 ? active : inactive;
        el.btn4WD.className = n === 4 ? active : inactive;
        updateAll();
      }
      el.btn2WD.addEventListener('click', () => setDriveMode(2));
      el.btn4WD.addEventListener('click', () => setDriveMode(4));

      // Sliders
      el.voltageSlider.addEventListener('input', (e) => {
        state.voltage = parseFloat(e.target.value);
        el.voltageVal.textContent = state.voltage.toFixed(1) + ' V';
        updateAll();
      });

      function setWheelDia(d) {
        state.wheelDiaMm = d;
        el.wheelDiaSlider.value = d;
        el.wheelDiaVal.textContent = d + ' mm';
        document.querySelectorAll('.dia-preset').forEach((btn) => {
          const isMatch = parseInt(btn.dataset.dia, 10) === d;
          btn.className = isMatch
            ? 'dia-preset px-2 py-1 rounded-lg text-[11px] font-mono border border-cyan-500/60 bg-cyan-500/15 text-cyan-300 transition'
            : 'dia-preset px-2 py-1 rounded-lg text-[11px] font-mono border border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/60 transition';
        });
        updateAll();
      }
      el.wheelDiaSlider.addEventListener('input', (e) => setWheelDia(parseInt(e.target.value, 10)));
      document.querySelectorAll('.dia-preset').forEach((btn) => {
        btn.addEventListener('click', () => setWheelDia(parseInt(btn.dataset.dia, 10)));
      });

      el.tireWidthSlider.addEventListener('input', (e) => {
        state.tireWidthMm = parseInt(e.target.value, 10);
        el.tireWidthVal.textContent = state.tireWidthMm + ' mm';
        updateAll();
      });

      el.massSlider.addEventListener('input', (e) => {
        state.massKg = parseFloat(e.target.value);
        el.massVal.textContent = state.massKg.toFixed(2) + ' kg';
        updateAll();
      });

      // Steering toggles
      function setSteering(mode) {
        state.steering = mode;
        const active = 'py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all bg-cyan-500/15 border-cyan-500 text-cyan-300';
        const inactive = 'py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all bg-slate-950 border-slate-700 text-slate-400 hover:text-slate-200';
        el.btnSkid.className = mode === 'skid' ? active : inactive;
        el.btnAckermann.className = mode === 'ackermann' ? active : inactive;
        updateAll();
      }
      el.btnSkid.addEventListener('click', () => setSteering('skid'));
      el.btnAckermann.addEventListener('click', () => setSteering('ackermann'));

      // Grass toggles
      function setGrassMode(mode) {
        state.grassMode = mode;
        const active = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40';
        const inactive = 'px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-950 text-slate-400 border border-slate-700 hover:text-slate-200';
        el.btnGrassShort.className = mode === 'short' ? active : inactive;
        el.btnGrassTall.className = mode === 'tall' ? active : inactive;
        updateAll();
      }
      el.btnGrassShort.addEventListener('click', () => setGrassMode('short'));
      el.btnGrassTall.addEventListener('click', () => setGrassMode('tall'));

      // Slope test slider
      el.slopeTestSlider.addEventListener('input', (e) => {
        state.testSlopeDeg = parseInt(e.target.value, 10);
        updateAll();
      });

      // Reset button
      el.btnReset.addEventListener('click', () => {
        el.motorPreset.value = 'ga25_282';
        state.presetKey = 'ga25_282';
        el.customMotorPanel.classList.add('hidden');
        state.motor = { ...MOTOR_PRESETS.ga25_282 };
        state.voltage = 12.0;
        el.voltageSlider.value = 12.0;
        el.voltageVal.textContent = '12.0 V';
        state.tireWidthMm = 26;
        el.tireWidthSlider.value = 26;
        el.tireWidthVal.textContent = '26 mm';
        state.massKg = 1.6;
        el.massSlider.value = 1.6;
        el.massVal.textContent = '1.60 kg';
        state.testSlopeDeg = 15;
        el.slopeTestSlider.value = 15;
        setDriveMode(4);
        setSteering('skid');
        setGrassMode('short');
        setWheelDia(67);
      });

      // Resize listener for responsive canvas chart
      window.addEventListener('resize', () => drawChart());

      function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;
        const isServed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
        if (!isServed) return;

        navigator.serviceWorker.register('./sw.js').catch((error) => {
          console.warn('Echec enregistrement service worker:', error);
        });
      }

      // =========================================================
      // 9. INITIALIZATION
      // =========================================================
      window.onload = function () {
        initGroundDecorations();
        updateAll();
        requestAnimationFrame(animateLoop);
        registerServiceWorker();
      };
    })();
