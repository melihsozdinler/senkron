import {
  IMAGE_FORMATS,
  formatMimeType,
  type ImageFormat,
  type Rect,
  type Size
} from '$lib/core/image-edit';

/** An image that has been read and can be drawn. */
export interface DecodedImage extends Size {
  source: CanvasImageSource;
  close(): void;
}

/**
 * Reads and writes image files. The app uses the browser's canvas; tests
 * that run without one pass their own.
 */
export interface ImageCodec {
  /** The formats this window can write. */
  formats(): Promise<ImageFormat[]>;
  decode(bytes: Uint8Array, mimeType: string): Promise<DecodedImage>;
  /** Cuts `crop` out of the image, scales it to `size` and encodes it. */
  encode(
    image: DecodedImage,
    crop: Rect,
    size: Size,
    format: ImageFormat,
    quality: number
  ): Promise<Uint8Array>;
}

function draw(image: DecodedImage, crop: Rect, size: Size, format: ImageFormat): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No canvas');
  if (format === 'jpeg') {
    // JPEG has no transparency; see-through areas would turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size.width, size.height);
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image.source,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    size.width,
    size.height
  );
  return canvas;
}

/**
 * Encodes a canvas, or resolves to null when the browser cannot write the
 * format: it then hands back a PNG, or nothing, instead of failing.
 */
function write(canvas: HTMLCanvasElement, format: ImageFormat, quality: number) {
  const type = formatMimeType(format);
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob((blob) => resolve(blob && blob.type === type ? blob : null), type, quality)
  );
}

let supported: Promise<ImageFormat[]> | null = null;

async function probe(): Promise<ImageFormat[]> {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  canvas.getContext('2d')?.fillRect(0, 0, 1, 1);
  const found: ImageFormat[] = [];
  for (const format of IMAGE_FORMATS) {
    if (await write(canvas, format, 0.8)) found.push(format);
  }
  return found;
}

export const browserCodec: ImageCodec = {
  formats() {
    supported ??= probe();
    return supported;
  },

  async decode(bytes, mimeType) {
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mimeType }));
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close()
    };
  },

  async encode(image, crop, size, format, quality) {
    const blob = await write(draw(image, crop, size, format), format, quality);
    if (!blob) throw new Error(`Cannot write ${format}`);
    return new Uint8Array(await blob.arrayBuffer());
  }
};
