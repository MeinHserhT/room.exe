import type { Currency, DisplayUnit, Locale } from './geometry/types';

export const CM_PER_INCH = 2.54;
export const INCHES_PER_FOOT = 12;
export const SQ_CM_PER_SQ_M = 10_000;
export const SQ_CM_PER_SQ_FT = 929.0304;

const MAX_PARSED_CM = 100_000;

export function roundHalf(value: number): number {
  const rounded = Math.round(value * 2) / 2;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function formatTrimmedDecimal(value: number, maxDecimals: number): string {
  const fixed = value.toFixed(maxDecimals);
  return fixed.replace(/\.?0+$/, '');
}

function formatIntegerWithSeparator(absInt: number, separator: string): string {
  return String(absInt).replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

export interface FormatLengthOptions {
  /** Use larger architectural units (m for >= 100 cm, ft' in" for >= 12 in). */
  preferLargeUnit?: boolean;
}

export function formatLength(
  cm: number,
  unit: DisplayUnit,
  options?: FormatLengthOptions,
): string {
  if (!Number.isFinite(cm)) {
    return unit === 'metric' ? '0 cm' : '0"';
  }

  const preferLarge = options?.preferLargeUnit ?? false;

  if (unit === 'metric') {
    const roundedCm = roundHalf(cm);
    if (preferLarge && Math.abs(roundedCm) >= 100) {
      const meters = roundedCm / 100;
      return `${formatTrimmedDecimal(meters, 2)} m`;
    }
    return `${formatTrimmedDecimal(roundedCm, 1)} cm`;
  }

  const totalInches = Math.round(cm / CM_PER_INCH);
  const normalizedInches = Object.is(totalInches, -0) ? 0 : totalInches;

  if (preferLarge && Math.abs(normalizedInches) >= INCHES_PER_FOOT) {
    const sign = normalizedInches < 0 ? '-' : '';
    const absInches = Math.abs(normalizedInches);
    const feet = Math.floor(absInches / INCHES_PER_FOOT);
    const remInches = absInches % INCHES_PER_FOOT;
    if (remInches === 0) {
      return `${sign}${feet}'`;
    }
    return `${sign}${feet}' ${remInches}"`;
  }

  return `${normalizedInches}"`;
}

export function formatWallLength(cm: number, unit: DisplayUnit): string {
  return formatLength(cm, unit, { preferLargeUnit: true });
}

export function formatDimensions(
  widthCm: number,
  depthCm: number,
  unit: DisplayUnit,
): string {
  if (unit === 'metric') {
    const w = formatTrimmedDecimal(roundHalf(Number.isFinite(widthCm) ? widthCm : 0), 1);
    const d = formatTrimmedDecimal(roundHalf(Number.isFinite(depthCm) ? depthCm : 0), 1);
    return `${w} × ${d} cm`;
  }
  return `${formatLength(widthCm, 'imperial')} × ${formatLength(depthCm, 'imperial')}`;
}

export function cmToDisplayValue(cm: number, unit: DisplayUnit): number {
  if (!Number.isFinite(cm)) return 0;
  if (unit === 'metric') {
    return roundHalf(cm);
  }
  const inches = Math.round((cm / CM_PER_INCH) * 10) / 10;
  return Object.is(inches, -0) ? 0 : inches;
}

export function displayValueToCm(value: number, unit: DisplayUnit): number {
  if (!Number.isFinite(value)) return 0;
  if (unit === 'metric') {
    return roundHalf(value);
  }
  return roundHalf(value * CM_PER_INCH);
}

export function formatArea(areaCm2: number, unit: DisplayUnit): string {
  if (!Number.isFinite(areaCm2) || areaCm2 <= 0) {
    return unit === 'metric' ? '0 m²' : '0 sq ft';
  }

  if (unit === 'metric') {
    const sqm = areaCm2 / SQ_CM_PER_SQ_M;
    return `${formatTrimmedDecimal(sqm, 2)} m²`;
  }

  const sqft = areaCm2 / SQ_CM_PER_SQ_FT;
  return `${formatTrimmedDecimal(sqft, 1)} sq ft`;
}

function parsePositiveFloat(token: string): number | null {
  const normalized = token.replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

/**
 * Parses a user-entered length string into centimeters (rounded to 0.5 cm).
 * Supports explicit suffixes (`m`, `cm`, `mm`, `'`, `"`, `ft`, `in`) as well as
 * bare numbers interpreted in the active display unit (`cm` or `in`).
 * Returns `null` for empty, negative, non-finite, or malformed input.
 */
export function parseLengthInput(raw: string, unit: DisplayUnit): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject explicit negative sign or non-numeric literals like NaN/Infinity early
  if (trimmed.startsWith('-')) return null;

  // Feet + optional inches: e.g. 11' 6", 11'6, 11 ft 6 in, 11'
  const feetInchesMatch = trimmed.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:'|ft)\s*(?:(\d+(?:[.,]\d+)?)\s*(?:"|in)?)?$/i,
  );
  if (feetInchesMatch) {
    const feetToken = feetInchesMatch[1];
    const inchesToken = feetInchesMatch[2];
    if (!feetToken) return null;
    const feet = parsePositiveFloat(feetToken);
    if (feet === null) return null;
    const inches = inchesToken ? parsePositiveFloat(inchesToken) : 0;
    if (inches === null) return null;
    const cm = roundHalf((feet * INCHES_PER_FOOT + inches) * CM_PER_INCH);
    return cm <= MAX_PARSED_CM ? cm : null;
  }

  // Explicit single-unit suffix: cm, m, mm, ", in
  const suffixedMatch = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(cm|mm|m|in|")$/i);
  if (suffixedMatch) {
    const numToken = suffixedMatch[1];
    const suffix = suffixedMatch[2]?.toLowerCase();
    if (!numToken || !suffix) return null;
    const value = parsePositiveFloat(numToken);
    if (value === null) return null;

    let cm: number;
    switch (suffix) {
      case 'cm':
        cm = value;
        break;
      case 'm':
        cm = value * 100;
        break;
      case 'mm':
        cm = value / 10;
        break;
      case 'in':
      case '"':
        cm = value * CM_PER_INCH;
        break;
      default:
        return null;
    }

    const rounded = roundHalf(cm);
    return Number.isFinite(rounded) && rounded >= 0 && rounded <= MAX_PARSED_CM
      ? rounded
      : null;
  }

  // Bare number interpreted according to active unit (cm for metric, inches for imperial)
  const bareValue = parsePositiveFloat(trimmed);
  if (bareValue === null) return null;

  const cm = unit === 'metric' ? bareValue : bareValue * CM_PER_INCH;
  const rounded = roundHalf(cm);
  return Number.isFinite(rounded) && rounded >= 0 && rounded <= MAX_PARSED_CM
    ? rounded
    : null;
}

/**
 * Parses a draft length input using `parseLengthInput`, falling back to
 * converting a plain decimal number from the active display unit.
 */
export function parseLengthOrFallbackCm(
  raw: string,
  unit: DisplayUnit,
): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseLengthInput(trimmed, unit);
  if (parsed !== null) return parsed;
  const fallbackNum = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(fallbackNum)) return null;
  return displayValueToCm(fallbackNum, unit);
}

/**
 * Formats a price strictly in the selected currency without any exchange rate conversion.
 * VND: `3.500.000 ₫`
 * USD: `$3,500` (or `$49.99` when cents are non-zero)
 */
export function formatPrice(
  amount: number,
  currency: Currency,
  _locale: Locale,
): string {
  void _locale;

  if (!Number.isFinite(amount)) {
    return currency === 'VND' ? '0 ₫' : '$0';
  }

  if (currency === 'VND') {
    const rounded = Math.round(amount);
    const normalized = Object.is(rounded, -0) ? 0 : rounded;
    const sign = normalized < 0 ? '-' : '';
    const formatted = formatIntegerWithSeparator(Math.abs(normalized), '.');
    return `${sign}${formatted} ₫`;
  }

  const roundedCents = Math.round(amount * 100) / 100;
  const normalized = Object.is(roundedCents, -0) ? 0 : roundedCents;
  const sign = normalized < 0 ? '-' : '';
  const absVal = Math.abs(normalized);
  const whole = Math.floor(absVal);
  const cents = Math.round((absVal - whole) * 100);
  const wholeFormatted = formatIntegerWithSeparator(whole, ',');

  if (cents === 0) {
    return `${sign}$${wholeFormatted}`;
  }
  return `${sign}$${wholeFormatted}.${String(cents).padStart(2, '0')}`;
}
