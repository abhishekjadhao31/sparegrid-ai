export function estimate(
  rate: number,
  usual: number,
  alternative: number,
  extra: number,
) {
  if (
    ![rate, usual, alternative, extra].every(
      (n) => Number.isFinite(n) && n >= 0 && n <= 1e12,
    )
  )
    return null;
  return {
    conventional: rate * usual,
    alternative: rate * alternative,
    saved: usual - alternative,
    net: rate * (usual - alternative) - extra,
  };
}
