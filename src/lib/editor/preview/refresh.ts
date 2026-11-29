import { StateEffect } from '@codemirror/state';

/**
 * Asks the live preview to draw everything again, for when what a widget
 * shows changed without the document or the selection changing.
 */
export const refreshPreview = StateEffect.define<null>();
