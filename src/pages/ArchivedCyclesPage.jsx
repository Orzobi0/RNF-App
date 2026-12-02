import { CycleAvailabilityIndicator } from '@/components/layout/MainLayout';
import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCycleData } from '@/hooks/useCycleData';
import { HeaderIconButtonPrimary } from '@/components/HeaderIconButton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import DeletionDialog from '@/components/DeletionDialog';
import { differenceInCalendarDays, format, parseISO, addDays, isValid, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import { Archive, Baby, EllipsisVertical, Plus } from 'lucide-react';
import EditCycleDatesDialog from '@/components/EditCycleDatesDialog';
import ArchivedCycleDeleteDialog from '@/components/ArchivedCycleDeleteDialog';
import CycleOptionsSheet from '@/components/CycleOptionsSheet';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

const CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS = 220;

const formatArchivedDate = (date) => format(date, 'dd MMM yy', { locale: es });

// Compressed visual scale only; the underlying cycle duration is unchanged.
const getCycleBarWidth = (days) => {
  if (!Number.isFinite(days) || days < 1) return 0;
  if (days <= 13) return 15 + ((days - 1) / 12) * 18;
  if (days <= 35) return 34 + ((days - 14) / 21) * 32;
  if (days <= 60) return 67 + ((days - 36) / 24) * 23;
  return 100;
};

const getCycleGroupingDate = (cycle) => {
  const dateValue = cycle?.endDate || cycle?.startDate;
  if (!dateValue) return null;

  try {
    return parseISO(dateValue);
  } catch {
    return null;
  }
};

const normalizeCycleRowData = (cycle) => {
  const start = cycle?.startDate ? parseISO(cycle.startDate) : null;
  const end = cycle?.endDate ? parseISO(cycle.endDate) : null;
  const hasEndDate = Boolean(end);
  const startToShow = start && end && end < start ? end : start;
  const endToShow = start && end && end < start ? start : end;
  const startLabel = startToShow && isValid(startToShow) ? formatArchivedDate(startToShow) : 'Sin fecha';
  const endLabel = hasEndDate && endToShow && isValid(endToShow) ? formatArchivedDate(endToShow) : 'En curso';
  const rangeLabel = `${startLabel} - ${endLabel}`;
  const currentDay = cycle?.isCurrent && start && isValid(start)
    ? differenceInCalendarDays(new Date(), start) + 1
    : null;
  const recordCount = cycle?.data?.length ?? 0;
  const durationDays =
    startToShow && endToShow
      ? Math.max(1, differenceInCalendarDays(endToShow, startToShow) + 1)
      : null;

  return {
    rangeLabel,
    startLabel,
    endLabel,
    currentDay,
    recordCount,
    durationDays,
  };
};

const formatCycleOptionsMeta = ({ durationDays, recordCount }) => {
  const recordText = `${recordCount} registro${recordCount !== 1 ? 's' : ''}`;

  if (!durationDays) {
    return recordText;
  }

  return `${durationDays} día${durationDays !== 1 ? 's' : ''} · ${recordText}`;
};

const getGapDaysBetweenCycles = (newerCycle, olderCycle) => {
  if (!newerCycle?.startDate || !olderCycle?.endDate) return 0;

  try {
    const newerStart = startOfDay(parseISO(newerCycle.startDate));
    const olderEnd = startOfDay(parseISO(olderCycle.endDate));

    if (!isValid(newerStart) || !isValid(olderEnd)) return 0;

    const gapDays = differenceInCalendarDays(newerStart, olderEnd) - 1;
    return gapDays > 0 ? gapDays : 0;
  } catch {
    return 0;
  }
};

const GapRow = ({ days }) => (
  <div className="px-4 py-1.5">
    <div className="flex items-center gap-2.5">
      <div className="h-px flex-1 bg-rose-100/70" />
<span className="text-[10px] font-medium text-rose-400">
        Hueco de {days} día{days !== 1 ? 's' : ''}
      </span>
      <div className="h-px flex-1 bg-slate-100" />
    </div>
  </div>
);
const ArchivedCyclesPage = () => {
    const {
    currentCycle,
    archivedCycles,
    isLoading,
    addArchivedCycle,
    updateCycleDates,
    deleteCycle,
    deleteArchivedCycleWithStrategy,
    previewDeleteCycle,
    getPublicError,
    checkCycleOverlap,
    previewUpdateCycleDates,
    previewInsertCycleRange,
    insertCycleRange,
    undoCurrentCycle,
    updateCyclePostpartumMode,
  } = useCycleData();

  const { toast } = useToast();
  const navigate = useNavigate();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [editingCycle, setEditingCycle] = useState(null);
  const [cycleForActions, setCycleForActions] = useState(null);
  const [cycleToDelete, setCycleToDelete] = useState(null);
  const [showUndoCycleDialog, setShowUndoCycleDialog] = useState(false);
  const [isUndoingCycle, setIsUndoingCycle] = useState(false);
  const [isUpdatingPostpartum, setIsUpdatingPostpartum] = useState(false);
  const [addCycleError, setAddCycleError] = useState(null);
  const [editCycleError, setEditCycleError] = useState(null);
  const actionSheetTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (actionSheetTimeoutRef.current) {
        window.clearTimeout(actionSheetTimeoutRef.current);
        actionSheetTimeoutRef.current = null;
      }
    };
  }, []);
  
  const allCycles = currentCycle?.id
  ? [{ ...currentCycle, isCurrent: true, needsCompletion: !currentCycle.endDate }, ...(archivedCycles || [])]
  : (archivedCycles || []);

  const hasCachedCycles = allCycles?.length > 0;
    const currentCycleWithFlag = currentCycle?.id
    ? { ...currentCycle, isCurrent: true, needsCompletion: !currentCycle.endDate }
    : null;

  const undoCandidate = useMemo(() => {
    if (!currentCycleWithFlag?.id || currentCycleWithFlag?.endDate) return null;
    if (!currentCycleWithFlag?.startDate) return null;

    const parsedStart = parseISO(currentCycleWithFlag.startDate);
    if (!isValid(parsedStart)) return null;

    const dayBefore = format(addDays(parsedStart, -1), 'yyyy-MM-dd');

    const candidates = (archivedCycles || []).filter(
      (archived) => archived?.endDate === dayBefore
    );

    if (!candidates.length) return null;

    return candidates.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
  }, [archivedCycles, currentCycleWithFlag]);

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

  const archivedByYear = useMemo(() => {
    const sorted = [...(archivedCycles || [])].sort((a, b) => {
      const dateA = getCycleGroupingDate(a);
      const dateB = getCycleGroupingDate(b);
      if (!dateA && !dateB) return 0;
      if (!dateA) return 1;
      if (!dateB) return -1;
      return dateB - dateA;
    });

    return sorted.reduce((acc, cycle) => {
      const groupingDate = getCycleGroupingDate(cycle);
      const yearKey = groupingDate ? String(groupingDate.getFullYear()) : 'Sin año';
      if (!acc[yearKey]) {
        acc[yearKey] = [];
      }
      acc[yearKey].push(cycle);
      return acc;
    }, {});
  }, [archivedCycles]);

  const archivedYears = useMemo(() => {
    return Object.keys(archivedByYear).sort((a, b) => {
      if (a === 'Sin año') return 1;
      if (b === 'Sin año') return -1;
      return Number(b) - Number(a);
    });
  }, [archivedByYear]);
  const firstArchivedCycle = useMemo(() => {
  if (!archivedYears.length) return null;
  const firstYear = archivedYears[0];
  return archivedByYear[firstYear]?.[0] || null;
}, [archivedByYear, archivedYears]);

const gapAfterCurrentCycle = useMemo(() => {
  if (!currentCycleWithFlag || !firstArchivedCycle) return 0;
  return getGapDaysBetweenCycles(currentCycleWithFlag, firstArchivedCycle);
}, [currentCycleWithFlag, firstArchivedCycle]);

  const formatConflictMessage = (conflictCycle) => {
    if (!conflictCycle) {
      return 'Las fechas ingresadas se superponen con otro ciclo.';
    }

    const formatDate = (date) => {
      if (!date) return null;
      try {
        return format(parseISO(date), 'dd/MM/yyyy');
      } catch (error) {
        console.error('Error parsing conflict date', error);
        return date;
      }
    };

    const start = formatDate(conflictCycle.startDate) ?? 'sin fecha de inicio';
    const end = conflictCycle.endDate ? formatDate(conflictCycle.endDate) : 'en curso';
    return `Las fechas ingresadas se superponen con el ciclo del ${start} al ${end}.`;
  };

  const openAddDialog = () => {
    setAddCycleError(null);
    setShowAddDialog(true);
  };

  const closeAddDialog = () => {
    setShowAddDialog(false);
    setAddCycleError(null);
  };

  const handleAddCycle = async ({ startDate, endDate, force, insertMode }) => {
    if (startDate && endDate && parseISO(endDate) < parseISO(startDate)) {
      setAddCycleError({
        message: 'La fecha de fin no puede ser anterior a la fecha de inicio.',
        conflictCycle: null,
      });
      return;
    }
    try {
      if (insertMode && force) {
        await insertCycleRange(startDate, endDate);
      } else {
        await addArchivedCycle(startDate, endDate);
      }
      closeAddDialog();
    } catch (error) {
      const message =
        error.code === 'cycle-overlap'
          ? formatConflictMessage(error.conflictCycle)
          : 'No se pudo crear el ciclo.';
      setAddCycleError({ message, conflictCycle: error.conflictCycle || null });
    }
  };

  const handleUpdateCycle = async ({ startDate, endDate }) => {
    if (!editingCycle) return;

    try {
      const currentStartDate = editingCycle.startDate;
      const currentEndDate = editingCycle.endDate;
      const hasStartChange = startDate !== undefined && startDate !== currentStartDate;
      const hasEndChange = endDate !== undefined && endDate !== currentEndDate;

      const effectiveStartDate = hasStartChange ? startDate : currentStartDate;
      const effectiveEndDate = hasEndChange ? endDate : currentEndDate;
      if (
        effectiveStartDate &&
        effectiveEndDate &&
        parseISO(effectiveEndDate) < parseISO(effectiveStartDate)
      ) {
        setEditCycleError({
          message: 'La fecha de fin no puede ser anterior a la fecha de inicio.',
          conflictCycle: null,
        });
        return;
      }

      await updateCycleDates(editingCycle.id, startDate, endDate);
      setEditingCycle(null);
      setEditCycleError(null);
    } catch (error) {
      const message =
        error.code === 'cycle-overlap'
          ? formatConflictMessage(error.conflictCycle)
          : 'No se pudieron actualizar las fechas.';
      setEditCycleError({ message, conflictCycle: error.conflictCycle || null });
    }
  };


  const navigateToCycle = (cycle) => {
    navigate(cycle.isCurrent ? '/records' : `/cycle/${cycle.id}`);
  };
    const handleConfirmUndoCycle = useCallback(async () => {
    if (!currentCycleWithFlag?.id) return;

    setIsUndoingCycle(true);

    try {
      await undoCurrentCycle(currentCycleWithFlag.id);
      setShowUndoCycleDialog(false);
      setCycleForActions(null);
      toast({
        title: 'Ciclo deshecho',
        description: 'El ciclo actual se ha unido al anterior.',
      });
    } catch (error) {
      const publicError = getPublicError?.(error);
      toast({
        title: publicError?.title || 'Error',
        description: publicError?.message || 'No se pudo deshacer el ciclo.',
        variant: 'destructive',
      });
    } finally {
      setIsUndoingCycle(false);
    }
  }, [currentCycleWithFlag?.id, getPublicError, toast, undoCurrentCycle]);

  const runAfterActionSheetClose = useCallback((callback) => {
    if (actionSheetTimeoutRef.current) {
      window.clearTimeout(actionSheetTimeoutRef.current);
    }

    setCycleForActions(null);
    actionSheetTimeoutRef.current = window.setTimeout(() => {
      actionSheetTimeoutRef.current = null;
      callback();
    }, CYCLE_OPTIONS_SHEET_EXIT_DELAY_MS);
  }, []);

  const handleEditCycleFromSheet = useCallback(() => {
    if (!cycleForActions) return;
    const targetCycle = cycleForActions;

    runAfterActionSheetClose(() => {
      setEditingCycle(targetCycle);
      setEditCycleError(null);
    });
  }, [cycleForActions, runAfterActionSheetClose]);

  const handleUndoCycleFromSheet = useCallback(() => {
    if (!cycleForActions?.isCurrent || !undoCandidate) return;

    runAfterActionSheetClose(() => {
      setShowUndoCycleDialog(true);
    });
  }, [cycleForActions?.isCurrent, runAfterActionSheetClose, undoCandidate]);

  const handleDeleteCycleFromSheet = useCallback(() => {
    if (!cycleForActions || cycleForActions.isCurrent) return;
    const targetCycle = cycleForActions;

    runAfterActionSheetClose(() => {
      setCycleToDelete(targetCycle);
    });
  }, [cycleForActions, runAfterActionSheetClose]);

  const handleViewCycleFromSheet = useCallback(() => {
    if (!cycleForActions) return;
    const targetCycle = cycleForActions;

    runAfterActionSheetClose(() => {
      navigateToCycle(targetCycle);
    });
  }, [cycleForActions, runAfterActionSheetClose]);

  const handlePostpartumChange = useCallback(
    async (checked) => {
      if (!cycleForActions?.id || typeof updateCyclePostpartumMode !== 'function' || isUpdatingPostpartum) {
        return;
      }

      const nextValue = checked === true;
      const targetCycleId = cycleForActions.id;

      setIsUpdatingPostpartum(true);
      try {
        await updateCyclePostpartumMode(targetCycleId, nextValue);
        setCycleForActions((current) =>
          current?.id === targetCycleId ? { ...current, postpartumMode: nextValue } : current
        );
        toast({
          title: nextValue ? 'Modo postparto activado' : 'Modo postparto desactivado',
        });
      } catch (error) {
        console.error('Failed to persist postpartum mode from archived cycles page', error);
        toast({
          title: 'No se pudo actualizar el modo postparto',
          description: 'Inténtalo de nuevo.',
          variant: 'destructive',
        });
      } finally {
        setIsUpdatingPostpartum(false);
      }
    },
    [cycleForActions?.id, isUpdatingPostpartum, toast, updateCyclePostpartumMode]
  );

  const openActions = (event, cycle) => {
    event.stopPropagation();
    setCycleForActions(cycle);
  };

  const YearSeparator = ({ year }) => (
  <div className="flex items-center gap-3 px-1 pt-1">
    <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-fertiliapp-fuerte">{year}</span>
<div className="h-px flex-1 bg-rose-100/70" />
  </div>
);

const CycleRow = ({ cycle, isFirst, isLast }) => {
  const { startLabel, endLabel, currentDay, durationDays } = normalizeCycleRowData(cycle);
  const days = cycle.isCurrent ? currentDay : durationDays;
  const barWidth = getCycleBarWidth(days);
  const isSelected = Boolean(cycleForActions?.id && cycleForActions.id === cycle.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => navigateToCycle(cycle)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          navigateToCycle(cycle);
        }
      }}
      className={cn(
        'group relative grid w-full grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-1 gap-y-1 px-2 py-3.5 min-[360px]:pl-3 text-left transition-colors duration-150 hover:bg-rose-50/35 active:bg-rose-50/60 sm:pl-5 sm:pr-4',
        isSelected && 'bg-rose-50/60 shadow-[inset_0_0_0_1px_rgba(244,114,182,0.28)]'
      )}
    >
      <span className={cn(
  'col-start-1 row-start-1 whitespace-nowrap text-[13px] font-semibold leading-5 min-[375px]:text-[15px]',
  cycle.isCurrent ? 'text-[#863B56]' : 'text-slate-800'
)}>
        {startLabel} — {cycle.isCurrent ? 'En curso' : endLabel}
      </span>
      <div className="col-start-2 row-start-1 flex items-center gap-1 whitespace-nowrap">
        {cycle.postpartumMode ? (
          <Badge
            variant="outline"
            role="img"
            aria-label="Posparto"
            className="rounded-full border-rose-100 bg-rose-50 px-1 py-0.5 text-[10px] font-medium text-fertiliapp-fuerte min-[375px]:px-1.5"
          >
            <Baby aria-hidden="true" className="h-3 w-3" />
          </Badge>
        ) : null}
      </div>
      <div
        role="img"
        className="col-span-3 row-start-2 flex min-w-0 items-center gap-2"
        aria-label={barWidth
          ? (cycle.isCurrent ? `Día ${days}` : `${days} día${days !== 1 ? 's' : ''}`)
          : 'Duración no disponible'}
      >
        {barWidth > 0 ? (
          <span
            aria-hidden="true"
            className={cn(
  'h-2.5 shrink-0 rounded-full shadow-[inset_0_1px_1px_#FFFFFF90,inset_0_0_0_1px_#D4587022]',
  cycle.isCurrent
    ? 'bg-[linear-gradient(180deg,#F8CFDA_0%,#DC8199_55%,#EDB0C1_100%)]'
    : 'bg-[linear-gradient(180deg,#FAE0E8_0%,#EDB0C2_48%,#F6C6D5_100%)]'
)}
            style={{ width: `calc((100% - 4rem) * ${barWidth / 100})` }}
          />
        ) : null}
        <span aria-hidden="true" className="relative -top-px shrink-0 text-sm font-medium leading-5 text-[#A45A72]">
  {barWidth ? days : '—'}
</span>
      </div>

      <button
        type="button"
        aria-label="Abrir acciones del ciclo"
        className="absolute right-2 top-1/2 z-10 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-transparent text-slate-400 transition hover:border-rose-100 hover:bg-rose-50/70 hover:text-fertiliapp-fuerte sm:right-4"
        onClick={(event) => openActions(event, cycle)}
      >
        <EllipsisVertical className="h-4 w-4" />
      </button>
    </div>
  );
};

  if (isLoading && !hasCachedCycles) {
    return (
      <div className="relative flex min-h-full flex-col items-center justify-center bg-[#fff7f9] py-10">
        <div className="p-8 text-center text-slate-600">Cargando ciclos archivados...</div>
      </div>
    );
  }

  if (!allCycles || allCycles.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col items-center justify-center bg-[#fff7f9] py-10">
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="flex max-w-md flex-col items-center rounded-2xl border border-slate-100 bg-white p-8 text-center text-slate-600">
            <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-50 text-fertiliapp-fuerte">
              <Archive className="h-8 w-8" />
            </div>
          <h2 className="mb-3 text-xl font-semibold text-titulo">No hay ciclos archivados</h2>
            <p className="mb-7 text-sm leading-relaxed text-subtitulo">Cuando inicies un nuevo ciclo, el anterior aparecerá aquí.</p>
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
              <Button asChild className="min-h-11 bg-fertiliapp-fuerte text-white hover:brightness-95">
                <Link to="/">Volver al Ciclo Actual</Link>
              </Button>
              <Button
                onClick={openAddDialog}
                className="min-h-11 bg-fertiliapp-fuerte text-white hover:brightness-95"
              >
                <Plus className="mr-2 h-4 w-4" /> Crear Ciclo
              </Button>
            </div>
          </div>
        </div>

        <EditCycleDatesDialog
          isOpen={showAddDialog}
          onClose={closeAddDialog}
          onConfirm={handleAddCycle}
          title="Añadir Ciclo Anterior"
          description="Ingresa las fechas de un ciclo previo para añadir registros."
          otherCycles={allCycles}
          errorMessage={addCycleError?.message}
          conflictCycle={addCycleError?.conflictCycle}
          onResetError={() => setAddCycleError(null)}
        />
      </div>
    );
  }

  const totalCycleCount = allCycles.length;

const totalRecordCount = allCycles.reduce(
  (total, cycle) => total + (cycle?.data?.length ?? 0),
  0
);
  
  return (
  <div className="relative flex min-h-full flex-col bg-[#fff7f9] pb-6">
      <div className="mx-auto w-full max-w-2xl space-y-5 px-2 pb-1 pt-3 min-[360px]:px-4">
  <section className="overflow-hidden rounded-[18px] border border-[#E5D3DB] bg-white shadow-[0_6px_18px_rgba(112,69,84,0.045),0_1px_3px_rgba(112,69,84,0.03)]">

    {/* Cabecera de Mis ciclos */}
    <div className="relative isolate overflow-hidden border-b border-[#EFD6DF] bg-[linear-gradient(180deg,#F9E1E9_0%,#FCEBF0_100%)] px-3.5 py-4">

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
          opacity=".37"
        />
        <path
          d="M0 63 C116 22 167 104 258 66 C298 49 319 34 340 13 L340 90 L0 90 Z"
          fill="#D45870"
          opacity=".085"
        />
        <path
          d="M0 78 C129 98 212 54 340 73 L340 90 L0 90 Z"
          fill="#FFFFFF"
          opacity=".28"
        />
      </svg>

      <div className="relative z-10 flex w-full items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#A35B73]">
            ARCHIVO
          </div>

          <h1 className="mt-0.5 text-[24px] font-semibold leading-tight text-titulo">
            Mis ciclos
          </h1>

          <p className="mt-1 text-sm font-medium text-subtitulo">
            {totalCycleCount} ciclo{totalCycleCount !== 1 ? 's' : ''} · {totalRecordCount} registro{totalRecordCount !== 1 ? 's' : ''}
          </p>
        </div>

        <CycleAvailabilityIndicator />

        <HeaderIconButtonPrimary
          type="button"
          onClick={openAddDialog}
          aria-label="Añadir ciclo"
          className="border-rose-200 bg-white text-fertiliapp-fuerte shadow-[0_4px_12px_rgba(216,92,112,0.10)] hover:bg-rose-50"
        >
          <Plus className="h-4 w-4" />
          <span className="sr-only">Añadir ciclo</span>
        </HeaderIconButtonPrimary>
      </div>
    </div>

    {/* Ciclo actual integrado */}
    {currentCycle?.id ? (
      <div className="bg-gradient-to-b from-white to-[#FFF9FB] pt-2.5">
        <h2 className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#A35B73]">
          Ciclo actual
        </h2>

        <CycleRow
          cycle={{ ...currentCycle, isCurrent: true }}
          isFirst
          isLast
        />
      </div>
    ) : null}

  </section>
          {gapAfterCurrentCycle > 0 ? <GapRow days={gapAfterCurrentCycle} /> : null}

          {archivedYears.map((year, yearIndex) => {
  const cyclesForYear = archivedByYear[year] || [];
  if (!cyclesForYear.length) return null;

  const previousYear = yearIndex > 0 ? archivedYears[yearIndex - 1] : null;
  const previousYearCycles = previousYear ? archivedByYear[previousYear] || [] : [];
  const previousYearLastCycle =
    previousYearCycles.length > 0 ? previousYearCycles[previousYearCycles.length - 1] : null;
  const firstCycleOfThisYear = cyclesForYear[0];
  const gapBeforeYear =
    yearIndex > 0 ? getGapDaysBetweenCycles(previousYearLastCycle, firstCycleOfThisYear) : 0;

  return (
    <section
      key={year}
      className="space-y-2"
    >
      <YearSeparator year={year} />
      {yearIndex > 0 && gapBeforeYear > 0 ? <GapRow days={gapBeforeYear} /> : null}

      <div className="overflow-hidden rounded-2xl border border-[#E5D3DB] bg-white shadow-[0_5px_16px_rgba(112,69,84,0.035)]">
                {cyclesForYear.map((cycle, index) => {
  const nextCycle = index < cyclesForYear.length - 1 ? cyclesForYear[index + 1] : null;
  const gapDays = nextCycle ? getGapDaysBetweenCycles(cycle, nextCycle) : 0;

  return (
    <div key={cycle.id}>
      <CycleRow
        cycle={cycle}
        isFirst={index === 0}
        isLast={index === cyclesForYear.length - 1}
      />

      {nextCycle ? (
        gapDays > 0 ? (
          <GapRow days={gapDays} />
        ) : (
          <div className="mx-4 h-px bg-rose-100/60" />
        )
      ) : null}
    </div>
  );
})}
              </div>
            </section>
          );
        })}
      </div>

      <CycleOptionsSheet
        open={Boolean(cycleForActions)}
        onOpenChange={(open) => {
          if (!open) {
            setCycleForActions(null);
          }
        }}
        showCycleSummary
        cycleLabel={cycleForActions ? normalizeCycleRowData(cycleForActions).rangeLabel : ''}
        cycleMeta={cycleForActions ? formatCycleOptionsMeta(normalizeCycleRowData(cycleForActions)) : ''}
        isCurrentCycle={Boolean(cycleForActions?.isCurrent)}
        onCycleSummaryClick={handleViewCycleFromSheet}
        postpartumMode={Boolean(cycleForActions?.postpartumMode)}
        isUpdatingPostpartum={isUpdatingPostpartum}
        editDatesLabel={cycleForActions?.isCurrent ? 'Editar fecha de inicio' : 'Editar fechas'}
        onEditStartDate={handleEditCycleFromSheet}
        onPostpartumChange={handlePostpartumChange}
        showUndoCycle={Boolean(cycleForActions?.isCurrent && undoCandidate)}
        onUndoCycle={handleUndoCycleFromSheet}
        showDeleteCycle={Boolean(cycleForActions && !cycleForActions.isCurrent)}
        onDeleteCycle={handleDeleteCycleFromSheet}
        deleteDescription="Podrás elegir cómo gestionar sus registros antes de confirmar."
        isProcessing={isUpdatingPostpartum || isUndoingCycle}
      />

      <EditCycleDatesDialog
        isOpen={showAddDialog}
        onClose={closeAddDialog}
        onConfirm={handleAddCycle}
        title="Añadir Ciclo Anterior"
        description="Ingresa las fechas de un ciclo previo para añadir registros."
        otherCycles={allCycles}
        errorMessage={addCycleError?.message}
        conflictCycle={addCycleError?.conflictCycle}
        onResetError={() => setAddCycleError(null)}
        checkOverlapForNewRange={previewInsertCycleRange}
      />

      <EditCycleDatesDialog
        isOpen={!!editingCycle}
        onClose={() => {
          setEditingCycle(null);
          setEditCycleError(null);
        }}
        onConfirm={handleUpdateCycle}
        initialStartDate={editingCycle?.startDate}
        initialEndDate={editingCycle?.endDate}
        includeEndDate={!editingCycle?.isCurrent}
        cycleId={editingCycle?.id}
        checkOverlap={checkCycleOverlap}
        previewUpdateCycleDates={previewUpdateCycleDates}
        title={editingCycle?.isCurrent ? 'Editar fecha de inicio' : 'Editar fechas del ciclo'}
        description={editingCycle?.isCurrent ? 'Actualiza la fecha de inicio del ciclo actual.' : 'Actualiza las fechas del ciclo.'}
        cycleData={editingCycle?.data ?? []}
        otherCycles={allCycles}
        errorMessage={editCycleError?.message}
        conflictCycle={editCycleError?.conflictCycle}
        onResetError={() => setEditCycleError(null)}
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

      <ArchivedCycleDeleteDialog
        isOpen={Boolean(cycleToDelete)}
        cycle={cycleToDelete}
        onClose={() => setCycleToDelete(null)}
        onDeleteSimple={deleteCycle}
        onDeleteWithStrategy={deleteArchivedCycleWithStrategy}
        previewDeleteCycle={previewDeleteCycle}
        getPublicError={getPublicError}
        onDeleted={() => setCycleToDelete(null)}
      />
    </div>
  );
};

export default ArchivedCyclesPage;
