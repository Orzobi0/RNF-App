import React, { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import useBackClose from '@/hooks/useBackClose';
import { CHART_PRESETS, normalizeChartDisplayConfig } from '@/chart/core/chartDisplayConfig';
import standardPreview from '@/assets/chart-presets/standard.svg';
import balancedPreview from '@/assets/chart-presets/balanced.svg';
import mucusPreview from '@/assets/chart-presets/mucus.svg';
import numericPreview from '@/assets/chart-presets/mucusTemperature.svg';

const previews = { standard: standardPreview, balanced: balancedPreview, mucus: mucusPreview, mucusTemperature: numericPreview };

// Uses the chart's retained surface, including its existing forced rotation.
export function ChartDisplaySheetFrame({ title, description, children, footer, onClose, viewport, isRotated = false, busy = false }) {
  const panelRef = useRef(null);
  useBackClose(true, () => { if (!busy) onClose(); });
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
            onOpenAutoFocus={event => { event.preventDefault(); panelRef.current?.focus({ preventScroll: true }); }}
            onCloseAutoFocus={event => event.preventDefault()}
            className="pointer-events-auto flex max-h-full w-full max-w-[430px] flex-col overflow-hidden rounded-t-[24px] border border-[#e5d3db] bg-white text-[#49313d] shadow-[0_-8px_24px_rgba(112,69,84,.12)] outline-none"
            style={!surface ? { maxHeight: 'calc(100dvh - env(safe-area-inset-top))', paddingBottom: 'env(safe-area-inset-bottom)' } : undefined}>
            <header className="shrink-0 px-4 pt-4 pb-3">
              <div aria-hidden="true" className="mx-auto mb-[15px] h-1 w-[34px] rounded bg-[#d9cbd3]" />
              <div className="flex items-center justify-between gap-2">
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
  const [draft, setDraft] = useState(() => normalizeChartDisplayConfig(value));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const apply = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try { await onApply(normalizeChartDisplayConfig(draft)); }
    catch { setError('No se pudo guardar. Inténtalo de nuevo.'); setBusy(false); }
  };
  return (
    <ChartDisplaySheetFrame {...surface} onClose={onClose} busy={busy} title="Personalizar gráfica"
      description="Elige cómo quieres ver tus registros."
      footer={<>
        <div className="flex gap-2 text-sm font-semibold">
          <button type="button" disabled={busy} onClick={onClose} className="flex-1 rounded-xl border border-[#e5d3db] p-2.5">Cancelar</button>
          <button type="button" disabled={busy} onClick={apply} className="flex-1 rounded-xl border border-[#d85c70] bg-[#d85c70] p-2.5 text-white disabled:opacity-60">{busy ? 'Guardando…' : 'Aplicar'}</button>
        </div>
        <p className="mt-2.5 text-center text-xs text-[#866d79]">Restablecer: selecciona Estándar y aplica.</p>
      </>}>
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
      <section className="mt-4 border-t border-[#f1e3e8] pt-3.5">
        <h3 className="mb-1 text-[15px] font-semibold">Temperatura</h3>
        <div className="flex gap-[3px] rounded-xl border border-[#e5d3db] bg-[#fcf7f9] p-[3px]" role="group" aria-label="Presentación de temperatura">
          {[['curve', 'Gráfica'], ['numeric', 'Solo valor'], ['hidden', 'Oculta']].map(([mode, label]) => (
            <button type="button" key={mode} disabled={busy} aria-pressed={draft.thermalMode === mode}
              onClick={() => setDraft(previous => ({ ...previous, thermalMode: mode }))}
              className={`flex-1 rounded-[9px] px-[3px] py-2 text-xs ${draft.thermalMode === mode ? 'bg-white font-semibold text-[#863b56] shadow-sm' : 'text-[#704554]'}`}>{label}</button>
          ))}
        </div>
        <p className="my-2 text-xs text-[#866d79]">Cambia únicamente la presentación. Tus mediciones se conservan.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </section>
    </ChartDisplaySheetFrame>
  );
}
