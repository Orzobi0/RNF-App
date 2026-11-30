import useAndroidEditor, { allowDiscard } from '@/hooks/useAndroidEditor';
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
  const saving = useRef(false);
  const [error, setError] = useState('');
  const sensationRef = useRef(null);
  const appearanceRef = useRef(null);
  const backdropPress = useRef(false);
  const [viewport, setViewport] = useState(null);
  const { android, style: editorStyle } = useAndroidEditor(open);

  useEffect(() => {
    if (!open) return;
    const values = {
      mucusSensation: initialValues?.mucusSensation ?? initialValues?.mucus_sensation ?? '',
      mucusAppearance: initialValues?.mucusAppearance ?? initialValues?.mucus_appearance ?? '',
    };
    initialRef.current = values;
    setDraft(values);
    setError('');
    // Snapshot on opening; a background refresh must not replace typed text.
  }, [open, isoDate]);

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
    if (saving.current) return;
    const changed = Object.keys(draft).some(key => draft[key] !== initialRef.current[key]);
    if (!android || allowDiscard(changed)) onOpenChange(false);
  };
  useBackClose(open, requestClose);

  const submit = async (openForm = false) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const changed = Object.keys(draft).some((key) => draft[key] !== initialRef.current[key]);
      if (!openForm || changed) {
        await onSave(draft);
        initialRef.current = { ...draft };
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
        className="fixed inset-x-0 bottom-0 z-[101] mx-auto flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] border border-rose-100 bg-white shadow-xl outline-none"
        style={{ bottom: viewport?.bottom, maxHeight: viewport ? viewport.height * 0.9 : undefined, paddingBottom: 'max(16px, env(safe-area-inset-bottom))', ...editorStyle }}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => { if (saving.current) event.preventDefault(); }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (initialField === 'mucusAppearance' ? appearanceRef : sensationRef).current?.focus();
        }}>
        <div className="flex shrink-0 items-start justify-between gap-2 px-5 py-4">
          {android && <Button type="button" variant="ghost" disabled={busy} onClick={requestClose}>Volver</Button>}
          <div>
            <Dialog.Title className="text-xl font-semibold text-[#386364]">Moco cervical</Dialog.Title>
            <Dialog.Description className="text-sm text-subtitulo">{isoDate ? format(parseISO(isoDate), "d 'de' MMMM", { locale: es }) : ''}</Dialog.Description>
          </div>
          <div className="flex">
            {onOpenForm && <button type="button" disabled={busy} onClick={() => submit(true)} aria-label="Abrir formulario completo" title="Abrir formulario completo" className="flex h-11 w-11 items-center justify-center rounded-full text-subtitulo hover:bg-rose-50"><Edit3 className="h-5 w-5" /></button>}
            <Dialog.Close asChild><button type="button" disabled={busy} aria-label="Cerrar moco cervical" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-rose-50"><X className="h-5 w-5" /></button></Dialog.Close>
          </div>
        </div>
        <div className="min-h-0 space-y-5 overflow-y-auto overscroll-contain px-5 pb-3 pt-1">
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          <div className="relative pl-4">
            <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-0 top-1 w-[3px] rounded-full bg-sensacion opacity-60" />
            <label htmlFor="quick-mucus-sensation" className="mb-1 flex items-center gap-1.5 text-[14px] font-semibold text-[#337E99]"><Droplets className="h-4 w-4 text-sensacion" aria-hidden="true" />Sensación</label>
            <CompactTextarea inputRef={sensationRef} id="quick-mucus-sensation" disabled={busy} value={draft.mucusSensation} enterKeyHint="next"
              placeholder="Introducir…"
              onChange={(event) => setDraft({ ...draft, mucusSensation: event.target.value })}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); appearanceRef.current?.focus(); } }}
              className="h-10 min-h-10 w-full resize-none overflow-x-hidden overflow-y-auto break-words rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-[16px] font-medium leading-6 text-slate-700 shadow-none placeholder:text-slate-400 focus:border-sensacion focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-none" />
          </div>
          <div className="relative pl-4">
            <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-0 top-1 w-[3px] rounded-full bg-apariencia opacity-60" />
            <label htmlFor="quick-mucus-appearance" className="mb-1 flex items-center gap-1.5 text-[14px] font-semibold text-[#398469]"><Circle className="h-4 w-4 text-apariencia" aria-hidden="true" />Apariencia</label>
            <CompactTextarea inputRef={appearanceRef} id="quick-mucus-appearance" disabled={busy} value={draft.mucusAppearance} enterKeyHint="done"
              placeholder="Introducir…"
              onChange={(event) => setDraft({ ...draft, mucusAppearance: event.target.value })}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); } }}
              className="h-10 min-h-10 w-full resize-none overflow-x-hidden overflow-y-auto break-words rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-[16px] font-medium leading-6 text-slate-700 shadow-none placeholder:text-slate-400 focus:border-apariencia focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:shadow-none" />
          </div>
        </div>
        <div className="flex shrink-0 gap-2 border-t border-slate-100 px-4 pt-3">
          <Button type="button" variant="outline" disabled={busy} className="flex-1 rounded-xl" onClick={requestClose}>Cancelar</Button>
          <Button type="button" disabled={busy} className="flex-1 rounded-xl bg-ok text-white hover:bg-ok-fuerte" onClick={() => submit()}>{busy ? 'Guardando…' : 'Guardar'}</Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
