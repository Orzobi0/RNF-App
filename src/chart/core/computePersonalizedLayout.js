// The legacy layout supplies the existing safe-area padding. All custom row
// rectangles, centers, day cells and font metrics are defined here once.
export function computePersonalizedLayout(legacy, config, { dataPointCount, visibleDays, showRelationsRow, tempMin, tempMax, isFullScreen }) {
  if (config.preset === 'standard' && config.thermalMode === 'curve') {
    const minDayWidth = config.textSize * 2 + 12;
    const originalStep = dataPointCount > 1 ? legacy.getX(1) - legacy.getX(0) : minDayWidth;
    let columns = {};
    if (originalStep < minDayWidth && dataPointCount > 1) {
      const getX = index => legacy.getX(0) + index * minDayWidth;
      const chartWidth = legacy.chartWidth + (dataPointCount - 1) * (minDayWidth - originalStep);
      const dayXs = legacy.dayXs.map((_, index) => getX(index));
      const dayBounds = dayXs.map((x, index) => {
        const left = index === 0 ? legacy.padding.left : x;
        const right = index === dataPointCount - 1 ? chartWidth - legacy.padding.right : dayXs[index + 1];
        return { index, x, left, right, width: right - left };
      });
      columns = { chartWidth, dayXs, dayBounds, getX };
    }
    if (config.curveRatio === null && config.textSize === 9 && Object.values(config.rowWeights).every(weight => weight === 1)) {
      return { ...legacy, ...columns, displayConfig: config, dimensions: { ...legacy.dimensions, chartWidth: columns.chartWidth ?? legacy.chartWidth } };
    }
    // Alter only requested dimensions. In particular null is the original curve,
    // even after changing text/weights. Keep Standard's columns, header and palette.
    const height = config.curveRatio === null ? legacy.chartAreaHeight
      : Math.max(160, (legacy.viewportHeight - legacy.padding.top) * config.curveRatio);
    const graphBottomY = config.curveRatio === null ? legacy.graphBottomY : legacy.padding.top + height;
    const delta = graphBottomY - legacy.graphBottomY;
    const font = multiplier => legacy.bottomRowsResponsiveFontSize(multiplier) * config.textSize / 9;
    const rowLineHeight = font(0.95);
    const rows = { ...legacy.rows, customTextLayout: true, rowLineHeight };
    for (const key of ['rowsTopY', 'dateRowY', 'cycleDayRowY', 'symbolRowYBase', 'relationsRowY']) {
      if (rows[key] != null) rows[key] += delta;
    }
    const originalTop = legacy.rows.mucusSensationRowY - legacy.rows.rowBlockHeight / 2;
    const minHeight = rowLineHeight * 3;
    const total = Math.max(minHeight * 3, legacy.rows.rowBlockHeight * 3,
      config.curveRatio === null ? 0 : legacy.viewportHeight - originalTop - delta);
    const sum = Object.values(config.rowWeights).reduce((a, b) => a + b, 0);
    let cursor = originalTop + delta;
    rows.blocks = {};
    for (const [key, center] of [['sensation', 'mucusSensationRowY'], ['appearance', 'mucusAppearanceRowY'], ['observations', 'observationsRowY']]) {
      const blockHeight = minHeight + (total - minHeight * 3) * config.rowWeights[key] / sum;
      rows.blocks[key] = { top: cursor, height: blockHeight, center: cursor + blockHeight / 2, bottom: cursor + blockHeight };
      rows[center] = rows.blocks[key].center;
      cursor += blockHeight;
    }
    const growth = cursor - (legacy.rows.observationsRowY + legacy.rows.rowBlockHeight / 2 + delta);
    if (rows.relationsRowY != null) rows.relationsRowY += growth;
    const chartContentHeight = legacy.chartContentHeight + delta + growth;
    const scrollableContentHeight = chartContentHeight + legacy.extraScrollableHeight;
    return { ...legacy, ...columns, rows, displayConfig: config, graphBottomY, chartAreaHeight: height,
      effectiveChartAreaHeight: config.curveRatio === null ? legacy.effectiveChartAreaHeight : height,
      getY: config.curveRatio === null ? legacy.getY : temp => temp == null || tempMax === tempMin ? graphBottomY : graphBottomY - (temp - tempMin) / (tempMax - tempMin) * height,
      chartHeight: chartContentHeight, chartContentHeight, scrollableContentHeight,
      padding: { ...legacy.padding, bottom: legacy.padding.bottom + growth },
      rowsZoneHeight: legacy.rowsZoneHeight + growth, rowsZoneHeightBase: legacy.rowsZoneHeightBase + growth,
      bottomRowsResponsiveFontSize: font,
      dimensions: { ...legacy.dimensions, chartWidth: columns.chartWidth ?? legacy.chartWidth, chartHeight: chartContentHeight, contentHeight: chartContentHeight, scrollableContentHeight } };
  }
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
  // Compute each shared boundary with the same expression (no round-off seams).
  const dayBounds = dayXs.map((x, index) => {
    const left = padding.left + index * dayWidth, right = padding.left + (index + 1) * dayWidth;
    return { index, x, left, right, width: right - left };
  });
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
