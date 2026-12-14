export interface TieredModifierGroupRule {
  freeSelectCount?: number | null;
  extraOptionPriceCents?: number | null;
}

/**
 * Computes the effective price delta (in AUD cents) for the Nth (0-based)
 * selected option within a single modifier group.
 *
 * - When `freeSelectCount > 0` and `extraOptionPriceCents > 0`:
 *   - First `freeSelectCount` selections keep their base `optionPriceDeltaCents` (e.g. $0.00 for sauces).
 *   - Every selection beyond `freeSelectCount` adds `extraOptionPriceCents` (e.g. +$0.50 per extra sauce).
 * - Otherwise returns `optionPriceDeltaCents` unchanged.
 */
export function computeEffectiveModifierPriceCents(
  group: TieredModifierGroupRule,
  optionPriceDeltaCents: number,
  selectionIndexInGroup: number
): number {
  const freeCount = Math.max(0, group.freeSelectCount ?? 0);
  const extraPrice = Math.max(0, group.extraOptionPriceCents ?? 0);
  const base = Math.max(0, optionPriceDeltaCents || 0);
  if (freeCount > 0 && extraPrice > 0 && selectionIndexInGroup >= freeCount) {
    return base + extraPrice;
  }
  return base;
}
