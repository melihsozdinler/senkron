import { EditorView, WidgetType } from '@codemirror/view';
import { toggleTaskMarker } from './compute';

/** DOM for the live-preview widgets. Needs a browser; covered by Playwright. */

export class ImageWidget extends WidgetType {
  constructor(
    readonly url: string | null,
    readonly alt: string
  ) {
    super();
  }

  eq(other: ImageWidget): boolean {
    return other.url === this.url && other.alt === this.alt;
  }

  toDOM(): HTMLElement {
    if (this.url === null) return placeholder(this.alt);
    const image = document.createElement('img');
    image.className = 'cm-md-image';
    image.src = this.url;
    image.alt = this.alt;
    image.title = this.alt;
    image.draggable = false;
    image.addEventListener('error', () => image.replaceWith(placeholder(this.alt)), { once: true });
    return image;
  }
}

function placeholder(alt: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'cm-md-image-missing';
  element.textContent = alt === '' ? 'Image not found' : `Image not found: ${alt}`;
  return element;
}

export class BulletWidget extends WidgetType {
  eq(): boolean {
    return true;
  }

  toDOM(): HTMLElement {
    const element = document.createElement('span');
    element.className = 'cm-md-bullet';
    element.textContent = '•';
    return element;
  }
}

export class RuleWidget extends WidgetType {
  eq(): boolean {
    return true;
  }

  toDOM(): HTMLElement {
    const element = document.createElement('span');
    element.className = 'cm-md-rule';
    element.setAttribute('role', 'separator');
    return element;
  }
}

export class CheckboxWidget extends WidgetType {
  constructor(readonly checked: boolean) {
    super();
  }

  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked;
  }

  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-md-checkbox';
    box.checked = this.checked;
    box.setAttribute('aria-label', 'Task done');
    // Rewrite the `[ ]` in the document rather than letting the box toggle itself.
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('click', (event) => {
      event.preventDefault();
      const from = view.posAtDOM(box);
      const next = toggleTaskMarker(view.state.sliceDoc(from, from + 3));
      if (next !== null) view.dispatch({ changes: { from, to: from + 3, insert: next } });
    });
    return box;
  }

  ignoreEvent(): boolean {
    return true;
  }
}
