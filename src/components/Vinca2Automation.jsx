import React, { useRef, useState } from 'react';
import { useThermometerMetadata } from '@/contexts/ThermometerMetadataContext';
import { Button } from '@/components/ui/button';
import { ChevronRight, Thermometer } from 'lucide-react';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import Vinca2ThermometerDrawing from '@/components/Vinca2ThermometerDrawing';

function useModeChoice(deviceKey, onChosen) {
  const metadata = useThermometerMetadata();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const choose = async mode => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      if (!metadata.chooseIncorporationMode) throw new Error('Ajustes no disponibles.');
      await metadata.chooseIncorporationMode(deviceKey, mode);
      onChosen?.();
    } catch { setError('No se pudo confirmar la preferencia en el servidor. El modo efectivo sigue siendo Manual.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const values = metadata.devices[deviceKey];
  return { mode: values?.incorporationMode === 'automatic' && values?.automaticConsent === 'v2' ? 'automatic' : 'manual', busy, error, choose, clearError: () => setError('') };
}

export function Vinca2IncorporationSettings({ deviceKey }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('manual');
  const { mode, busy, error, choose, clearError } = useModeChoice(deviceKey, () => setOpen(false));
  const changeOpen = next => {
    if (busy) return;
    if (next) { setDraft(mode); clearError(); }
    setOpen(next);
  };
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild>
      <button type="button" className="flex min-h-14 w-full items-center gap-2 py-4 text-left text-sm focus-visible:outline-2 focus-visible:outline-rose-400">
        <Thermometer className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">Incorporación de temperaturas</span>
        <span className="shrink-0 text-xs text-slate-500">{mode === 'automatic' ? 'Automática' : 'Manual'}</span>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    </DialogTrigger>
    <DialogContent hideClose={busy} className="max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-32px)] w-[calc(100%-32px)] max-w-md overflow-y-auto rounded-2xl bg-white p-4 [&>button.absolute]:flex [&>button.absolute]:h-11 [&>button.absolute]:w-11 [&>button.absolute]:items-center [&>button.absolute]:justify-center [&>button.absolute]:right-1 [&>button.absolute]:top-1 motion-reduce:animate-none">
      <DialogHeader className="pr-9 text-left">
        <DialogTitle className="text-xl text-titulo">Incorporación de temperaturas</DialogTitle>
        <DialogDescription>Elige cómo incorporar las temperaturas de este termómetro.</DialogDescription>
      </DialogHeader>
      <fieldset disabled={busy} className="space-y-3">
        <legend className="sr-only">Modo de incorporación</legend>
        {[
          ['manual', 'Manual', 'Revisa y confirma cada temperatura recibida antes de incorporarla a tus registros.'],
          ['automatic', 'Automática', 'FertiliApp incorpora automáticamente las temperaturas recientes que puede verificar correctamente. Las que necesiten revisión quedarán en Temperaturas pendientes.'],
        ].map(([value, title, description]) => <label key={value} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${draft === value ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200'}`}>
          <input type="radio" name={`incorporation-${deviceKey}`} value={value} checked={draft === value}
            onChange={() => setDraft(value)} className="mt-1 accent-rose-600" />
          <span><span className="block font-semibold text-titulo">{title}</span><span className="text-slate-600">{description}</span></span>
        </label>)}
      </fieldset>
      {draft === 'automatic' && <p className="text-xs text-slate-500">Solo se incorporan lecturas de hoy o ayer, con el reloj comprobado y sin posibles duplicados. Al activar este modo se preparará y verificará el reloj para las próximas mediciones.</p>}
      {error && <p role="alert" className="text-xs text-amber-900">{error}</p>}
      <Button className="min-h-11 w-full rounded-xl" disabled={busy || draft === mode} onClick={() => choose(draft)}>{busy ? 'Guardando…' : 'Guardar'}</Button>
    </DialogContent>
  </Dialog>;
}

export function Vinca2AutomationPrompt({ deviceKey, open, onClose }) {
  const { busy, error, choose } = useModeChoice(deviceKey, onClose);
  return <Dialog open={open} onOpenChange={value => { if (!value && !busy) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto" hideClose={busy}>
      <DialogHeader>
        <DialogTitle className="pr-5 text-xl text-titulo">Tu Vinca 2 puede hacerlo por ti</DialogTitle>
        <DialogDescription>¿Quieres automatizar el registro de tus temperaturas a partir de ahora?</DialogDescription>
      </DialogHeader>
      <svg aria-hidden="true" viewBox="0 0 240 100" fill="none" className="mx-auto h-28 w-full max-w-xs">
        <g transform="translate(-65 0)"><Vinca2ThermometerDrawing /></g>
        <path d="M87 50 Q111 38 131 50 M124 44 L132 50 L124 55" stroke="#d65a73" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="148" y="22" width="80" height="58" rx="12" fill="#fff1f3" stroke="#eab8c4" />
        <text x="188" y="47" textAnchor="middle" fill="#a8415a" fontSize="13">36,42 °C</text>
        <path d="M181 61 l5 5 10-11" stroke="#d65a73" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="text-sm text-slate-700">FertiliApp puede incorporar automáticamente las temperaturas recientes de tu Vinca 2 cuando sea seguro hacerlo.</p>
      <p className="text-sm text-slate-600">Si alguna necesita revisión, seguirá apareciendo en Temperaturas pendientes.</p>
      <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Al confirmar prepararemos y verificaremos el reloj automáticamente. La nueva referencia servirá para las próximas mediciones; las anteriores seguirán pendientes de revisión.</p>
      <div className="flex flex-col gap-2">
        <Button disabled={busy} onClick={() => choose('automatic')}>Sí, automatizar</Button>
        <Button disabled={busy} variant="outline" onClick={() => choose('manual')}>Prefiero hacerlo manualmente</Button>
      </div>
      {error && <p role="alert" className="text-xs text-amber-900">{error}</p>}
      <p className="text-center text-xs text-slate-500">Puedes cambiar esta opción cuando quieras desde Dispositivos.</p>
    </DialogContent>
  </Dialog>;
}
