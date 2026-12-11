const state = {
  ticks: [
    { val: 0 }, { val: 50 }, { val: 120 }, { val: 250 }, { val: 450 },
    { val: 650 }, { val: 900 }, { val: 1150 }, { val: 1500 }, { val: 1850 },
    { val: 2200 }, { val: 2600 }, { val: 3000 }, { val: 3500 }, { val: 4000 },
    { val: 4500 }, { val: 5000 }, { val: 6000 }, { val: 9000 },
  ],
  segStyles: [
    { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] },
    { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] },
    { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] },
    { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] },
    { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] }, { colors: ['#1c7d34'] },
    { colors: ['#1c7d34'] }, { colors: ['#aa1f1f'] }, { colors: ['#aa1f1f'] },
  ],
  fontFamily: 'Arial Black, Arial, sans-serif',
  fontSize: 15,
  fontWeight: '900',
  labelColor: '#111111',
  labelOrient: 'radial',
  labelGap: 8,
  labelGapInner: 14,
  labelTail: 20,
  startAngle: 180,
  endAngle: 0,
  bottomCircleRadius: 0,
  bottomCircleColor: '#d8d8d8',
  selectedSegmentIndex: 0,
  rangeStartIndex: 0,
  rangeEndIndex: 0,
  showBaseLine: false,
  innerTick: true,
};

const defaultStateSnapshot = JSON.parse(JSON.stringify(state));
const STORAGE_KEY = 'gauge-configurator-state-v1';

const svg = document.getElementById('gauge');
const NS = 'http://www.w3.org/2000/svg';
const CX = 350;
const CY = 350;
const R_BAND_OUT = 310;
const R_BAND_IN = 268;
const R_FACE = 266;
const R_TICK_OUT = 310;
const R_TICK_END = 250;

function toRad(d) { return d * Math.PI / 180; }
function pt(r, a) { return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) }; }
function iToRad(i, n) {
  return toRad(state.startAngle + i * ((state.endAngle - state.startAngle) / (n - 1)));
}

function elSVG(tag, attrs, text) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

function arcPath(rOut, rIn, startRad, endRad) {
  const s1 = pt(rOut, startRad);
  const e1 = pt(rOut, endRad);
  const s2 = pt(rIn, endRad);
  const e2 = pt(rIn, startRad);
  const large = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
  const outerSweep = startRad > endRad ? 1 : 0;
  const innerSweep = outerSweep ? 0 : 1;
  return `M ${s1.x} ${s1.y} A ${rOut} ${rOut} 0 ${large} ${outerSweep} ${e1.x} ${e1.y} L ${s2.x} ${s2.y} A ${rIn} ${rIn} 0 ${large} ${innerSweep} ${e2.x} ${e2.y} Z`;
}

function flatBottomArcPath(radius, startRad, endRad, bottomY) {
  const s = pt(radius, startRad);
  const e = pt(radius, endRad);
  const large = Math.abs(endRad - startRad) > Math.PI ? 1 : 0;
  const sweep = startRad > endRad ? 1 : 0;
  return `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${large} ${sweep} ${e.x} ${e.y} L ${e.x} ${bottomY} L ${s.x} ${bottomY} Z`;
}

function bottomSemiCirclePath(cx, topY, radius) {
  const leftX = cx - radius;
  const rightX = cx + radius;
  return `M ${leftX} ${topY} A ${radius} ${radius} 0 0 1 ${rightX} ${topY} L ${leftX} ${topY} Z`;
}

function normalizeColorValue(color, fallback = '#1c7d34') {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(color || '').trim()) ? String(color).trim() : fallback;
}

function normalizeSegmentStyle(style, fallback = '#1c7d34') {
  if (typeof style === 'string') return { colors: [normalizeColorValue(style, fallback)] };
  if (Array.isArray(style)) return { colors: normalizeStopList(style, fallback) };
  if (style && Array.isArray(style.colors)) return { colors: normalizeStopList(style.colors, fallback) };
  return { colors: [fallback] };
}

function normalizeStopList(colors, fallback = '#1c7d34') {
  const normalized = (colors || []).map((color) => normalizeColorValue(color, fallback)).filter(Boolean);
  return normalized.length ? normalized : [fallback];
}

function ensureSegmentStyles() {
  const targetLength = Math.max(0, state.ticks.length - 1);
  if (!Array.isArray(state.segStyles)) state.segStyles = [];
  while (state.segStyles.length < targetLength) state.segStyles.push({ colors: ['#1c7d34'] });
  while (state.segStyles.length > targetLength) state.segStyles.pop();
  state.segStyles = state.segStyles.map((style, index) => normalizeSegmentStyle(style, index >= targetLength - 2 ? '#aa1f1f' : '#1c7d34'));
  state.selectedSegmentIndex = Math.min(Math.max(0, state.selectedSegmentIndex || 0), Math.max(0, targetLength - 1));
  state.rangeStartIndex = Math.min(Math.max(0, state.rangeStartIndex || 0), Math.max(0, targetLength - 1));
  state.rangeEndIndex = Math.min(Math.max(0, state.rangeEndIndex || 0), Math.max(0, targetLength - 1));
}

function parseStopInput(value, fallback = '#1c7d34') {
  return normalizeStopList(String(value || '').split(',').map((part) => part.trim()).filter(Boolean), fallback);
}

function buildSegmentEditorOptions() {
  const select = document.getElementById('segment-editor-index');
  const rangeStart = document.getElementById('segment-range-start');
  const rangeEnd = document.getElementById('segment-range-end');
  const previous = state.selectedSegmentIndex;
  const previousRangeStart = state.rangeStartIndex;
  const previousRangeEnd = state.rangeEndIndex;
  select.innerHTML = '';
  rangeStart.innerHTML = '';
  rangeEnd.innerHTML = '';
  state.segStyles.forEach((_, index) => {
    const option = document.createElement('option');
    option.value = index;
    option.textContent = `Segment ${index + 1}`;
    select.appendChild(option);

    const optionStart = document.createElement('option');
    optionStart.value = index;
    optionStart.textContent = String(index + 1);
    rangeStart.appendChild(optionStart);

    const optionEnd = document.createElement('option');
    optionEnd.value = index;
    optionEnd.textContent = String(index + 1);
    rangeEnd.appendChild(optionEnd);
  });
  if (state.segStyles.length) {
    select.value = String(Math.min(previous, state.segStyles.length - 1));
    rangeStart.value = String(Math.min(previousRangeStart, state.segStyles.length - 1));
    rangeEnd.value = String(Math.min(previousRangeEnd, state.segStyles.length - 1));
  }
}

function syncSegmentEditor() {
  ensureSegmentStyles();
  const select = document.getElementById('segment-editor-index');
  const input = document.getElementById('segment-stops');
  if (!state.segStyles.length) {
    select.innerHTML = '';
    input.value = '';
    return;
  }
  state.selectedSegmentIndex = Math.min(state.selectedSegmentIndex, state.segStyles.length - 1);
  select.value = String(state.selectedSegmentIndex);
  document.getElementById('segment-range-start').value = String(state.rangeStartIndex);
  document.getElementById('segment-range-end').value = String(state.rangeEndIndex);
  input.value = state.segStyles[state.selectedSegmentIndex].colors.join(', ');
}

function updateSegmentEditorSelection(index) {
  state.selectedSegmentIndex = Math.min(Math.max(0, index), Math.max(0, state.segStyles.length - 1));
  syncSegmentEditor();
  buildSegColors();
}

function getSegmentFill(i, a1, a2, defs) {
  const style = normalizeSegmentStyle(state.segStyles[i], '#1c7d34');
  if (style.colors.length === 1) return style.colors[0];

  const gradientId = `seg-gradient-${i}`;
  const start = pt(R_BAND_OUT, a1);
  const end = pt(R_BAND_OUT, a2);
  const gradient = elSVG('linearGradient', {
    id: gradientId,
    gradientUnits: 'userSpaceOnUse',
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y
  });

  style.colors.forEach((color, index) => {
    gradient.appendChild(elSVG('stop', {
      offset: `${(index / (style.colors.length - 1)) * 100}%`,
      'stop-color': color
    }));
  });

  defs.appendChild(gradient);
  return `url(#${gradientId})`;
}

function hexToRgb(hex) {
  const normalized = normalizeColorValue(hex).slice(1);
  const full = normalized.length === 3 ? normalized.split('').map((c) => c + c).join('') : normalized;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16)
  };
}

function rgbToHex(rgb) {
  return '#' + ['r', 'g', 'b'].map((key) => {
    const value = Math.max(0, Math.min(255, Math.round(rgb[key])));
    return value.toString(16).padStart(2, '0');
  }).join('');
}

function interpolateHexColor(startColor, endColor, t) {
  const a = hexToRgb(startColor);
  const b = hexToRgb(endColor);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  });
}

function sampleGradientStops(colors, t) {
  const stops = normalizeStopList(colors);
  if (stops.length === 1) return stops[0];
  if (t <= 0) return stops[0];
  if (t >= 1) return stops[stops.length - 1];

  const scaled = t * (stops.length - 1);
  const index = Math.floor(scaled);
  const localT = scaled - index;
  return interpolateHexColor(stops[index], stops[index + 1], localT);
}

function syncControlsFromState() {
  const rangeIds = [
    ['font-size', state.fontSize],
    ['start-angle', state.startAngle],
    ['end-angle', state.endAngle],
    ['label-gap', state.labelGap],
    ['label-gap-inner', state.labelGapInner],
    ['label-tail', state.labelTail],
    ['bottom-circle-radius', state.bottomCircleRadius],
  ];

  rangeIds.forEach(([id, value]) => {
    const input = document.getElementById(id);
    const output = document.getElementById(id + '-val');
    if (input) input.value = value;
    if (output) output.textContent = value;
  });

  document.getElementById('font-family').value = state.fontFamily;
  document.getElementById('font-weight').value = state.fontWeight;
  document.getElementById('label-orient').value = state.labelOrient;
  document.getElementById('label-color').value = state.labelColor;
  document.getElementById('bottom-circle-color').value = state.bottomCircleColor;
  document.getElementById('inner-tick').checked = state.innerTick;
  document.getElementById('show-base-line').checked = state.showBaseLine;
}

function normalizeImportedState(raw) {
  const next = JSON.parse(JSON.stringify(defaultStateSnapshot));
  const source = raw && typeof raw === 'object' ? raw : {};
  next.ticks = Array.isArray(source.ticks) && source.ticks.length >= 2 ? source.ticks.map((tick) => ({
    val: Number(tick.val ?? 0),
    label: tick.label === undefined || tick.label === '' ? undefined : String(tick.label)
  })) : next.ticks;

  next.segStyles = source.segStyles || source.segColors || next.segStyles;
  next.selectedSegmentIndex = Number(source.selectedSegmentIndex ?? 0);
  next.rangeStartIndex = Number(source.rangeStartIndex ?? next.rangeStartIndex);
  next.rangeEndIndex = Number(source.rangeEndIndex ?? next.rangeEndIndex);
  next.fontSize = Number(source.fontSize ?? next.fontSize);
  next.labelGap = Number(source.labelGap ?? next.labelGap);
  next.labelGapInner = Number(source.labelGapInner ?? next.labelGapInner);
  next.labelTail = Number(source.labelTail ?? next.labelTail);
  next.startAngle = Number(source.startAngle ?? next.startAngle);
  next.endAngle = Number(source.endAngle ?? next.endAngle);
  next.bottomCircleRadius = Number(source.bottomCircleRadius ?? next.bottomCircleRadius);
  next.fontWeight = String(source.fontWeight ?? next.fontWeight);
  next.fontFamily = String(source.fontFamily ?? next.fontFamily);
  next.labelColor = normalizeColorValue(source.labelColor ?? next.labelColor, next.labelColor);
  next.bottomCircleColor = normalizeColorValue(source.bottomCircleColor ?? next.bottomCircleColor, next.bottomCircleColor);
  next.innerTick = Boolean(source.innerTick ?? next.innerTick);
  next.showBaseLine = Boolean(source.showBaseLine ?? next.showBaseLine);

  return next;
}

function applyImportedState(raw) {
  const normalized = normalizeImportedState(raw);
  Object.keys(state).forEach((key) => delete state[key]);
  Object.assign(state, normalized);
  ensureSegmentStyles();
  syncControlsFromState();
  buildTicksTable();
  buildSegColors();
  buildSegmentEditorOptions();
  syncSegmentEditor();
  render();
}

function saveStateToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1,
      ...state
    }));
  } catch (error) {
    // Ignore storage failures so the live preview keeps working.
  }
}

function loadStateFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    applyImportedState(JSON.parse(raw));
    return true;
  } catch (error) {
    return false;
  }
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const isServed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!isServed) {
    console.info('Service worker indisponible hors http(s)/localhost.');
    return;
  }

  navigator.serviceWorker.register('./sw.js').catch((error) => {
    console.warn('Echec enregistrement service worker:', error);
  });
}

function render() {
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  ensureSegmentStyles();
  const n = state.ticks.length;
  if (n < 2) return;
  const startRad = toRad(state.startAngle);
  const endRad = toRad(state.endAngle);
  const faceBottomExt = Math.ceil(state.fontSize * 0.9) + 6;
  const faceBottomY = CY + faceBottomExt;
  const viewBoxHeight = Math.ceil(faceBottomY + 10);
  svg.setAttribute('viewBox', `0 0 700 ${viewBoxHeight}`);

  const scene = elSVG('g', {});
  const defs = elSVG('defs', {});
  svg.appendChild(scene);
  scene.appendChild(defs);

  scene.appendChild(elSVG('path', {
    d: flatBottomArcPath(R_BAND_OUT, startRad, endRad, faceBottomY),
    fill: '#d8d8d8'
  }));

  for (let i = 0; i < n - 1; i++) {
    const a1 = iToRad(i, n);
    const a2 = iToRad(i + 1, n);
    scene.appendChild(elSVG('path', {
      d: arcPath(R_BAND_OUT, R_BAND_IN, a1, a2),
      fill: getSegmentFill(i, a1, a2, defs)
    }));
  }

  scene.appendChild(elSVG('path', {
    d: flatBottomArcPath(R_FACE, startRad, endRad, faceBottomY),
    fill: '#d8d8d8'
  }));

  if (state.bottomCircleRadius > 0) {
    scene.appendChild(elSVG('path', {
      d: bottomSemiCirclePath(CX, faceBottomY, state.bottomCircleRadius),
      fill: state.bottomCircleColor
    }));
  }

  if (state.showBaseLine) {
    scene.appendChild(elSVG('line', {
      x1: CX - R_BAND_OUT,
      y1: CY,
      x2: CX + R_BAND_OUT,
      y2: CY,
      stroke: '#111',
      'stroke-width': '1.8',
      'stroke-linecap': 'round'
    }));
  }

  const labelData = [];
  for (let i = 0; i < n; i++) {
    const label = state.ticks[i].label !== undefined ? String(state.ticks[i].label) : String(state.ticks[i].val);
    const t = elSVG('text', {
      x: 0,
      y: 0,
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
      'font-family': state.fontFamily,
      'font-weight': state.fontWeight,
      'font-size': state.fontSize,
      fill: 'transparent',
    }, label);
    scene.appendChild(t);
    labelData.push({ i, halfW: t.getComputedTextLength() / 2, el: t });
  }

  for (const { i, halfW, el: t } of labelData) {
    const a = iToRad(i, n);
    const aDeg = state.startAngle + i * ((state.endAngle - state.startAngle) / (n - 1));

    const rLabel = R_TICK_END - state.labelGap - halfW;
    const pos = pt(rLabel, a);

    const rOuterEnd = rLabel + halfW + state.labelGap;
    const p1 = pt(R_TICK_OUT, a);
    const p2 = pt(rOuterEnd, a);
    scene.appendChild(elSVG('line', {
      x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
      stroke: '#111', 'stroke-width': '1.8', 'stroke-linecap': 'round'
    }));

    if (state.innerTick) {
      const rInnerEdge = rLabel - halfW;
      const rInnerStart = rInnerEdge - state.labelGapInner;
      const rInnerEnd = rInnerStart - state.labelTail;
      const p3 = pt(rInnerStart, a);
      const p4 = pt(rInnerEnd, a);
      scene.appendChild(elSVG('line', {
        x1: p3.x, y1: p3.y, x2: p4.x, y2: p4.y,
        stroke: '#111', 'stroke-width': '1.8', 'stroke-linecap': 'round'
      }));
    }

    let rotSVG;
    if (state.labelOrient === 'horizontal') {
      rotSVG = 0;
    } else {
      rotSVG = i <= (n - 1) / 2 ? 180 - aDeg : -aDeg;
    }

    t.setAttribute('x', pos.x);
    t.setAttribute('y', pos.y);
    t.setAttribute('fill', state.labelColor);
    t.setAttribute('font-family', state.fontFamily);
    t.setAttribute('font-weight', state.fontWeight);
    t.setAttribute('font-size', state.fontSize);
    t.setAttribute('transform', `rotate(${rotSVG}, ${pos.x}, ${pos.y})`);
  }

  saveStateToStorage();
}

function buildSegColors() {
  const grid = document.getElementById('seg-colors');
  grid.innerHTML = '';
  const n = state.ticks.length - 1;
  ensureSegmentStyles();
  for (let i = 0; i < n; i++) {
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.className = i === state.selectedSegmentIndex ? 'selected' : '';
    inp.value = state.segStyles[i].colors[0] || '#1c7d34';
    inp.title = `Segment ${i + 1}`;
    inp.addEventListener('click', () => {
      updateSegmentEditorSelection(i);
    });
    inp.addEventListener('input', (e) => {
      state.segStyles[i] = { colors: [e.target.value] };
      state.selectedSegmentIndex = i;
      syncSegmentEditor();
      render();
    });
    grid.appendChild(inp);
  }
}

function buildTicksTable() {
  const tbody = document.getElementById('ticks-body');
  tbody.innerHTML = '';
  state.ticks.forEach((tick, i) => {
    const tr = document.createElement('tr');

    const tdI = document.createElement('td');
    tdI.textContent = i;
    tdI.style.cssText = 'color:var(--muted);font-family:DM Mono,monospace;font-size:11px;padding:2px 4px';
    tr.appendChild(tdI);

    const tdV = document.createElement('td');
    const inpV = document.createElement('input');
    inpV.type = 'number';
    inpV.value = tick.val;
    inpV.addEventListener('input', (e) => {
      state.ticks[i].val = Number(e.target.value);
      render();
    });
    tdV.appendChild(inpV);
    tr.appendChild(tdV);

    const tdL = document.createElement('td');
    const inpL = document.createElement('input');
    inpL.type = 'text';
    inpL.placeholder = String(tick.val);
    inpL.value = tick.label !== undefined ? tick.label : '';
    inpL.addEventListener('input', (e) => {
      state.ticks[i].label = e.target.value === '' ? undefined : e.target.value;
      render();
    });
    tdL.appendChild(inpL);
    tr.appendChild(tdL);

    const tdD = document.createElement('td');
    const btn = document.createElement('button');
    btn.textContent = 'x';
    btn.addEventListener('click', () => {
      state.ticks.splice(i, 1);
      state.segStyles.splice(Math.max(0, i - 1), 1);
      buildTicksTable();
      buildSegColors();
      buildSegmentEditorOptions();
      syncSegmentEditor();
      render();
    });
    tdD.appendChild(btn);
    tr.appendChild(tdD);

    tbody.appendChild(tr);
  });
}

document.getElementById('btn-add-tick').addEventListener('click', () => {
  const last = state.ticks[state.ticks.length - 1];
  state.ticks.push({ val: (last ? last.val + 1000 : 0) });
  state.segStyles.push({ colors: ['#1c7d34'] });
  buildTicksTable();
  buildSegColors();
  buildSegmentEditorOptions();
  syncSegmentEditor();
  render();
});

function bindRange(id, key) {
  const inp = document.getElementById(id);
  const out = document.getElementById(id + '-val');
  inp.addEventListener('input', (e) => {
    state[key] = Number(e.target.value);
    if (out) out.textContent = e.target.value;
    render();
  });
}

function bindSelect(id, key) {
  document.getElementById(id).addEventListener('change', (e) => {
    state[key] = e.target.value;
    render();
  });
}

function bindColor(id, key) {
  document.getElementById(id).addEventListener('input', (e) => {
    state[key] = e.target.value;
    render();
  });
}

function exportCurrentSVG() {
  const clone = svg.cloneNode(true);
  const viewBox = svg.getAttribute('viewBox') || '0 0 700 400';
  const parts = viewBox.split(/\s+/).map(Number);
  const width = parts[2] || 700;
  const height = parts[3] || 400;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', width);
  clone.setAttribute('height', height);
  clone.removeAttribute('style');

  const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + clone.outerHTML;
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gauge-export.svg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportCurrentJSON() {
  const payload = JSON.stringify({
    version: 1,
    ...state
  }, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'gauge-config.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importConfigFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      applyImportedState(JSON.parse(String(reader.result || '{}')));
    } catch (error) {
      alert('JSON invalide');
    }
  };
  reader.readAsText(file);
}

function applySegmentStopsFromInput() {
  ensureSegmentStyles();
  if (!state.segStyles.length) return;
  const input = document.getElementById('segment-stops');
  const fallback = state.segStyles[state.selectedSegmentIndex]?.colors?.[0] || '#1c7d34';
  state.segStyles[state.selectedSegmentIndex] = {
    colors: parseStopInput(input.value, fallback)
  };
  buildSegColors();
  syncSegmentEditor();
  render();
}

function applyGradientAcrossRange() {
  ensureSegmentStyles();
  if (!state.segStyles.length) return;

  const input = document.getElementById('segment-stops');
  const fallback = state.segStyles[state.selectedSegmentIndex]?.colors?.[0] || '#1c7d34';
  const colors = parseStopInput(input.value, fallback);
  const start = Math.min(state.rangeStartIndex, state.rangeEndIndex);
  const end = Math.max(state.rangeStartIndex, state.rangeEndIndex);
  const segmentCount = end - start + 1;

  if (segmentCount <= 1) {
    state.selectedSegmentIndex = start;
    state.segStyles[start] = { colors };
  } else {
    for (let offset = 0; offset < segmentCount; offset++) {
      const segStartT = offset / segmentCount;
      const segEndT = (offset + 1) / segmentCount;
      const localColors = [sampleGradientStops(colors, segStartT)];

      if (colors.length > 2) {
        for (let stopIndex = 1; stopIndex < colors.length - 1; stopIndex++) {
          const stopT = stopIndex / (colors.length - 1);
          if (stopT > segStartT && stopT < segEndT) {
            localColors.push(colors[stopIndex]);
          }
        }
      }

      localColors.push(sampleGradientStops(colors, segEndT));
      state.segStyles[start + offset] = { colors: normalizeStopList(localColors) };
    }
    state.selectedSegmentIndex = start;
  }

  buildSegColors();
  syncSegmentEditor();
  render();
}

bindRange('font-size', 'fontSize');
bindRange('start-angle', 'startAngle');
bindRange('end-angle', 'endAngle');
bindRange('label-gap', 'labelGap');
bindRange('label-gap-inner', 'labelGapInner');
bindRange('label-tail', 'labelTail');
bindRange('bottom-circle-radius', 'bottomCircleRadius');
bindSelect('font-family', 'fontFamily');
bindSelect('font-weight', 'fontWeight');
bindSelect('label-orient', 'labelOrient');
bindColor('label-color', 'labelColor');
bindColor('bottom-circle-color', 'bottomCircleColor');

document.getElementById('inner-tick').addEventListener('change', (e) => {
  state.innerTick = e.target.checked;
  render();
});

document.getElementById('show-base-line').addEventListener('change', (e) => {
  state.showBaseLine = e.target.checked;
  render();
});

document.getElementById('btn-export-svg').addEventListener('click', exportCurrentSVG);
document.getElementById('btn-export-json').addEventListener('click', exportCurrentJSON);
document.getElementById('btn-import-json').addEventListener('click', () => {
  document.getElementById('import-json-input').click();
});
document.getElementById('import-json-input').addEventListener('change', (e) => {
  importConfigFile(e.target.files && e.target.files[0]);
  e.target.value = '';
});
document.getElementById('segment-editor-index').addEventListener('change', (e) => {
  updateSegmentEditorSelection(Number(e.target.value));
});
document.getElementById('segment-range-start').addEventListener('change', (e) => {
  state.rangeStartIndex = Number(e.target.value);
  syncSegmentEditor();
});
document.getElementById('segment-range-end').addEventListener('change', (e) => {
  state.rangeEndIndex = Number(e.target.value);
  syncSegmentEditor();
});
document.getElementById('btn-apply-segment-stops').addEventListener('click', applySegmentStopsFromInput);
document.getElementById('btn-apply-segment-range').addEventListener('click', applyGradientAcrossRange);
document.getElementById('btn-segment-solid').addEventListener('click', () => {
  ensureSegmentStyles();
  if (!state.segStyles.length) return;
  const firstColor = state.segStyles[state.selectedSegmentIndex]?.colors?.[0] || '#1c7d34';
  state.segStyles[state.selectedSegmentIndex] = { colors: [firstColor] };
  buildSegColors();
  syncSegmentEditor();
  render();
});

ensureSegmentStyles();
syncControlsFromState();
buildSegColors();
buildSegmentEditorOptions();
syncSegmentEditor();
buildTicksTable();
if (!loadStateFromStorage()) {
  render();
}
registerServiceWorker();

if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => render());
}
