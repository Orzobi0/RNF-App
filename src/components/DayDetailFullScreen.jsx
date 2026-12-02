import { MucusSectionIcon } from '@/components/dataEntryForm/MucusSectionIcon';
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft, ChevronRight, Edit2, Heart, Trash2,
  Thermometer, FileText, Plus, Loader2,
} from 'lucide-react';
import { PeakModeButton } from '@/components/ui/peak-mode-button';
import {
  measurementDisplay,
  measurementSourceLabel,
  measurementsFromRecord
} from '@/lib/temperatureMeasurements';

import { useThermometerMetadata } from '@/contexts/ThermometerMetadataContext';
import { cn } from '@/lib/utils';

/**
 * Lectura ampliada del DayDetail. No tiene persistencia ni editores propios:
 * todas las acciones utilizan los callbacks del DayDetail compacto.
 */
export default function DayDetailFullScreen({
  confirmationScope,
  inline = false, integrated = false, id, gesturesDisabled = false, showYear = false,
  isoDate, formattedDate, cycleDay, details, record,
  canPrevious = false, canNext = false, onPrevious, onNext, onClose,
  peakMode, peakAriaLabel, isPeakDay, peakBusy, peakIndicatorLabel, onPeak,
  symbolClasses, symbolPatternClass, symbolUiState, symbolLabel, onSymbol,
  onEditAll, onTemperatures, temperatureLoading, temperatureError,
  measurementCount, onSensation, onAppearance, onObservations,
  showRelations, hasRelations, onRelations, onDelete, hasPersistedRecord, isProcessing,
}) {
  const gesture = useRef(null);
  const blocked = () => gesturesDisabled || Boolean(document.querySelector?.('[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"], [data-state="open"][role="menu"], [role="listbox"]')) || Boolean(window.getSelection?.()?.toString());
  const onPointerDown = (event) => {
    gesture.current = null;
    if (event.pointerType !== 'touch' || !event.isPrimary || blocked() || event.clientX < 24 || event.clientX > window.innerWidth - 24 || event.target.closest('button, a, input, textarea, select, [role="button"], [contenteditable="true"]')) return;
    gesture.current = { x: event.clientX, y: event.clientY, id: event.pointerId, time: event.timeStamp };
  };
  const onPointerMove = (event) => {
    const start = gesture.current;
    if (start && (Math.abs(event.clientY - start.y) > 20 && Math.abs(event.clientY - start.y) >= Math.abs(event.clientX - start.x))) gesture.current = null;
  };
  const onPointerUp = (event) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId || blocked() || event.timeStamp - start.time > 700) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (dx < 0 && canNext) onNext?.();
    if (dx > 0 && canPrevious) onPrevious?.();
  };
  const date = isoDate ? new Date(`${isoDate}T12:00:00`) : null;
  const validDate = date && !Number.isNaN(date.getTime());
  const weekday = validDate ? date.toLocaleDateString('es-ES', { weekday: 'short' }) : '';
  // Los ciclos archivados y las fechas de otro año necesitan contexto explícito.
  const includeYear = validDate && (showYear || date.getFullYear() !== new Date().getFullYear());
  const dateTitle = validDate ? `${date.getDate()} ${date.toLocaleDateString('es-ES', { month: 'long' })}${includeYear ? ` ${date.getFullYear()}` : ''}` : formattedDate || isoDate;
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    // Integrado en Mis registros: no es modal, no bloquea scroll ni el foco.
    if (inline) return undefined;
    const onKeyDown = (event) => {
      // Un editor Radix puede estar encima; su Escape no debe cerrar el detalle.
      if (document.querySelector('[data-state="open"][role="dialog"], [data-state="open"][role="alertdialog"]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const actions = [...(dialogRef.current?.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])') ?? [])]
        .filter((node) => node.getClientRects().length > 0);
      if (!actions.length) return;
      const first = actions[0];
      const last = actions[actions.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown, true);
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
    };
  }, [inline]);

  const metadata = useThermometerMetadata();

const selected = measurementsFromRecord(record)
  .find((m) => m.selected) ?? null;

const value = selected ? measurementDisplay(selected) : '—';
const hasTemperature = Boolean(selected && value !== '-');

const time = hasTemperature ? selected.time || '' : '';

const savedDevice = metadata.devices[selected?.device_key];

const sourceLabel = hasTemperature
  ? measurementSourceLabel(
      selected,
      savedDevice && Object.hasOwn(savedDevice, 'customName')
        ? savedDevice.customName
        : undefined
    ) || 'Origen no registrado'
  : '';
  const sensation = String(details?.mucusSensation ?? '').trim();
  const appearance = String(details?.mucusAppearance ?? '').trim();
  const observations = String(details?.observationsText ?? '').trim();
  const corrected = Boolean(selected?.use_corrected && selected?.temperature_corrected !== '' && selected?.temperature_corrected != null);


  const content = (
    <div
      data-dashboard-scope={confirmationScope}
      data-dashboard-surface="full"
      data-confirm-date={isoDate}
      id={id}
      ref={dialogRef}
      role={inline ? undefined : 'dialog'}
      aria-modal={inline ? undefined : 'true'}
      aria-label="Detalle del día"
      tabIndex={inline ? undefined : -1}
      className={inline
        ? 'w-full min-w-0 text-slate-700'
        : 'fixed inset-0 z-[80] overflow-y-auto overscroll-contain bg-[#FFF7F9] text-slate-700 outline-none'}
    >
      <div className={inline
        ? 'mx-auto w-full max-w-2xl'
        : 'mx-auto min-h-full w-full max-w-2xl px-3 pb-[max(28px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))] sm:px-5'}>
        <div className="grid gap-2 touch-pan-y touch-pinch-zoom" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { gesture.current = null; }} onPointerLeave={() => { gesture.current = null; }}>
          <section className={cn('bg-white', inline ? (integrated ? 'rounded-b-2xl px-3 py-2' : 'rounded-2xl border border-slate-200/80 px-3 py-2') : 'overflow-hidden rounded-[18px] border border-[#E5D3DB] shadow-[0_4px_12px_#70455408]')}>
        {!inline && <header className="relative isolate grid h-11 grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 overflow-hidden bg-[#FFF4F7] px-1.5">
          <svg aria-hidden="true" focusable="false" viewBox="0 0 400 88" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 h-full w-full ">
            <path d="M0 49 C98 8 162 95 264 64 C329 44 367 9 400 13 L400 88 L0 88 Z" fill="#FCE8EF" />
            <path d="M0 58 C103 15 163 86 262 66 C333 51 366 7 400 4 L400 31 C348 29 319 71 263 76 C168 96 81 24 0 76 Z" fill="#EBA0B8" opacity=".24" />
            <path d="M0 74 C90 28 165 98 264 78 C330 64 365 20 400 23 L400 37 C353 36 325 80 265 86 C159 106 86 49 0 85Z" fill="#D45870" opacity=".075" />
          </svg>
          <button type="button" onClick={onClose} aria-label="Volver al detalle compacto" className="flex h-11 w-11 items-center justify-center rounded-full text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-300"><ChevronLeft className="h-[18px] w-[18px]" aria-hidden="true" /></button>
          <h1 className="text-center text-[13px] font-semibold text-[#863B56]">Detalle del día</h1>
          <button type="button" onClick={onEditAll} disabled={isProcessing} aria-label={hasPersistedRecord ? 'Editar registro en el formulario completo' : 'Añadir registro'} className="flex h-11 w-11 items-center justify-center rounded-full text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50">
            <span className="flex h-9 w-9 items-center justify-center">{hasPersistedRecord ? <Edit2 className="h-[18px] w-[18px]" aria-hidden="true" /> : <Plus className="h-[18px] w-[18px]" aria-hidden="true" />}</span>
          </button>
        </header>}
          <nav className={cn("grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1", !inline && "min-h-11 bg-[#FCEBF0] px-1.5 pb-1")} aria-label="Navegación entre días">
            <button type="button" onClick={onPrevious} disabled={!canPrevious}
              aria-label="Día anterior" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronLeft className={inline ? undefined : "h-[18px] w-[18px]"} aria-hidden="true" /></button>
            <div className="min-w-0 text-center">
              <p aria-live="polite" className={cn("font-semibold leading-tight", inline ? "text-[18px] text-subtitulo" : "text-[17px] text-[#49313D]")}><span className="capitalize">{weekday}</span>{weekday ? ' ' : ''}{dateTitle}</p>
              <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
                {cycleDay != null && <span>Día {cycleDay} del ciclo</span>}
                {peakIndicatorLabel && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-600">{peakIndicatorLabel}</span>}
              </div>
            </div>
            <button type="button" onClick={onNext} disabled={!canNext}
              aria-label="Día siguiente" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronRight className={inline ? undefined : "h-[18px] w-[18px]"} aria-hidden="true" /></button>
          </nav>
          <div className={cn('grid gap-1 text-[11px] text-slate-500', inline ? 'mt-1 border-t border-rose-100 pt-1' : 'px-1.5 pb-1.5 pt-1', showRelations ? 'grid-cols-3' : 'grid-cols-2')}>
            <button type="button" data-confirm-field="symbol" onClick={onSymbol} aria-label={`Editar símbolo: ${symbolLabel}`} title={symbolLabel} className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:ring-2 focus-visible:ring-rose-300">
              <span className={cn('flex h-8 w-8 items-center justify-center rounded-full border', !inline && '!h-[29px] !w-[29px]', symbolClasses, symbolPatternClass)}>{symbolUiState === 'no-record' && <Plus className="h-4 w-4" aria-hidden="true" />}</span>Símbolo
            </button>
            <div className="flex min-h-11 flex-col items-center justify-center gap-0.5">
              <PeakModeButton data-confirm-field="peak" mode={peakMode} size="sm" label="" className={cn("relative gap-0 !shadow-none after:absolute after:-inset-1.5 after:rounded-full motion-reduce:transition-none motion-reduce:transform-none", inline ? "!h-8 !w-8" : "!h-[29px] !w-[29px]")} onClick={onPeak} aria-pressed={isPeakDay} aria-label={peakAriaLabel} disabled={peakBusy} />
              <span>Pico</span>
            </div>
            {showRelations && <button type="button" data-confirm-field="relations" onClick={onRelations} disabled={isProcessing} aria-pressed={Boolean(hasRelations)} aria-label={hasRelations ? 'Hubo relaciones' : 'Sin relaciones'} className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:ring-2 focus-visible:ring-rose-300 disabled:opacity-50">
              <span className={cn('flex h-8 w-8 items-center justify-center rounded-full border', !inline && '!h-[29px] !w-[29px]', hasRelations ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-slate-200 bg-white text-slate-400')}><Heart className={cn('h-5 w-5', hasRelations && 'fill-current')} aria-hidden="true" /></span>Relaciones
            </button>}
          </div>
          </section>


          <div className="overflow-hidden rounded-[15px] border border-[#E7DCE2] bg-white">
          <section className="relative px-3 py-[14px] [&:not(:first-child)]:shadow-[0_-2px_0_#f4edf0,0_-3px_0_#eadddf]">
            <h2 className="mb-2 relative flex min-h-7 items-center gap-2 text-[15px] font-[650] leading-5 text-[#A76C21]">
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-[3px] left-0 h-px w-full opacity-[.27]" style={{ background: 'linear-gradient(90deg,#E3A65B,#fff)' }} />
              <Thermometer className="h-[18px] w-[18px]" aria-hidden="true" />Temperatura
            </h2>
            <button type="button" onClick={onTemperatures} disabled={isProcessing || temperatureLoading}
              className="flex min-h-[42px] w-full items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-amber-300"
              data-confirm-field="temperature" aria-label="Ver o editar temperaturas"
            >
              <span className={cn('shrink-0 whitespace-nowrap text-[20px] font-semibold tabular-nums text-amber-700', record?.ignored && 'line-through opacity-60')}>{value}</span>
              <span className="min-w-0 text-xs text-slate-500">
  {time && (
    <span className="block font-medium tabular-nums">
      {time}
    </span>
  )}

  <span className="block text-[11px] break-words">
    {hasTemperature
      ? sourceLabel
      : 'Sin temperatura registrada'}

    {hasTemperature && corrected && ' · Corregida'}

    {hasTemperature && record?.ignored && ' · Despreciada'}
  </span>

  {hasTemperature && corrected &&
    selected.time_corrected &&
    selected.time_corrected !== time && (
      <span className="block text-[10px]">
        Hora corregida: {selected.time_corrected}
      </span>
    )}
</span>
            </button>
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-0 text-xs sm:text-sm">
              <span className="text-slate-500">{measurementCount === null ? 'Consultando mediciones…' : measurementCount < 0 ? 'Total de mediciones no disponible' : `${measurementCount} ${measurementCount === 1 ? 'medición registrada' : 'mediciones registradas'}`}</span>
              <button type="button" onClick={onTemperatures} disabled={temperatureLoading || isProcessing}
                className="flex min-h-11 items-center gap-1 font-semibold text-amber-700 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300"
              >{temperatureLoading ? 'Cargando…' : 'Ver mediciones'}<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            {temperatureError && <p role="alert" className="mt-2 text-xs text-rose-700">{temperatureError}</p>}
          </section>

          <section className="relative px-3 py-[14px] [&:not(:first-child)]:shadow-[0_-2px_0_#f4edf0,0_-3px_0_#eadddf]">
            <h2 className="mb-2 relative flex min-h-7 items-center gap-2 text-[15px] font-[650] leading-5 text-[#357E83]">
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-[3px] left-0 h-px w-full opacity-[.27]" style={{ background: 'linear-gradient(90deg,#56B4B5,#fff)' }} />
              <MucusSectionIcon className="h-[18px] w-[18px]" />Moco cervical
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-3">
              <button type="button" className="flex min-w-0 flex-col items-stretch justify-start text-left focus-visible:ring-2 focus-visible:ring-sky-300" onClick={onSensation} data-confirm-field="sensation" aria-label="Editar sensación">
                <span className="mb-1 block text-sm font-semibold text-[#337E99]">Sensación</span>
                <span className={cn('block whitespace-pre-wrap [overflow-wrap:anywhere] text-[17px] font-semibold leading-relaxed', !sensation && 'text-slate-400')}>{sensation || '—'}</span>
              </button>
              <span className="bg-slate-200" aria-hidden="true" />
              <button type="button" className="flex min-w-0 flex-col items-stretch justify-start text-left focus-visible:ring-2 focus-visible:ring-emerald-300" onClick={onAppearance} data-confirm-field="appearance" aria-label="Editar apariencia">
                <span className="mb-1 block text-sm font-semibold text-[#398469]">Apariencia</span>
                <span className={cn('block whitespace-pre-wrap [overflow-wrap:anywhere] text-[17px] font-semibold leading-relaxed', !appearance && 'text-slate-400')}>{appearance || '—'}</span>
              </button>
            </div>
          </section>

          <section className="relative px-3 py-[14px] [&:not(:first-child)]:shadow-[0_-2px_0_#f4edf0,0_-3px_0_#eadddf]">
            <h2 className="mb-2 relative flex min-h-7 items-center gap-2 text-[15px] font-[650] leading-5 text-[#9163A8]">
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-[3px] left-0 h-px w-full opacity-[.27]" style={{ background: 'linear-gradient(90deg,#AD81C8,#fff)' }} />
              <FileText className="h-[18px] w-[18px]" aria-hidden="true" />Observaciones
            </h2>
            <button type="button" onClick={onObservations} data-confirm-field="observations" aria-label="Editar observaciones" className="w-full min-h-10 whitespace-pre-wrap [overflow-wrap:anywhere] text-left text-base leading-relaxed focus-visible:ring-2 focus-visible:ring-violet-300">
              <span className={cn(
                observations ? 'font-semibold' : 'text-slate-400'
                )}>
                {observations || '—'}
              </span>
            </button>
          </section>

          </div>

          {hasPersistedRecord && <div className="flex justify-end px-1 text-xs">
            <button type="button" onClick={onDelete} disabled={isProcessing} aria-label="Eliminar registro"
              className="flex min-h-11 items-center justify-center gap-2 text-slate-500"
            >{isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Eliminar registro</button>
          </div>}
        </div>
      </div>
    </div>
  );
  return inline ? content : createPortal(content, document.body);
}
