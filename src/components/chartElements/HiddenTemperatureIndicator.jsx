import React from 'react';
import { normalizeTemp } from '@/chart/core/temperatureUtils';

export const hasHiddenTemperatures = (mode, records = []) => mode === 'hidden' && records.some(record =>
  [record?.displayTemperature, record?.temperature_chart, record?.temperature_raw, record?.temperature_corrected]
    .some(value => normalizeTemp(value) !== null) ||
  (Array.isArray(record?.measurements) && record.measurements.some(measurement =>
    [measurement?.temperature, measurement?.temperature_corrected].some(value => normalizeTemp(value) !== null)))
);

export default function HiddenTemperatureIndicator() {
  return <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-[#A36B80]" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    role="img" aria-label="Este ciclo contiene temperaturas ocultas en esta vista">
    <title>Este ciclo contiene temperaturas ocultas en esta vista</title>
    <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0Z" />
    <path d="M11.5 10v7M3 3l18 18" />
  </svg>;
}
