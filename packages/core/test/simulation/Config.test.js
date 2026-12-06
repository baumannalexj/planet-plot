import { describe, it, expect, afterEach } from 'vitest';
import { Config, DEFAULT_CONSTANTS, config } from '../../simulation/Config.js';
import { getUnitTimeSec, simTimeToYears } from '../../simulation/constants.js';
import { PotentialFieldCalculator } from '../../fields/PotentialFieldCalculator.js';

describe('constants: read-only defaults', () => {
  it('defaults are deep-frozen', () => {
    expect(Object.isFrozen(DEFAULT_CONSTANTS)).toBe(true);
    expect(Object.isFrozen(DEFAULT_CONSTANTS.SOFTENING)).toBe(true);
    expect(() => {
      DEFAULT_CONSTANTS.SOFTENING.value = 1;
    }).toThrow(TypeError);
  });

  it('editing a state never changes the defaults or another state (deep copy)', () => {
    const a = new Config();
    const b = new Config();
    a.set('softening', 0.5);
    expect(a.softening).toBe(0.5);
    expect(b.softening).toBe(DEFAULT_CONSTANTS.SOFTENING.value);
    expect(DEFAULT_CONSTANTS.SOFTENING.value).toBe(1e-3);
  });
});

describe('constants: editable state', () => {
  it('set / isDefault / reset / resetAll', () => {
    const c = new Config();
    expect(c.isDefault('gReal')).toBe(true);

    expect(c.set('gReal', 7e-11)).toBe(true);
    expect(c.gReal).toBe(7e-11);
    expect(c.isDefault('gReal')).toBe(false);

    c.reset('gReal');
    expect(c.gReal).toBe(DEFAULT_CONSTANTS.G_REAL.value);
    expect(c.isDefault('gReal')).toBe(true);

    c.set('gReal', 1);
    c.set('daysPerYear', 400);
    c.resetAll();
    expect(c.gReal).toBe(DEFAULT_CONSTANTS.G_REAL.value);
    expect(c.daysPerYear).toBe(DEFAULT_CONSTANTS.DAYS_PER_YEAR.value);
  });

  it.each([0, -1, NaN, Infinity, ''])('rejects invalid value %s and keeps the current one', (bad) => {
    const c = new Config();
    expect(c.set('softening', bad)).toBe(false);
    expect(c.softening).toBe(DEFAULT_CONSTANTS.SOFTENING.value);
  });

  it('values can only change through set()', () => {
    const c = new Config();
    expect(() => {
      c.softening = 5;
    }).toThrow(TypeError);
  });

  it('onChange fires with the changed key; unsubscribe stops it', () => {
    const c = new Config();
    const seen = [];
    const off = c.onChange((key) => seen.push(key));
    c.set('softening', 0.01);
    c.reset('softening');
    off();
    c.set('gReal', 1);
    expect(seen).toEqual(['softening', 'softening']);
  });

  it('list reports current value, default and unit for the UI', () => {
    const c = new Config();
    c.set('auM', 2e11);
    const row = c.list.find((r) => r.key === 'auM');
    expect(row).toMatchObject({ value: 2e11, default: DEFAULT_CONSTANTS.AU_M.value, unit: 'm', isDefault: false });
  });
});

describe('constants: edits reach ongoing calculations', () => {
  afterEach(() => config.resetAll());

  it('field calculators use the edited softening', () => {
    const bodies = [{ position: [0, 0, 0], mass: 1 }];
    const calc = new PotentialFieldCalculator();
    const opts = { drawRadius: 0.05, radiusIterations: 2, thetaIterations: 4, skew: 0 };
    const before = calc.compute(bodies, opts)[0].value;
    config.set('softening', 0.5);
    const after = calc.compute(bodies, opts)[0].value;
    expect(after).not.toBeCloseTo(before, 6);
  });

  it('time conversion uses the edited G (real)', () => {
    const before = getUnitTimeSec();
    config.set('gReal', DEFAULT_CONSTANTS.G_REAL.value * 4);
    expect(getUnitTimeSec()).toBeCloseTo(before / 2, 6);
  });

  it('year conversion uses the edited days per year', () => {
    const before = simTimeToYears(100);
    config.set('daysPerYear', DEFAULT_CONSTANTS.DAYS_PER_YEAR.value * 2);
    expect(simTimeToYears(100)).toBeCloseTo(before / 2, 9);
  });
});
