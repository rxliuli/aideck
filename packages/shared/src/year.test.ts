import { describe, expect, it } from 'vitest';
import { DEFAULT_YEAR } from './year.js';

describe('DEFAULT_YEAR', () => {
  it('defaults to 2026 for the AI DECK 2026 edition', () => {
    expect(DEFAULT_YEAR).toBe(2026);
  });
});
