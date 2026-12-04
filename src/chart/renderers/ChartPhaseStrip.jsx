import React, { useLayoutEffect, useMemo, useState } from 'react';
import { getChartTheme } from '@/components/chartElements/chartTheme';
import { fitPhaseLabel } from '@/chart/core/chartDisplayGeometry';
import { buildFontString, DEFAULT_TEXT_FONT_FAMILY } from './canvas/canvasUtils';

// Only this small SVG layer follows scrolling to keep long phase labels visible.
// It never changes chart geometry or invalidates Canvas tiles.
export default function ChartPhaseStrip({ block, chartRef, chartWidth, padding, segments, active, getColor, getShortLabel, onActivate }) {
  const [windowBounds, setWindowBounds] = useState({ left: 0, right: 0 });
  const measure = useMemo(() => {
    const context = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (context) context.font = buildFontString(12, 600);
    return text => context ? context.measureText(text).width : text.length * 7;
  }, []);
  useLayoutEffect(() => {
    const node = chartRef.current;
    if (!node) return;
    let frame = null;
    const update = () => {
      frame = null;
      const left = node.scrollLeft, right = left + node.clientWidth;
      setWindowBounds(previous => previous.left === left && previous.right === right ? previous : { left, right });
    };
    const onScroll = () => { if (frame === null) frame = requestAnimationFrame(update); };
    update();
    node.addEventListener('scroll', onScroll, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => { node.removeEventListener('scroll', onScroll); observer.disconnect(); if (frame !== null) cancelAnimationFrame(frame); };
  }, [chartRef, chartWidth]);
  const theme = getChartTheme();
  return <g data-chart-phase-strip="true" pointerEvents="none">
    <rect x={padding.left} y={block.top} width={chartWidth - padding.left - padding.right} height={block.height} fill={theme.palette.chartSoftBackground} />
    {active && segments.map(segment => {
      const left = Math.max(segment.bounds.x, windowBounds.left);
      const right = Math.min(segment.bounds.x + segment.bounds.width, windowBounds.right);
      if (right <= left) return null;
      const color = getColor(segment);
      const label = fitPhaseLabel(segment, getShortLabel(segment), right - left, measure);
      const explanation = segment.tooltip ?? segment.displayLabel ?? segment.message ?? '';
      return <g key={segment.key} data-phase-start={segment.startIndex} data-phase-end={segment.endIndex}>
        <rect x={segment.bounds.x} y={block.top} width={segment.bounds.width} height={block.height} fill={color} fillOpacity={0.08} />
        <rect x={segment.bounds.x} y={block.bottom - 2} width={segment.bounds.width} height={2} fill={color} />
        <rect x={segment.bounds.x} y={block.top} width={segment.bounds.width} height={block.height}
          fill="transparent" role="button" aria-label={explanation} tabIndex={0} pointerEvents="all"
          className="peer" style={{ outline: 'none' }}
          data-chart-interactive="true" data-chart-phase-interactive="true"
          onClick={event => onActivate(segment, event)}
          onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') onActivate(segment, event); }}>
          <title>{explanation}</title>
        </rect>
        {/* Tailwind outline-none uses a transparent solid outline. Setting its
            color made a permanent perimeter. Keep keyboard focus inside the
            visible segment, separate from the shared phase boundaries. */}
        <rect x={left + 4} y={block.top + 4} width={Math.max(0, right - left - 8)} height={block.height - 8}
          fill="none" stroke={color} strokeWidth={1} strokeDasharray="3 2"
          className="pointer-events-none opacity-0 peer-focus-visible:opacity-100" data-phase-focus="true" />
        {label && <text x={(left + right) / 2} y={block.center - 1} textAnchor="middle" dominantBaseline="middle"
          fontFamily={DEFAULT_TEXT_FONT_FAMILY} fontSize={12} fontWeight={600} fill={color} data-phase-label="true">{label}</text>}
      </g>;
    })}
  </g>;
}
