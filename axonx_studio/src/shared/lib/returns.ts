/** Start at the first observed return; later gaps leave cumulative values unknown. */
export function cumulativeReturns(
  values: unknown[],
  compound = true,
): (number | null)[] {
  let total: number | null = compound ? 1 : 0;
  let started = false;
  return values.map((value) => {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      if (started) total = null;
      return null;
    }
    started = true;
    total =
      total !== null ? (compound ? total * (1 + value) : total + value) : null;
    return total === null ? null : compound ? total - 1 : total;
  });
}
