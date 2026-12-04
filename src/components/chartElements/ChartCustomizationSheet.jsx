import React, { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import useBackClose from '@/hooks/useBackClose';
import { CHART_PRESETS, isCustomizedChartDisplay, normalizeChartDisplayConfig } from '@/chart/core/chartDisplayConfig';
import { ArrowLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import ChartAdvancedCustomization from './ChartAdvancedCustomization';
import standardPreview from '@/assets/chart-presets/standard.svg';
import balancedPreview from '@/assets/chart-presets/balanced.svg';
import mucusPreview from '@/assets/chart-presets/mucus.svg';
import numericPreview from '@/assets/chart-presets/mucusTemperature.svg';

const previews = { standard: standardPreview, balanced: balancedPreview, mucus: mucusPreview, mucusTemperature: numericPreview };

// Uses the chart's retained surface, including its existing forced rotation.
export function ChartDisplaySheetFrame({ title, description, children, footer, onClose, onBack, viewport, isRotated = false, busy = false }) {
  const panelRef = useRef(null);
  useBackClose(true, () => { if (!busy) (onBack ?? onClose)(); });
  const surface = viewport?.w > 0 && viewport?.h > 0;
  const style = surface ? {
    left: viewport.x + viewport.w / 2, top: viewport.y + viewport.h / 2,
    width: isRotated ? viewport.h : viewport.w, height: isRotated ? viewport.w : viewport.h,
    transform: `translate(-50%, -50%) rotate(${isRotated ? 90 : 0}deg)`,
  } : { inset: 0 };
  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[500] bg-black/30" />
        <div className="pointer-events-none fixed z-[501] flex items-end justify-center" style={style}>
          <Dialog.Content ref={panelRef} tabIndex={-1}
            onEscapeKeyDown={event => { if (busy || onBack) { event.preventDefault(); if (!busy) onBack(); } }}
            onOpenAutoFocus={event => { event.preventDefault(); panelRef.current?.focus({ preventScroll: true }); }}
            onCloseAutoFocus={event => event.preventDefault()}
            className="pointer-events-auto flex max-h-full w-full max-w-[430px] flex-col overflow-hidden rounded-t-[24px] border border-[#e5d3db] bg-white text-[#49313d] shadow-[0_-8px_24px_rgba(112,69,84,.12)] outline-none"
            style={!surface ? { maxHeight: 'calc(100dvh - env(safe-area-inset-top))', paddingBottom: 'env(safe-area-inset-bottom)' } : undefined}>
            <header className="shrink-0 px-4 pt-4 pb-3">
              <div aria-hidden="true" className="mx-auto mb-[15px] h-1 w-[34px] rounded bg-[#d9cbd3]" />
              <div className="flex items-center justify-between gap-2">
                {onBack && <button type="button" disabled={busy} aria-label="Volver a las configuraciones" onClick={onBack} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg"><ArrowLeft size={20} /></button>}
                <Dialog.Title className="text-[19px] font-semibold">{title}</Dialog.Title>
                <Dialog.Close disabled={busy} className="h-9 w-9 shrink-0 rounded-lg text-xl" aria-label="Cerrar">×</Dialog.Close>
              </div>
              <Dialog.Description className="mt-1 text-xs text-[#78616d]">{description}</Dialog.Description>
            </header>
            <div className="min-h-0 overflow-y-auto px-4">{children}</div>
            <footer className="shrink-0 px-4 pt-[18px] pb-4">{footer}</footer>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function ChartCustomizationSheet({ value, onApply, onClose, ...surface }) {
  // Mounted only while open: each opening starts with the saved configuration.
  const [draft, setDraft] = useState(() => {
    const config = normalizeChartDisplayConfig(value);
    return { ...config, thermalMode: CHART_PRESETS[config.preset].thermalMode };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const customized = isCustomizedChartDisplay(draft);
  const apply = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await onApply(normalizeChartDisplayConfig({ ...draft, thermalMode: CHART_PRESETS[draft.preset].thermalMode })); }
    catch { setError('No se pudo guardar. Inténtalo de nuevo.'); setBusy(false); }
  };
  return (
    <ChartDisplaySheetFrame {...surface} onClose={onClose} onBack={advanced ? () => setAdvanced(false) : undefined} busy={busy} title={advanced ? 'Personalización avanzada' : 'Personalizar gráfica'}
      description={advanced ? 'Ajustar tamaños y proporciones' : 'Elige cómo quieres ver tus registros.'}
      footer={<>
        <div className="flex gap-2 text-sm font-semibold">
          <button type="button" disabled={busy} onClick={onClose} className="flex-1 rounded-xl border border-[#e5d3db] p-2.5">Cancelar</button>
          <button type="button" disabled={busy} onClick={apply} className="flex-1 rounded-xl border border-[#d85c70] bg-[#d85c70] p-2.5 text-white disabled:opacity-60">{busy ? 'Guardando…' : 'Aplicar'}</button>
        </div>
        <p className="mt-2.5 text-center text-xs text-[#866d79]">{CHART_PRESETS[draft.preset].label}{customized ? ' · Personalizada' : ''}</p>
      </>}>
      {advanced ? <ChartAdvancedCustomization draft={draft} setDraft={setDraft} busy={busy} /> : <>
      <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Configuración predefinida">
        {Object.entries(CHART_PRESETS).map(([key, preset]) => (
          <button key={key} type="button" disabled={busy} aria-pressed={draft.preset === key}
            onClick={() => setDraft(normalizeChartDisplayConfig(key))}
            className={`rounded-[14px] border p-2.5 text-center text-[13px] font-semibold ${draft.preset === key ? 'border-[#d85c70] bg-[#fff2f6] shadow-[inset_0_0_0_1px_#d85c7018]' : 'border-[#e5d3db] bg-white'}`}>
            <img src={previews[key]} alt="" className="mb-1.5 h-20 w-full rounded-md object-contain" />
            {preset.label}<span className="block text-xs font-normal text-[#866d79]">{preset.days.portrait} días</span>
          </button>
        ))}
      </div>
      <button type="button" disabled={busy} onClick={() => setAdvanced(true)} className="mt-3 flex min-h-14 w-full items-center gap-3 border-t border-[#f1e3e8] py-3 text-left">
        <SlidersHorizontal size={19} className="shrink-0 text-[#d85c70]" />
        <span className="flex-1"><span className="block text-sm font-semibold">Personalización avanzada</span><span className="block text-xs text-[#866d79]">Ajustar tamaños y proporciones</span></span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      <p className="mt-3 text-xs text-[#866d79]">Cambia únicamente la presentación. Tus mediciones se conservan.</p>
      </>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </ChartDisplaySheetFrame>
  );
}
