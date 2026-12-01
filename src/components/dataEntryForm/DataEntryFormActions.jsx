import React from 'react';
    import { Button } from '@/components/ui/button';
    import { Save, XCircle } from 'lucide-react';

    const DataEntryFormActions = ({ onCancel, isProcessing, isEditing }) => {
      return (
        <div className="shrink-0 border-t border-rose-100 bg-white px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
         <div className="flex gap-2.5">
          {onCancel && (
            <Button
              type="button"
              onClick={onCancel}
              variant="outline"
              className="min-h-11 min-w-0 flex-1 rounded-xl border-slate-300 bg-white text-slate-700 hover:bg-rose-50 font-semibold py-2 text-sm shadow-none"
              disabled={isProcessing}
            >
              <XCircle className="mr-2 h-4 w-4" />
              Cancelar
            </Button>
          )}
            <Button
            type="submit"
            className="min-h-11 min-w-0 flex-1 rounded-xl bg-ok hover:bg-ok-fuerte text-white font-semibold py-2 text-sm shadow-none transition-colors"
            disabled={isProcessing}
          >
            {isProcessing ? (
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            {isEditing ? 'Actualizar' : 'Guardar'}
          </Button>
        </div>
        </div>
      );
    };

    export default DataEntryFormActions;