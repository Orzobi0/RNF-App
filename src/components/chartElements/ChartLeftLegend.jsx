import React from 'react';
import { computeRowsLayout } from '@/chart/core/computeChartLayout';
import { CHART_ROW_SURFACES } from '@/chart/core/chartDisplayConfig';
import { useMemo } from 'react';
import { Heart } from 'lucide-react';
import { motion } from 'framer-motion';
import { getChartTheme } from '@/components/chartElements/chartTheme';

const ChartLeftLegend = ({
  rows: sharedRows,
  thermalMode = 'curve',
  showInterpretation = false,
  padding,
  chartHeight,
  tempMin,
  tempMax,
  tempRange,
  getY,
  responsiveFontSize,
  bottomRowsResponsiveFontSize = responsiveFontSize,
  textRowHeight,
  isFullScreen,
  reduceMotion = false,
  graphBottomY,
  rowsZoneHeight,
  showRelationsRow = false,
  exportMode = false,
}) => {
  const theme = useMemo(() => getChartTheme(), []);
  const railFill = exportMode
    ? theme.background.leftLegendRailExport
    : theme.background.leftLegendRail;
  const railEdge = theme.background.leftLegendRailEdge;
  const majorTextColor = theme.grid.labelMajor;
  const minorTextColor = theme.grid.labelMinor;
  const rowTextColor = theme.palette.darkRoseText;
  const rowIconColor = theme.palette.axisMinor;

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: "easeOut" }
    }
  };

  const tempTicks = [];
  if (tempRange > 0) {
    const tickIncrement = tempRange <= 2.5 ? 0.1 : 0.5;
    for (let t = tempMin; t <= tempMax + 1e-9; t += tickIncrement) {
      tempTicks.push(parseFloat(t.toFixed(1)));
    }
  } else {
    for (let t = 35.8; t <= 37.2 + 1e-9; t += 0.1) {
      tempTicks.push(parseFloat(t.toFixed(1)));
    }
  }

  const rows = sharedRows ?? computeRowsLayout({ graphBottomY, rowsZoneHeight, textRowHeight, isFullScreen, showRelationsRow, exportMode, bottomRowsResponsiveFontSize });
  const symbolRectSize = responsiveFontSize(isFullScreen ? 1.8 : 2.1);
  const legendRows = [
    ...(showInterpretation && rows.blocks?.interpretation ? [{ label: 'Fase', y: rows.blocks.interpretation.center, color: rowTextColor, baseline: 'middle' }] : []),
    ...(rows.temperatureRowY != null ? [{ label: 'Temp.', y: rows.temperatureRowY, color: CHART_ROW_SURFACES.temperature.color, baseline: 'middle' }] : []),
    { label: 'Fecha', y: rows.dateRowY, color: rowTextColor, baseline: 'alphabetic' },
    { label: 'Día', y: rows.cycleDayRowY, color: rowTextColor, baseline: 'alphabetic' },
    { label: 'Símbolo', y: rows.symbolRowYBase - symbolRectSize * 0.25, color: rowTextColor, baseline: 'middle' },
    { label: 'Sens.', y: rows.mucusSensationRowY, color: rows.personalized ? CHART_ROW_SURFACES.sensation.color : rowTextColor, icon: { type: 'text', value: '◊' }, baseline: 'middle' },
    { label: 'Apar.', y: rows.mucusAppearanceRowY, color: rows.personalized ? CHART_ROW_SURFACES.appearance.color : rowTextColor, icon: { type: 'text', value: '○' }, baseline: 'middle' },
    { label: 'Obs.', y: rows.observationsRowY, color: rows.personalized ? CHART_ROW_SURFACES.observations.color : rowTextColor, icon: { type: 'text', value: '✦' }, baseline: 'middle' },
    ...(showRelationsRow && rows.relationsRowY != null ? [{ label: 'RS', y: rows.relationsRowY, color: rowTextColor, icon: { type: 'heart' }, baseline: 'middle' }] : []),
  ];
  const MotionGroup = reduceMotion ? 'g' : motion.g;
  const motionGroupProps = reduceMotion ? {} : { variants: itemVariants };
  return (
    <svg
      width={padding.left}
      height={chartHeight}
      className="font-sans pointer-events-none"
    >
      <defs>
        <filter id="textShadowLegend" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="1" stdDeviation="0.5" floodColor="rgba(255,255,255,0.70)" />
        </filter>
      </defs>

      {/* Etiquetas de temperatura con diseño premium */}
      <rect
        x={0}
        y={0}
        width={padding.left}
        height={chartHeight}
        fill={railFill}
      />


      {thermalMode === 'curve' && tempTicks.map((temp, i) => {
        const y = getY(temp);
        const isMajor = temp.toFixed(1).endsWith('.0') || temp.toFixed(1).endsWith('.5');
        const labelText = isMajor
          ? temp.toFixed(1)
          : `.${temp.toFixed(1).split('.')[1]}`;
        
        return (
          <MotionGroup key={`temp-tick-fixed-${i}`} {...motionGroupProps}>
            
            <text
              x={padding.left - responsiveFontSize(1.2)}
              y={y + responsiveFontSize(0.35)}
              textAnchor="end"
              fontSize={responsiveFontSize(isMajor ? 1.15 : 1)}
              fontWeight={isMajor ? "800" : "700"}
              fill={isMajor ? majorTextColor : minorTextColor}
              opacity={isMajor ? 1 : 0.85}
              style={{ 
                filter: 'url(#textShadowLegend)',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              }}
            >
              {labelText}
            </text>
          </MotionGroup>
        );
      })}

      

      {rows.blocks?.interpretation && <rect x={0} y={rows.blocks.interpretation.top} width={padding.left}
        height={rows.blocks.interpretation.height} fill={theme.palette.chartSoftBackground} />}
      {rows.personalized && Object.entries(CHART_ROW_SURFACES).map(([key, surface]) => rows.blocks[key] && (
        <rect key={key} x={0} y={rows.blocks[key].top} width={padding.left} height={rows.blocks[key].height} fill={surface.fill} />
      ))}
      {/* Etiquetas de filas con diseño mejorado */}
      <MotionGroup {...motionGroupProps}>
        {legendRows.map(({ label, y, color, icon, baseline }) => {
          const isBottomRowLabel = label === 'Sens.' || label === 'Apar.' || label === 'Obs.';
          const labelFont = isBottomRowLabel && !rows.personalized ? bottomRowsResponsiveFontSize : responsiveFontSize;
          const iconX = padding.left - labelFont(2.8);
          const iconY = y;
          const iconSize = labelFont(0.95);
          return (
          <g key={label}>
            {/* Indicador visual para las categorías de datos */}
            {!rows.personalized && icon?.type === 'text' && (
              <text
                x={iconX}
                y={iconY}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={labelFont(0.8)}
                fontWeight="600"
                fill={rowIconColor}
                opacity={0.7}
                style={{ 
                  filter: 'url(#textShadowLegend)',
                  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
                }}
              >
                {icon.value}
              </text>
            )}
            {icon?.type === 'heart' && (
              <g transform={`translate(${iconX - iconSize / 2}, ${iconY - iconSize / 2})`} opacity={1}>
                <Heart
                  width={iconSize}
                  height={iconSize}
                  color={rowIconColor}
                  fill={rowIconColor}
                  aria-hidden="true"
                />
              </g>
            )}            
            <text
              x={padding.left - labelFont(0.8)}
              y={y}
              textAnchor="end"
              dominantBaseline={baseline === 'middle' ? 'middle' : undefined}
              fontSize={labelFont(1.05)}
              fontWeight="800"
              fill={color}
              style={{ 
                filter: 'url(#textShadowLegend)',
                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
              }}
            >
              {label}
            </text>
          </g>
        );
        })}
        
      </MotionGroup>

    </svg>
    
  );
};


export default ChartLeftLegend;
