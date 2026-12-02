import { normalizeMeasurements, temperatureNumber } from './temperatureMeasurements.js';

const fields = {
  sensation: ['mucusSensation', 'mucus_sensation'],
  appearance: ['mucusAppearance', 'mucus_appearance'],
  observations: ['observations'], symbol: ['fertility_symbol', 'fertilitySymbol'],
  peak: ['peak_marker'], relations: ['had_relations', 'hadRelations'],
};
const value = (record, names) => names.map(name => record?.[name]).find(v => v != null);
const scalar = (field, v) => field === 'relations' ? Boolean(v)
  : field === 'symbol' ? (v || 'none') : String(v ?? '').trim();
const measurements = list => normalizeMeasurements(list ?? []).map(m => ({
  temperature: temperatureNumber(m.temperature), time: m.time || '',
  corrected: temperatureNumber(m.temperature_corrected),
  correctedTime: temperatureNumber(m.temperature_corrected) == null ? '' : (m.time_corrected || m.time || ''),
  useCorrected: Boolean(m.use_corrected), selected: Boolean(m.selected),
  source: m.source || null, device: m.device_key || null, model: m.device_model || null,
}));
const signature = list => JSON.stringify(list.map(m => JSON.stringify(m)).sort());

// null means unknown, never an empty subcollection. The existing save contract
// ignores temperature lists/summaries on measurementsComplete:false writes.
export function changedDashboardFields(before, patch, beforeMeasurements = null) {
  const changed = Object.entries(fields).filter(([field, names]) =>
    names.some(name => Object.hasOwn(patch, name)) &&
    scalar(field, value(before, names)) !== scalar(field, value(patch, names))
  ).map(([field]) => field);
  let temperatureChanged = Object.hasOwn(patch, 'ignored') && Boolean(before?.ignored) !== Boolean(patch.ignored);
  if (patch.measurementsComplete === true && Array.isArray(patch.measurements) && beforeMeasurements !== null) {
    const previous = measurements(beforeMeasurements), next = measurements(patch.measurements);
    temperatureChanged ||= signature(previous) !== signature(next);
  }
  if (temperatureChanged) changed.push('temperature');
  return changed;
}

export function mergeDashboardConfirmationRecord(before, patch) {
  const record = { ...before, ...patch };
  for (const names of Object.values(fields)) {
    if (!names.some(name => Object.hasOwn(patch, name))) continue;
    const next = value(patch, names);
    names.forEach(name => { delete record[name]; });
    record[names[0]] = next;
  }
  if (patch.measurementsComplete === true) record.measurementsLoaded = true;
  return record;
}

export const bleConfirmationKey = row => `${row.uiId}:${row.attempt?.id ?? ''}`;
export function bleDashboardConfirmation(row, userId, cycleId) {
  if (row.importStatus !== 'incorporated' || !row.savedIsoDate ||
      row.attempt?.userId !== userId || row.attempt?.cycleId !== cycleId ||
      row.attempt?.isoDate !== row.savedIsoDate) return null;
  return { isoDate: row.savedIsoDate, fields: ['temperature'] };
}
