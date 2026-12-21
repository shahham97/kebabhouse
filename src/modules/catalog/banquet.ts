export const MAX_BANQUET_GUESTS = 200;

export interface ScaledModifierLimitsInput {
  minSelect: number;
  maxSelect: number;
  required: boolean;
  scaleWithGuests: boolean;
  quantity: number;
  baseGroupSize: number;
}

export interface ScaledModifierLimits {
  multiplier: number;
  effectiveMin: number;
  effectiveMax: number;
}

/**
 * Sanitizes arbitrary user input for a banquet guest count.
 * Strips all non-digit characters, parses base-10 integer, and clamps to [minGuests, MAX_BANQUET_GUESTS].
 * Never accepts floats, negatives, strings, or SQL-injection payloads.
 */
export function sanitizeGuestCountInput(raw: string, minGuests: number): number {
  const safeMin = Math.max(
    1,
    Math.min(MAX_BANQUET_GUESTS, Math.floor(Number.isFinite(minGuests) ? minGuests : 1))
  );
  const digitsOnly = String(raw ?? '').replace(/\D+/g, '');
  if (!digitsOnly) return safeMin;
  const parsed = Number.parseInt(digitsOnly, 10);
  if (!Number.isFinite(parsed) || parsed < safeMin) return safeMin;
  if (parsed > MAX_BANQUET_GUESTS) return MAX_BANQUET_GUESTS;
  return parsed;
}

/**
 * Pure helper shared between Storefront Customizer and Server-Side Order Validation.
 * For per-person banquets where scaleWithGuests=true, choice quotas scale proportionally
 * with Math.max(1, Math.floor(quantity / baseGroupSize)).
 * Example: Banquet 1 (baseGroupSize=2, 1 Pide, 2 Dips):
 *   - 2 guests -> 1x -> 1 Pide, 2 Dips
 *   - 4 guests -> 2x -> 2 Pides, 4 Dips
 *   - 6 guests -> 3x -> 3 Pides, 6 Dips
 */
export function computeScaledModifierLimits(
  input: ScaledModifierLimitsInput
): ScaledModifierLimits {
  const safeBase = Math.max(1, Math.floor(input.baseGroupSize || 1));
  const safeQty = Math.max(1, Math.floor(input.quantity || 1));
  const multiplier = input.scaleWithGuests ? Math.max(1, Math.floor(safeQty / safeBase)) : 1;

  const baseMin = input.required ? Math.max(1, input.minSelect) : Math.max(0, input.minSelect);
  const baseMax = Math.max(baseMin, input.maxSelect);

  return {
    multiplier,
    effectiveMin: baseMin * multiplier,
    effectiveMax: baseMax * multiplier,
  };
}
