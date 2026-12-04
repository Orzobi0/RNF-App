import React, { useEffect, useMemo, useRef } from 'react';
import { computeChartLayout } from '@/chart/core/computeChartLayout';
import { buildChartRenderModel } from '@/chart/core/buildChartRenderModel';
import { getChartVisibleDays } from '@/chart/core/chartDisplayConfig';
import { drawChartCanvas } from '@/chart/renderers/canvas/drawChartCanvas';
import { buildFontString } from '@/chart/renderers/canvas/canvasUtils';
import { getChartTheme } from './chartTheme';

const samples = Array.from({ length: 28 }, (_, i) => ({
  id: `preview-${i}`, date: `${i + 1}/1`, cycleDay: i + 1,
  displayTemperature: [36.3, 36.35, 36.25, 36.5, 36.7, 36.65][i % 6],
  fertility_symbol: i % 2 ? 'white' : 'green',
  mucusSensation: i % 2 ? 'Muy húmeda al caminar' : 'Seca',
  mucusAppearance: i % 2 ? 'Transparente y elástica' : 'Cremosa',
  observations: i % 2 ? 'Observación larga para comprobar el espacio de lectura' : 'Descanso',
}));

// Reuses the real layout/model/Canvas painters, without chart hooks, RNF,
// account data, scroll listeners, tiles or preference writes.
export default function ChartDisplayPreview({ config, orientation }) {
  const ref = useRef(null);
  const preview = useMemo(() => {
    const horizontal = orientation === 'landscape';
    const width = horizontal ? 740 : 390, height = horizontal ? 320 : 640;
    const visibleDays = getChartVisibleDays(config, { orientation, isFullScreen: horizontal });
    const layout = computeChartLayout({ displayConfig: config,
      dimensions: { width: width / visibleDays * samples.length, height, viewportWidth: width, viewportHeight: height },
      orientation, isFullScreen: horizontal, forceLandscape: false, visibleDays,
      showRelationsRow: false, exportMode: false, dataPointCount: samples.length, tempMin: 36.1, tempMax: 37 });
    const model = buildChartRenderModel({ layout, dataPoints: samples, tempMin: 36.1, tempMax: 37, tempRange: 0.9 });
    return { layout, model, width, horizontal };
  }, [config, orientation]);
  useEffect(() => {
    const canvas = ref.current, { layout, model, width, horizontal } = preview;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = width; canvas.height = layout.scrollableContentHeight;
    const theme = getChartTheme();
    drawChartCanvas({ ...layout, ctx, canvas, renderModel: model, theme, dpr: 1,
      contentHeight: layout.scrollableContentHeight, isFullScreen: horizontal,
      showInterpretation: false, measureTextWidth: (text, font) => { ctx.font = font; return ctx.measureText(text).width; },
      textLayoutCache: new Map(), tileViewport: { x: 0, width, height: canvas.height, startIndex: 0, endIndex: samples.length - 1 } });
    ctx.fillStyle = theme.palette.chartSoftBackground;
    ctx.fillRect(0, 0, layout.padding.left, canvas.height);
    const block = layout.rows.blocks?.interpretation;
    if (block) {
      ctx.fillStyle = theme.palette.chartSoftBackground; ctx.fillRect(0, block.top, width, block.height);
      ctx.fillStyle = 'rgba(157,23,77,0.08)'; ctx.fillRect(layout.padding.left, block.top, width - layout.padding.left, block.height);
      ctx.fillStyle = '#9D174D'; ctx.fillRect(layout.padding.left, block.bottom - 2, width - layout.padding.left, 2);
      ctx.font = buildFontString(12, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Fase de ejemplo', (width + layout.padding.left) / 2, block.center);
    }
    ctx.fillStyle = theme.palette.darkRoseText; ctx.font = buildFontString(9); ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const [label, y] of [['Fase', block?.center], ['Temp.', layout.rows.temperatureRowY], ['Fecha', layout.rows.dateRowY],
      ['Día', layout.rows.cycleDayRowY], ['Sens.', layout.rows.mucusSensationRowY], ['Apar.', layout.rows.mucusAppearanceRowY], ['Obs.', layout.rows.observationsRowY]]) {
      if (y != null) ctx.fillText(label, layout.padding.left - 5, y);
    }
  }, [preview]);
  return <figure className="mt-2">
    <div className="flex h-[200px] items-center justify-center overflow-hidden rounded-lg bg-[#fff8fa]">
      <canvas ref={ref} data-chart-display-preview={orientation} role="img" aria-label={`Vista previa ${orientation === 'portrait' ? 'vertical' : 'horizontal'} con datos de ejemplo`}
        style={{ maxWidth: '100%', maxHeight: '100%', width: 'auto', height: 'auto' }} />
    </div>
    <figcaption className="mt-1 text-[11px] text-[#866d79]">Vista reducida con datos de ejemplo. Horizontal representa pantalla completa.</figcaption>
    <p className="mt-1 text-[#704554]" style={{ fontSize: Math.max(config.preset === 'standard' ? 9 : 11, config.textSize) }}>Muestra de texto: húmeda · transparente y elástica.</p>
  </figure>;
}
