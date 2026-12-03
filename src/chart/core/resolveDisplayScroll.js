// Only a confirmed display change may center the last consulted day. Ordinary
// editor/keyboard/resize paths continue using AND-05C's fractional scroll anchor.
export function resolveDisplayScroll({ previous, displayKey, consultedIndex, getX, viewportWidth, fallbackLeft }) {
  if (!previous || previous.displayKey === displayKey || !Number.isInteger(consultedIndex)) return fallbackLeft;
  const oldX = previous.startX + consultedIndex * previous.dayWidth;
  const wasVisible = oldX >= previous.scrollLeft && oldX <= previous.scrollLeft + previous.viewportWidth;
  return wasVisible ? Math.max(0, getX(consultedIndex) - viewportWidth / 2) : fallbackLeft;
}
