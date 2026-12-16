import { describe, expect, it } from 'vitest';
import { messages } from './locales/en';
import { TOUR_STEPS, tourStep } from './tour';

describe('TOUR_STEPS', () => {
  it('has a title and a text for every step, each used once', () => {
    const keys = TOUR_STEPS.flatMap((step) => [step.title, step.text]);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(TOUR_STEPS.map((step) => step.id)).size).toBe(TOUR_STEPS.length);
    for (const key of keys) expect(messages[key].trim()).not.toBe('');
  });

  it('names a shortcut exactly where the text has room for one', () => {
    for (const step of TOUR_STEPS) {
      expect(messages[step.text].includes('{shortcut}'), step.id).toBe(step.shortcut !== undefined);
    }
  });
});

describe('tourStep', () => {
  it('moves forward and back', () => {
    expect(tourStep(0, 1)).toBe(1);
    expect(tourStep(3, -1)).toBe(2);
    expect(tourStep(1, 2, 6)).toBe(3);
  });

  it('stops at the ends', () => {
    expect(tourStep(0, -1)).toBe(0);
    expect(tourStep(TOUR_STEPS.length - 1, 1)).toBe(TOUR_STEPS.length - 1);
    expect(tourStep(2, 5, 3)).toBe(2);
  });
});
