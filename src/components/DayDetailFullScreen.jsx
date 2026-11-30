import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft, ChevronLeft, ChevronRight, Edit2, Heart, Trash2,
  Thermometer, Droplets, Circle, FileText, Plus, Loader2,
} from 'lucide-react';
import { PeakModeButton } from '@/components/ui/peak-mode-button';
import { measurementDisplay, measurementsFromRecord } from '@/lib/temperatureMeasurements';
import { cn } from '@/lib/utils';

/**
 * Lectura ampliada del DayDetail. No tiene persistencia ni editores propios:
 * todas las acciones utilizan los callbacks del DayDetail compacto.
 */
export default function DayDetailFullScreen({
  inline = false,
  isoDate, formattedDate, cycleDay, details, record,
  canPrevious = false, canNext = false, onPrevious, onNext, onClose,
  peakMode, peakAriaLabel, isPeakDay, peakBusy, peakIndicatorLabel, onPeak,
  symbolClasses, symbolPatternClass, symbolUiState, symbolLabel, onSymbol,
  onEditAll, onTemperatures, temperatureLoading, temperatureError,
  measurementCount, onSensation, onAppearance, onObservations,
  showRelations, hasRelations, onRelations, onDelete, hasPersistedRecord, isProcessing,
}) {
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

  const selected = measurementsFromRecord(record).find((m) => m.selected) ?? null;
  const value = selected ? measurementDisplay(selected) : '—';
  const time = selected?.use_corrected && selected?.time_corrected
    ? selected.time_corrected : selected?.time || details?.timeValue || '';
  const sensation = String(details?.mucusSensation ?? '').trim();
  const appearance = String(details?.mucusAppearance ?? '').trim();
  const observations = String(details?.observationsText ?? '').trim();
  const corrected = Boolean(selected?.use_corrected && selected?.temperature_corrected !== '' && selected?.temperature_corrected != null);

  const cell = 'relative w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300';
  const accent = 'pointer-events-none absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full';

  const content = (
    <div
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
        <header className="relative mb-3 flex min-h-12 items-center justify-between gap-1">
          {inline
            ? <span className="h-11 w-10 shrink-0" aria-hidden="true" />
            : <button
                type="button" onClick={onClose} aria-label="Volver al detalle compacto"
                className="z-10 flex h-11 w-10 shrink-0 items-center justify-center rounded-xl text-rose-600 focus-visible:ring-2 focus-visible:ring-rose-300"
              ><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>}
          <h1 className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[14px] font-semibold text-subtitulo sm:text-lg">
            Detalle del día
          </h1>
          <div className="z-10 ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button" onClick={onSymbol}
              aria-label={`Editar símbolo: ${symbolLabel}`} title={symbolLabel}
              className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-full border focus-visible:ring-2 focus-visible:ring-rose-300', symbolClasses, symbolPatternClass)}
            >{symbolUiState === 'no-record' && <Plus className="h-3 w-3 text-slate-400" aria-hidden="true" />}</button>
            <PeakModeButton
              mode={peakMode} size="sm" onClick={onPeak} aria-pressed={isPeakDay}
              aria-label={peakAriaLabel} disabled={peakBusy}
            />
            <button
              type="button" onClick={onEditAll} aria-label="Editar registro en el formulario completo"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-subtitulo focus-visible:ring-2 focus-visible:ring-rose-300"
              disabled={isProcessing}
            ><Edit2 className="h-5 w-5" aria-hidden="true" /></button>
          </div>
        </header>

        <main className="rounded-3xl border border-rose-200/70 bg-white p-3 shadow-[0_3px_10px_rgba(216,92,112,0.04)] sm:p-5">
          <nav className="mb-4 grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1" aria-label="Navegación entre días">
            <button type="button" onClick={onPrevious} disabled={!canPrevious}
              aria-label="Día anterior" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronLeft aria-hidden="true" /></button>
            <div className="min-w-0 text-center">
              <p className="truncate text-[16px] font-semibold text-subtitulo">{formattedDate || isoDate}</p>
              {cycleDay != null && <p className="text-xs text-slate-500">Día {cycleDay} del ciclo</p>}
              {peakIndicatorLabel && <p className="text-xs font-medium text-rose-600">{peakIndicatorLabel}</p>}
            </div>
            <button type="button" onClick={onNext} disabled={!canNext}
              aria-label="Día siguiente" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronRight aria-hidden="true" /></button>
          </nav>

          <section className="relative mb-3 rounded-2xl border border-slate-200/80 p-3">
            <span className={cn(accent, 'bg-temp opacity-65')} aria-hidden="true" />
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#A76C21]">
              <Thermometer className="h-[18px] w-[18px]" aria-hidden="true" />Temperatura
            </h2>
            <button type="button" onClick={onTemperatures} disabled={isProcessing || temperatureLoading}
              className="w-full rounded-lg text-left focus-visible:ring-2 focus-visible:ring-amber-300"
              aria-label="Ver o editar temperaturas"
            >
              <span className={cn('text-2xl font-semibold tabular-nums text-amber-700', record?.ignored && 'line-through opacity-60')}>{value}</span>
              {time && <span className="ml-3 text-sm tabular-nums text-slate-500">{time}</span>}
              <div className="mt-1 text-xs text-slate-500">
                {corrected ? 'Valor corregido seleccionado' : selected ? 'Medición seleccionada' : 'Sin temperatura registrada'}
                {record?.ignored && ' · Despreciada'}
              </div>
            </button>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs sm:text-sm">
              <span className="text-slate-500">{measurementCount === null ? 'Consultando mediciones…' : measurementCount < 0 ? 'Total de mediciones no disponible' : `${measurementCount} ${measurementCount === 1 ? 'medición registrada' : 'mediciones registradas'}`}</span>
              <button type="button" onClick={onTemperatures} disabled={temperatureLoading || isProcessing}
                className="flex min-h-10 items-center gap-1 font-semibold text-amber-700 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300"
              >{temperatureLoading ? 'Cargando…' : 'Ver mediciones'}<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            {temperatureError && <p role="alert" className="mt-2 text-xs text-rose-700">{temperatureError}</p>}
          </section>

          <section className="relative mb-3 rounded-2xl border border-slate-200/80 p-3">
            <span className={cn(accent, 'bg-sensacion opacity-55')} aria-hidden="true" />
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#357E83]">
              <Droplets className="h-[18px] w-[18px]" aria-hidden="true" />Moco cervical
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-3">
              <button type="button" className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-sky-300" onClick={onSensation} aria-label="Editar sensación">
                <span className="mb-1 block text-xs font-semibold text-[#337E99]">Sensación</span>
                <span className={cn('block whitespace-pre-wrap break-words text-sm leading-relaxed', !sensation && 'text-slate-400')}>{sensation || '—'}</span>
              </button>
              <span className="bg-slate-200" aria-hidden="true" />
              <button type="button" className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-emerald-300" onClick={onAppearance} aria-label="Editar apariencia">
                <span className="mb-1 block text-xs font-semibold text-[#398469]">Apariencia</span>
                <span className={cn('block whitespace-pre-wrap break-words text-sm leading-relaxed', !appearance && 'text-slate-400')}>{appearance || '—'}</span>
              </button>
            </div>
          </section>

          <section className="relative mb-3 rounded-2xl border border-slate-200/80 p-3">
            <span className={cn(accent, 'bg-observaciones opacity-60')} aria-hidden="true" />
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#9163A8]">
              <FileText className="h-[18px] w-[18px]" aria-hidden="true" />Observaciones
            </h2>
            <button type="button" onClick={onObservations} aria-label="Editar observaciones" className="w-full min-h-10 whitespace-pre-wrap break-words text-left text-sm leading-relaxed focus-visible:ring-2 focus-visible:ring-violet-300">
              <span className={cn(!observations && 'text-slate-400')}>{observations || '—'}</span>
            </button>
          </section>

          <div className="flex items-center justify-end gap-2 pt-1">
            {showRelations && <button type="button" onClick={onRelations} disabled={isProcessing} aria-label={hasRelations ? 'Hubo relaciones' : 'Sin relaciones'}
              className={cn('flex h-11 w-11 items-center justify-center rounded-full border border-slate-200', hasRelations ? 'bg-rose-50 text-rose-600' : 'text-slate-400')}
            ><Heart className={cn('h-5 w-5', hasRelations && 'fill-current')} aria-hidden="true" /></button>}
            {hasPersistedRecord && <button type="button" onClick={onDelete} disabled={isProcessing} aria-label="Eliminar registro"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 text-slate-500"
            >{isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}</button>}
          </div>
        </main>
      </div>
    </div>
  );
  return inline ? content : createPortal(content, document.body);
}
