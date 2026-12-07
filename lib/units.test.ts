import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cmToDisplayValue,
  displayValueToCm,
  formatArea,
  formatDimensions,
  formatLength,
  formatPrice,
  formatWallLength,
  parseLengthInput,
} from './units';

describe('formatLength & formatWallLength', () => {
  it('formats metric furniture lengths in cm with clean half-cm decimals', () => {
    assert.equal(formatLength(140, 'metric'), '140 cm');
    assert.equal(formatLength(140.5, 'metric'), '140.5 cm');
    assert.equal(formatLength(0, 'metric'), '0 cm');
  });

  it('formats metric wall lengths in meters when >= 100 cm and cm otherwise', () => {
    assert.equal(formatWallLength(350, 'metric'), '3.5 m');
    assert.equal(formatWallLength(400, 'metric'), '4 m');
    assert.equal(formatWallLength(355, 'metric'), '3.55 m');
    assert.equal(formatWallLength(85, 'metric'), '85 cm');
  });

  it('formats imperial furniture lengths in inches', () => {
    assert.equal(formatLength(140, 'imperial'), '55"');
    assert.equal(formatLength(60, 'imperial'), '24"');
    assert.equal(formatLength(0, 'imperial'), '0"');
  });

  it('formats imperial wall lengths in feet and inches', () => {
    assert.equal(formatWallLength(350, 'imperial'), `11' 6"`);
    assert.equal(formatWallLength(365.76, 'imperial'), `12'`);
    assert.equal(formatWallLength(20, 'imperial'), '8"');
  });

  it('handles non-finite values safely without throwing', () => {
    assert.equal(formatLength(Number.NaN, 'metric'), '0 cm');
    assert.equal(formatLength(Number.POSITIVE_INFINITY, 'imperial'), '0"');
  });

  it('formats combined width x depth dimensions for both units', () => {
    assert.equal(formatDimensions(160, 200, 'metric'), '160 × 200 cm');
    assert.equal(formatDimensions(160, 200, 'imperial'), '63" × 79"');
  });
});

describe('formatArea', () => {
  it('formats metric area in square meters', () => {
    assert.equal(formatArea(350 * 450, 'metric'), '15.75 m²');
    assert.equal(formatArea(400 * 300, 'metric'), '12 m²');
    assert.equal(formatArea(0, 'metric'), '0 m²');
  });

  it('formats imperial area in square feet', () => {
    assert.equal(formatArea(350 * 450, 'imperial'), '169.5 sq ft');
    assert.equal(formatArea(-100, 'imperial'), '0 sq ft');
  });
});

describe('parseLengthInput', () => {
  it('parses bare numbers using active unit and rounds to 0.5 cm', () => {
    assert.equal(parseLengthInput('140', 'metric'), 140);
    assert.equal(parseLengthInput('140.4', 'metric'), 140.5);
    assert.equal(parseLengthInput('140,5', 'metric'), 140.5);
    assert.equal(parseLengthInput('55', 'imperial'), 139.5);
    assert.equal(parseLengthInput('0', 'metric'), 0);
  });

  it('parses explicit metric suffixes regardless of active unit', () => {
    assert.equal(parseLengthInput('3.5 m', 'metric'), 350);
    assert.equal(parseLengthInput('3,5m', 'imperial'), 350);
    assert.equal(parseLengthInput('140cm', 'imperial'), 140);
    assert.equal(parseLengthInput('850 mm', 'metric'), 85);
  });

  it('parses explicit imperial feet and inches formats', () => {
    assert.equal(parseLengthInput(`11' 6"`, 'metric'), 350.5);
    assert.equal(parseLengthInput(`10 ft`, 'imperial'), 305);
    assert.equal(parseLengthInput(`55"`, 'metric'), 139.5);
    assert.equal(parseLengthInput(`24 in`, 'metric'), 61);
  });

  it('rejects negative, empty, non-finite, oversized, and malformed inputs', () => {
    assert.equal(parseLengthInput('', 'metric'), null);
    assert.equal(parseLengthInput('   ', 'metric'), null);
    assert.equal(parseLengthInput('-50', 'metric'), null);
    assert.equal(parseLengthInput('NaN', 'metric'), null);
    assert.equal(parseLengthInput('Infinity', 'metric'), null);
    assert.equal(parseLengthInput('120px', 'metric'), null);
    assert.equal(parseLengthInput('abc', 'imperial'), null);
    assert.equal(parseLengthInput('999999', 'metric'), null);
  });
});

describe('cmToDisplayValue & displayValueToCm', () => {
  it('converts cleanly between cm and display input values', () => {
    assert.equal(cmToDisplayValue(140, 'metric'), 140);
    assert.equal(cmToDisplayValue(140, 'imperial'), 55.1);
    assert.equal(displayValueToCm(55, 'imperial'), 139.5);
    assert.equal(displayValueToCm(140.3, 'metric'), 140.5);
  });
});

describe('formatPrice', () => {
  it('formats VND with dot separators and dong symbol without exchange conversion', () => {
    assert.equal(formatPrice(3500000, 'VND', 'vi'), '3.500.000 ₫');
    assert.equal(formatPrice(3500000, 'VND', 'en'), '3.500.000 ₫');
    assert.equal(formatPrice(0, 'VND', 'vi'), '0 ₫');
  });

  it('formats USD with comma separators and dollar prefix without exchange conversion', () => {
    assert.equal(formatPrice(3500, 'USD', 'en'), '$3,500');
    assert.equal(formatPrice(3500, 'USD', 'vi'), '$3,500');
    assert.equal(formatPrice(49.99, 'USD', 'en'), '$49.99');
    assert.equal(formatPrice(Number.NaN, 'USD', 'en'), '$0');
  });
});
