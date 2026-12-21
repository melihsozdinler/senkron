import { describe, expect, it } from 'vitest';
import { placeTip, splitTip, TIP_GAP, TIP_MARGIN } from './tooltip';

describe('splitTip', () => {
  it('sets a shortcut at the end apart', () => {
    expect(splitTip('Save (⌘S)')).toEqual({ label: 'Save', keys: '⌘S' });
    expect(splitTip('Open a folder (Ctrl+Shift+O)')).toEqual({
      label: 'Open a folder',
      keys: 'Ctrl+Shift+O'
    });
    expect(splitTip('Toggle sidebar (⌘\\)')).toEqual({ label: 'Toggle sidebar', keys: '⌘\\' });
  });

  it('leaves other text whole, brackets included', () => {
    expect(splitTip(' Start page ')).toEqual({ label: 'Start page', keys: null });
    expect(splitTip('/w/Notes (copy)')).toEqual({ label: '/w/Notes (copy)', keys: null });
    expect(splitTip('')).toEqual({ label: '', keys: null });
  });
});

describe('placeTip', () => {
  const window = { width: 800, height: 600 };
  const size = { width: 100, height: 24 };

  it('centres the tooltip under its target', () => {
    const target = { left: 200, top: 10, width: 40, height: 30 };
    expect(placeTip(target, size, window)).toEqual({ left: 170, top: 40 + TIP_GAP });
  });

  it('stays within the sides of the window', () => {
    expect(placeTip({ left: 0, top: 10, width: 20, height: 20 }, size, window).left).toBe(
      TIP_MARGIN
    );
    expect(placeTip({ left: 790, top: 10, width: 10, height: 20 }, size, window).left).toBe(
      800 - 100 - TIP_MARGIN
    );
    expect(
      placeTip({ left: 0, top: 0, width: 10, height: 10 }, { width: 900, height: 24 }, window).left
    ).toBe(TIP_MARGIN);
  });

  it('goes above when there is no room below, unless there is none above either', () => {
    expect(placeTip({ left: 300, top: 570, width: 40, height: 24 }, size, window).top).toBe(
      570 - 24 - TIP_GAP
    );
    const cramped = { width: 800, height: 40 };
    expect(placeTip({ left: 300, top: 10, width: 40, height: 24 }, size, cramped).top).toBe(
      34 + TIP_GAP
    );
  });
});
