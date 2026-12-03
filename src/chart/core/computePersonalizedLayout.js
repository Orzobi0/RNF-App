// The legacy layout supplies the existing safe-area padding. All custom row
// rectangles, centers, day cells and font metrics are defined here once.
export function computePersonalizedLayout(legacy, config, { dataPointCount, visibleDays, showRelationsRow, tempMin, tempMax, isFullScreen }) {
  // The existing cycle label sits above the table in the approved mockup.
  const padding = { ...legacy.padding, top: Math.max(32, legacy.padding.top) };
  if (config.thermalMode !== 'curve') {
    // Drop only the absent right temperature axis; retain the exact inset
    // policy already resolved by the legacy layout (no new viewport reads).
    const endInset = isFullScreen ? legacy.metrics.effectiveRotatedEndInset : 0;
    padding.right = 8 + (legacy.metrics.isLandscapeVisual ? Math.min(endInset, 12) : endInset);
  }
  const fontSize = Math.max(11, config.textSize);
  const lineHeight = fontSize * 1.35;
  const compactHeight = Math.max(22, lineHeight + 6);
  const temperatureHeight = config.thermalMode === 'numeric' ? Math.max(32, compactHeight) : 0;
  const interpretationHeight = config.thermalMode === 'curve' ? 0 : 34;
  const headerHeight = interpretationHeight + temperatureHeight + compactHeight * 2 + 36;
  const usefulHeight = Math.max(0, legacy.viewportHeight - padding.top);
  const curveHeight = config.thermalMode === 'curve' ? Math.max(160, usefulHeight * (config.curveRatio ?? 0.4)) : 0;
  const graphBottomY = padding.top + curveHeight;
  const textHeight = Math.max(lineHeight * 3 * 3, usefulHeight - curveHeight - headerHeight);
  const weightSum = Object.values(config.rowWeights).reduce((a, b) => a + b, 0);
  let cursor = graphBottomY;
  const blocks = {};
  const add = (name, height) => {
    blocks[name] = { top: cursor, height, center: cursor + height / 2, bottom: cursor + height };
    cursor += height;
  };
  if (interpretationHeight) add('interpretation', interpretationHeight);
  if (temperatureHeight) add('temperature', temperatureHeight);
  add('date', compactHeight);
  add('cycleDay', compactHeight);
  add('symbol', 36);
  const minTextHeight = lineHeight * 3;
  for (const key of ['sensation', 'appearance', 'observations']) add(key, minTextHeight + (textHeight - minTextHeight * 3) * config.rowWeights[key] / weightSum);
  const chartContentHeight = cursor;
  if (showRelationsRow) add('relations', Math.max(28, compactHeight));
  const scrollableContentHeight = cursor;
  padding.bottom = chartContentHeight - graphBottomY;
  const minDayWidth = fontSize * (config.thermalMode === 'numeric' ? 3.5 : 2) + 12;
  const dayWidth = Math.max(minDayWidth, (legacy.viewportWidth - padding.left - padding.right) / Math.max(visibleDays, 1));
  const chartWidth = Math.max(legacy.viewportWidth, padding.left + padding.right + dataPointCount * dayWidth);
  const getX = index => padding.left + (index + 0.5) * dayWidth;
  const dayXs = Array.from({ length: dataPointCount }, (_, index) => getX(index));
  const dayBounds = dayXs.map((x, index) => ({ index, x, left: x - dayWidth / 2, right: x + dayWidth / 2, width: dayWidth }));
  const rows = {
    personalized: true, blocks, rowsTopY: graphBottomY,
    temperatureRowY: blocks.temperature?.center ?? null,
    dateRowY: blocks.date.center + 3,
    cycleDayRowY: blocks.cycleDay.center + 3,
    symbolRowYBase: blocks.symbol.center + legacy.responsiveFontSize(isFullScreen ? 1.8 : 2.1) * 0.25,
    mucusSensationRowY: blocks.sensation.center,
    mucusAppearanceRowY: blocks.appearance.center,
    observationsRowY: blocks.observations.center,
    relationsRowY: blocks.relations?.center ?? null,
    rowH: compactHeight, rowLineHeight: lineHeight, rowBlockHeight: blocks.sensation.height,
  };
  return {
    ...legacy, padding, rows, chartWidth, chartHeight: chartContentHeight, chartContentHeight,
    scrollableContentHeight, extraScrollableHeight: scrollableContentHeight - chartContentHeight,
    graphBottomY, graphBottomInset: 0, chartAreaHeight: curveHeight, effectiveChartAreaHeight: curveHeight,
    rowsZoneHeight: chartContentHeight - graphBottomY, rowsZoneHeightBase: chartContentHeight - graphBottomY,
    dimensions: { ...legacy.dimensions, chartWidth, chartHeight: chartContentHeight, contentHeight: chartContentHeight, scrollableContentHeight, extraScrollableHeight: scrollableContentHeight - chartContentHeight },
    dayXs, dayBounds, getX,
    getY: temp => temp == null || tempMax === tempMin ? graphBottomY : graphBottomY - (temp - tempMin) / (tempMax - tempMin) * curveHeight,
    bottomRowsResponsiveFontSize: (multiplier = 1) => fontSize * multiplier,
    displayConfig: config,
  };
}
