        /**
         * État global du simulateur
         */
        const state = {
            capacityGb: 1000,      // 64, 128, 240, 512, 1000, 2000, 4000
            nand: 'tlc',           // 'tlc' | 'qlc'
            manualTbw: null,       // null = auto, sinon nombre en To
            hasDram: false,        // true | false
            profile: 'small',      // 'large' | 'mixed' | 'small'
            volumeTbYear: 10,      // 1 à 100 To/an
            fillPct: 70            // 10 à 95 %
        };

        /**
         * Configurations pré-enregistrées
         */
        const PRESETS = {
            fa100_1t: {
                capacityGb: 1000,
                nand: 'tlc',
                manualTbw: 600,
                hasDram: false,
                profile: 'small',
                volumeTbYear: 10,
                fillPct: 70
            },
            fa100_512: {
                capacityGb: 512,
                nand: 'tlc',
                manualTbw: 300,
                hasDram: false,
                profile: 'small',
                volumeTbYear: 10,
                fillPct: 90
            },
            kc3000_1t: {
                capacityGb: 1000,
                nand: 'tlc',
                manualTbw: 800,
                hasDram: true,
                profile: 'small',
                volumeTbYear: 10,
                fillPct: 70
            },
            pny_2t: {
                capacityGb: 2000,
                nand: 'tlc',
                manualTbw: 1200,
                hasDram: false,
                profile: 'mixed',
                volumeTbYear: 2.5,
                fillPct: 20
            }
        };

        // Références DOM
        const dom = {
            capBtns: document.querySelectorAll('.cap-btn'),
            nandBtns: document.querySelectorAll('.nand-btn'),
            manualTbwInput: document.getElementById('manual-tbw'),
            resetTbwBtn: document.getElementById('reset-tbw-btn'),
            tbwHint: document.getElementById('tbw-hint'),
            btnDramYes: document.getElementById('btn-dram-yes'),
            btnDramNo: document.getElementById('btn-dram-no'),
            profileBtns: document.querySelectorAll('.profile-btn'),
            volumeSlider: document.getElementById('volume-slider'),
            volumeDisplay: document.getElementById('volume-display'),
            volumeDaily: document.getElementById('volume-daily'),
            fillSlider: document.getElementById('fill-slider'),
            fillDisplay: document.getElementById('fill-display'),
            freeSpaceInline: document.getElementById('free-space-inline'),
            fillWarning: document.getElementById('fill-warning'),
            // Résultats
            resultCard: document.getElementById('result-card'),
            resultGlow: document.getElementById('result-glow'),
            lifespanValue: document.getElementById('lifespan-value'),
            lifespanUnit: document.getElementById('lifespan-unit'),
            statusBadge: document.getElementById('status-badge'),
            lifespanNote: document.getElementById('lifespan-note'),
            metricWaf: document.getElementById('metric-waf'),
            metricNandWrites: document.getElementById('metric-nand-writes'),
            metricTbw: document.getElementById('metric-tbw'),
            metricFree: document.getElementById('metric-free'),
            adviceList: document.getElementById('advice-list'),
            // Graphique SVG
            chartArea: document.getElementById('chart-area'),
            chartLine: document.getElementById('chart-line'),
            chartMarkerLine: document.getElementById('chart-marker-line'),
            chartMarkerHalo: document.getElementById('chart-marker-halo'),
            chartMarkerDot: document.getElementById('chart-marker-dot'),
            chartTooltipBg: document.getElementById('chart-tooltip-bg'),
            chartTooltipText: document.getElementById('chart-tooltip-text'),
            // Presets
            presetBtns: document.querySelectorAll('.preset-btn')
        };

        /**
         * Calcule le TBW estimé si non forcé manuellement
         */
        function getEffectiveTbw() {
            if (state.manualTbw !== null && !isNaN(state.manualTbw) && state.manualTbw > 0) {
                return state.manualTbw;
            }
            const tbPerTb = state.nand === 'tlc' ? 600 : 240;
            return Math.round((state.capacityGb / 1000) * tbPerTb);
        }

        /**
         * Calcule le multiplicateur de remplissage (courbe réaliste du garbage collection avec ~7% d'OP usine)
         * @param {number} fillPct - Pourcentage de remplissage (10 à 95)
         */
        function getFillMultiplier(fillPct) {
            return 1 + 0.002 * fillPct + 0.75 * Math.pow(Math.max(0, (fillPct - 55) / 30), 2.4);
        }

        /**
         * Calcule le WAF total et la durée de vie pour un taux de remplissage donné
         */
        function computeMetrics(fillPctOverride = state.fillPct) {
            // 1. WAF de base selon le profil
            const baseWafMap = { large: 1.2, mixed: 2.0, small: 3.2 };
            const baseWaf = baseWafMap[state.profile];

            // 2. Multiplicateur DRAM
            const dramMultMap = { large: 1.05, mixed: 1.15, small: 1.30 };
            const dramMult = state.hasDram ? 1.0 : dramMultMap[state.profile];

            // 3. Multiplicateur de remplissage
            const fillMult = getFillMultiplier(fillPctOverride);

            // WAF total
            const totalWaf = baseWaf * dramMult * fillMult;

            // Écritures NAND réelles / an
            const nandWritesPerYear = state.volumeTbYear * totalWaf;

            // TBW & Durée de vie
            const tbw = getEffectiveTbw();
            const years = tbw / nandWritesPerYear;

            return {
                totalWaf,
                nandWritesPerYear,
                tbw,
                years
            };
        }

        /**
         * Formate un nombre à la française (virgule)
         */
        function fmtNum(val, decimals = 1) {
            return val.toLocaleString('fr-FR', {
                minimumFractionDigits: decimals,
                maximumFractionDigits: decimals
            });
        }

        /**
         * Met à jour le graphique SVG dynamique
         */
        function updateChart(currentYears) {
            const xMin = 45, xMax = 520;
            const yTop = 18, yBottom = 170;
            const maxYearsChart = 25;

            const fillToX = (p) => xMin + ((p - 10) / (95 - 10)) * (xMax - xMin);
            const yearsToY = (y) => {
                const clamped = Math.min(Math.max(y, 0), maxYearsChart);
                return yBottom - (clamped / maxYearsChart) * (yBottom - yTop);
            };

            let linePath = '';
            let areaPath = '';

            for (let p = 10; p <= 95; p += 1) {
                const m = computeMetrics(p);
                const x = fillToX(p);
                const y = yearsToY(m.years);
                if (p === 10) {
                    linePath += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
                    areaPath += `M ${x.toFixed(1)} ${yBottom} L ${x.toFixed(1)} ${y.toFixed(1)}`;
                } else {
                    linePath += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    areaPath += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
                }
            }
            areaPath += ` L ${xMax} ${yBottom} Z`;

            dom.chartLine.setAttribute('d', linePath);
            dom.chartArea.setAttribute('d', areaPath);

            // Position du marqueur actuel
            const cx = fillToX(state.fillPct);
            const cy = yearsToY(currentYears);

            let markerColor = '#34d399'; // vert
            if (currentYears < 4) markerColor = '#fb7185'; // rouge
            else if (currentYears < 8) markerColor = '#fbbf24'; // orange

            dom.chartMarkerLine.setAttribute('x1', cx);
            dom.chartMarkerLine.setAttribute('x2', cx);
            dom.chartMarkerHalo.setAttribute('cx', cx);
            dom.chartMarkerHalo.setAttribute('cy', cy);
            dom.chartMarkerHalo.setAttribute('fill', markerColor);
            dom.chartMarkerDot.setAttribute('cx', cx);
            dom.chartMarkerDot.setAttribute('cy', cy);
            dom.chartMarkerDot.setAttribute('fill', markerColor);

            // Position du tooltip (éviter de sortir des bords)
            const tooltipWidth = 84;
            let tx = cx - tooltipWidth / 2;
            if (tx < xMin) tx = xMin;
            if (tx + tooltipWidth > xMax) tx = xMax - tooltipWidth;

            let ty = cy - 30;
            if (ty < 4) ty = cy + 12;

            dom.chartTooltipBg.setAttribute('x', tx);
            dom.chartTooltipBg.setAttribute('y', ty);
            dom.chartTooltipBg.setAttribute('width', tooltipWidth);
            dom.chartTooltipBg.setAttribute('stroke', markerColor);

            const labelText = currentYears >= 50 ? '> 50 ans' : `${fmtNum(currentYears, 1)} ans`;
            dom.chartTooltipText.setAttribute('x', tx + tooltipWidth / 2);
            dom.chartTooltipText.setAttribute('y', ty + 14.5);
            dom.chartTooltipText.textContent = labelText;
        }

        /**
         * Génère les conseils contextuels selon les paramètres actuels
         */
        function updateAdvice(metrics) {
            const tips = [];

            if (state.nand === 'qlc' && state.profile === 'small') {
                tips.push({
                    type: 'danger',
                    text: '<strong>Mémoire QLC déconseillée sur petits fichiers :</strong> Sous Proxmox/VM, la QLC subit de fortes chutes de débit dès saturation du cache pSLC et une usure rapide. Privilégiez impérativement de la <strong>3D TLC</strong>.'
                });
            }

            if (state.fillPct > 85) {
                tips.push({
                    type: 'danger',
                    text: '<strong>Disque trop rempli (&gt; 85 %) :</strong> Laissez idéalement au moins 20 % d\'espace libre (ou passez à la capacité supérieure) pour éviter l\'explosion du WAF et garder de la marge pour les snapshots LVM-Thin.'
                });
            }

            if (!state.hasDram && state.profile === 'small') {
                tips.push({
                    type: 'info',
                    text: '<strong>Sans DRAM sur VM/BDD :</strong> Restez en <code>ext4 + LVM-Thin</code> (évitez ZFS sur ce disque) et utilisez votre RAM libre (<code>log2ram</code>, <code>noatime</code>) pour réduire les micro-écritures.'
                });
            }

            if (metrics.years >= 15) {
                tips.push({
                    type: 'success',
                    text: '<strong>Usure NAND négligeable :</strong> À ce rythme, le contrôleur électronique ou l\'obsolescence matérielle auront raison du SSD bien avant l\'épuisement de ses cellules mémoire.'
                });
            } else if (metrics.years < 4) {
                tips.push({
                    type: 'warning',
                    text: '<strong>Durée de vie courte (&lt; 4 ans) :</strong> Envisagez de doubler la capacité du SSD (ex: passer à 1 To ou 2 To) : cela double le TBW et réduit fortement le WAF en libérant de l\'espace.'
                });
            }

            if (tips.length === 0) {
                tips.push({
                    type: 'success',
                    text: '<strong>Configuration équilibrée :</strong> Pensez à activer le TRIM (<code>discard</code>) sur vos disques virtuels Proxmox et à planifier des sauvegardes régulières vers un autre stockage.'
                });
            }

            const iconMap = {
                danger: '<span class="w-2 h-2 rounded-full bg-rose-400 shrink-0 mt-1.5"></span>',
                warning: '<span class="w-2 h-2 rounded-full bg-amber-400 shrink-0 mt-1.5"></span>',
                info: '<span class="w-2 h-2 rounded-full bg-sky-400 shrink-0 mt-1.5"></span>',
                success: '<span class="w-2 h-2 rounded-full bg-emerald-400 shrink-0 mt-1.5"></span>'
            };

            dom.adviceList.innerHTML = tips.map(t => `
                <li class="flex items-start gap-2.5 leading-relaxed">
                    ${iconMap[t.type]}
                    <span>${t.text}</span>
                </li>
            `).join('');
        }

        /**
         * Met à jour toute l'interface utilisateur
         */
        function render() {
            // 1. Styles des boutons de capacité
            dom.capBtns.forEach(btn => {
                const isActive = Number(btn.dataset.cap) === state.capacityGb;
                btn.className = isActive
                    ? 'cap-btn py-2 px-1 rounded-xl text-xs sm:text-sm font-semibold border border-sky-500 bg-sky-500/20 text-sky-300 shadow-sm transition-all'
                    : 'cap-btn py-2 px-1 rounded-xl text-xs sm:text-sm font-semibold border border-slate-700/80 bg-slate-800/50 text-slate-300 hover:bg-slate-800 transition-all';
            });

            // 2. Styles des boutons NAND
            dom.nandBtns.forEach(btn => {
                const isActive = btn.dataset.nand === state.nand;
                btn.className = isActive
                    ? 'nand-btn py-2.5 px-3 rounded-xl text-sm font-semibold border border-sky-500 bg-sky-500/20 text-sky-300 transition-all'
                    : 'nand-btn py-2.5 px-3 rounded-xl text-sm font-semibold border border-slate-700/80 bg-slate-800/50 text-slate-300 hover:bg-slate-800 transition-all';
            });

            // 3. Champ TBW manuel
            if (state.manualTbw !== null) {
                dom.resetTbwBtn.classList.remove('hidden');
                dom.tbwHint.textContent = 'Valeur personnalisée active';
                if (document.activeElement !== dom.manualTbwInput) {
                    dom.manualTbwInput.value = state.manualTbw;
                }
            } else {
                dom.resetTbwBtn.classList.add('hidden');
                const autoTbw = getEffectiveTbw();
                dom.tbwHint.textContent = `Auto : ${autoTbw} To (${state.nand.toUpperCase()})`;
                if (document.activeElement !== dom.manualTbwInput) {
                    dom.manualTbwInput.value = '';
                    dom.manualTbwInput.placeholder = `${autoTbw} (auto)`;
                }
            }

            // 4. Boutons DRAM
            const activeDramClass = 'dram-btn py-2 px-3 rounded-lg text-sm font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/40 transition-all';
            const inactiveDramClass = 'dram-btn py-2 px-3 rounded-lg text-sm font-semibold text-slate-400 hover:text-slate-200 border border-transparent transition-all';
            dom.btnDramYes.className = state.hasDram ? activeDramClass : inactiveDramClass;
            dom.btnDramNo.className = !state.hasDram ? activeDramClass : inactiveDramClass;

            // 5. Boutons Profil
            dom.profileBtns.forEach(btn => {
                const isActive = btn.dataset.profile === state.profile;
                btn.className = isActive
                    ? 'profile-btn p-3 rounded-xl text-left border border-sky-500 bg-sky-500/20 text-sky-200 transition-all'
                    : 'profile-btn p-3 rounded-xl text-left border border-slate-700/80 bg-slate-800/50 text-slate-300 hover:bg-slate-800 transition-all';
            });

            // 6. Sliders & labels
            dom.volumeSlider.value = state.volumeTbYear;
            dom.volumeDisplay.textContent = state.volumeTbYear < 1
                ? `${Math.round(state.volumeTbYear * 1000)} Go/an`
                : `${fmtNum(state.volumeTbYear, state.volumeTbYear % 1 === 0 ? 0 : 1)} To/an`;
            const gbPerDay = (state.volumeTbYear * 1000) / 365;
            dom.volumeDaily.textContent = `(~${fmtNum(gbPerDay, 1)} Go/jour)`;

            dom.fillSlider.value = state.fillPct;
            const freeGb = Math.round(state.capacityGb * (1 - state.fillPct / 100));
            dom.fillDisplay.textContent = `${state.fillPct} %`;
            dom.freeSpaceInline.textContent = `(${freeGb} Go libres)`;

            if (state.fillPct > 85) {
                dom.fillDisplay.className = 'text-base font-bold text-rose-400';
                dom.fillSlider.classList.add('slider-danger');
                dom.fillWarning.classList.remove('hidden');
            } else {
                dom.fillDisplay.className = 'text-base font-bold text-sky-400';
                dom.fillSlider.classList.remove('slider-danger');
                dom.fillWarning.classList.add('hidden');
            }

            // 7. Calculs & Affichage résultats
            const metrics = computeMetrics();
            const years = metrics.years;

            if (years >= 50) {
                dom.lifespanValue.textContent = '> 50';
            } else {
                dom.lifespanValue.textContent = fmtNum(years, 1);
            }
            dom.lifespanUnit.textContent = years < 2 ? 'an' : 'ans';

            // Code couleur selon la durée de vie (< 4 rouge, 4-8 orange, > 8 vert)
            if (years < 4) {
                dom.resultCard.className = 'rounded-2xl p-6 border transition-all duration-300 bg-slate-900/90 border-rose-500/40 shadow-xl relative overflow-hidden';
                dom.resultGlow.className = 'absolute -top-24 -right-24 w-56 h-56 rounded-full blur-3xl opacity-20 bg-rose-500 pointer-events-none transition-colors duration-300';
                dom.lifespanValue.className = 'text-4xl sm:text-5xl font-extrabold tracking-tight text-rose-400';
                dom.statusBadge.className = 'px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide bg-rose-500/15 text-rose-400 border border-rose-500/30';
                dom.statusBadge.textContent = 'Risqué';
                dom.lifespanNote.textContent = 'Usure rapide attendue : la mémoire NAND risque d\'atteindre sa limite officielle en moins de 4 ans.';
            } else if (years < 8) {
                dom.resultCard.className = 'rounded-2xl p-6 border transition-all duration-300 bg-slate-900/90 border-amber-500/40 shadow-xl relative overflow-hidden';
                dom.resultGlow.className = 'absolute -top-24 -right-24 w-56 h-56 rounded-full blur-3xl opacity-20 bg-amber-500 pointer-events-none transition-colors duration-300';
                dom.lifespanValue.className = 'text-4xl sm:text-5xl font-extrabold tracking-tight text-amber-400';
                dom.statusBadge.className = 'px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide bg-amber-500/15 text-amber-400 border border-amber-500/30';
                dom.statusBadge.textContent = 'Correct';
                dom.lifespanNote.textContent = 'Durée de vie raisonnable (4 à 8 ans), mais surveillez l\'usure SMART et gardez de l\'espace libre.';
            } else {
                dom.resultCard.className = 'rounded-2xl p-6 border transition-all duration-300 bg-slate-900/90 border-emerald-500/30 shadow-xl relative overflow-hidden';
                dom.resultGlow.className = 'absolute -top-24 -right-24 w-56 h-56 rounded-full blur-3xl opacity-20 bg-emerald-500 pointer-events-none transition-colors duration-300';
                dom.lifespanValue.className = 'text-4xl sm:text-5xl font-extrabold tracking-tight text-emerald-400';
                dom.statusBadge.className = 'px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wide bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
                dom.statusBadge.textContent = 'Excellent';
                dom.lifespanNote.textContent = years > 15
                    ? 'Au-delà de 15 ans, l\'électronique du SSD (contrôleur, alimentation) lâchera très probablement avant l\'usure de la mémoire NAND.'
                    : 'Durée de vie très confortable pour un serveur homelab fonctionnant 24h/24.';
            }

            // Indicateurs détaillés
            dom.metricWaf.textContent = `${fmtNum(metrics.totalWaf, 1)}x`;
            dom.metricNandWrites.textContent = `${fmtNum(metrics.nandWritesPerYear, metrics.nandWritesPerYear >= 100 ? 0 : 1)} To/an`;
            dom.metricTbw.textContent = `${metrics.tbw} To`;
            dom.metricFree.textContent = freeGb >= 1000 ? `${fmtNum(freeGb / 1000, 2)} To` : `${freeGb} Go`;

            // Graphique & Conseils
            updateChart(years);
            updateAdvice(metrics);
        }

        /**
         * Initialisation des événements
         */
        function initEvents() {
            // Pré-réglages
            dom.presetBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    const preset = PRESETS[btn.dataset.preset];
                    if (preset) {
                        Object.assign(state, preset);
                        render();
                    }
                });
            });

            // Capacité
            dom.capBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    state.capacityGb = Number(btn.dataset.cap);
                    state.manualTbw = null; // Repasse en auto quand on change la capacité
                    render();
                });
            });

            // NAND
            dom.nandBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    state.nand = btn.dataset.nand;
                    state.manualTbw = null; // Repasse en auto
                    render();
                });
            });

            // TBW Manuel
            dom.manualTbwInput.addEventListener('input', (e) => {
                const val = parseFloat(e.target.value);
                state.manualTbw = (!isNaN(val) && val > 0) ? val : null;
                render();
            });

            dom.resetTbwBtn.addEventListener('click', () => {
                state.manualTbw = null;
                render();
            });

            // DRAM
            dom.btnDramYes.addEventListener('click', () => {
                state.hasDram = true;
                render();
            });
            dom.btnDramNo.addEventListener('click', () => {
                state.hasDram = false;
                render();
            });

            // Profil
            dom.profileBtns.forEach(btn => {
                btn.addEventListener('click', () => {
                    state.profile = btn.dataset.profile;
                    render();
                });
            });

            // Sliders
            dom.volumeSlider.addEventListener('input', (e) => {
                state.volumeTbYear = parseFloat(e.target.value);
                render();
            });

            dom.fillSlider.addEventListener('input', (e) => {
                state.fillPct = parseInt(e.target.value, 10);
                render();
            });
        }

        function registerServiceWorker() {
            if (!('serviceWorker' in navigator)) return;
            const isServed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
            if (!isServed) return;

            navigator.serviceWorker.register('./sw.js').catch((error) => {
                console.warn('Echec enregistrement service worker:', error);
            });
        }

        // Lancement au chargement
        window.addEventListener('DOMContentLoaded', () => {
            initEvents();
            render();
            registerServiceWorker();
        });
