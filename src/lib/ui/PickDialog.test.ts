// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import PickDialog from './PickDialog.svelte';

const options = [
  { value: '/w', label: 'w' },
  { value: '/w/notes', label: 'notes' }
];

function open(list = options) {
  const onsubmit = vi.fn();
  const onclose = vi.fn();
  render(PickDialog, {
    title: 'Move',
    label: 'Folder',
    options: list,
    action: 'Move it',
    onsubmit,
    onclose
  });
  return { onsubmit, onclose };
}

describe('PickDialog', () => {
  it('starts on the first choice, with the list focused', () => {
    open();
    const list = screen.getByRole('combobox', { name: 'Folder' });
    expect(list).toHaveFocus();
    expect(list).toHaveValue('/w');
  });

  it('hands over the chosen value and closes', async () => {
    const { onsubmit, onclose } = open();
    await fireEvent.change(screen.getByRole('combobox'), { target: { value: '/w/notes' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Move it' }));
    expect(onsubmit).toHaveBeenCalledWith('/w/notes');
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('closes with Escape or a click outside, and not with a click inside', async () => {
    const { onsubmit, onclose } = open();
    await fireEvent.click(screen.getByRole('dialog', { name: 'Move' }));
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await fireEvent.click(screen.getByRole('dialog').parentElement!);
    expect(onclose).toHaveBeenCalledTimes(2);
    expect(onsubmit).not.toHaveBeenCalled();
  });

  it('has nothing to do without choices', async () => {
    const { onsubmit } = open([]);
    expect(screen.getByRole('button', { name: 'Move it' })).toBeDisabled();
    await fireEvent.submit(screen.getByRole('combobox').closest('form')!);
    expect(onsubmit).not.toHaveBeenCalled();
  });
});
