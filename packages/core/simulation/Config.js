// Constants state.
//
// DEFAULT_CONSTANTS is constants.json, deep-frozen: the read-only defaults.
// A Config is the editable state: a deep copy of those defaults. Values are
// read as plain fields (config.softening, config.gReal, ...) so hot loops stay
// cheap, but they can only change through set() / reset() / resetAll(), which
// validate the value and notify onChange listeners.
//
// Consumers must read the live field at the point of use (never copy a value
// into a module-level const), so an edit reaches every ongoing calculation
// from the next step on.
import raw from './constants.json';

/** UI field key → constants.json key, plus display label. Order = panel order. */
const FIELDS = [
  { key: 'gReal', json: 'G_REAL', label: 'G (real)' },
  { key: 'solarMassKg', json: 'SOLAR_MASS_KG', label: 'Solar mass' },
  { key: 'auM', json: 'AU_M', label: 'Astronomical unit' },
  { key: 'secondsPerDay', json: 'SECONDS_PER_DAY', label: 'Seconds per day' },
  { key: 'daysPerYear', json: 'DAYS_PER_YEAR', label: 'Days per year' },
  { key: 'unitMassSolar', json: 'UNIT_MASS_SOLAR', label: 'Unit mass' },
  { key: 'unitLengthAu', json: 'UNIT_LENGTH_AU', label: 'Unit length' },
  { key: 'softening', json: 'SOFTENING', label: 'Softening (ε)' },
];
const FIELD_BY_KEY = Object.fromEntries(FIELDS.map((f) => [f.key, f]));

function deepFreeze(obj) {
  for (const v of Object.values(obj)) {
    if (v && typeof v === 'object') deepFreeze(v);
  }
  return Object.freeze(obj);
}

/** Read-only defaults: a deep-frozen copy of constants.json. */
export const DEFAULT_CONSTANTS = deepFreeze(structuredClone(raw));

function fieldFor(key) {
  const field = FIELD_BY_KEY[key];
  if (!field) throw new Error(`Unknown constant '${key}'`);
  return field;
}

export class Config {
  #defaults;
  #values;
  #listeners = new Set();

  constructor(defaults = DEFAULT_CONSTANTS) {
    this.#defaults = defaults;
    const state = structuredClone(defaults); // deep copy: edits never touch the defaults
    this.#values = Object.fromEntries(FIELDS.map((f) => [f.key, state[f.json].value]));
    this.units = Object.freeze(Object.fromEntries(FIELDS.map((f) => [f.key, state[f.json].unit])));
  }

  /** Default value for a constant (from the read-only defaults). */
  defaultOf(key) {
    return this.#defaults[fieldFor(key).json].value;
  }

  isDefault(key) {
    return this.#values[fieldFor(key).key] === this.defaultOf(key);
  }

  /**
   * Set a constant. Every constant here is a positive physical magnitude, so
   * non-numbers, non-finite values and values <= 0 are rejected.
   * @returns {boolean} true if the value is now `value`, false if rejected.
   */
  set(key, value) {
    fieldFor(key);
    const v = typeof value === 'number' ? value : value === '' ? NaN : Number(value);
    if (!Number.isFinite(v) || v <= 0) return false;
    if (this.#values[key] === v) return true;
    this.#values[key] = v;
    for (const fn of this.#listeners) fn(key, v);
    return true;
  }

  reset(key) {
    return this.set(key, this.defaultOf(key));
  }

  resetAll() {
    for (const { key } of FIELDS) this.reset(key);
  }

  /** Subscribe to edits: fn(key, value). Returns an unsubscribe function. */
  onChange(fn) {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  /** Rows for the Constants panel, rebuilt from current values on every access. */
  get list() {
    return FIELDS.map(({ key, label }) => ({
      key,
      label,
      value: this.#values[key],
      default: this.defaultOf(key),
      isDefault: this.isDefault(key),
      unit: this.units[key],
    }));
  }

  // Read-only accessors: config.softening etc. read the live state; assigning
  // throws (modules are strict), so edits must go through set().
  static {
    for (const { key } of FIELDS) {
      Object.defineProperty(Config.prototype, key, {
        get() {
          return this.#values[key];
        },
        enumerable: true,
      });
    }
  }
}

export const config = new Config();
