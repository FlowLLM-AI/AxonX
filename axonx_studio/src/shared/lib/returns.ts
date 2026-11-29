/** Missing returns make later cumulative values unknown within the selected range. */
export function cumulativeReturns(
  values: unknown[],
  compound = true,
): (number | null)[] {
  let total: number | null = compound ? 1 : 0;
  return values.map((value) => {
    total =
      total !== null && typeof value === "number" && Number.isFinite(value)
        ? compound
          ? total * (1 + value)
          : total + value
        : null;
    return total === null ? null : compound ? total - 1 : total;
  });
}
