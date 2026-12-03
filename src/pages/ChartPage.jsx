import HiddenTemperatureIndicator, { hasHiddenTemperatures } from '@/components/chartElements/HiddenTemperatureIndicator';
import ChartCustomizationSheet, { ChartDisplaySheetFrame } from '@/components/chartElements/ChartCustomizationSheet';
import { getChartVisibleDays, normalizeChartDisplayConfig } from '@/chart/core/chartDisplayConfig';
import ObservationsQuickEditSheet from '@/components/ObservationsQuickEditSheet';
import SymbolQuickEditSheet from '@/components/SymbolQuickEditSheet';
import { getRelationsToastMessage, getPeakDayToastMessage } from '@/lib/recordToastMessages';
import React, {
  useState,
  useLayoutEffect,
  useRef,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import FertilityChart from '@/components/FertilityChart';
import useChartSurfaceGeometry from '@/hooks/useChartSurfaceGeometry';
import PhaseEducationSheet from '@/components/chartElements/PhaseEducationSheet';
import InterpretationSettingsDialog from '@/components/InterpretationSettingsDialog';
import { useCycleData } from '@/hooks/useCycleData';
import MucusQuickEditSheet from '@/components/MucusQuickEditSheet';
import TemperatureMeasurementsSheet from '@/components/TemperatureMeasurementsSheet';
import { loadRecordMeasurements, measurementPayloadForRecord, measurementsFromRecord } from '@/lib/temperatureMeasurements';
import { useFertilityCalculatorsEditor } from '@/hooks/useFertilityCalculatorsEditor';
import { differenceInDays, format, parseISO, startOfDay } from 'date-fns';
import generatePlaceholders from '@/lib/generatePlaceholders';
import {
  AlertTriangle,
  Baby,
  CalendarDays,
  Check,
  CheckCircle2,
  CirclePlus,
  Heart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import MainLayout from '@/components/layout/MainLayout';
import DataEntryForm from '@/components/DataEntryForm';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import NewCycleDialog from '@/components/NewCycleDialog';
import FertilityCalculatorsEditorDialogs from '@/components/FertilityCalculatorsEditorDialogs';
import { useToast } from '@/components/ui/use-toast';
import {
  computeCpmCandidateFromCycles,
  computeFertilityStartOutput,
  computeT8CandidateFromCycles,
} from '@/lib/fertilityStart';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { computeOvulationMetrics } from '@/hooks/useFertilityChart';
import ChartControls from '@/components/ChartControls';
import computePeakStatuses from '@/lib/computePeakStatuses';
import { prepareChartData } from '@/chart/core/prepareChartData';
import {
  createAutoTemperatureRiseOverride,
  createIgnoredTemperatureRiseOverride,
  createManualTemperatureRiseOverride,
  evaluateTemperatureRiseOverride,
  getPreviousValidTemperatureIndices,
  normalizeTemperatureRiseOverride,
} from '@/lib/temperatureRiseOverride';
import {
  createAutoFertileStartOverride,
  createManualFertileStartOverride,
  normalizeFertileStartOverride,
} from '@/lib/fertileStartOverride';
import {
  PREFERENCE_DEFAULTS,
  mergeFertilityStartConfig,
  normalizeStoredPreferences,
} from '@/lib/preferences';
import { getPhaseEducationContent } from '@/lib/phaseEducationContent';

const normalizeCalculatorSource = (source) => {
  if (!source) return '';
  return String(source).toUpperCase().replace(/-/g, '');
};

const formatCalculatorSourceLabel = (source) => {
  const normalized = normalizeCalculatorSource(source);
  if (normalized === 'T8') {
    return 'T-8';
  }
  if (normalized === 'CPM') {
    return 'CPM';
  }
  return source ?? '';
};

const fertileStartReasonLabel = (fertilityStart) => {
  const override = fertilityStart?.fertileStartOverride;
  if (override?.mode === 'manual') return 'Manual';

  const usedCandidates = fertilityStart?.aggregate?.usedCandidates ?? [];
  const selected = usedCandidates[0] ?? fertilityStart?.candidates?.[0] ?? null;
  const source = normalizeCalculatorSource(selected?.source ?? selected?.originalSource);
  if (source === 'CPM') return 'CPM';
  if (source === 'T8') return 'T-8';

  if (selected?.kind === 'profile') {
    const descriptor = String(selected?.descriptor ?? selected?.reason ?? '').toLowerCase();
    if (descriptor.includes('pico') || descriptor.includes('peak')) return 'Día pico';
    if (descriptor.includes('mayor') || descriptor.includes('m+') || descriptor.includes('fertilidad alta')) {
      return 'Moco de mayor fertilidad';
    }
    if (descriptor.includes('moco')) return 'Moco';
    return 'Signo fértil';
  }

  return 'Sin inicio calculado';
};

const DEFAULT_CHART_SETTINGS = normalizeStoredPreferences(PREFERENCE_DEFAULTS);

const Label = ({ htmlFor, className = '', children }) => (
  <label htmlFor={htmlFor} className={className}>
    {htmlFor === 'toggle-relations-row' ? (
      <span className="flex items-center gap-2">
        <Heart className="h-[18px] w-[18px] shrink-0 text-[#D85C70]" aria-hidden="true" />
        <span>{children}</span>
      </span>
    ) : (
      children
    )}
  </label>
);

const SwitchIndicator = ({ checked, icon: Icon }) => (
  <span
    aria-hidden="true"
    className={`relative inline-flex h-[26px] w-[54px] shrink-0 items-center rounded-full transition-colors duration-200 motion-reduce:transition-none ${checked ? 'bg-[#D85C70]' : 'bg-slate-200'}`}
  >
    <span className={`inline-flex h-5 w-5 items-center justify-center rounded-full bg-white shadow-sm transition-[transform,color] duration-200 motion-reduce:transition-none ${checked ? 'translate-x-[31px] text-[#D85C70]' : 'translate-x-[3px] text-slate-400'}`}>
      {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
    </span>
  </span>
);

const Checkbox = ({
  id,
  checked,
  onCheckedChange,
  disabled = false,
  className = '',
  variant = 'check',
  icon: SwitchIcon,
  ariaLabel,
}) => {
  const handleToggle = () => {
    if (disabled) return;
    onCheckedChange?.(!checked);
  };

  if (variant === 'switch') {
    return (
      <button
        id={id}
        type="button"
        role="switch"
        aria-label={ariaLabel}
        aria-checked={checked}
        disabled={disabled}
        onClick={handleToggle}
        className={`inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-2 ${disabled ? 'cursor-not-allowed opacity-50' : ''} ${className}`}
      >
        <SwitchIndicator checked={checked} icon={SwitchIcon} />
      </button>
    );
  }

  return (
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      disabled={disabled}
      onClick={handleToggle}
      className={`inline-flex h-5 w-5 min-w-5 shrink-0 items-center justify-center rounded-full border transition ${
        checked
          ? 'border-rose-400 bg-rose-400 text-white'
          : 'border-rose-200 bg-white text-transparent'
      } ${disabled ? 'cursor-not-allowed opacity-40' : ''} ${className}`}
    >
      <Check className="h-3.5 w-3.5" />
    </button>
  );
};

const PhaseInfoFloatingCard = ({
  phaseOverlay,
  onClose,
  onOpenEducation,
  cardRef,
  isRotated = false,
  viewport = null,
}) => {
  if (!phaseOverlay) return null;

  const shellStyle = isRotated && viewport?.w && viewport?.h
    ? {
        left: viewport.x + viewport.w / 2,
        top: viewport.y + viewport.h / 2,
        width: `${viewport.h}px`,
        height: `${viewport.w}px`,
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : { left: viewport?.x, top: viewport?.y, width: viewport?.w };

  return (
    <div
      className={`pointer-events-none fixed z-[260] flex items-start justify-center px-3 ${
        isRotated ? '' : 'inset-x-0 top-0'
      }`}
      style={shellStyle}
    >
      <section
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label="Detalle de interpretación del ciclo"
        className={`pointer-events-auto relative overflow-y-auto rounded-2xl border border-rose-200/90 bg-white/95 p-2.5 pb-9 text-left shadow-lg shadow-rose-200/45 ${
          isRotated
            ? 'w-[min(calc(100vw-3rem),24rem)] max-w-[24rem]'
            : 'w-[calc(100vw-7rem)] min-w-[12.5rem] max-w-[18rem]'
        }`}
        style={{
          marginTop: '0.75rem',
          maxHeight: isRotated
            ? `min(${viewport?.w - 24}px, 10rem)`
            : `min(${viewport?.h - 24}px, 14rem)`,
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold leading-snug text-fertiliapp-fuerte">
              <span>{phaseOverlay.title}</span>
              {phaseOverlay.warning && (
                <AlertTriangle
                  className="h-4 w-4 shrink-0 text-amber-500"
                  aria-label="Aviso"
                />
              )}
              {phaseOverlay.postpartumActive && (
                <span
                  className="inline-flex h-5 w-5 translate-y-0.5 items-center justify-center rounded-full border border-rose-200 bg-rose-50 text-rose-600"
                  aria-label="Modo postparto"
                  title="Modo postparto"
                >
                  <Baby className="h-3 w-3" aria-hidden="true" />
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-200"
            aria-label="Cerrar detalle de interpretación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-2 space-y-1.5">
          {phaseOverlay.message && (
            <p className="flex gap-1.5 text-[13px] leading-relaxed text-slate-700">
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                aria-hidden="true"
              />
              <span>{phaseOverlay.message}</span>
            </p>
          )}

          {phaseOverlay.description && (
            <p className="flex gap-1.5 text-[13px] leading-relaxed text-slate-600">
              <CalendarDays
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400"
                aria-hidden="true"
              />
              <span>{phaseOverlay.description}</span>
            </p>
          )}

          {phaseOverlay.warning && (
            <p className="flex gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[12px] leading-relaxed text-amber-800">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500"
                aria-hidden="true"
              />
              <span>{phaseOverlay.warning}</span>
            </p>
          )}
        </div>
        {phaseOverlay.educationPayload && (
          <button
            type="button"
            aria-label="Ver explicación detallada de esta fase"
            className="absolute bottom-1.5 right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-rose-500/80 transition hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-200"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onOpenEducation?.(phaseOverlay.educationPayload);
            }}
          >
            <CirclePlus className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </section>
    </div>
  );
};


const ChartPage = () => {
  const { cycleId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    currentCycle,
    archivedCycles,
    isLoading,
    addOrUpdateDataPoint,
    getMeasurementsForEntry,
    toggleIgnoreRecord,
    getCycleById,
    previewStartNewCycle,
    startNewCycle,
    setCycleIgnoreForAutoCalculations,
    updateCyclePostpartumMode,
    updateCycleInterpretationOverrides,
  } = useCycleData();

  const [fetchedCycle, setFetchedCycle] = useState(null);
  const [temperatureRecord, setTemperatureRecord] = useState(null);
  const [observationsTarget, setObservationsTarget] = useState(null);
  const [symbolTarget, setSymbolTarget] = useState(null);
  const [mucusTarget, setMucusTarget] = useState(null);
  const [focusedField, setFocusedField] = useState(null);
  const [sheetMeasurements, setSheetMeasurements] = useState([]);
  const sheetLoadVersion = useRef(0);
  useEffect(() => () => { sheetLoadVersion.current += 1; }, [cycleId]);
  const [externalLoading, setExternalLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);

  const isViewingCurrentCycle = !cycleId || cycleId === currentCycle.id;
  const archivedMatch = !isViewingCurrentCycle
    ? archivedCycles.find((cycle) => cycle.id === cycleId)
    : null;

  useEffect(() => {
    if (isViewingCurrentCycle) {
      setFetchedCycle(null);
      setExternalLoading(false);
      setNotFound(false);
      return;
    }

    if (archivedMatch) {
      setFetchedCycle(null);
      setExternalLoading(false);
      setNotFound(false);
      return;
    }

    let isMounted = true;
    setExternalLoading(true);
    getCycleById(cycleId)
      .then((cycle) => {
        if (!isMounted) return;
        if (cycle) {
          setFetchedCycle(cycle);
          setNotFound(false);
        } else {
          setFetchedCycle(null);
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setFetchedCycle(null);
        setNotFound(true);
      })
      .finally(() => {
        if (isMounted) {
          setExternalLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isViewingCurrentCycle, archivedMatch, getCycleById, cycleId]);

  const targetCycle = isViewingCurrentCycle ? currentCycle : archivedMatch || fetchedCycle;
  const isUsingFallbackCycle = !isViewingCurrentCycle && !archivedMatch;
  const showBackToCycleRecords = !isViewingCurrentCycle && targetCycle?.id;
  const showLoading = isViewingCurrentCycle
    ? isLoading && !currentCycle?.id
    : externalLoading || (isLoading && !archivedMatch && !fetchedCycle);

  const { user, preferences, savePreferences } = useAuth();
  const { toast } = useToast();
  const calculatorEditor = useFertilityCalculatorsEditor({
    currentCycle,
    archivedCycles,
    setCycleIgnoreForAutoCalculations,
    toast,
  });
  const manualCpmPreference = preferences?.manualCpm;
  const manualCpmBasePreference = preferences?.manualCpmBase;
  const manualT8Preference = preferences?.manualT8;
  const manualT8BasePreference = preferences?.manualT8Base;
  const cpmSelection = ['auto', 'manual', 'none'].includes(preferences?.cpmMode)
    ? preferences.cpmMode
    : 'auto';
  const t8Selection = ['auto', 'manual', 'none'].includes(preferences?.t8Mode)
    ? preferences.t8Mode
    : 'auto';
    
  const chartCycleLabel = useMemo(() => {
    if (isViewingCurrentCycle) {
      return 'Ciclo actual';
    }

    if (!targetCycle?.startDate) {
      return '';
    }

    const formatDate = (date) => {
      if (!date) return null;
      try {
        return format(parseISO(date), 'dd-MM-yyyy');
      } catch (error) {
        console.error('Error formatting cycle date', error);
        return date;
      }
    };

    const start = formatDate(targetCycle.startDate);
    const end = formatDate(targetCycle.endDate) ?? 'Sin fecha de fin';

    if (!start) {
      return '';
    }

    return `Ciclo ${start} - ${end}`;
  }, [isViewingCurrentCycle, targetCycle?.startDate, targetCycle?.endDate]);
  const fertilityCalculatorCycles = useMemo(() => {
    const cycles = [];
    if (Array.isArray(archivedCycles) && archivedCycles.length > 0) {
      cycles.push(...archivedCycles);
    }
    if (currentCycle?.id) {
      cycles.push(currentCycle);
    }
    if (targetCycle?.id && !cycles.some((cycle) => cycle?.id === targetCycle.id)) {
      cycles.push(targetCycle);
    }
    return cycles;
  }, [archivedCycles, currentCycle, targetCycle]);
  // Orientación controlada por UI, independiente del dispositivo
  const [orientation, setOrientation] = useState(
    typeof window !== 'undefined' && window.innerWidth > window.innerHeight ? 'landscape' : 'portrait'
  );
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [forceLandscape, setForceLandscape] = useState(false);
  const isIPhoneOrIPod = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return /iPhone|iPod/i.test(ua);
  }, []);
  const autoFullscreenRef = useRef(false);
  const suppressAutoFullscreenUntilPortraitRef = useRef(false);
  const isFullScreenRef = useRef(isFullScreen);
  const forceLandscapeRef = useRef(forceLandscape);
  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [initialSectionKey, setInitialSectionKey] = useState(null);
  const [showNewCycleDialog, setShowNewCycleDialog] = useState(false);
  const [newCyclePrefillDate, setNewCyclePrefillDate] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showInterpretation, setShowInterpretation] = useState(false);
  const [showManualBaseline, setShowManualBaseline] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [customizationOpen, setCustomizationOpen] = useState(false);
  const [temporaryCurve, setTemporaryCurve] = useState(false);
  const [curveRequest, setCurveRequest] = useState(null);
  useEffect(() => {
    setCustomizationOpen(false);
    setTemporaryCurve(false);
    setCurveRequest(null);
  }, [user?.uid]);
  const [interpretationSettingsOpen, setInterpretationSettingsOpen] = useState(false);
  const [temperatureRiseEditing, setTemperatureRiseEditing] = useState(false);
  const [temperatureRiseDraft, setTemperatureRiseDraft] = useState({
    baselineTemp: null,
    firstHighIsoDate: null,
  });
  const [fertileStartEditing, setFertileStartEditing] = useState(false);
  const [fertileStartDraft, setFertileStartDraft] = useState({
    isoDate: null,
  });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('interpretation') === '1') {
      setShowInterpretation(true);
    }
  }, [location.search]);

  const DRAWER_ANIM_MS = 320; // >= 300ms (tu transition del drawer normal)
const [drawerMounted, setDrawerMounted] = useState(false);

useEffect(() => {
  if (settingsOpen) setDrawerMounted(true);
}, [settingsOpen]);

const openSettings = useCallback(() => {
  setDrawerMounted(true);
  if (typeof window !== 'undefined') {
    window.requestAnimationFrame(() => setSettingsOpen(true));
  } else {
    setSettingsOpen(true);
  }
}, []);

const closeSettings = useCallback(() => {
  setSettingsOpen(false);
}, []);

const toggleSettings = useCallback(() => {
  if (settingsOpen) closeSettings();
  else openSettings();
}, [settingsOpen, openSettings, closeSettings]);

useEffect(() => {
  if (settingsOpen) return;
  if (!drawerMounted) return;
  if (typeof window === 'undefined') {
    setDrawerMounted(false);
    return;
  }
  const t = window.setTimeout(() => setDrawerMounted(false), DRAWER_ANIM_MS);
  return () => window.clearTimeout(t);
}, [settingsOpen, drawerMounted]);
  const [phaseOverlay, setPhaseOverlay] = useState(null);
  const [phaseEducationOverlay, setPhaseEducationOverlay] = useState(null);
  const geometryEditorActive = Boolean(
    temperatureRecord || observationsTarget || symbolTarget || mucusTarget || showForm ||
    showNewCycleDialog || settingsOpen || customizationOpen || curveRequest || interpretationSettingsOpen || phaseEducationOverlay ||
    calculatorEditor.dialogs.isCpmDialogOpen || calculatorEditor.dialogs.isT8DialogOpen ||
    calculatorEditor.dialogs.showCpmDeleteDialog || calculatorEditor.dialogs.showT8DeleteDialog
  );
  const { probeRef: chartSurfaceProbeRef, geometry: chartSurface } =
    useChartSurfaceGeometry(geometryEditorActive, isFullScreen);
  const viewport = chartSurface ?? { w: 0, h: 0, x: 0, y: 0, portrait: true };
  const applyRotation = isFullScreen && forceLandscape && viewport.portrait;
  const [chartSettings, setChartSettings] = useState(() => {
    const defaults = normalizeStoredPreferences(PREFERENCE_DEFAULTS);
    return {
      chartDisplay: normalizeChartDisplayConfig(preferences?.chartDisplay),
      showRelationsRow: defaults.showRelationsRow,
      fertilityStartConfig: mergeFertilityStartConfig({
        current: defaults.fertilityStartConfig,
      }),
    };
  });
  
useEffect(() => {
  const normalizedPreferences = normalizeStoredPreferences(preferences ?? PREFERENCE_DEFAULTS);
  const preferenceConfig = mergeFertilityStartConfig({
    current: normalizedPreferences.fertilityStartConfig,
  });
  setChartSettings((prev) => {
    const sameRelations = prev.showRelationsRow === normalizedPreferences.showRelationsRow;
    const sameConfig = JSON.stringify(prev.fertilityStartConfig) === JSON.stringify(preferenceConfig);
    const sameDisplay = JSON.stringify(prev.chartDisplay) === JSON.stringify(normalizedPreferences.chartDisplay);
    if (sameRelations && sameConfig && sameDisplay) return prev;
    return {
      ...prev,
      chartDisplay: sameDisplay ? prev.chartDisplay : normalizedPreferences.chartDisplay,
      showRelationsRow: normalizedPreferences.showRelationsRow,
      fertilityStartConfig: sameConfig ? prev.fertilityStartConfig : preferenceConfig,
    };
  });
}, [preferences]);

  const displayConfig = useMemo(() => temporaryCurve
    ? { ...chartSettings.chartDisplay, thermalMode: 'curve' }
    : chartSettings.chartDisplay, [chartSettings.chartDisplay, temporaryCurve]);
  const hasThermalCurve = displayConfig.thermalMode === 'curve';
  const requestCurveAction = (action) => {
    if (hasThermalCurve) action();
    else setCurveRequest(() => action);
  };
  const applyChartDisplay = async (value) => {
    await savePreferences({ chartDisplay: value });
    setTemporaryCurve(false);
    setCustomizationOpen(false);
  };

  const fertilityConfig = useMemo(
    () => mergeFertilityStartConfig({ incoming: chartSettings.fertilityStartConfig }),
    [chartSettings.fertilityStartConfig]
  );
  const cyclePostpartumMode = Boolean(targetCycle?.postpartumMode);

  const fertilityStartConfig = useMemo(
    () => ({
      ...fertilityConfig,
      postpartum: cyclePostpartumMode,
      calculators: {
        ...fertilityConfig.calculators,
        cpm: !cyclePostpartumMode && cpmSelection !== 'none',
        t8: !cyclePostpartumMode && t8Selection !== 'none',
      },
    }),
    [fertilityConfig, cpmSelection, t8Selection, cyclePostpartumMode]
  );

  const calculatorPanelSummary = useMemo(() => {
    if (cyclePostpartumMode) return 'Cálculo omitido';
    const active = [];
    if (cpmSelection !== 'none') active.push('CPM');
    if (t8Selection !== 'none') active.push('T-8');
    return active.length > 0 ? active.join(' · ') : 'Sin cálculos activos';
  }, [cyclePostpartumMode, cpmSelection, t8Selection]);

  const interpretationCardRows = useMemo(() => {
    const fertileStartState = targetCycle?.interpretationOverrides?.fertileStart?.mode === 'manual'
      ? 'Manual'
      : 'Auto';
    const temperatureMode = targetCycle?.interpretationOverrides?.temperatureRise?.mode;
    const thermalState = temperatureMode === 'ignored'
      ? 'Ignorada'
      : temperatureMode === 'manual'
        ? 'Manual'
        : 'Auto';
    return [
      { label: 'Inicio fértil', value: fertileStartState },
      { label: 'Subida térmica', value: thermalState },
      { label: 'Cálculos', value: calculatorPanelSummary },
    ];
  }, [
    calculatorPanelSummary,
    targetCycle?.interpretationOverrides?.fertileStart?.mode,
    targetCycle?.interpretationOverrides?.temperatureRise?.mode,
  ]);

  const ignoreNextClickRef = useRef(false);
  const keepFormOpenUntilRef = useRef(0);
  const phaseOverlayCardRef = useRef(null);
  const bodyOverflowRef = useRef(null);
  const htmlOverflowRef = useRef(null);
  const isPlaceholderRecord = Boolean(
    editingRecord && String(editingRecord.id || '').startsWith('placeholder-')
  );
  
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

      const body = document.body;
    const html = document.documentElement;

      if (isFullScreen) {
      if (bodyOverflowRef.current === null) {
        bodyOverflowRef.current = body.style.overflow;
      }
    if (htmlOverflowRef.current === null) {
        htmlOverflowRef.current = html.style.overflow;
      }
      body.style.overflow = 'hidden';
      html.style.overflow = 'hidden';
      return undefined;
    }
 if (bodyOverflowRef.current !== null) {
      body.style.overflow = bodyOverflowRef.current;
      bodyOverflowRef.current = null;
    }
    if (htmlOverflowRef.current !== null) {
      html.style.overflow = htmlOverflowRef.current;
      htmlOverflowRef.current = null;
    }
    return () => {
      if (bodyOverflowRef.current !== null) {
        body.style.overflow = bodyOverflowRef.current;
        bodyOverflowRef.current = null;
      }
      if (htmlOverflowRef.current !== null) {
        html.style.overflow = htmlOverflowRef.current;
        htmlOverflowRef.current = null;
      }
    };
  }, [isFullScreen]);;


  
  useEffect(() => {
    isFullScreenRef.current = isFullScreen;
  }, [isFullScreen]);

  useEffect(() => {
    forceLandscapeRef.current = forceLandscape;
  }, [forceLandscape]);
  useLayoutEffect(() => {
    if (!chartSurface) return;
    const nextOrientation = chartSurface.portrait ? 'portrait' : 'landscape';
      setOrientation((prev) => (prev === nextOrientation ? prev : nextOrientation));

      if (!isIPhoneOrIPod) return;

      if (nextOrientation === 'landscape') {
        if (suppressAutoFullscreenUntilPortraitRef.current) {
          return;
        }

        const shouldEnableAutoFullscreen =
          !isFullScreenRef.current && !forceLandscapeRef.current;

        if (shouldEnableAutoFullscreen) {
          autoFullscreenRef.current = true;
          setIsFullScreen((prev) => (prev ? prev : true));
          setForceLandscape((prev) => (prev ? prev : true));
          isFullScreenRef.current = true;
          forceLandscapeRef.current = true;
        }
        return;
      }

      suppressAutoFullscreenUntilPortraitRef.current = false;

      if (autoFullscreenRef.current) {
        autoFullscreenRef.current = false;
        setForceLandscape((prev) => (prev ? false : prev));
        setIsFullScreen((prev) => (prev ? false : prev));
        forceLandscapeRef.current = false;
        isFullScreenRef.current = false;
      }
  }, [chartSurface?.portrait, isIPhoneOrIPod]);
  const loadTemperatures = useCallback(async (record, options) => {
    return loadRecordMeasurements(record, targetCycle.id, getMeasurementsForEntry, options);
  }, [targetCycle?.id, getMeasurementsForEntry]);
  const dateMeasurementLoad = useRef(0);
  const handleDateSelect = useCallback(async (record) => {
    const request = ++dateMeasurementLoad.current;
    setEditingRecord((previous) =>
      previous?.id === record?.id && previous?.measurementsLoaded ? previous : record
    );
    if (!record?.id || String(record.id).startsWith('placeholder-')) return;
    try {
      const measurements = await loadTemperatures(record);
      if (dateMeasurementLoad.current === request) {
        setEditingRecord((previous) => previous?.id === record.id
          ? previous.measurementsLoaded ? previous : { ...previous, measurements, measurementsLoaded: true }
          : previous);
      }
    } catch {
      if (dateMeasurementLoad.current === request) {
        toast({ title: 'No se pudieron cargar las temperaturas', variant: 'destructive' });
        setShowForm(false);
      }
    }
  }, [loadTemperatures, toast]);
  if (showLoading) {
    return (
      <MainLayout>
        <div className="flex h-full flex-col items-center justify-center space-y-4 bg-[#FFF7F9] px-4 py-8 text-center text-fertiliapp-fuerte">
          <p>Cargando…</p>
        </div>
      </MainLayout>
    );
  }

  if (!targetCycle?.id) {
    if (cycleId && notFound) {
      return (
        <MainLayout>
          <div className="flex h-full flex-col items-center justify-center space-y-4 px-4 py-8 text-center text-fertiliapp-fuerte">
            <p>No se encontró el ciclo solicitado.</p>
            <Button asChild className="bg-fertiliapp-fuerte rounded-3xl text-white shadow">
              <Link to="/archived-cycles">Volver a Mis Ciclos</Link>
            </Button>
          </div>
        </MainLayout>
      );
    }
    return (
      <MainLayout>
        <div className="flex h-full flex-col items-center justify-center space-y-4 px-4 py-8 text-center text-fertiliapp-fuerte">
          <p>No hay ciclo activo.</p>
          <Button asChild className="bg-fertiliapp-fuerte rounded-3xl text-white shadow">
            <Link to="/records">Ir a Mis Registros</Link>
          </Button>
        </div>
      </MainLayout>
    );
  }

  const CYCLE_DURATION_DAYS = 28;

  const cycleStartDate = useMemo(() => parseISO(targetCycle.startDate), [targetCycle.startDate]);
  const cycleEntries = targetCycle.data || [];
  const currentPeakIsoDate = useMemo(() => {
    const peakRecord = Array.isArray(cycleEntries)
      ? cycleEntries.find((record) => record?.peak_marker === 'peak')
      : null;
    return peakRecord?.isoDate || null;
  }, [cycleEntries]);

  const lastRecordDate = cycleEntries.reduce((maxDate, record) => {
    const recDate = parseISO(record.isoDate);
    return recDate > maxDate ? recDate : maxDate;
  }, cycleStartDate);

  const today = startOfDay(new Date());
  const isArchivedCycle = !isViewingCurrentCycle;
  const archivedEndDate = isArchivedCycle && targetCycle?.endDate
    ? startOfDay(parseISO(targetCycle.endDate))
    : null;
  const lastRelevantDate = isArchivedCycle
    ? (archivedEndDate ?? lastRecordDate)
    : (lastRecordDate > today ? lastRecordDate : today);
  const daysSinceStart = differenceInDays(startOfDay(lastRelevantDate), cycleStartDate);
  const computedDaysInCycle = Math.max(CYCLE_DURATION_DAYS, daysSinceStart + 1);
  const maxArchivedDays = archivedEndDate
    ? differenceInDays(archivedEndDate, cycleStartDate) + 1
    : null;
  const daysInCycle = maxArchivedDays ? Math.min(computedDaysInCycle, maxArchivedDays) : computedDaysInCycle;

  const fullCyclePlaceholders = useMemo(
    () => generatePlaceholders(cycleStartDate, daysInCycle),
    [cycleStartDate, daysInCycle]
  );
  const cycleEntriesByIsoDate = useMemo(
    () => new Map(cycleEntries.map((entry) => [entry.isoDate, entry])),
    [cycleEntries]
  );
  const mergedData = useMemo(
    () => fullCyclePlaceholders.map((placeholder) => {
      const existingRecord = cycleEntriesByIsoDate.get(placeholder.isoDate);
      return existingRecord ? { ...existingRecord, date: placeholder.date } : placeholder;
    }),
    [cycleEntriesByIsoDate, fullCyclePlaceholders]
  );
  const temperatureRiseOverride = useMemo(
    () => normalizeTemperatureRiseOverride(targetCycle?.interpretationOverrides?.temperatureRise),
    [targetCycle?.interpretationOverrides?.temperatureRise]
  );
  const fertileStartOverride = useMemo(
    () => normalizeFertileStartOverride(targetCycle?.interpretationOverrides?.fertileStart),
    [targetCycle?.interpretationOverrides?.fertileStart]
  );
  const hasManualTemperatureRiseOverride = temperatureRiseOverride.mode === 'manual';
  const hasIgnoredTemperatureRiseOverride = temperatureRiseOverride.mode === 'ignored';
  const hasManualFertileStartOverride = fertileStartOverride.mode === 'manual';
  const showHiddenTemperatures = useMemo(() => hasHiddenTemperatures(displayConfig.thermalMode, mergedData), [displayConfig.thermalMode, mergedData]);

  const interpretationProcessedData = useMemo(() => {
    const peakStatuses = computePeakStatuses(mergedData);
    return prepareChartData(mergedData, peakStatuses);
  }, [mergedData]);
  const automaticTemperatureRiseMetrics = useMemo(
    () => computeOvulationMetrics(interpretationProcessedData, { postpartum: cyclePostpartumMode }),
    [interpretationProcessedData, cyclePostpartumMode]
  );
  const manualTemperatureRiseEvaluation = useMemo(
    () =>
      evaluateTemperatureRiseOverride(interpretationProcessedData, temperatureRiseOverride, {
        postpartum: cyclePostpartumMode,
      }),
    [interpretationProcessedData, temperatureRiseOverride, cyclePostpartumMode]
  );
  const buildTemperatureRiseSummary = useCallback(
    ({ baselineTemp, firstHighIndex, ovulationDetails, status, rule, warnings }) => {
      const confirmationIndex = Number.isInteger(ovulationDetails?.confirmationIndex)
        ? ovulationDetails.confirmationIndex
        : null;
      const resolvedStatus =
        status ??
        (ovulationDetails?.confirmed
          ? 'confirmed'
          : ovulationDetails?.requireRebaseline
            ? 'invalid'
            : 'pending');
      const resolvedRule = rule ?? ovulationDetails?.rule ?? null;
      const shouldShowConfirmation =
        resolvedStatus === 'confirmed' && resolvedRule !== 'no-cumple';
      return {
        baselineTemp: Number.isFinite(Number(baselineTemp)) ? Number(baselineTemp) : null,
        firstHighIsoDate: Number.isInteger(firstHighIndex)
          ? interpretationProcessedData[firstHighIndex]?.isoDate ?? null
          : null,
        confirmationIsoDate: shouldShowConfirmation && Number.isInteger(confirmationIndex)
          ? interpretationProcessedData[confirmationIndex]?.isoDate ?? null
          : null,
        rule: resolvedRule,
        status: resolvedStatus,
        warnings: Array.isArray(warnings) ? warnings : ovulationDetails?.warnings ?? [],
      };
    },
    [interpretationProcessedData]
  );
  const automaticTemperatureRiseSummary = useMemo(
    () =>
      buildTemperatureRiseSummary({
        baselineTemp: automaticTemperatureRiseMetrics?.baselineTemp,
        firstHighIndex: automaticTemperatureRiseMetrics?.firstHighIndex,
        ovulationDetails: automaticTemperatureRiseMetrics?.ovulationDetails,
        rule: automaticTemperatureRiseMetrics?.ovulationDetails?.rule,
        status: automaticTemperatureRiseMetrics?.ovulationDetails?.confirmed ? 'confirmed' : 'pending',
      }),
    [automaticTemperatureRiseMetrics, buildTemperatureRiseSummary]
  );
  const manualTemperatureRiseSummary = useMemo(
    () => {
      const summary = buildTemperatureRiseSummary({
        baselineTemp: manualTemperatureRiseEvaluation?.baselineTemp ?? temperatureRiseOverride.baselineTemp,
        firstHighIndex: manualTemperatureRiseEvaluation?.firstHighIndex,
        ovulationDetails: manualTemperatureRiseEvaluation?.ovulationDetails,
        rule: manualTemperatureRiseEvaluation?.rule,
        status: manualTemperatureRiseEvaluation?.status,
        warnings: manualTemperatureRiseEvaluation?.warnings,
      });
      return {
        ...summary,
        firstHighIsoDate: summary.firstHighIsoDate ?? temperatureRiseOverride.firstHighIsoDate,
        previousSixIndices: manualTemperatureRiseEvaluation?.previousSixIndices ?? [],
      };
    },
    [
      buildTemperatureRiseSummary,
      manualTemperatureRiseEvaluation,
      temperatureRiseOverride.baselineTemp,
      temperatureRiseOverride.firstHighIsoDate,
    ]
  );
  const draftTemperatureRiseEvaluation = useMemo(() => {
    if (!temperatureRiseEditing) return null;
    return evaluateTemperatureRiseOverride(
      interpretationProcessedData,
      createManualTemperatureRiseOverride(temperatureRiseDraft),
      { postpartum: cyclePostpartumMode }
    );
  }, [
    cyclePostpartumMode,
    interpretationProcessedData,
    temperatureRiseDraft,
    temperatureRiseEditing,
  ]);
  const draftTemperatureRiseSummary = useMemo(() => {
    if (!temperatureRiseEditing || !draftTemperatureRiseEvaluation) return null;
    const firstHighIndex = Number.isInteger(draftTemperatureRiseEvaluation.firstHighIndex)
      ? draftTemperatureRiseEvaluation.firstHighIndex
      : null;
    const confirmationIndex = Number.isInteger(draftTemperatureRiseEvaluation.confirmationIndex)
      ? draftTemperatureRiseEvaluation.confirmationIndex
      : null;
    return {
      status: draftTemperatureRiseEvaluation.status,
      rule: draftTemperatureRiseEvaluation.rule ?? draftTemperatureRiseEvaluation.ovulationDetails?.rule ?? null,
      warnings: draftTemperatureRiseEvaluation.warnings ?? [],
      firstHighIndex,
      confirmationIndex,
      confirmationIsoDate: draftTemperatureRiseEvaluation.status === 'confirmed' && confirmationIndex != null
        ? interpretationProcessedData[confirmationIndex]?.isoDate ?? null
        : null,
      confirmationCycleDay:
        draftTemperatureRiseEvaluation.status === 'confirmed' && confirmationIndex != null
          ? confirmationIndex + 1
          : null,
      previousSixIndices: Array.isArray(draftTemperatureRiseEvaluation.previousSixIndices)
        ? draftTemperatureRiseEvaluation.previousSixIndices
        : firstHighIndex != null
          ? getPreviousValidTemperatureIndices(interpretationProcessedData, firstHighIndex, 6)
          : [],
    };
  }, [
    draftTemperatureRiseEvaluation,
    interpretationProcessedData,
    temperatureRiseEditing,
  ]);

  const visualOrientation = forceLandscape ? 'landscape' : orientation;
  const isLandscapeFullscreen = isFullScreen && visualOrientation === 'landscape';
  const visibleDays = getChartVisibleDays(displayConfig, {
    isFullScreen, orientation: visualOrientation, standardInlineDays: CYCLE_DURATION_DAYS,
  });
  let scrollStart = 0;

  if (visualOrientation !== 'landscape') {
    const daysSinceCycleStart = differenceInDays(new Date(), startOfDay(cycleStartDate));
    const currentDayIndex = Math.min(Math.max(daysSinceCycleStart, 0), daysInCycle - 1);
    let endIndex = Math.min(daysInCycle, currentDayIndex + 1);
    if (currentDayIndex < visibleDays - 1) {
      endIndex = Math.min(daysInCycle, visibleDays);
    }
    scrollStart = Math.max(0, endIndex - visibleDays);
    } else {
    const endIndex = daysInCycle;
    scrollStart = Math.max(0, endIndex - visibleDays);
  }
  const baseStyle = {
    backgroundColor: '#FFF8FA',
  };
  const containerStyle = {
    ...baseStyle,
    position: 'fixed',
    left: viewport.x, top: viewport.y, width: viewport.w, height: viewport.h,
    boxSizing: 'border-box',
    visibility: chartSurface ? 'visible' : 'hidden',
  };

      const isRotatedFullScreen = isFullScreen && applyRotation;
      

      const normalDrawerClassName =
  `absolute top-0 right-0 z-[320] h-full w-72 sm:w-80 transform transition-transform duration-300 ease-in-out ${
    settingsOpen ? 'translate-x-0' : 'translate-x-full'
  }`;

const rotatedStageStyle = applyRotation
  ? {
      position: 'fixed',
      left: viewport.x + viewport.w / 2,
      top: viewport.y + viewport.h / 2,
      width: `${viewport.h}px`,
      height: `${viewport.w}px`,
      transform: 'translate(-50%, -50%) rotate(90deg)',
      transformOrigin: 'center center',
      zIndex: 320,
      pointerEvents: settingsOpen ? 'auto' : 'none',
      boxSizing: 'border-box',

      // The surface already excludes system insets.
      padding: 8,
    }
  : undefined;

const rotatedDrawerStyle = applyRotation
  ? {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,

      // “mitad derecha” del área visible (con límites)
      width: 'clamp(280px, 50%, 420px)',

      opacity: settingsOpen ? 1 : 0,
      transform: settingsOpen ? 'translateX(0)' : 'translateX(16px)',
      transition: 'opacity 180ms ease, transform 220ms ease',
    }
  : undefined;

  const handleEdit = async (record, sectionKey = null, fieldName = null, savedValues = {}) => {
    const request = ++dateMeasurementLoad.current;
    const latestRecord = targetCycle.data?.find((entry) => entry.isoDate === record?.isoDate) || record;
    let measurements;
    try {
      measurements = await loadTemperatures(latestRecord);
    } catch {
      if (dateMeasurementLoad.current !== request) return false;
      toast({ title: 'No se pudieron cargar las temperaturas', variant: 'destructive' });
      return false;
    }
    if (dateMeasurementLoad.current !== request) return false;
    setEditingRecord({ ...latestRecord, ...savedValues, measurements, measurementsLoaded: true });
    setInitialSectionKey(sectionKey ?? null);
    setFocusedField(fieldName ?? null);
    setShowForm(true);
  };
  const openTemperatures = async (point, signal) => {
    const version = ++sheetLoadVersion.current;
    const record = targetCycle.data?.find((entry) => entry.isoDate === point.isoDate) || point;
    let timeout;
    try {
      const complete = record.measurementsLoaded === true && record.measurementsComplete === true;
      const measurements = complete ? measurementsFromRecord(record) : await Promise.race([
        loadTemperatures(record, { requireComplete: true }),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('Tiempo de espera agotado')), 15000);
        }),
      ]);
      if (sheetLoadVersion.current !== version || signal?.aborted) return false;
      setSheetMeasurements(measurements);
      setTemperatureRecord(record);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timeout);
    }
  };
  const buildChartRecordPayload = (record, isoDate, overrides = {}) => ({
    isoDate,
    ...measurementPayloadForRecord(record),
    mucusSensation: record?.mucusSensation ?? record?.mucus_sensation ?? '',
    mucusAppearance: record?.mucusAppearance ?? record?.mucus_appearance ?? '',
    fertility_symbol: record?.fertility_symbol ?? record?.fertilitySymbol ?? 'none',
    observations: record?.observations ?? '',
    had_relations: record?.had_relations ?? record?.hadRelations ?? false,
    ignored: record?.ignored ?? false,
    peak_marker: record?.peak_marker ?? null,
    ...overrides,
  });
  const saveChartMeasurements = async (isoDate, measurements, operation) => {
    const record = targetCycle.data?.find((entry) => entry.isoDate === isoDate) || null;
    await addOrUpdateDataPoint(buildChartRecordPayload(record, isoDate, {
      measurements, measurementsComplete: true,
      ...(typeof operation?.ignored === 'boolean' ? { ignored: operation.ignored } : {}),
    }), record, targetCycle.id);
    await refreshFallbackCycle();
  };
  const openMucus = (point, field) => {
    const record = targetCycle.data?.find((entry) => entry.isoDate === point.isoDate) || point;
    setMucusTarget({ record, field });
  };
  const saveChartMucus = async (values) => {
    const isoDate = mucusTarget.record.isoDate;
    const record = targetCycle.data?.find((entry) => entry.isoDate === isoDate) || null;
    await addOrUpdateDataPoint(buildChartRecordPayload(record, isoDate, { ...values, measurementsComplete: false }), record, targetCycle.id);
    await refreshFallbackCycle();
  };

  const saveChartDetails = async (isoDate, values) => {
    const record = targetCycle.data?.find((entry) => entry.isoDate === isoDate) || null;
    await addOrUpdateDataPoint(buildChartRecordPayload(record, isoDate, { ...values, measurementsComplete: false }), record, targetCycle.id);
    await refreshFallbackCycle();
  };

  const handleToggleIgnore = async (cId, recordId) => {
    try {
      await toggleIgnoreRecord(cId, recordId);
      if (isUsingFallbackCycle) {
        const refreshed = await getCycleById(cId);
        if (refreshed) {
          setFetchedCycle(refreshed);
        }
      }
    } catch (error) {
      console.error('Error toggling ignore state:', error);
    }
  };
  const handleRelationsSettingChange = async (checked) => {
    const nextValue = checked === true;
    setChartSettings((prev) => ({
      ...prev,
      showRelationsRow: nextValue,
    }));
    
    if (typeof savePreferences === 'function') {
      try {
        await savePreferences({ showRelationsRow: nextValue });
        toast({
          title: nextValue ? 'Fila de relaciones activada' : 'Fila de relaciones oculta',
        });
      } catch (error) {
        console.error('Failed to persist relations row preference', error);
        toast({
          title: 'No se pudo actualizar la preferencia',
          description: 'Inténtalo de nuevo.',
          variant: 'destructive',
        });
      }
    }
  };
  const handlePostpartumChange = async (checked) => {
    if (!targetCycle?.id || typeof updateCyclePostpartumMode !== 'function') return;
    try {
      await updateCyclePostpartumMode(targetCycle.id, checked === true);
      toast({
        title: checked === true ? 'Modo postparto activado' : 'Modo postparto desactivado',
      });
    } catch (error) {
      console.error('Failed to persist postpartum mode for cycle', error);
      toast({
        title: 'No se pudo actualizar el modo postparto',
        description: 'Inténtalo de nuevo.',
        variant: 'destructive',
      });
    }
  };

  const refreshFallbackCycle = useCallback(async () => {
    if (!isUsingFallbackCycle || !targetCycle?.id) return;
    const refreshed = await getCycleById(targetCycle.id);
    if (refreshed) {
      setFetchedCycle(refreshed);
    }
  }, [getCycleById, isUsingFallbackCycle, targetCycle?.id]);

  const openInterpretationSettings = useCallback(() => {
    setInterpretationSettingsOpen(true);
    setSettingsOpen(false);
  }, []);

  const handleStartTemperatureRiseEdit = useCallback(() => {
    const existingManual = hasManualTemperatureRiseOverride ? temperatureRiseOverride : null;
    setFertileStartEditing(false);
    setFertileStartDraft({ isoDate: null });
    setTemperatureRiseDraft({
      baselineTemp:
        existingManual?.baselineTemp ??
        automaticTemperatureRiseSummary?.baselineTemp ??
        null,
      firstHighIsoDate:
        existingManual?.firstHighIsoDate ??
        automaticTemperatureRiseSummary?.firstHighIsoDate ??
        null,
    });
    setShowManualBaseline(false);
    setTemperatureRiseEditing(true);
  }, [
    automaticTemperatureRiseSummary?.baselineTemp,
    automaticTemperatureRiseSummary?.firstHighIsoDate,
    hasManualTemperatureRiseOverride,
    temperatureRiseOverride,
  ]);

  const handleCancelTemperatureRiseEdit = useCallback(() => {
    setTemperatureRiseEditing(false);
    setTemperatureRiseDraft({ baselineTemp: null, firstHighIsoDate: null });
  }, []);

  const handleStartFertileStartEdit = useCallback(() => {
    const existingManual = hasManualFertileStartOverride ? fertileStartOverride : null;
    setTemperatureRiseEditing(false);
    setTemperatureRiseDraft({ baselineTemp: null, firstHighIsoDate: null });
    setFertileStartDraft({
      isoDate: existingManual?.isoDate ?? null,
    });
    setShowManualBaseline(false);
    setFertileStartEditing(true);
  }, [
    fertileStartOverride,
    hasManualFertileStartOverride,
  ]);

  const handleCancelFertileStartEdit = useCallback(() => {
    setFertileStartEditing(false);
    setFertileStartDraft({ isoDate: null });
  }, []);

  const handleSaveTemperatureRiseEdit = useCallback(async () => {
    if (!targetCycle?.id || typeof updateCycleInterpretationOverrides !== 'function') return;
    const nextOverride = createManualTemperatureRiseOverride(temperatureRiseDraft);
    if (nextOverride.baselineTemp == null || !nextOverride.firstHighIsoDate) return;

    try {
      await updateCycleInterpretationOverrides(targetCycle.id, {
        temperatureRise: nextOverride,
        fertileStart: fertileStartOverride,
      });
      await refreshFallbackCycle();
      setTemperatureRiseEditing(false);
      setInterpretationSettingsOpen(true);
      toast({ title: 'Subida termica manual guardada' });
    } catch (error) {
      console.error('Failed to persist temperature rise override', error);
      toast({
        title: 'No se pudo guardar la subida termica',
        description: 'Intentalo de nuevo.',
        variant: 'destructive',
      });
    }
  }, [
    refreshFallbackCycle,
    targetCycle?.id,
    temperatureRiseDraft,
    fertileStartOverride,
    toast,
    updateCycleInterpretationOverrides,
  ]);

  const handleSaveFertileStartEdit = useCallback(async () => {
    if (!targetCycle?.id || typeof updateCycleInterpretationOverrides !== 'function') return;
    const nextOverride = createManualFertileStartOverride(fertileStartDraft);
    if (!nextOverride.isoDate) return;

    try {
      await updateCycleInterpretationOverrides(targetCycle.id, {
        temperatureRise: temperatureRiseOverride,
        fertileStart: nextOverride,
      });
      await refreshFallbackCycle();
      setFertileStartEditing(false);
      setInterpretationSettingsOpen(true);
      toast({ title: 'Inicio fértil manual guardado' });
    } catch (error) {
      console.error('Failed to persist fertile start override', error);
      toast({
        title: 'No se pudo guardar el inicio fértil',
        description: 'Inténtalo de nuevo.',
        variant: 'destructive',
      });
    }
  }, [
    fertileStartDraft,
    refreshFallbackCycle,
    targetCycle?.id,
    temperatureRiseOverride,
    toast,
    updateCycleInterpretationOverrides,
  ]);

  const handleResetTemperatureRiseAuto = useCallback(async () => {
    if (!targetCycle?.id || typeof updateCycleInterpretationOverrides !== 'function') return;
    try {
      await updateCycleInterpretationOverrides(targetCycle.id, {
        temperatureRise: createAutoTemperatureRiseOverride(),
        fertileStart: fertileStartOverride,
      });
      await refreshFallbackCycle();
      setTemperatureRiseEditing(false);
      toast({ title: 'Subida térmica automática restaurada' });
    } catch (error) {
      console.error('Failed to reset temperature rise override', error);
      toast({
        title: 'No se pudo volver a automatico',
        description: 'Intentalo de nuevo.',
        variant: 'destructive',
      });
    }
  }, [
    fertileStartOverride,
    refreshFallbackCycle,
    targetCycle?.id,
    toast,
    updateCycleInterpretationOverrides,
  ]);

  const handleIgnoreTemperatureRise = useCallback(async () => {
    if (!targetCycle?.id || typeof updateCycleInterpretationOverrides !== 'function') return;
    try {
      await updateCycleInterpretationOverrides(targetCycle.id, {
        temperatureRise: createIgnoredTemperatureRiseOverride(),
        fertileStart: fertileStartOverride,
      });
      await refreshFallbackCycle();
      setTemperatureRiseEditing(false);
      setFertileStartEditing(false);
      setTemperatureRiseDraft({ baselineTemp: null, firstHighIsoDate: null });
      setFertileStartDraft({ isoDate: null });
      setInterpretationSettingsOpen(true);
      toast({ title: 'Subida térmica ignorada' });
    } catch (error) {
      console.error('Failed to ignore temperature rise override', error);
      toast({
        title: 'No se pudo ignorar la subida térmica',
        description: 'Inténtalo de nuevo.',
        variant: 'destructive',
      });
    }
  }, [
    fertileStartOverride,
    refreshFallbackCycle,
    targetCycle?.id,
    toast,
    updateCycleInterpretationOverrides,
  ]);

  const handleResetFertileStartAuto = useCallback(async () => {
    if (!targetCycle?.id || typeof updateCycleInterpretationOverrides !== 'function') return;
    try {
      await updateCycleInterpretationOverrides(targetCycle.id, {
        temperatureRise: temperatureRiseOverride,
        fertileStart: createAutoFertileStartOverride(),
      });
      await refreshFallbackCycle();
      setFertileStartEditing(false);
      toast({ title: 'Inicio fértil automático restaurado' });
    } catch (error) {
      console.error('Failed to reset fertile start override', error);
      toast({
        title: 'No se pudo volver a automático',
        description: 'Inténtalo de nuevo.',
        variant: 'destructive',
      });
    }
  }, [
    refreshFallbackCycle,
    targetCycle?.id,
    temperatureRiseOverride,
    toast,
    updateCycleInterpretationOverrides,
  ]);

  const handleTemperatureRiseDraftBaselineChange = useCallback((baselineTemp) => {
    setTemperatureRiseDraft((prev) => (
      Number(prev.baselineTemp) === Number(baselineTemp)
        ? prev
        : { ...prev, baselineTemp }
    ));
  }, []);

  const handleTemperatureRiseFirstHighSelect = useCallback((firstHighIsoDate) => {
    setTemperatureRiseDraft((prev) => (
      prev.firstHighIsoDate === firstHighIsoDate
        ? prev
        : { ...prev, firstHighIsoDate }
    ));
  }, []);

  const handleFertileStartDraftSelect = useCallback((isoDate) => {
    setFertileStartDraft((prev) => (
      prev.isoDate === isoDate ? prev : { ...prev, isoDate }
    ));
  }, []);

  const settingsDrawerInner = (
        <div className="flex h-full min-h-0 flex-col gap-6 rounded-l-2xl border border-rose-100/60 bg-white p-6 pt-[calc(env(safe-area-inset-top)+24px)] shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-titulo">Ajustes del gráfico</h2>
                <p className="text-sm text-slate-500">
                  Personaliza la visualización del gráfico
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-slate-400 hover:text-slate-600"
                onClick={() => setSettingsOpen(false)}
                aria-label="Cerrar ajustes del gráfico"
              >
                ×
              </Button>
            </div>
            <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
              <button type="button" className="w-full rounded-2xl border border-rose-100 bg-rose-50/30 p-4 text-left text-sm font-semibold text-slate-700"
                onClick={() => { setCustomizationOpen(true); setSettingsOpen(false); }}>
                Personalizar gráfica
              </button>
              {temporaryCurve && (
                <button type="button" className="w-full rounded-2xl border border-rose-100 p-4 text-left text-sm text-[#704554]"
                  disabled={temperatureRiseEditing || fertileStartEditing}
                  onClick={() => {
                    setSettingsOpen(false);
                    setTemporaryCurve(false); setShowManualBaseline(false); setShowInterpretation(false);
                  }}>
                  Volver a mi vista guardada
                </button>
              )}
                            <button
                type="button"
                className="w-full rounded-2xl border border-rose-100/70 bg-rose-50/30 p-4 text-left shadow-[0_6px_18px_rgba(104,72,86,0.08)] transition hover:border-rose-200 hover:bg-rose-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
                onClick={openInterpretationSettings}
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#D85C70]">
                        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <h3 className="text-sm font-semibold text-slate-700">
                        Ajustes de interpretación
                      </h3>
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-2 text-xs">
                  {interpretationCardRows.map(({ label, value }) => (
                    <React.Fragment key={label}>
                      <span className={`flex min-h-[30px] items-center py-1 font-medium ${
  label === 'Inicio fértil'
    ? 'text-[#A64D72]'
    : label === 'Subida térmica'
      ? 'text-[#A15467]'
      : label === 'Cálculos'
        ? 'text-[#486E8C]'
        : 'text-slate-700'
}`}>
  {label}
</span>
                      <span className={`min-w-0 py-1 text-right text-[11px] font-medium leading-4 ${
                        value === 'Manual' ? 'text-[#B9495F]'
                          : value === 'Ignorada' || value === 'Cálculo omitido' ? 'text-amber-700'
                          : label === 'Cálculos' && value !== 'Sin cálculos activos' ? 'text-[#4E7393]'
                          : 'text-slate-600'
                      }`}>{value}</span>
                    </React.Fragment>
                  ))}
                </div>
              </button>
              
<div>
  <button
    type="button"
    role="switch"
    aria-label="Modo postparto"
    aria-checked={cyclePostpartumMode}
    onClick={() => handlePostpartumChange(!cyclePostpartumMode)}
    className={`flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-[background-color,border-color,box-shadow] duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-300 ${cyclePostpartumMode
      ? 'border-rose-200 bg-rose-50 shadow-[0_6px_18px_rgba(216,92,112,0.12)]'
      : 'border-rose-200/80 bg-white shadow-[0_6px_18px_rgba(104,72,86,0.08)] hover:bg-rose-50/45'}`}
  >
    <span className="min-w-0 text-sm font-semibold text-slate-700">Modo postparto</span>
    <SwitchIndicator checked={cyclePostpartumMode} icon={Baby} />
  </button>
  {cyclePostpartumMode && (
    <p className="mt-2 px-1 text-xs leading-relaxed text-[#D85C70]">
      Postparto activo: se aplicarán sus reglas correspondientes
    </p>
  )}
</div>

<div className="rounded-2xl border border-rose-100/70 bg-rose-50/30 p-4 shadow-[0_6px_18px_rgba(104,72,86,0.08)]">
  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
    <Label htmlFor="toggle-relations-row" className="text-sm font-semibold text-slate-700">
      Mostrar relaciones
    </Label>

    <Checkbox
      id="toggle-relations-row"
      variant="switch"
      checked={chartSettings.showRelationsRow}
      onCheckedChange={handleRelationsSettingChange}
    />

    <p className="col-span-2 text-xs leading-relaxed text-slate-500">
      Añade una fila para visualizar las relaciones sexuales.
    </p>
  </div>
</div>

            </div> 
          </div>
      );
  const locationStateCandidates = location?.state?.fertilityCalculatorCandidates;
  const cycleCandidates = targetCycle?.fertilityCalculatorCandidates;
  const storedFertilityCalculatorCandidates = useMemo(() => {
    const sourceArray = [
      Array.isArray(locationStateCandidates) ? locationStateCandidates : null,
      Array.isArray(cycleCandidates) ? cycleCandidates : null,
    ].find((candidates) => Array.isArray(candidates) && candidates.length > 0);

    if (!sourceArray) {
      return null;
    }

    return sourceArray
      .map((candidate) => {
        if (!candidate) return null;
        const { source, day, reason } = candidate;
        if (source !== 'CPM' && source !== 'T8') {
          return null;
        }
        const numericDay = Number(day);
        if (!Number.isFinite(numericDay)) {
          return null;
        }
        return {
          source,
          day: numericDay,
          reason: typeof reason === 'string' ? reason : '',
        };
      })
      .filter(Boolean);
  }, [locationStateCandidates, cycleCandidates]);
  
  const automaticCalculatorCandidates = useMemo(() => {
    const cpmCandidate = computeCpmCandidateFromCycles(fertilityCalculatorCycles);
    const t8Candidate = computeT8CandidateFromCycles(
      fertilityCalculatorCycles,
      computeOvulationMetrics
    );

    const candidates = [];

    if (cpmSelection === 'auto' && cpmCandidate) {
      candidates.push(cpmCandidate);
    }

    if (t8Selection === 'auto' && t8Candidate) {
      candidates.push(t8Candidate);
    }

    return candidates;
  }, [fertilityCalculatorCycles, cpmSelection, t8Selection]);

  const manualCalculatorCandidates = useMemo(() => {
    const candidates = [];
    const addManualCandidate = (selection, source, finalValue, baseValue) => {
      if (selection !== 'manual') {
        return;
      }
      const numericDay = Number(finalValue);
      if (!Number.isFinite(numericDay) || numericDay <= 0) {
        return;
      }

      const numericBase = Number(baseValue);
      const hasBase = Number.isFinite(numericBase) && numericBase > 0;
      const formattedBase = hasBase
        ? Number.isInteger(numericBase)
          ? `${numericBase}`
          : `${Number(numericBase.toFixed(2))}`
        : null;
      const baseLabel = hasBase
        ? source === 'CPM'
          ? `ciclo base: ${formattedBase} días`
          : `base ${formatCalculatorSourceLabel(source)}: ${formattedBase}`
        : null;
      const reason = baseLabel
        ? `Manual desde dashboard (${baseLabel})`
        : 'Manual desde dashboard';

      candidates.push({
        source,
        day: Math.max(1, numericDay),
        reason,
        kind: 'calculator',
        isManual: true,
        manualBase: hasBase ? numericBase : null,
      });
    };

    addManualCandidate(cpmSelection, 'CPM', manualCpmPreference, manualCpmBasePreference);
    addManualCandidate(t8Selection, 'T8', manualT8Preference, manualT8BasePreference);

    return candidates;
  }, [
    cpmSelection,
    manualCpmPreference,
    manualCpmBasePreference,
    manualT8Preference,
    manualT8BasePreference,
    t8Selection,
  ]);

  const combinedFertilityCalculatorCandidates = useMemo(() => {
    const storedMap = new Map();
    (Array.isArray(storedFertilityCalculatorCandidates)
      ? storedFertilityCalculatorCandidates
      : []
    ).forEach((candidate) => {
      const key = normalizeCalculatorSource(candidate?.source);
      if (!key) return;
      storedMap.set(key, candidate);
    });

    const manualMap = new Map();
    manualCalculatorCandidates.forEach((candidate) => {
      const key = normalizeCalculatorSource(candidate?.source);
      if (!key) return;
      manualMap.set(key, candidate);
    });

    const selectedCpmCandidate =
      cpmSelection === 'manual'
        ? manualMap.get('CPM') ?? storedMap.get('CPM') ?? null
        : cpmSelection === 'auto'
          ? automaticCalculatorCandidates.find(
              (candidate) => normalizeCalculatorSource(candidate?.source) === 'CPM'
            ) ?? null
          : null;

    const selectedT8Candidate =
      t8Selection === 'manual'
        ? manualMap.get('T8') ?? storedMap.get('T8') ?? null
        : t8Selection === 'auto'
          ? automaticCalculatorCandidates.find(
              (candidate) => normalizeCalculatorSource(candidate?.source) === 'T8'
            ) ?? null
          : null;

    return [selectedCpmCandidate, selectedT8Candidate].filter(Boolean);
  }, [
    automaticCalculatorCandidates,
    cpmSelection,
    manualCalculatorCandidates,
    storedFertilityCalculatorCandidates,
    t8Selection,
  ]);

  const calculatorInterpretationItems = useMemo(() => {
    const getCandidateDay = (source) => {
      const candidate = combinedFertilityCalculatorCandidates.find(
        (item) => normalizeCalculatorSource(item?.source) === source
      );
      const numericDay = Number(candidate?.day);
      return Number.isFinite(numericDay) && numericDay > 0 ? numericDay : null;
    };

    const formatCalculatorItemValue = ({ mode, value }) => {
      if (mode === 'none') return 'Sin usar';

      if (value === null || value === undefined || value === '') {
        return 'Sin datos todavía';
      }

      const numericValue = Number(value);
      if (!Number.isFinite(numericValue) || numericValue <= 0) {
        return 'Sin datos todavía';
      }

      return `Día ${Math.round(numericValue)}`;
    };

    const buildItem = ({ key, label, source, mode, manualValue }) => {
      const manualDay = Number(manualValue);
      const validManualDay = Number.isFinite(manualDay) && manualDay > 0 ? manualDay : null;
      const autoDay = getCandidateDay(source);

      if (mode === 'none') {
        return {
          key,
          label,
          value: formatCalculatorItemValue({ mode }),
          status: 'Sin usar',
          enabled: mode !== 'none',
        };
      }

      if (mode === 'manual') {
        return {
          key,
          label,
          value: formatCalculatorItemValue({ mode, value: validManualDay }),
          status: 'Manual',
          enabled: true,
        };
      }

      return {
        key,
        label,
        value: formatCalculatorItemValue({ mode, value: autoDay }),
        status: 'Automático',
        enabled: true,
      };
    };

    return [
      buildItem({
        key: 'cpm',
        label: 'CPM',
        source: 'CPM',
        mode: cpmSelection,
        manualValue: manualCpmPreference,
      }),
      buildItem({
        key: 't8',
        label: 'T-8',
        source: 'T8',
        mode: t8Selection,
        manualValue: manualT8Preference,
      }),
    ];
  }, [
    combinedFertilityCalculatorCandidates,
    cpmSelection,
    manualCpmPreference,
    manualT8Preference,
    t8Selection,
  ]);

  const calculatorInterpretationSummary = useMemo(() => {
    if (cyclePostpartumMode) return 'Omitido por postparto';
    const active = calculatorInterpretationItems
      .filter((item) => item.enabled && item.status !== 'Sin usar')
      .map((item) => item.label);

    if (active.length === 2) return 'CPM y T-8 activos';
    if (active[0] === 'CPM') return 'Solo CPM activo';
    if (active[0] === 'T-8') return 'Solo T-8 activo';
    return 'Sin cálculos activos';
  }, [calculatorInterpretationItems, cyclePostpartumMode]);

  const handleCalculatorEditFromInterpretation = useCallback((calculatorKey) => {
    if (calculatorKey === 'cpm') {
      calculatorEditor.handleOpenCpmDialog();
      return;
    }

    if (calculatorKey === 't8') {
      calculatorEditor.handleOpenT8Dialog();
    }
  }, [calculatorEditor]);

  const effectiveTemperatureDetailsForFertileStart = useMemo(
    () =>
      hasIgnoredTemperatureRiseOverride
        ? null
        : hasManualTemperatureRiseOverride
        ? manualTemperatureRiseEvaluation?.ovulationDetails ?? null
        : automaticTemperatureRiseMetrics?.ovulationDetails ?? null,
    [
      automaticTemperatureRiseMetrics?.ovulationDetails,
      hasIgnoredTemperatureRiseOverride,
      hasManualTemperatureRiseOverride,
      manualTemperatureRiseEvaluation?.ovulationDetails,
    ]
  );
  const ignoredTemperatureRiseSummary = useMemo(
    () => ({
      baselineTemp: null,
      firstHighIsoDate: null,
      confirmationIsoDate: null,
      rule: 'ignored',
      status: 'ignored',
      warnings: [],
    }),
    []
  );

  const buildFertilityStartOutput = useCallback(
    (manualIsoDate = null) => {
      const manualIndex = manualIsoDate
        ? interpretationProcessedData.findIndex((point) => point?.isoDate === manualIsoDate)
        : -1;

      return computeFertilityStartOutput({
        processedData: interpretationProcessedData,
        config: fertilityStartConfig,
        calculatorCandidates: combinedFertilityCalculatorCandidates,
        context: {
          peakDayIndex: Number.isInteger(effectiveTemperatureDetailsForFertileStart?.peakDayIndex)
            ? effectiveTemperatureDetailsForFertileStart.peakDayIndex
            : null,
          postPeakStartIndex: Number.isInteger(
            effectiveTemperatureDetailsForFertileStart?.peakInfertilityStartIndex
          )
            ? effectiveTemperatureDetailsForFertileStart.peakInfertilityStartIndex
            : null,
          peakThirdDayIndex: Number.isInteger(effectiveTemperatureDetailsForFertileStart?.thirdDayIndex)
            ? effectiveTemperatureDetailsForFertileStart.thirdDayIndex
            : null,
          temperatureInfertileStartIndex: Number.isInteger(
            effectiveTemperatureDetailsForFertileStart?.infertileStartIndex
          )
            ? effectiveTemperatureDetailsForFertileStart.infertileStartIndex
            : null,
          temperatureConfirmationIndex: Number.isInteger(
            effectiveTemperatureDetailsForFertileStart?.confirmationIndex
          )
            ? effectiveTemperatureDetailsForFertileStart.confirmationIndex
            : null,
          temperatureRule: effectiveTemperatureDetailsForFertileStart?.rule ?? null,
          todayIndex: null,
        },
        fertileStartOverride:
          manualIndex >= 0
            ? {
                mode: 'manual',
                isoDate: manualIsoDate,
                index: manualIndex,
              }
            : null,
      });
    },
    [
      combinedFertilityCalculatorCandidates,
      effectiveTemperatureDetailsForFertileStart,
      fertilityStartConfig,
      interpretationProcessedData,
    ]
  );

  const buildFertileStartSummary = useCallback(
    ({ output, isoDate = null, manual = false }) => {
      const index = manual
        ? interpretationProcessedData.findIndex((point) => point?.isoDate === isoDate)
        : Number.isInteger(output?.fertileStartFinalIndex)
          ? output.fertileStartFinalIndex
          : -1;
      const inCycle = index >= 0 && index < interpretationProcessedData.length;
      const point = inCycle ? interpretationProcessedData[index] : null;
      const warnings = [];
      const firstEstimateIndex = output?.debug?.firstEstimateIndex;
      const mucusStart = output?.debug?.mucusInfertileStartIndex;
      const tempStart = output?.debug?.temperatureInfertileIndex;

      if (manual && !inCycle && isoDate) {
        warnings.push('manual-date-out-of-cycle');
      }
      if (manual && inCycle && Number.isInteger(firstEstimateIndex) && index > firstEstimateIndex) {
        warnings.push('manual-after-calculated-closure');
      }
      if (manual && inCycle && Number.isInteger(mucusStart) && index > mucusStart) {
        warnings.push('manual-after-mucus-closure');
      }
      if (manual && inCycle && Number.isInteger(tempStart) && index > tempStart) {
        warnings.push('manual-after-temperature-closure');
      }

      return {
        isoDate: point?.isoDate ?? (manual ? isoDate : null),
        cycleDay: inCycle ? index + 1 : null,
        reasonLabel: manual ? 'Manual' : fertileStartReasonLabel(output),
        source: manual ? 'manual' : 'auto',
        status: manual
          ? warnings.length ? 'warning' : 'manual'
          : point?.isoDate ? 'auto' : 'insufficient',
        warnings,
      };
    },
    [interpretationProcessedData]
  );

  const automaticFertileStartOutput = useMemo(
    () => buildFertilityStartOutput(null),
    [buildFertilityStartOutput]
  );
  const automaticFertileStartSummary = useMemo(
    () => buildFertileStartSummary({ output: automaticFertileStartOutput }),
    [automaticFertileStartOutput, buildFertileStartSummary]
  );
  const manualFertileStartOutput = useMemo(
    () => buildFertilityStartOutput(fertileStartOverride.isoDate),
    [buildFertilityStartOutput, fertileStartOverride.isoDate]
  );
  const manualFertileStartSummary = useMemo(
    () =>
      buildFertileStartSummary({
        output: manualFertileStartOutput,
        isoDate: fertileStartOverride.isoDate,
        manual: hasManualFertileStartOverride,
      }),
    [
      buildFertileStartSummary,
      fertileStartOverride.isoDate,
      hasManualFertileStartOverride,
      manualFertileStartOutput,
    ]
  );
  const draftFertileStartSummary = useMemo(
    () =>
      buildFertileStartSummary({
        output: buildFertilityStartOutput(fertileStartDraft.isoDate),
        isoDate: fertileStartDraft.isoDate,
        manual: true,
      }),
    [buildFertileStartSummary, buildFertilityStartOutput, fertileStartDraft.isoDate]
  );
  const handleToggleRelations = async (point, hasRelations) => {
    try {
      if (!targetCycle?.id || !point?.isoDate) throw new Error('Falta el ciclo o la fecha');
      const record = targetCycle.data?.find((entry) => entry.isoDate === point.isoDate) || null;
      await addOrUpdateDataPoint(buildChartRecordPayload(record, point.isoDate, {
        had_relations: hasRelations, measurementsComplete: false,
      }), record, targetCycle.id);
      await refreshFallbackCycle();
      toast({ title: getRelationsToastMessage(hasRelations), duration: 1400 });
    } catch (error) {
      toast({ title: 'Error', description: 'No se pudieron actualizar las relaciones sexuales', variant: 'destructive' });
      throw error;
    }
  };

  const handleTogglePeak = async (record, shouldMarkAsPeak = true) => {
    if (!targetCycle?.id || !record?.isoDate) {
      const error = new Error('Falta el ciclo o la fecha');
      toast({ title: 'Error', description: 'No se pudo actualizar el día pico', variant: 'destructive' });
      throw error;
    }

    const markAsPeak = shouldMarkAsPeak ?? !(
      record.peak_marker === 'peak' || record.peakStatus === 'P'
    );

    const peakMode = !markAsPeak ? 'remove' : currentPeakIsoDate && currentPeakIsoDate !== record.isoDate ? 'update' : 'assign';
    setIsProcessing(true);
    try {
      const latest = targetCycle.data?.find((entry) => entry.isoDate === record.isoDate) || record;
      const payload = buildChartRecordPayload(latest, record.isoDate, { peak_marker: markAsPeak ? 'peak' : null, measurementsComplete: false });

      const existingRecord =
        record?.id && !String(record.id).startsWith('placeholder-') ? record : null;

      await addOrUpdateDataPoint(payload, existingRecord, targetCycle.id);
      await refreshFallbackCycle();
      toast({ title: getPeakDayToastMessage(peakMode), duration: 1400 });
    } catch (error) {
      console.error('Error toggling peak marker:', error);
      toast({ title: 'Error', description: 'No se pudo actualizar el día pico', variant: 'destructive' });
      throw error;
    } finally {
      setIsProcessing(false);
    }
  };
  const handleCloseForm = useCallback(() => {
    dateMeasurementLoad.current += 1;
    setShowForm(false);
    setEditingRecord(null);
    setInitialSectionKey(null);
    setFocusedField(null);
  }, []);

  const handleOpenNewCycleDialog = useCallback((initialIsoDate = null) => {
    setNewCyclePrefillDate(initialIsoDate || editingRecord?.isoDate || null);
    setShowNewCycleDialog(true);
  }, [editingRecord?.isoDate]);

  const handleSave = async (data, { keepFormOpen = false } = {}) => {
    if (!targetCycle?.id) return;
    setIsProcessing(true);
    if (keepFormOpen) {
      keepFormOpenUntilRef.current = Date.now() + 500;
    }
    try {
      await addOrUpdateDataPoint(data, editingRecord, targetCycle.id);
      if (isUsingFallbackCycle) {
        const refreshed = await getCycleById(targetCycle.id);
        if (refreshed) {
          setFetchedCycle(refreshed);
        }
      }
      if (!keepFormOpen) {
        setShowForm(false);
        setEditingRecord(null);
        setInitialSectionKey(null);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const closePhaseOverlay = useCallback(() => {
    setPhaseOverlay(null);
  }, []);
  const closePhaseEducationOverlay = useCallback(() => {
    setPhaseEducationOverlay(null);
  }, []);
  const toggleInterpretation = () => {
    setShowInterpretation((current) => {
      const next = !current;
      if (!next) {
        setPhaseOverlay(null);
        setPhaseEducationOverlay(null);
      }
      return next;
    });
  };
  useEffect(() => {
    if (!showInterpretation && (phaseOverlay || phaseEducationOverlay)) {
      setPhaseOverlay(null);
      setPhaseEducationOverlay(null);
    }
  }, [phaseEducationOverlay, phaseOverlay, showInterpretation]);
  useEffect(() => {
    if (!phaseOverlay) return undefined;

    const handlePointerDown = (event) => {
      if (phaseOverlayCardRef.current?.contains(event.target)) {
        return;
      }
      closePhaseOverlay();
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closePhaseOverlay();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closePhaseOverlay, phaseOverlay]);
  const handleInterpretationClick = (event) => {
    event.preventDefault();
    if (ignoreNextClickRef.current) {
      ignoreNextClickRef.current = false;
      return;
    }
    toggleInterpretation();
  };

  const handleInterpretationPointerUp = (event) => {
    if (event.pointerType === 'touch') {
      event.preventDefault();
      ignoreNextClickRef.current = true;
      toggleInterpretation();
    }
  };

  const handleFormOpenChange = useCallback((open) => {
    if (open) {
      setShowForm(true);
      return;
    }

    if (Date.now() < keepFormOpenUntilRef.current) {
      return;
    }

    handleCloseForm();
  }, [handleCloseForm]);

  const formatDateFromIndex = useCallback(
    (index) => {
      if (!Number.isInteger(index) || index < 0 || index >= mergedData.length) return '—';
      const entry = mergedData[index];
      const dateValue = entry?.isoDate ?? entry?.date;
      if (!dateValue) return '—';
      try {
        const parsedDate = typeof dateValue === 'string' ? parseISO(dateValue) : dateValue;
        return format(parsedDate, 'dd/MM');
      } catch (error) {
        console.error('Error formatting date from index', error);
        return '—';
      }
    },
    [mergedData]
  );

  const handleShowPhaseInfo = useCallback(
    (info = {}) => {
      if (!info) return;
      const phase = info.phase ?? null;
      const reasons = info.reasons ?? {};
      const aggregate = reasons?.aggregate ?? null;
      const usedCandidates = Array.isArray(aggregate?.usedCandidates) ? aggregate.usedCandidates : [];
      const fertileWindow = reasons?.window ?? reasons?.fertileWindow ?? null;
      const source = info?.source ?? reasons?.source ?? null;

const isManualFertileStart =
  source === 'manual' ||
  reasons?.source === 'manual' ||
  reasons?.fertileStartOverride?.mode === 'manual' ||
  reasons?.details?.fertileStartOverride?.mode === 'manual' ||
  info?.status === 'manual' ||
  info?.status === 'manual-boundary';

const isManualFertile =
  phase === 'fertile' && isManualFertileStart;
      const temperatureSource = reasons?.temperature?.source ?? reasons?.temperature?.mode ?? null;
      const isManualTemperature = temperatureSource === 'manual';
      const warningCodes = [
        ...(Array.isArray(info?.warnings) ? info.warnings : []),
        ...(Array.isArray(reasons?.warnings) ? reasons.warnings : []),
      ].filter(Boolean);
      const fertileStartIndex = Number.isInteger(reasons?.startIndex)
        ? reasons.startIndex
        : Number.isInteger(reasons?.fertileStartFinalIndex)
          ? reasons.fertileStartFinalIndex
          : null;

      const postpartumActive = cyclePostpartumMode;

      const normalizeSource = (candidate) =>
        (candidate?.source ?? candidate?.originalSource ?? '').toString().toUpperCase();

      const findCandidateForStart = () => {
        const dayNumber = Number.isInteger(fertileStartIndex) ? fertileStartIndex + 1 : null;
        if (!dayNumber) return { candidate: null, dayNumber: null };
        const match = usedCandidates.find(
          (candidate) => Number.isFinite(candidate?.day) && Math.round(candidate.day) === dayNumber
        );
        return { candidate: match ?? usedCandidates[0] ?? null, dayNumber };
      };

      const getValidPhaseDate = (index) => {
        const formattedDate = formatDateFromIndex(index);
        return typeof formattedDate === 'string' && /^\d{2}\/\d{2}$/.test(formattedDate)
          ? formattedDate
          : null;
      };

      const formatFertileStartConsequence = (date) =>
        date ? `Ventana fértil desde el ${date}.` : 'Ventana fértil abierta.';

      const formatInfertileStartConsequence = (date) =>
        date ? `Inicio fase postovulatoria confirmada desde el ${date}.` : 'Inicio fase postovulatoria calculada.';

      const getManualWarningText = () => {
        const warnings = new Set(warningCodes);
        if (warnings.has('manual-after-absolute-closure')) {
          return 'El inicio fértil manual queda dentro de una fase postovulatoria ya confirmada. Revisa este ajuste porque contradice el cierre por moco y temperatura.';
        }
        if (
          warnings.has('manual-after-mucus-closure') &&
          warnings.has('manual-after-temperature-closure')
        ) {
          return 'El inicio fértil manual queda después de cierres por moco y temperatura. Revisa si la fecha manual es coherente con los criterios ya registrados.';
        }
        if (warnings.has('manual-after-mucus-closure')) {
          return 'El inicio fértil manual queda después del cierre por moco. Revisa si la fecha manual es coherente con ese criterio.';
        }
        if (warnings.has('manual-after-temperature-closure')) {
          return 'El inicio fértil manual queda después de la confirmación térmica. Revisa si la fecha manual es coherente con ese criterio.';
        }
        return null;
      };

      const getStartCauseKind = () => {
  if (isManualFertileStart) return 'manual';

  const { candidate } = findCandidateForStart();
        const source = normalizeSource(candidate);
        if (source === 'CPM') return 'cpm';
        if (source === 'T8' || source === 'T-8') return 't8';

        const reasonText = (candidate?.reason ?? '').toUpperCase();
        if (reasonText === 'P' || reasonText.includes('PEAK') || reasonText.includes('PICO')) {
          return 'peak';
        }
        if (
          reasonText.includes('M+') ||
          reasonText === 'F' ||
          reasonText.includes('WHITE') ||
          reasonText.includes('CLARA')
        ) {
          return 'highMucus';
        }
        if (reasonText === 'M' || reasonText.includes('MOCO')) {
          return 'mucus';
        }
        if (reasonText.includes('S') || reasonText.includes('BIP')) {
          return 'sign';
        }
        if (reasons?.source === 'marker' || reasons?.details?.explicitStartDay != null) {
          return 'sign';
        }
        if (!reasonText && !source) return null;
        return 'sign';
      };

      const getFertileStartExplanation = () => {
        switch (getStartCauseKind()) {
          case 'mucus':
            return 'Termina porque se ha registrado moco.';
          case 'highMucus':
            return 'Termina porque se ha registrado moco de mayor fertilidad.';
          case 'peak':
            return 'Termina porque se ha registrado día pico.';
          case 'cpm':
            return 'Termina por cálculo CPM.';
          case 't8':
            return 'Termina por cálculo T-8.';
          case 'sign':
            return 'Termina porque se ha registrado un signo fértil.';
            case 'manual':
  return 'Termina porque se ha fijado manualmente el inicio de la ventana fértil.';
          default:
            return 'Termina porque se ha registrado un signo fértil.';
        }
      };

      const getFertileOpeningExplanation = () => {
  switch (getStartCauseKind()) {
    case 'manual':
      return 'Inicio fértil fijado manualmente.';
    case 'mucus':
      return 'Comienza porque se ha registrado moco.';
    case 'highMucus':
      return 'Comienza porque se ha registrado moco de mayor fertilidad.';
    case 'peak':
      return 'Comienza porque se ha marcado el día pico.';
    case 'cpm':
      return 'Comienza por cálculo CPM.';
    case 't8':
      return 'Comienza por cálculo T-8.';
    case 'sign':
      return 'Comienza porque se ha registrado un signo fértil.';
    default:
      return 'La ventana fértil está abierta.';
  }
};

      const incomingTitle =
        typeof info?.label === 'string' && info.label.trim()
          ? info.label
          : typeof info?.message === 'string' && info.message.trim()
            ? info.message
            : '';

      let title = '';
      let message = '';
      let description = null;

      if (phase === 'relativeInfertile') {
        title = incomingTitle || 'Relativamente infértil';
        const currentLimitIndex = Number.isInteger(info?.limitIndex)
          ? info.limitIndex
          : Number.isInteger(info?.endIndex)
            ? info.endIndex
            : Number.isInteger(info?.todayIndex)
              ? info.todayIndex
              : null;
        const fertileStarted = Number.isInteger(fertileStartIndex)
          && Number.isInteger(currentLimitIndex)
          && fertileStartIndex <= currentLimitIndex;
        const startDate = getValidPhaseDate(fertileStartIndex);

        if (!fertileStarted) {
  message = 'Todavía no hay inicio fértil calculado.';
  description = 'Faltan datos para abrir la ventana fértil.';
} else if (isManualFertileStart) {
  message = 'Termina porque se ha fijado manualmente el inicio de la ventana fértil.';
  description = startDate
    ? `Ventana fértil manual desde el ${startDate}.`
    : 'Ventana fértil manual abierta.';
} else {
  message = getFertileStartExplanation();
  description = formatFertileStartConsequence(startDate);
}

              } else if (phase === 'fertile') {
        title = incomingTitle || 'Fértil';

        const mucusClosureIndex = Number.isInteger(fertileWindow?.mucusInfertileStartIndex)
          ? fertileWindow.mucusInfertileStartIndex
          : Number.isInteger(reasons?.details?.mucusInfertileStartIndex)
            ? reasons.details.mucusInfertileStartIndex
            : null;

        const temperatureClosureIndex = Number.isInteger(
          fertileWindow?.temperatureInfertileStartIndex
        )
          ? fertileWindow.temperatureInfertileStartIndex
          : Number.isInteger(reasons?.details?.temperatureInfertileIndex)
            ? reasons.details.temperatureInfertileIndex
            : Number.isInteger(reasons?.details?.temperatureInfertileStartIndex)
              ? reasons.details.temperatureInfertileStartIndex
              : null;

        const hasMucusClosure = Number.isInteger(mucusClosureIndex);
        const hasTemperatureClosure = Number.isInteger(temperatureClosureIndex);

        const fertileStartDate = getValidPhaseDate(
          Number.isInteger(info?.startIndex)
            ? info.startIndex
            : fertileStartIndex
        );

        const nextPhaseStartIndex = Number.isInteger(info?.endIndex)
          ? info.endIndex + 1
          : Number.isInteger(fertileWindow?.postOvulatoryStartIndex)
            ? fertileWindow.postOvulatoryStartIndex
            : null;

        const nextPhaseStartDate = getValidPhaseDate(nextPhaseStartIndex);

        const getFertileEndExplanation = () => {
          if (!hasMucusClosure && !hasTemperatureClosure) {
            return 'Aún no hay criterio de cierre por moco ni por temperatura.';
          }

          if (!Number.isInteger(nextPhaseStartIndex) || !nextPhaseStartDate) {
            return 'La fase fértil sigue abierta hasta el siguiente criterio de cierre disponible.';
          }

          const endsByMucus = Number.isInteger(mucusClosureIndex)
            && nextPhaseStartIndex === mucusClosureIndex;
          const endsByTemperature = Number.isInteger(temperatureClosureIndex)
            && nextPhaseStartIndex === temperatureClosureIndex;

          if (endsByMucus && endsByTemperature) {
            return `Finaliza porque comienzan los criterios de cierre por moco y temperatura desde el ${nextPhaseStartDate}.`;
          }

          if (endsByMucus) {
            return `Finaliza por día pico desde el ${nextPhaseStartDate}.`;
          }

          if (endsByTemperature) {
            return `Finaliza por confirmación térmica desde el ${nextPhaseStartDate}.`;
          }

          const closureCandidates = [
            Number.isInteger(mucusClosureIndex)
              ? { type: 'mucus', index: mucusClosureIndex }
              : null,
            Number.isInteger(temperatureClosureIndex)
              ? { type: 'temperature', index: temperatureClosureIndex }
              : null,
          ].filter(Boolean);

          const firstClosure = closureCandidates
            .filter((candidate) => candidate.index >= 0)
            .sort((a, b) => a.index - b.index)[0];

          if (firstClosure?.type === 'mucus') {
            return `Finaliza por día pico desde el ${nextPhaseStartDate}.`;
          }

          if (firstClosure?.type === 'temperature') {
            return `Finaliza por confirmación térmica desde el ${nextPhaseStartDate}.`;
          }

          return `Finaliza antes de la siguiente fase desde el ${nextPhaseStartDate}.`;
        };

        if (isManualFertile) {
          message = fertileStartDate
            ? `Inicio fértil manual desde el ${fertileStartDate}.`
            : 'Inicio fértil fijado manualmente.';
          description = getFertileEndExplanation();
        } else {
          message = fertileStartDate
            ? `${getFertileOpeningExplanation()} Desde el ${fertileStartDate}.`
            : getFertileOpeningExplanation();
          description = getFertileEndExplanation();
        }
      } else if (phase === 'postOvulatory') {
  const displayLabel = (info?.displayLabel ?? info?.label ?? '').toLowerCase();
  const status = info?.status ?? reasons?.status ?? null;
  const segmentStartDate = getValidPhaseDate(info?.startIndex);

  if (status === 'absolute' || info?.displayLabel === 'Infertilidad postovulatoria confirmada') {
  title = incomingTitle || 'Infertilidad postovulatoria confirmada';
  message = isManualTemperature
    ? postpartumActive
      ? 'Cierre por moco posparto registrado y subida térmica manual confirmada.'
      : 'Cierre por moco registrado y subida térmica manual confirmada.'
    : postpartumActive
      ? 'Cierre por moco posparto registrado y temperatura confirmada.'
      : 'Cierre por moco registrado y subida de temperatura confirmada.';
  description = formatInfertileStartConsequence(segmentStartDate);
} else if (displayLabel.includes('moco')) {
    title = incomingTitle || 'Infertilidad estimada por moco';
    message = 'Hay cierre por moco registrado.';
    description = 'Falta confirmación por temperatura.';
  } else if (displayLabel.includes('temperatura')) {
    title = incomingTitle || 'Infertilidad estimada por temperatura';
    message = isManualTemperature
      ? 'La subida de temperatura se ha fijado manualmente y está confirmada.'
      : 'La subida de temperatura está confirmada.';
    description = 'Falta cierre por moco.';
  } else {
    title = incomingTitle || 'Fase postovulatoria';
    message = status === 'pending'
      ? 'La ventana fértil está abierta.'
      : 'No hay datos suficientes para explicar esta fase.';
    description = status === 'pending'
      ? 'Aún no hay cierre por moco ni por temperatura.'
      : 'Revisa los registros del ciclo.';
  }
      } else if (phase === 'nodata') {
        const status = reasons?.status ?? info?.status ?? null;
        if (status === 'no-fertile-window') {
          title = incomingTitle || 'Sin ventana fértil identificable';
          message = 'Todavía no hay inicio fértil calculado.';
          description = 'Faltan datos para abrir la ventana fértil.';
        } else {
          title = incomingTitle || 'Sin datos suficientes';
          message = 'No hay datos suficientes para explicar esta fase.';
          description = 'Revisa los registros del ciclo.';
        }
      } else if (info?.message) {
        title = incomingTitle;
        message = 'No hay datos suficientes para explicar esta fase.';
        description = 'Revisa los registros del ciclo.';
      } else {
        return;
      }

      if (!title) {
        return;
      }

      const educationPayload = {
        ...info,
        phase,
        status: info.status ?? reasons?.status ?? null,
        source: info.source ?? reasons?.source ?? null,
        reasons,
        message,
        label: title,
        displayLabel: info.displayLabel ?? title,
        startIndex: info.startIndex,
        endIndex: info.endIndex,
        limitIndex: info.limitIndex,
        warnings: warningCodes,
      };

      setPhaseOverlay({
        title,
        message,
        description,
        warning: getManualWarningText(),
        postpartumActive,
        educationPayload,
      });
    },
    [cyclePostpartumMode, formatDateFromIndex]
  );

  const handleOpenPhaseEducationFromTooltip = useCallback(
    (payload = null) => {
      if (!payload) return;
      const education = getPhaseEducationContent({
        ...payload,
        postpartumActive: cyclePostpartumMode,
        fertilityStartConfig,
        cpmSelection,
        t8Selection,
        formatDateFromIndex,
      });

      if (!education) return;
      setPhaseOverlay(null);
      setPhaseEducationOverlay(education);
    },
    [
      cpmSelection,
      cyclePostpartumMode,
      fertilityStartConfig,
      formatDateFromIndex,
      t8Selection,
    ]
  );

  const handleToggleFullScreen = () => {
  const isCurrentlyLandscape =
    !viewport.portrait;

  if (!isFullScreen) {
    autoFullscreenRef.current = false;
    suppressAutoFullscreenUntilPortraitRef.current = false;

    isFullScreenRef.current = true;
    forceLandscapeRef.current = true;

    setIsFullScreen(true);
    setForceLandscape(true);

    return;
  }

  // Si venimos de auto-fullscreen por giro de iPhone,
  // el primer toque convierte el modo en manual fijo
  // en vez de sacarnos del fullscreen.
  if (autoFullscreenRef.current) {
    autoFullscreenRef.current = false;
    suppressAutoFullscreenUntilPortraitRef.current = true;

    isFullScreenRef.current = true;
    forceLandscapeRef.current = true;

    setIsFullScreen(true);
    setForceLandscape(true);

    return;
  }

  // Salida real de fullscreen manual
  autoFullscreenRef.current = false;
  suppressAutoFullscreenUntilPortraitRef.current = isCurrentlyLandscape;

  forceLandscapeRef.current = false;
  isFullScreenRef.current = false;

  setForceLandscape(false);

  const nextOrientation =
    !viewport.portrait
      ? 'landscape'
      : 'portrait';

  setOrientation(nextOrientation);
  setIsFullScreen(false);
};

  return (
    <MainLayout chartSurface hideBottomNav={isFullScreen} statusBarBackground={baseStyle.backgroundColor}>
      <div ref={chartSurfaceProbeRef} aria-hidden="true"
        className={isFullScreen ? 'chart-surface-probe chart-surface-fullscreen' : 'chart-surface-probe relative w-full h-full'} />
      <div data-chart-surface className="z-50 overflow-hidden" style={containerStyle}>
        {chartCycleLabel && (
  <div className="pointer-events-none absolute z-[120]" style={{ inset: 0 }}>
    {isRotatedFullScreen ? (
  <div
    style={{
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: `${viewport.h}px`,
      height: `${viewport.w}px`,
      transform: 'translate(-50%, -50%) rotate(90deg)',
      transformOrigin: 'center center',
    }}
  >
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '12px',
        transform: 'translateX(-50%)',
      }}
    >
      <div className="flex items-center justify-center gap-2">
        <div className="inline-flex max-w-[min(72vw,20rem)] items-center justify-center whitespace-nowrap rounded-full border border-rose-200/80 bg-white/70 px-3 py-1 text-center text-[11px] font-semibold leading-none text-slate-600 shadow-sm shadow-rose-100/70 backdrop-blur-sm">
          {chartCycleLabel}
        </div>

        {showHiddenTemperatures && <HiddenTemperatureIndicator />}
        {cyclePostpartumMode && (
          <span
            className="inline-flex items-center justify-center rounded-full border border-rose-200 bg-rose-50/90 p-1.5 text-rose-600 backdrop-blur-sm"
            aria-label="Modo postparto activado"
            title="Modo postparto activado"
          >
            <Baby className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  </div>
) : (
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '12px',
          transform: 'translateX(-50%)',
        }}
      >
        <div className="flex items-center justify-center gap-1.5">
  <div className="inline-flex max-w-[min(72vw,20rem)] items-center justify-center whitespace-nowrap rounded-full border border-rose-200/80 bg-white/70 px-3 py-1 text-center text-[11px] font-semibold leading-none text-slate-600 shadow-sm shadow-rose-100/70 backdrop-blur-sm">
    {chartCycleLabel}
  </div>

  {showHiddenTemperatures && <HiddenTemperatureIndicator />}
  {cyclePostpartumMode && (
    <span
      className="inline-flex items-center justify-center rounded-full border border-rose-200 bg-rose-50/90 p-1.5 text-rose-600 backdrop-blur-sm"
      aria-label="Modo postparto activado"
      title="Modo postparto activado"
    >
      <Baby className="h-3.5 w-3.5" aria-hidden="true" />
    </span>
  )}
</div>
      </div>
    )}
  </div>
)}
        <ChartControls
          isFullScreen={isFullScreen}
          isLandscapeFullscreen={isLandscapeFullscreen}
          showBackToCycleRecords={showBackToCycleRecords}
          targetCycleId={targetCycle.id}
          showInterpretation={showInterpretation}
          showManualBaseline={hasThermalCurve && showManualBaseline}
          onToggleInterpretation={handleInterpretationClick}
          onToggleManualBaseline={() => requestCurveAction(() => setShowManualBaseline((prev) => hasThermalCurve ? !prev : true))}
          onInterpretationPointerUp={handleInterpretationPointerUp}
          onToggleFullScreen={handleToggleFullScreen}
          onToggleSettings={toggleSettings}
        />
        <FertilityChart
          displayConfig={displayConfig}
          data={mergedData}
          isFullScreen={isFullScreen}
          orientation={orientation}
          onToggleIgnore={handleToggleIgnore}
          onEdit={handleEdit}
          onOpenTemperatures={openTemperatures}
          onOpenMucus={openMucus}
          onOpenObservations={(point) => setObservationsTarget(targetCycle.data?.find((entry) => entry.isoDate === point.isoDate) || point)}
          onOpenSymbol={(point) => setSymbolTarget(targetCycle.data?.find((entry) => entry.isoDate === point.isoDate) || point)}
          onTogglePeak={handleTogglePeak}
          onToggleRelations={handleToggleRelations}
          cycleId={targetCycle.id}
          initialScrollIndex={scrollStart}
          visibleDays={visibleDays}
          showInterpretation={showInterpretation}
          showManualBaseline={showManualBaseline}
          reduceMotion={true}
          forceLandscape={forceLandscape}
          currentPeakIsoDate={currentPeakIsoDate}
          showRelationsRow={chartSettings.showRelationsRow}
          fertilityStartConfig={fertilityStartConfig}
          fertilityCalculatorCycles={fertilityCalculatorCycles}
          fertilityCalculatorCandidates={combinedFertilityCalculatorCandidates}
          onShowPhaseInfo={handleShowPhaseInfo}
          isArchivedCycle={!isViewingCurrentCycle}
          cycleEndDate={targetCycle?.endDate ?? null}
          measuredViewport={viewport}
          safeAreaHandled={true}
          temperatureRiseOverride={temperatureRiseOverride}
          fertileStartOverride={fertileStartOverride}
          temperatureRiseEditMode={temperatureRiseEditing}
          temperatureRiseDraftBaselineTemp={temperatureRiseDraft.baselineTemp}
          temperatureRiseDraftFirstHighIsoDate={temperatureRiseDraft.firstHighIsoDate}
          temperatureRiseDraftEvaluation={draftTemperatureRiseEvaluation}
          temperatureRiseDraftSummary={draftTemperatureRiseSummary}
          onTemperatureRiseDraftBaselineChange={handleTemperatureRiseDraftBaselineChange}
          onTemperatureRiseFirstHighSelect={handleTemperatureRiseFirstHighSelect}
          fertileStartEditMode={fertileStartEditing}
          fertileStartDraftIsoDate={fertileStartDraft.isoDate}
          onFertileStartDraftSelect={handleFertileStartDraftSelect}
        />
        
        {drawerMounted && (
  <>
    {/* Backdrop */}
    {settingsOpen && (
      <div
        className={`fixed inset-0 ${applyRotation ? 'z-[300]' : 'z-[300]'} bg-black/30`}
        onClick={closeSettings}
        aria-hidden="true"
      />
    )}

    {/* Drawer */}
    {applyRotation ? (
      <div
        style={rotatedStageStyle}
        onClick={closeSettings}
        aria-hidden={!settingsOpen}
      >
        <div
          style={rotatedDrawerStyle}
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
        >
          {settingsDrawerInner}
        </div>
      </div>
    ) : (
      <div className={normalDrawerClassName} role="dialog" aria-modal="true">
        {settingsDrawerInner}
      </div>
    )}
  </>
)}
        <PhaseInfoFloatingCard
          phaseOverlay={phaseOverlay}
          onClose={closePhaseOverlay}
          onOpenEducation={handleOpenPhaseEducationFromTooltip}
          cardRef={phaseOverlayCardRef}
          isRotated={applyRotation}
          viewport={viewport}
        />

        <PhaseEducationSheet
          open={Boolean(phaseEducationOverlay)}
          education={phaseEducationOverlay}
          onClose={closePhaseEducationOverlay}
          isRotated={applyRotation}
          viewport={viewport}
        />

        {customizationOpen && <ChartCustomizationSheet value={chartSettings.chartDisplay}
          onApply={applyChartDisplay} onClose={() => setCustomizationOpen(false)} viewport={viewport} isRotated={applyRotation} />}
        {curveRequest && <ChartDisplaySheetFrame title="Consultar con curva" description="Muestra temporalmente la curva para consultar sus indicadores de fertilidad o trabajar sobre ella. Tu vista guardada se conserva."
          viewport={viewport} isRotated={applyRotation} onClose={() => setCurveRequest(null)}
          footer={<div className="flex gap-2 text-sm">
            <button type="button" className="flex-1 rounded-xl border p-2.5" onClick={() => setCurveRequest(null)}>Cancelar</button>
            <button type="button" className="flex-1 rounded-xl bg-[#d85c70] p-2.5 text-white" onClick={() => {
              setTemporaryCurve(true); curveRequest(); setCurveRequest(null);
            }}>Mostrar curva temporalmente</button>
          </div>} />}
        <InterpretationSettingsDialog
          open={interpretationSettingsOpen || temperatureRiseEditing || fertileStartEditing}
          editing={temperatureRiseEditing || fertileStartEditing}
          editingMode={fertileStartEditing ? 'fertileStart' : 'temperatureRise'}
          manualActive={hasManualTemperatureRiseOverride}
          ignoredActive={hasIgnoredTemperatureRiseOverride}
          automaticSummary={automaticTemperatureRiseSummary}
          manualSummary={manualTemperatureRiseSummary}
          ignoredSummary={ignoredTemperatureRiseSummary}
          draft={temperatureRiseDraft}
          draftEvaluation={draftTemperatureRiseEvaluation}
          draftSummary={draftTemperatureRiseSummary}
          fertileStartManualActive={hasManualFertileStartOverride}
          automaticFertileStartSummary={automaticFertileStartSummary}
          manualFertileStartSummary={manualFertileStartSummary}
          fertileStartDraft={fertileStartDraft}
          fertileStartDraftSummary={draftFertileStartSummary}
          canSave={
            fertileStartEditing
              ? Boolean(fertileStartDraft.isoDate)
              : Number.isFinite(Number(temperatureRiseDraft.baselineTemp)) &&
                Boolean(temperatureRiseDraft.firstHighIsoDate)
          }
          onClose={() => setInterpretationSettingsOpen(false)}
          onStartEdit={() => requestCurveAction(handleStartTemperatureRiseEdit)}
          onCancelEdit={handleCancelTemperatureRiseEdit}
          onSaveEdit={handleSaveTemperatureRiseEdit}
          onResetAuto={handleResetTemperatureRiseAuto}
          onIgnoreTemperatureRise={handleIgnoreTemperatureRise}
          canIgnoreTemperatureRise={
            hasManualTemperatureRiseOverride ||
            Boolean(
              automaticTemperatureRiseMetrics?.ovulationDetails?.confirmed ||
              Number.isInteger(automaticTemperatureRiseMetrics?.ovulationDetails?.infertileStartIndex)
            )
          }
          onStartFertileStartEdit={() => requestCurveAction(handleStartFertileStartEdit)}
          onCancelFertileStartEdit={handleCancelFertileStartEdit}
          onSaveFertileStartEdit={handleSaveFertileStartEdit}
          onResetFertileStartAuto={handleResetFertileStartAuto}
          cyclePostpartumMode={cyclePostpartumMode}
          calculatorSummary={calculatorInterpretationSummary}
          calculatorItems={calculatorInterpretationItems}
          onCalculatorEdit={handleCalculatorEditFromInterpretation}
          isRotated={applyRotation}
          viewport={viewport}
          isFullScreen={isFullScreen}
        />

        <FertilityCalculatorsEditorDialogs
          editor={calculatorEditor}
          onNavigateToCycleDetails={(cycle) => {
            const targetCycleId = cycle?.cycleId || cycle?.id;
            if (!targetCycleId) return;
            if (currentCycle?.id && targetCycleId === currentCycle.id) {
              navigate('/');
              return;
            }
            navigate(`/cycle/${targetCycleId}`);
          }}
        />

        <Dialog open={showForm} onOpenChange={handleFormOpenChange}>
          <DialogContent
            unstyled
            hideClose
            className="bg-transparent border-none p-0 text-gray-800 w-[96vw] max-w-2xl h-[92dvh] max-h-[92dvh] overflow-hidden shadow-none"
            onInteractOutside={(event) => {
              if (Date.now() < keepFormOpenUntilRef.current) {
                event.preventDefault();
              }
            }}
            onPointerDownOutside={(event) => {
              if (Date.now() < keepFormOpenUntilRef.current) {
                event.preventDefault();
              }
            }}
          >
            <DataEntryForm
              onSubmit={handleSave}
              onSaveMeasurements={saveChartMeasurements}
              onCancel={handleCloseForm}
              initialData={editingRecord}
              cycleStartDate={targetCycle.startDate}
              cycleEndDate={targetCycle.endDate}
              isProcessing={isProcessing}
              isEditing={!!editingRecord && !isPlaceholderRecord}
              cycleData={targetCycle.data}
              onDateSelect={handleDateSelect}
              initialSectionKey={initialSectionKey}
              focusedField={focusedField}
              onOpenNewCycle={handleOpenNewCycleDialog}
            />
          </DialogContent>
        </Dialog>
        
        <ObservationsQuickEditSheet open={Boolean(observationsTarget)} onOpenChange={(value) => { if (!value) setObservationsTarget(null); }}
          isoDate={observationsTarget?.isoDate} initialValues={observationsTarget}
          onSave={(values) => saveChartDetails(observationsTarget.isoDate, values)}
          onOpenForm={(values) => handleEdit(observationsTarget, 'observations', 'observations', values)} />
        <SymbolQuickEditSheet open={Boolean(symbolTarget)} onOpenChange={(value) => { if (!value) setSymbolTarget(null); }}
          isoDate={symbolTarget?.isoDate} initialValues={symbolTarget}
          onSave={(values) => saveChartDetails(symbolTarget.isoDate, values)}
          onOpenForm={() => handleEdit(symbolTarget, 'moco', 'fertilitySymbol')} />
        <MucusQuickEditSheet open={Boolean(mucusTarget)} onOpenChange={(value) => { if (!value) setMucusTarget(null); }}
          isoDate={mucusTarget?.record.isoDate} initialValues={mucusTarget?.record} initialField={mucusTarget?.field}
          onSave={saveChartMucus}
          onOpenForm={(values) => {
            const record = targetCycle.data?.find((entry) => entry.isoDate === mucusTarget.record.isoDate) || mucusTarget.record;
            return handleEdit({ ...record, ...values }, 'moco', mucusTarget.field);
          }} />
        <TemperatureMeasurementsSheet
          open={Boolean(temperatureRecord)}
          onOpenChange={(open) => { if (!open) { sheetLoadVersion.current += 1; setTemperatureRecord(null); } }}
          isoDate={temperatureRecord?.isoDate}
          ignored={(targetCycle.data?.find((entry) => entry.isoDate === temperatureRecord?.isoDate) || temperatureRecord)?.ignored}
          measurements={sheetMeasurements}
          onChange={async (measurements, operation) => {
            await saveChartMeasurements(temperatureRecord.isoDate, measurements, operation);
            setSheetMeasurements(measurements);
          }}
          onOpenForm={async (measurements, overrides) => {
            const record = targetCycle.data?.find((entry) => entry.isoDate === temperatureRecord.isoDate) || temperatureRecord;
            if (await handleEdit({ ...record, ...overrides, measurements, measurementsLoaded: true }) === false) return;
            setTemperatureRecord(null);
          }}
        />
        <NewCycleDialog
          isOpen={showNewCycleDialog}
          onClose={() => {
            setShowNewCycleDialog(false);
            setNewCyclePrefillDate(null);
          }}
          onPreview={(selectedStartDate) => previewStartNewCycle?.(selectedStartDate, targetCycle?.id)}
          onConfirm={async (selectedStartDate) => {
            await startNewCycle(selectedStartDate);
            setShowNewCycleDialog(false);
            setNewCyclePrefillDate(null);
          }}
          currentCycleStartDate={targetCycle?.startDate}
          currentCycleRecords={targetCycle?.data ?? []}
          initialStartDate={newCyclePrefillDate}
        />
      </div>
    </MainLayout>
  );
};

export default ChartPage;
