import { CycleAvailabilityIndicator } from '@/components/layout/MainLayout';
import {
  measurementPayloadForRecord,
  loadRecordMeasurements,
  measurementsFromRecord,
  hasMeasurementTemperature,
} from '@/lib/temperatureMeasurements';
import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Plus,
  Edit,
  ChevronLeft,
  ChevronRight,
  Baby,
  Thermometer,
  Droplets,
  Circle,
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
import { addDays, differenceInDays, format, isAfter, isValid, parseISO, startOfDay } from 'date-fns';
import { es } from 'date-fns/locale';
import DayDetail from '@/components/DayDetail';
import computePeakStatuses from '@/lib/computePeakStatuses';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import DashboardBluetoothStatus from '@/components/DeviceStatusButton';
import { useFemometer } from '@/contexts/FemometerContext';

import { useFertilityChart } from '@/hooks/useFertilityChart';
import { useFertilityCalculatorsEditor } from '@/hooks/useFertilityCalculatorsEditor';
import FertilityCalculatorsEditorDialogs from '@/components/FertilityCalculatorsEditorDialogs';
import { FERTILITY_SYMBOL_OPTIONS, getSymbolColorPalette } from '@/config/fertilitySymbols';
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
  centralSavePulse = 0,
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
  onAddRecord,
  handleOpenCpmDialog = () => {},
  handleOpenT8Dialog = () => {},
  cpmMetric = {},
  t8Metric = {},
  cycleStatusSummary = null,
  showDailyStatusCard = true,
  onOpenCycleStatus = () => {},
  isDetailInteractionModalOpen = false,
}) => {
  const { enabled: bluetoothEnabled } = useFemometer();
  const dateHeadingRef = useRef(null);
  const [dateScale, setDateScale] = useState(1);
  useEffect(() => {
    if (!bluetoothEnabled || !dateHeadingRef.current) return undefined;
    const heading = dateHeadingRef.current;
    const fit = () => setDateScale(Math.min(1, heading.clientWidth / (heading.firstElementChild?.scrollWidth || 1)));
    const observer = new ResizeObserver(fit);
    observer.observe(heading);
    if (heading.firstElementChild) observer.observe(heading.firstElementChild);
    fit();
    return () => observer.disconnect();
  }, [bluetoothEnabled]);
  const records = cycleData.records || [];
  const isPostpartumModeEnabled = Boolean(cycleData?.postpartumMode);
  const [activePoint, setActivePoint] = useState(null);
  const [recentlyChangedDays, setRecentlyChangedDays] = useState([]);
  const hasInitializedWheelRef = useRef(true);
const circleRef = useRef(null);
const activeDetailPanelRef = useRef(null);
const daySelectorRef = useRef(null);
const pendingDetailReveal = useRef(false);
const [temperatureSheetOpen, setTemperatureSheetOpen] = useState(false);
const wheelDragRef = useRef({
  pointerId: null,
  startOffset: 0,
  lastX: 0,
  lastY: 0,
  accumulatedDrag: 0,
  moved: false,
});
const ringDragActiveRef = useRef(false);
const suppressDotClickRef = useRef(false);
const recentSignaturesRef = useRef(new Map());
  const splashTimeoutRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [visibleSavePulse, setVisibleSavePulse] = useState(null);
const seenSavePulseRef = useRef(centralSavePulse);

useEffect(() => {
  if (prefersReducedMotion) {
    seenSavePulseRef.current = centralSavePulse;
    setVisibleSavePulse(null);
    return;
  }

  if (
    !centralSavePulse ||
    centralSavePulse === seenSavePulseRef.current ||
    isDetailInteractionModalOpen
  ) {
    return;
  }

  seenSavePulseRef.current = centralSavePulse;
  setVisibleSavePulse(centralSavePulse);
}, [
  centralSavePulse,
  prefersReducedMotion,
  isDetailInteractionModalOpen,
]);
  const cycleStartDate = cycleData.startDate ? parseISO(cycleData.startDate) : null;
  const today = startOfDay(new Date());
  const todayIsoDate = format(today, 'yyyy-MM-dd');

const todayRecord = records.find(
  (record) =>
    record?.isoDate === todayIsoDate &&
    record?.id &&
    !String(record.id).startsWith('placeholder-')
) ?? null;

const hasTodayTemperature =
  measurementsFromRecord(todayRecord).length > 0;

const hasTodaySensation = Boolean(
  String(
    todayRecord?.mucusSensation ??
    todayRecord?.mucus_sensation ??
    ''
  ).trim()
);

const hasTodayAppearance = Boolean(
  String(
    todayRecord?.mucusAppearance ??
    todayRecord?.mucus_appearance ??
    ''
  ).trim()
);

const centralActionLabel = todayRecord
  ? 'Editar registro'
  : 'Añadir registro';
  const peakStatuses = useMemo(() => computePeakStatuses(records), [records]);
  const resolvedActivePoint = useMemo(() => {
  if (!activePoint?.isoDate) return null;

  const latestRecord =
    (activePoint?.id
      ? records.find((record) => record?.id === activePoint.id)
      : null) ||
    records.find((record) => record?.isoDate === activePoint.isoDate);

  if (!latestRecord) {
    return activePoint;
  }

  const resolvedPeakStatus =
    peakStatuses[latestRecord.isoDate] ?? activePoint?.peakStatus ?? null;

  return {
    ...latestRecord,
    cycleDay: latestRecord.cycleDay ?? activePoint?.cycleDay ?? null,
    peakStatus: resolvedPeakStatus,
    peak_marker:
      latestRecord.peak_marker ?? (resolvedPeakStatus === 'P' ? 'peak' : null),
  };
}, [activePoint, records, peakStatuses]);
  useEffect(() => {
  if (!activePoint?.id || String(activePoint.id).startsWith('placeholder-')) return;

  const stillExists = records.some((record) => record?.id === activePoint.id);
  if (!stillExists) {
    setActivePoint(null);
  }
}, [activePoint, records]);

  useEffect(() => {
  if (!activePoint || isDetailInteractionModalOpen || temperatureSheetOpen) {
    return undefined;
  }

  const handleClickOutsideDetail = (event) => {
    const target = event.target;

    // No cerrar al interactuar con DayDetail,
    // el círculo o el selector de días.
    if (
      activeDetailPanelRef.current?.contains(target) ||
      circleRef.current?.contains(target) ||
      daySelectorRef.current?.contains(target)
    ) {
      return;
    }

    setActivePoint(null);
  };

  document.addEventListener('click', handleClickOutsideDetail, true);

  return () => {
    document.removeEventListener('click', handleClickOutsideDetail, true);
  };
}, [activePoint, isDetailInteractionModalOpen, temperatureSheetOpen]);

  // Una sola comprobación por apertura; cualquier gesto posterior la cancela.
  useEffect(() => {
    if (!activePoint) {
      pendingDetailReveal.current = false;
      return;
    }
    const cancelReveal = () => { pendingDetailReveal.current = false; };
    const events = ['wheel', 'touchmove', 'pointerdown', 'keydown'];
    events.forEach((name) => document.addEventListener(name, cancelReveal, { capture: true, passive: true }));
    return () => events.forEach((name) => document.removeEventListener(name, cancelReveal, true));
  }, [Boolean(activePoint)]);

  const revealDetailIfNeeded = () => {
    if (!pendingDetailReveal.current || !activePoint) return;
    pendingDetailReveal.current = false;
    const panel = activeDetailPanelRef.current;
    if (!panel || isDetailInteractionModalOpen || temperatureSheetOpen) return;
    let scroller = panel.parentElement;
    while (scroller && (!/(auto|scroll)/.test(getComputedStyle(scroller).overflowY) ||
        scroller.scrollHeight <= scroller.clientHeight)) {
      scroller = scroller.parentElement;
    }
    scroller ||= document.scrollingElement;
    if (!scroller) return;
    const viewport = window.visualViewport;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
    const scrollRect = scroller.getBoundingClientRect();
    const isDocumentScroll = scroller === document.scrollingElement;
    const nav = document.querySelector('nav[aria-label="Navegación inferior"]');
    const top = Math.max(viewportTop, isDocumentScroll ? viewportTop : scrollRect.top) + 8;
    const bottom = Math.min(viewportBottom, isDocumentScroll ? viewportBottom : scrollRect.bottom,
      nav?.getBoundingClientRect().top ?? viewportBottom) - 8;
    if (bottom <= top) return;
    const rect = panel.getBoundingClientRect();
    const usefulHeight = Math.min(160, rect.height, bottom - top);
    const delta = rect.top < top ? rect.top - top : Math.max(0, rect.top + usefulHeight - bottom);
    if (Math.abs(delta) < 1) return;
    // El estilo local evita que scroll-behavior global imponga movimiento reducido.
    const previousBehavior = scroller.style.scrollBehavior;
    if (prefersReducedMotion) scroller.style.scrollBehavior = 'auto';
    scroller.scrollBy({ top: delta, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    scroller.style.scrollBehavior = previousBehavior;
  };

  useEffect(() => {
    const prevSignatures = recentSignaturesRef.current;
    const nextSignatures = new Map();
    const newDays = [];

    records.forEach((record) => {
      if (!record) return;

      let recordDay = record.cycleDay;
      if (!recordDay && cycleStartDate && record.isoDate) {
        try {
          recordDay = differenceInDays(parseISO(record.isoDate), cycleStartDate) + 1;
        } catch (error) {
          recordDay = null;
        }
      }

      if (!recordDay) return;

      const signature = JSON.stringify({
        temp: record.displayTemperature ?? record.temperature_chart ?? null,
        symbol: record.fertility_symbol ?? null,
        sensation: record.mucus_sensation ?? record.mucusSensation ?? '',
        appearance: record.mucus_appearance ?? record.mucusAppearance ?? '',
        observations: record.observations ?? '',
        relations: record.had_relations ?? record.hadRelations ?? false,
        updatedAt: record.updatedAt ?? record.timestamp ?? null,
      });

      nextSignatures.set(recordDay, signature);

      if (prevSignatures.size > 0) {
        const prevSignature = prevSignatures.get(recordDay);
        if (!prevSignature || prevSignature !== signature) {
          newDays.push(recordDay);
        }
      }
    });

    recentSignaturesRef.current = nextSignatures;

    if (!prefersReducedMotion && newDays.length) {
      setRecentlyChangedDays((current) => {
        const merged = new Set(current);
        const initialSize = merged.size;
        newDays.forEach((day) => merged.add(day));
        if (merged.size === initialSize) {
          return current;
        }
        return Array.from(merged);
      });
    }
  }, [cycleStartDate, prefersReducedMotion, records]);

  useEffect(() => {
    if (prefersReducedMotion || recentlyChangedDays.length === 0) return undefined;

    const timeout = setTimeout(() => {
      setRecentlyChangedDays([]);
    }, 1400);

    splashTimeoutRef.current = timeout;

    return () => {
      if (splashTimeoutRef.current) {
        clearTimeout(splashTimeoutRef.current);
      }
    };
  }, [prefersReducedMotion, recentlyChangedDays]);

    // Ajustes del círculo de progreso
  // Ajustes del círculo de progreso
const totalDots = 28;

// El margen debe cubrir el punto actual/seleccionado + stroke + sombra.
// Con 15px se cortaba visualmente cuando el punto caía en el extremo derecho.
const radius = 136;
const padding = 24;
const center = radius + padding;
const viewBoxSize = center * 2;

  const totalCycleDays = useMemo(() => {
    const maxRecordDay = records.reduce((maxValue, record) => {
      const recordDay = record?.cycleDay ?? null;

      if (recordDay) {
        return Math.max(maxValue, recordDay);
      }

      if (!cycleStartDate || !record?.isoDate) {
        return maxValue;
      }

      try {
        const parsedIso = parseISO(record.isoDate);
        const calculatedDay = differenceInDays(parsedIso, cycleStartDate) + 1;

        return Number.isFinite(calculatedDay)
          ? Math.max(maxValue, calculatedDay)
          : maxValue;
      } catch (error) {
        console.error('Error calculating record day for wheel:', error);
        return maxValue;
      }
    }, 0);

    return Math.max(cycleData.currentDay, maxRecordDay, totalDots);
  }, [cycleData.currentDay, records, cycleStartDate, totalDots]);

  const maxOffset = Math.max(totalCycleDays - totalDots, 0);
  const hasOverflow = maxOffset > 0;

  const desiredInitialWheelOffset = useMemo(() => {
    if (!hasOverflow) {
      return 0;
    }

    return Math.max(0, Math.min(Math.max(cycleData.currentDay - totalDots, 0), maxOffset));
  }, [cycleData.currentDay, hasOverflow, maxOffset, totalDots]);

  const [wheelOffset, setWheelOffset] = useState(desiredInitialWheelOffset);

  useEffect(() => {
    if (!hasInitializedWheelRef.current) {
      hasInitializedWheelRef.current = true;
    }
  }, [desiredInitialWheelOffset, wheelOffset]);

  useEffect(() => {
    if (!hasOverflow) {
      hasInitializedWheelRef.current = true;
      setWheelOffset(0);
      return;
    }

    setWheelOffset((previous) => {
      const clampedPrevious = Math.min(previous, maxOffset);
      const desiredOffset = Math.max(
        0,
        Math.min(Math.max(cycleData.currentDay - totalDots, 0), maxOffset)
      );
      const isCurrentDayVisible =
        cycleData.currentDay >= clampedPrevious + 1 &&
        cycleData.currentDay <= clampedPrevious + totalDots;

      if (!hasInitializedWheelRef.current) {
        hasInitializedWheelRef.current = true;
        return desiredOffset;
      }

      if (!isCurrentDayVisible) {
        return desiredOffset;
      }

      if (clampedPrevious !== previous) {
        return clampedPrevious;
      }

      return previous;
    });
  }, [hasOverflow, maxOffset, cycleData.currentDay, totalDots]);

  const clampOffset = useCallback(
    (value) => Math.max(0, Math.min(value, maxOffset)),
    [maxOffset]
  );

  const changeOffset = useCallback(
    (delta) => {
      if (!hasOverflow || delta === 0) {
        return;
      }

      setWheelOffset((previous) => clampOffset(previous + delta));
    },
    [clampOffset, hasOverflow]
  );

  const rafRef = useRef(0);
const pendingDeltaRef = useRef(0);

const changeOffsetRaf = useCallback((delta) => {
  if (!hasOverflow || delta === 0) return;
  pendingDeltaRef.current += delta;
  if (rafRef.current) return;
  rafRef.current = requestAnimationFrame(() => {
    const step = Math.sign(pendingDeltaRef.current);
    setWheelOffset(prev => clampOffset(prev + step));
    pendingDeltaRef.current = 0;
    rafRef.current = 0;
  });
}, [hasOverflow, clampOffset]);
  const handleWheelScroll = useCallback(
    (event) => {
      if (!hasOverflow) {
        return;
      }

      event.preventDefault();
      const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;

      if (delta === 0) {
        return;
      }

      changeOffsetRaf(delta > 0 ? 1 : -1);
    },
    [changeOffset, hasOverflow]
  );

  // Colores suaves con mejor contraste
  const getSymbolColor = useCallback(
    (symbolValue) => ({
      ...getSymbolColorPalette(symbolValue),
      ...(symbolValue === 'spot' ? { pattern: 'url(#spotting-pattern-dashboard)' } : {})
    }),
    []
  );

  // Crear puntos individuales en lugar de segmentos
  const recordsByDay = useMemo(() => {
    return records.reduce((map, record) => {
      if (!record) {
        return map;
      }

      const numericDay = Number(record.cycleDay);

      if (Number.isFinite(numericDay) && numericDay > 0) {
        if (!map.has(numericDay)) {
          map.set(numericDay, record);
        }
        return map;
      }

      if (!cycleStartDate || !record.isoDate) {
        return map;
      }

      try {
        const parsedIso = parseISO(record.isoDate);
        const calculatedDay = differenceInDays(parsedIso, cycleStartDate) + 1;

        if (Number.isFinite(calculatedDay) && calculatedDay > 0 && !map.has(calculatedDay)) {
          map.set(calculatedDay, { ...record, cycleDay: calculatedDay });
        }
      } catch (error) {
        console.error('Error mapping record by day for wheel:', error);
      }

    return map;
    }, new Map());
  }, [records, cycleStartDate]);

const EMPTY_DAY_COLORS = {
  main: '#b4a9b0',                          // muy claro, liloso
  light: '#c1b6bd',
  glow: 'rgba(212, 194, 206, 0.16)',
  border: '#c1b6bd',
};

  const createProgressDots = () => {
    return Array.from({ length: totalDots }, (_, index) => {
      const day = wheelOffset + index + 1;
      const record = recordsByDay.get(day) ?? null;
      const placeholderDate = cycleStartDate ? addDays(cycleStartDate, day - 1) : null;
      const isoDate = placeholderDate ? format(placeholderDate, 'yyyy-MM-dd') : null;
      const isFutureDay = placeholderDate ? isAfter(startOfDay(placeholderDate), today) : false;
      const recordWithCycleDay = record ? { ...record, cycleDay: record.cycleDay ?? day } : null;
      const angle = ((index + wheelOffset) / totalDots) * 2 * Math.PI - Math.PI / 2;
      const x = center + radius * Math.cos(angle);
      const y = center + radius * Math.sin(angle);
      
      let colors = day <= cycleData.currentDay && recordWithCycleDay
        ? getSymbolColor(recordWithCycleDay.fertility_symbol)
        : EMPTY_DAY_COLORS;


      // Distinguish between past empty days and future days
      if (!recordWithCycleDay && day < cycleData.currentDay) {
        // Past days without record: transparent with gray border
        colors = {
          main: 'transparent',
          light: 'transparent',
          glow: 'rgba(180, 169, 176, 0.1)',
          border: 'rgba(180, 169, 176, 0.55)',
        };
        } else if (isFutureDay || day > cycleData.currentDay) {
          // Días futuros: borde gris neutro, distinto del blanco fértil.
          colors = {
            main: 'transparent',
            light: 'transparent',
            glow: 'rgba(156, 163, 175, 0.04)',
            border: 'rgba(156, 163, 175, 0.15)',
          };
        }
      const isToday = day === cycleData.currentDay;
      if (isToday) {
        if (recordWithCycleDay) {
          colors = {
            ...getSymbolColor(recordWithCycleDay.fertility_symbol),
            border: 'rgba(251, 113, 133, 0.8)'
          };
        } else {
          colors = {
            main: 'transparent',
            light: 'transparent',
            glow: 'rgba(251, 113, 133, 0.4)',
            border: 'rgba(251, 113, 133, 0.8)'
          };
        }
      }
      const peakStatus = isoDate ? peakStatuses[isoDate] || null : null;
      const isSelected = Boolean(
        resolvedActivePoint?.isoDate && isoDate === resolvedActivePoint.isoDate
      );

      return {
        x,
        y,
        day,
        colors,
        isActive: day <= cycleData.currentDay,
        isToday,
        isSelected,
        hasRecord: !!recordWithCycleDay,
        record: recordWithCycleDay,
        isoDate,
        canShowPlaceholder: Boolean(!recordWithCycleDay && isoDate && !isFutureDay),
        peakStatus,
      };
    });
  };

  const dots = createProgressDots();
  // Guía circular: desde el primer día visible hasta hoy.
const lastConnectedIndex = Math.min(
  totalDots - 1,
  Math.max(-1, cycleData.currentDay - wheelOffset - 1)
);

const guidePath = lastConnectedIndex > 0
  ? `M ${dots[0].x} ${dots[0].y}
     A ${radius} ${radius} 0
     ${lastConnectedIndex > totalDots / 2 ? 1 : 0} 1
     ${dots[lastConnectedIndex].x} ${dots[lastConnectedIndex].y}`
  : null;
  const changedDaySet = useMemo(() => new Set(recentlyChangedDays), [recentlyChangedDays]);
  const wheelRotationDegrees = (wheelOffset * 360) / totalDots;

  const rotationRadians = (-wheelRotationDegrees * Math.PI) / 180;
  const cosRotation = Math.cos(rotationRadians);
  const sinRotation = Math.sin(rotationRadians);

  const rotatePoint = useCallback(
    (x, y) => {
      const dx = x - center;
      const dy = y - center;

      return {
        x: center + dx * cosRotation - dy * sinRotation,
        y: center + dx * sinRotation + dy * cosRotation,
      };
    },
    [center, cosRotation, sinRotation]
  );


  const stepAngleRadians = (2 * Math.PI) / totalDots;
  const dragDistancePerStep = ((2 * Math.PI * radius) / totalDots) * 0.8;
const dragStartThreshold = dragDistancePerStep * 0.14;
  const getLocalSvgPoint = useCallback(
  (event) => {
    if (!circleRef.current) return null;

    const rect = circleRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    const clientX = event.clientX;
    const clientY = event.clientY;

    if (clientX == null || clientY == null) return null;

    return {
      x: ((clientX - rect.left) / rect.width) * viewBoxSize,
      y: ((clientY - rect.top) / rect.height) * viewBoxSize,
      clientX,
      clientY,
      rect,
    };
  },
  [viewBoxSize]
);
const buildWheelDragState = useCallback(
  (event) => {
    const point = getLocalSvgPoint(event);
    if (!point) return null;

    return {
      pointerId: event.pointerId,
      startOffset: wheelOffset,
      lastX: point.x,
      lastY: point.y,
      accumulatedDrag: 0,
      moved: false,
    };
  },
  [getLocalSvgPoint, wheelOffset]
);


const resetWheelDrag = useCallback(() => {
  wheelDragRef.current = {
    pointerId: null,
    startOffset: 0,
    lastX: 0,
    lastY: 0,
    accumulatedDrag: 0,
    moved: false,
  };
}, []);
  const seamAngle = -Math.PI / 2 - stepAngleRadians / 2;

// Línea real del separador
const seamInnerRadius = radius - 20;
const seamOuterRadius = radius + 16;
const seamStartX = center + seamInnerRadius * Math.cos(seamAngle);
const seamStartY = center + seamInnerRadius * Math.sin(seamAngle);
const seamEndX = center + seamOuterRadius * Math.cos(seamAngle);
const seamEndY = center + seamOuterRadius * Math.sin(seamAngle);

// Zona más ancha que actúa como "puerta" visual.
// Se dibuja por encima de los puntos para que parezca que pasan por debajo.
const seamGateInnerRadius = radius - 28;
const seamGateOuterRadius = radius + 24;
const seamGateStartX = center + seamGateInnerRadius * Math.cos(seamAngle);
const seamGateStartY = center + seamGateInnerRadius * Math.sin(seamAngle);
const seamGateEndX = center + seamGateOuterRadius * Math.cos(seamAngle);
const seamGateEndY = center + seamGateOuterRadius * Math.sin(seamAngle);
  


  const handleDotClick = useCallback((dot, event) => {
  event.stopPropagation();

  if (!circleRef.current) {
    setActivePoint(null);
    return;
  }

  const placeholderRecord = dot.canShowPlaceholder && dot.isoDate
    ? {
        id: `placeholder-${dot.isoDate}`,
        isoDate: dot.isoDate,
        cycleDay: dot.day,
        fertility_symbol: null,
        mucus_sensation: '',
        mucusSensation: '',
        mucus_appearance: '',
        mucusAppearance: '',
        observations: '',
        temperature_chart: null,
        displayTemperature: null,
        ignored: false,
        peakStatus: dot.peakStatus,
        peak_marker: dot.peakStatus === 'P' ? 'peak' : null,
      }
    : null;

  const targetRecord = dot.record
    ? {
        ...dot.record,
        cycleDay: dot.record.cycleDay ?? dot.day,
        peakStatus: dot.peakStatus,
        peak_marker:
          dot.record.peak_marker ?? (dot.peakStatus === 'P' ? 'peak' : null),
      }
    : placeholderRecord;

  if (targetRecord && currentPeakIsoDate && targetRecord.isoDate === currentPeakIsoDate) {
    targetRecord.peak_marker = 'peak';
    targetRecord.peakStatus = targetRecord.peakStatus || 'P';
  }

  if (!targetRecord) {
    setActivePoint(null);
    return;
  }

  if (resolvedActivePoint?.isoDate && targetRecord.isoDate === resolvedActivePoint.isoDate) {
    return;
  }

  if (!resolvedActivePoint) pendingDetailReveal.current = true;
  setActivePoint(targetRecord);
}, [currentPeakIsoDate, resolvedActivePoint]);

// Navegación por días consecutivos de este ciclo sin abrir fechas futuras.
const changeExpandedDetailDay = useCallback((step) => {
  if (!resolvedActivePoint?.isoDate || !cycleStartDate) return;
  const targetDate = addDays(parseISO(resolvedActivePoint.isoDate), step);
  const targetDay = differenceInDays(targetDate, cycleStartDate) + 1;
  if (!Number.isFinite(targetDay) || targetDay < 1 || targetDay > cycleData.currentDay) return;
  const iso = format(targetDate, 'yyyy-MM-dd');
  const record = recordsByDay.get(targetDay) ?? null;
  handleDotClick({
    day: targetDay,
    isoDate: iso,
    record,
    canShowPlaceholder: !record,
    peakStatus: peakStatuses[iso] || null,
  }, { stopPropagation() {} });
}, [resolvedActivePoint?.isoDate, cycleStartDate, cycleData.currentDay, recordsByDay, handleDotClick, peakStatuses]);

const handleDotPointerDown = useCallback(
  (event) => {
    suppressDotClickRef.current = false;

    if (!hasOverflow) return;
    if (event.button !== undefined && event.button !== 0) return;

    const nextDragState = buildWheelDragState(event);
    if (!nextDragState) return;

    event.stopPropagation();

    wheelDragRef.current = nextDragState;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  },
  [buildWheelDragState, hasOverflow]
);

const handleDotPointerMove = useCallback(
  (event) => {
    if (!hasOverflow) return;

    const drag = wheelDragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    const point = getLocalSvgPoint(event);
    if (!point) return;

    event.preventDefault();

    const deltaX = point.x - drag.lastX;
    const deltaY = point.y - drag.lastY;
    drag.lastX = point.x;
    drag.lastY = point.y;

    const currentAngle = Math.atan2(point.y - center, point.x - center);
    const tangentX = -Math.sin(currentAngle);
    const tangentY = Math.cos(currentAngle);

    const projectedDelta = deltaX * tangentX + deltaY * tangentY;
    drag.accumulatedDrag += projectedDelta;

    if (!drag.moved && Math.abs(drag.accumulatedDrag) >= dragStartThreshold) {
      drag.moved = true;
      suppressDotClickRef.current = true;
    }

    const steppedDelta =
      drag.accumulatedDrag > 0
        ? Math.floor(drag.accumulatedDrag / dragDistancePerStep)
        : Math.ceil(drag.accumulatedDrag / dragDistancePerStep);

    const nextOffset = clampOffset(drag.startOffset - steppedDelta);

    setWheelOffset((previous) => (previous === nextOffset ? previous : nextOffset));
  },
  [center, clampOffset, dragDistancePerStep, dragStartThreshold, getLocalSvgPoint, hasOverflow]
);

const handleDotPointerUp = useCallback(
  (event) => {
    const drag = wheelDragRef.current;

    if (hasOverflow && drag.pointerId !== event.pointerId) return;

    event.stopPropagation();

    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {}

    resetWheelDrag();
  },
  [hasOverflow, resetWheelDrag]
);
const handleDotTap = useCallback(
  (dot, event) => {
    event.stopPropagation();
    if (suppressDotClickRef.current) {
      suppressDotClickRef.current = false;
      return;
    }

    handleDotClick(dot, event);
  },
  [handleDotClick]
);

const handleDotPointerCancel = useCallback(
  (event) => {
    const drag = wheelDragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {}

    resetWheelDrag();
  },
  [resetWheelDrag]
);
const handleRingPointerDown = useCallback(
  (event) => {
    if (!hasOverflow) return;
    if (event.button !== undefined && event.button !== 0) return;

    const nextDragState = buildWheelDragState(event);
    if (!nextDragState) return;

    ringDragActiveRef.current = true;
    suppressDotClickRef.current = false;
    wheelDragRef.current = nextDragState;

    event.currentTarget.setPointerCapture?.(event.pointerId);
  },
  [buildWheelDragState, hasOverflow]
);

const handleRingPointerMove = useCallback(
  (event) => {
    if (!hasOverflow) return;
    if (!ringDragActiveRef.current) return;

    const drag = wheelDragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    const point = getLocalSvgPoint(event);
    if (!point) return;

    event.preventDefault();

    const deltaX = point.x - drag.lastX;
    const deltaY = point.y - drag.lastY;
    drag.lastX = point.x;
    drag.lastY = point.y;

    const currentAngle = Math.atan2(point.y - center, point.x - center);
    const tangentX = -Math.sin(currentAngle);
    const tangentY = Math.cos(currentAngle);

    const projectedDelta = deltaX * tangentX + deltaY * tangentY;
    drag.accumulatedDrag += projectedDelta;

    if (!drag.moved && Math.abs(drag.accumulatedDrag) >= dragStartThreshold) {
      drag.moved = true;
      suppressDotClickRef.current = true;
    }

    const steppedDelta =
      drag.accumulatedDrag > 0
        ? Math.floor(drag.accumulatedDrag / dragDistancePerStep)
        : Math.ceil(drag.accumulatedDrag / dragDistancePerStep);

    const nextOffset = clampOffset(drag.startOffset - steppedDelta);

    setWheelOffset((previous) => (previous === nextOffset ? previous : nextOffset));
  },
  [center, clampOffset, dragDistancePerStep, dragStartThreshold, getLocalSvgPoint, hasOverflow]
);

const handleRingPointerUp = useCallback(
  (event) => {
    if (!ringDragActiveRef.current) return;

    const drag = wheelDragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {}

    ringDragActiveRef.current = false;
    resetWheelDrag();
  },
  [resetWheelDrag]
);

const handleRingPointerCancel = useCallback(
  (event) => {
    if (!ringDragActiveRef.current) return;

    const drag = wheelDragRef.current;
    if (drag.pointerId !== event.pointerId) return;

    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }
    } catch {}

    ringDragActiveRef.current = false;
    resetWheelDrag();
  },
  [resetWheelDrag]
);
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
    className="flex min-w-0 flex-col items-stretch justify-between gap-2 rounded-2xl border border-rose-100/70 bg-white/90 px-3 py-3 text-left shadow-[0_6px_18px_rgba(104,72,86,0.08)] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/70"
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

    <span className="break-words text-2xl font-semibold leading-tight tabular-nums text-slate-800">
      {value ?? '—'}
    </span>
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
    const handleToggleRelations = useCallback(
  (isoDate) => {
    if (!isoDate) return;

    setActivePoint((prev) => {
      if (!prev || prev.isoDate !== isoDate) return prev;

      const nextValue = !(prev.had_relations ?? prev.hadRelations ?? false);

      return {
        ...prev,
        had_relations: nextValue,
        hadRelations: nextValue,
      };
    });

    onToggleRelations(isoDate);
  },
  [onToggleRelations]
);
  const statusTone = cycleStatusSummary
    ? getCycleStatusTone(cycleStatusSummary.status)
    : getCycleStatusTone(null);

  return (
    <div className="relative flex flex-col space-y-2">
      {/* Fecha y acciones en dos filas, con el menú integrado en la cabecera. */}
      <motion.div
        className="relative z-20 pt-4 pb-1 text-center flex-shrink-0"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <div className="relative">
        <h1 ref={dateHeadingRef} className={cn('mb-3 font-semibold leading-snug tracking-tight text-titulo', bluetoothEnabled
          ? 'relative mr-12 h-[33px] overflow-hidden text-2xl sm:h-[35.75px] sm:text-[26px]'
          : 'text-2xl sm:text-[26px]')}>
          <span className={bluetoothEnabled ? 'absolute left-1/2 inline-block w-max whitespace-nowrap' : undefined}
            style={bluetoothEnabled ? { transform: `translateX(-50%) scale(${dateScale})` } : undefined}>
          {new Date().toLocaleDateString('es-ES', {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
          })}
          </span>
        </h1>
        {bluetoothEnabled && <div className="absolute -top-1 right-0"><DashboardBluetoothStatus /></div>}
        </div>
        <div className="grid grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-2">
        <div className="flex h-8 w-12 items-center justify-center"><CycleAvailabilityIndicator /></div>
        <div className="flex min-w-0 items-center justify-center gap-2">
            <button
              type="button"
              onClick={onEditStartDate}
              className="inline-flex items-center gap-2 rounded-fulltext-sm font-medium text-subtitulo shadow-[0_2px_6px_rgba(216,92,112,0.04)] transition-colors focus:outline-none focus:ring-2 focus:ring-rose-300 focus:ring-offset-2 focus:ring-offset-transparent hover:bg-white"
              title="Editar fecha de inicio del ciclo"
            >
              <Edit className="w-4 h-4" />
              {`Ciclo actual`}
            </button>
            {cycleData?.postpartumMode && (
              <Badge
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-rose-200 bg-rose-50 p-0 text-rose-600 hover:bg-rose-50"
                aria-label="Modo postparto activado"
                title="Modo postparto activado"
              >
                <Baby className="h-4 w-4" aria-hidden="true" />
              </Badge>
            )}
          </div>
          <div aria-hidden="true" />
        </div>
      </motion.div>

      {/* Contenedor principal con flex-grow para usar todo el espacio disponible */}
        <motion.div
        className="px-4 flex-grow flex flex-col justify-start mt-0"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, delay: 0.1 }}
      >
        {/* Tarjeta SOLO para el círculo + navegación */}
        
        <div className="relative overflow-hidden rounded-[75px] px-4 pt-3 pb-1 mb-0">
        <div className="pointer-events-none absolute inset-0">
        {/* halo desde arriba como antes */}
        <div className="absolute inset-0 " />
        {/* degradado sutil desde abajo para que no quede plano-blanco */}
        <div className="absolute inset-x-0 bottom-0 h-1/2 " />
        </div>
        <div className="relative text-center flex-shrink-0">
          {/* Círculo de progreso redimensionado */}
          <div className="mb-0">
          <motion.div
  ref={circleRef}
  className="relative mx-auto flex items-center justify-center mb-3 drop-shadow-[0_15px_35px_rgba(221,86,101,0.22)] aspect-square w-full"
  style={{ maxWidth: viewBoxSize, touchAction: 'pan-y' }}
  initial={{ opacity: 0 }}
  animate={{ opacity: 1 }}
  transition={{ duration: 0.18, ease: 'easeOut' }}
  onWheel={handleWheelScroll}
>
  
            <svg
              className="block w-full h-full wheel-no-tap"
              viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
              preserveAspectRatio="xMidYMid meet"
              onClick={() => {
                if (suppressDotClickRef.current) {
                  suppressDotClickRef.current = false;
                  return;
                }
                setActivePoint(null);
              }}
            >
              <defs>
                <pattern id="spotting-pattern-dashboard" patternUnits="userSpaceOnUse" width="6" height="6">
                  <rect width="6" height="6" fill="#fb7185" />
                  <circle cx="3" cy="3" r="1.5" fill="rgba(255,255,255,0.85)" />
                </pattern>
                <filter id="dotShadow" x="-30%" y="-30%" width="160%" height="160%" colorInterpolationFilters="sRGB">
                <feDropShadow dx="0" dy="0.8" stdDeviation="0.8" floodColor="#000" floodOpacity="0.22" />
              </filter>
              <filter id="whiteSymbolShadow">
  <feDropShadow dx="0" dy="0.5" stdDeviation="0.8" floodColor="rgba(189,16,44,0.3)" />
</filter>

  <filter id="activePointHighlight">
    <feDropShadow dx="0" dy="-1" stdDeviation="0.5" floodColor="rgba(255,255,255,0.7)" floodOpacity="1" />
  </filter>
  

  <filter id="bevel">
    <feFlood floodColor="rgba(255,255,255,0.4)" result="top"/>
    <feFlood floodColor="rgba(0,0,0,0.2)" result="bottom"/>
    <feMerge>
      <feMergeNode in="top"/>
      <feMergeNode in="bottom"/>
      <feMergeNode/>
    </feMerge>
  </filter>
                  </defs>

              {/* Círculo base sutil */}

              <circle
  cx={center}
  cy={center}
  r={radius}
  fill="transparent"
  stroke="transparent"
  strokeWidth={115}
  pointerEvents={hasOverflow ? 'stroke' : 'none'}
  onPointerDown={handleRingPointerDown}
  onPointerMove={handleRingPointerMove}
  onPointerUp={handleRingPointerUp}
  onPointerCancel={handleRingPointerCancel}
  style={{
    touchAction: hasOverflow ? 'none' : 'auto',
    cursor: hasOverflow ? 'grab' : 'default',
  }}
/>

  {/* Puntos de progreso */}
  <motion.g
  transition={{ type: 'tween', duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
  initial={false}
  animate={hasInitializedWheelRef.current ? { rotate: -wheelRotationDegrees } : false}
  style={{
    transformOrigin: 'center',
    transformBox: 'view-box',
    willChange: 'transform' // hint a la GPU
  }}
>
{/* Guía de los días transcurridos */}
{guidePath && (
  <path
    d={guidePath}
    fill="none"
    stroke="rgba(216,92,112,0.20)"
    strokeWidth={2.5}
    strokeLinecap="round"
    pointerEvents="none"
  />
)}
                {dots.map((dot, index) => (
  <g key={index}>
    <circle
      cx={dot.x}
      cy={dot.y}
      r={dot.isToday ? 18 : 16}
      fill="transparent"
      pointerEvents="all"
      onPointerDown={handleDotPointerDown}
      onPointerMove={handleDotPointerMove}
      onPointerUp={handleDotPointerUp}
      onPointerCancel={handleDotPointerCancel}
      onClick={(e) => handleDotTap(dot, e)}
      style={{
        cursor: hasOverflow ? 'grab' : 'pointer',
        touchAction: hasOverflow ? 'none' : 'auto',
      }}
    />

    <motion.circle
      cx={dot.x}
      cy={dot.y}
      r={dot.isToday ? 12 : 11}
      fill={
  dot.colors.pattern ||
  (dot.colors.main === 'transparent' || !dot.isActive
    ? '#F0F1F3'
    : dot.colors.main)
}
      stroke={
  dot.record?.fertility_symbol === 'white' && !dot.isToday
    ? 'rgba(251,113,133,0.85)'
    : dot.colors.border && dot.colors.border !== 'none'
      ? dot.colors.border
      : 'rgba(255,255,255,0.3)'
}
      strokeWidth={
  dot.colors.border && dot.colors.border !== 'none'
    ? (
        dot.isToday
          ? 2.2
          : dot.record?.fertility_symbol === 'white'
            ? 2.1
            : 1.2
      )
    : 0
}
      filter={
        dot.record?.fertility_symbol === 'white'
          ? 'url(#whiteSymbolShadow)'
          : dot.isActive
          ? 'url(#dotShadow)'
          : undefined
      }
      strokeLinecap="round"
      initial={false}
      whileTap={
        prefersReducedMotion || !hasInitializedWheelRef.current
          ? undefined
          : {
              y: 2,
              scale: 0.75,
              opacity: 0.95,
              transition: { duration: 0.08, ease: 'easeOut' },
            }
      }
      style={{ pointerEvents: 'none' }}
    />

    {dot.isSelected && (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={dot.isToday ? 14.8 : 13.8}
        fill="none"
        stroke="rgba(244,63,94,0.95)"
        strokeWidth={2.2}
        style={{
          pointerEvents: 'none',
          filter: 'drop-shadow(0 0 4px rgba(244,63,94,0.28))',
        }}
      />
    )}

    {dot.isToday && (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={dot.isSelected ? 18 : 16.5}
        fill="none"
        stroke="rgba(244,63,94,0.55)"
        strokeWidth={2.2}
        className="animate-pulse"
        style={{ pointerEvents: 'none' }}
      />
    )}

    {!prefersReducedMotion && changedDaySet.has(dot.day) && (
      <motion.g
        key={`dot-splash-${dot.day}`}
        pointerEvents="none"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{ transformOrigin: `${dot.x}px ${dot.y}px` }}
      >
        <motion.circle
          cx={dot.x}
          cy={dot.y - 12}
          r={4}
          fill={dot.colors.main}
          initial={{ y: -18, scale: 0.5, opacity: 0 }}
          animate={{
            y: [-18, 0, 2],
            scale: [0.5, 1.05, 0.8],
            opacity: [0, 1, 0],
          }}
          transition={{
            duration: 0.6,
            ease: 'easeOut',
            times: [0, 0.6, 1],
          }}
        />

        <motion.circle
          cx={dot.x}
          cy={dot.y}
          r={dot.isToday ? 12 : 10}
          stroke={
            dot.colors.border === 'none'
              ? dot.colors.main
              : dot.colors.border || dot.colors.main
          }
          strokeWidth={2}
          fill="none"
          initial={{ scale: 0.5, opacity: 0.9 }}
          animate={{ scale: 1.4, opacity: 0 }}
          transition={{
            duration: 0.55,
            ease: [0.16, 1, 0.3, 1],
            delay: 0.05,
          }}
        />

        <motion.circle
          cx={dot.x}
          cy={dot.y}
          r={dot.isToday ? 14 : 12}
          stroke={
            dot.colors.border === 'none'
              ? dot.colors.main
              : dot.colors.border || dot.colors.main
          }
          strokeWidth={1.5}
          fill="none"
          initial={{ scale: 0.6, opacity: 0.6 }}
          animate={{ scale: 1.9, opacity: 0 }}
          transition={{
            duration: 0.9,
            ease: 'easeOut',
            delay: 0.1,
          }}
        />
      </motion.g>
    )}
  </g>
))}
</motion.g>


              {dots.map((dot, index) => {
                if (!dot.peakStatus) {
                  return null;
                }

                const { x: labelX, y: labelY } = rotatePoint(dot.x, dot.y);

if (dot.peakStatus === 'P') {
  return (
    <g key={`peak-${index}`} pointerEvents="none">
      <line
        x1={labelX - 4}
        y1={labelY - 4}
        x2={labelX + 4}
        y2={labelY + 4}
        stroke="rgba(255,255,255,0.96)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1={labelX + 4}
        y1={labelY - 4}
        x2={labelX - 4}
        y2={labelY + 4}
        stroke="rgba(255,255,255,0.96)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1={labelX - 4}
        y1={labelY - 4}
        x2={labelX + 4}
        y2={labelY + 4}
        stroke="#db2777"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1={labelX + 4}
        y1={labelY - 4}
        x2={labelX - 4}
        y2={labelY + 4}
        stroke="#db2777"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </g>
  );
}
                return (
                  <text x={labelX} 
                  y={labelY + 4} 
                  textAnchor="middle" 
                  fontSize="12" 
                  fontWeight="800" 
                  fill="#7f1d1d" 
                  style={{ pointerEvents: 'none' }}>
                  {dot.peakStatus}
                </text>
                );
              })}
                            {hasOverflow && (
                <g pointerEvents="none">


                  {/* Línea principal del límite visible */}
                  <line
                    x1={seamStartX}
                    y1={seamStartY}
                    x2={seamEndX}
                    y2={seamEndY}
                    stroke="rgba(244,63,94,0.72)"
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />

                  <circle
                    cx={seamStartX}
                    cy={seamStartY}
                    r={2.4}
                    fill="rgba(244,63,94,0.7)"
                  />
                  <circle
                    cx={seamEndX}
                    cy={seamEndY}
                    r={2.4}
                    fill="rgba(244,63,94,0.7)"
                  />
                </g>
              )}
            
            </svg>
            
            
{/* Círculo central interactivo */}
<div className="absolute inset-0 flex items-center justify-center pointer-events-none">
  <div
    className="pointer-events-none"
    style={{
      width: `${((radius - 28) * 2 / viewBoxSize) * 100}%`,
      height: `${((radius - 28) * 2 / viewBoxSize) * 100}%`,
      filter: 'drop-shadow(0 6px 16px rgba(190,81,111,0.10))',
    }}
  >
    <button
      type="button"
      aria-label={`${centralActionLabel} de hoy, día ${cycleData.currentDay} del ciclo`}
onClick={(event) => {
  event.stopPropagation();

  if (todayRecord) {
    onEdit(todayRecord);
  } else {
    onAddRecord();
  }
}}
      style={{
        clipPath: 'circle(50%)',
        touchAction: 'pan-y',
        background:
          'radial-gradient(ellipse at 35% 23%, #FFF8FA 0%, #FCE9EF 58%, #F7D9E3 100%)',
        boxShadow:
          'inset 0 1px 2px rgba(255,255,255,0.9)',
      }}
      
className="
  pointer-events-auto relative
  flex h-full w-full flex-col
  items-center justify-center gap-1.5
  overflow-hidden rounded-full
  border border-[#efd0da]
  p-0
  text-fertiliapp-fuerte
  cursor-pointer select-none
  transition-transform duration-150 ease-out
  active:scale-95 active:duration-0
  before:pointer-events-none
  before:absolute before:inset-0
  before:rounded-full
  before:bg-[var(--color-fertiliapp-fuerte)]
  before:opacity-0
  active:before:opacity-10
  motion-reduce:transition-none
  motion-reduce:active:scale-100
  focus-visible:outline-none
  focus-visible:ring-2
  focus-visible:ring-inset
  focus-visible:ring-fertiliapp-fuerte
"

    >
      
{/* Ondas de confirmación de guardado */}
{visibleSavePulse !== null && !prefersReducedMotion && (
  <svg
    key={visibleSavePulse}
    viewBox="0 0 216 216"
    className="pointer-events-none absolute inset-0 h-full w-full"
    aria-hidden="true"
  >
    <motion.circle
      cx={108}
      cy={108}
      fill="none"
      stroke="#d95676"
      strokeWidth={1.6}
      initial={{ r: 8, opacity: 0 }}
      animate={{
        r: 120,
        opacity: [0, 0.42, 0],
      }}
      transition={{
        duration: 1.2,
        ease: 'easeOut',
        opacity: {
          duration: 1.2,
          times: [0, 0.23, 1],
        },
      }}
    />

    <motion.circle
      cx={108}
      cy={108}
      fill="none"
      stroke="#e18ca5"
      strokeWidth={1.2}
      initial={{ r: 8, opacity: 0 }}
      animate={{
        r: 120,
        opacity: [0, 0.32, 0],
      }}
      transition={{
        duration: 1.05,
        delay: 0.15,
        ease: 'easeOut',
      }}
      onAnimationComplete={() => {
        setVisibleSavePulse((current) =>
          current === visibleSavePulse ? null : current
        );
      }}
    />
  </svg>
)}

{/* Número y título del día */}
<span className="relative z-10 flex translate-y-1.5 flex-col items-center gap-1.5">
  <span className="text-[clamp(2.75rem,17vw,3.75rem)] font-semibold leading-none tabular-nums">
    {cycleData.currentDay}
  </span>

  <span className="text-[13px] font-medium uppercase tracking-wide">
    DÍA DEL CICLO
  </span>
</span>

{/* Indicadores de datos registrados hoy */}
<span className="relative z-10 flex h-5 shrink-0 translate-y-1.5 items-center justify-center gap-2.5">
  {hasTodayTemperature && (
    <Thermometer
      className="h-4 w-4 text-temp"
      aria-label="Temperatura registrada"
    />
  )}

  {hasTodaySensation && (
    <Droplets
      className="h-4 w-4 text-sensacion"
      aria-label="Sensación registrada"
    />
  )}

  {hasTodayAppearance && (
    <Circle
      className="h-4 w-4 text-apariencia"
      aria-label="Apariencia registrada"
    />
  )}
</span>

{/* Acción principal en posición estable */}
<span className="relative z-10 mt-1 flex h-7 shrink-0 items-center justify-center gap-0.5 text-[13px] font-semibold">
  <span className="flex h-6 w-6 items-center justify-center 0">
    {todayRecord ? (
      <Edit className="h-3.5 w-3.5" aria-hidden="true" />
    ) : (
      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
    )}
  </span>

  {centralActionLabel}
</span>

    </button>
  </div>
</div>


          </motion.div>
          

          {hasOverflow && (
            <div ref={daySelectorRef} className="flex h-[40px] items-center justify-center">
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  className="p-2 rounded-full text-fertiliapp-fuerte shadow-xs transition hover:border hover:bg-fertiliapp-fuerte/20"
                  onClick={() => changeOffset(-1)}
                  disabled={wheelOffset === 0}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex flex-col items-center gap-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-fertiliapp-fuerte">
                      Día {wheelOffset + 1}
                    </span>
                    <span className="text-xs text-fertiliapp-fuerte">•</span>
                    <span className="text-xs font-medium text-fertiliapp-fuerte">
                      Día {Math.min(wheelOffset + totalDots, totalCycleDays)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={maxOffset}
                    value={wheelOffset}
                    onChange={(event) => setWheelOffset(clampOffset(Number(event.target.value)))}
                    className="w-40 range-fertiliapp"
                  />
                </div>
                <button
                  type="button"
                  className="p-2 rounded-full text-fertiliapp-fuerte shadow-xs transition hover:border hover:bg-fertiliapp-fuerte/20"
                  onClick={() => changeOffsetRaf(1)}
                  disabled={wheelOffset === maxOffset}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
    </div>
  </div>
</div>

    <AnimatePresence initial={false}>
      {resolvedActivePoint && activePointDetails && (
        <motion.div
          key="day-detail"
          className="-mx-4 overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.22, 1, 0.36, 1] }}
          onAnimationComplete={revealDetailIfNeeded}
        >
          <div className="pt-3 pb-1">
            <div ref={activeDetailPanelRef} onClick={(event) => event.stopPropagation()}>
  <DayDetail
    isoDate={resolvedActivePoint.isoDate}
    cycleDay={resolvedActivePoint.cycleDay ?? null}
    details={activePointDetails}
    peakStatus={peakStatuses[resolvedActivePoint.isoDate] || resolvedActivePoint.peakStatus || null}
    existingPeakIsoDate={currentPeakIsoDate}
    isPeakDay={Boolean(
      resolvedActivePoint.peak_marker === 'peak' ||
      peakStatuses[resolvedActivePoint.isoDate] === 'P'
    )}
    onClose={() => setActivePoint(null)}
    canPreviousDay={Boolean(cycleStartDate && resolvedActivePoint?.isoDate && differenceInDays(parseISO(resolvedActivePoint.isoDate), cycleStartDate) > 0)}
    canNextDay={Boolean(cycleStartDate && resolvedActivePoint?.isoDate && differenceInDays(parseISO(resolvedActivePoint.isoDate), cycleStartDate) + 1 < cycleData.currentDay)}
    onPreviousDay={() => changeExpandedDetailDay(-1)}
    onNextDay={() => changeExpandedDetailDay(1)}
    onEdit={onEdit}
    onLoadMeasurements={onLoadMeasurements}
    onSaveMeasurements={onSaveMeasurements}
    onSaveMucus={onSaveMucus}
    onSaveDetails={onSaveDetails}
    onTemperatureSheetOpenChange={setTemperatureSheetOpen}
    onAdd={handleAddFromDetailPanel}
    onDelete={onDeleteRecord}
    onToggleRelations={handleToggleRelations}
    onTogglePeak={onTogglePeak}
  />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>

    {cycleStatusSummary && showDailyStatusCard && (
      <motion.button
          type="button"
          onClick={onOpenCycleStatus}
          aria-label="Abrir gráfica con interpretación"
          className={cn(
            '-mx-4 mb-2 mt-5 block w-auto rounded-3xl border p-3 text-left shadow-[0_6px_18px_rgba(104,72,86,0.08)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
            statusTone.button
          )}
        >
          <div className="flex gap-3">
            <span
              aria-hidden="true"
              className={cn('mt-1 w-0.5 shrink-0 rounded-full opacity-80', statusTone.accent)}
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={cn('text-[11px] font-medium uppercase tracking-wide', statusTone.title)}>
                  Estado del día
                </span>

                <div className="flex shrink-0 items-center gap-1">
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

              <p className={cn('mt-2 break-words text-[15px] font-semibold leading-snug', statusTone.label)}>
                {cycleStatusSummary.headline}
              </p>

              <p className={cn('mt-0.5 break-words text-[13px] leading-snug', statusTone.body)}>
                {cycleStatusSummary.body}
              </p>
            </div>
          </div>
        </motion.button>
    )}

    <motion.div
          className="-mx-4 mt-2 grid grid-cols-2 items-stretch gap-3"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.06 }}
        >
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
        </motion.div>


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
  const { preferences } = useAuth();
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
  const [centralSavePulse, setCentralSavePulse] = useState(0);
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
    await addOrUpdateDataPoint(payload, record, currentCycle?.id);
  }, [currentCycle?.data, currentCycle?.id, buildDashboardRecordPayload, addOrUpdateDataPoint]);
  const saveDayMeasurements = useCallback(async (record, measurements, operation) => {
    const isoDate = record?.isoDate || operation?.isoDate;
    const existing = currentCycle?.data?.find((item) => item.isoDate === isoDate) || null;
    const payload = buildDashboardRecordPayload(isoDate, { measurements, measurementsComplete: true, ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}) });
    await addOrUpdateDataPoint(payload, existing, currentCycle?.id);
  }, [buildDashboardRecordPayload, addOrUpdateDataPoint, currentCycle?.id, currentCycle?.data]);
  const saveDayQuickEdit = useCallback(async (isoDate, values) => {
    const record = currentCycle?.data?.find((item) => item.isoDate === isoDate) || null;
    await addOrUpdateDataPoint(buildDashboardRecordPayload(isoDate, { ...values, measurementsComplete: false }), record, currentCycle?.id);
  }, [buildDashboardRecordPayload, addOrUpdateDataPoint, currentCycle?.id, currentCycle?.data]);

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

    try {
      if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
      await addOrUpdateDataPoint(payload, existingRecord);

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
  [addOrUpdateDataPoint, buildDashboardRecordPayload, currentCycle?.data, toast, loadDayMeasurements]
);

const handleTogglePeakFromDashboard = useCallback(
  async ({ isoDate, peakMode }) => {
    if (!isoDate) return;

    const existingRecord =
      currentCycle?.data?.find((record) => record.isoDate === isoDate) || null;

    const payload = buildDashboardRecordPayload(isoDate, {
      peak_marker: peakMode === 'remove' ? null : 'peak',
    });

    try {
      if (existingRecord?.id) payload.measurements = await loadDayMeasurements(existingRecord);
        await addOrUpdateDataPoint(payload, existingRecord);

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
  [addOrUpdateDataPoint, buildDashboardRecordPayload, currentCycle?.data, toast, loadDayMeasurements]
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
    await addOrUpdateDataPoint(data, editingRecord);

const isToday =
  data.isoDate === format(new Date(), 'yyyy-MM-dd');

const existingRecord = currentCycle?.data?.some(
  (record) =>
    record.isoDate === data.isoDate &&
    record.id &&
    !String(record.id).startsWith('placeholder-')
);

const symbol =
  data.fertility_symbol ?? data.fertilitySymbol;

const hasContent = Boolean(
  data.measurements?.some(hasMeasurementTemperature) ||
  String(data.mucusSensation ?? data.mucus_sensation ?? '').trim() ||
  String(data.mucusAppearance ?? data.mucus_appearance ?? '').trim() ||
  String(data.observations ?? '').trim() ||
  (symbol && symbol !== 'none') ||
  data.had_relations ||
  data.hadRelations ||
  data.peak_marker === 'peak'
);

if (
  isToday &&
  !keepFormOpen &&
  (existingRecord || hasContent)
) {
  setCentralSavePulse((previous) => previous + 1);
}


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
        differenceInDays(startOfDay(new Date()), parseISO(currentCycle.startDate)) + 1
      );
    } catch (error) {
      console.error('Error calculating current day:', error);
      return null;
    }
  }, [currentCycle?.startDate]);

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

    const today = startOfDay(new Date());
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
  }, [currentCycle?.data, currentCycle?.startDate]);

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
  centralSavePulse={centralSavePulse}
  cycleData={{ ...currentCycle, currentDay, records: currentCycle.data }}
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
  onAddRecord={() => {
    setEditingRecord(null);
    setFocusedField(null);
    setInitialSectionKey(null);
    setShowForm(true);
  }}
  handleOpenCpmDialog={handleOpenCpmDialog}
  handleOpenT8Dialog={handleOpenT8Dialog}
  cpmMetric={cpmMetric}
  t8Metric={t8Metric}
  cycleStatusSummary={cycleStatusSummary}
  showDailyStatusCard={preferences?.showDailyStatusCard ?? true}
  onOpenCycleStatus={handleOpenCycleStatusChart}
  isDetailInteractionModalOpen={showForm}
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
          className="bg-transparent border-none p-0 text-gray-800 w-[96vw] max-w-2xl h-[92dvh] max-h-[92dvh] overflow-hidden shadow-none"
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
