import { describe, expect, it } from 'vitest';
import { clampZoom, formatZoom, zoomChoices, zoomIn, zoomOut, ZOOM_LEVELS } from './zoom';

describe('zoomIn and zoomOut', () => {
  it('move one step at a time', () => {
    expect(zoomIn(1)).toBe(1.1);
    expect(zoomIn(1.1)).toBe(1.25);
    expect(zoomOut(1)).toBe(0.9);
    expect(zoomOut(0.9)).toBe(0.8);
  });

  it('stop at the ends', () => {
    expect(zoomIn(3)).toBe(3);
    expect(zoomOut(0.5)).toBe(0.5);
  });

  it('go to the nearest step from a scale between two', () => {
    expect(zoomIn(1.2)).toBe(1.25);
    expect(zoomOut(1.2)).toBe(1.1);
    expect(zoomIn(0.1)).toBe(0.5);
    expect(zoomOut(9)).toBe(3);
  });

  it('undo each other on every step', () => {
    for (const level of ZOOM_LEVELS.slice(0, -1)) expect(zoomOut(zoomIn(level))).toBe(level);
  });
});

describe('clampZoom', () => {
  it('keeps a scale within the limits, to whole percents', () => {
    expect(clampZoom(1.25)).toBe(1.25);
    expect(clampZoom(1.23456)).toBe(1.23);
    expect(clampZoom(0.1)).toBe(0.5);
    expect(clampZoom(40)).toBe(3);
  });

  it('falls back to the actual size for anything that is not a number', () => {
    for (const value of ['1.5', null, undefined, NaN, Infinity, {}])
      expect(clampZoom(value)).toBe(1);
  });
});

describe('formatZoom', () => {
  it('writes a percentage the way the language does', () => {
    expect(formatZoom(1.25, 'en')).toBe('125%');
    expect(formatZoom(0.67, 'en')).toBe('67%');
    expect(formatZoom(1.25, 'tr')).toBe('%125');
  });
});

describe('zoomChoices', () => {
  it('lists the steps, adding an unusual current scale in its place', () => {
    expect(zoomChoices(1)).toEqual([...ZOOM_LEVELS]);
    const choices = zoomChoices(1.33);
    expect(choices).toHaveLength(ZOOM_LEVELS.length + 1);
    expect(choices.indexOf(1.33)).toBe(choices.indexOf(1.25) + 1);
  });
});
