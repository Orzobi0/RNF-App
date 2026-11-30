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
  inline = false, id, gesturesDisabled = false, showYear = false,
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
  const weekday = validDate ? date.toLocaleDateString('es-ES', { weekday: 'long' }) : '';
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

  const selected = measurementsFromRecord(record).find((m) => m.selected) ?? null;
  const value = selected ? measurementDisplay(selected) : '—';
  const time = selected?.use_corrected && selected?.time_corrected
    ? selected.time_corrected : selected?.time || details?.timeValue || '';
  const sensation = String(details?.mucusSensation ?? '').trim();
  const appearance = String(details?.mucusAppearance ?? '').trim();
  const observations = String(details?.observationsText ?? '').trim();
  const corrected = Boolean(selected?.use_corrected && selected?.temperature_corrected !== '' && selected?.temperature_corrected != null);


  const content = (
    <div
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
        {!inline && <header className="mb-3 flex items-center gap-3">
          <button type="button" onClick={onClose} aria-label="Volver al detalle compacto" className="flex h-11 w-11 items-center justify-center text-rose-600"><ArrowLeft aria-hidden="true" /></button>
          <h1 className="text-sm font-semibold text-subtitulo">Detalle del día</h1>
        </header>}
        <div className="grid gap-2.5 touch-pan-y touch-pinch-zoom" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { gesture.current = null; }} onPointerLeave={() => { gesture.current = null; }}>
          <section className="rounded-2xl border border-slate-200/80 bg-white p-3">
          <nav className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-1" aria-label="Navegación entre días">
            <button type="button" onClick={onPrevious} disabled={!canPrevious}
              aria-label="Día anterior" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronLeft aria-hidden="true" /></button>
            <div className="min-w-0 text-center">
              <p className="text-[11px] capitalize text-slate-500">{weekday}</p>
              <p aria-live="polite" className="text-[20px] font-semibold leading-tight text-subtitulo">{dateTitle}</p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500">
                {cycleDay != null && <span>Día {cycleDay} del ciclo</span>}
                {peakIndicatorLabel && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-600">{peakIndicatorLabel}</span>}
              </div>
            </div>
            <button type="button" onClick={onNext} disabled={!canNext}
              aria-label="Día siguiente" className="flex h-11 w-11 items-center justify-center rounded-xl text-rose-600 disabled:opacity-25 focus-visible:ring-2 focus-visible:ring-rose-300"
            ><ChevronRight aria-hidden="true" /></button>
          </nav>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-rose-100 pt-2 text-[11px] text-slate-500">
            <button type="button" onClick={onSymbol} aria-label={`Editar símbolo: ${symbolLabel}`} title={symbolLabel} className="flex min-h-[55px] flex-col items-center justify-center gap-1">
              <span className={cn('flex h-[34px] w-[34px] items-center justify-center rounded-full border', symbolClasses, symbolPatternClass)}>{symbolUiState === 'no-record' && <Plus className="h-4 w-4" aria-hidden="true" />}</span>Símbolo
            </button>
            <div className="flex flex-col items-center justify-center gap-1">
              <PeakModeButton mode={peakMode} size="sm" label="" className="h-11 w-11 gap-0 shadow-none motion-reduce:transition-none motion-reduce:transform-none" onClick={onPeak} aria-pressed={isPeakDay} aria-label={peakAriaLabel} disabled={peakBusy} />
              <span>Pico</span>
            </div>
            <button type="button" onClick={onEditAll} disabled={isProcessing} aria-label={hasPersistedRecord ? 'Editar registro en el formulario completo' : 'Añadir registro'} className="flex min-h-[55px] flex-col items-center justify-center gap-1">
              <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-rose-50 text-rose-600">{hasPersistedRecord ? <Edit2 className="h-[19px] w-[19px]" aria-hidden="true" /> : <Plus className="h-[19px] w-[19px]" aria-hidden="true" />}</span>
              {hasPersistedRecord ? 'Editar' : 'Añadir'}
            </button>
          </div>
          </section>


          <section className="relative rounded-2xl border border-slate-200/80 bg-white p-3">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#A76C21]">
              <Thermometer className="h-[18px] w-[18px]" aria-hidden="true" />Temperatura
            </h2>
            <button type="button" onClick={onTemperatures} disabled={isProcessing || temperatureLoading}
              className="flex min-h-[42px] w-full items-center gap-3 rounded-lg text-left focus-visible:ring-2 focus-visible:ring-amber-300"
              aria-label="Ver o editar temperaturas"
            >
              <span className={cn('shrink-0 whitespace-nowrap text-[25px] font-semibold tabular-nums text-amber-700', record?.ignored && 'line-through opacity-60')}>{value}</span>
              <span className="text-xs text-slate-500">
                {time && <span className="block tabular-nums">{time}</span>}
                <span className="block text-[11px]">
                {corrected ? 'Valor corregido seleccionado' : selected ? 'Medición seleccionada' : 'Sin temperatura registrada'}
                {record?.ignored && ' · Despreciada'}
                </span>
              </span>
            </button>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs sm:text-sm">
              <span className="text-slate-500">{measurementCount === null ? 'Consultando mediciones…' : measurementCount < 0 ? 'Total de mediciones no disponible' : `${measurementCount} ${measurementCount === 1 ? 'medición registrada' : 'mediciones registradas'}`}</span>
              <button type="button" onClick={onTemperatures} disabled={temperatureLoading || isProcessing}
                className="flex min-h-10 items-center gap-1 font-semibold text-amber-700 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-amber-300"
              >{temperatureLoading ? 'Cargando…' : 'Ver mediciones'}<ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            {temperatureError && <p role="alert" className="mt-2 text-xs text-rose-700">{temperatureError}</p>}
          </section>

          <section className="relative rounded-2xl border border-slate-200/80 bg-white p-3">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#357E83]">
              <Droplets className="h-[18px] w-[18px]" aria-hidden="true" />Moco cervical
            </h2>
            <div className="grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-3">
              <button type="button" className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-sky-300" onClick={onSensation} aria-label="Editar sensación">
                <span className="mb-1 block text-xs font-semibold text-[#337E99]">Sensación</span>
                <span className={cn('block whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed', !sensation && 'text-slate-400')}>{sensation || '—'}</span>
              </button>
              <span className="bg-slate-200" aria-hidden="true" />
              <button type="button" className="min-w-0 text-left focus-visible:ring-2 focus-visible:ring-emerald-300" onClick={onAppearance} aria-label="Editar apariencia">
                <span className="mb-1 block text-xs font-semibold text-[#398469]">Apariencia</span>
                <span className={cn('block whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed', !appearance && 'text-slate-400')}>{appearance || '—'}</span>
              </button>
            </div>
          </section>

          <section className="relative rounded-2xl border border-slate-200/80 bg-white p-3">
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#9163A8]">
              <FileText className="h-[18px] w-[18px]" aria-hidden="true" />Observaciones
            </h2>
            <button type="button" onClick={onObservations} aria-label="Editar observaciones" className="w-full min-h-10 whitespace-pre-wrap [overflow-wrap:anywhere] text-left text-sm leading-relaxed focus-visible:ring-2 focus-visible:ring-violet-300">
              <span className={cn(!observations && 'text-slate-400')}>{observations || '—'}</span>
            </button>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
            {showRelations && <button type="button" onClick={onRelations} disabled={isProcessing} aria-label={hasRelations ? 'Hubo relaciones' : 'Sin relaciones'}
              className={cn('flex min-h-11 items-center justify-center gap-2', hasRelations ? 'bg-rose-50 text-rose-600' : 'text-slate-400')}
            ><Heart className={cn('h-5 w-5', hasRelations && 'fill-current')} aria-hidden="true" />{hasRelations ? 'Hubo relaciones' : 'Sin relaciones'}</button>}
            {hasPersistedRecord && <button type="button" onClick={onDelete} disabled={isProcessing} aria-label="Eliminar registro"
              className="ml-auto flex min-h-11 items-center justify-center gap-2 text-slate-500"
            >{isProcessing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}Eliminar registro</button>}
          </div>
        </div>
      </div>
    </div>
  );
  return inline ? content : createPortal(content, document.body);
}
