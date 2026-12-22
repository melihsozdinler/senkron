// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import { formatMoment } from '$lib/core/moment';
import HistoryDialog from './HistoryDialog.svelte';

const versions = [
  { id: new Date(2026, 11, 14, 22, 41).getTime(), size: 2400 },
  { id: new Date(2026, 11, 13, 9, 5).getTime(), size: 12 }
];

function open(list: typeof versions | null = versions) {
  const onpick = vi.fn();
  const onclose = vi.fn();
  const onclear = vi.fn();
  render(HistoryDialog, { versions: list, onpick, onclear, onclose });
  return { onpick, onclear, onclose };
}

describe('HistoryDialog', () => {
  it('lists the versions with their time and size', () => {
    open();
    const dialog = screen.getByRole('dialog', { name: 'Version history' });
    expect(dialog).toHaveFocus();
    expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
      `${formatMoment(versions[0].id, 'en')} 2.4 kB`,
      `${formatMoment(versions[1].id, 'en')} 12 bytes`,
      'Delete all versions'
    ]);
    expect(dialog).toHaveTextContent('outside the folder of the document');
  });

  it('hands over the version pressed and closes', async () => {
    const { onpick, onclose } = open();
    await fireEvent.click(screen.getAllByRole('button')[1]);
    expect(onpick).toHaveBeenCalledWith(versions[1]);
    expect(onclose).toHaveBeenCalledOnce();
  });

  it('asks for all versions to be deleted, and stays open', async () => {
    const { onclear, onpick, onclose } = open();
    await fireEvent.click(screen.getByRole('button', { name: 'Delete all versions' }));
    expect(onclear).toHaveBeenCalledOnce();
    expect(onpick).not.toHaveBeenCalled();
    expect(onclose).not.toHaveBeenCalled();
  });

  it('says so when there are none, or while they are being read', () => {
    open([]);
    expect(screen.getByText(/No earlier versions yet/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('waits quietly while the versions are read', () => {
    open(null);
    expect(screen.queryByText(/No earlier versions yet/)).toBeNull();
    expect(screen.getByText('…')).toHaveAttribute('aria-busy', 'true');
  });

  it('closes with Escape or a click outside, and not with a click inside', async () => {
    const { onclose } = open();
    const dialog = screen.getByRole('dialog');
    await fireEvent.click(dialog);
    await fireEvent.keyDown(dialog, { key: 'a' });
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.keyDown(dialog, { key: 'Escape' });
    await fireEvent.click(dialog.parentElement!);
    expect(onclose).toHaveBeenCalledTimes(2);
  });
});
