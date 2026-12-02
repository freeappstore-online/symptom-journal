/** Clamp a 0–10 severity for display sizing. */
export function clampSeverity(score: number | undefined, fallback = 5): number {
  if (score === undefined || !Number.isFinite(score)) return fallback;
  return Math.min(10, Math.max(0, score));
}

/**
 * Wider pain-area scale from severity.
 * Separate from the red-spot size: low scores stay compact, high scores expand clearly.
 */
export function areaSeverityScale(score: number | undefined): number {
  const t = clampSeverity(score) / 10;
  return 0.4 + t * 1.6; // 0.4 at 0 → 2.0 at 10
}

/** Red-spot / focal-point radius growth from severity (additive base + growth). */
export function spotSeverityRadius(
  score: number | undefined,
  base: number,
  growth: number,
): number {
  return base + (clampSeverity(score) / 10) * growth;
}

/** Soft halo radius when a report only has a focal point (no marked wider area). */
export function pointHaloRadius(
  score: number | undefined,
  base: number,
  growth: number,
): number {
  return base + (clampSeverity(score) / 10) * growth;
}
