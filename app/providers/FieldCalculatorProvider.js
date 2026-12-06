import { ForceFieldCalculator } from '@core/fields/ForceFieldCalculator.js';
import { PotentialFieldCalculator } from '@core/fields/PotentialFieldCalculator.js';
import { EquipotentialLinesCalculator } from '@core/fields/EquipotentialLinesCalculator.js';
import { JacobiPotentialCalculator } from '@core/fields/JacobiPotentialCalculator.js';
import { LagrangePointsCalculator } from '@core/fields/LagrangePointsCalculator.js';
import { FieldLinesCalculator } from '@core/fields/FieldLinesCalculator.js';

/** Composition-root factory for @api/FieldCalculator.js implementations. */
export class FieldCalculatorProvider {
  provideForceFieldCalculator() {
    return new ForceFieldCalculator();
  }

  providePotentialFieldCalculator() {
    return new PotentialFieldCalculator();
  }

  provideEquipotentialLinesCalculator() {
    return new EquipotentialLinesCalculator();
  }

  provideJacobiPotentialCalculator() {
    return new JacobiPotentialCalculator();
  }

  provideLagrangePointsCalculator() {
    return new LagrangePointsCalculator();
  }

  provideFieldLinesCalculator() {
    return new FieldLinesCalculator();
  }
}

export const fieldCalculatorProvider = new FieldCalculatorProvider();
