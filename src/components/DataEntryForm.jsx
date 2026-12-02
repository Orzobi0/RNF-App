import React, { useRef, useEffect, useMemo, useCallback } from 'react';
import DataEntryFormFields from '@/components/dataEntryForm/DataEntryFormFields';
import DataEntryFormActions from '@/components/dataEntryForm/DataEntryFormActions';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import { useDataEntryForm } from '@/hooks/useDataEntryForm';
import useBackClose from '@/hooks/useBackClose';
import { parseISO } from 'date-fns';

const DataEntryForm = ({
  onSubmit,
  onSaveMeasurements,
  initialData,
  onCancel,
  cycleStartDate,
  cycleEndDate,
  isProcessing,
  isEditing = false,
  cycleData = [],
  onDateSelect,
  defaultIsoDate,
  focusedField,
  initialSectionKey = null,
  onOpenNewCycle,
  formDraft = null,
}) => {
  const formRef = useRef(null);
  useBackClose(Boolean(onCancel), onCancel);
  const normalizeFocusedField = useCallback((field) => {
  switch (field) {
    case 'sensation':
      return 'mucusSensation';
    case 'appearance':
      return 'mucusAppearance';
    case 'symbol':
      return 'fertilitySymbol';
    default:
      return field;
  }
}, []);

  useEffect(() => {
  const form = formRef.current;
  if (!form) return;

  const isScrollableField = (target) => {
    if (!(target instanceof HTMLElement)) return false;

    if (target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLSelectElement) return true;

    if (target instanceof HTMLInputElement) {
      const type = (target.type || '').toLowerCase();

      return ![
        'button',
        'submit',
        'reset',
        'radio',
        'checkbox',
        'range',
        'color',
        'file',
        'image',
      ].includes(type);
    }

    return false;
  };

  const handleFocus = (e) => {
    const target = e.target;
    if (!isScrollableField(target)) return;

    setTimeout(() => {
      target.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'nearest',
      });
    }, 50);
  };

  form.addEventListener('focusin', handleFocus);
  return () => form.removeEventListener('focusin', handleFocus);
}, []);

  useEffect(() => {
  if (!focusedField) {
    return;
  }

  const form = formRef.current;
  if (!form) {
    return;
  }

  const normalizedField = normalizeFocusedField(focusedField);
  let frameId = null;
  let attempts = 0;

  const tryFocus = () => {
    const focusTarget = form.querySelector(`[data-field="${normalizedField}"]`);

    if (focusTarget) {
      if (typeof focusTarget.scrollIntoView === 'function') {
        focusTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }

      if (typeof focusTarget.focus === 'function') {
        focusTarget.focus();
      }
      return;
    }

    attempts += 1;
    if (attempts < 8) {
      frameId = requestAnimationFrame(tryFocus);
    }
  };

  frameId = requestAnimationFrame(tryFocus);

  return () => {
    if (frameId) {
      cancelAnimationFrame(frameId);
    }
  };
}, [focusedField, normalizeFocusedField, initialSectionKey]);


  const {
    date,
    setDate,
    measurements,
    saveMeasurementsFromSheet,
    updateMeasurement,
    mucusSensation,
    setMucusSensation,
    mucusAppearance,
    setMucusAppearance,
    fertilitySymbol,
    setFertilitySymbol,
    observations,
    setObservations,
    hadRelations,
    setHadRelations,
    ignored,
    setIgnored,
    peakTag,
    setPeakTag,
    existingPeakIsoDate,
    handleSubmit,
    submitCurrentState,
    buildDraftPayload,
    applyDraftPayload,
  } = useDataEntryForm(
    onSubmit,
    initialData,
    isEditing,
    cycleStartDate,
    cycleEndDate,
    cycleData,
    onDateSelect,
    defaultIsoDate,
    onSaveMeasurements,
  );
  useEffect(() => {
    if (!formDraft) {
      return;
    }

    applyDraftPayload(formDraft);
  }, [applyDraftPayload, formDraft]);

  const recordedDates = useMemo(
    () => cycleData.map((r) => parseISO(r.isoDate)),
    [cycleData]
  );

  const handleOpenNewCycle = useCallback(
    (selectedIsoDate) => {
      if (typeof onOpenNewCycle !== 'function') {
        return;
      }

      onOpenNewCycle(selectedIsoDate, buildDraftPayload());
    },
    [buildDraftPayload, onOpenNewCycle]
  );

  return (
    <motion.form
  ref={formRef}
  onSubmit={handleSubmit}
  className="flex h-[92dvh] max-h-[92dvh] min-h-0 w-full flex-col overflow-hidden rounded-[24px] border border-[#E5D3DB] bg-white shadow-[0_0_0_1px_#FFFFFFB3,0_14px_40px_rgba(112,69,84,0.18),0_3px_10px_rgba(142,89,120,0.10)]"
  initial={{ opacity: 0, y: -20 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ duration: 0.18, ease: 'easeOut' }}
>
  <div className="relative isolate flex h-12 min-h-[48px] shrink-0 items-center justify-center overflow-hidden bg-[#FFF4F7] px-12">
    {/* Cintas fluidas inspiradas en el logotipo. Decorativas, sin capturar pulsaciones. */}
    <svg aria-hidden="true" focusable="false" viewBox="0 0 400 88" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
      <path d="M0 49 C98 8 162 95 264 64 C329 44 367 9 400 13 L400 88 L0 88 Z" fill="#FCE8EF" />
      <path d="M0 58 C103 15 163 86 262 66 C333 51 366 7 400 4 L400 31 C348 29 319 71 263 76 C168 96 81 24 0 76 Z" fill="#EBA0B8" opacity="0.24" />
      <path d="M0 70 C84 30 157 91 265 71 C327 59 364 34 400 23 L400 47 C343 39 320 79 265 83 C160 101 86 42 0 88 Z" fill="#F4B9CD" opacity="0.30" />
    </svg>
    <h2 className="relative text-center text-xl font-semibold leading-6 text-[#863B56]">
      {isEditing ? 'Editar registro' : 'Añadir registro'}
    </h2>
    {onCancel && (
      <Button
        type="button"
        onClick={onCancel}
        variant="ghost"
        size="icon"
        aria-label="Cerrar formulario"
        className="absolute right-1 top-0.5 h-11 w-11 rounded-full text-[#863B56] hover:bg-rose-100/70 hover:text-[#863B56]"
      >
        <X className="h-5 w-5" />
      </Button>
    )}
  </div>

  <div className="min-h-0 flex-1 overflow-y-auto bg-white">
    <DataEntryFormFields
      date={date}
      setDate={setDate}
      measurements={measurements}
      setMeasurements={saveMeasurementsFromSheet}
      autoSaveMeasurements={Boolean(onSaveMeasurements)}
      updateMeasurement={updateMeasurement}
      mucusSensation={mucusSensation}
      setMucusSensation={setMucusSensation}
      mucusAppearance={mucusAppearance}
      setMucusAppearance={setMucusAppearance}
      fertilitySymbol={fertilitySymbol}
      setFertilitySymbol={setFertilitySymbol}
      observations={observations}
      setObservations={setObservations}
      hadRelations={hadRelations}
      setHadRelations={setHadRelations}
      ignored={ignored}
      setIgnored={setIgnored}
      peakTag={peakTag}
      setPeakTag={setPeakTag}
      existingPeakIsoDate={existingPeakIsoDate}
      isProcessing={isProcessing}
      isEditing={isEditing}
      initialData={initialData}
      cycleStartDate={cycleStartDate}
      cycleEndDate={cycleEndDate}
      recordedDates={recordedDates}
      submitCurrentState={submitCurrentState}
      initialSectionKey={initialSectionKey}
      onOpenNewCycle={handleOpenNewCycle}
    />
  </div>

  <DataEntryFormActions
    onCancel={onCancel}
    isProcessing={isProcessing}
    isEditing={isEditing}
  />
</motion.form>
  );
};

export default DataEntryForm;