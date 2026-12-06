// Left object panel (Agent A).
//
// Contract:
//   mountObjectPanel(el, store) — one small box per body showing absolute
//   speed, color swatch, and mass. Update on store.onFrame(...).
//
// m, |v|, x, y, z and spin rate are editable live (issue #10): each field
// sends the typed text to store.editBody, which validates it, mutates the
// live Body the simulation reads every step, and re-baselines energy. Values
// display at 4 significant digits; the full value stays in state (tooltip).
// A per-body reset restores the state captured when the card was built.
//
// Below the cards: the editable Constants panel (issue #5) and equations.

import { config } from '@core/simulation/Config.js';
import { computeMetric } from '@core/metrics/metrics.js';
import { COORD_SYSTEMS } from '@core/simulation/coordinates.js';
import { displaySettings } from '../settings/displaySettings.js';
import { formatValue, coordinateReadout } from './bodyCardFormat.js';

// Per-body live calc readout (WI-4, first pass): only metrics already in the
// plot registry (metrics.js) — speed/ke/pe are coordinate-system-independent,
// r/theta/phi are this body's position in the CURRENTLY SELECTED coordinate
// system (displaySettings.coordSystemId, shared with the plots — WI Task 29),
// relative to store.origin (matches the "3D view coordinate system, relative
// to center of mass" decision). A metric id not present in the selected
// system's axes (e.g. 'r' while cartesian is selected) computes to NaN and
// renders as "—", same as any other undefined metric here.
const CALC_METRICS = [
  { id: 'speed', label: 'V' },
  { id: 'ke', label: 'K' },
  { id: 'pe', label: 'U' },
  { id: 'rdot', label: 'ṟ' },
  { id: 'thetadot', label: 'θ̇' },
  { id: 'phidot', label: 'φ̇' },
  { id: 'dAdt', label: 'dA/dt' },
];

const STYLE_ID = 'object-panel-styles';

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .op-card {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      margin-bottom: 8px;
      background: var(--panel-2, #1a1f2c);
      border: 1px solid var(--border, #2d3748);
      border-radius: 8px;
    }
    .op-swatch {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      flex: none;
      box-shadow: 0 0 6px currentColor;
    }
    .op-info {
      display: flex;
      flex-direction: column;
      min-width: 0;
      flex: 1;
      gap: 4px;
    }
    .op-name {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--text, #e2e8f0);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .op-fields {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      font-size: 0.75rem;
      color: var(--muted, #a0aec0);
    }
    .op-field {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      flex: 1 1 calc(50% - 8px); /* two fields per row */
      min-width: 0;
    }
    /* no spinner arrows: they take ~15px of a narrow field and hide digits */
    .op-field input { appearance: textfield; -moz-appearance: textfield; }
    .op-field input::-webkit-inner-spin-button,
    .op-field input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
    .op-field input {
      flex: 1;
      min-width: 0;
      width: 0;
      background: var(--panel, #161b26);
      color: var(--text, #e2e8f0);
      border: 1px solid var(--border, #2d3748);
      border-radius: 4px;
      padding: 2px 4px;
      font-size: 0.75rem;
    }
    .op-field input:focus {
      outline: 1px solid var(--accent, #63b3ed);
    }
    .op-reset {
      flex: none;
      background: var(--panel, #161b26);
      color: var(--muted, #a0aec0);
      border: 1px solid var(--border, #2d3748);
      border-radius: 4px;
      padding: 2px 6px;
      font-size: 0.75rem;
      cursor: pointer;
      line-height: 1.4;
    }
    .op-reset:hover {
      background: var(--border, #2d3748);
      color: var(--text, #e2e8f0);
    }
    .op-heading {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted, #a0aec0);
      margin: 0 0 10px;
    }
    .op-coord-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0 0 10px;
      font-size: 0.8rem;
      color: var(--muted, #a0aec0);
    }
    .op-coord-row select {
      background: var(--panel-2, #1a1f2c);
      color: var(--text, #e2e8f0);
      border: 1px solid var(--border, #2d3748);
      border-radius: 4px;
      padding: 2px 4px;
      font-size: 0.8rem;
    }
    .op-constants {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid var(--border, #2d3748);
    }
    .op-constant-row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 0.75rem;
      color: var(--muted, #a0aec0);
      padding: 2px 0;
    }
    .op-constant-row span:first-child { color: var(--text, #e2e8f0); }
    .op-constant-row input {
      width: 90px;
      background: var(--panel, #161b26);
      color: var(--text, #e2e8f0);
      border: 1px solid var(--border, #2d3748);
      border-radius: 4px;
      padding: 2px 4px;
      font-size: 0.75rem;
      text-align: right;
    }
    .op-constant-row input:focus {
      outline: 1px solid var(--accent, #63b3ed);
    }
    .op-constant-row .op-reset { padding: 0 5px; }
    .op-constant-row--modified span:first-child { color: var(--accent, #63b3ed); }
    .op-constant-row--modified input { border-color: var(--accent, #63b3ed); }
    .op-reset:disabled { opacity: 0.35; cursor: default; }
    .op-reset:disabled:hover {
      background: var(--panel, #161b26);
      color: var(--muted, #a0aec0);
    }
    .op-heading-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .op-calc {
      margin-top: 6px;
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(64px, 1fr));
      gap: 2px 8px;
      font-size: 0.7rem;
      color: var(--muted, #a0aec0);
    }
    .op-calc > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .op-calc span:first-child { color: var(--text, #e2e8f0); }
  `;
  document.head.appendChild(style);
}

/**
 * Show a body field's live value (4 significant digits, full value in the
 * tooltip). Skipped while the user is typing in it, unless `force` (right
 * after a change: show the accepted value, or snap a rejected one back).
 */
function renderField({ input, read }, { force = false } = {}) {
  if (!force && document.activeElement === input) return;
  const value = read();
  input.value = formatValue(value);
  input.title = String(value);
}

export function mountObjectPanel(el, store) {
  ensureStyles();
  el.innerHTML = '';

  const heading = document.createElement('h2');
  heading.className = 'op-heading';
  heading.textContent = 'Bodies';
  el.appendChild(heading);

  // Shared coordinate-system selector — reads/writes displaySettings.coordSystemId,
  // same shared setting plotPanel.js's per-card selectors initialize from (WI Task 29).
  const coordRow = document.createElement('label');
  coordRow.className = 'op-coord-row';
  coordRow.append('Coordinates:');
  const coordSelect = document.createElement('select');
  for (const sys of Object.values(COORD_SYSTEMS)) {
    const opt = document.createElement('option');
    opt.value = sys.id;
    opt.textContent = sys.label;
    coordSelect.appendChild(opt);
  }
  coordSelect.value = displaySettings.coordSystemId;
  coordSelect.addEventListener('change', () => {
    displaySettings.set('coordSystemId', coordSelect.value);
  });
  displaySettings.onChange((s) => {
    if (document.activeElement !== coordSelect) coordSelect.value = s.coordSystemId;
  });
  coordRow.appendChild(coordSelect);
  el.appendChild(coordRow);

  const list = document.createElement('div');
  el.appendChild(list);

  // entries: [{ body, massInput, speedInput, origMass, origVelocity }] indexed by body index
  let entries = [];

  function buildCards() {
    list.innerHTML = '';
    entries = store.sim.bodies.map((b, i) => {
      const card = document.createElement('div');
      card.className = 'op-card';

      const swatch = document.createElement('span');
      swatch.className = 'op-swatch';
      swatch.style.background = b.color;
      swatch.style.color = b.color;

      const info = document.createElement('div');
      info.className = 'op-info';

      const nameRow = document.createElement('div');
      nameRow.style.display = 'flex';
      nameRow.style.alignItems = 'center';
      nameRow.style.justifyContent = 'space-between';
      nameRow.style.gap = '6px';

      const name = document.createElement('div');
      name.className = 'op-name';
      name.textContent = b.name;

      const resetBtn = document.createElement('button');
      resetBtn.className = 'op-reset';
      resetBtn.type = 'button';
      resetBtn.textContent = '↺'; // ↺
      resetBtn.title = `Reset ${b.name} to its original mass and speed`;

      nameRow.appendChild(name);
      nameRow.appendChild(resetBtn);

      const fields = document.createElement('div');
      fields.className = 'op-fields';

      const massField = document.createElement('label');
      massField.className = 'op-field';
      massField.htmlFor = `op-mass-${i}`;
      massField.append('m=');
      const massInput = document.createElement('input');
      massInput.type = 'number';
      massInput.step = 'any';
      massInput.id = `op-mass-${i}`;
      massInput.name = `op-mass-${i}`;
      massField.appendChild(massInput);

      const speedField = document.createElement('label');
      speedField.className = 'op-field';
      speedField.htmlFor = `op-speed-${i}`;
      speedField.append('|v|=');
      const speedInput = document.createElement('input');
      speedInput.type = 'number';
      speedInput.step = 'any';
      speedInput.min = '0';
      speedInput.id = `op-speed-${i}`;
      speedInput.name = `op-speed-${i}`;
      speedField.appendChild(speedInput);

      const xField = document.createElement('label');
      xField.className = 'op-field';
      xField.htmlFor = `op-x-${i}`;
      xField.append('x=');
      const xInput = document.createElement('input');
      xInput.type = 'number';
      xInput.step = 'any';
      xInput.id = `op-x-${i}`;
      xInput.name = `op-x-${i}`;
      xField.appendChild(xInput);

      const yField = document.createElement('label');
      yField.className = 'op-field';
      yField.htmlFor = `op-y-${i}`;
      yField.append('y=');
      const yInput = document.createElement('input');
      yInput.type = 'number';
      yInput.step = 'any';
      yInput.id = `op-y-${i}`;
      yInput.name = `op-y-${i}`;
      yField.appendChild(yInput);

      const zField = document.createElement('label');
      zField.className = 'op-field';
      zField.htmlFor = `op-z-${i}`;
      zField.append('z=');
      const zInput = document.createElement('input');
      zInput.type = 'number';
      zInput.step = 'any';
      zInput.id = `op-z-${i}`;
      zInput.name = `op-z-${i}`;
      zField.appendChild(zInput);

      const spinRateField = document.createElement('label');
      spinRateField.className = 'op-field';
      spinRateField.htmlFor = `op-spinrate-${i}`;
      spinRateField.append('ψ̇=');
      const spinRateInput = document.createElement('input');
      spinRateInput.type = 'number';
      spinRateInput.step = 'any';
      spinRateInput.id = `op-spinrate-${i}`;
      spinRateInput.name = `op-spinrate-${i}`;
      spinRateField.appendChild(spinRateInput);

      fields.appendChild(massField);
      fields.appendChild(speedField);
      fields.appendChild(xField);
      fields.appendChild(yField);
      fields.appendChild(zField);
      fields.appendChild(spinRateField);

      info.appendChild(nameRow);
      info.appendChild(fields);

      const calc = document.createElement('div');
      calc.className = 'op-calc';
      const calcEls = {};
      for (const { id, label } of CALC_METRICS) {
        const cell = document.createElement('span');
        const nameSpan = document.createElement('span');
        nameSpan.textContent = `${label}:`;
        const valueSpan = document.createElement('span');
        valueSpan.textContent = '—';
        cell.append(nameSpan, ' ', valueSpan);
        calc.appendChild(cell);
        calcEls[id] = valueSpan;
      }
      info.appendChild(calc);

      card.appendChild(swatch);
      card.appendChild(info);
      list.appendChild(card);

      // Editable fields (issue #10). Each shows the live value at 4 significant
      // digits (full precision in the tooltip); on change the raw text goes to
      // store.editBody, which validates it and mutates the live body (and
      // re-baselines energy). A rejected value just snaps back.
      const fieldBindings = [
        { field: 'mass', input: massInput, read: () => b.mass },
        { field: 'speed', input: speedInput, read: () => b.speed },
        { field: 'x', input: xInput, read: () => b.position[0] },
        { field: 'y', input: yInput, read: () => b.position[1] },
        { field: 'z', input: zInput, read: () => b.position[2] },
        { field: 'spinRate', input: spinRateInput, read: () => b.spinRate },
      ];
      for (const binding of fieldBindings) {
        renderField(binding);
        binding.input.addEventListener('change', () => {
          store.editBody(i, binding.field, binding.input.value);
          renderField(binding, { force: true }); // accepted: formatted new value; rejected: current value
        });
      }

      // Original values captured at card-build time (fresh bodies from a
      // preset build) — this is what the per-body reset restores.
      const original = { mass: b.mass, velocity: [...b.velocity], position: [...b.position], spinRate: b.spinRate };
      resetBtn.addEventListener('click', () => {
        store.resetBody(i, original);
        for (const binding of fieldBindings) renderField(binding, { force: true });
      });

      // Read-only coordinates in the selected system (relative to the origin).
      const coordsRow = document.createElement('div');
      coordsRow.className = 'op-calc op-coords';
      const coordCells = [0, 1, 2].map(() => {
        const cell = document.createElement('span');
        const label = document.createElement('span');
        const value = document.createElement('span');
        cell.append(label, ' ', value);
        coordsRow.appendChild(cell);
        return { label, value };
      });
      info.insertBefore(coordsRow, calc);

      return { body: b, fieldBindings, calcEls, coordCells };
    });
  }

  buildCards();

  // Re-render on every frame, and also right away when the coordinate system
  // (or another display setting) changes — even while paused — from the last
  // frame we saw.
  let lastSnapshot = null;
  store.onFrame((snapshot) => {
    lastSnapshot = snapshot;
    renderCards(snapshot);
  });
  displaySettings.onChange(() => {
    if (lastSnapshot) renderCards(lastSnapshot);
  });

  function renderCards(snapshot) {
    const relBodies = snapshot.relativeBodies(store.origin);
    entries.forEach((entry, i) => {
      for (const binding of entry.fieldBindings) renderField(binding);
      const relBody = relBodies[i];
      if (!relBody) return;
      coordinateReadout(relBody.position, displaySettings.coordSystemId).forEach(({ label, value }, k) => {
        const cell = entry.coordCells[k];
        if (!cell) return;
        cell.label.textContent = `${label}:`;
        cell.value.textContent = formatValue(value);
      });
      for (const { id } of CALC_METRICS) {
        const value = computeMetric(id, relBody, snapshot, displaySettings.coordSystemId);
        entry.calcEls[id].textContent = formatValue(value);
      }
    });
  }

  store.onPresetChange(() => {
    buildCards();
  });

  // --- Constants (editable) -----------------------------------------------
  const constantsSection = document.createElement('div');
  constantsSection.className = 'op-constants';

  // Constants state lives in core (Config.js): read-only defaults deep-copied
  // into an editable state. This panel only calls config.set/reset/resetAll
  // and re-renders from config.onChange.
  const constantsHeader = document.createElement('div');
  constantsHeader.className = 'op-heading-row';
  const constantsHeading = document.createElement('h2');
  constantsHeading.className = 'op-heading';
  constantsHeading.textContent = 'Constants';
  const resetAllBtn = document.createElement('button');
  resetAllBtn.className = 'op-reset';
  resetAllBtn.type = 'button';
  resetAllBtn.textContent = '↺'; // ↺
  resetAllBtn.title = 'Reset all constants to their defaults';
  resetAllBtn.addEventListener('click', () => config.resetAll());
  constantsHeader.append(constantsHeading, resetAllBtn);
  constantsSection.appendChild(constantsHeader);

  const constantEntries = [];

  // unitMassSolar/unitLengthAu are magnitude MODIFIERS on solarMassKg/auM (not
  // independent values), so they get an extra span showing what they scale.
  const MODIFIER_REFERENCE = {
    unitMassSolar: () => `${config.solarMassKg} ${config.units.solarMassKg}`,
    unitLengthAu: () => `${config.auM} ${config.units.auM}`,
  };

  for (const { key, label, value, unit, default: defaultValue } of config.list) {
    const row = document.createElement('div');
    row.className = 'op-constant-row';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = unit ? `${label} (${unit})` : label;
    row.appendChild(nameSpan);

    const refSpan = MODIFIER_REFERENCE[key] ? document.createElement('span') : null;
    if (refSpan) row.appendChild(refSpan);

    const input = document.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.value = value;
    input.addEventListener('change', () => {
      // Rejected (empty, 0, negative, non-finite): snap back to the current value.
      if (!config.set(key, input.value)) input.value = config[key];
    });
    row.appendChild(input);

    const resetBtn = document.createElement('button');
    resetBtn.className = 'op-reset';
    resetBtn.type = 'button';
    resetBtn.textContent = '↺'; // ↺
    resetBtn.title = `Reset ${label} to its default (${defaultValue})`;
    resetBtn.addEventListener('click', () => config.reset(key));
    row.appendChild(resetBtn);

    constantsSection.appendChild(row);
    constantEntries.push({ key, row, input, refSpan, resetBtn });
  }

  function renderConstants() {
    for (const { key, row, input, refSpan, resetBtn } of constantEntries) {
      // Don't clobber an input the user is actively editing.
      if (document.activeElement !== input) input.value = config[key];
      if (refSpan) refSpan.textContent = MODIFIER_REFERENCE[key]();
      const modified = !config.isDefault(key);
      row.classList.toggle('op-constant-row--modified', modified);
      resetBtn.disabled = !modified;
    }
    resetAllBtn.disabled = constantEntries.every(({ key }) => config.isDefault(key));
  }
  config.onChange(renderConstants);
  renderConstants();

  el.appendChild(constantsSection);

  // --- Equations (read-only) -----------------------------------------------
  const EQUATIONS = [
    { name: "Kepler's First Law", formula: "r = a(1-e²)/(1+e·cos ν)" },
    { name: "Kepler's Second Law (areal velocity)", formula: "dA/dt = ½r²·φ̇" },
    { name: "Kepler's Third Law", formula: "T² ∝ a³" },
    { name: "Vis-viva equation", formula: "v² = GM(2/r - 1/a)" },
    { name: "Newtonian gravitational force", formula: "F = G·m₁·m₂/r²" },
    { name: "Kinetic energy", formula: "K = ½mv²" },
    { name: "Gravitational potential energy (two-body)", formula: "U = -G·m₁·m₂/r" },
    { name: "Hamiltonian (N-body)", formula: "H = Σᵢ pᵢ²/(2mᵢ) - GΣᵢ<ⱼ mᵢmⱼ/rᵢⱼ" },
    { name: "Lagrangian (N-body)", formula: "L = T - U" },
    { name: "Gravitoelectromagnetism — Gauss's law", formula: "∇·Eg = -4πGρ" },
    { name: "Gravitoelectromagnetism — no gravitomagnetic monopoles", formula: "∇·Bg = 0" },
    { name: "Gravitoelectromagnetism — Faraday-like law", formula: "∇×Eg = -∂Bg/∂t" },
    { name: "Gravitoelectromagnetism — Ampère-like law", formula: "∇×Bg = -4πG/c²·J + (1/c²)∂Eg/∂t" },
  ];

  const equationsSection = document.createElement('div');
  equationsSection.className = 'op-constants';

  const equationsHeading = document.createElement('h2');
  equationsHeading.className = 'op-heading';
  equationsHeading.textContent = 'Equations';
  equationsSection.appendChild(equationsHeading);

  for (const { name, formula } of EQUATIONS) {
    const row = document.createElement('div');
    row.className = 'op-constant-row';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = name;
    const formulaSpan = document.createElement('span');
    formulaSpan.textContent = formula;
    row.appendChild(nameSpan);
    row.appendChild(formulaSpan);
    equationsSection.appendChild(row);
  }

  el.appendChild(equationsSection);
}
