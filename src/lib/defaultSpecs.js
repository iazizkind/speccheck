/**
 * Example spec limits. A Jira space uses these until someone saves its own
 * limits on the "Spec limits" tab (see specStore.js).
 * Same values as samples/specs.json.
 */
export const DEFAULT_SPECS = {
  VCC_3V3: { low: 3.135, high: 3.465, unit: "V" },
  VCC_5V: { low: 4.75, high: 5.25, unit: "V" },
  IDLE_CURRENT: { low: null, high: 120, unit: "mA" },
  CLK_FREQ: { low: 49.9, high: 50.1, unit: "MHz" },
  RIPPLE_3V3: { low: null, high: 50, unit: "mV" },
};
