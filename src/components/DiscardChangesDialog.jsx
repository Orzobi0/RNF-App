import React from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { Button } from '@/components/ui/button';

// Confirmación visual para los editores rápidos. Nunca descarta sin una acción explícita.
export default function DiscardChangesDialog({ open, onOpenChange, onDiscard }) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[140] bg-slate-950/30" />
        <AlertDialog.Content
          className="fixed left-1/2 top-1/2 z-[141] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-[24px] border border-rose-100 bg-white p-5 shadow-2xl outline-none"
        >
          <AlertDialog.Title className="text-lg font-semibold text-subtitulo">
            ¿Descartar los cambios?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-6 text-slate-600">
            Los cambios que no has guardado se perderán.
          </AlertDialog.Description>
          <div className="mt-5 flex gap-2">
            <AlertDialog.Cancel asChild>
              <Button type="button" variant="outline" className="h-11 flex-1 rounded-xl bg-slate-50">
                Seguir editando
              </Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button type="button" onClick={onDiscard} className="h-11 flex-1 rounded-xl bg-[#D85C70] text-white hover:bg-[#BF4961]">
                Descartar
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
