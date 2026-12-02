import useBackClose from '@/hooks/useBackClose';
import { isNativeAndroid } from '@/lib/androidRuntime';
import { loadFormMeasurements } from '@/lib/loadFormMeasurements';
import { measurementPayloadForRecord, loadRecordMeasurements } from '@/lib/temperatureMeasurements';
import { useFemometer } from '@/contexts/FemometerContext';
import React, {
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import CycleOptionsSheet from '@/components/CycleOptionsSheet';
import EditCycleDatesDialog from '@/components/EditCycleDatesDialog';
import DataEntryForm from '@/components/DataEntryForm';
import DayDetail from '@/components/DayDetail';
import DeletionDialog from '@/components/DeletionDialog';
import { useCycleData } from '@/hooks/useCycleData';
import { useToast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { HeaderIconButtonPrimary } from '@/components/HeaderIconButton';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CalendarDays, Baby, ChevronLeft, ChevronRight, Edit, EllipsisVertical, Plus, ClipboardList, Heart, Loader2 } from 'lucide-react';
import NewCycleDialog from '@/components/NewCycleDialog';
import {
  format,
  parseISO,
  isValid,
  max,
  isBefore,
  isAfter,
  startOfDay,
  startOfMonth,
  differenceInCalendarDays,
  addDays,
  addMonths,
} from 'date-fns';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar } from '@/components/ui/calendar';
import { es } from 'date-fns/locale';
import { FERTILITY_SYMBOL_OPTIONS } from '@/config/fertilitySymbols';
import computePeakStatuses from '@/lib/computePeakStatuses';
import { formatCycleMeta, formatCycleTitle } from '@/lib/formatCycleTitle';
import { cn } from '@/lib/utils';
import DataIssuesBanner from '@/components/DataIssuesBanner';
import DataRepairDialog from '@/components/DataRepairDialog';
import { useAuth } from '@/contexts/AuthContext';
import { normalizeStoredPreferences, PREFERENCE_DEFAULTS } from '@/lib/preferences';
import {
  getPeakDayToastMessage,
  getRecordUpdateToastMessage,
  getRelationsToastMessage,
} from '@/lib/recordToastMessages';

const getSymbolInfo = (symbolValue) =>
  FERTILITY_SYMBOL_OPTIONS.find((symbol) => symbol.value === symbolValue) || FERTILITY_SYMBOL_OPTIONS[0];

const RecordsHeader = ({
  title,
  meta,
  isCurrentCycle,
  hasSelectedRecord,
  recordsViewMode,
  onViewChange,
  onEditDates,
  onOpenCycleOptions,
  isCycleOptionsOpen = false,
  onAddRecord,
  isProcessing,
  isUpdatingDates,
  isDateEditorOpen,
  previousCycle,
  nextCycle,
  onNavigateCycle,
  postpartumMode,
}) => {
  const cycleLabel = isCurrentCycle ? 'CICLO ACTUAL' : 'CICLO ARCHIVADO';
  const editDatesLabel = isCurrentCycle ? 'Editar fechas del ciclo actual' : 'Editar fechas del ciclo archivado';
  const showCycleOptionsButton = typeof onOpenCycleOptions === 'function';

const renderCycleNavButton = (direction, targetCycle) => {
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight;
  const label = direction === 'previous' ? 'Ver ciclo anterior' : 'Ver ciclo siguiente';

  if (!targetCycle) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={() => onNavigateCycle(targetCycle)}
      aria-label={label}
      className={cn(
  'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/85 transition duration-150 [-webkit-tap-highlight-color:transparent]',
  '[@media(hover:hover)]:hover:bg-white/15 active:bg-white active:text-fertiliapp-fuerte motion-safe:active:scale-90 active:duration-0'
)}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
};

  return (
  <div className="w-full">
    <div className="overflow-hidden rounded-t-2xl">
    <div className="relative isolate overflow-hidden bg-fertiliapp-fuerte px-4 pb-3 pt-2.5 text-white">
  {/* Bandas fluidas de identidad FertiliApp */}
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 340 90"
    preserveAspectRatio="none"
    className="pointer-events-none absolute inset-0 h-full w-full"
  >
    <path
      d="M0 43 C95 110 167 72 240 31 C280 9 315 13 340 5 L340 90 L0 90 Z"
      fill="#FFFFFF"
      opacity="0.12"
    />
    <path
      d="M0 63 C116 22 167 104 258 66 C298 49 319 34 340 13 L340 90 L0 90 Z"
      fill="#FFD4E0"
      opacity="0.19"
    />
    <path
      d="M0 78 C129 98 212 54 340 73 L340 90 L0 90 Z"
      fill="#FFFFFF"
      opacity="0.09"
    />
  </svg>
    {showCycleOptionsButton && (
  <HeaderIconButtonPrimary
    type="button"
    onClick={onOpenCycleOptions}
    disabled={isProcessing || isUpdatingDates}
    aria-label="Opciones del ciclo"
    aria-expanded={isCycleOptionsOpen}
    className={cn(
      'absolute left-4 top-2.5 z-20 h-10 w-10 !border-transparent !shadow-none transition-colors duration-150',
      isCycleOptionsOpen
        ? '!bg-white !text-fertiliapp-fuerte hover:!bg-white hover:!text-fertiliapp-fuerte'
        : '!bg-transparent !text-white hover:!bg-transparent hover:!text-white active:!bg-white active:!text-fertiliapp-fuerte'
    )}
  >
    <EllipsisVertical className="h-4 w-4" />
    <span className="sr-only">Opciones del ciclo</span>
  </HeaderIconButtonPrimary>
)}

    <HeaderIconButtonPrimary
      type="button"
      onClick={onAddRecord}
      disabled={isProcessing}
      aria-label={hasSelectedRecord ? 'Editar registro seleccionado' : isCurrentCycle ? 'Añadir registro' : 'Añadir registro al ciclo archivado'}
      className="absolute right-4 top-2.5 z-20 border-white/70 bg-white text-fertiliapp-fuerte shadow-none hover:bg-white"
    >
      <Plus className="h-4 w-4" />
      <span className="sr-only">{hasSelectedRecord ? 'Editar registro seleccionado' : 'Añadir registro'}</span>
    </HeaderIconButtonPrimary>

    <div className={cn('relative z-10 mx-auto text-center', showCycleOptionsButton ? 'max-w-[calc(100%-7rem)]' : 'max-w-[calc(100%-3.5rem)]')}>
      <div className="truncate text-[9px] font-semibold uppercase leading-4 tracking-[0.2em] text-white/72">
        {cycleLabel}
      </div>

      {showCycleOptionsButton ? (
        <div className="mt-0.5 max-w-full px-1.5 py-0.5 text-center text-[16px] sm:text-[18px] font-semibold leading-tight text-white">
          {title}
        </div>
      ) : (
        <button
          type="button"
          onClick={onEditDates}
          data-date-editor-toggle="true"
          disabled={isProcessing || isUpdatingDates}
          aria-label={editDatesLabel}
          aria-pressed={isDateEditorOpen}
          aria-expanded={isDateEditorOpen}
          className="date-editor-toggle mt-0.5 inline-flex max-w-full items-center justify-center rounded-full px-1.5 py-0.5 text-center text-[16px] sm:text-[18px] font-semibold leading-tight text-white transition hover:bg-white/10 active:bg-white/15 disabled:opacity-60"
        >
          <span className="whitespace-normal break-words">{title}</span>
        </button>
      )}
    </div>

    <div className="pointer-events-none absolute left-4 right-4 top-[3.05rem] z-[15] flex items-center justify-between">
      <div className="pointer-events-auto">
        {renderCycleNavButton('previous', previousCycle)}
      </div>

      <div className="pointer-events-auto">
        {renderCycleNavButton('next', nextCycle)}
      </div>
    </div>

    {meta && (
      <div className="relative z-10 mt-1.5 flex min-h-5 items-center justify-center gap-2 text-center text-[12px] font-medium leading-5 text-white/78">
        <span className="min-w-0 truncate">{meta}</span>
        {postpartumMode && (
          <Badge
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 p-0 text-white hover:bg-white/15"
            aria-label="Modo postparto activado"
            title="Modo postparto activado"
          >
            <Baby className="h-3 w-3" aria-hidden="true" />
          </Badge>
        )}
      </div>
    )}
    </div>
    <div role="group" aria-label="Modo de visualización de registros" className="grid grid-cols-2 bg-white">
      {[{ value: 'monthly', label: 'Calendario', Icon: CalendarDays }, { value: 'detail', label: 'Detalle', Icon: ClipboardList }].map(({ value, label, Icon }) => (
        <button key={value} type="button" aria-pressed={recordsViewMode === value} onClick={() => onViewChange(value)}
          className={cn('flex min-h-11 items-center justify-center gap-2 border-b-2 text-[13px] font-semibold focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-400', recordsViewMode === value ? 'border-fertiliapp-fuerte text-fertiliapp-fuerte' : 'border-transparent text-slate-500')}>
          <Icon className="h-4 w-4" aria-hidden="true" />{label}
        </button>
      ))}
    </div>
    </div>
  </div>
);
};
// Formatea la temperatura para la UI. Devuelve null si el valor no es numérico.
const formatTemperatureDisplay = (value) => {
  if (value === null || value === undefined || value === '') return null;
  // Acepta "36,6" y "36.6"
  const n = typeof value === 'string' ? Number(value.replace(',', '.')) : Number(value);
  if (!Number.isFinite(n)) return null;
  // Mostrar 1–2 decimales con separador español
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(n);
};
export const useBleDayDetailNavigation = ({ enabled, requestKey, requested, isoDate, selectedDate, ready, select }) => {
  const handled = useRef(null);
  useEffect(() => {
    if (!enabled || !requested || !isoDate || handled.current === requestKey || !ready) return undefined;
    if (selectedDate !== isoDate) { select(isoDate); return undefined; }
    const frame = requestAnimationFrame(() => {
      const detail = document.getElementById('day-detail-card');
      if (detail) { detail.scrollIntoView({ behavior: 'smooth', block: 'start' }); handled.current = requestKey; }
    });
    return () => cancelAnimationFrame(frame);
  }, [enabled, requestKey, requested, isoDate, selectedDate, ready, select]);
};

const resolveInitialSelectedIsoDate = ({ cycle, routeSelectedIso }) => {
  if (routeSelectedIso) {
    return routeSelectedIso;
  }

  if (!cycle?.startDate) {
    return null;
  }

  const start = parseISO(cycle.startDate);

  if (!isValid(start)) {
    return null;
  }

  if (cycle.endDate) {
    const end = parseISO(cycle.endDate);
    return isValid(end) ? format(startOfDay(end), 'yyyy-MM-dd') : cycle.endDate;
  }

  const today = startOfDay(new Date());

  if (!isBefore(today, startOfDay(start))) {
    return format(today, 'yyyy-MM-dd');
  }

  return format(startOfDay(start), 'yyyy-MM-dd');
};

const CALENDAR_BUTTON_SCROLL_DURATION_MS = 170;
const CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS = 200;

const easeOutCubic = (value) => 1 - Math.pow(1 - value, 3);
const getCalendarMonthScrollLeft = (container, index) => {
  const monthElement = container.querySelectorAll('[data-calendar-month]')[index];

  if (!monthElement) {
    return index * container.clientWidth;
  }

  const maxScrollLeft = Math.max(0, container.scrollWidth - container.clientWidth);

  return Math.max(0, Math.min(maxScrollLeft, monthElement.offsetLeft));
};

export const RecordsExperience = ({
  cycle: cycleProp,
  headerTitle,
  includeEndDate = false,
  addOrUpdateDataPoint: addOrUpdateDataPointProp,
  deleteRecord: deleteRecordProp,
  isLoading: isLoadingProp,
  updateCycleDates: updateCycleDatesProp,
  checkCycleOverlap: checkCycleOverlapProp,
  startNewCycle: startNewCycleProp,
  refreshData: refreshDataProp,
  afterRecordsContent = null,
  onRequestDeleteCycle = null,
  dateEditorDeleteTitle = 'Eliminar ciclo',
  dateEditorDeleteDescription = 'Esta acción no se puede deshacer. Se eliminarán todos los registros asociados.',
  dateEditorDeleteLabel = 'Eliminar ciclo',
  isDeletingCycle = false,
} = {}) => {
  const {
    currentCycle: contextCurrentCycle,
    archivedCycles,
    addOrUpdateDataPoint: contextAddOrUpdateDataPoint,
    deleteRecord: contextDeleteRecord,
    isLoading: contextIsLoading,
    updateCycleDates: contextUpdateCycleDates,
    checkCycleOverlap: contextCheckCycleOverlap,
    previewUpdateCycleDates: contextPreviewUpdateCycleDates,
    previewStartNewCycle: contextPreviewStartNewCycle,
    startNewCycle: contextStartNewCycle,
    refreshData: contextRefreshData,
    getMeasurementsForEntry: contextGetMeasurementsForEntry,
    undoCurrentCycle: contextUndoCurrentCycle,
    updateCyclePostpartumMode: contextUpdateCyclePostpartumMode,
    repairDialogState,
    openDataRepairDialog,
    closeDataRepairDialog,
    resolveDuplicateIssue,
    moveOutOfRangeEntry,
    deleteIssueEntry,
    getPublicError,
  } = useCycleData();
  const { preferences } = useAuth();
  const showRelationsRow = useMemo(
    () => normalizeStoredPreferences(preferences ?? PREFERENCE_DEFAULTS).showRelationsRow,
    [preferences]
  );
  const cycle = cycleProp ?? contextCurrentCycle;
  const isLoading = isLoadingProp ?? contextIsLoading;
  const addOrUpdateDataPoint = addOrUpdateDataPointProp
    ? addOrUpdateDataPointProp
    : async (data, editingRecord) => {
        if (!cycle?.id) return;
        return contextAddOrUpdateDataPoint(data, editingRecord, cycle.id);
      };
  const deleteRecord = deleteRecordProp
    ? deleteRecordProp
    : async (recordId) => {
        if (!cycle?.id) return;
        return contextDeleteRecord(recordId, cycle.id);
      };
  const updateCycleDates = updateCycleDatesProp
    ? updateCycleDatesProp
    : async (cycleId, startDate, endDate) =>
        contextUpdateCycleDates(cycleId ?? cycle?.id, startDate, endDate);
  const checkCycleOverlap = checkCycleOverlapProp ?? contextCheckCycleOverlap;
  const previewUpdateCycleDates = contextPreviewUpdateCycleDates;
  const previewStartNewCycle = contextPreviewStartNewCycle;
  const startNewCycle = startNewCycleProp ?? contextStartNewCycle;
  const refreshData = refreshDataProp ?? contextRefreshData;
  const getMeasurementsForEntry = contextGetMeasurementsForEntry;
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const ble = useFemometer();
    const routeSelectedIso = useMemo(() => {
    const value = location.state?.selectedDate;
    if (typeof value !== 'string') return null;

    const parsed = parseISO(value);
    if (!isValid(parsed)) return null;

    return format(parsed, 'yyyy-MM-dd');
  }, [location.state]);

  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [recordToDelete, setRecordToDelete] = useState(null);
  const [showUndoCycleDialog, setShowUndoCycleDialog] = useState(false);
  const [isUndoingCycle, setIsUndoingCycle] = useState(false);
  const [showCycleOptionsSheet, setShowCycleOptionsSheet] = useState(false);
  const [isUpdatingPostpartum, setIsUpdatingPostpartum] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [showStartDateEditor, setShowStartDateEditor] = useState(false);
  const [startDateError, setStartDateError] = useState('');
  const [isUpdatingStartDate, setIsUpdatingStartDate] = useState(false);
  const [selectedDate, setSelectedDate] = useState(() =>
  resolveInitialSelectedIsoDate({ cycle, routeSelectedIso })
);
  // Misma fecha seleccionada en ambos modos; solo cambia la presentación.
  const [recordsViewMode, setRecordsViewMode] = useState('monthly');
  useBackClose(isNativeAndroid() && recordsViewMode === 'detail', () => setRecordsViewMode('monthly'));
  const [visibleCalendarMonthIndex, setVisibleCalendarMonthIndex] = useState(0);
  const [cycleNavigationTransition, setCycleNavigationTransition] = useState(null);
  const [defaultFormIsoDate, setDefaultFormIsoDate] = useState(null);
  const [focusedField, setFocusedField] = useState(null);
  const [initialSectionKey, setInitialSectionKey] = useState(null);
  const [showNewCycleDialog, setShowNewCycleDialog] = useState(false);
  const [newCyclePrefillDate, setNewCyclePrefillDate] = useState(null);
  const recordCount = cycle?.data?.length ?? 0;
  const isCurrentCycle = Boolean(
    (contextCurrentCycle?.id && cycle?.id === contextCurrentCycle.id) || (!cycleProp && !cycle?.endDate)
  );

  const undoCandidate = useMemo(() => {
    if (!contextCurrentCycle?.id || contextCurrentCycle?.endDate) return null;
    if (!cycle?.id || cycle.id !== contextCurrentCycle.id) return null;
    if (!contextCurrentCycle?.startDate) return null;
    const parsedStart = parseISO(contextCurrentCycle.startDate);
    if (!isValid(parsedStart)) return null;
    const dayBefore = format(addDays(parsedStart, -1), 'yyyy-MM-dd');
    const candidates = archivedCycles.filter((archived) => archived?.endDate === dayBefore);
    if (!candidates.length) return null;
    return candidates.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
  }, [archivedCycles, contextCurrentCycle, cycle?.id]);

  const undoRangeText = useMemo(() => {
    if (!undoCandidate?.startDate || !undoCandidate?.endDate) return '';
    const start = parseISO(undoCandidate.startDate);
    const end = parseISO(undoCandidate.endDate);
    if (!isValid(start) || !isValid(end)) return '';
    const formatRangeDate = (date) => format(date, 'dd MMM yy', { locale: es }).replace('.', '');
    return `${formatRangeDate(start)} - ${formatRangeDate(end)}`;
  }, [undoCandidate]);

  const undoCycleDescription = useMemo(() => {
    const rangeSuffix = undoRangeText ? ` (${undoRangeText})` : '';
    return `¿Quieres unir el ciclo actual al ciclo anterior${rangeSuffix}? Esta acción no se puede deshacer.`;
  }, [undoRangeText]);

  const refreshCycleIssues = useCallback(async () => {
    if (!cycleProp?.id || !refreshData) return;
    await refreshData({ silent: true });
  }, [cycleProp?.id, refreshData]);

  const handleResolveDuplicateIssue = useCallback(
    async (payload) => {
      await resolveDuplicateIssue(payload);
      await refreshCycleIssues();
    },
    [refreshCycleIssues, resolveDuplicateIssue]
  );

  const handleMoveOutOfRangeIssue = useCallback(
    async (payload) => {
      await moveOutOfRangeEntry(payload);
      await refreshCycleIssues();
    },
    [moveOutOfRangeEntry, refreshCycleIssues]
  );

  const handleDeleteIssueEntry = useCallback(
    async (payload) => {
      await deleteIssueEntry(payload);
      await refreshCycleIssues();
    },
    [deleteIssueEntry, refreshCycleIssues]
  );
  const resolvedHeaderTitle = useMemo(() => {
    if (headerTitle) return headerTitle;

    return formatCycleTitle({ startDate: cycle?.startDate, endDate: cycle?.endDate });
  }, [cycle?.endDate, cycle?.startDate, headerTitle]);

  const resolvedHeaderMeta = useMemo(
    () => formatCycleMeta({ startDate: cycle?.startDate, endDate: cycle?.endDate, recordCount }),
    [cycle?.endDate, cycle?.startDate, recordCount]
  );
  const orderedCycles = useMemo(() => {
    const cyclesById = new Map();

    [...(archivedCycles ?? []), contextCurrentCycle, cycle].filter(Boolean).forEach((availableCycle) => {
      if (!availableCycle?.id || !availableCycle?.startDate) return;
      cyclesById.set(availableCycle.id, availableCycle);
    });

    return [...cyclesById.values()].sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
  }, [archivedCycles, contextCurrentCycle, cycle]);

  const currentCycleIndex = useMemo(
    () => orderedCycles.findIndex((availableCycle) => availableCycle.id === cycle?.id),
    [cycle?.id, orderedCycles]
  );

  const previousCycle = currentCycleIndex > 0 ? orderedCycles[currentCycleIndex - 1] : null;
  const nextCycle =
    currentCycleIndex >= 0 && currentCycleIndex < orderedCycles.length - 1
      ? orderedCycles[currentCycleIndex + 1]
      : null;

  const navigateToCycle = useCallback(
    (targetCycle, options = {}) => {
      if (!targetCycle?.id) return;
      const isTargetCurrentCycle = contextCurrentCycle?.id && targetCycle.id === contextCurrentCycle.id;
      const path = isTargetCurrentCycle ? '/records' : `/cycle/${targetCycle.id}`;
      navigate(
        path,
        options.selectedDate ? { state: { selectedDate: options.selectedDate } } : undefined
      );
    },
    [contextCurrentCycle?.id, navigate]
  );

  const findCycleForDate = useCallback(
    (date) => {
      if (!date || !orderedCycles.length) return null;
      const day = startOfDay(date);

      return orderedCycles.find((availableCycle) => {
        if (!availableCycle?.id || availableCycle.id === cycle?.id || !availableCycle?.startDate) {
          return false;
        }

        const from = startOfDay(parseISO(availableCycle.startDate));
        if (!isValid(from)) return false;

        let to = null;
        if (availableCycle.endDate) {
          to = startOfDay(parseISO(availableCycle.endDate));
        } else if (availableCycle.id === contextCurrentCycle?.id) {
          const today = startOfDay(new Date());
          const recordDates = (availableCycle.data ?? [])
            .map((record) => (record?.isoDate ? parseISO(record.isoDate) : null))
            .filter((recordDate) => recordDate && isValid(recordDate));
          to = max([from, today, ...recordDates]);
        }

        if (!to || !isValid(to)) return false;

        return !isBefore(day, from) && !isAfter(day, to);
      }) ?? null;
    },
    [contextCurrentCycle?.id, cycle?.id, orderedCycles]
  );
  const isCalendarOpen = true;
  const activeRecordLoadRef = useRef(null);
  const cycleNavigationTimeoutRef = useRef(null);

  useLayoutEffect(() => {
  const nextSelectedIso = resolveInitialSelectedIsoDate({ cycle, routeSelectedIso });

  setSelectedDate((prev) => {
    if (prev === nextSelectedIso) {
      return prev;
    }

    return nextSelectedIso;
  });

  positionedCalendarMonthKeyRef.current = null;
}, [cycle?.id, cycle?.startDate, cycle?.endDate, routeSelectedIso]);

  useEffect(() => {
    setCycleNavigationTransition(null);
    return () => {
      if (cycleNavigationTimeoutRef.current) {
        clearTimeout(cycleNavigationTimeoutRef.current);
        cycleNavigationTimeoutRef.current = null;
      }
    };
  }, [cycle?.id]);

  const navigateToCycleWithTransition = useCallback(
    (targetCycle, direction = 'next', selectedIso = null) => {
      if (!targetCycle?.id) return;

      if (cycleNavigationTimeoutRef.current) {
        clearTimeout(cycleNavigationTimeoutRef.current);
      }

      setCycleNavigationTransition(direction);
      cycleNavigationTimeoutRef.current = setTimeout(() => {
        navigateToCycle(targetCycle, { selectedDate: selectedIso });
      }, 140);
    },
    [navigateToCycle]
  );

  const sortedRecordDates = useMemo(() => {
    if (!cycle?.data?.length) return [];

    return [...cycle.data]
      .filter((record) => record?.isoDate)
      .sort((a, b) => {
        const dateA = parseISO(a.isoDate);
        const dateB = parseISO(b.isoDate);
        return dateB - dateA;
      })
      .map((record) => record.isoDate);
  }, [cycle?.data]);

  const recordDateObjects = useMemo(() => {
    if (!cycle?.data?.length) return [];

    return cycle.data
      .map((record) => {
        if (!record?.isoDate) return null;
        const parsed = parseISO(record.isoDate);
        return isValid(parsed) ? parsed : null;
      })
      .filter(Boolean);
  }, [cycle?.data]);

  const recordDateSet = useMemo(() => new Set(sortedRecordDates), [sortedRecordDates]);

  const peakStatuses = useMemo(() => computePeakStatuses(cycle?.data ?? []), [cycle?.data]);

  const recordDetailsByIso = useMemo(() => {
    const details = new Map();
    if (!cycle?.data?.length) {
      return details;
    }

    cycle.data.forEach((record) => {
      if (!record?.isoDate) return;

      const selectedMeasurement =
        record.measurements?.find((measurement) => measurement?.selected) ||
        (record.temperature_chart || record.temperature_raw
          ? {
              temperature: record.temperature_chart ?? record.temperature_raw,
              temperature_corrected: record.temperature_corrected ?? null,
              time: record.timestamp ? format(parseISO(record.timestamp), 'HH:mm') : null,
              use_corrected: record.use_corrected ?? false,
            }
          : null);

      const usesCorrected = selectedMeasurement?.use_corrected ?? record.use_corrected ?? false;
      const correctedTemp =
        selectedMeasurement?.temperature_corrected ?? record.temperature_corrected ?? null;
      const rawTemp =
        selectedMeasurement?.temperature ?? record.temperature_chart ?? record.temperature_raw ?? null;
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
      } else if (record.timestamp && isValid(parseISO(record.timestamp))) {
        timeValue = format(parseISO(record.timestamp), 'HH:mm');
      }

      const mucusSensation = record.mucusSensation ?? record.mucus_sensation ?? '';
      const mucusAppearance = record.mucusAppearance ?? record.mucus_appearance ?? '';
      const hasMucusSensation = Boolean(mucusSensation);
      const hasMucusAppearance = Boolean(mucusAppearance);
      const hasMucus = hasMucusSensation || hasMucusAppearance;
      const observationsText = record.observations || '';
      const hasObservations = Boolean(observationsText);

      const hasRelations = Boolean(record.had_relations ?? record.hadRelations ?? false);

      const peakStatus = peakStatuses[record.isoDate] || null;
      const isPeakDay = record.peak_marker === 'peak' || peakStatus === 'P';

      const symbolInfo = getSymbolInfo(record.fertility_symbol);

      details.set(record.isoDate, {
        record,
        symbolInfo,
        hasTemperature,
        displayTemp,
        showCorrectedIndicator,
        timeValue,
        hasMucus,
        hasMucusSensation,
        hasMucusAppearance,
        mucusSensation,
        mucusAppearance,
        hasObservations,
        observationsText,
        hasRelations,
        peakStatus,
        isPeakDay,
      });
    });

    return details;
  }, [cycle?.data, peakStatuses]);


  const cycleRange = useMemo(() => {
    if (!cycle?.startDate) return null;
    const start = parseISO(cycle.startDate);
    if (!isValid(start)) return null;

    let end;

    if (cycle?.endDate) {
      end = parseISO(cycle.endDate);
    } else {
      const today = startOfDay(new Date());
      const candidates = [start, today];

      if (recordDateObjects.length) {
        candidates.push(max(recordDateObjects));
      }

      end = max(candidates);
    }

    if (!isValid(end)) {
      return { from: start, to: start };
    }

    return { from: start, to: end };
  }, [cycle?.startDate, cycle?.endDate, recordDateObjects]);

  const calendarMonths = useMemo(() => {
    if (!cycleRange?.from || !cycleRange?.to) {
      return [startOfMonth(new Date())];
    }

    const fromMonth = startOfMonth(cycleRange.from);
    const toMonth = startOfMonth(cycleRange.to);
    const months = [];

    let cursor = fromMonth;

    while (!isAfter(cursor, toMonth)) {
      months.push(cursor);
      cursor = addMonths(cursor, 1);
    }

    return months;
  }, [cycleRange]);

  const calendarModifiers = useMemo(() => {
    const modifiers = {};
    if (cycleRange) {
      modifiers.outsideCycle = (day) =>
        isBefore(day, cycleRange.from) || isAfter(day, cycleRange.to);
      modifiers.insideCycleNoRecord = (day) => {
        if (isBefore(day, cycleRange.from) || isAfter(day, cycleRange.to)) {
          return false;
        }

        const iso = format(day, 'yyyy-MM-dd');
        return !recordDateSet.has(iso);
      };
    }
    if (recordDateObjects.length) {
      modifiers.hasRecord = recordDateObjects;
    }
    return modifiers;
  }, [cycleRange, recordDateObjects, recordDateSet]);

  const calendarClassNames = useMemo(
    () => ({
      months:
        'flex flex-col items-center sm:flex-row sm:items-center sm:justify-center space-y-3 sm:space-x-4 sm:space-y-0',
      month: 'space-y-3',
      table: 'records-calendar-day-grid w-full border-collapse space-y-0.5',
      row: 'flex w-full mt-1.5',
      head_cell: 'text-muted-foreground rounded-md w-11 font-medium text-[0.8rem]',
      cell:
        'relative h-11 w-11 text-center text-sm p-0 focus-within:relative focus-within:z-20',
      day: cn(
        buttonVariants({ variant: 'ghost', size: 'icon' }),
        'relative flex !h-11 !w-11 rounded-3xl flex-col items-center justify-center !p-0 font-medium text-slate-700 aria-selected:opacity-100'
      ),
      day_selected: '',
      day_today: '',
      day_outside: 'opacity-100',
      nav: 'hidden',
    }),
    []
  );

  const calendarScrollContainerRef = useRef(null);
  const positionedCalendarMonthKeyRef = useRef(null);
  const calendarScrollFrameRef = useRef(null);
  const visibleCalendarMonthIndexRef = useRef(0);
  const calendarTargetMonthIndexRef = useRef(0);
  const calendarButtonAnimationFrameRef = useRef(null);

  const calendarLabels = useMemo(
    () => ({
      labelDay: (day) => {
        const iso = format(day, 'yyyy-MM-dd');
        const details = recordDetailsByIso.get(iso);
        const baseLabel = format(day, 'd MMM', { locale: es });

       const peakStatus = details?.peakStatus ?? peakStatuses[iso] ?? null;

        const infoParts = [];
        if (details?.hasTemperature && details?.hasMucus) {
          infoParts.push('temperatura y moco');
        } else if (details?.hasTemperature) {
          infoParts.push('temperatura');
        } else if (details?.hasMucus) {
          infoParts.push('moco');
        }

        if (showRelationsRow && details?.hasRelations) {
          infoParts.push('RS');
        }

        if (peakStatus) {
          const peakLabel = peakStatus === 'P' ? 'pico ✖' : `pico +${peakStatus}`;
          infoParts.push(peakLabel);
        }

        if (!infoParts.length) {
          return baseLabel;
        }

        return `${baseLabel}: ${infoParts.join('; ')}`;
      },
    }),
    [peakStatuses, recordDetailsByIso, showRelationsRow]
  );

  const cycleDays = useMemo(() => {
    if (!cycle?.startDate) return [];

    const startDate = parseISO(cycle.startDate);
    if (!isValid(startDate)) {
      return [];
    }

    const cycleStartDay = startOfDay(startDate);
    const today = startOfDay(new Date());

    let rangeEnd = cycleRange?.to ? startOfDay(cycleRange.to) : today;
    if (isAfter(rangeEnd, today)) {
      rangeEnd = today;
    }
    if (isBefore(rangeEnd, cycleStartDay)) {
      rangeEnd = cycleStartDay;
    }

    const totalDays = differenceInCalendarDays(rangeEnd, cycleStartDay) + 1;
    if (totalDays <= 0) {
      return [];
    }

    const days = [];
    for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
      const currentDate = addDays(cycleStartDay, offset);
      const isoDate = format(currentDate, 'yyyy-MM-dd');
      const cycleDay = differenceInCalendarDays(currentDate, cycleStartDay) + 1;
      const details = recordDetailsByIso.get(isoDate) || null;

      days.push({
        isoDate,
        date: currentDate,
        cycleDay,
        details,
      });
    }

    return days;
  }, [cycle?.startDate, cycleRange, recordDetailsByIso]);

  const cycleDayIsoSet = useMemo(
    () => new Set(cycleDays.map((day) => day.isoDate)),
    [cycleDays]
  );

  const archivedCycleIntervals = useMemo(() => {
  if (!cycle?.id) {
    return [];
  }

  const otherCycles = [...(archivedCycles ?? []), contextCurrentCycle].filter(Boolean);

  return otherCycles
    .filter(
      (availableCycle) =>
        availableCycle?.id &&
        availableCycle.id !== cycle.id &&
        availableCycle?.startDate
    )
    .map((availableCycle) => {
      const fromDate = startOfDay(parseISO(availableCycle.startDate));

      let toDate = null;

      if (availableCycle.endDate) {
        toDate = startOfDay(parseISO(availableCycle.endDate));
      } else if (availableCycle.id === contextCurrentCycle?.id) {
        const today = startOfDay(new Date());
        toDate = isBefore(today, fromDate) ? fromDate : today;
      }

      if (!toDate || !isValid(fromDate) || !isValid(toDate)) {
        return null;
      }

      const isOpenCycle = !availableCycle.endDate;

return {
  cycleId: availableCycle.id,
  from: fromDate,
  to: toDate,
  startIso: availableCycle.startDate,
  endIso: isOpenCycle ? null : availableCycle.endDate,
  isOpenCycle,
};
    })
    .filter(Boolean);
}, [archivedCycles, contextCurrentCycle, cycle?.id]);

  const renderCalendarDay = useCallback(
    ({ date, activeModifiers }) => {
      const iso = format(date, 'yyyy-MM-dd');
      const details = recordDetailsByIso.get(iso);
      const inCurrentShownCycle = cycleDayIsoSet.has(iso);
      const archivedInterval =
        !inCurrentShownCycle &&
        archivedCycleIntervals.find(
          (interval) => !isBefore(date, interval.from) && !isAfter(date, interval.to)
        );
      const showArchivedCycleRange = Boolean(archivedInterval);
      const showLeftBorder = showArchivedCycleRange && iso === archivedInterval.startIso;
      const showRightBorder =
      showArchivedCycleRange &&
      !archivedInterval.isOpenCycle &&
      iso === archivedInterval.endIso;

      const hasTemperature = details?.hasTemperature ?? false;
      const hasMucus = details?.hasMucus ?? false;
      const hasRelations = details?.hasRelations ?? false;
      const peakStatus = details?.peakStatus ?? peakStatuses[iso] ?? null;
      const symbolInfo = details?.symbolInfo;
      const symbolValue = symbolInfo?.value;
      const isWhiteSymbol = symbolValue === 'white';
      const isSelected = activeModifiers.selected;
      const isToday = activeModifiers.today;
      {/* Punto de temperatura */}
      const temperatureDotClass = cn(
        'h-[0.5rem] w-[0.5rem] rounded-full transition-shadow',
        hasTemperature ? 'bg-amber-500' : 'bg-transparent',
        hasTemperature && isSelected
          ? 'shadow-[0_0_0_0.75px_rgba(255,255,255,0.95)]'
          : ''
      );
      {/* Punto del moco */}
      const mucusDotClass = cn(
        'h-[0.5rem] w-[0.5rem] rounded-full transition-shadow',
        hasMucus ? 'bg-teal-500' : 'bg-transparent',
        hasMucus && isSelected
          ? 'shadow-[0_0_0_0.75px_rgba(255,255,255,0.95)]'
          : ''
      );
      {/* Tamaño número */}
      const shouldShowSymbolBackground = Boolean(symbolValue && symbolValue !== 'none');
      const numberClass = cn(
        'relative z-10 text-[1.15rem] leading-none',
        activeModifiers.outsideCycle
          ? 'text-slate-300'
          : isSelected
          ? shouldShowSymbolBackground
            ? isWhiteSymbol
              ? 'text-fertiliapp-fuerte'
              : 'text-white'
            : 'text-slate-700 font-semibold'
          : isToday
          ? 'text-subtitulo font-semibold'
          : activeModifiers.outside
          ? inCurrentShownCycle
            ? 'text-slate-600'
            : 'text-slate-700'
          : 'text-slate-700'
      );

      const peakBadgeContent =
        peakStatus === 'P' ? '✖' : peakStatus ? `+${peakStatus}` : null;

      const symbolBackgroundClass = shouldShowSymbolBackground
        ? cn(
            'pointer-events-none absolute inset-0 rounded-full transition-opacity',
            symbolInfo?.color ?? '',
            symbolInfo?.pattern === 'spotting-pattern' ? 'calendar-spotting-dot' : '',
            symbolValue === 'white' ? '!bg-white ring-1 ring-rose-400/90 shadow-sm' : '',
 symbolValue === 'white'
  ? (isSelected ? 'opacity-90' : 'opacity-100')
  : symbolValue === 'spot'
    ? 'opacity-50'
    : (isSelected ? 'opacity-70' : 'opacity-35')
          )
        : null;

      return (
  <div className="relative flex h-full w-full flex-col items-center justify-center">
    {showArchivedCycleRange && (
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-[2px] border-slate-300/70 border-t border-b',
          showLeftBorder ? 'border-l rounded-l-2xl' : '',
          showRightBorder ? 'border-r rounded-r-2xl' : ''
        )}
      />
    )}
    {/* Número centrado con posible fondo de símbolo */}
    <span className="relative inline-flex h-8 w-8 items-center justify-center leading-none -mt-[1px]">
      {isToday && !isSelected && !(activeModifiers.outside || activeModifiers.outsideCycle) && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[4px] rounded-full border border-dashed border-slate-500/80"
    />
  )}
      {isSelected && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -inset-[2px] rounded-full bg-slate-100 border-2 border-slate-500"
    />
  )}
      {symbolBackgroundClass && <span className={symbolBackgroundClass} aria-hidden="true" />}
      <span className={numberClass}>{format(date, 'd')}</span>
      {showRelationsRow && hasRelations && (
        <Heart
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[0.2px] -right-[0.2px] h-2 w-2 text-rose-500 fill-current"
        />
      )}
    </span>


    {/* Dots inferiores: temperatura y moco (con halo solo si está seleccionado) */}
    <div className="mt-[0.2rem] flex h-[0.3rem] items-center justify-center gap-[0.18rem]" aria-hidden="true">
      <span className={temperatureDotClass} />
      <span className={mucusDotClass} />
    </div>

    {/* Badge pico (✖/+1..+3) en esquina superior derecha */}
    {peakBadgeContent && (
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute -top-[1px] right-[0.5px] rounded-sm px-[2px] text-[0.75rem] font-semibold leading-none text-fertiliapp-fuerte shadow-[0_0_0_1px_rgba(255,255,255,0.9)]',
          isSelected ? 'bg-rose-100/90 text-fertiliapp-fuerte' : 'bg-white/90'
        )}
      >
        {peakBadgeContent}
      </span>
    )}
  </div>
);

    },
    [archivedCycleIntervals, cycleDayIsoSet, peakStatuses, recordDetailsByIso, showRelationsRow]
  );

  const cycleDayMap = useMemo(() => {
    const map = new Map();
    cycleDays.forEach((day) => {
      map.set(day.isoDate, day);
    });
    return map;
  }, [cycleDays]);

  const selectedDayData = selectedDate ? cycleDayMap.get(selectedDate) || null : null;
  const selectedDayDetails = selectedDayData?.details ?? null;
  const selectedRecord = selectedDayDetails?.record;
  const hasSelectedRecord = Boolean(selectedRecord?.id && !String(selectedRecord.id).startsWith('placeholder-'));
  useBleDayDetailNavigation({ enabled: ble.enabled && !ble.preview, requestKey: location.key,
    requested: location.state?.scrollToDayDetail, isoDate: routeSelectedIso, selectedDate,
    ready: !isLoading && !isDetailLoading && Boolean(selectedDayDetails), select: setSelectedDate });
  const selectedPeakStatus = selectedDayDetails?.peakStatus ?? (selectedDate ? peakStatuses[selectedDate] ?? null : null);
  const selectedIsPeakDay = selectedDayDetails?.isPeakDay ?? selectedPeakStatus === 'P';
  const currentPeakIsoDate = useMemo(() => {
    const peakRecord = cycle?.data?.find((record) => record?.peak_marker === 'peak');
    return peakRecord?.isoDate || null;
  }, [cycle?.data]);



  const defaultSelectedIso = useMemo(() => {
    if (!cycleRange) return null;

    const cycleEndIso = cycleRange?.to
      ? format(startOfDay(cycleRange.to), 'yyyy-MM-dd')
      : null;
    const cycleStartIso = cycleRange?.from
      ? format(startOfDay(cycleRange.from), 'yyyy-MM-dd')
      : null;

    if (routeSelectedIso && cycleDayIsoSet.has(routeSelectedIso)) {
      return routeSelectedIso;
    }

    // Ciclo actual (sin endDate): por defecto, hoy (si cae dentro del ciclo mostrado)
    if (!cycle?.endDate) {
      const todayIso = format(startOfDay(new Date()), 'yyyy-MM-dd');
      if (cycleDayIsoSet.has(todayIso)) return todayIso;
    }

    // Si no, prioriza fin de ciclo; si no existe, inicio; si no, último día con registro
   if (cycleEndIso && cycleDayIsoSet.has(cycleEndIso)) return cycleEndIso;
    if (cycleStartIso && cycleDayIsoSet.has(cycleStartIso)) return cycleStartIso;
    return sortedRecordDates[0] ?? null;
  }, [cycle?.endDate, cycleRange, cycleDayIsoSet, routeSelectedIso, sortedRecordDates]);

  useEffect(() => {
    if (selectedDate && cycleDayIsoSet.has(selectedDate)) {
      return;
    }

    if (!defaultSelectedIso) {
      if (selectedDate !== null) {
        setSelectedDate(null);
      }
      return;
    }

    if (selectedDate !== defaultSelectedIso) {
      setSelectedDate(defaultSelectedIso);

    }
}, [selectedDate, cycleDayIsoSet, defaultSelectedIso]);

  const handleCalendarSelect = useCallback(
  (day) => {
    if (!day) return;

    const selectedDay = startOfDay(day);
    const today = startOfDay(new Date());

    if (isAfter(selectedDay, today)) {
      return;
    }

    const iso = format(selectedDay, 'yyyy-MM-dd');

    if (cycleRange) {
      if (isBefore(selectedDay, cycleRange.from) || isAfter(selectedDay, cycleRange.to)) {
        const targetCycle = findCycleForDate(selectedDay);
        if (targetCycle) {
          const targetIndex = orderedCycles.findIndex((availableCycle) => availableCycle.id === targetCycle.id);
          const direction =
            currentCycleIndex >= 0 && targetIndex >= 0 && targetIndex < currentCycleIndex
              ? 'previous'
              : 'next';
          navigateToCycleWithTransition(targetCycle, direction, iso);
        }
        return;
      }
    }

    setSelectedDate(iso);
  },
  [currentCycleIndex, cycleRange, findCycleForDate, navigateToCycleWithTransition, orderedCycles]
);

  useLayoutEffect(() => {
  if (!isCalendarOpen || recordsViewMode !== 'monthly') {
    positionedCalendarMonthKeyRef.current = null;
    return;
  }

  if (!selectedDate) {
    return;
  }

  const parsed = parseISO(selectedDate);
  if (!isValid(parsed)) {
    return;
  }

  const monthKey = format(startOfMonth(parsed), 'yyyy-MM');
  const positionedKey = `${cycle?.id ?? 'cycle'}:${monthKey}`;

  if (positionedCalendarMonthKeyRef.current === positionedKey) {
    return;
  }

  const targetIndex = calendarMonths.findIndex(
    (calendarMonth) => format(calendarMonth, 'yyyy-MM') === monthKey
  );

  if (targetIndex < 0) {
    return;
  }

  const container = calendarScrollContainerRef.current;

  if (!container) {
    return;
  }

  if (calendarButtonAnimationFrameRef.current) {
  cancelAnimationFrame(calendarButtonAnimationFrameRef.current);
  calendarButtonAnimationFrameRef.current = null;
}

container.style.scrollSnapType = '';
container.scrollLeft = targetIndex * container.clientWidth;

visibleCalendarMonthIndexRef.current = targetIndex;
calendarTargetMonthIndexRef.current = targetIndex;
setVisibleCalendarMonthIndex(targetIndex);
positionedCalendarMonthKeyRef.current = positionedKey;
}, [calendarMonths, cycle?.id, isCalendarOpen, selectedDate, recordsViewMode]);

  const scrollToCalendarMonthIndex = useCallback(
  (nextIndex) => {
    const container = calendarScrollContainerRef.current;
    if (!container || !calendarMonths.length) return;

    const clampedIndex = Math.max(0, Math.min(calendarMonths.length - 1, nextIndex));
    const targetLeft = getCalendarMonthScrollLeft(container, clampedIndex);
const startLeft = container.scrollLeft;
const distance = targetLeft - startLeft;

    calendarTargetMonthIndexRef.current = clampedIndex;
    visibleCalendarMonthIndexRef.current = clampedIndex;
    setVisibleCalendarMonthIndex(clampedIndex);

    if (calendarButtonAnimationFrameRef.current) {
      cancelAnimationFrame(calendarButtonAnimationFrameRef.current);
      calendarButtonAnimationFrameRef.current = null;
    }

    // Importante: durante la animación de botones quitamos el snap.
    // Si no, el navegador intenta encajar el mes a la vez que nosotros animamos.
    container.style.scrollSnapType = 'none';

    if (Math.abs(distance) < 1) {
  container.scrollLeft = targetLeft;
  return;
}

    const startTime = performance.now();

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(1, elapsed / CALENDAR_BUTTON_SCROLL_DURATION_MS);
      const easedProgress = easeOutCubic(progress);

      container.scrollLeft = startLeft + distance * easedProgress;

      if (progress < 1) {
        calendarButtonAnimationFrameRef.current = requestAnimationFrame(animate);
        return;
      }

    container.scrollLeft = targetLeft;

visibleCalendarMonthIndexRef.current = clampedIndex;
calendarTargetMonthIndexRef.current = clampedIndex;
setVisibleCalendarMonthIndex(clampedIndex);
calendarButtonAnimationFrameRef.current = null;
    };

    calendarButtonAnimationFrameRef.current = requestAnimationFrame(animate);
  },
  [calendarMonths.length]
);

const handleCalendarManualInteractionStart = useCallback(() => {
  const container = calendarScrollContainerRef.current;

  if (calendarButtonAnimationFrameRef.current) {
    cancelAnimationFrame(calendarButtonAnimationFrameRef.current);
    calendarButtonAnimationFrameRef.current = null;
  }

  if (container) {
    container.style.scrollSnapType = '';
  }

  if (!container || !calendarMonths.length) return;

  const width = container.clientWidth || 1;
  const nextIndex = Math.max(
    0,
    Math.min(calendarMonths.length - 1, Math.round(container.scrollLeft / width))
  );

  visibleCalendarMonthIndexRef.current = nextIndex;
  calendarTargetMonthIndexRef.current = nextIndex;
  setVisibleCalendarMonthIndex(nextIndex);
}, [calendarMonths.length]);

const handlePreviousCalendarMonth = useCallback(() => {
  scrollToCalendarMonthIndex(calendarTargetMonthIndexRef.current - 1);
}, [scrollToCalendarMonthIndex]);

const handleNextCalendarMonth = useCallback(() => {
  scrollToCalendarMonthIndex(calendarTargetMonthIndexRef.current + 1);
}, [scrollToCalendarMonthIndex]);

  const handleCalendarMonthScroll = useCallback(() => {
    const container = calendarScrollContainerRef.current;
    if (!container) return;

    if (calendarScrollFrameRef.current) {
      cancelAnimationFrame(calendarScrollFrameRef.current);
    }

    calendarScrollFrameRef.current = requestAnimationFrame(() => {
      const width = container.clientWidth || 1;
      const nextIndex = Math.max(
        0,
        Math.min(calendarMonths.length - 1, Math.round(container.scrollLeft / width))
      );
      if (!calendarButtonAnimationFrameRef.current) {
      visibleCalendarMonthIndexRef.current = nextIndex;
      calendarTargetMonthIndexRef.current = nextIndex;
      setVisibleCalendarMonthIndex(nextIndex);
    }

    calendarScrollFrameRef.current = null;
    });
  }, [calendarMonths.length]);

  useEffect(() => {
  return () => {
    if (calendarScrollFrameRef.current) {
      cancelAnimationFrame(calendarScrollFrameRef.current);
      calendarScrollFrameRef.current = null;
    }

    if (calendarButtonAnimationFrameRef.current) {
      cancelAnimationFrame(calendarButtonAnimationFrameRef.current);
      calendarButtonAnimationFrameRef.current = null;
    }

    if (calendarScrollContainerRef.current) {
      calendarScrollContainerRef.current.style.scrollSnapType = '';
    }
  };
}, []);

  useEffect(() => {
    setVisibleCalendarMonthIndex((prev) =>
      Math.max(0, Math.min(calendarMonths.length - 1, prev))
    );
  }, [calendarMonths.length]);
  
  useEffect(() => {
  visibleCalendarMonthIndexRef.current = visibleCalendarMonthIndex;

  if (!calendarButtonAnimationFrameRef.current) {
    calendarTargetMonthIndexRef.current = visibleCalendarMonthIndex;
  }
}, [visibleCalendarMonthIndex]);

  const openStartDateEditor = useCallback(() => {
    setStartDateError('');
    setShowStartDateEditor(true);
  }, []);

  const closeStartDateEditor = useCallback(() => {
    setShowStartDateEditor(false);
    setStartDateError('');
  }, []);

  const toggleStartDateEditor = useCallback(() => {
    if (showStartDateEditor) {
      closeStartDateEditor();
      return;
    }
    openStartDateEditor();
  }, [closeStartDateEditor, openStartDateEditor, showStartDateEditor]);

  const handleOpenCycleOptions = useCallback(() => {
    setShowCycleOptionsSheet(true);
  }, []);

  const handleEditStartDateFromCycleOptions = useCallback(() => {
    setShowCycleOptionsSheet(false);
    window.setTimeout(() => {
      openStartDateEditor();
    }, CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS);
  }, [openStartDateEditor]);

  const handleUndoCycleFromOptions = useCallback(() => {
    setShowCycleOptionsSheet(false);
    window.setTimeout(() => {
      setShowUndoCycleDialog(true);
    }, CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS);
  }, []);

  const handleDeleteCycleFromOptions = useCallback(() => {
    if (!onRequestDeleteCycle) return;
    setShowCycleOptionsSheet(false);
    window.setTimeout(() => {
      onRequestDeleteCycle();
    }, CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS);
  }, [onRequestDeleteCycle]);

  const handlePostpartumChange = useCallback(
    async (checked) => {
      if (!cycle?.id || typeof contextUpdateCyclePostpartumMode !== 'function' || isUpdatingPostpartum) {
        return;
      }

      setIsUpdatingPostpartum(true);
      try {
        await contextUpdateCyclePostpartumMode(cycle.id, checked === true);
        await refreshData?.({ silent: true });
        toast({
          title: checked === true ? 'Modo postparto activado' : 'Modo postparto desactivado',
        });
      } catch (error) {
        console.error('Failed to persist postpartum mode from records page', error);
        toast({
          title: 'No se pudo actualizar el modo postparto',
          description: 'Inténtalo de nuevo.',
          variant: 'destructive',
        });
      } finally {
        setIsUpdatingPostpartum(false);
      }
    },
    [contextUpdateCyclePostpartumMode, cycle?.id, isUpdatingPostpartum, refreshData, toast]
  );


  const handleConfirmUndoCycle = useCallback(async () => {
    if (!contextCurrentCycle?.id) return;
    setIsUndoingCycle(true);
    try {
      await contextUndoCurrentCycle(contextCurrentCycle.id);
      setShowUndoCycleDialog(false);
      closeStartDateEditor();
    } catch (error) {
      console.error('Failed to undo cycle', error);
    } finally {
      setIsUndoingCycle(false);
    }
  }, [closeStartDateEditor, contextCurrentCycle?.id, contextUndoCurrentCycle]);

  const handleSaveStartDate = useCallback(async ({ startDate, endDate } = {}) => {
    const nextStartDate = startDate ?? cycle?.startDate ?? '';
    const nextEndDate = includeEndDate ? (endDate ?? cycle?.endDate ?? '') : undefined;

    if (!nextStartDate) {
      setStartDateError('La fecha de inicio es obligatoria');
      return;
    }

    if (includeEndDate && nextEndDate && nextEndDate < nextStartDate) {
      setStartDateError('La fecha de fin no puede ser anterior al inicio');
      return;
    }

    if (!cycle?.id) {
      return;
    }

    setStartDateError('');
    setIsUpdatingStartDate(true);

    try {
      await updateCycleDates(
        cycle.id,
        nextStartDate,
        includeEndDate ? nextEndDate || undefined : undefined
      );
      await refreshData?.({ silent: true });
      closeStartDateEditor();
    } catch (error) {
      const publicError = getPublicError ? getPublicError(error) : null;
      console.error('Error updating start date from records page:', error);
      setStartDateError(publicError?.message || 'No se pudieron actualizar las fechas');
      toast({
        title: publicError?.title || 'Error',
        description: publicError?.message || 'No se pudieron actualizar las fechas.',
        variant: 'destructive',
        action: publicError?.action?.label === 'Revisar' ? (
          <ToastAction altText="Revisar" onClick={() => openDataRepairDialog?.(cycle?.id)}>
            Revisar
          </ToastAction>
        ) : undefined,
      });
    } finally {
      setIsUpdatingStartDate(false);
    }
  }, [
    includeEndDate,
    cycle?.id,
    cycle?.startDate,
    cycle?.endDate,
    updateCycleDates,
    refreshData,
    toast,
    closeStartDateEditor,
    getPublicError,
    openDataRepairDialog,
  ]);

  const handleCloseForm = useCallback(() => {
    setShowForm(false);
    setEditingRecord(null);
    setDefaultFormIsoDate(null);
    setFocusedField(null);
    setInitialSectionKey(null);
    setIsDetailLoading(false);
    activeRecordLoadRef.current = null;
  }, []);

  // One request per selected record and form session. Context refreshes must
  // neither restart the request nor replace the user's draft.
  const handleDateSelect = useCallback(async (record) => {
    const key = JSON.stringify([cycle?.id, record?.id ?? record?.isoDate ?? null]);
    if (activeRecordLoadRef.current?.key === key) return;
    const request = { key };
    activeRecordLoadRef.current = request;
    setEditingRecord(record);
    setIsDetailLoading(true);
    try {
      const measurements = await loadFormMeasurements(record, cycle?.id, getMeasurementsForEntry);
      if (activeRecordLoadRef.current !== request) return;
      setEditingRecord(record ? { ...record, measurements, measurementsLoaded: true, measurementsComplete: true } : null);
    } catch {
      if (activeRecordLoadRef.current !== request) return;
      handleCloseForm();
      toast({ title: 'No se pudieron cargar las temperaturas', description: 'Revisa la conexión y vuelve a pulsar Editar para intentarlo de nuevo.', variant: 'destructive' });
    } finally {
      if (activeRecordLoadRef.current === request) setIsDetailLoading(false);
    }
  }, [cycle?.id, getMeasurementsForEntry, handleCloseForm, toast]);

  const openRecordForm = useCallback(
    (record, fieldName = null, sectionKey = null) => {
      if (!record) return;
      activeRecordLoadRef.current = null;
      setDefaultFormIsoDate(record.isoDate ?? null);
      setFocusedField(fieldName);
      setInitialSectionKey(sectionKey ?? null);
      if (record.isoDate) setSelectedDate(record.isoDate);
      void handleDateSelect(record);
      setShowForm(true);
    },
    [handleDateSelect]
  );

  const handleEdit = useCallback(
    (record, sectionKey = null, fieldName = null) => openRecordForm(record, fieldName, sectionKey),
    [openRecordForm]
  );

  const handleDeleteRequest = (recordId) => {
    const record = cycle?.data?.find((r) => r.id === recordId);
    setRecordToDelete(record || null);
  };

  const handleAddRecordForDay = useCallback((isoDate, sectionKey = null, fieldName = null) => {
    if (!isoDate) {
      return;
    }

    activeRecordLoadRef.current = null;
    setSelectedDate(isoDate);
    setEditingRecord(null);
    setDefaultFormIsoDate(isoDate);
    setFocusedField(fieldName);
    setInitialSectionKey(sectionKey);
    setShowForm(true);
  }, []);

  const handleOpenAddRecord = useCallback(() => {
    const fallbackIso = cycleDays.length ? cycleDays[0].isoDate : cycle?.startDate || null;
    const targetIso = selectedDate || fallbackIso || null;
    const record = cycleDayMap.get(targetIso)?.details?.record;
    if (record?.id && !String(record.id).startsWith('placeholder-')) {
      handleEdit(record);
      return;
    }

    activeRecordLoadRef.current = null;
    setEditingRecord(null);
    setDefaultFormIsoDate(targetIso);
    setFocusedField(null);
    setInitialSectionKey(null);

    if (targetIso) {
      setSelectedDate(targetIso);
    }

    setShowForm(true);
  }, [cycleDays, cycle?.startDate, selectedDate, cycleDayMap, handleEdit]);

  const handleOpenNewCycleDialog = useCallback((initialIsoDate = null) => {
    setNewCyclePrefillDate(initialIsoDate || selectedDate || null);
    setShowNewCycleDialog(true);
  }, [selectedDate]);

  const buildRecordPayloadForDate = useCallback(
    (isoDate, overrides = {}) => {
      const existingRecord = cycle?.data?.find((record) => record.isoDate === isoDate) || null;

      return {
        isoDate,
        ...measurementPayloadForRecord(existingRecord),
        mucusSensation: existingRecord?.mucusSensation ?? existingRecord?.mucus_sensation ?? '',
        mucusAppearance: existingRecord?.mucusAppearance ?? existingRecord?.mucus_appearance ?? '',
        fertility_symbol: existingRecord?.fertility_symbol ?? existingRecord?.fertilitySymbol ?? 'none',
        observations: existingRecord?.observations ?? '',
        peak_marker: existingRecord?.peak_marker ?? null,
        ignored: existingRecord?.ignored ?? false,
        had_relations: existingRecord?.had_relations ?? existingRecord?.hadRelations ?? false,
        ...overrides,
      };
    },
    [cycle?.data]
  );
  const loadDayMeasurements = useCallback(
    (record, options) => loadRecordMeasurements(record, cycle?.id, getMeasurementsForEntry, options),
    [cycle?.id, getMeasurementsForEntry]
  );
  const saveFormMeasurements = useCallback(async (isoDate, measurements, operation) => {
    const record = cycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const payload = buildRecordPayloadForDate(isoDate, { measurements, measurementsComplete: true, ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}) });
    await addOrUpdateDataPoint(payload, record, cycle?.id);
  }, [cycle?.data, cycle?.id, buildRecordPayloadForDate, addOrUpdateDataPoint]);
  const saveDayMeasurements = useCallback(async (record, measurements, operation) => {
    const isoDate = record?.isoDate || operation?.isoDate;
    const existing = cycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const payload = buildRecordPayloadForDate(isoDate, { measurements, measurementsComplete: true, ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}) });
    await addOrUpdateDataPoint(payload, existing, cycle?.id);
  }, [buildRecordPayloadForDate, addOrUpdateDataPoint, cycle?.id, cycle?.data]);
  const saveDayQuickEdit = useCallback(async (isoDate, values) => {
    const record = cycle?.data?.find((item) => item.isoDate === isoDate) || null;
    await addOrUpdateDataPoint(buildRecordPayloadForDate(isoDate, { ...values, measurementsComplete: false }), record, cycle?.id);
  }, [buildRecordPayloadForDate, addOrUpdateDataPoint, cycle?.id, cycle?.data]);

  const handleSave = async (data, { keepFormOpen = false, submitAction = null } = {}) => {
  setIsProcessing(true);

  const toastMessage =
    submitAction === 'relations'
      ? getRelationsToastMessage(Boolean(data?.had_relations ?? data?.hadRelations))
      : getRecordUpdateToastMessage(editingRecord, data);
    toast({
  title: toastMessage,
  duration: submitAction === 'relations' ? 1400 : 2000,
});
    try {
      await addOrUpdateDataPoint(data, editingRecord);
      toast({
        title: toastMessage,
        duration: 2000,
      });
      if (!keepFormOpen) {
        setShowForm(false);
        setEditingRecord(null);
        setDefaultFormIsoDate(null);
        setFocusedField(null);
        setInitialSectionKey(null);
      }
    } catch (error) {
      const publicError = getPublicError ? getPublicError(error) : null;
      const canReview = ['duplicate-iso-date', 'entry-out-of-range'].includes(publicError?.code);
      toast({
        title: publicError?.title || 'Error',
        description: publicError?.message || 'No se pudo guardar el registro',
        variant: 'destructive',
        action: canReview ? (
          <ToastAction altText="Revisar" onClick={() => openDataRepairDialog?.(cycle?.id)}>
            Revisar
          </ToastAction>
        ) : undefined,
      });
    } finally {
      setIsProcessing(false);
      if (keepFormOpen) {
        setDefaultFormIsoDate(data?.isoDate ?? null);
      }
    }
  };


   const handleToggleRelations = useCallback(
    async (isoDate) => {
      if (!isoDate) {
        return;
      }

      const existingRecord = cycle?.data?.find((record) => record.isoDate === isoDate) || null;
      const hasRelations = Boolean(existingRecord?.had_relations ?? existingRecord?.hadRelations ?? false);
      const payload = buildRecordPayloadForDate(isoDate, {
        had_relations: !hasRelations,
        hadRelations: !hasRelations,
      });

      setIsProcessing(true);
      try {
        if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
        await addOrUpdateDataPoint(payload, existingRecord);
        toast({
          title: getRelationsToastMessage(!hasRelations),
          duration: 1400,
        });
      } catch (error) {
        toast({ title: 'Error', description: 'No se pudo actualizar RS', variant: 'destructive' });
      } finally {
        setIsProcessing(false);
      }
    },
    [addOrUpdateDataPoint, buildRecordPayloadForDate, cycle?.data, toast, loadDayMeasurements]
  );

  const handleTogglePeak = useCallback(
    async ({ isoDate, peakMode }) => {
      if (!isoDate) {
        return;
      }

      const existingRecord = cycle?.data?.find((record) => record.isoDate === isoDate) || null;
      const payload = buildRecordPayloadForDate(isoDate, {
        peak_marker: peakMode === 'remove' ? null : 'peak',
      });

      setIsProcessing(true);
      try {
        if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
        await addOrUpdateDataPoint(payload, existingRecord);
        toast({
          title: getPeakDayToastMessage(peakMode),
          duration: 1400,
        });
      } catch (error) {
        toast({
          title: 'Error',
          description: 'No se pudo actualizar el día pico',
          variant: 'destructive',
        });
        throw error;
      } finally {
        setIsProcessing(false);
      }
    },
    [addOrUpdateDataPoint, buildRecordPayloadForDate, cycle?.data, toast, loadDayMeasurements]
  );

  const confirmDelete = async () => {
    if (!recordToDelete) return;
    setIsProcessing(true);
    try {
      const deletedIso = recordToDelete.isoDate;
      await deleteRecord(recordToDelete.id);
      setRecordToDelete(null);
      setDefaultFormIsoDate(null);
      if (deletedIso && selectedDate === deletedIso) {
        setSelectedDate(deletedIso);
      }
    } catch {
      toast({ title: 'Error', description: 'No se pudo eliminar el registro', variant: 'destructive' });
    } finally {
      setIsProcessing(false);
    }
  };


  if (isLoading && !cycle?.id) {
    return (
      <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-[#fff7f9]">
        <p className="text-center text-titulo text-lg">Cargando...</p>
      </div>
    );
  }

  if (!cycle?.id) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center bg-[#fff7f9] px-4 py-4">
        <div className="w-full space-y-4 rounded-3xl border border-rose-100/70 bg-white p-4 text-center shadow-sm">
          <p className="text-[15px] font-semibold text-slate-800">No hay ciclo activo.</p>
          <button
            onClick={() => handleOpenNewCycleDialog()}
            className="h-11 w-full rounded-full bg-fertiliapp-fuerte px-4 text-sm font-semibold text-white shadow-sm transition hover:brightness-95"
          >
            Iniciar ciclo
          </button>
        </div>
        <NewCycleDialog
          isOpen={showNewCycleDialog}
          onClose={() => {
            setShowNewCycleDialog(false);
            setNewCyclePrefillDate(null);
          }}
          onPreview={(selectedStartDate) => previewStartNewCycle?.(selectedStartDate, cycle?.id)}
          onConfirm={async (selectedStartDate) => {
            await startNewCycle(selectedStartDate);
            setShowNewCycleDialog(false);
            setNewCyclePrefillDate(null);
            setInitialSectionKey(null);
            setShowForm(true);
          }}
          currentCycleRecords={cycle?.data ?? []}
          initialStartDate={newCyclePrefillDate}
        />
      </div>
    );
  }

  return (
    <div className="relative flex flex-col bg-[#fff7f9]">
    {isUpdatingStartDate && (
  <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black/25 backdrop-blur-sm">
    <div className="rounded-3xl border border-fertiliapp-suave bg-white/90 px-5 py-4 shadow-lg">
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-fertiliapp-fuerte" />
        <div className="min-w-0">
          <div className="font-semibold text-titulo">Aplicando cambios…</div>
          <div className="text-sm">Puede tardar unos segundos.</div>
        </div>
      </div>
    </div>
  </div>
)}  
    <AnimatePresence>
      {cycleNavigationTransition && (
        <motion.div
          key="cycle-navigation-transition"
          className="pointer-events-none fixed inset-0 z-[998] flex items-center justify-center bg-fertiliapp-fuerte/10 backdrop-blur-[1px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
        >
          <motion.div
            className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-fertiliapp-fuerte shadow-lg"
            initial={{
              opacity: 0,
              x: cycleNavigationTransition === 'previous' ? 18 : -18,
              scale: 0.94,
            }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{
              opacity: 0,
              x: cycleNavigationTransition === 'previous' ? -18 : 18,
              scale: 0.98,
            }}
            transition={{ duration: 0.16 }}
          >
            {cycleNavigationTransition === 'previous' ? (
              <ChevronLeft className="h-6 w-6" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-6 w-6" aria-hidden="true" />
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
      <div className="relative z-10 mx-auto grid w-full max-w-2xl grid-cols-1 gap-2 px-4 pt-2 pb-24">
        <DataIssuesBanner issues={cycle?.issues} onReview={() => openDataRepairDialog?.(cycle?.id)} />
        <div
  data-records-surface={recordsViewMode}
  className={cn(
    'min-w-0 rounded-2xl',
    recordsViewMode === 'monthly' &&
      'bg-white shadow-[0_0_0_1px_#FFFFFFB3,0_0_0_2px_#E5D3DB,0_10px_30px_rgba(142,89,120,0.09),0_2px_10px_rgba(142,89,120,0.05)]'
  )}
>
        <div className="relative z-30">
  <div className="w-full">
    <RecordsHeader
      title={resolvedHeaderTitle}
      meta={resolvedHeaderMeta}
      isCurrentCycle={isCurrentCycle}
      hasSelectedRecord={hasSelectedRecord}
      recordsViewMode={recordsViewMode}
      onViewChange={setRecordsViewMode}
      onEditDates={toggleStartDateEditor}
      onOpenCycleOptions={handleOpenCycleOptions}
      isCycleOptionsOpen={showCycleOptionsSheet}
      onAddRecord={handleOpenAddRecord}
      isProcessing={isProcessing}
      isUpdatingDates={isUpdatingStartDate}
      isDateEditorOpen={showStartDateEditor}
      previousCycle={previousCycle}
      nextCycle={nextCycle}
      onNavigateCycle={navigateToCycle}
      postpartumMode={cycle?.postpartumMode}
    />
  </div>
</div>



        <div className={cn('relative mx-auto w-full max-w-lg overflow-visible', recordsViewMode !== 'monthly' && 'hidden')}>
          <div className="space-y-1.5 relative z-10">


            <AnimatePresence initial={false}>
              {isCalendarOpen && recordsViewMode === 'monthly' && (
                <motion.div
                  key="records-calendar"
                  id="records-calendar"
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3 }}
                  className="flex justify-center"
                >
                  <div className="relative mx-auto w-full max-w-sm">
                    <div
                      ref={calendarScrollContainerRef}
                      onScroll={handleCalendarMonthScroll}
                      onPointerDown={handleCalendarManualInteractionStart}
                      className="flex w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain bg-white [scrollbar-width:none] [touch-action:pan-x] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden"
                    >
                      {calendarMonths.map((calendarMonth) => (
                        <div
                          key={format(calendarMonth, 'yyyy-MM')}
                          data-calendar-month={format(calendarMonth, 'yyyy-MM')}
                          className="w-full flex-none snap-start snap-always"
                        >
                          <Calendar
                            mode="single"
                            locale={es}
                            month={calendarMonth}
                            disableNavigation
                            disabled={(day) => isAfter(startOfDay(day), startOfDay(new Date()))}
                            selected={selectedDate && isValid(parseISO(selectedDate)) ? parseISO(selectedDate) : undefined}
                            onSelect={handleCalendarSelect}
                            onDayClick={handleCalendarSelect}
                            modifiers={calendarModifiers}
                            labels={calendarLabels}
                            components={{ DayContent: renderCalendarDay }}
                            className="w-full !p-2.5 [&_button]:text-slate-900 [&_button:hover]:!bg-transparent [&_button[aria-selected=true]]:bg-transparent"
                            classNames={calendarClassNames}
                            modifiersClassNames={{
                              hasRecord: 'text-slate-900 hover:text-slate-900 hover:bg-rose-50',
                              outsideCycle: 'text-slate-300 hover:text-slate-300 hover:bg-transparent',
                              insideCycleNoRecord:
                                'text-slate-900 hover:text-slate-900 hover:bg-rose-50',
                            }}
                          />
                        </div>
                      ))}
                    </div>
                    {calendarMonths.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={handlePreviousCalendarMonth}
                          disabled={visibleCalendarMonthIndex <= 0}
                          aria-label="Mes anterior"
                          className="absolute left-4 top-3 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-rose-100 bg-white text-fertiliapp-fuerte shadow-sm transition hover:bg-rose-50 disabled:pointer-events-none disabled:opacity-30"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextCalendarMonth}
                          disabled={visibleCalendarMonthIndex >= calendarMonths.length - 1}
                          aria-label="Mes siguiente"
                          className="absolute right-4 top-3 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-rose-100 bg-white text-fertiliapp-fuerte shadow-sm transition hover:bg-rose-50 disabled:pointer-events-none disabled:opacity-30"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>       
          </div>
        </div>


        {/* Records List */}
        <div className="w-full min-w-0">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="relative"
          >
         
          {cycleDays.length === 0 ? (
            <motion.div
              className="py-12 text-center"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="mx-auto max-w-md rounded-3xl border border-rose-100/70 bg-white p-8 shadow-sm">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-fertiliapp-fuerte">
                  <ClipboardList className="h-9 w-9" />
                </div>
                <h3 className="text-lg font-semibold text-slate-700">Aún no hay días para mostrar</h3>
                <p className="mt-1 text-sm text-slate-500">
                  Actualiza la fecha de inicio del ciclo o añade tu primer registro para comenzar a ver el historial.
                </p>
              </div>
            </motion.div>
          ) : (
            <DayDetail
              id={ble.enabled && !ble.preview ? 'day-detail-card' : undefined}
              isoDate={selectedDate}
              displayMode={recordsViewMode}
              integrated
              showYear={
                !isCurrentCycle ||
                cycle?.startDate?.slice(0, 4) !== format(new Date(), 'yyyy')
              }
              onExpand={() => setRecordsViewMode('detail')}
              cycleDay={selectedDayData?.cycleDay ?? null}
              details={selectedDayDetails}
              peakStatus={selectedPeakStatus}
              isPeakDay={selectedIsPeakDay}
              existingPeakIsoDate={currentPeakIsoDate}
              canPreviousDay={Boolean(selectedDate && cycleDayIsoSet.has(format(addDays(parseISO(selectedDate), -1), 'yyyy-MM-dd')))}
              canNextDay={Boolean(selectedDate && cycleDayIsoSet.has(format(addDays(parseISO(selectedDate), 1), 'yyyy-MM-dd')))}
              onPreviousDay={() => {
                if (!selectedDate) return;
                const previous = format(addDays(parseISO(selectedDate), -1), 'yyyy-MM-dd');
                if (cycleDayIsoSet.has(previous)) setSelectedDate(previous);
              }}
              onNextDay={() => {
                if (!selectedDate) return;
                const next = format(addDays(parseISO(selectedDate), 1), 'yyyy-MM-dd');
                if (cycleDayIsoSet.has(next)) setSelectedDate(next);
              }}
              onEdit={handleEdit}
              onLoadMeasurements={loadDayMeasurements}
              onSaveMeasurements={saveDayMeasurements}
              onSaveMucus={saveDayQuickEdit}
              onSaveDetails={saveDayQuickEdit}
              onDelete={handleDeleteRequest}
              onAdd={handleAddRecordForDay}
              onToggleRelations={handleToggleRelations}
              onTogglePeak={handleTogglePeak}
              isProcessing={isProcessing}
            />
          )}
        </motion.div>
        </div>
        </div>
        {afterRecordsContent && <div className="pt-2 space-y-2">{afterRecordsContent}</div>}
      </div>

      <EditCycleDatesDialog
        isOpen={showStartDateEditor}
        onClose={closeStartDateEditor}
        onConfirm={handleSaveStartDate}
        initialStartDate={cycle?.startDate}
        initialEndDate={cycle?.endDate}
        includeEndDate={includeEndDate}
        cycleId={cycle?.id}
        checkOverlap={checkCycleOverlap}
        previewUpdateCycleDates={previewUpdateCycleDates}
        title={includeEndDate ? 'Editar fechas del ciclo' : 'Editar fecha de inicio'}
        description={includeEndDate ? 'Actualiza las fechas del ciclo.' : 'Actualiza la fecha de inicio del ciclo actual.'}
        cycleData={cycle?.data ?? []}
        otherCycles={[...(archivedCycles ?? []), contextCurrentCycle].filter(Boolean)}
        errorMessage={startDateError}
        onResetError={() => setStartDateError('')}
      />

      <CycleOptionsSheet
        open={showCycleOptionsSheet}
        onOpenChange={setShowCycleOptionsSheet}
        cycleLabel={resolvedHeaderTitle}
        cycleMeta={resolvedHeaderMeta}
        isCurrentCycle={isCurrentCycle}
        postpartumMode={Boolean(cycle?.postpartumMode)}
        isUpdatingPostpartum={isUpdatingPostpartum}
        editDatesLabel={includeEndDate ? 'Editar fechas' : 'Editar fecha de inicio'}
        onEditStartDate={handleEditStartDateFromCycleOptions}
        onPostpartumChange={handlePostpartumChange}
        showUndoCycle={isCurrentCycle && Boolean(undoCandidate)}
        onUndoCycle={handleUndoCycleFromOptions}
        showDeleteCycle={!isCurrentCycle && Boolean(onRequestDeleteCycle)}
        onDeleteCycle={handleDeleteCycleFromOptions}
        deleteTitle={dateEditorDeleteTitle}
        deleteDescription={dateEditorDeleteDescription}
        deleteLabel={dateEditorDeleteLabel}
        isProcessing={isProcessing || isLoading || isUpdatingStartDate || isUndoingCycle || isDeletingCycle}
      />

      <Dialog
        open={showForm}
        onOpenChange={(open) => {
          if (open) {
            setShowForm(true);
          } else {
            handleCloseForm();
          }
        }}
      >
        <DialogContent
  unstyled
  hideClose
  className="w-[96vw] max-w-2xl border-0 bg-transparent p-0 text-gray-800 shadow-none overflow-visible"
>
      <DataEntryForm
        onSubmit={handleSave}
        onSaveMeasurements={saveFormMeasurements}
        onCancel={handleCloseForm}
        initialData={editingRecord}
        cycleStartDate={cycle?.startDate}
        cycleEndDate={cycle?.endDate}
        isProcessing={isProcessing || isDetailLoading}
        isEditing={!!editingRecord?.id && !String(editingRecord.id).startsWith('placeholder-')}
        cycleData={cycle?.data}
        onDateSelect={handleDateSelect}
        defaultIsoDate={defaultFormIsoDate}
        focusedField={focusedField}
        initialSectionKey={initialSectionKey}
        onOpenNewCycle={handleOpenNewCycleDialog}
        onJumpToDayDetail={(iso) => {
          if (!iso) return;
          setSelectedDate(iso);
          handleCloseForm();
          requestAnimationFrame(() => {
            document.getElementById('day-detail-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        }}
      />
</DialogContent>
      </Dialog>

<NewCycleDialog
        isOpen={showNewCycleDialog}
        onClose={() => {
          setShowNewCycleDialog(false);
          setNewCyclePrefillDate(null);
        }}
        onPreview={(selectedStartDate) => previewStartNewCycle?.(selectedStartDate, cycle?.id)}
        onConfirm={async (selectedStartDate) => {
          await startNewCycle(selectedStartDate);
          setShowNewCycleDialog(false);
          setNewCyclePrefillDate(null);
          setInitialSectionKey(null);
          setShowForm(true);
        }}
        currentCycleStartDate={cycle?.startDate}
        currentCycleRecords={cycle?.data ?? []}
        initialStartDate={newCyclePrefillDate}
      />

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

      <DataRepairDialog
        open={repairDialogState?.open && repairDialogState?.cycleId === cycle?.id}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            openDataRepairDialog?.(cycle?.id);
          } else {
            closeDataRepairDialog?.();
          }
        }}
        cycle={cycle}
        cycles={[...(archivedCycles || []), contextCurrentCycle].filter(Boolean)}
        onResolveDuplicate={handleResolveDuplicateIssue}
        onMoveOutOfRange={handleMoveOutOfRangeIssue}
        onDeleteEntry={handleDeleteIssueEntry}
      />

      <DeletionDialog
        isOpen={!!recordToDelete}
        onClose={() => setRecordToDelete(null)}
        onConfirm={confirmDelete}
        title="Eliminar registro"
        confirmLabel="Eliminar registro"
        description={
          recordToDelete
            ? `¿Estás seguro de que quieres eliminar el registro del ${format(parseISO(recordToDelete.isoDate), 'dd/MM/yyyy')}? Esta acción no se puede deshacer.`
            : ''
        }
        isProcessing={isProcessing}
      />
    </div>
  );
};
const RecordsPage = () => <RecordsExperience />;

export default RecordsPage;
