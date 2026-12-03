import React, { useRef, useState, useEffect, useLayoutEffect } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { PeakModeButton } from '@/components/ui/peak-mode-button';
import { X, Loader2, Edit3, Thermometer, Droplets, Circle, Heart, FileText, ChevronRight, Plus } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { getSymbolAppearance } from '@/config/fertilitySymbols';
import { cn } from '@/lib/utils';

const ChartTooltip = ({
  point,
  position,
  chartWidth,
  chartHeight,
  onToggleIgnore,
  onEdit,
  onOpenTemperatures,
  onOpenMucus,
  onOpenObservations,
  onOpenSymbol,
  onClose,
  onTogglePeak,
  onToggleRelations,
  currentPeakIsoDate,
  showRelationsRow = false,
  expandText = false,
}) => {
  if (!point) return null;

  const scale = 0.75;
  const baseWidth = 252;
  const baseMinHeight = 132;
  const tooltipWidth = baseWidth * scale;
  const tooltipMinHeight = baseMinHeight * scale;

  const scaledRef = useRef(null);
  const [tooltipHeight, setTooltipHeight] = useState(tooltipMinHeight);
  const [peakActionPending, setPeakActionPending] = useState(false);
  const [relationsActionPending, setRelationsActionPending] = useState(false);
  const [temperaturePending, setTemperaturePending] = useState(false);
  const [temperatureError, setTemperatureError] = useState('');
  const temperatureRequest = useRef(null);
  useEffect(() => {
    setTemperaturePending(false);
    setTemperatureError('');
    return () => {
      temperatureRequest.current?.abort();
      temperatureRequest.current = null;
    };
  }, [point.isoDate]);

  useLayoutEffect(() => {
    const node = scaledRef.current;
    if (!node) return;
    // offsetHeight is local and excludes both our scale and stage rotation.
    const measure = () => setTooltipHeight(node.offsetHeight * scale);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [point, tooltipMinHeight]);

  const MARGIN = 10;
  const GAP = 12;

  const anchorX = Number.isFinite(position?.svgX) ? position.svgX : position.clientX;
  const anchorY = Number.isFinite(position?.clientY) ? position.clientY : position.svgY;

  const viewportWidth = Number.isFinite(position?.viewportWidth) ? position.viewportWidth : chartWidth;
  const viewportHeight = Number.isFinite(position?.viewportHeight) ? position.viewportHeight : chartHeight;
  const scrollLeft = Number.isFinite(position?.scrollLeft) ? position.scrollLeft : 0;
  const scrollTop = Number.isFinite(position?.scrollTop) ? position.scrollTop : 0;

  const viewLeft = scrollLeft;
  const viewRight = scrollLeft + viewportWidth;
  const viewTop = scrollTop;
  const viewBottom = scrollTop + viewportHeight;

  const maxXByViewport = viewRight - tooltipWidth - MARGIN;
  const minXByViewport = viewLeft + MARGIN;
  const maxXByContent = chartWidth - tooltipWidth - MARGIN;
  const minXByContent = MARGIN;

  let xMin = Math.max(minXByViewport, minXByContent);
  let xMax = Math.min(maxXByViewport, maxXByContent);
  if (xMax < xMin) xMax = xMin;

  const maxYByViewport = viewBottom - tooltipHeight - MARGIN;
  const minYByViewport = viewTop + MARGIN;
  const maxYByContent = chartHeight - tooltipHeight - MARGIN;
  const minYByContent = MARGIN;

  let yMin = Math.max(minYByViewport, minYByContent);
  let yMax = Math.min(maxYByViewport, maxYByContent);
  if (yMax < yMin) yMax = yMin;

  let x = anchorX + GAP;
  if (x > xMax) {
    x = xMax;
    const leftCandidate = anchorX - tooltipWidth - GAP;
    if (leftCandidate >= xMin) x = leftCandidate;
  }
  x = Math.max(xMin, Math.min(x, xMax));

  let y = anchorY - tooltipHeight - GAP;
  if (y < yMin) y = anchorY + GAP;
  y = Math.max(yMin, Math.min(y, yMax));

  const isPlaceholder = !point.id || String(point.id).startsWith('placeholder-');
  const temp = point.temperature_chart ?? point.displayTemperature ?? null;
  const symbolInfo = getSymbolAppearance(point.fertility_symbol);
  const dateToFormat = point.timestamp || point.isoDate;
  const tooltipDate = dateToFormat ? parseISO(dateToFormat) : null;

const validTooltipDate =
  tooltipDate && !Number.isNaN(tooltipDate.getTime());

const dateLabel = validTooltipDate
  ? format(
      tooltipDate,
      tooltipDate.getFullYear() !== new Date().getFullYear()
        ? 'EEE, d MMM yyyy'
        : 'EEE, d MMM',
      { locale: es }
    )
  : 'Fecha';

  const normalizeTimeString = (value) => {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    return trimmed.length ? trimmed : null;
  };

  const formatTimestampTime = (timestampValue) => {
    if (!timestampValue) return null;
    try {
      const parsed = parseISO(timestampValue);
      const timeValue = parsed.getTime();
      if (Number.isNaN(timeValue)) return null;
      return format(parsed, 'HH:mm');
    } catch (error) {
      return null;
    }
  };

  const extractMeasurementTime = () => {
    if (!Array.isArray(point.measurements) || point.measurements.length === 0) {
      return null;
    }

    const measurements = point.measurements.filter(Boolean);
    if (!measurements.length) return null;

    const ordered = [
      ...measurements.filter((measurement) => measurement?.selected),
      ...measurements.filter((measurement) => !measurement?.selected),
    ];

    for (const measurement of ordered) {
      const useCorrected = Boolean(measurement?.use_corrected);
      const candidateTime = useCorrected
        ? normalizeTimeString(measurement?.time_corrected) ?? normalizeTimeString(measurement?.time)
        : normalizeTimeString(measurement?.time);
      if (candidateTime) {
        return candidateTime;
      }
    }

    return null;
  };

  const measurementTime = extractMeasurementTime();
  const directTimeCandidates = point.use_corrected
    ? [normalizeTimeString(point.time_corrected), normalizeTimeString(point.time)]
    : [normalizeTimeString(point.time)];
  const fallbackTime = directTimeCandidates.find(Boolean) ?? formatTimestampTime(point.timestamp);
  const temperatureTime = measurementTime ?? fallbackTime;
  const mucusSensation = point.mucus_sensation ?? point.mucusSensation ?? '';
  const mucusAppearance = point.mucus_appearance ?? point.mucusAppearance ?? '';
  const observations = point.observations ?? '';
  const hasRelations = Boolean(point.had_relations ?? point.hadRelations);
  const hasSymbol = symbolInfo && symbolInfo.value !== 'none';
  const hasTemperature = temp != null;
  const isTemperatureIgnored = Boolean(point.ignored && hasTemperature);
  const hasObservations = Boolean(observations && observations.trim());
  const peakStatus = point.peakStatus || (point.peak_marker === 'peak' ? 'P' : null);
  const peakLabels = {
    P: 'Día pico',
    1: 'Post pico 1',
    2: 'Post pico 2',
    3: 'Post pico 3',
  };
  const peakLabel = peakStatus ? peakLabels[peakStatus] || null : null;
  const canTogglePeak = Boolean(onTogglePeak && point.isoDate);
  const hasExistingPeak = Boolean(currentPeakIsoDate);
  const isSameAsCurrent = hasExistingPeak && point.isoDate === currentPeakIsoDate;
  const isPeakDay = isSameAsCurrent || peakStatus === 'P' || point.peak_marker === 'peak';
  const isDifferentPeakCandidate = hasExistingPeak && !isPeakDay;

  const peakMode = isPeakDay ? 'remove' : hasExistingPeak ? 'update' : 'assign';
  const peakButtonLabel =
    peakMode === 'assign' ? 'Asignar día pico' :
    peakMode === 'update' ? 'Actualizar día pico' :
    'Quitar día pico';

  const peakButtonAriaLabel = peakButtonLabel;

  const handlePeakToggle = async () => {
    if (!onTogglePeak || peakActionPending || relationsActionPending) return;
    setPeakActionPending(true);
    try {
      await onTogglePeak(point, !isPeakDay);
      if (onClose) onClose();
    } catch (error) {
      console.error('Error toggling peak marker from tooltip:', error);
    } finally {
      setPeakActionPending(false);
    }
  };

  const handleRelationsToggle = async () => {
    if (!onToggleRelations || relationsActionPending || peakActionPending) return;
    setRelationsActionPending(true);
    try {
      await onToggleRelations(point, !hasRelations);
      onClose?.();
    } catch (error) {
      console.error('Error toggling relations from tooltip:', error);
    } finally {
      setRelationsActionPending(false);
    }
  };

  const handleEditClick = () => {
    handleSectionEdit();
  };
  const openTemperatures = async () => {
    if (temperatureRequest.current) {
      temperatureRequest.current.abort();
      temperatureRequest.current = null;
      setTemperaturePending(false);
      return;
    }
    const request = new AbortController();
    temperatureRequest.current = request;
    setTemperaturePending(true);
    setTemperatureError('');
    try {
      const opened = await onOpenTemperatures(point, request.signal);
      if (request.signal.aborted) return;
      if (opened) onClose?.();
      else setTemperatureError('No se pudieron cargar todas las temperaturas. Pulsa de nuevo para reintentar.');
    } catch {
      if (!request.signal.aborted) setTemperatureError('No se pudieron cargar todas las temperaturas. Pulsa de nuevo para reintentar.');
    } finally {
      if (temperatureRequest.current === request) {
        temperatureRequest.current = null;
        setTemperaturePending(false);
      }
    }
  };

  const openMucus = (field) => {
    onOpenMucus(point, field);
    onClose?.();
  };

  const handleSectionEdit = (sectionKey, fieldName) => {
    if (!onEdit) return;
    onEdit(point, sectionKey, fieldName);
    if (onClose) onClose();
  };

  const getTooltipSymbolClasses = () => {
    switch (symbolInfo?.value) {
      case 'red':
        return 'bg-[#fb7185] border-slate-300 shadow-md';
      case 'pink':
        return 'bg-pink-500 border-slate-300 shadow-md';
      case 'green':
        return 'bg-[#67C5A4] border-slate-300 shadow-md';
      case 'yellow':
        return 'bg-[#F7B944] border-slate-300 shadow-md';
      case 'spot':
        return 'bg-rose-500 border-slate-300 shadow-md spotting-pattern-icon';
      case 'white':
        return 'bg-white border-rose-500 shadow-md';
      default:
        return 'bg-slate-200 border-slate-300 shadow-md';
    }
  };

  const tooltipCellClass =
  'relative flex w-full min-h-[40px] items-center gap-2.5 overflow-hidden rounded-xl border border-slate-200/80 px-3 py-1.5 text-left text-sm shadow-none transition-colors active:bg-slate-50 disabled:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fertiliapp-suave';

const tooltipCellStyles = {
  temperature: {
    background: hasTemperature
      ? 'bg-[#FFFCF8]' : 'bg-white',
    icon: isTemperatureIgnored
      ? 'text-slate-400'
      : hasTemperature ? 'text-temp' : 'text-temp opacity-35',
    value: isTemperatureIgnored
      ? 'text-slate-400 line-through decoration-1'
      : hasTemperature ? 'text-titulo' : 'text-suave',
    secondary: isTemperatureIgnored
      ? 'text-slate-400' : 'text-suave',
  },
  sensation: {
    background: mucusSensation.trim()
      ? 'bg-[#F9FCFD]' : 'bg-white',
    icon: mucusSensation.trim()
      ? 'text-sensacion' : 'text-sensacion opacity-35',
    value: mucusSensation.trim()
      ? 'text-titulo' : 'text-suave',
  },
  appearance: {
    background: mucusAppearance.trim()
      ? 'bg-[#F9FCFA]' : 'bg-white',
    icon: mucusAppearance.trim()
      ? 'text-apariencia' : 'text-apariencia opacity-35',
    value: mucusAppearance.trim()
      ? 'text-titulo' : 'text-suave',
  },
  observations: {
    background: hasObservations
      ? 'bg-[#FCFAFE]' : 'bg-white',
    icon: hasObservations
      ? 'text-observaciones' : 'text-observaciones opacity-35',
    value: hasObservations
      ? 'text-titulo' : 'text-suave',
  },
};

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{
        duration: 0.25,
        ease: [0.16, 1, 0.3, 1]
      }}
      className="pointer-events-auto absolute z-50"
      style={{ top: y - scrollTop, left: x - scrollLeft, width: tooltipWidth, height: tooltipHeight }}
    >
      <div
        ref={scaledRef}
        className="origin-top-left"
        style={{ transform: `scale(${scale})`, width: baseWidth, minHeight: baseMinHeight }}
      >
        <div style={expandText ? { maxHeight: Math.max(100, (viewportHeight - 20) / scale), overflowY: 'auto' } : undefined} className="relative overflow-hidden rounded-[20px] border border-[#E5D3DB] bg-gradient-to-b from-white to-[#FFFAFC] p-3 shadow-[0_0_0_1px_#FFFFFFB3,0_8px_24px_rgba(112,69,84,0.16),0_2px_6px_rgba(142,89,120,0.08)]">
          <div className="mb-2 flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
  <h3
    className="truncate text-[17px] font-semibold leading-5 text-titulo capitalize"
    title={validTooltipDate
      ? format(tooltipDate, 'dd/MM/yyyy')
      : undefined}
  >
    {dateLabel}
  </h3>

  <div className="mt-0.5 flex items-center gap-1.5">
    <span className="whitespace-nowrap text-[13px] font-medium leading-none text-subtitulo">
      Día {point.cycleDay || 'N/A'}
    </span>

    {peakLabel && (
      <span
        title={peakLabel}
        aria-label={peakLabel}
        className="inline-flex h-5 shrink-0 items-center rounded-lg border border-rose-200/80 bg-rose-50/80 px-1.5 text-[10px] font-semibold leading-none text-rose-700"
      >
        {peakStatus === 'P' ? peakLabel : `+${peakStatus}`}
      </span>
    )}
  </div>
</div>

            <div className="flex shrink-0 items-center gap-1">
              {(hasSymbol || onEdit || onOpenSymbol) && (
                <button
                  type="button"
                  onClick={() => { if (onOpenSymbol) { onOpenSymbol(point); onClose?.(); } else handleSectionEdit('moco', 'fertilitySymbol'); }}
                  disabled={!onEdit && !onOpenSymbol}
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 disabled:opacity-80',
                    hasSymbol ? getTooltipSymbolClasses() : 'border-dashed border-slate-300/80 bg-transparent text-slate-400 hover:bg-slate-50/60'
                  )}
                  title={hasSymbol ? symbolInfo.label : 'Añadir símbolo'}
                  aria-label={hasSymbol ? symbolInfo.label : 'Añadir símbolo'}
                >
                  {!hasSymbol && (
                    <Plus
                      className="h-3 w-3 text-slate-400/80"
                      strokeWidth={2.1}
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}

              <Button
                variant="ghost"
                onClick={onClose}
                className="h-7 w-7 rounded-full p-0 text-slate-400 transition hover:bg-rose-50 hover:text-fertiliapp-fuerte focus-visible:ring-2 focus-visible:ring-rose-200"
                aria-label="Cerrar"
                title="Cerrar"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

              <div className="space-y-1">
                  <motion.button
                    type="button"
                    onClick={onOpenTemperatures ? openTemperatures : () => handleSectionEdit('temperature')}
                    aria-busy={temperaturePending}
                    aria-label={temperaturePending ? 'Cancelar carga de temperaturas' : hasTemperature ? 'Gestionar temperaturas' : 'Añadir temperatura'}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.1 }}
                    className={cn(tooltipCellClass, tooltipCellStyles.temperature.background)}
                    disabled={!onEdit && !onOpenTemperatures}
                  >
                    <Thermometer className={cn('h-[18px] w-[18px] shrink-0', tooltipCellStyles.temperature.icon)} />
                    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className={cn('font-semibold leading-none tabular-nums', tooltipCellStyles.temperature.value)}>
                          {hasTemperature ? parseFloat(temp).toFixed(2) : '-'}
                        </span>
                        <span className={cn('text-xs font-semibold leading-none', tooltipCellStyles.temperature.secondary)}>
                          {hasTemperature ? '°C' : ''}
                        </span>
                        {hasTemperature && point.use_corrected && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-amber-500 shadow-[0_0_4px_rgba(245,158,11,0.45)]"
                            title="Temperatura corregida"
                            aria-label="Temperatura corregida"
                          />
                        )}
                      </div>
                      {hasTemperature && temperatureTime && (
                        <span className="shrink-0 text-xs font-medium text-suave tabular-nums">
                          {temperatureTime}
                        </span>
                      )}
                    </div>
                    {onOpenTemperatures && (temperaturePending ? <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-slate-400 motion-reduce:animate-none" /> : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />)}
                  </motion.button>
                  {temperatureError && <p role="alert" className="text-xs text-rose-700">{temperatureError}</p>}

                <motion.button
                  type="button"
                  aria-label="Editar sensación"
                  onClick={() => onOpenMucus ? openMucus('mucusSensation') : handleSectionEdit('sensation')}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.18 }}
                  className={cn(tooltipCellClass, tooltipCellStyles.sensation.background)}
                  disabled={!onEdit && !onOpenMucus}
                >
                  <Droplets className={cn('h-4 w-4 shrink-0', tooltipCellStyles.sensation.icon)} />
                  <span className={cn('min-w-0 flex-1 font-semibold leading-tight', expandText ? 'whitespace-pre-wrap break-words' : 'truncate', tooltipCellStyles.sensation.value)}>
                    {mucusSensation || '-'}
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  aria-label="Editar apariencia"
                  onClick={() => onOpenMucus ? openMucus('mucusAppearance') : handleSectionEdit('appearance')}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.23 }}
                  className={cn(tooltipCellClass, tooltipCellStyles.appearance.background)}
                  disabled={!onEdit && !onOpenMucus}
                >
                  <Circle className={cn('h-4 w-4 shrink-0', tooltipCellStyles.appearance.icon)} />
                  <span className={cn('min-w-0 flex-1 font-semibold leading-tight', expandText ? 'whitespace-pre-wrap break-words' : 'truncate', tooltipCellStyles.appearance.value)}>
                    {mucusAppearance || '-'}
                  </span>
                </motion.button>

                {(hasObservations || onOpenObservations) && (
                  <motion.button
                    type="button"
                    aria-label="Editar observaciones"
                    onClick={() => { if (onOpenObservations) { onOpenObservations(point); onClose?.(); } else handleSectionEdit('observations'); }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.28 }}
                    className={cn(tooltipCellClass, tooltipCellStyles.observations.background)}
                    disabled={!onEdit && !onOpenObservations}
                  >
                    <FileText className={cn('h-4 w-4 shrink-0', tooltipCellStyles.observations.icon)} />
                    <span
                      className={cn(
                        'min-w-0 flex-1 font-semibold leading-tight', expandText ? 'whitespace-pre-wrap break-words' : 'truncate',
                        tooltipCellStyles.observations.value
                      )}
                    >
                      {observations || '-'}
                    </span>
                  </motion.button>
                )}
              </div>

              {(onEdit || (onToggleIgnore && !isPlaceholder && point.id) || canTogglePeak || showRelationsRow) && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2"
                >
                  <div className="flex w-full items-center gap-2">
                    {canTogglePeak && (
                      <PeakModeButton
                        mode={peakMode}
                        size="sm"
                        onClick={handlePeakToggle}
                        pending={peakActionPending}
                        disabled={relationsActionPending}
                        aria-label={peakButtonAriaLabel}
                        title={peakButtonLabel}
                        className="shrink-0"
                      />
                    )}

                    {onEdit && (
                      <Button
                        onClick={handleEditClick}
                        size="sm"
                        variant="outline"
                        className="order-last ml-auto h-9 rounded-full border-slate-200 bg-white/80 px-3 text-xs font-semibold text-subtitulo shadow-sm transition hover:bg-white hover:text-fertiliapp-fuerte focus-visible:ring-2 focus-visible:ring-rose-200"
                      >
                        <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                        {isPlaceholder ? 'Añadir datos' : 'Editar'}
                      </Button>
                    )}

                    {showRelationsRow && onToggleRelations && (
                      <button
                        type="button"
                        onClick={handleRelationsToggle}
                        disabled={relationsActionPending || peakActionPending}
                        aria-pressed={hasRelations}
                        aria-busy={relationsActionPending}
                        title={hasRelations ? 'Hubo relaciones' : 'Sin relaciones'}
                        aria-label={hasRelations ? 'Hubo relaciones' : 'Sin relaciones'}
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 disabled:opacity-50',
                          hasRelations ? 'border-rose-200 bg-rose-50 text-rose-500' : 'border-slate-200 bg-white text-slate-300'
                        )}
                      >
                        <Heart className={cn('h-4 w-4', hasRelations && 'fill-current')} />
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
        </div>
      </div>
    </motion.div>
  );
};

export default ChartTooltip;
