import TemperatureMeasurementsSheet from '@/components/TemperatureMeasurementsSheet';
import { normalizeMeasurements, newManualMeasurement } from '@/lib/temperatureMeasurements';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Thermometer,
  Droplets,
  Eye,
  EyeOff,
  CalendarDays,
  Sprout,
  Check,
  Trash2,
  Circle,
  ChevronRight,
  Heart,
  Edit3,
  FileText,
  CalendarPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PeakModeButton } from '@/components/ui/peak-mode-button';
import { format, startOfDay, parseISO, addHours, parse } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  FERTILITY_SYMBOL_OPTIONS,
  getFertilitySymbolDockStyles,
  getFertilitySymbolTheme,
} from '@/config/fertilitySymbols';
import { AnimatePresence, motion } from 'framer-motion';
import {
  computePeakState,
  SECTION_METADATA,
} from '@/components/dataEntryForm/sectionLogic';
import { useAuth } from '@/contexts/AuthContext';
import { normalizePreferenceValue, validatePreferenceField } from '@/lib/preferences';
const VIEW_ALL_STORAGE_KEY = 'dataEntryForm:viewAll:global';
const DEFAULT_SECTION_STORAGE_KEY = '__default__';
const RADIUS = { field: 'rounded-xl', dropdown: 'rounded-2xl' };

const readStoredViewAllPreference = () => {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return window.localStorage.getItem(VIEW_ALL_STORAGE_KEY) === 'true';
  } catch (error) {
    return false;
  }
};

const DataEntryFormFields = ({
  date,
  setDate,
  measurements,
  setMeasurements,
  autoSaveMeasurements = false,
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
  isProcessing,
  isEditing,
  cycleStartDate,
  cycleEndDate,
  recordedDates = [],
  submitCurrentState,
  initialSectionKey = null,
  onOpenNewCycle = null,
}) => {
  const { preferences, savePreferences } = useAuth();
  const [temperaturesOpen, setTemperaturesOpen] = useState(false);
  const validMeasurements = normalizeMeasurements(measurements);
  const selectedMeasurementIndex = Math.max(0, measurements.findIndex((measurement) => measurement.selected));
  const selectedMeasurement = measurements[selectedMeasurementIndex] ?? { ...newManualMeasurement(), selected: true };
  const [open, setOpen] = useState(false);
  const [correctionIndex, setCorrectionIndex] = useState(null);
  const [preferredTimeEditorIndex, setPreferredTimeEditorIndex] = useState(null);
  const [preferredTimeDraft, setPreferredTimeDraft] = useState('');
  const [isSavingPreferredTime, setIsSavingPreferredTime] = useState(false);
  const initializedSectionsRef = useRef(false);
  const preferredTemperatureTime =
    normalizePreferenceValue(
      'preferredTemperatureTime',
      preferences?.preferredTemperatureTime
    );

  const sectionOrder = useMemo(
    () => [
      { ...SECTION_METADATA.temperature, icon: Thermometer },
      { ...SECTION_METADATA.moco, icon: Droplets },
      { ...SECTION_METADATA.observations, icon: Edit3 },
    ],
    []
  );

  const dockItems = useMemo(
  () => [
    { ...SECTION_METADATA.temperature, sectionKey: 'temperature', icon: Thermometer },
    {
      ...SECTION_METADATA.moco,
      key: 'moco',
      sectionKey: 'moco',
      icon: Droplets,
      ariaLabel: 'Abrir sección de moco: sensación, apariencia y símbolo',
      srLabel: 'Moco',
    },
    { ...SECTION_METADATA.observations, sectionKey: 'observations', icon: Edit3 },
  ],
  []
);

  const sectionKeys = useMemo(() => sectionOrder.map((section) => section.key), [sectionOrder]);

  const normalizeInitialSectionKey = useCallback((key) => {
  if (['symbol', 'sensation', 'appearance'].includes(key)) {
    return 'moco';
  }
  return key;
}, []);

const [isViewAll, setIsViewAll] = useState(readStoredViewAllPreference);
const [activeSection, setActiveSection] = useState(() => {
  const normalizedInitial = normalizeInitialSectionKey(initialSectionKey);
  return sectionKeys.includes(normalizedInitial)
    ? normalizedInitial
    : sectionKeys[0] ?? null;
});
  const stickyHeaderRef = useRef(null);  
  const dockRef = useRef(null);
  const sectionsContainerRef = useRef(null);
  const pendingScrollTargetRef = useRef(null);
  const userCollapsedRef = useRef(false);
  const lastPointerWasTouchRef = useRef(false);
  const lastActivePerDateRef = useRef(new Map());
  const previousIsoDateRef = useRef(null);

  const openSectionKeys = useMemo(
    () => (isViewAll ? sectionKeys : activeSection ? [activeSection] : []),
    [isViewAll, sectionKeys, activeSection]
  );

  const cycleStart = startOfDay(parseISO(cycleStartDate));
  const cycleEnd = cycleEndDate ? startOfDay(parseISO(cycleEndDate)) : null;
  const today = startOfDay(new Date());

  const latestSelectableDate =
    cycleEnd && cycleEnd < today ? cycleEnd : today;

  const disabledDateRanges = [
    { before: cycleStart },
    { after: latestSelectableDate },
  ];

  const selectedIsoDate = date ? format(date, 'yyyy-MM-dd') : null;
  const [dockOffset, setDockOffset] = useState(0);
  const [focusedMucusField, setFocusedMucusField] = useState(null);
  const sensationInputRef = useRef(null);
  const appearanceInputRef = useRef(null);
  const symbolTriggerRef = useRef(null);

  const normalizeSectionKey = useCallback((key) => {
    if (['symbol', 'sensation', 'appearance'].includes(key)) {
      return 'moco';
    }

    return key;
  }, []);

  const handleSensationKeyDown = useCallback((event) => {
    if (event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    setFocusedMucusField('appearance');
  }, []);

  const handleAppearanceKeyDown = useCallback((event) => {
    if (event.key !== 'Enter') {
      return;
    }

    event.preventDefault();
    setFocusedMucusField(null);
    symbolTriggerRef.current?.focus();
  }, []);

  const handleMucusInputBlur = useCallback(() => {
    requestAnimationFrame(() => {
      const activeElement = document.activeElement;

      if (activeElement?.id === 'mucusSensation') {
        setFocusedMucusField('sensation');
        return;
      }

      if (activeElement?.id === 'mucusAppearance') {
        setFocusedMucusField('appearance');
        return;
      }

      setFocusedMucusField(null);
    });
  }, []);

  useEffect(() => {
    if (!focusedMucusField) {
      return undefined;
    }

    const frameId = requestAnimationFrame(() => {
      if (focusedMucusField === 'sensation') {
        sensationInputRef.current?.focus();
        return;
      }

      if (focusedMucusField === 'appearance') {
        appearanceInputRef.current?.focus();
      }
    });

    return () => cancelAnimationFrame(frameId);
  }, [focusedMucusField]);

  const recomputeDockOffset = useCallback(() => {
  const stickyHeader = stickyHeaderRef.current;
  if (!stickyHeader) return;

  const rect = stickyHeader.getBoundingClientRect();
  setDockOffset((rect?.height || 0) + 12);
}, []);

 useEffect(() => {
  recomputeDockOffset();
  const ro = new ResizeObserver(() => recomputeDockOffset());

  if (stickyHeaderRef.current) {
    ro.observe(stickyHeaderRef.current);
  }

  const onResize = () => recomputeDockOffset();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  return () => {
    ro.disconnect();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
  };
}, [recomputeDockOffset]);

  const triggerHapticFeedback = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }

    if (window.navigator?.vibrate) {
      window.navigator.vibrate(10);
    }
  }, []);

  const openPreferredTimeEditor = useCallback(
    (measurementIndex) => {
      const fallbackTime = measurements[measurementIndex]?.time || format(new Date(), 'HH:mm');
      setPreferredTimeDraft(preferredTemperatureTime || fallbackTime);
      setPreferredTimeEditorIndex(measurementIndex);
    },
    [measurements, preferredTemperatureTime]
  );

  const closePreferredTimeEditor = useCallback(() => {
    setPreferredTimeEditorIndex(null);
    setPreferredTimeDraft('');
  }, []);

  const applyPreferredTimeToMeasurement = useCallback(
    (measurementIndex) => {
      if (!preferredTemperatureTime) {
        return;
      }
      updateMeasurement(measurementIndex, 'time', preferredTemperatureTime);
    },
    [preferredTemperatureTime, updateMeasurement]
  );

  const handleSavePreferredTime = useCallback(
    async (measurementIndex) => {
      const preferredTimeError = validatePreferenceField(
        'preferredTemperatureTime',
        preferredTimeDraft
      );
      if (preferredTimeError) {
        return;
      }

      const hadPreferredTime = Boolean(preferredTemperatureTime);
      setIsSavingPreferredTime(true);
      try {
        await savePreferences({ preferredTemperatureTime: preferredTimeDraft });
        if (!hadPreferredTime) {
          updateMeasurement(measurementIndex, 'time', preferredTimeDraft);
        }
        closePreferredTimeEditor();
      } finally {
        setIsSavingPreferredTime(false);
      }
    },
    [
      closePreferredTimeEditor,
      preferredTemperatureTime,
      preferredTimeDraft,
      savePreferences,
      updateMeasurement,
    ]
  );
  const handleClearPreferredTime = useCallback(async () => {
    if (!preferredTemperatureTime) {
      closePreferredTimeEditor();
      return;
    }

    setIsSavingPreferredTime(true);
    try {
      await savePreferences({ preferredTemperatureTime: '' });
      closePreferredTimeEditor();
    } finally {
      setIsSavingPreferredTime(false);
    }
  }, [closePreferredTimeEditor, preferredTemperatureTime, savePreferences]);

  const preventPressFocus = useCallback((event) => {
  event.preventDefault();
}, []);

  const registerActiveSection = useCallback(
    (key) => {
      const normalizedKey = normalizeSectionKey(key);
      if (!normalizedKey) {
        return;
      }

      userCollapsedRef.current = false;
      setActiveSection((current) => (current === normalizedKey ? current : normalizedKey));

      const storageKey = selectedIsoDate ?? DEFAULT_SECTION_STORAGE_KEY;
      lastActivePerDateRef.current.set(storageKey, normalizedKey);
    },
    [normalizeSectionKey, selectedIsoDate]
  );

  useEffect(() => {
    if (!sectionKeys.length) {
      if (activeSection !== null) {
        setActiveSection(null);
      }
      return;
    }

    if (activeSection && sectionKeys.includes(activeSection)) {
      return;
    }

    if (!isViewAll && userCollapsedRef.current) {
      if (activeSection !== null) {
        setActiveSection(null);
      }
      return;
    }

    const storageKey = selectedIsoDate ?? DEFAULT_SECTION_STORAGE_KEY;
    const storedSection = normalizeSectionKey(lastActivePerDateRef.current.get(storageKey));
    const fallbackSection =
      (storedSection && sectionKeys.includes(storedSection) && storedSection) || sectionKeys[0] || null;

    if (!fallbackSection) {
      if (activeSection !== null) {
        setActiveSection(null);
      }
      return;
    }
  
    registerActiveSection(fallbackSection);
  }, [
    activeSection,
    isViewAll,
    normalizeSectionKey,
    registerActiveSection,
    sectionKeys,
    selectedIsoDate,
  ]);

 const scrollToSectionStart = useCallback((sectionKey) => {
   if (typeof window === 'undefined' || !sectionKey) return;
   const container = sectionsContainerRef.current;
   if (!container) return;
   const node = container.querySelector(`[data-section="${sectionKey}"]`);
   if (!(node instanceof HTMLElement)) return;
   const run = () => node.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
   // doble rAF: garantiza layout estable en iOS antes de medir/scroll
   if ('requestAnimationFrame' in window) {
     requestAnimationFrame(() => requestAnimationFrame(run));
   } else {
     setTimeout(run, 50);
   }
 }, []);

 const scrollToExpandedSectionField = useCallback((sectionKey) => {
  if (typeof window === 'undefined' || !sectionKey) return;

  const container = sectionsContainerRef.current;
  if (!container) return;

  const fieldSelectorBySection = {
    moco: '[data-field="mucusSensation"]',
    observations: '[data-field="observations"]',
  };

  const selector = fieldSelectorBySection[sectionKey];
  let node = selector ? container.querySelector(selector) : null;

  if (!(node instanceof HTMLElement)) {
    node = container.querySelector(`[data-section="${sectionKey}"]`);
  }

  if (!(node instanceof HTMLElement)) return;

  const run = () => {
    node.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
      inline: 'nearest',
    });
  };

  if ('requestAnimationFrame' in window) {
    requestAnimationFrame(() => requestAnimationFrame(run));
  } else {
    setTimeout(run, 50);
  }
}, []);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const target = pendingScrollTargetRef.current;
    if (!target) {
      return;
    }

    pendingScrollTargetRef.current = null;
    const timeoutId = window.setTimeout(() => {
      scrollToSectionStart(target);
    }, 80);

    return () => window.clearTimeout(timeoutId);
  }, [openSectionKeys, scrollToSectionStart]);

  const handleSectionToggle = useCallback(
    (key) => {
      const normalizedKey = normalizeSectionKey(key);
      if (!normalizedKey) return;

      triggerHapticFeedback();

 if (isViewAll) {
  registerActiveSection(normalizedKey);
  pendingScrollTargetRef.current = null;

  if (normalizedKey !== 'temperature') {
    scrollToExpandedSectionField(normalizedKey);
  }

  return;
}
      
      setActiveSection((current) => {
        if (current === normalizedKey) {
          userCollapsedRef.current = true;
          pendingScrollTargetRef.current = null;
          return null;
        }

        userCollapsedRef.current = false;
        pendingScrollTargetRef.current = normalizedKey;
        const storageKey = selectedIsoDate ?? DEFAULT_SECTION_STORAGE_KEY;
        lastActivePerDateRef.current.set(storageKey, normalizedKey);
        return normalizedKey;
      });
    },
    [
  isViewAll,
  normalizeSectionKey,
  registerActiveSection,
  scrollToExpandedSectionField,
  scrollToSectionStart,
  selectedIsoDate,
  triggerHapticFeedback,
]
  );
  // 🔹 Si el pointer es táctil, ejecutamos aquí y marcamos para ignorar el click sintetizado
  const handleSectionPointerDown = useCallback(
    (event, key) => {
      if (!key) return;
      if (event.pointerType === 'touch') {
        lastPointerWasTouchRef.current = true;
        handleSectionToggle(key);
      } else {
        lastPointerWasTouchRef.current = false;
      }
    },
    [handleSectionToggle]
  );

  // 🔹 En escritorio/ratón se usa click; en táctil lo ignoramos (ya lo hicimos en pointerdown)
  const handleSectionClick = useCallback(
    (key) => {
      if (!key) return;
      if (lastPointerWasTouchRef.current) {
        lastPointerWasTouchRef.current = false;
        return;
      }
      handleSectionToggle(key);
    },
    [handleSectionToggle]
  );
  const handleViewAllToggle = useCallback(() => {
    triggerHapticFeedback();

    const nextViewAll = !isViewAll;
    if (nextViewAll) {
      userCollapsedRef.current = false;
    }
    setIsViewAll(nextViewAll);

    const storageKey = selectedIsoDate ?? DEFAULT_SECTION_STORAGE_KEY;
    const storedActive = normalizeSectionKey(lastActivePerDateRef.current.get(storageKey));
    const defaultTarget = storedActive ?? activeSection ?? sectionKeys[0];

    if (nextViewAll) {
      pendingScrollTargetRef.current = defaultTarget;
      return;
    }

    const fallback = defaultTarget ?? sectionKeys[0];
    registerActiveSection(fallback);
    pendingScrollTargetRef.current = fallback;
  }, [
    activeSection,
    isViewAll,
    registerActiveSection,
    sectionKeys,
    selectedIsoDate,
    triggerHapticFeedback,
  ]);

  useEffect(() => {
    initializedSectionsRef.current = false;
  
    userCollapsedRef.current = false;

    if (!sectionKeys.length) {
      setActiveSection((current) => (current === null ? current : null));
      return;
    }

    const storageKey = selectedIsoDate ?? DEFAULT_SECTION_STORAGE_KEY;
    const storedSection = normalizeSectionKey(lastActivePerDateRef.current.get(storageKey));
    const isStoredValid = storedSection && sectionKeys.includes(storedSection);

    const previousIsoDate = previousIsoDateRef.current;
    const dateChanged = previousIsoDate !== selectedIsoDate;
    previousIsoDateRef.current = selectedIsoDate;

    const normalizedInitialSectionKey = normalizeSectionKey(initialSectionKey);
    const hasInitialSection = Boolean(
      normalizedInitialSectionKey && sectionKeys.includes(normalizedInitialSectionKey)
    );
    const shouldPreferInitial =
      hasInitialSection && (dateChanged || normalizedInitialSectionKey !== storedSection);

    let fallbackSection = null;

    if (shouldPreferInitial) {
      fallbackSection = normalizedInitialSectionKey;
      initializedSectionsRef.current = true;
    } else if (isStoredValid) {
      fallbackSection = storedSection;
    } else {
      fallbackSection = sectionKeys[0];
    }

    if (!fallbackSection) {
      setActiveSection((current) => (current === null ? current : null));
      return;
    }

    lastActivePerDateRef.current.set(storageKey, fallbackSection);
    setActiveSection((current) => (current === fallbackSection ? current : fallbackSection));
    pendingScrollTargetRef.current = fallbackSection;
  }, [date, sectionKeys, selectedIsoDate, initialSectionKey, normalizeSectionKey]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.localStorage.setItem(VIEW_ALL_STORAGE_KEY, isViewAll ? 'true' : 'false');
    } catch (error) {
      // ignore storage failures silently
    }
  }, [isViewAll]);

  useEffect(() => {
    setCorrectionIndex(null);
    closePreferredTimeEditor();
  }, [selectedMeasurementIndex, selectedIsoDate, closePreferredTimeEditor]);

  const handleTempAdjust = (index, delta) => {
    const originalTemp = parseFloat(measurements[index]?.temperature || 0);
    const corrected = measurements[index]?.temperature_corrected;
    const current = corrected === '' || corrected == null ? originalTemp : parseFloat(corrected);
    const newTemp = (current + delta).toFixed(2);
    updateMeasurement(index, 'temperature_corrected', newTemp);
    
    const tempDiff = parseFloat(newTemp) - originalTemp;
    const hoursOffset = Math.round(tempDiff * 10);
    const originalTime = measurements[index].time || '00:00';
    const parsedTime = parse(originalTime, 'HH:mm', new Date());
    const newTime = format(addHours(parsedTime, hoursOffset), 'HH:mm');
    updateMeasurement(index, 'time_corrected', newTime);
    
    if (!measurements[index].use_corrected) {
      updateMeasurement(index, 'use_corrected', true);
    }
  };
  
  const { mode: peakMode, isPeakDay } = computePeakState({
    peakTag,
    existingPeakIsoDate,
    selectedIsoDate,
  });

    // Etiqueta accesible dinámica con fechas precisas
    const peakAriaLabel = (() => {
      if (!selectedIsoDate || !date) return 'Selecciona una fecha para marcar el día pico';
      const selectedFull = format(date, 'dd/MM/yyyy');
      const existingFull = existingPeakIsoDate
        ? format(parseISO(existingPeakIsoDate), 'dd/MM/yyyy')
        : null;
      if (peakMode === 'assign') {
        return `Marcar día pico en ${selectedFull}`;
      }
      if (peakMode === 'update') {
        return existingFull
          ? `Mover día pico a ${selectedFull} (desde ${existingFull})`
          : `Mover día pico a ${selectedFull}`;
      }
      // remove
      return existingFull
        ? `Quitar día pico del ${existingFull}`
        : `Quitar día pico`;
    })();

  const togglePeakTag = async () => {
    if (isProcessing || typeof submitCurrentState !== 'function' || !selectedIsoDate) {
      return;
    }

    const newPeakTag = isPeakDay ? null : 'peak';
    setPeakTag(newPeakTag);

    try {
      await submitCurrentState({
        peakTagOverride: newPeakTag,
        keepFormOpen: true,
        skipReset: true,
      });
    } catch (error) {
      // Restore previous peak marker if the submission fails
      setPeakTag(isPeakDay ? 'peak' : null);
    }
  };
  const handleIgnoredChange = (checked) => {
    const nextValue = checked === true;
    setIgnored(nextValue);
  };

  const handleUseCorrectedChange = (index, checked) => {
  const nextValue = checked === true;
  updateMeasurement(index, 'use_corrected', nextValue);
};

  const relationsButtonClasses = cn(
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-rose-200 disabled:cursor-not-allowed disabled:opacity-60',
  hadRelations
    ? 'border-rose-200 bg-rose-50 text-fertiliapp-fuerte hover:bg-rose-100'
    : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50'
);


  const handleRelationsToggle = async () => {
    if (isProcessing || typeof submitCurrentState !== 'function' || !selectedIsoDate) {
      return;
    }

    const previousValue = hadRelations;
    const nextValue = !previousValue;

    setHadRelations(nextValue);

    try {
      await submitCurrentState({
  overrideHadRelations: nextValue,
  keepFormOpen: true,
  skipReset: true,
  submitAction: 'relations',
});

      } catch (error) {
      setHadRelations(previousValue);
    }
  };

  const filledState = useMemo(() => {
    const hasTemperature = measurements.some((measurement) => {
      if (!measurement) return false;
      const baseTemp = measurement.temperature;
      const correctedTemp = measurement.temperature_corrected;
      return [baseTemp, correctedTemp].some((value) => {
        if (value === undefined || value === null) return false;
        return String(value).trim() !== '';
      });
    });

    const hasSymbol = (() => {
      if (typeof fertilitySymbol === 'string') {
        const trimmed = fertilitySymbol.trim();
        if (!trimmed) return false;
        return trimmed !== 'none';
      }
      return Boolean(fertilitySymbol);
    })();
    const hasSensation = Boolean(mucusSensation && mucusSensation.trim());
    const hasAppearance = Boolean(mucusAppearance && mucusAppearance.trim());
    const hasObservations = Boolean(observations && observations.trim());
    const hasMoco = hasSymbol || hasSensation || hasAppearance;

    return {
      section: {
        temperature: hasTemperature,
        moco: hasMoco,
        observations: hasObservations,
      },
      dock: {
        temperature: hasTemperature,
        symbol: hasSymbol,
        sensation: hasSensation,
        appearance: hasAppearance,
        observations: hasObservations,
        moco: hasMoco,
      },
    };
  }, [
    fertilitySymbol,
    measurements,
    mucusAppearance,
    mucusSensation,
    observations,
  ]);

  const filledBySection = filledState.section;
  const filledByDockItem = filledState.dock;

  useEffect(() => {
  if (!isEditing) {
    initializedSectionsRef.current = false;
    return;
  }

  if (initializedSectionsRef.current) {
    return;
  }

  const normalizedInitialSectionKey = normalizeSectionKey(initialSectionKey);
  const hasExplicitInitialSection = Boolean(
    normalizedInitialSectionKey && sectionKeys.includes(normalizedInitialSectionKey)
  );

  if (hasExplicitInitialSection) {
    registerActiveSection(normalizedInitialSectionKey);
    pendingScrollTargetRef.current = normalizedInitialSectionKey;
    initializedSectionsRef.current = true;
    return;
  }

  const filledKeys = sectionKeys.filter((key) => filledBySection[key]);

  if (filledKeys.length === 0) {
    initializedSectionsRef.current = true;
    return;
  }

  const preferredSection = filledKeys.includes(activeSection)
    ? activeSection
    : filledKeys[0];

  registerActiveSection(preferredSection);
  pendingScrollTargetRef.current = preferredSection;
  initializedSectionsRef.current = true;
}, [
  activeSection,
  filledBySection,
  initialSectionKey,
  isEditing,
  normalizeSectionKey,
  registerActiveSection,
  sectionKeys,
]);

  useEffect(() => {
    if (!isEditing) {
      initializedSectionsRef.current = false;
    }
  }, [isEditing]);

  const sectionStyles = useMemo(() => {
    const symbolDockStyles = getFertilitySymbolDockStyles(fertilitySymbol);
    return {
      temperature: {
        activeBorder: 'border-temp',
        activeBg: 'bg-temp-suave',
        activeText: 'text-temp',
        filledText: 'text-temp',
        idleText: 'text-suave',
        focusRing: 'ring-temp',
      },
      moco: {
        activeBorder: 'border-moco',
        activeBg: 'bg-moco-suave',
        activeText: 'text-moco',
        filledText: 'text-moco',
        idleText: 'text-moco opacity-55',
        focusRing: 'ring-moco',
      },
      symbol: symbolDockStyles,
      sensation: {
        activeBorder: 'border-sensacion',
        activeBg: 'bg-sensacion-suave',
        activeText: 'text-sensacion',
        filledText: 'text-sensacion',
        idleText: 'text-suave',
        focusRing: 'ring-sensacion',
      },
      appearance: {
        activeBorder: 'border-apariencia',
        activeBg: 'bg-apariencia-suave',
        activeText: 'text-apariencia',
        filledText: 'text-apariencia',
        idleText: 'text-suave',
        focusRing: 'ring-apariencia',
      },
      observations: {
        activeBorder: 'border-observaciones',
        activeBg: 'bg-observaciones-suave',
        activeText: 'text-observaciones',
        filledText: 'text-observaciones',
        idleText: 'text-suave',
        focusRing: 'ring-observaciones',
      },
    };
  }, [fertilitySymbol]);

  const mocoIndicatorDots = [
  {
    key: 'sensation',
    filled: filledByDockItem.sensation,
    colorClass: filledByDockItem.sensation ? 'text-sensacion' : 'text-slate-300',
  },
  {
    key: 'appearance',
    filled: filledByDockItem.appearance,
    colorClass: filledByDockItem.appearance ? 'text-apariencia' : 'text-slate-300',
  },
  {
    key: 'symbol',
    filled: filledByDockItem.symbol,
    colorClass: filledByDockItem.symbol
      ? sectionStyles.symbol?.filledText ??
        sectionStyles.symbol?.activeText ??
        'text-fertiliapp-fuerte'
      : 'text-slate-300',
  },
];

  // Formulario continuo: sin tarjetas ni franjas laterales. El motivo curvo se limita al título.
  const formSectionSurfaceClass = 'relative px-3 py-3';
  const formSectionTitleClass = 'flex min-w-0 items-center gap-2 text-[15px] font-semibold leading-tight';
  const sectionTitleMark = (color) => (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 48 6" className="pointer-events-none absolute bottom-0 left-0 h-[5px] w-12">
      <path d="M0 4 C13 0 28 -1 48 5 C29 2 15 4 3 6 Z" fill={color} opacity="0.42" />
    </svg>
  );
  const MucusSectionIcon = ({ className = '' }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    viewBox="0 0 24 24"
    className={className}
    fill="none"
  >
    <path
      d="M7.5 3 C7.5 3 2.5 8.5 2.5 13 A5 5 0 0 0 12.5 13 C12.5 8.5 7.5 3 7.5 3 Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
     <circle
      cx="18"
      cy="13"
      r="3.5"
      stroke="currentColor"
      strokeWidth="1.8"
    />
  </svg>
);

  // Campos planos con línea inferior, como los de Temperatura.
  const flatMucusInputClass =
    'h-11 w-full min-w-0 rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-1 text-[14px] font-medium text-slate-700 shadow-none placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0';

  const renderSectionContent = (key) => {
    switch (key) {
      case 'temperature':
        return (
          <div className="space-y-2">
            {(() => {
              const idx = selectedMeasurementIndex;
              const m = { ...selectedMeasurement, temperature: selectedMeasurement.temperature ?? '', temperature_corrected: selectedMeasurement.temperature_corrected ?? '', time_corrected: selectedMeasurement.time_corrected ?? selectedMeasurement.time ?? '' };
              const isCorrectionOpen = correctionIndex === idx || (correctionIndex === null && m.use_corrected);
              const isCorrected = Boolean(m.use_corrected);
              const hasPreferredTime = Boolean(preferredTemperatureTime);
              const isPreferredApplied = hasPreferredTime && m.time === preferredTemperatureTime;
              return (
                <div
                  key={idx}
                  className={cn(formSectionSurfaceClass, 'space-y-2')}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label className={cn(formSectionTitleClass, 'text-[#8b571c]')}>
                      <Thermometer className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span className="relative pb-2">
                        Temperatura
                        {sectionTitleMark('#E3A65B')}
                      </span>
                    </Label>
                    {validMeasurements.length > 0 && (
                      <span className="text-[10px] font-medium text-amber-700">
                        {ignored ? 'Despreciada' : 'En gráfica'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_90px_82px] items-end gap-2">
                    <div className="min-w-0">
                      <span className="block text-[10px] text-slate-500">Valor (°C)</span>
                      <Input
                        data-field="temperature"
                        aria-label="Temperatura"
                        type="number"
                        step="0.01"
                        min="34.0"
                        max="40.0"
                        value={m.temperature}
                        onChange={(e) => updateMeasurement(idx, 'temperature', e.target.value)}
                        onInput={(e) => updateMeasurement(idx, 'temperature', e.target.value)}
                        placeholder="36.50"
                        className="h-10 w-full min-w-0 rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-0 text-[16px] font-semibold text-amber-700 shadow-none focus:border-temp focus:ring-0 focus-visible:outline-none focus-visible:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        disabled={isProcessing}
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] text-slate-500">Hora</span>
                      <Input
                        data-field="time"
                        aria-label="Hora de toma"
                        type="time"
                        value={m.time}
                        onChange={(e) => updateMeasurement(idx, 'time', e.target.value)}
                        className="h-10 w-full min-w-0 appearance-none rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-0 text-[14px] font-medium text-slate-700 shadow-none focus:border-temp focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
                        disabled={isProcessing}
                      />
                    </div>
                    <div className="relative min-w-0">
                      <span className="block text-[10px] text-slate-500">Preferida</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isProcessing}
                        aria-label={hasPreferredTime
                          ? `Aplicar hora preferida ${preferredTemperatureTime}`
                          : 'Definir hora preferida'}
                        title={hasPreferredTime ? 'Aplicar hora preferida' : 'Definir hora preferida'}
                        onClick={() => {
                          if (hasPreferredTime) applyPreferredTimeToMeasurement(idx);
                          else openPreferredTimeEditor(idx);
                        }}
                        className={cn(
                          'h-10 w-full justify-start rounded-none border-0 border-b border-slate-300 bg-transparent px-0 pr-8 text-left text-[12px] font-semibold shadow-none hover:bg-transparent focus-visible:ring-2 focus-visible:ring-temp',
                          hasPreferredTime
                            ? isPreferredApplied ? 'text-secundario-fuerte' : 'text-amber-700'
                            : 'text-slate-400'
                        )}
                      >
                        <span className="truncate">{hasPreferredTime ? preferredTemperatureTime : '--:--'}</span>
                      </Button>
                      {hasPreferredTime && (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openPreferredTimeEditor(idx);
                          }}
                          disabled={isProcessing}
                          className="absolute bottom-0 right-0 flex h-10 w-8 items-center justify-center rounded-md text-amber-700 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-temp disabled:opacity-50"
                          aria-label="Editar hora preferida"
                          title="Editar hora preferida"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
{preferredTimeEditorIndex === idx && (
  <div className="mt-2 border-t border-slate-200/70 pt-3">
    <Label className="mb-1 block text-[11px] font-semibold text-subtitulo">
      Hora preferida
    </Label>
    <div className="flex items-center gap-2">
  <Input
    type="time"
    value={preferredTimeDraft}
    onChange={(event) => setPreferredTimeDraft(event.target.value)}
    disabled={isProcessing || isSavingPreferredTime}
    className="h-10 w-28 rounded-none border-0 border-b border-slate-300 bg-transparent px-0 text-[14px] font-medium text-slate-700 shadow-none focus:border-temp focus:ring-0"
  />

  <Button
    type="button"
    size="xs"
    onClick={() => handleSavePreferredTime(idx)}
    disabled={isProcessing || isSavingPreferredTime || !preferredTimeDraft}
    className="h-10 rounded-lg bg-temp px-3 text-[12px] font-semibold text-white shadow-none hover:bg-temp"
  >
    Guardar
  </Button>

  <Button
    type="button"
    size="xs"
    variant="ghost"
    onClick={closePreferredTimeEditor}
    disabled={isProcessing || isSavingPreferredTime}
    className="h-10 rounded-lg px-2 text-[12px] text-slate-600 hover:bg-slate-50"
  >
    Cancelar
  </Button>

  {hasPreferredTime && (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      onClick={handleClearPreferredTime}
      disabled={isProcessing || isSavingPreferredTime}
      className="h-10 w-10 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700"
      aria-label="Eliminar hora preferida"
      title="Eliminar hora preferida"
    >
      <Trash2 className="h-4 w-4" />
    </Button>
  )}
</div>
  </div>
)}

 <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-1">
  <div className="flex flex-wrap items-center gap-1.5">
    <Button
      type="button"
      size="xs"
      variant="ghost"
      disabled={isProcessing}
      aria-pressed={isCorrectionOpen}
      className={cn(
        'h-10 rounded-lg border-0 px-2 text-[12px] font-semibold shadow-none transition-colors focus-visible:ring-2 focus-visible:ring-temp',
        isCorrectionOpen
          ? 'bg-temp-suave text-amber-800 hover:bg-temp-suave'
          : 'bg-transparent text-amber-700 hover:bg-temp-suave'
      )}
      onClick={() => {
        if (isCorrectionOpen) {
          setCorrectionIndex(-1);
        } else {
          setCorrectionIndex(idx);
          if (m.temperature_corrected === '' || m.temperature_corrected === undefined) {
            updateMeasurement(idx, 'temperature_corrected', m.temperature);
          }
          if (!m.time_corrected) {
            updateMeasurement(idx, 'time_corrected', m.time);
          }
        }
      }}
    >
      {isCorrected ? (
        <Check className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Edit3 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
      )}
      {isCorrected ? 'Corregida' : 'Corregir'}
    </Button>

    {isEditing && Boolean(m.temperature) && (
      <Button
        type="button"
        size="icon"
        variant="outline"
        disabled={isProcessing || !m.selected}
        onClick={() => handleIgnoredChange(!ignored)}
        className={cn(
          'h-10 w-10 rounded-lg border-0 bg-transparent p-0 shadow-none transition-colors',
          !m.selected && 'cursor-not-allowed opacity-40',
          m.selected && ignored
            ? 'bg-alerta-2 text-white hover:bg-alerta-2 hover:text-white'
            : 'text-temp hover:bg-temp-suave hover:text-temp'
        )}
        aria-pressed={m.selected ? ignored : false}
        title={m.selected ? (ignored ? 'Restaurar' : 'Despreciar') : 'Selecciona esta medición para la gráfica'}
        aria-label={m.selected ? (ignored ? 'Restaurar medición despreciada' : 'Despreciar medición de la gráfica') : 'Selecciona esta medición para la gráfica'}
      >
        {m.selected && ignored ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </Button>
    )}

  </div>
  <Button type="button" variant="ghost" size="xs" disabled={isProcessing}
    onClick={() => setTemperaturesOpen(true)}
    className="ml-auto flex min-h-10 items-center gap-1 rounded-lg border-0 bg-transparent px-2 py-1 text-[12px] font-semibold text-amber-700 shadow-none hover:bg-temp-suave hover:text-amber-700"
    aria-label="Ver temperaturas del día">
    {validMeasurements.length > 1 ? `Mediciones · ${validMeasurements.length}` : 'Mediciones'}
    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
  </Button>
</div>

{isCorrectionOpen && (
  <div className="mt-2 space-y-3 border-t border-slate-200/70 pt-3">
    <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
      <div className="min-w-0">
        <Label htmlFor={`form-corrected-temperature-${idx}`} className="block text-[10px] font-normal text-slate-500">
          Temperatura corregida (°C)
        </Label>
        <Input
          id={`form-corrected-temperature-${idx}`}
          type="number"
          step="0.01"
          min="34.0"
          max="40.0"
          aria-label="Temperatura corregida"
          value={m.temperature_corrected}
          onChange={(e) => {
            const value = e.target.value;
            updateMeasurement(idx, 'temperature_corrected', value);
            if (!m.use_corrected) updateMeasurement(idx, 'use_corrected', true);
          }}
          className="h-10 w-full min-w-0 rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-0 text-[16px] font-semibold text-amber-700 shadow-none focus:border-temp focus:ring-0 focus-visible:outline-none focus-visible:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          disabled={isProcessing}
        />
      </div>
      <div className="min-w-0">
        <Label htmlFor={`form-corrected-time-${idx}`} className="block text-[10px] font-normal text-slate-500">
          Hora corregida
        </Label>
        <Input
          id={`form-corrected-time-${idx}`}
          type="time"
          aria-label="Hora corregida"
          value={m.time_corrected}
          onChange={(e) => updateMeasurement(idx, 'time_corrected', e.target.value)}
          className="h-10 w-full min-w-0 appearance-none rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-0 text-[14px] font-medium text-slate-700 shadow-none focus:border-temp focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
          disabled={isProcessing}
        />
      </div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="inline-flex items-center gap-1" role="group" aria-label="Ajustar temperatura corregida">
        <Button
          type="button" variant="ghost" size="icon" disabled={isProcessing}
          onMouseDown={preventPressFocus}
          onClick={() => handleTempAdjust(idx, -0.1)}
          className="h-10 w-10 rounded-lg border-0 bg-transparent px-0 text-lg font-semibold text-amber-700 shadow-none hover:bg-temp-suave hover:text-amber-700"
          aria-label="Disminuir temperatura corregida 0,10 grados" title="Bajar 0,10 °C"
        >−</Button>
        <Button
          type="button" variant="ghost" size="icon" disabled={isProcessing}
          onMouseDown={preventPressFocus}
          onClick={() => handleTempAdjust(idx, 0.1)}
          className="h-10 w-10 rounded-lg border-0 bg-transparent px-0 text-lg font-semibold text-amber-700 shadow-none hover:bg-temp-suave hover:text-amber-700"
          aria-label="Aumentar temperatura corregida 0,10 grados" title="Subir 0,10 °C"
        >+</Button>
      </div>
      <div className="flex min-h-10 items-center gap-2">
        <Checkbox
          id={`use_corrected_${idx}`}
          checked={m.use_corrected}
          onCheckedChange={(checked) => handleUseCorrectedChange(idx, checked)}
        />
        <Label htmlFor={`use_corrected_${idx}`} className="text-xs font-medium text-slate-700">
          Usar valor corregido
        </Label>
      </div>
    </div>
  </div>
)}
                </div>
              );
            })()}
            <TemperatureMeasurementsSheet open={temperaturesOpen} onOpenChange={setTemperaturesOpen}
              ignored={ignored} isoDate={selectedIsoDate} measurements={validMeasurements} onChange={setMeasurements}
              preferredTime={preferredTemperatureTime} autoSave={autoSaveMeasurements}
              onOpenForm={() => setTemperaturesOpen(false)} />
          </div>
        );
      case 'moco': {
        const symbolTheme = getFertilitySymbolTheme(fertilitySymbol);
        const hasSensationText = Boolean(mucusSensation && mucusSensation.trim());
        const hasAppearanceText = Boolean(mucusAppearance && mucusAppearance.trim());
        return (
          <div className={cn(formSectionSurfaceClass, 'space-y-2')}>
            <h3 className={cn(formSectionTitleClass, 'text-[#386364]')}>
  <MucusSectionIcon className="h-5 w-5 shrink-0 text-[#3A8F91]" />
  <span className="relative pb-2">
    Moco cervical
    {sectionTitleMark('#56B4B5')}
  </span>
</h3>

            <div className="grid grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] gap-2.5">
              <div className="min-w-0">
                <Label htmlFor="mucusSensation" className="flex items-center gap-1 text-[12px] font-semibold text-[#337E99]">
                  <Droplets className="h-4 w-4 shrink-0 text-sensacion" aria-hidden="true" />
                  Sensación
                </Label>
                {focusedMucusField === 'sensation' || !hasSensationText ? (
                  <Input
                    data-field="mucusSensation"
                    id="mucusSensation"
                    ref={sensationInputRef}
                    value={mucusSensation}
                    placeholder="Introducir…"
                    onChange={(e) => setMucusSensation(e.target.value)}
                    onKeyDown={handleSensationKeyDown}
                    onFocus={() => setFocusedMucusField('sensation')}
                    onBlur={handleMucusInputBlur}
                    className={cn(flatMucusInputClass, 'focus:border-sensacion')}
                    disabled={isProcessing}
                  />
                ) : (
                  <button
                    id="mucusSensation"
                    type="button"
                    onClick={() => setFocusedMucusField('sensation')}
                    className="min-h-11 w-full min-w-0 whitespace-normal break-words rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-left text-[14px] font-medium leading-snug text-slate-700 focus-visible:outline-none focus-visible:border-sensacion focus-visible:ring-2 focus-visible:ring-sensacion/25"
                    disabled={isProcessing}
                  >
                    {mucusSensation}
                  </button>
                )}
              </div>

              <span aria-hidden="true" className="mt-5 h-9 w-px bg-slate-200/80" />

              <div className="min-w-0">
                <Label htmlFor="mucusAppearance" className="flex items-center gap-1 text-[12px] font-semibold text-[#398469]">
                  <Circle className="h-4 w-4 shrink-0 text-apariencia" aria-hidden="true" />
                  Apariencia
                </Label>
                {focusedMucusField === 'appearance' || !hasAppearanceText ? (
                  <Input
                    data-field="mucusAppearance"
                    id="mucusAppearance"
                    value={mucusAppearance}
                    placeholder="Introducir…"
                    onChange={(e) => setMucusAppearance(e.target.value)}
                    onKeyDown={handleAppearanceKeyDown}
                    ref={appearanceInputRef}
                    onFocus={() => setFocusedMucusField('appearance')}
                    onBlur={handleMucusInputBlur}
                    className={cn(flatMucusInputClass, 'focus:border-apariencia')}
                    disabled={isProcessing}
                  />
                ) : (
                  <button
                    id="mucusAppearance"
                    type="button"
                    onClick={() => setFocusedMucusField('appearance')}
                    className="min-h-11 w-full min-w-0 whitespace-normal break-words rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-left text-[14px] font-medium leading-snug text-slate-700 focus-visible:outline-none focus-visible:border-apariencia focus-visible:ring-2 focus-visible:ring-apariencia/25"
                    disabled={isProcessing}
                  >
                    {mucusAppearance}
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200/70 pt-3">
              <Label htmlFor="fertilitySymbol" className="flex items-center gap-1.5 text-[12px] font-semibold text-[#A46881]">
                <Sprout className={cn('h-4 w-4 shrink-0', symbolTheme.icon)} aria-hidden="true" />
                Símbolo
              </Label>
              <Select value={fertilitySymbol} onValueChange={setFertilitySymbol} disabled={isProcessing}>
                <SelectTrigger
                  id="fertilitySymbol"
                  ref={symbolTriggerRef}
                  className="h-11 w-full rounded-none border-0 border-b border-slate-300 bg-transparent px-0 text-[14px] font-medium text-slate-700 shadow-none focus:border-fertiliapp focus:outline-none focus:ring-0 focus:ring-offset-0 focus:shadow-none"
                  data-field="fertilitySymbol"
                >
                  <SelectValue placeholder="Selecciona un símbolo" />
                </SelectTrigger>
                <SelectContent
                  className={cn('bg-white text-gray-800', symbolTheme.contentBorder, RADIUS.dropdown)}
                >
                  {FERTILITY_SYMBOL_OPTIONS.map((symbol) => (
                    <SelectItem key={symbol.value} value={symbol.value} className="cursor-pointer rounded-lg">
                      <div className="flex items-center">
                        <span
                          className={cn(
                            'mr-2 h-4 w-4 rounded-full border border-gray-300',
                            symbol.pattern === 'spotting-pattern' ? 'spotting-pattern-icon' : symbol.color
                          )}
                        />
                        {symbol.label}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        );
      }
      case 'observations':
        return (
          <div className={cn(formSectionSurfaceClass, 'space-y-2')}>
            <Label htmlFor="observations" className={cn(formSectionTitleClass, 'text-[#765288]')}>
              <FileText className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="relative pb-2">
                Observaciones
                {sectionTitleMark('#AD81C8')}
              </span>
            </Label>
            <Textarea
              data-field="observations"
              id="observations"
              value={observations}
              placeholder="Escribe una observación…"
              rows={2}
              onChange={(e) => setObservations(e.target.value)}
              className="min-h-[48px] w-full resize-none rounded-none border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[14px] text-slate-700 shadow-none focus:border-observaciones focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0"
              disabled={isProcessing}
            />
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div
  ref={stickyHeaderRef}
  className="sticky top-0 z-30 isolate bg-[#FCE8EF] px-3 pb-5 pt-1 sm:px-4"
>
    <div className="flex items-center gap-2">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                aria-label={
                  date
                    ? `Fecha del registro: ${format(date, 'PPP', { locale: es })}`
                    : 'Selecciona la fecha del registro'
                }
                className={cn(
                  'min-h-11 h-auto min-w-0 flex-1 justify-start gap-1.5 rounded-xl border-slate-300 bg-white px-2 py-2 text-left text-[13px] font-semibold text-slate-700 shadow-none hover:bg-white hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-fertiliapp-suave sm:px-3 sm:text-[14px]',
                  !date && 'text-muted-foreground'
                )}
                disabled={isProcessing}
              >
                <CalendarDays className="h-5 w-5 shrink-0 text-[#863B56]" aria-hidden="true" />

                <span className="min-w-0 flex-1 whitespace-normal leading-tight">
                  {date
                  ? format(date, 'd MMMM yyyy', { locale: es })
                  : 'Selecciona una fecha'}
                </span>
              </Button>
            </PopoverTrigger>

            <PopoverContent
              className="w-auto rounded-3xl border-pink-200 bg-white p-0 text-gray-800"
              align="start"
            >
              <Calendar
                mode="single"
                selected={date}
                defaultMonth={date ?? undefined}
                onSelect={(selectedDate) => {
                  if (!selectedDate) {
                    setOpen(false);
                    return;
                  }

                  setDate(startOfDay(selectedDate));
                  setOpen(false);
                }}
                initialFocus
                locale={es}
                disabled={isProcessing ? () => true : disabledDateRanges}
                modifiers={{ hasRecord: recordedDates }}
                modifiersClassNames={{
                  hasRecord:
                    'relative after:content-[""] after:absolute after:inset-x-0 after:bottom-1 after:mx-auto after:h-1.5 after:w-1.5 after:rounded-full after:bg-fertiliapp-fuerte',
                }}
                className="[&_button]:text-gray-800 [&_button:hover]:bg-fertiliapp-suave [&_button[aria-selected=true]]:bg-fertiliapp-fuerte [&_button[aria-selected=true]]:text-white [&_button[aria-disabled=true]]:text-gray-400"
              />
            </PopoverContent>
          </Popover>

          <Button
  type="button"
  variant="outline"
  size="sm"
  onClick={() => onOpenNewCycle?.(selectedIsoDate)}
  disabled={
    isProcessing ||
    !selectedIsoDate ||
    typeof onOpenNewCycle !== 'function'
  }
  className="h-11 shrink-0 gap-1.5 rounded-xl border-fertiliapp-fuerte bg-[#FFF5F8] px-2 text-[12px] font-semibold text-fertiliapp-fuerte shadow-none hover:bg-rose-100 hover:text-fertiliapp-fuerte focus-visible:ring-2 focus-visible:ring-fertiliapp-suave sm:px-3"
  aria-label="Iniciar nuevo ciclo"
>
  <CalendarPlus className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
  <span className="whitespace-nowrap">Nuevo ciclo</span>
</Button>
        </div>

    <div className="mt-2">
      <div className="flex items-center gap-2">
        <div className="shrink-0">
          <PeakModeButton
            mode={peakMode}
            size="md"
            onClick={togglePeakTag}
            aria-pressed={isPeakDay}
            aria-label={peakAriaLabel}
            disabled={isProcessing || !selectedIsoDate}
          />
        </div>

        <div className="flex min-w-0 flex-1 justify-center">
          <motion.div ref={dockRef} className="inline-flex max-w-full">
            <div className="inline-flex max-w-full items-center gap-0.5 py-[3px] transition-colors duration-200">
              <div className="flex items-center gap-0.5">
                {dockItems.map((item) => {
                  const Icon = item.icon;
                  const targetSectionKey = item.sectionKey;
                  const isExpanded = openSectionKeys.includes(targetSectionKey);
                  const isActive = !isViewAll && isExpanded;
                  const styles = sectionStyles[item.key] || sectionStyles[targetSectionKey] || {};
                  const isFilled = filledByDockItem[item.key] ?? filledBySection[targetSectionKey];
                  const idleTextClass = styles.idleText ?? 'text-slate-500';
                  const filledTextClass = styles.filledText ?? idleTextClass;
                  const isMocoDock = item.key === 'moco';

                  const dockButtonSizeClass = isMocoDock
                    ? 'h-9 w-11 min-h-[36px] min-w-[44px]'
                    : 'h-9 w-9 min-h-[36px] min-w-[36px]';

                  const iconSizeClass = 'h-4 w-4';
                  const mocoIconSizeClass = 'h-[15px] w-[15px]';
                  const dotSizeClass = 'h-[5px] w-[5px]';

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onPointerDown={(e) => handleSectionPointerDown(e, targetSectionKey)}
                      onClick={() => handleSectionClick(targetSectionKey)}
                      className={cn(
                        'flex items-center justify-center rounded-full border-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 touch-manipulation',
                        dockButtonSizeClass,
                        styles.focusRing,
                        isActive
                          ? cn(
                              'scale-105 shadow-inner',
                              styles.activeBorder,
                              styles.activeBg,
                              styles.activeText
                            )
                          : cn(
                              'border-transparent bg-transparent hover:bg-slate-100',
                              isFilled ? filledTextClass : idleTextClass
                            ),
                        !isActive && isViewAll && 'opacity-75'
                      )}
                      aria-label={item.ariaLabel}
                      aria-expanded={isExpanded}
                      aria-controls={`${targetSectionKey}-panel`}
                      data-active={isActive}
                    >
                      {isMocoDock ? (
                        <span className="flex items-center justify-center gap-1.5 leading-none">
                          <Icon
                            className={cn(
                              'shrink-0 transition-colors duration-200',
                              mocoIconSizeClass,
                              isActive
                                ? styles.activeText
                                : isFilled
                                ? filledTextClass
                                : idleTextClass
                            )}
                            aria-hidden="true"
                          />

                          <span
                            className="flex flex-col items-center justify-center gap-[2px]"
                            aria-hidden="true"
                          >
                            {mocoIndicatorDots.map((dot) => (
                              <span
                                key={dot.key}
                                className={cn(
                                  'block rounded-full transition-colors duration-200',
                                  dotSizeClass,
                                  dot.key === 'symbol' &&
                                    dot.filled &&
                                    ['white', 'blanco'].includes(String(fertilitySymbol).toLowerCase())
                                    ? 'bg-white ring-1 ring-slate-300'
                                    : 'bg-current',
                                  dot.colorClass,
                                  !dot.filled && 'opacity-70'
                                )}
                              />
                            ))}
                          </span>
                        </span>
                      ) : (
                        <Icon
                          className={cn(
                            'transition-colors duration-200',
                            iconSizeClass,
                            isActive
                              ? styles.activeText
                              : isFilled
                              ? filledTextClass
                              : idleTextClass
                          )}
                          aria-hidden="true"
                        />
                      )}

                      <span className="sr-only">{item.srLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="ml-1 flex items-center border-l border-slate-200/70 pl-1.5">
                <button
                  type="button"
                  onClick={handleViewAllToggle}
                  className={cn(
                    'inline-flex h-8 w-8 min-h-[32px] min-w-[32px] items-center justify-center rounded-full border text-xs font-semibold uppercase tracking-wide transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-pink-200',
                    isViewAll
                      ? 'border-pink-200 bg-pink-50/80 text-pink-600 shadow-inner'
                      : 'border-slate-300 bg-transparent text-slate-500 hover:border-slate-400 hover:text-slate-700'
                  )}
                  aria-pressed={isViewAll}
                  aria-label={isViewAll ? 'Compactar secciones' : 'Ver todas las secciones'}
                >
                  <span
                    className="text-base leading-none transition-colors duration-200"
                    aria-hidden="true"
                  >
                    {isViewAll ? '⇤' : '⇵'}
                  </span>
                  <span className="sr-only">{isViewAll ? 'Compactar' : 'Todo'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="flex shrink-0 flex-col items-center gap-0.5">
        <button
          type="button"
          className={relationsButtonClasses}
          onClick={handleRelationsToggle}
          disabled={isProcessing || !selectedIsoDate}
          aria-pressed={hadRelations}
          aria-label={
            hadRelations ? 'Desmarcar relaciones sexuales' : 'Marcar relaciones sexuales'
          }
        >
          <Heart
  className={cn(
    'h-6 w-6 shrink-0',
    hadRelations && 'fill-current'
  )}
  aria-hidden="true"
/>
        </button>
        <span aria-hidden="true" className="text-[10px] leading-none text-[#863B56]">Relaciones</span>
        </div>
      </div>

    </div>
    <svg aria-hidden="true" focusable="false" viewBox="0 0 400 16" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-3 w-full">
      <path d="M0 3 C65 20 130 0 200 3 C285 6 339 23 400 2 L400 16 L0 16 Z" fill="white" />
    </svg>
</div>

<div className="relative z-0 px-1 pb-2 sm:px-2" ref={sectionsContainerRef}>
  <AnimatePresence initial={false}>
    {sectionOrder
      .filter((section) => openSectionKeys.includes(section.key))
      .map((section) => (
        <motion.div
          style={{ scrollMarginTop: dockOffset }}
          key={section.key}
          id={`${section.key}-panel`}
          data-section={section.key}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.18, ease: 'easeInOut' }}
          className="overflow-hidden [&:not(:first-child)]:border-t [&:not(:first-child)]:border-[#E8D0DA]"
        >
          <div className="pt-1">
            {renderSectionContent(section.key)}
          </div>
        </motion.div>
      ))}
  </AnimatePresence>
</div>
    </>
  );
};

export default DataEntryFormFields;
