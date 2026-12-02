import useDashboardConfirmation from '@/hooks/useDashboardConfirmation';
import { changedDashboardFields, mergeDashboardConfirmationRecord } from '@/lib/dashboardConfirmation';
import { CycleAvailabilityIndicator } from '@/components/layout/MainLayout';
import {
  measurementPayloadForRecord,
  measurementsFromRecord,
  loadRecordMeasurements,
} from '@/lib/temperatureMeasurements';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Plus,
  Edit,
  ChevronLeft,
  ChevronRight,
  Baby,
  CalendarPlus,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import CycleDatesEditor from '@/components/CycleDatesEditor';
import DataEntryForm from '@/components/DataEntryForm';
import DeletionDialog from '@/components/DeletionDialog';
import OverlapWarningDialog from '@/components/OverlapWarningDialog';
import { useToast } from '@/components/ui/use-toast';
import NewCycleDialog from '@/components/NewCycleDialog';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { useCycleData } from '@/hooks/useCycleData';
import { addDays, differenceInDays, format, isValid, parseISO, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import DayDetail from '@/components/DayDetail';
import DashboardCycleRing, { DashboardHeaderRibbons } from '@/components/dashboard/DashboardCycleRing';
import computePeakStatuses from '@/lib/computePeakStatuses';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import DashboardBluetoothStatus from '@/components/DeviceStatusButton';
import { useFemometer } from '@/contexts/FemometerContext';

import { useFertilityChart } from '@/hooks/useFertilityChart';
import { useFertilityCalculatorsEditor } from '@/hooks/useFertilityCalculatorsEditor';
import FertilityCalculatorsEditorDialogs from '@/components/FertilityCalculatorsEditorDialogs';
import { FERTILITY_SYMBOL_OPTIONS } from '@/config/fertilitySymbols';
import { buildFertilityInterpretationSummary } from '@/lib/fertilityInterpretationSummary';
import generatePlaceholders from '@/lib/generatePlaceholders';
import { mergeFertilityStartConfig } from '@/lib/preferences';
import { normalizeTemperatureRiseOverride } from '@/lib/temperatureRiseOverride';
import { normalizeFertileStartOverride } from '@/lib/fertileStartOverride';
import { cn } from '@/lib/utils';
import {
  getPeakDayToastMessage,
  getRecordUpdateToastMessage,
  getRelationsToastMessage,
} from '@/lib/recordToastMessages';

const DATA_ENTRY_FORM_DRAFT_KEY = 'dashboard:data-entry-form-draft';

const CycleOverviewCard = ({
  formOpen = false,
  formDate = null,
  todayIsoDate,
  onLoadMeasurements,
  onSaveMeasurements,
  onSaveMucus,
  onSaveDetails,
  cycleData,
  onEdit,
  onDeleteRecord = () => {},
  onToggleRelations = () => {},
  onTogglePeak = () => {},
  currentPeakIsoDate,
  onEditStartDate = () => {},
  onOpenNewCycle = () => {},
  handleOpenCpmDialog = () => {},
  handleOpenT8Dialog = () => {},
  cpmMetric = {},
  t8Metric = {},
  cycleStatusSummary = null,
  showDailyStatusCard = true,
  onOpenCycleStatus = () => {},
}) => {
  const { enabled: bluetoothEnabled } = useFemometer();
  const { user } = useAuth();
  const records = cycleData.records || [];
  const cycleStartDate = parseISO(cycleData.startDate);
  const confirmationScope = JSON.stringify([user?.uid, cycleData.id]);
  const scope = `${user?.uid ?? ''}:${cycleData.id}:${cycleData.startDate}`;
  const [selection, setSelection] = useState(() => ({ scope, date: todayIsoDate, today: todayIsoDate }));
  // Seguir el cambio de día solo si se estaba consultando hoy. Nunca guardar snapshots.
  const selectedDate = selection.scope !== scope || selection.date === selection.today
    ? todayIsoDate
    : selection.date < cycleData.startDate ? cycleData.startDate
    : selection.date > todayIsoDate ? todayIsoDate : selection.date;
  const selectDate = (date) => setSelection({ scope, date, today: todayIsoDate });
  const selectedDay = differenceInDays(parseISO(selectedDate), cycleStartDate) + 1;
  const cycleRecords = useMemo(() => records.filter(record =>
    record?.id && !String(record.id).startsWith('placeholder-') &&
    record.isoDate >= cycleData.startDate && record.isoDate <= todayIsoDate
  ), [records, cycleData.startDate, todayIsoDate]);
  const peakStatuses = useMemo(() => computePeakStatuses(cycleRecords), [cycleRecords]);
  const resolvedActivePoint = {
    ...(cycleRecords.find(record => record.isoDate === selectedDate) ?? {
      id: `placeholder-${selectedDate}`, isoDate: selectedDate,
    }),
    cycleDay: selectedDay,
    peakStatus: peakStatuses[selectedDate] ?? null,
  };
  // Ventanas de 28 días: la última por defecto;
// retrocede por tramos al consultar días antiguos.
const latestRingStart = Math.max(1, cycleData.currentDay - 27);

const ringStartDay = Math.max(
  1,
  latestRingStart - 28 * Math.ceil(
    Math.max(0, latestRingStart - selectedDay) / 28
  )
);

const ringDays = Array.from({ length: 28 }, (_, index) => {
  const day = ringStartDay + index;
  const isoDate = format(addDays(cycleStartDate, day - 1), 'yyyy-MM-dd');
  const record = cycleRecords.find(record => record.isoDate === isoDate);

  return {
    day,
    isoDate,
    hasRecord: Boolean(record),
    symbol: record?.fertility_symbol ?? null,
    peakStatus: peakStatuses[isoDate] ?? null
  };
});
  const changeExpandedDetailDay = (step) => {
    const date = format(addDays(parseISO(selectedDate), step), 'yyyy-MM-dd');
    if (date >= cycleData.startDate && date <= todayIsoDate) selectDate(date);
  };

const getCycleStatusTone = (status) => {
  switch (status) {
    case 'relative-infertile':
      return {
        button: 'border-emerald-100/80 bg-emerald-50/40 hover:bg-emerald-50/65',
        accent: 'bg-emerald-400',
        label: 'text-emerald-700',
        title: 'text-emerald-950',
        body: 'text-emerald-800/80',
        chip: 'px-2 text-slate-600',
      };

    case 'fertile-open':
      return {
        button: 'border-rose-100/80 bg-rose-50/40 hover:bg-rose-50/65',
        accent: 'bg-fertiliapp-fuerte',
        label: 'text-fertiliapp-fuerte',
        title: 'text-rose-950',
        body: 'text-rose-800/80',
        chip: 'px-2 text-slate-600',
      };

    case 'peak-day':
    case 'postpeak-1':
    case 'postpeak-2':
    case 'postpeak-3':
      return {
        button: 'border-pink-100/80 bg-pink-50/40 hover:bg-pink-50/65',
        accent: 'bg-pink-500',
        label: 'text-pink-600',
        title: 'text-pink-950',
        body: 'text-pink-800/80',
        chip: 'px-2 text-slate-600',
      };

    case 'temperature-estimated':
    case 'mucus-estimated':
      return {
        button: 'border-sky-100/80 bg-sky-50/40 hover:bg-sky-50/65',
        accent: 'bg-sky-400',
        label: 'text-sky-700',
        title: 'text-sky-950',
        body: 'text-sky-800/80',
        chip: 'px-2 text-slate-600',
      };

    case 'postovulatory-confirmed':
      return {
        button: 'border-blue-100 bg-blue-50/45 hover:bg-blue-50/70',
        accent: 'bg-blue-500',
        label: 'text-blue-700',
        title: 'text-blue-950',
        body: 'text-blue-800/85',
        chip: 'px-2 text-slate-600',
      };

    default:
      return {
        button: 'border-slate-100 bg-white/90 hover:bg-white',
        accent: 'bg-slate-300',
        label: 'text-slate-500',
        title: 'text-slate-800',
        body: 'text-slate-600',
        chip: 'px-2 text-slate-600',
      };
  }
};

  const renderCompactCalcItem = ({ label, value, onClick, ariaLabel, modeLabel = null }) => (
  <button
    type="button"
    onClick={onClick}
    className="relative flex min-w-0 flex-col items-stretch justify-between gap-2 bg-white px-3 py-3 text-left transition-colors [@media(hover:hover)]:hover:bg-rose-50/40 active:bg-rose-100/60 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-300/70"
    aria-label={ariaLabel}
  >
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-fertiliapp-fuerte">
          {label}
        </span>

        {modeLabel ? (
          <span className="shrink-0 rounded-full bg-rose-50/80 px-1.5 py-0.5 text-[10px] font-medium text-subtitulo">
            {modeLabel}
          </span>
        ) : null}
      </div>
    </div>

    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="min-w-0 break-words text-2xl font-semibold leading-tight tabular-nums text-slate-800">
        {value ?? '—'}
      </span>
    </div>
  </button>
);

  const getSymbolInfo = useCallback(
    (symbolValue) =>
      FERTILITY_SYMBOL_OPTIONS.find((symbol) => symbol.value === symbolValue) || FERTILITY_SYMBOL_OPTIONS[0],
    []
  );

  const formatTemperatureDisplay = useCallback((value) => {
    if (value === null || value === undefined || value === '') return null;
    const n = typeof value === 'string' ? Number(value.replace(',', '.')) : Number(value);
    if (!Number.isFinite(n)) return null;
    return new Intl.NumberFormat('es-ES', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    }).format(n);
  }, []);

  const activePointDetails = useMemo(() => {
  if (!resolvedActivePoint) return null;

  const point = resolvedActivePoint;

    const selectedMeasurement =
      point.measurements?.find((measurement) => measurement?.selected) ||
      ((point.temperature_chart ?? point.temperature_raw) != null
        ? {
            temperature: point.temperature_chart ?? point.temperature_raw,
            temperature_corrected: point.temperature_corrected ?? null,
            time: point.timestamp ? format(parseISO(point.timestamp), 'HH:mm') : null,
            use_corrected: point.use_corrected ?? false,
          }
        : null);

    const usesCorrected = selectedMeasurement?.use_corrected ?? point.use_corrected ?? false;
    const correctedTemp = selectedMeasurement?.temperature_corrected ?? point.temperature_corrected ?? null;
    const rawTemp =
      selectedMeasurement?.temperature ??
      point.temperature_chart ??
      point.temperature_raw ??
      point.displayTemperature ??
      null;
    const resolvedTemp =
      usesCorrected && correctedTemp !== null && correctedTemp !== undefined && correctedTemp !== ''
        ? correctedTemp
        : rawTemp ?? correctedTemp;

    const displayTemp = formatTemperatureDisplay(resolvedTemp);
    const hasTemperature = displayTemp !== null;
    const showCorrectedIndicator =
      usesCorrected && correctedTemp !== null && correctedTemp !== undefined && correctedTemp !== '';

    let timeValue = null;
    if (selectedMeasurement?.time) {
      timeValue = selectedMeasurement.time;
    } else if (point.timestamp && isValid(parseISO(point.timestamp))) {
      timeValue = format(parseISO(point.timestamp), 'HH:mm');
    }

    const mucusSensation = point.mucusSensation ?? point.mucus_sensation ?? '';
    const mucusAppearance = point.mucusAppearance ?? point.mucus_appearance ?? '';
    const hasMucusSensation = Boolean(mucusSensation);
    const hasMucusAppearance = Boolean(mucusAppearance);
    const observationsText = point.observations ?? '';
    const hasObservations = Boolean(observationsText);
    const hasRelations = Boolean(point.had_relations ?? point.hadRelations ?? false);

   return {
  record: point,
  symbolInfo: getSymbolInfo(point.fertility_symbol),
  hasTemperature,
  displayTemp,
  showCorrectedIndicator,
  timeValue,
  hasMucus: hasMucusSensation || hasMucusAppearance,
  hasMucusSensation,
  hasMucusAppearance,
  mucusSensation,
  mucusAppearance,
  hasObservations,
  observationsText,
  hasRelations,
};
}, [resolvedActivePoint, formatTemperatureDisplay, getSymbolInfo]);

  const handleAddFromDetailPanel = useCallback(
  (isoDate, sectionKey = null, fieldName = null) => {
    if (!isoDate) return;

    const cycleStartDateValue = cycleData?.startDate ? parseISO(cycleData.startDate) : null;
    const computedCycleDay =
      cycleStartDateValue && isValid(cycleStartDateValue)
        ? differenceInDays(parseISO(isoDate), cycleStartDateValue) + 1
        : null;

    onEdit(
      {
        id: `placeholder-${isoDate}`,
        isoDate,
        cycleDay: computedCycleDay,
        fertility_symbol: null,
        mucus_sensation: '',
        mucusSensation: '',
        mucus_appearance: '',
        mucusAppearance: '',
        observations: '',
        temperature_chart: null,
        displayTemperature: null,
        ignored: false,
      },
      sectionKey,
      fieldName
    );
  },
  [cycleData?.startDate, onEdit]
);
  const statusTone = cycleStatusSummary
    ? getCycleStatusTone(cycleStatusSummary.status)
    : getCycleStatusTone(null);

  return (
    <div className="relative flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-[24px] border border-[#E5D3DB] bg-white shadow-[0_10px_30px_rgba(142,89,120,0.09),0_2px_10px_rgba(142,89,120,0.05)]">
        <div
  aria-hidden="true"
  className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[220px] bg-[linear-gradient(180deg,rgba(255,255,255,0.38),rgba(255,255,255,0)_58%)]"
/>
        <header className="relative isolate z-[1] border-b border-[#F2E4E9] bg-[linear-gradient(180deg,#FFF4F7_0%,#FDEFF3_100%)] px-4 pb-3 pt-3">
          <DashboardHeaderRibbons confirmationScope={confirmationScope} />
          <div className="relative flex items-center justify-between gap-2">
  <h1 className="text-[22px] font-semibold tracking-tight text-titulo">
    Hoy
  </h1>

  {bluetoothEnabled && (
    <div className="absolute right-0 top-1/2 z-10 -translate-y-1/2">
      <DashboardBluetoothStatus />
    </div>
  )}
</div>
          <div className="grid min-h-[145px] grid-cols-[minmax(0,1fr)_minmax(0,43%)] items-center gap-1.5 max-[365px]:min-h-[125px]">
  <div className="min-w-0 self-start pt-3">
    <p className="mb-2.5 text-[15px] font-medium leading-snug text-[#704554]">{format(parseISO(todayIsoDate), 'EEEE, d MMMM', { locale: es })}</p>
              <p className="flex items-baseline gap-2 leading-none text-fertiliapp-fuerte"><span className="text-[21px] font-medium">Día</span><strong className="text-[49px] font-semibold tracking-tight">{cycleData.currentDay}</strong></p>
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <button
  type="button"
  onClick={onOpenNewCycle}
  title="Iniciar un nuevo ciclo"
  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg text-xs text-[#863B56] transition-colors active:bg-white/70 active:text-fertiliapp-fuerte focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
>
  <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
  Nuevo ciclo
</button>
                <CycleAvailabilityIndicator />
                {cycleData.postpartumMode && <Badge className="border-rose-200 bg-rose-50 p-1 text-rose-600" aria-label="Modo postparto activado" title="Modo postparto activado"><Baby className="h-4 w-4" aria-hidden="true" /></Badge>}
              </div>
            </div>
            <div className="flex min-w-0 flex-col items-center">
  <DashboardCycleRing
  confirmationScope={confirmationScope}
  currentDay={cycleData.currentDay}
  selectedDay={selectedDay}
  rangeStartDay={ringStartDay}
  days={ringDays}
/>

  <button
    type="button"
    onClick={onEditStartDate}
    title="Editar fecha de inicio del ciclo"
    className="-mt-1 inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-2 text-xs text-[#863B56] transition-colors active:bg-white/70 active:text-fertiliapp-fuerte focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
  >
    <Edit className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    Ciclo actual
  </button>
</div>
          </div>
        </header>
  <div className="relative z-[1] bg-[linear-gradient(180deg,#FFFFFF_0%,#FFFCFD_100%)]">
  <DayDetail
    confirmationScope={confirmationScope}
    integrated
    dailyNavigation
    showYear={cycleData.startDate.slice(0, 4) !== todayIsoDate.slice(0, 4)}
    isToday={selectedDate === todayIsoDate}
    onReturnToday={() => selectDate(todayIsoDate)}
    isoDate={resolvedActivePoint.isoDate}
    cycleDay={resolvedActivePoint.cycleDay ?? null}
    details={activePointDetails}
    peakStatus={peakStatuses[resolvedActivePoint.isoDate] || resolvedActivePoint.peakStatus || null}
    existingPeakIsoDate={currentPeakIsoDate}
    isPeakDay={Boolean(
      resolvedActivePoint.peak_marker === 'peak' ||
      peakStatuses[resolvedActivePoint.isoDate] === 'P'
    )}
    canPreviousDay={Boolean(cycleStartDate && resolvedActivePoint?.isoDate && differenceInDays(parseISO(resolvedActivePoint.isoDate), cycleStartDate) > 0)}
    canNextDay={Boolean(cycleStartDate && resolvedActivePoint?.isoDate && differenceInDays(parseISO(resolvedActivePoint.isoDate), cycleStartDate) + 1 < cycleData.currentDay)}
    onPreviousDay={() => changeExpandedDetailDay(-1)}
    onNextDay={() => changeExpandedDetailDay(1)}
    formOpen={formOpen}
    formDate={formDate}
    onEdit={onEdit}
    onLoadMeasurements={onLoadMeasurements}
    onSaveMeasurements={onSaveMeasurements}
    onSaveMucus={onSaveMucus}
    onSaveDetails={onSaveDetails}
    onAdd={handleAddFromDetailPanel}
    onDelete={onDeleteRecord}
    onToggleRelations={onToggleRelations}
    onTogglePeak={onTogglePeak}
  />
  </div>
      </section>

    {/* Resumen B5: una sola superficie; cada zona conserva su propia acción. */}
    <motion.div
      className="overflow-hidden rounded-2xl border border-[#ECDFE5] bg-white shadow-[0_4px_13px_rgba(142,89,120,0.04)]"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: 0.06 }}
    >
      {cycleStatusSummary && showDailyStatusCard && (
        <button
          type="button"
          onClick={onOpenCycleStatus}
          aria-label="Abrir gráfica con interpretación"
          className={cn(
            'relative block w-full min-w-0 px-3 py-3 text-left transition-[background-color,filter] active:brightness-95 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-300',
            statusTone.button
          )}
          style={{ backgroundImage: 'linear-gradient(180deg, transparent 0%, #FFFFFF 92%)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={cn('text-[11px] font-medium uppercase tracking-wide', statusTone.title)}>
              Estado del día
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {(cycleStatusSummary.badges ?? []).map((badge) => (
                <span
                  key={badge}
                  className={cn('text-[10px] font-semibold leading-none', statusTone.chip)}
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-2 flex min-w-0 items-center justify-between gap-2">
            <p className={cn('min-w-0 break-words text-[15px] font-semibold leading-snug', statusTone.label)}>
              {cycleStatusSummary.headline}
            </p>
          </div>
          <p className={cn('mt-0.5 break-words text-[13px] leading-snug', statusTone.body)}>
            {cycleStatusSummary.body}
          </p>
        </button>
      )}
      <div className={cn(
        'grid grid-cols-2 items-stretch divide-x divide-[#ECDFE5]',
        cycleStatusSummary && showDailyStatusCard && 'border-t border-[#ECDFE5]'
      )}>
        {renderCompactCalcItem({
          label: 'CPM',
          value: cpmMetric?.finalFormatted ?? '—',
          onClick: handleOpenCpmDialog,
          ariaLabel: 'Editar CPM',
          modeLabel: cpmMetric?.modeLabel ?? 'Auto',
        })}
        {renderCompactCalcItem({
          label: 'T-8',
          value: t8Metric?.finalFormatted ?? '—',
          onClick: handleOpenT8Dialog,
          ariaLabel: 'Editar T-8',
          modeLabel: t8Metric?.modeLabel ?? 'Auto',
        })}
      </div>
    </motion.div>

    </div>
  );
};

const ModernFertilityDashboard = () => {
  const navigate = useNavigate();
  const {
    currentCycle,
    archivedCycles,
    addOrUpdateDataPoint,
    getMeasurementsForEntry,
    deleteRecord,
    startNewCycle,
    isLoading,
    updateCycleDates,
    checkCycleOverlap,
    previewUpdateCycleDates,
    previewStartNewCycle,
    refreshData,
    setCycleIgnoreForAutoCalculations,
    undoCurrentCycle,
    previewUndoCurrentCycle,
  } = useCycleData();
  const { toast } = useToast();
  const { preferences, user } = useAuth();
  const { readings: bleReadings = [] } = useFemometer();
  const confirmDashboard = useDashboardConfirmation({ userId: user?.uid, cycleId: currentCycle?.id, readings: bleReadings });
  // Retain successful writes until the live record catches up, so a sheet save
  // followed by Submit cannot confirm the same temperature twice.
  const confirmationBaselines = useRef(new Map());
  useEffect(() => { confirmationBaselines.current.clear(); }, [user?.uid, currentCycle?.id]);
  const prepareConfirmation = useCallback((isoDate, patch) => {
    const source = currentCycle?.data?.find(item => item.isoDate === isoDate) || null;
    const key = `${user?.uid}:${currentCycle?.id}:${isoDate}`;
    const cached = confirmationBaselines.current.get(key);
    const before = cached?.source === source ? cached.record : source;
    // Use only already confirmed complete reads. A presentation comparison must
    // not refresh measurement-read permissions or change the write's contract.
    const previousMeasurements = before?.measurementsLoaded === true && before?.measurementsComplete === true
      ? measurementsFromRecord(before)
      : !before?.id || String(before.id).startsWith('placeholder-') ? [] : null;
    const changed = changedDashboardFields(before, patch, previousMeasurements);
    const changes = [{ isoDate, fields: changed }];
    if (changed.includes('peak') && patch.peak_marker === 'peak') {
      const previousPeak = currentCycle?.data?.find(item => item.peak_marker === 'peak' && item.isoDate !== isoDate);
      if (previousPeak) changes.push({ isoDate: previousPeak.isoDate, fields: ['peak'] });
    }
    return () => {
      confirmationBaselines.current.set(key, { source, record: mergeDashboardConfirmationRecord(before, patch) });
      confirmDashboard(changes);
    };
  }, [user?.uid, currentCycle?.id, currentCycle?.data, confirmDashboard]);
  const [todayIsoDate, setTodayIsoDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  useEffect(() => {
    const refreshToday = () => setTodayIsoDate(format(new Date(), 'yyyy-MM-dd'));
    let timer;
    const scheduleMidnight = () => {
      refreshToday();
      const now = new Date();
      timer = setTimeout(scheduleMidnight, addDays(startOfDay(now), 1).getTime() - now.getTime() + 50);
    };
    scheduleMidnight();
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', refreshToday);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', refreshToday);
    };
  }, []);
  const [showStartDateEditor, setShowStartDateEditor] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState(() => currentCycle?.startDate || '');
  const [dateError, setDateError] = useState('');
  const [pendingStartDate, setPendingStartDate] = useState(null);
  const [overlapCycle, setOverlapCycle] = useState(null);
  const [overlapImpactPreview, setOverlapImpactPreview] = useState(null);
  const [showOverlapDialog, setShowOverlapDialog] = useState(false);
  const [isUpdatingStartDate, setIsUpdatingStartDate] = useState(false);
  const [showUndoCycleDialog, setShowUndoCycleDialog] = useState(false);
  const [showUndoImpactDialog, setShowUndoImpactDialog] = useState(false);
  const [undoImpactPreview, setUndoImpactPreview] = useState(null);
  const [isUndoingCycle, setIsUndoingCycle] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [isDeletingRecord, setIsDeletingRecord] = useState(false);
  const calculatorEditor = useFertilityCalculatorsEditor({
    currentCycle,
    archivedCycles,
    setCycleIgnoreForAutoCalculations,
    toast,
  });

  const {
    cpmMetric,
    t8Metric,
    cpmSelection,
    t8Selection,
    computedCpmData,
    computedT8Data,
    manualCpmValue,
    manualCpmBaseValue,
    manualT8Value,
    manualT8BaseValue,
    handleOpenCpmDialog,
    handleOpenT8Dialog,
  } = calculatorEditor;

  const undoCandidate = useMemo(() => {
    if (!currentCycle?.id || currentCycle?.endDate) return null;
    if (!currentCycle?.startDate) return null;

    const parsedStart = parseISO(currentCycle.startDate);
    if (!isValid(parsedStart)) return null;

    const dayBefore = format(addDays(parsedStart, -1), 'yyyy-MM-dd');
    const candidates = archivedCycles.filter((cycle) => cycle?.endDate === dayBefore);
    if (!candidates.length) return null;

    return candidates.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
  }, [archivedCycles, currentCycle]);

  const undoRangeText = useMemo(() => {
    if (!undoCandidate?.startDate || !undoCandidate?.endDate) return '';

    const start = parseISO(undoCandidate.startDate);
    const end = parseISO(undoCandidate.endDate);
    if (!isValid(start) || !isValid(end)) return '';

    const formatRangeDate = (date) =>
      format(date, 'dd MMM yy', { locale: es }).replace('.', '');

    return `${formatRangeDate(start)} - ${formatRangeDate(end)}`;
  }, [undoCandidate]);

  const undoCycleDescription = useMemo(() => {
    const rangeSuffix = undoRangeText ? ` (${undoRangeText})` : '';
    return `¿Quieres unir el ciclo actual al ciclo anterior${rangeSuffix}? Esta acción no se puede deshacer.`;
  }, [undoRangeText]);

  const resetStartDateFlow = useCallback(() => {
    setPendingStartDate(null);
    setOverlapCycle(null);
    setShowOverlapDialog(false);
    setOverlapImpactPreview(null);
  }, []);

  const handleOpenStartDateEditor = useCallback(() => {
    setDraftStartDate(currentCycle?.startDate || '');
    setDateError('');
    resetStartDateFlow();
    setShowStartDateEditor(true);
  }, [currentCycle?.startDate, resetStartDateFlow]);

  const handleCloseStartDateEditor = useCallback(() => {
    setShowStartDateEditor(false);
    setDateError('');
    resetStartDateFlow();
    setDraftStartDate(currentCycle?.startDate || '');
  }, [currentCycle?.startDate, resetStartDateFlow]);

  const handleConfirmUndoCycle = useCallback(async () => {
    if (!currentCycle?.id) return;
    try {
      const preview = await previewUndoCurrentCycle(currentCycle.id);
      if (preview) {
        setUndoImpactPreview(preview);
        setShowUndoImpactDialog(true);
        return;
      }
    } catch (error) {
      console.error('Failed to preview undo cycle', error);
      return;
    }

    setIsUndoingCycle(true);
    try {
      await undoCurrentCycle(currentCycle.id);
      setShowUndoCycleDialog(false);
      handleCloseStartDateEditor();
    } catch (error) {
      console.error('Failed to undo cycle', error);
    } finally {
      setIsUndoingCycle(false);
    }
    }, [currentCycle?.id, handleCloseStartDateEditor, undoCurrentCycle, previewUndoCurrentCycle]);

  const handleExecuteUndoCycle = useCallback(async () => {
    if (!currentCycle?.id) return;
    setIsUndoingCycle(true);
    try {
      await undoCurrentCycle(currentCycle.id);
      setShowUndoImpactDialog(false);
      setShowUndoCycleDialog(false);
      handleCloseStartDateEditor();
    } catch (error) {
      console.error('Failed to undo cycle', error);
    } finally {
      setIsUndoingCycle(false);
    }
  }, [currentCycle?.id, handleCloseStartDateEditor, undoCurrentCycle]);

  const handleCancelOverlapStart = useCallback(() => {
    resetStartDateFlow();
  }, [resetStartDateFlow]);

  const handleSaveStartDate = useCallback(async () => {
    if (!draftStartDate) {
      setDateError('La fecha de inicio es obligatoria');
      return;
    }

    if (!currentCycle?.id) {
      return;
    }

    setDateError('');
    setIsUpdatingStartDate(true);

    try {
      const preview = previewUpdateCycleDates
        ? await previewUpdateCycleDates(currentCycle.id, draftStartDate)
        : null;

      if (preview) {
        setPendingStartDate(draftStartDate);
        setOverlapCycle(null);
        setOverlapImpactPreview(preview);
        setShowOverlapDialog(true);
        setIsUpdatingStartDate(false);
        return;
      }

      await updateCycleDates(currentCycle.id, draftStartDate);
      await refreshData({ silent: true });
      handleCloseStartDateEditor();
    } catch (error) {
      console.error('Error updating start date from dashboard:', error);
      setDateError('No se pudo actualizar la fecha de inicio');
      toast({
        title: 'Error',
        description: 'No se pudo actualizar la fecha de inicio.',
        variant: 'destructive',
      });
    } finally {
      setIsUpdatingStartDate(false);
    }
  }, [
    draftStartDate,
    currentCycle?.id,
    previewUpdateCycleDates,
    updateCycleDates,
    refreshData,
    toast,
    handleCloseStartDateEditor,
  ]);

  const handleConfirmOverlapStart = useCallback(async () => {
    if (!currentCycle?.id || !pendingStartDate) {
      resetStartDateFlow();
      return;
    }

    setIsUpdatingStartDate(true);
    setShowOverlapDialog(false);

    try {
      await updateCycleDates(currentCycle.id, pendingStartDate);
      await refreshData({ silent: true });
      handleCloseStartDateEditor();
    } catch (error) {
      console.error('Error forcing start date from dashboard:', error);
      setDateError('No se pudo actualizar la fecha de inicio');
      toast({
        title: 'Error',
        description: 'No se pudo actualizar la fecha de inicio.',
        variant: 'destructive',
      });
    } finally {
      setIsUpdatingStartDate(false);
      resetStartDateFlow();
    }
  }, [
    currentCycle?.id,
    pendingStartDate,
    updateCycleDates,
    refreshData,
    toast,
    handleCloseStartDateEditor,
    resetStartDateFlow,
  ]);

  const [showForm, setShowForm] = useState(false);

  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showNewCycleDialog, setShowNewCycleDialog] = useState(false);
  const [newCyclePrefillDate, setNewCyclePrefillDate] = useState(null);
  const [editingRecord, setEditingRecord] = useState(null);
  const [focusedField, setFocusedField] = useState(null);
  const [initialSectionKey, setInitialSectionKey] = useState(null);
  const [formDraftToRestore, setFormDraftToRestore] = useState(null);
  const isPlaceholderRecord = Boolean(
    editingRecord && String(editingRecord.id || '').startsWith('placeholder-')
  );
  const currentPeakIsoDate = useMemo(() => {
    const peakRecord = currentCycle?.data?.find((record) => record?.peak_marker === 'peak');
    return peakRecord?.isoDate || null;
  }, [currentCycle?.data]);

  const [isNewCycleFlowFromForm, setIsNewCycleFlowFromForm] = useState(false);

  const clearDataEntryDraft = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(DATA_ENTRY_FORM_DRAFT_KEY);
  }, []);

  const saveDataEntryDraft = useCallback((draft) => {
    if (typeof window === 'undefined' || !draft) return;
    window.localStorage.setItem(DATA_ENTRY_FORM_DRAFT_KEY, JSON.stringify(draft));
  }, []);

  const loadDataEntryDraft = useCallback(() => {
    if (typeof window === 'undefined') return null;

    const stored = window.localStorage.getItem(DATA_ENTRY_FORM_DRAFT_KEY);
    if (!stored) return null;

    try {
      return JSON.parse(stored);
    } catch (error) {
      return null;
    }
  }, []);
  const handleCloseForm = useCallback(() => {
  clearDataEntryDraft();
  setShowForm(false);
  setEditingRecord(null);
  setFocusedField(null);
  setInitialSectionKey(null);
  setIsNewCycleFlowFromForm(false);
  setFormDraftToRestore(null);
}, [clearDataEntryDraft]);

  const dateMeasurementLoad = useRef(0);
  const handleDateSelect = useCallback(async (record) => {
    const request = ++dateMeasurementLoad.current;
    setEditingRecord((previous) => previous?.id === record?.id && previous?.measurementsLoaded ? previous : record);
    if (!record?.id || String(record.id).startsWith('placeholder-')) {
      setIsDetailLoading(false); return;
    }
    setIsDetailLoading(true);
    try {
      const measurements = await loadRecordMeasurements(record, currentCycle?.id, getMeasurementsForEntry);
      if (dateMeasurementLoad.current === request) {
        setEditingRecord((previous) => previous?.id === record.id
          ? previous.measurementsLoaded ? previous : { ...previous, measurements, measurementsLoaded: true }
          : previous);
      }
    } catch {
      if (dateMeasurementLoad.current === request) {
        setShowForm(false);
        toast({ title: 'No se pudieron cargar las temperaturas', description: 'Inténtalo de nuevo antes de editar.', variant: 'destructive' });
      }
    } finally {
      if (dateMeasurementLoad.current === request) setIsDetailLoading(false);
    }
  }, [currentCycle?.id, getMeasurementsForEntry, toast]);

  const handleEdit = useCallback(async (record, sectionKey = null, fieldName = null) => {
    try {
      const measurements = await loadRecordMeasurements(record, currentCycle?.id, getMeasurementsForEntry);
      setEditingRecord({ ...record, measurements, measurementsLoaded: true });
      setFocusedField(fieldName ?? null);
      setInitialSectionKey(sectionKey ?? null);
      setShowForm(true);
    } catch {
      toast({ title: 'No se pudieron cargar las temperaturas', description: 'Inténtalo de nuevo antes de editar.', variant: 'destructive' });
      return false;
    }
  }, [currentCycle?.id, getMeasurementsForEntry, toast]);

  const buildDashboardRecordPayload = useCallback(
  (isoDate, overrides = {}) => {
    const existingRecord =
      currentCycle?.data?.find((record) => record.isoDate === isoDate) || null;


    const existingFertilitySymbol =
      existingRecord && Object.prototype.hasOwnProperty.call(existingRecord, 'fertility_symbol')
        ? existingRecord.fertility_symbol ?? 'none'
        : existingRecord?.fertilitySymbol ?? 'none';

    return {
      isoDate,
      ...measurementPayloadForRecord(existingRecord),
      mucusSensation:
        existingRecord?.mucusSensation ?? existingRecord?.mucus_sensation ?? '',
      mucusAppearance:
        existingRecord?.mucusAppearance ?? existingRecord?.mucus_appearance ?? '',
      fertility_symbol: existingFertilitySymbol,
      observations: existingRecord?.observations ?? '',
      peak_marker: existingRecord?.peak_marker ?? null,
      ignored: existingRecord?.ignored ?? false,
      had_relations:
        existingRecord?.had_relations ?? existingRecord?.hadRelations ?? false,
      hadRelations:
        existingRecord?.had_relations ?? existingRecord?.hadRelations ?? false,
      ...overrides,
    };
  },
  [currentCycle?.data]
);
  const loadDayMeasurements = useCallback(
    (record, options) => loadRecordMeasurements(record, currentCycle?.id, getMeasurementsForEntry, options),
    [currentCycle?.id, getMeasurementsForEntry]
  );
  const saveFormMeasurements = useCallback(async (isoDate, measurements, operation) => {
    const record = currentCycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const payload = buildDashboardRecordPayload(isoDate, { measurements, measurementsComplete: true, ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}) });
    const confirmed = prepareConfirmation(isoDate, payload);
    await addOrUpdateDataPoint(payload, record, currentCycle?.id);
    confirmed();
  }, [currentCycle?.data, currentCycle?.id, buildDashboardRecordPayload, addOrUpdateDataPoint, prepareConfirmation]);
  const saveDayMeasurements = useCallback(async (record, measurements, operation) => {
    const isoDate = record?.isoDate || operation?.isoDate;
    const existing = currentCycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const payload = buildDashboardRecordPayload(isoDate, { measurements, measurementsComplete: true, ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}) });
    const confirmed = prepareConfirmation(isoDate, payload);
    await addOrUpdateDataPoint(payload, existing, currentCycle?.id);
    confirmed();
  }, [buildDashboardRecordPayload, addOrUpdateDataPoint, currentCycle?.id, currentCycle?.data, prepareConfirmation]);
  const saveDayQuickEdit = useCallback(async (isoDate, values) => {
    const record = currentCycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const confirmed = prepareConfirmation(isoDate, values);
    await addOrUpdateDataPoint(buildDashboardRecordPayload(isoDate, { ...values, measurementsComplete: false }), record, currentCycle?.id);
    confirmed();
  }, [buildDashboardRecordPayload, addOrUpdateDataPoint, currentCycle?.id, currentCycle?.data, prepareConfirmation]);

const handleToggleRelationsFromDashboard = useCallback(
  async (isoDate) => {
    if (!isoDate) return;

    const existingRecord =
      currentCycle?.data?.find((record) => record.isoDate === isoDate) || null;

    const hasRelations = Boolean(
      existingRecord?.had_relations ?? existingRecord?.hadRelations ?? false
    );

    const nextHasRelations = !hasRelations;

    const payload = buildDashboardRecordPayload(isoDate, {
      had_relations: nextHasRelations,
      hadRelations: nextHasRelations,
    });

    const confirmed = prepareConfirmation(isoDate, { had_relations: nextHasRelations });
    try {
      if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
      await addOrUpdateDataPoint(payload, existingRecord);
      confirmed();

      toast({
        title: getRelationsToastMessage(nextHasRelations),
        duration: 1400,
      });
    } catch (error) {
      console.error('Error updating relations from dashboard:', error);
      toast({
        title: 'Error',
        description: 'No se pudo actualizar RS.',
        variant: 'destructive',
      });
    }
  },
  [addOrUpdateDataPoint, buildDashboardRecordPayload, currentCycle?.data, toast, loadDayMeasurements, prepareConfirmation]
);

const handleTogglePeakFromDashboard = useCallback(
  async ({ isoDate, peakMode }) => {
    if (!isoDate) return;

    const existingRecord =
      currentCycle?.data?.find((record) => record.isoDate === isoDate) || null;

    const payload = buildDashboardRecordPayload(isoDate, {
      peak_marker: peakMode === 'remove' ? null : 'peak',
    });

    const confirmed = prepareConfirmation(isoDate, { peak_marker: payload.peak_marker });
    try {
      if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
        await addOrUpdateDataPoint(payload, existingRecord);
      confirmed();

      toast({
        title: getPeakDayToastMessage(peakMode),
        duration: 1400,
      });
    } catch (error) {
      console.error('Error updating peak day from dashboard:', error);
      toast({
        title: 'Error',
        description: 'No se pudo actualizar el día pico.',
        variant: 'destructive',
      });
      throw error;
    }
  },
  [addOrUpdateDataPoint, buildDashboardRecordPayload, currentCycle?.data, toast, loadDayMeasurements, prepareConfirmation]
);

  const handleRequestDeleteRecord = useCallback(
  (recordId) => {
    const targetRecord = currentCycle?.data?.find((record) => record?.id === recordId);
    if (!targetRecord) return;
    setRecordToDelete(targetRecord);
  },
  [currentCycle?.data]
);
const handleConfirmDeleteRecord = useCallback(async () => {
  if (!recordToDelete?.id || !currentCycle?.id) return;

  setIsDeletingRecord(true);

  try {
    await deleteRecord(recordToDelete.id, currentCycle.id);
    setRecordToDelete(null);
    await refreshData({ silent: true });
  } catch (error) {
    console.error('Error deleting record from dashboard:', error);
    toast({
      title: 'Error',
      description: 'No se pudo eliminar el registro.',
      variant: 'destructive',
    });
  } finally {
    setIsDeletingRecord(false);
  }
}, [recordToDelete?.id, currentCycle?.id, deleteRecord, refreshData, toast]);

  const handleOpenCycleStatusChart = useCallback(() => {
    navigate('/chart?interpretation=1');
  }, [navigate]);

  const handleSave = async (data, { keepFormOpen = false, submitAction = null } = {}) => {
  setIsProcessing(true);

  const toastMessage =
    submitAction === 'relations'
      ? getRelationsToastMessage(Boolean(data?.had_relations ?? data?.hadRelations))
      : getRecordUpdateToastMessage(editingRecord, data);

  try {
    const confirmed = prepareConfirmation(data.isoDate, data);
    await addOrUpdateDataPoint(data, editingRecord);
    confirmed();


    toast({
      title: toastMessage,
      duration: 1400,
    });

    clearDataEntryDraft();

    if (!keepFormOpen) {
  setShowForm(false);
  setEditingRecord(null);
  setFocusedField(null);
  setInitialSectionKey(null);
  setIsNewCycleFlowFromForm(false);
  setFormDraftToRestore(null);
}
  } finally {
    setIsProcessing(false);
  }
};

  const handleCloseNewCycleDialog = useCallback(() => {
    setShowNewCycleDialog(false);
    setNewCyclePrefillDate(null);
    if (isNewCycleFlowFromForm) {
      setShowForm(true);
      setFormDraftToRestore(loadDataEntryDraft());
    }
  }, [isNewCycleFlowFromForm, loadDataEntryDraft]);

  const handleConfirmNewCycle = async (selectedStartDate) => {
    await startNewCycle(selectedStartDate);
    setShowNewCycleDialog(false);
    setNewCyclePrefillDate(null);
    if (isNewCycleFlowFromForm) {
      setShowForm(true);
      setFormDraftToRestore(loadDataEntryDraft());
    } else {
  setFocusedField(null);
  setInitialSectionKey(null);
  setShowForm(true);
}
  };

  const handleOpenNewCycleDialog = useCallback((initialIsoDate = null, draftPayload = null) => {
    if (draftPayload) {
      saveDataEntryDraft(draftPayload);
      setFormDraftToRestore(draftPayload);
      setIsNewCycleFlowFromForm(true);
    } else {
      setIsNewCycleFlowFromForm(false);
    }
    setNewCyclePrefillDate(initialIsoDate || null);
    setShowNewCycleDialog(true);
  }, [saveDataEntryDraft]);

  const currentDay = useMemo(() => {
    if (!currentCycle?.startDate) return null;

  try {
      return (
        differenceInDays(parseISO(todayIsoDate), parseISO(currentCycle.startDate)) + 1
      );
    } catch (error) {
      console.error('Error calculating current day:', error);
      return null;
    }
  }, [currentCycle?.startDate, todayIsoDate]);

  const externalCalculatorCandidates = useMemo(() => {
    const candidates = [];
    const resolveMode = (value) =>
      ['auto', 'manual', 'none'].includes(value) ? value : 'auto';

    const addManualCandidate = (source, finalValue, baseValue) => {
      const numericDay = Number(finalValue);
      if (!Number.isFinite(numericDay) || numericDay < 0) {
        return;
      }

      const numericBase = Number(baseValue);
      const hasBase = Number.isFinite(numericBase) && numericBase > 0;
      const baseLabel = hasBase
        ? source === 'CPM'
          ? `ciclo base: ${numericBase}`
          : `base ${source}: ${numericBase}`
        : null;

      candidates.push({
        source,
        day: Math.max(1, numericDay),
        reason: baseLabel
          ? `Manual desde dashboard (${baseLabel})`
          : 'Manual desde dashboard',
        kind: 'calculator',
        isManual: true,
        manualBase: hasBase ? numericBase : null,
      });
    };

    const addAutoCandidate = (source, value, canUse) => {
      if (!canUse) return;
      const numericDay = Number(value);
      if (!Number.isFinite(numericDay)) return;

      candidates.push({
        source,
        day: Math.max(1, numericDay),
        reason: 'Automático desde dashboard',
        kind: 'calculator',
      });
    };

    const resolvedCpmMode = resolveMode(cpmSelection);
    if (resolvedCpmMode === 'manual') {
      addManualCandidate('CPM', manualCpmValue, manualCpmBaseValue);
    } else if (resolvedCpmMode === 'auto') {
      addAutoCandidate('CPM', computedCpmData?.value, computedCpmData?.canCompute);
    }

    const resolvedT8Mode = resolveMode(t8Selection);
    if (resolvedT8Mode === 'manual') {
      addManualCandidate('T8', manualT8Value, manualT8BaseValue);
    } else if (resolvedT8Mode === 'auto') {
      addAutoCandidate('T8', computedT8Data?.value, computedT8Data?.canCompute);
    }

    return candidates;
  }, [
    computedCpmData?.canCompute,
    computedCpmData?.value,
    computedT8Data?.canCompute,
    computedT8Data?.value,
    cpmSelection,
    manualCpmBaseValue,
    manualCpmValue,
    manualT8BaseValue,
    manualT8Value,
    t8Selection,
  ]);

  const fertilityStartConfig = useMemo(() => {
    const merged = mergeFertilityStartConfig({
      incoming: preferences?.fertilityStartConfig,
    });
    const isPostpartumMode = Boolean(currentCycle?.postpartumMode);

    return {
      ...merged,
      postpartum: isPostpartumMode,
      calculators: {
        ...merged.calculators,
        cpm: !isPostpartumMode && Boolean(merged.calculators?.cpm) && cpmSelection !== 'none',
        t8: !isPostpartumMode && Boolean(merged.calculators?.t8) && t8Selection !== 'none',
      },
    };
  }, [preferences?.fertilityStartConfig, currentCycle?.postpartumMode, cpmSelection, t8Selection]);

  const fertilityCalculatorCycles = useMemo(() => {
    const cycles = [];
    if (Array.isArray(archivedCycles) && archivedCycles.length > 0) {
      cycles.push(...archivedCycles);
    }
    if (currentCycle) {
      cycles.push(currentCycle);
    }
    return cycles;
  }, [archivedCycles, currentCycle]);

  const dashboardInterpretationData = useMemo(() => {
    const cycleEntries = currentCycle?.data ?? [];
    if (!currentCycle?.startDate) {
      return cycleEntries;
    }

    const cycleStartDateValue = parseISO(currentCycle.startDate);
    if (!isValid(cycleStartDateValue)) {
      return cycleEntries;
    }

    const lastRecordDate = cycleEntries.reduce((maxDate, record) => {
      if (!record?.isoDate) return maxDate;
      const recordDate = parseISO(record.isoDate);
      return isValid(recordDate) && recordDate > maxDate ? recordDate : maxDate;
    }, cycleStartDateValue);

    const today = parseISO(todayIsoDate);
    const lastRelevantDate = lastRecordDate > today ? lastRecordDate : today;
    const daysSinceStart = differenceInDays(startOfDay(lastRelevantDate), cycleStartDateValue);
    const daysInCycle = Math.max(28, daysSinceStart + 1);
    const placeholders = generatePlaceholders(cycleStartDateValue, daysInCycle);
    const entriesByIsoDate = new Map(
      cycleEntries
        .filter((entry) => entry?.isoDate)
        .map((entry) => [entry.isoDate, entry])
    );

    return placeholders.map((placeholder) => {
      const existingRecord = entriesByIsoDate.get(placeholder.isoDate);
      return existingRecord ? { ...existingRecord, date: placeholder.date } : placeholder;
    });
  }, [currentCycle?.data, currentCycle?.startDate, todayIsoDate]);

  const temperatureRiseOverride = useMemo(
    () => normalizeTemperatureRiseOverride(currentCycle?.interpretationOverrides?.temperatureRise),
    [currentCycle?.interpretationOverrides?.temperatureRise]
  );
  const fertileStartOverride = useMemo(
    () => normalizeFertileStartOverride(currentCycle?.interpretationOverrides?.fertileStart),
    [currentCycle?.interpretationOverrides?.fertileStart]
  );

  const {
    allDataPoints: fertilityChartData,
    fertilityStart,
    todayIndex: fertilityTodayIndex,
    ovulationDetails: fertilityOvulationDetails,
    hasAnyObservation: fertilityHasAnyObservation,
  } = useFertilityChart(
    dashboardInterpretationData,
    false,
    'portrait',
    undefined,
    currentCycle?.id,
    5,
    false,
    fertilityStartConfig,
    fertilityCalculatorCycles,
    externalCalculatorCandidates,
    false,
    false,
    0,
    0,
    temperatureRiseOverride,
    fertileStartOverride
  );

  const cycleStatusSummary = useMemo(
    () =>
      buildFertilityInterpretationSummary({
        fertilityStart,
        todayIndex: fertilityTodayIndex,
        currentDay,
        postpartumMode: Boolean(currentCycle?.postpartumMode),
        cpmSelection,
        t8Selection,
        fertilityStartConfig,
        allDataPoints: fertilityChartData,
        ovulationDetails: fertilityOvulationDetails,
        hasAnyObservation: fertilityHasAnyObservation,
      }),
    [
      fertilityStart,
      fertilityTodayIndex,
      currentDay,
      currentCycle?.postpartumMode,
      cpmSelection,
      t8Selection,
      fertilityStartConfig,
      fertilityChartData,
      fertilityOvulationDetails,
      fertilityHasAnyObservation,
    ]
  );

  if (isLoading && !currentCycle?.id) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4 py-4">
        <div className="w-full rounded-3xl  p-4 text-center shadow-sm">
          <p className="text-sm font-semibold text-fertiliapp-fuerte">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!currentCycle?.id) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4 py-4">
        <div className="w-full space-y-4 rounded-3xl border border-rose-100/70 bg-white/80 p-4 text-center shadow-sm">
          <p className="text-[15px] font-semibold text-slate-800">No hay ciclo activo.</p>
          <DashboardBluetoothStatus />
          <button
            onClick={() => handleOpenNewCycleDialog()}
            className="h-11 w-full rounded-full bg-fertiliapp-fuerte px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-95"
          >
            Iniciar ciclo
          </button>
        </div>
        <NewCycleDialog
          isOpen={showNewCycleDialog}
          onClose={handleCloseNewCycleDialog}
          onPreview={(selectedStartDate) => previewStartNewCycle?.(selectedStartDate, currentCycle?.id)}
          onConfirm={handleConfirmNewCycle}
          currentCycleRecords={currentCycle?.data ?? []}
          initialStartDate={newCyclePrefillDate}
        />
      </div>
    );
  }

  if (!currentCycle?.startDate) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4 py-4">
        <div className="w-full rounded-3xl border border-rose-100/70 bg-white/80 p-4 text-center shadow-sm">
          <p className="text-sm font-semibold text-slate-800">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto flex h-[calc(var(--app-vh,1vh)*100 - var(--bottom-nav-safe))] w-full flex-col space-y-4 bg-[#FFF7F9] px-4 pb-10 pt-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.3 }}
          className="flex flex-1 flex-col gap-3"
        >
          <CycleOverviewCard
  key={`${user?.uid ?? ""}:${currentCycle.id}:${currentCycle.startDate}`}
  todayIsoDate={todayIsoDate}
  cycleData={{ ...currentCycle, currentDay, records: currentCycle.data }}
  formOpen={showForm || showNewCycleDialog}
  formDate={editingRecord?.isoDate}
  onEdit={handleEdit}
  onLoadMeasurements={loadDayMeasurements}
  onSaveMeasurements={saveDayMeasurements}
              onSaveMucus={saveDayQuickEdit}
              onSaveDetails={saveDayQuickEdit}
  onDeleteRecord={handleRequestDeleteRecord}
  onToggleRelations={handleToggleRelationsFromDashboard}
  onTogglePeak={handleTogglePeakFromDashboard}
  currentPeakIsoDate={currentPeakIsoDate}
  onEditStartDate={handleOpenStartDateEditor}
  onOpenNewCycle={() => handleOpenNewCycleDialog()}
  handleOpenCpmDialog={handleOpenCpmDialog}
  handleOpenT8Dialog={handleOpenT8Dialog}
  cpmMetric={cpmMetric}
  t8Metric={t8Metric}
  cycleStatusSummary={cycleStatusSummary}
  showDailyStatusCard={preferences?.showDailyStatusCard ?? true}
  onOpenCycleStatus={handleOpenCycleStatusChart}
/>
          <FertilityCalculatorsEditorDialogs
            editor={calculatorEditor}
            onNavigateToCycleDetails={(cycle) => {
              const cycleId = cycle?.cycleId || cycle?.id;
              if (!cycleId) return;
              if (currentCycle?.id && cycleId === currentCycle.id) {
                navigate('/');
                return;
              }
              navigate(`/cycle/${cycleId}`);
            }}
          />
          <Dialog
            open={showStartDateEditor}
            onOpenChange={(open) => {
              if (!open) {
                handleCloseStartDateEditor();
              }
            }}
          >
            <DialogContent
              hideClose
              className="bg-transparent border-none p-0 text-gray-800 w-[96vw] sm:w-auto max-w-2xl max-h-[92dvh] overflow-hidden"
            >
              <CycleDatesEditor
                cycle={currentCycle}
                startDate={draftStartDate}
                endDate={currentCycle.endDate}
                otherCycles={[...(archivedCycles ?? []), currentCycle].filter(Boolean)}
                onStartDateChange={(value) => setDraftStartDate(value)}
                onSave={handleSaveStartDate}
                onCancel={handleCloseStartDateEditor}
                isProcessing={isUpdatingStartDate || isLoading || isUndoingCycle}
                dateError={dateError}
                includeEndDate={false}
                showOverlapDialog={showOverlapDialog}
                overlapCycle={overlapCycle}
                overlapImpactPreview={overlapImpactPreview}
                onConfirmOverlap={handleConfirmOverlapStart}
                onCancelOverlap={handleCancelOverlapStart}
                onClearError={() => setDateError('')}
                saveLabel="Guardar cambios"
                title="Editar fecha de inicio"
                description="Selecciona una nueva fecha de inicio para el ciclo actual. Los registros se reorganizarán automáticamente."
                onUndoCycle={undoCandidate ? () => setShowUndoCycleDialog(true) : undefined}
                isUndoingCycle={isUndoingCycle}
                className="w-full"
              />
            </DialogContent>
          </Dialog>
        </motion.div>
      </div>

<DeletionDialog
        isOpen={showUndoCycleDialog}
        onClose={() => setShowUndoCycleDialog(false)}
        onConfirm={handleConfirmUndoCycle}
        title="Deshacer ciclo"
        confirmLabel="Deshacer ciclo"
        cancelLabel="Cancelar"
        description={undoCycleDescription}
        isProcessing={isUndoingCycle}
      />

      <OverlapWarningDialog
        isOpen={showUndoImpactDialog}
        onCancel={() => {
          setShowUndoImpactDialog(false);
          setUndoImpactPreview(null);
        }}
        onConfirm={handleExecuteUndoCycle}
        title="Este cambio ajustará otros ciclos"
        description="Deshacer el ciclo actual unirá ciclos y moverá registros."
        confirmLabel="Aplicar cambios"
        affectedCycles={undoImpactPreview?.affectedCycles || []}
        impactSummary={undoImpactPreview?.impactSummary}
        adjustedCyclesPreview={undoImpactPreview?.adjustedCyclesPreview || []}
      />

      <DeletionDialog
        isOpen={Boolean(recordToDelete)}
        onClose={() => {
          if (isDeletingRecord) return;
          setRecordToDelete(null);
        }}
        onConfirm={handleConfirmDeleteRecord}
        title="Eliminar registro"
        confirmLabel="Eliminar"
        cancelLabel="Cancelar"
        description="¿Quieres eliminar este registro? Esta acción no se puede deshacer."
        isProcessing={isDeletingRecord}
      />

      <Dialog
        open={showForm}
        onOpenChange={(open) => {
          if (open) {
            setShowForm(true);
          return;
          }

          if (isNewCycleFlowFromForm || showNewCycleDialog) {
            return;
          }
          
          handleCloseForm();
        }}
      >
        <DialogContent
          unestyled
          hideClose
          className="bg-transparent border-none p-0 text-gray-800 w-[96vw] max-w-2xl h-[92dvh] max-h-[92dvh] overflow-visible shadow-none"
        onInteractOutside={(e) => {
    // Evita que el click en el dialog "Nuevo ciclo" cierre el formulario (dialog padre)
    e.preventDefault();
  }}
  onPointerDownOutside={(e) => {
    e.preventDefault();
  }}
        >
          <DataEntryForm
            onSubmit={handleSave}
        onSaveMeasurements={saveFormMeasurements}
            onCancel={handleCloseForm}
            initialData={editingRecord}
            cycleStartDate={currentCycle.startDate}
            cycleEndDate={currentCycle.endDate}
            isProcessing={isProcessing || isDetailLoading}
            isEditing={!!editingRecord && !isPlaceholderRecord}
            cycleData={currentCycle.data}
            onDateSelect={handleDateSelect}
            focusedField={focusedField}
            initialSectionKey={initialSectionKey}
            onOpenNewCycle={handleOpenNewCycleDialog}
            formDraft={formDraftToRestore}
          />
        </DialogContent>
      </Dialog>



      <NewCycleDialog
        isOpen={showNewCycleDialog}
        onClose={handleCloseNewCycleDialog}
        onPreview={(selectedStartDate) => previewStartNewCycle?.(selectedStartDate, currentCycle?.id)}
        onConfirm={handleConfirmNewCycle}
        currentCycleStartDate={currentCycle.startDate}
        currentCycleRecords={currentCycle?.data ?? []}
        initialStartDate={newCyclePrefillDate}
      />
    </>
  );
};

export default ModernFertilityDashboard;
