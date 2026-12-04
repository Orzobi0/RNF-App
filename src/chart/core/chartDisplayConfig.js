// Versioned, account-level presentation only. Never used by RNF or exports.
export const CHART_PRESETS = {
  standard: { label: 'Estándar', thermalMode: 'curve', days: { portrait: 8, landscape: 20, landscapeInline: 28 }, curveRatio: null, textSize: 9 },
  balanced: { label: 'Equilibrada', thermalMode: 'curve', days: { portrait: 5, landscape: 12, landscapeInline: 12 }, curveRatio: 0.4, textSize: 12 },
  mucus: { label: 'Moco cervical', thermalMode: 'hidden', days: { portrait: 4, landscape: 12, landscapeInline: 12 }, curveRatio: 0.4, textSize: 12 },
  mucusTemperature: { label: 'Moco + temperatura', thermalMode: 'numeric', days: { portrait: 4, landscape: 12, landscapeInline: 12 }, curveRatio: 0.4, textSize: 12 },
};
const finite = (value, fallback, min, max) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function normalizeChartDisplayConfig(value) {
  const source = typeof value === 'string' ? { preset: value } : value ?? {};
  const preset = Object.hasOwn(CHART_PRESETS, source.preset) ? source.preset : 'standard';
  const base = CHART_PRESETS[preset];
  return {
    version: 1,
    preset,
    thermalMode: ['curve', 'numeric', 'hidden'].includes(source.thermalMode) ? source.thermalMode : base.thermalMode,
    days: Object.fromEntries(Object.entries(base.days).map(([key, fallback]) => [key, Math.round(finite(source.days?.[key], fallback, 2, 40))])),
    // null explicitly selects the legacy algorithm, never a percentage estimate.
    curveRatio: source.curveRatio == null ? base.curveRatio : finite(source.curveRatio, base.curveRatio, 0.2, 0.7),
    rowWeights: Object.fromEntries(['sensation', 'appearance', 'observations'].map(key => [key, finite(source.rowWeights?.[key], 1, 0.25, 4)])),
    textSize: finite(source.textSize, base.textSize, 9, 16),
  };
}

export const isLegacyChartDisplay = config => config.preset === 'standard' && config.thermalMode === 'curve' && config.curveRatio === null && config.textSize === 9 && Object.values(config.rowWeights).every(weight => weight === 1) && Object.entries(CHART_PRESETS.standard.days).every(([key, days]) => config.days[key] === days);

export const isCustomizedChartDisplay = value => {
  const config = normalizeChartDisplayConfig(value);
  return JSON.stringify(config) !== JSON.stringify(normalizeChartDisplayConfig(config.preset));
};

// One horizontal control; retain Standard's original inline/fullscreen offset.
// Reading old preferences never rewrites either value.
export function withHorizontalDays(value, days) {
  const config = normalizeChartDisplayConfig(value);
  const base = CHART_PRESETS[config.preset].days;
  return normalizeChartDisplayConfig({ ...config, days: { ...config.days, landscape: days,
    landscapeInline: Math.min(28, Math.max(6, days + base.landscapeInline - base.landscape)) } });
}

export function getChartVisibleDays(config, { isFullScreen, orientation, forceLandscape = false, standardInlineDays = 28 }) {
  const value = normalizeChartDisplayConfig(config);
  if (!forceLandscape && orientation !== 'landscape') return value.days.portrait;
  if (isFullScreen) return value.days.landscape;
  return value.preset === 'standard' && value.days.landscapeInline === 28 ? standardInlineDays : value.days.landscapeInline;
}

export const CHART_ROW_SURFACES = {
  temperature: { fill: '#FFF5E8', color: '#B67527' },
  sensation: { fill: '#F4FAFB', color: '#327E8A' },
  appearance: { fill: '#F3F9F6', color: '#398469' },
  observations: { fill: '#FAF6FC', color: '#9466AE' },
};
