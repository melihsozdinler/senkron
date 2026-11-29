// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { ImageFormat } from '$lib/core/image-edit';
import type { EditableImage } from '$lib/state/images';
import type { DecodedImage, ImageCodec } from './image-codec';
import ImageDialog from './ImageDialog.svelte';

const image = (name = 'photo.png'): EditableImage => ({
  target: `assets/${name}`,
  path: `/w/assets/${name}`,
  name,
  mimeType: 'image/png',
  bytes: new Uint8Array(3_100_000),
  url: 'blob:photo'
});

function fakeCodec(formats: ImageFormat[] = ['png', 'jpeg', 'webp']) {
  const close = vi.fn();
  const decoded: DecodedImage = { source: {} as CanvasImageSource, width: 200, height: 100, close };
  const codec = {
    formats: vi.fn(async () => formats),
    decode: vi.fn(async () => decoded),
    // One byte per pixel, so the size line can be checked.
    encode: vi.fn<ImageCodec['encode']>(
      async (_image, _crop, size) => new Uint8Array(size.width * size.height)
    )
  };
  return { codec, close, decoded };
}

async function open(options: { name?: string; formats?: ImageFormat[] } = {}) {
  const fake = fakeCodec(options.formats);
  const onsave = vi.fn();
  const onclose = vi.fn();
  const view = render(ImageDialog, {
    image: image(options.name),
    codec: fake.codec,
    estimateDelay: 0,
    onsave,
    onclose
  });
  await screen.findByTestId('crop-frame');
  const group = (name: string) => within(screen.getByRole('group', { name }));
  return { ...fake, ...view, onsave, onclose, crop: group('Crop'), size: group('Size') };
}

const value = (element: HTMLElement) => (element as HTMLInputElement).value;

describe('ImageDialog', () => {
  it('shows the image with its size and the size a copy would have', async () => {
    const { crop, size } = await open();
    expect(screen.getByRole('dialog', { name: 'Edit image' })).toHaveFocus();
    expect(screen.getByRole('img', { name: 'photo.png' })).toHaveAttribute('src', 'blob:photo');
    expect(screen.getByTestId('image-original')).toHaveTextContent('Original: 200 × 100, 3.1 MB');
    expect(value(crop.getByLabelText('Width'))).toBe('200');
    expect(value(size.getByLabelText('Height'))).toBe('100');
    await waitFor(() =>
      expect(screen.getByTestId('image-result')).toHaveTextContent('New: 200 × 100, 20 kB')
    );
    expect(screen.getByRole('button', { name: 'Reset crop' })).toBeDisabled();
  });

  it('keeps the proportions while resizing unless told otherwise', async () => {
    const { size } = await open();
    await fireEvent.change(size.getByLabelText('Width'), { target: { value: '50' } });
    expect(value(size.getByLabelText('Height'))).toBe('25');
    await fireEvent.change(size.getByLabelText('Height'), { target: { value: '50' } });
    expect(value(size.getByLabelText('Width'))).toBe('100');

    await fireEvent.click(screen.getByRole('checkbox', { name: 'Keep proportions' }));
    await fireEvent.change(size.getByLabelText('Height'), { target: { value: '80' } });
    expect(value(size.getByLabelText('Width'))).toBe('100');
    await fireEvent.change(size.getByLabelText('Width'), { target: { value: '60' } });
    expect(value(size.getByLabelText('Height'))).toBe('80');

    // Turning it back on restores the shape of the crop.
    await fireEvent.click(screen.getByRole('checkbox', { name: 'Keep proportions' }));
    expect(value(size.getByLabelText('Height'))).toBe('30');

    await fireEvent.click(screen.getByRole('button', { name: '50%' }));
    expect(value(size.getByLabelText('Width'))).toBe('100');
    expect(value(size.getByLabelText('Height'))).toBe('50');
  });

  it('crops with numbers, keeping the scale, and can undo the crop', async () => {
    const { crop, size } = await open();
    await fireEvent.click(screen.getByRole('button', { name: '50%' }));
    await fireEvent.change(crop.getByLabelText('Left'), { target: { value: '100' } });
    await fireEvent.change(crop.getByLabelText('Top'), { target: { value: '20' } });
    expect(value(crop.getByLabelText('Width'))).toBe('100');
    expect(value(crop.getByLabelText('Height'))).toBe('80');
    expect(value(size.getByLabelText('Width'))).toBe('50');
    expect(value(size.getByLabelText('Height'))).toBe('40');
    expect(screen.getByTestId('crop-frame').getAttribute('style')).toContain('left: 50%');

    await fireEvent.change(crop.getByLabelText('Width'), { target: { value: '9999' } });
    expect(value(crop.getByLabelText('Width'))).toBe('100');
    await fireEvent.change(crop.getByLabelText('Height'), { target: { value: '40' } });
    expect(value(size.getByLabelText('Height'))).toBe('20');

    await fireEvent.click(screen.getByRole('button', { name: 'Reset crop' }));
    expect(value(crop.getByLabelText('Left'))).toBe('0');
    expect(value(crop.getByLabelText('Width'))).toBe('200');
    expect(value(size.getByLabelText('Width'))).toBe('100');
  });

  it('crops by dragging the frame and its handles', async () => {
    const { crop, size } = await open();
    const stage = screen.getByTestId('crop-frame').parentElement as HTMLElement;
    // Shown at half size: one screen pixel is two image pixels.
    stage.getBoundingClientRect = () => ({ width: 100, height: 50 }) as DOMRect;
    const pointer = (type: string, x: number, y: number, button = 0) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button });
      return event;
    };

    await fireEvent(screen.getByTestId('crop-e'), pointer('pointerdown', 100, 25));
    await fireEvent(window, pointer('pointermove', 80, 25));
    expect(value(crop.getByLabelText('Width'))).toBe('160');
    await fireEvent(window, pointer('pointermove', 50, 40));
    expect(value(crop.getByLabelText('Width'))).toBe('100');
    expect(value(size.getByLabelText('Width'))).toBe('100');
    await fireEvent(window, pointer('pointerup', 50, 40));
    await fireEvent(window, pointer('pointermove', 0, 0));
    expect(value(crop.getByLabelText('Width'))).toBe('100');

    await fireEvent(screen.getByTestId('crop-frame'), pointer('pointerdown', 10, 10));
    await fireEvent(window, pointer('pointermove', 30, 10));
    expect(value(crop.getByLabelText('Left'))).toBe('40');
    expect(value(crop.getByLabelText('Width'))).toBe('100');
    await fireEvent(window, pointer('pointercancel', 0, 0));

    // Other mouse buttons, and a stage that has no size yet, do nothing.
    await fireEvent(screen.getByTestId('crop-frame'), pointer('pointerdown', 10, 10, 2));
    await fireEvent(window, pointer('pointermove', 0, 10));
    stage.getBoundingClientRect = () => ({ width: 0, height: 0 }) as DOMRect;
    await fireEvent(screen.getByTestId('crop-frame'), pointer('pointerdown', 10, 10));
    await fireEvent(window, pointer('pointermove', 0, 10));
    expect(value(crop.getByLabelText('Left'))).toBe('40');
  });

  it('offers quality only for formats that have it', async () => {
    const { codec } = await open();
    expect(screen.queryByRole('slider')).toBeNull();
    await fireEvent.change(screen.getByRole('combobox', { name: 'Format' }), {
      target: { value: 'jpeg' }
    });
    const slider = screen.getByRole('slider', { name: 'Quality' });
    expect(value(slider)).toBe('85');
    await fireEvent.input(slider, { target: { value: '40' } });
    expect(screen.getByText('40%')).toBeInTheDocument();
    await waitFor(() => expect(codec.encode.mock.lastCall?.slice(3)).toEqual(['jpeg', 0.4]));
  });

  it('starts from the format of the file, or one this window can write', async () => {
    const jpeg = await open({ name: 'photo.jpg' });
    expect(value(screen.getByRole('combobox', { name: 'Format' }))).toBe('jpeg');
    jpeg.unmount();
    expect(jpeg.close).toHaveBeenCalledOnce();

    await open({ name: 'photo.webp', formats: ['png', 'jpeg'] });
    const select = screen.getByRole('combobox', { name: 'Format' });
    expect(value(select)).toBe('png');
    expect(within(select).getAllByRole('option')).toHaveLength(2);
  });

  it('hands over the encoded copy when saved', async () => {
    const { codec, decoded, onsave, size } = await open();
    await fireEvent.change(size.getByLabelText('Width'), { target: { value: '20' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    await waitFor(() => expect(onsave).toHaveBeenCalledOnce());
    expect(onsave.mock.lastCall?.[0]).toHaveLength(200);
    expect(onsave.mock.lastCall?.[1]).toBe('png');
    expect(codec.encode).toHaveBeenLastCalledWith(
      decoded,
      { x: 0, y: 0, width: 200, height: 100 },
      { width: 20, height: 10 },
      'png',
      0.85
    );
  });

  it('says so when the copy cannot be written', async () => {
    const { codec, onsave } = await open();
    codec.encode.mockRejectedValue(new Error('no'));
    await fireEvent.click(screen.getByRole('button', { name: 'Save a copy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The image could not be written in this format.'
    );
    expect(onsave).not.toHaveBeenCalled();
    expect(screen.getByTestId('image-result')).toHaveTextContent('New: 200 × 100');
    expect(screen.getByRole('button', { name: 'Save a copy' })).toBeEnabled();
  });

  it('says so when the image cannot be read', async () => {
    const { codec } = fakeCodec();
    codec.decode.mockRejectedValue(new Error('bad'));
    render(ImageDialog, { image: image(), codec, onsave: vi.fn(), onclose: vi.fn() });
    expect(await screen.findByRole('alert')).toHaveTextContent('This image could not be opened.');
    expect(screen.getByRole('button', { name: 'Save a copy' })).toBeDisabled();
    expect(screen.queryByTestId('crop-frame')).toBeNull();
  });

  it('cannot save when the window can write no format at all', async () => {
    await open({ formats: [] });
    expect(screen.getByRole('button', { name: 'Save a copy' })).toBeDisabled();
  });

  it('releases an image that finished loading after the dialog was closed', async () => {
    const { codec, close } = fakeCodec();
    let finish = () => {};
    const decoded = { source: {} as CanvasImageSource, width: 2, height: 2, close };
    codec.decode.mockImplementation(
      () => new Promise<DecodedImage>((resolve) => (finish = () => resolve(decoded)))
    );
    const view = render(ImageDialog, { image: image(), codec, onsave: vi.fn(), onclose: vi.fn() });
    await waitFor(() => expect(codec.decode).toHaveBeenCalled());
    view.unmount();
    finish();
    await waitFor(() => expect(close).toHaveBeenCalledOnce());
  });

  it('closes with Escape or Cancel, but not with other keys', async () => {
    const { onclose } = await open();
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'a' });
    expect(onclose).not.toHaveBeenCalled();
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onclose).toHaveBeenCalledTimes(2);
  });
});
