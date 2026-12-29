export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: readonly number[]): number {
  return sum(values) / values.length;
}

/** A share as a whole percentage: 0.284 is 28. */
export function percent(share: number): number {
  return Math.round(share * 100);
}
