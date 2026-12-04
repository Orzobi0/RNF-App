import React, { useEffect, useRef, useState } from 'react';
import { CHART_PRESETS, CHART_ROW_SURFACES, normalizeChartDisplayConfig, withHorizontalDays } from '@/chart/core/chartDisplayConfig';
import ChartDisplayPreview from './ChartDisplayPreview';

function Slider({ label, value, min, max, step = 1, display = String(value), color = '#D85C70', onChange, disabled }) {
  // Keep the scale fixed during a gesture, including a valid older preference
  // outside the initial UI range. Opening the editor never clamps that value.
  const bounds = useRef({ min: Math.min(min, value), max: Math.max(max, value) });
  return <label className="block py-1 text-sm">
    <span className="flex justify-between gap-3"><span>{label}</span><output className="font-semibold tabular-nums" style={{ color }}>{display}</output></span>
    <input type="range" aria-label={label} aria-valuetext={display} min={bounds.current.min} max={bounds.current.max} step={step} value={value}
      disabled={disabled} onChange={event => onChange(Number(event.target.value))}
      className="h-11 w-full cursor-pointer rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
      style={{ accentColor: color }} />
  </label>;
}

export default function ChartAdvancedCustomization({ draft, setDraft, busy }) {
  const [orientation, setOrientation] = useState('portrait');
  const heading = useRef(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  const preset = CHART_PRESETS[draft.preset];
  const update = patch => setDraft(previous => normalizeChartDisplayConfig({ ...previous, ...patch }));
  return <div>
    <h3 ref={heading} tabIndex={-1} className="font-semibold outline-none">{preset.label}</h3>
    <div className="mt-2 flex gap-2" role="group" aria-label="Orientación de la vista previa">
      {[['portrait', 'Vertical'], ['landscape', 'Horizontal']].map(([value, label]) =>
        <button key={value} type="button" disabled={busy} aria-pressed={orientation === value} onClick={() => setOrientation(value)}
          className={`min-h-11 flex-1 rounded-lg border text-sm ${orientation === value ? 'border-[#d85c70] bg-[#fff2f6] text-[#863b56]' : 'border-[#e5d3db]'}`}>{label}</button>)}
    </div>
    <ChartDisplayPreview config={draft} orientation={orientation} />
    <fieldset disabled={busy} className="mt-4 border-t border-[#f1e3e8] pt-3">
      <legend className="px-1 text-sm font-semibold">Anchura de columnas</legend>
      <Slider label="Días visibles en vertical" value={draft.days.portrait} min={3} max={10} display={`${draft.days.portrait} días`}
        onChange={portrait => update({ days: { ...draft.days, portrait } })} />
      <Slider label="Días visibles en horizontal" value={draft.days.landscape} min={6} max={28} display={`${draft.days.landscape} días`}
        onChange={days => setDraft(previous => withHorizontalDays(previous, days))} />
      <p className="text-xs text-[#866d79]">Objetivos sujetos al espacio y a la legibilidad. Horizontal: {draft.days.landscape} días a pantalla completa y {draft.days.landscapeInline} en vista integrada.</p>
    </fieldset>
    <fieldset disabled={busy} className="mt-4 border-t border-[#f1e3e8] pt-3">
      <legend className="px-1 text-sm font-semibold">Distribución vertical</legend>
      {preset.thermalMode === 'curve' && <>
        <Slider label="Altura de la curva térmica" value={draft.curveRatio === null ? 15 : draft.curveRatio * 100}
          min={draft.preset === 'standard' ? 15 : 20} max={70} step={5} display={draft.curveRatio === null ? 'Original' : `${Math.round(draft.curveRatio * 100)} %`}
          onChange={value => update({ curveRatio: value === 15 ? null : value / 100 })} />
        {draft.preset === 'standard' && <p className="mb-2 text-xs text-[#866d79]">Primera posición: altura original automática. Después, del 20 % al 70 %.</p>}
      </>}
      {[['sensation', 'Sensación'], ['appearance', 'Apariencia'], ['observations', 'Observaciones']].map(([key, label]) =>
        <Slider key={key} label={`Altura relativa de ${label.toLowerCase()}`} min={0.25} max={4} step={0.25}
          color={CHART_ROW_SURFACES[key].color} value={draft.rowWeights[key]} display={`${draft.rowWeights[key]}×`}
          onChange={value => update({ rowWeights: { ...draft.rowWeights, [key]: value } })} />)}
      <p className="text-xs text-[#866d79]">Las tres filas comparten el espacio disponible. Si todas alcanzan su altura mínima, no queda espacio para redistribuir.</p>
    </fieldset>
    <fieldset disabled={busy} className="mt-4 border-t border-[#f1e3e8] pt-3">
      <legend className="px-1 text-sm font-semibold">Legibilidad</legend>
      <Slider label="Tamaño del texto" value={draft.textSize} min={draft.preset === 'standard' ? 9 : 11} max={16} display={`${draft.textSize} px`}
        onChange={textSize => update({ textSize })} />
      {draft.preset !== 'standard' && draft.textSize < 11 && <p className="text-xs text-[#866d79]">Esta vista muestra el texto como mínimo a 11 px para facilitar la lectura.</p>}
    </fieldset>
    <button type="button" disabled={busy} className="my-2 min-h-11 w-full rounded-lg border border-[#e5d3db] text-sm text-[#863b56]"
      onClick={() => setDraft(normalizeChartDisplayConfig(draft.preset))}>Restablecer valores originales</button>
  </div>;
}
