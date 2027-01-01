// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { Place } from '$lib/core/media';
import Viewer from './Viewer.svelte';

const place: Place = { index: 2, count: 3, previous: '/w/a.png', next: '/w/c.mp4' };

function setup(path: string, extra: Record<string, unknown> = {}) {
  const props = {
    path,
    url: `asset://localhost${path}`,
    place: null as Place | null,
    readText: vi.fn(async () => 'first line\nsecond line'),
    onopen: vi.fn(),
    onreveal: vi.fn(),
    onclose: vi.fn(),
    ...extra
  };
  return { props, ...render(Viewer, props) };
}

describe('Viewer', () => {
  it('draws a picture, and shows it at its actual size when asked to', async () => {
    const { container } = setup('/w/pics/cat.png');
    const picture = screen.getByRole('img', { name: 'cat.png' });
    expect(picture).toHaveAttribute('src', 'asset://localhost/w/pics/cat.png');
    expect(screen.getByRole('heading', { name: 'cat.png' })).toHaveAttribute(
      'title',
      '/w/pics/cat.png'
    );
    const actual = screen.getByRole('button', { name: 'Actual size' });
    expect(actual).toHaveAttribute('aria-pressed', 'false');
    await fireEvent.click(actual);
    expect(actual).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('.stage')).toHaveClass('actual');
    // A click on the picture itself does the same.
    await fireEvent.click(picture);
    expect(actual).toHaveAttribute('aria-pressed', 'false');
    await fireEvent.click(picture);
    expect(actual).toHaveAttribute('aria-pressed', 'true');
  });

  it('plays video and sound with the controls of the system', () => {
    const video = setup('/w/clip.mp4');
    const player = video.container.querySelector('video');
    expect(player).toHaveAttribute('src', 'asset://localhost/w/clip.mp4');
    expect(player).toHaveAttribute('controls');
    expect(screen.queryByRole('button', { name: 'Actual size' })).not.toBeInTheDocument();
    video.unmount();

    const sound = setup('/w/song.mp3');
    expect(sound.container.querySelector('audio')).toHaveAttribute(
      'src',
      'asset://localhost/w/song.mp3'
    );
  });

  it('shows the text of a text file, and says when only its beginning is shown', async () => {
    const { props } = setup('/w/data.csv');
    expect(await screen.findByText(/first line/)).toBeInTheDocument();
    expect(props.readText).toHaveBeenCalledWith('/w/data.csv');
    expect(screen.queryByText('Only the beginning of this file is shown.')).not.toBeInTheDocument();
  });

  it('cuts a very long text', async () => {
    setup('/w/long.log', { readText: async () => 'x'.repeat(200_001) });
    expect(
      await screen.findByText('Only the beginning of this file is shown.')
    ).toBeInTheDocument();
  });

  it('says so when a file cannot be read or drawn', async () => {
    const text = setup('/w/data.csv', {
      readText: async () => {
        throw new Error('not text');
      }
    });
    expect(await screen.findByText('This file could not be shown.')).toBeInTheDocument();
    text.unmount();

    setup('/w/broken.png');
    await fireEvent.error(screen.getByRole('img', { name: 'broken.png' }));
    expect(screen.getByText('This file could not be shown.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Actual size' })).not.toBeInTheDocument();
  });

  it('has no preview for other files, which can still be shown in their folder', async () => {
    const { props } = setup('/w/report.pdf');
    expect(screen.getByText('There is no preview for this kind of file.')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Show in folder' }));
    expect(props.onreveal).toHaveBeenCalledOnce();
  });

  it('steps to the files before and after, by button and by arrow key', async () => {
    const { props } = setup('/w/b.png', { place });
    expect(screen.getByTestId('viewer-place')).toHaveTextContent('2 / 3');
    await fireEvent.click(screen.getByRole('button', { name: 'Next file' }));
    expect(props.onopen).toHaveBeenLastCalledWith('/w/c.mp4');
    await fireEvent.click(screen.getByRole('button', { name: 'Previous file' }));
    expect(props.onopen).toHaveBeenLastCalledWith('/w/a.png');
    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onopen).toHaveBeenLastCalledWith('/w/c.mp4');
    await fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(props.onopen).toHaveBeenLastCalledWith('/w/a.png');
    expect(props.onopen).toHaveBeenCalledTimes(4);
  });

  it('stops at the first and the last file', async () => {
    const { props } = setup('/w/a.png', {
      place: { index: 1, count: 1, previous: null, next: null }
    });
    expect(screen.getByRole('button', { name: 'Previous file' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next file' })).toBeDisabled();
    await fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(props.onopen).not.toHaveBeenCalled();
  });

  it('has no stepping for a file that is not in the list', () => {
    setup('/w/a.png');
    expect(screen.queryByRole('button', { name: 'Next file' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('viewer-place')).not.toBeInTheDocument();
  });

  it('closes by button and by Escape', async () => {
    const { props } = setup('/w/a.png');
    await fireEvent.click(screen.getByRole('button', { name: 'Close viewer' }));
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onclose).toHaveBeenCalledTimes(2);
  });

  it('leaves keys alone that are meant for a field, a player or a shortcut', async () => {
    const { props, container } = setup('/w/clip.mp4', { place });
    await fireEvent.keyDown(container.querySelector('video')!, { key: 'ArrowRight' });
    await fireEvent.keyDown(window, { key: 'ArrowRight', metaKey: true });
    await fireEvent.keyDown(window, { key: 'a' });
    const field = document.body.appendChild(document.createElement('input'));
    await fireEvent.keyDown(field, { key: 'Escape' });
    field.remove();
    expect(props.onopen).not.toHaveBeenCalled();
    expect(props.onclose).not.toHaveBeenCalled();
  });

  it('shows another file when its path changes', async () => {
    const { rerender, props } = setup('/w/data.csv');
    expect(await screen.findByText(/first line/)).toBeInTheDocument();
    await rerender({ ...props, path: '/w/cat.png', url: 'asset://localhost/w/cat.png' });
    await waitFor(() => expect(screen.getByRole('img', { name: 'cat.png' })).toBeInTheDocument());
    expect(screen.queryByText(/first line/)).not.toBeInTheDocument();
  });
});
