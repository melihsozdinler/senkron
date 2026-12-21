// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Tooltips from './Tooltips.svelte';

let button: HTMLButtonElement;
let plain: HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers();
  button = document.createElement('button');
  button.title = 'Save (⌘S)';
  button.innerHTML = '<svg></svg>';
  plain = document.createElement('button');
  document.body.append(button, plain);
  render(Tooltips);
});

afterEach(() => {
  vi.useRealTimers();
  button.remove();
  plain.remove();
});

const tip = () => screen.queryByRole('tooltip');
const rest = () => vi.advanceTimersByTimeAsync(500);

describe('Tooltips', () => {
  it('shows after the pointer rests, with the shortcut set apart', async () => {
    await fireEvent.mouseOver(button.firstElementChild!);
    expect(tip()).toBeNull();
    await rest();
    expect(tip()).toHaveTextContent('Save');
    expect(tip()!.querySelector('kbd')).toHaveTextContent('⌘S');
    // The system's tooltip would show a second one.
    expect(button).not.toHaveAttribute('title');
  });

  it('stays while the pointer moves within, and goes when it leaves', async () => {
    await fireEvent.mouseOver(button);
    await rest();
    await fireEvent.mouseOver(button.firstElementChild!);
    expect(tip()).not.toBeNull();
    await fireEvent.mouseOver(plain);
    expect(tip()).toBeNull();
    expect(button).toHaveAttribute('title', 'Save (⌘S)');
  });

  it('does not show when the pointer moves on before the delay', async () => {
    await fireEvent.mouseOver(button);
    await fireEvent.mouseOver(plain);
    await rest();
    expect(tip()).toBeNull();
    expect(button).toHaveAttribute('title', 'Save (⌘S)');
  });

  it('shows at once for the keyboard, and not for a click', async () => {
    const matches = vi.spyOn(button, 'matches').mockReturnValue(true);
    await fireEvent.focusIn(button);
    await vi.advanceTimersByTimeAsync(0);
    expect(tip()).toHaveTextContent('Save');
    await fireEvent.focusOut(button);
    expect(tip()).toBeNull();

    matches.mockReturnValue(false);
    await fireEvent.focusIn(button);
    await vi.advanceTimersByTimeAsync(0);
    expect(tip()).toBeNull();
    await fireEvent.focusIn(plain);
    await fireEvent.focusIn(document.body);
    expect(tip()).toBeNull();
  });

  it.each([
    ['a press', () => fireEvent.pointerDown(button)],
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['scrolling', () => fireEvent.wheel(window)],
    ['the window losing focus', () => fireEvent.blur(window)],
    ['the pointer leaving the window', () => fireEvent.mouseLeave(document)]
  ])('goes away on %s', async (_name, act) => {
    await fireEvent.mouseOver(button);
    await rest();
    expect(tip()).not.toBeNull();
    await act();
    expect(tip()).toBeNull();
    expect(button).toHaveAttribute('title', 'Save (⌘S)');
  });

  it('keeps other keys from closing it, and a title set meanwhile', async () => {
    await fireEvent.mouseOver(button);
    await rest();
    await fireEvent.keyDown(window, { key: 'a' });
    expect(tip()).not.toBeNull();
    button.title = 'Saved';
    await fireEvent.mouseOver(plain);
    expect(button).toHaveAttribute('title', 'Saved');
  });

  it('ignores an empty title and what has left the page', async () => {
    button.title = ' ';
    await fireEvent.mouseOver(button);
    await rest();
    expect(tip()).toBeNull();

    button.title = 'Save';
    await fireEvent.mouseOver(button);
    button.remove();
    await rest();
    expect(tip()).toBeNull();
    await fireEvent.mouseOver(document.body);
  });

  it('is placed under what it describes', async () => {
    button.getBoundingClientRect = () => ({ left: 200, top: 20, width: 40, height: 30 }) as DOMRect;
    await fireEvent.mouseOver(button);
    await rest();
    expect(tip()!.style.top).toBe('56px');
  });
});
