import { describe, it, expect } from 'vitest';
import { AppStore } from '../store.js';

// Issue #10: an edit that changes the system's energy resets the energy
// baseline to the new total, so it reads as 100% instead of drift.

describe('AppStore.editBody', () => {
  it('valid energy-changing edit: applies it and re-baselines to the new total energy', () => {
    const store = new AppStore();
    const before = store.energyBaseline;

    expect(store.editBody(0, 'mass', store.sim.bodies[0].mass * 3)).toBe(true);

    expect(store.energyBaseline).not.toBeCloseTo(before, 6);
    expect(store.energyBaseline).toBeCloseTo(store.sim.totalEnergy(), 12);
    expect(store.energyRatio).toBe(1);
    expect(store.pausedByEnergyBreak).toBe(false);
    expect(store.notifications).toHaveLength(0);
  });

  it('position edit re-baselines too', () => {
    const store = new AppStore();
    const x = store.sim.bodies[1].position[0];
    expect(store.editBody(1, 'x', x + 0.5)).toBe(true);
    expect(store.sim.bodies[1].position[0]).toBe(x + 0.5);
    expect(store.energyBaseline).toBeCloseTo(store.sim.totalEnergy(), 12);
  });

  it('spin rate edit does not touch the baseline (spin is kinematic, no energy)', () => {
    const store = new AppStore();
    const before = store.energyBaseline;
    expect(store.editBody(0, 'spinRate', 2)).toBe(true);
    expect(store.energyBaseline).toBe(before);
  });

  it('invalid edit: returns false, body and baseline unchanged', () => {
    const store = new AppStore();
    const before = store.energyBaseline;
    const mass = store.sim.bodies[0].mass;
    expect(store.editBody(0, 'mass', 'abc')).toBe(false);
    expect(store.sim.bodies[0].mass).toBe(mass);
    expect(store.energyBaseline).toBe(before);
  });

  it('resetBody restores the original state and re-baselines energy', () => {
    const store = new AppStore();
    const b = store.sim.bodies[0];
    const original = { mass: b.mass, velocity: [...b.velocity], position: [...b.position], spinRate: b.spinRate };
    store.editBody(0, 'mass', 5);
    store.editBody(0, 'x', 9);
    store.editBody(0, 'speed', 0);

    expect(store.resetBody(0, original)).toBe(true);

    expect(b.mass).toBe(original.mass);
    expect(b.position).toEqual(original.position);
    expect(b.velocity).toEqual(original.velocity);
    expect(store.energyBaseline).toBeCloseTo(store.sim.totalEnergy(), 12);
    // restoring must copy, not alias, the original arrays
    b.position[0] = 123;
    expect(original.position[0]).not.toBe(123);
  });

  it('unknown body index: returns false', () => {
    const store = new AppStore();
    expect(store.editBody(99, 'mass', 2)).toBe(false);
  });
});
