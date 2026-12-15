import { describe, expect, it } from 'vitest';
import { formatMoment } from './moment';

describe('formatMoment', () => {
  const time = new Date(2026, 11, 14, 22, 41).getTime();

  it('writes a date and time in the language asked for', () => {
    expect(formatMoment(time, 'en')).toMatch(/Dec 14, 2026.*10:41/);
    expect(formatMoment(time, 'tr')).toMatch(/14 Ara 2026.*22:41/);
  });

  it('falls back to English for a language it does not know', () => {
    expect(formatMoment(time, 'not a language')).toBe(formatMoment(time, 'en'));
  });
});
