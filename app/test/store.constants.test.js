import { describe, it, expect, afterEach } from 'vitest';
import { config } from '@core/simulation/Config.js';
import { AppStore } from '../store.js';

describe('AppStore + constants state', () => {
  afterEach(() => config.resetAll());

  it('re-captures the energy baseline when softening changes (potential energy depends on it)', () => {
    const store = new AppStore();
    const before = store.energyBaseline;

    config.set('softening', 0.5);

    expect(store.energyBaseline).not.toBeCloseTo(before, 6);
    expect(store.energyBaseline).toBeCloseTo(store.sim.totalEnergy(), 12);
    expect(store.energyRatio).toBe(1);
    expect(store.pausedByEnergyBreak).toBe(false);
  });

  it('leaves the baseline alone for constants that only affect unit conversion', () => {
    const store = new AppStore();
    const before = store.energyBaseline;

    config.set('daysPerYear', 400);

    expect(store.energyBaseline).toBe(before);
  });
});
