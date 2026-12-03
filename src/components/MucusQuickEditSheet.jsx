import useAndroidEditor from '@/hooks/useAndroidEditor';
import DiscardChangesDialog from '@/components/DiscardChangesDialog';
import useBackClose from '@/hooks/useBackClose';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Circle, Droplets, Edit3, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

function CompactTextarea({ inputRef, value, ...props }) {
  const resize = useCallback(() => {
    const field = inputRef.current;
    if (!field) return;
    const style = getComputedStyle(field);
    const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    const borders = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const maxHeight = 2 * parseFloat(style.lineHeight) + padding + borders;
    const scrollTop = field.scrollTop;
    // Resetear solo durante la medición permite reducir la altura al borrar.
    // No se modifica el valor, el foco ni la selección del textarea.
    field.style.height = '0px';
    field.style.maxHeight = `${maxHeight}px`;
    field.style.height = `${Math.min(maxHeight, Math.max(40, field.scrollHeight + borders))}px`;
    field.scrollTop = scrollTop;
  }, [inputRef]);

  useLayoutEffect(() => {
    resize();
  }, [resize, value]);

  useLayoutEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      resize();
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [inputRef, resize]);

  return <Textarea {...props} ref={inputRef} value={value} rows={1} />;
}

export default function MucusQuickEditSheet({
  open, onOpenChange, isoDate, initialValues, initialField = 'mucusSensation',
  onSave, onOpenForm,
}) {
  const [draft, setDraft] = useState({ mucusSensation: '', mucusAppearance: '' });
  const initialRef = useRef(draft);
  const [busy, setBusy] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const sensationRef = useRef(null);
  const appearanceRef = useRef(null);
  const backdropPress = useRef(false);
  const [viewport, setViewport] = useState(null);
  // El panel compacto usa el redimensionado nativo de Android, sin recalcular su altura.
  const { android } = useAndroidEditor(false);
  const field = initialField === 'mucusAppearance' ? 'mucusAppearance' : 'mucusSensation';
  const isAppearance = field === 'mucusAppearance';
  const inputRef = isAppearance ? appearanceRef : sensationRef;

  useEffect(() => {
    if (!open) return;
    const values = {
      mucusSensation: initialValues?.mucusSensation ?? initialValues?.mucus_sensation ?? '',
      mucusAppearance: initialValues?.mucusAppearance ?? initialValues?.mucus_appearance ?? '',
    };
    initialRef.current = values;
    setDraft(values);
    setError('');
    setDiscardOpen(false);
    // Snapshot on opening; a background refresh must not replace typed text.
  }, [open, isoDate, field]);

  useEffect(() => {
    if (!open || android || !window.visualViewport) return;
    const update = () => setViewport({
      height: window.visualViewport.height,
      bottom: Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop),
    });
    update();
    window.visualViewport.addEventListener('resize', update);
    window.visualViewport.addEventListener('scroll', update);
    return () => {
      window.visualViewport.removeEventListener('resize', update);
      window.visualViewport.removeEventListener('scroll', update);
    };
  }, [open, android]);

  const requestClose = () => {
    if (saving.current || discardOpen) return;
    const changed = draft[field] !== initialRef.current[field];
    if (android && changed) {
      setDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };
  useBackClose(open, requestClose);

  const discardChanges = () => {
    if (saving.current) return;
    setDiscardOpen(false);
    onOpenChange(false);
  };

  const submit = async (openForm = false) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const changed = draft[field] !== initialRef.current[field];
      if (!openForm || changed) {
        // No sobrescribir el otro campo al editar solo Sensación o Apariencia.
        await onSave({ [field]: draft[field] });
        initialRef.current = { ...initialRef.current, [field]: draft[field] };
      }
      if (openForm) {
        if (await onOpenForm(draft) === false) throw new Error('form');
      }
      onOpenChange(false);
    } catch {
      setError('No se pudieron guardar los cambios o abrir el formulario. Inténtalo de nuevo.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  return <Dialog.Root open={open} onOpenChange={(value) => { if (!value) requestClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[100] bg-slate-950/10"
        onPointerDown={(event) => { backdropPress.current = event.target === event.currentTarget; }}
        onPointerCancel={() => { backdropPress.current = false; }}
        onClick={(event) => {
          if (backdropPress.current && event.target === event.currentTarget && !saving.current) requestClose();
          backdropPress.current = false;
        }} />
      <Dialog.Content
        className="fixed inset-x-0 bottom-0 z-[101] mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-rose-100 bg-white shadow-xl outline-none"
        style={{
          bottom: android ? 0 : viewport?.bottom,
          maxHeight: android
            ? 'calc(100dvh - env(safe-area-inset-top) - 8px)'
            : viewport ? `${viewport.height * 0.9}px` : '85dvh',
          paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
        }}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => { if (saving.current) event.preventDefault(); }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus({ preventScroll: true });
        }}>
        <div className="flex shrink-0 items-start justify-between gap-2 px-4 pb-1 pt-3">
          <div className="min-w-0 flex-1">
            <Dialog.Title className={`flex items-center gap-2 text-[17px] font-semibold ${isAppearance ? 'text-[#398469]' : 'text-[#337E99]'}`}>
              {isAppearance ? <Circle className="h-5 w-5 shrink-0" aria-hidden="true" /> : <Droplets className="h-5 w-5 shrink-0" aria-hidden="true" />}
              {isAppearance ? 'Editar apariencia' : 'Editar sensación'}
            </Dialog.Title>
            <Dialog.Description className="mt-0.5 text-xs text-slate-500">{isoDate ? format(parseISO(isoDate), "d 'de' MMMM", { locale: es }) : ''}</Dialog.Description>
          </div>
          <div className="flex shrink-0 items-center">
            {onOpenForm && <button type="button" disabled={busy} onClick={() => submit(true)} aria-label="Abrir formulario completo" title="Abrir formulario completo" className="flex h-11 w-11 items-center justify-center rounded-xl text-subtitulo hover:bg-rose-50"><Edit3 className="h-5 w-5" /></button>}
            <Dialog.Close asChild><button type="button" disabled={busy} aria-label="Cerrar edición de moco" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50"><X className="h-5 w-5" /></button></Dialog.Close>
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 pb-3 pt-2">
          {error && <p role="alert" className="mb-2 text-sm text-rose-700">{error}</p>}
          <div className="relative pl-3">
            <span aria-hidden="true" className={`pointer-events-none absolute bottom-1 left-0 top-1 w-[3px] rounded-full opacity-60 ${isAppearance ? 'bg-apariencia' : 'bg-sensacion'}`} />
            <label htmlFor="quick-mucus-field" className="sr-only">{isAppearance ? 'Apariencia' : 'Sensación'}</label>
            <CompactTextarea
              key={field}
              inputRef={inputRef}
              id="quick-mucus-field"
              disabled={busy}
              value={draft[field]}
              placeholder="Introducir…"
              enterKeyHint="done"
              onChange={(event) => setDraft((previous) => ({ ...previous, [field]: event.target.value }))}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.blur();
                }
              }}
              className={`h-10 min-h-10 w-full resize-none overflow-x-hidden overflow-y-auto break-words rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-[16px] font-medium leading-6 text-slate-700 shadow-none placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-none ${isAppearance ? 'focus:border-apariencia' : 'focus:border-sensacion'}`}
            />
          </div>
        </div>
        <div className="flex shrink-0 gap-2 border-t border-slate-100 px-4 pt-3">
          <Button type="button" variant="outline" disabled={busy} className="h-11 flex-1 rounded-xl bg-slate-50" onClick={requestClose}>Cancelar</Button>
          <Button type="button" disabled={busy} className="h-11 flex-1 rounded-xl bg-ok text-white hover:bg-ok-fuerte" onClick={() => submit()}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        </div>
        <DiscardChangesDialog
          open={discardOpen}
          onOpenChange={setDiscardOpen}
          onDiscard={discardChanges}
        />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
