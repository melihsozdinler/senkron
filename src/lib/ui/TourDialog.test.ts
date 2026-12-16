// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TOUR_STEPS } from '$lib/core/tour';
import { i18n } from '$lib/state/i18n.svelte';
import TourDialog from './TourDialog.svelte';

function open(mac = false) {
  const onclose = vi.fn();
  render(TourDialog, { mac, onclose });
  return onclose;
}

const dialog = () => screen.getByRole('dialog');
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const press = (key: string) => fireEvent.keyDown(dialog(), { key });

afterEach(() => {
  i18n.language = 'en';
  document.documentElement.dir = '';
});

describe('TourDialog', () => {
  it('starts at the welcome with the way forward focused', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'A short tour of Senkron' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Welcome to Senkron' })).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Step 1 of 6');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('walks forward and back through every step', async () => {
    const onclose = open();
    const seen = [];
    for (let step = 0; step < TOUR_STEPS.length - 1; step++) {
      seen.push(screen.getByRole('heading').textContent);
      await click('Next');
    }
    seen.push(screen.getByRole('heading').textContent);
    expect(new Set(seen).size).toBe(TOUR_STEPS.length);
    expect(dialog()).toHaveTextContent('Step 6 of 6');
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();

    await click('Back');
    expect(dialog()).toHaveTextContent('Step 5 of 6');
    await click('Next');
    expect(onclose).not.toHaveBeenCalled();
    await click('Start writing');
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('names shortcuts the way the system writes them', async () => {
    open(true);
    await click('Next');
    expect(dialog()).toHaveTextContent('⌘E switches between');
  });

  it('writes Ctrl where there is no command key', async () => {
    open(false);
    await click('Next');
    await click('Next');
    expect(dialog()).toHaveTextContent('Ctrl+P opens any document');
  });

  it('can be skipped or dismissed at any step', async () => {
    const skipped = open();
    await click('Skip');
    expect(skipped).toHaveBeenCalledOnce();
  });

  it('closes on Escape', async () => {
    const onclose = open();
    await press('Escape');
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('moves with the arrow keys and ignores other keys', async () => {
    open();
    await press('ArrowRight');
    expect(dialog()).toHaveTextContent('Step 2 of 6');
    await press('ArrowLeft');
    await press('ArrowLeft');
    expect(dialog()).toHaveTextContent('Step 1 of 6');
    await press('a');
    expect(dialog()).toHaveTextContent('Step 1 of 6');
  });

  it('turns the arrows around where text runs right to left', async () => {
    document.documentElement.dir = 'rtl';
    open();
    await press('ArrowLeft');
    expect(dialog()).toHaveTextContent('Step 2 of 6');
    await press('ArrowRight');
    expect(dialog()).toHaveTextContent('Step 1 of 6');
  });

  it('takes the focus back when it leaves the tour, and lets it move within', async () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    open();
    outside.focus();
    await Promise.resolve();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();

    screen.getByRole('button', { name: 'Skip' }).focus();
    await Promise.resolve();
    expect(screen.getByRole('button', { name: 'Skip' })).toHaveFocus();
    outside.remove();
  });

  it('leaves the focus alone once it is closed', async () => {
    const { unmount } = render(TourDialog, { mac: false, onclose: vi.fn() });
    const next = screen.getByRole('button', { name: 'Next' });
    const focus = vi.spyOn(next, 'focus');
    next.blur();
    unmount();
    await Promise.resolve();
    expect(focus).not.toHaveBeenCalled();
  });

  it('speaks Turkish', async () => {
    i18n.language = 'tr';
    open(true);
    expect(screen.getByRole('heading', { name: "Senkron'a hoş geldiniz" })).toBeInTheDocument();
    expect(dialog()).toHaveTextContent('Adım 1 / 6');
    await click('İleri');
    expect(dialog()).toHaveTextContent('⌘E canlı önizleme ile Markdown kaynağı arasında');
    await click('Geç');
  });
});
