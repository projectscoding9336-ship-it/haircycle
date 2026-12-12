// Pure geometry for the smooth progress ring. Kept out of the JSX so it can be
// unit-tested: an empty ring is fully offset, a full ring is zero offset.
export function ringOffset(value, max = 100, radius = 30) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const circumference = 2 * Math.PI * radius
  return { pct: Math.round(pct), circumference, offset: circumference * (1 - pct / 100) }
}
