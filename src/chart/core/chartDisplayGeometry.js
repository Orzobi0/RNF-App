// Presentation bounds only: phase intervals continue to come from the existing RNF model.
export function getDayRangeBounds(days, startIndex, endIndex, inclusiveEnd = true) {
  if (!days.length || !Number.isFinite(startIndex) || !Number.isFinite(endIndex)) return null;
  const start = Math.max(0, Math.min(days.length - 1, Math.floor(startIndex)));
  const end = inclusiveEnd
    ? Math.max(0, Math.min(days.length - 1, Math.floor(endIndex)))
    : Math.max(0, Math.min(days.length, Math.floor(endIndex)));
  const left = days[start].left;
  const right = inclusiveEnd ? days[end].right : end === days.length ? days.at(-1).right : days[end].left;
  return right > left ? { x: left, width: right - left } : null;
}

export function fitPhaseLabel(segment, shortLabel, availableWidth, measureText) {
  const width = Math.max(0, availableWidth - 16);
  // Never truncate an RNF label into a different meaning. Color and the accessible
  // explanation remain available even for a one-day segment too narrow for text.
  return [segment.displayLabel ?? segment.message ?? '', shortLabel]
    .find(label => label && measureText(label) <= width) || '';
}
