import { remoteHost } from '$lib/core/images';
import { refreshPreview } from './refresh';
import { EditorView, WidgetType } from '@codemirror/view';
import { t } from '$lib/state/i18n.svelte';
import { imageTargetRange, toggleTaskMarker } from './compute';
import { parseInline, type InlineNode } from '$lib/core/markdown/inline';
import type { TableData } from './table';

/** DOM for the live-preview widgets. Needs a browser; covered by Playwright. */

/** Servers the reader agreed to load images from, until the app is closed. */
const allowedHosts = new Set<string>();

export class ImageWidget extends WidgetType {
  /** The server a web image comes from, while the reader has not agreed to load from it. */
  private readonly blockedHost: string | null;

  constructor(
    readonly url: string | null,
    readonly alt: string,
    /** The target as written in the Markdown. */
    readonly target = '',
    /** Opens the image tools, when they can work on this image. */
    readonly edit: ((target: string) => Promise<string | null>) | null = null
  ) {
    super();
    const host = url === null ? null : remoteHost(url);
    this.blockedHost = host !== null && !allowedHosts.has(host) ? host : null;
  }

  eq(other: ImageWidget): boolean {
    return (
      other.url === this.url &&
      other.alt === this.alt &&
      other.blockedHost === this.blockedHost &&
      other.target === this.target &&
      (other.edit === null) === (this.edit === null)
    );
  }

  toDOM(view: EditorView): HTMLElement {
    if (this.url === null) return placeholder(this.alt);
    if (this.blockedHost !== null) return this.askFirst(this.blockedHost, view);
    const image = document.createElement('img');
    image.className = 'cm-md-image';
    image.src = this.url;
    image.alt = this.alt;
    image.title = this.alt;
    image.draggable = false;
    if (this.edit === null) {
      image.addEventListener('error', () => image.replaceWith(placeholder(this.alt)), {
        once: true
      });
      return image;
    }
    // The frame is the widget; what is inside it is ours to change.
    const frame = document.createElement('span');
    frame.className = 'cm-md-image-frame';
    const button = this.editButton(this.edit, frame, view);
    image.addEventListener('error', () => frame.replaceChildren(placeholder(this.alt)), {
      once: true
    });
    frame.append(image, button);
    return frame;
  }

  /** A button over the image that opens the image tools. */
  private editButton(
    edit: (target: string) => Promise<string | null>,
    frame: HTMLElement,
    view: EditorView
  ): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-md-image-edit';
    button.textContent = t('image.edit');
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const target = this.target;
      void edit(target).then((next) => {
        if (next === null || next === target || !frame.isConnected) return;
        // The text may have moved meanwhile: look for the image where it is drawn now.
        const range = imageTargetRange(view.state, view.posAtDOM(frame), target);
        if (range) view.dispatch({ changes: { ...range, insert: next }, userEvent: 'input' });
      });
    });
    return button;
  }

  /** A button in place of a web image: nothing is fetched until it is pressed. */
  private askFirst(host: string, view: EditorView): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-md-image-remote';
    button.textContent = t('preview.imageRemote', { host });
    button.title = this.url ?? '';
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      // One answer covers the server for the rest of the session.
      allowedHosts.add(host);
      // The editor draws the widgets again itself: its DOM is not ours to change.
      view.dispatch({ effects: refreshPreview.of(null) });
    });
    return button;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function placeholder(alt: string): HTMLElement {
  const element = document.createElement('span');
  element.className = 'cm-md-image-missing';
  element.textContent =
    alt === '' ? t('preview.imageMissing') : t('preview.imageMissingNamed', { alt });
  return element;
}

/** How long the copy button says that it has copied. */
const COPIED_MS = 1500;

/** A button on a code block that copies its code. */
export class CopyWidget extends WidgetType {
  constructor(
    readonly code: string,
    readonly copy: (text: string) => Promise<void>
  ) {
    super();
  }

  eq(other: CopyWidget): boolean {
    return other.code === this.code;
  }

  toDOM(): HTMLElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cm-md-copy';
    button.textContent = t('preview.copyCode');
    // Keeps the cursor where it is, so the block does not change under the pointer.
    button.addEventListener('mousedown', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      event.preventDefault();
      void this.copy(this.code).then(
        () => {
          button.textContent = t('preview.copied');
          button.classList.add('cm-md-copy-done');
          setTimeout(() => {
            button.textContent = t('preview.copyCode');
            button.classList.remove('cm-md-copy-done');
          }, COPIED_MS);
        },
        // The app reports the failure; the button simply stays as it was.
        () => {}
      );
    });
    return button;
  }

  ignoreEvent(): boolean {
    return true;
  }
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
    box.setAttribute('aria-label', t('preview.taskDone'));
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

/** Clicking a rendered block moves the cursor into it, which reveals its source. */
function editOnClick(element: HTMLElement, view: EditorView): void {
  element.addEventListener('mousedown', (event) => {
    event.preventDefault();
    view.dispatch({ selection: { anchor: view.posAtDOM(element) } });
    view.focus();
  });
}

type Katex = typeof import('katex').default;
let katex: Katex | undefined;
let katexLoading: Promise<Katex> | undefined;

/** KaTeX and its stylesheet are fetched the first time math is shown. */
function loadKatex(): Promise<Katex> {
  katexLoading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(
    ([module]) => (katex = module.default)
  );
  return katexLoading;
}

function renderMath(element: HTMLElement, tex: string, display: boolean): void {
  const render = (engine: Katex) =>
    engine.render(tex, element, { displayMode: display, throwOnError: false });
  if (katex) render(katex);
  else void loadKatex().then(render);
}

export class MathWidget extends WidgetType {
  constructor(
    readonly tex: string,
    readonly display: boolean
  ) {
    super();
  }

  eq(other: MathWidget): boolean {
    return other.tex === this.tex && other.display === this.display;
  }

  toDOM(): HTMLElement {
    const element = document.createElement('span');
    element.className = this.display ? 'cm-md-math cm-md-math-display' : 'cm-md-math';
    element.textContent = this.tex;
    renderMath(element, this.tex, this.display);
    return element;
  }
}

type Mermaid = typeof import('mermaid').default;
let mermaidLoading: Promise<Mermaid> | undefined;
let diagramCount = 0;
const diagramCache = new Map<string, string>();

function loadMermaid(): Promise<Mermaid> {
  mermaidLoading ??= import('mermaid').then((module) => {
    module.default.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'default'
    });
    return module.default;
  });
  return mermaidLoading;
}

/** Draws a mermaid diagram as SVG text; rejects when the source is invalid. */
export async function renderDiagram(code: string): Promise<string> {
  const cached = diagramCache.get(code);
  if (cached !== undefined) return cached;
  const mermaid = await loadMermaid();
  const id = `senkron-diagram-${diagramCount++}`;
  try {
    const { svg } = await mermaid.render(id, code);
    if (diagramCache.size > 50) diagramCache.clear();
    diagramCache.set(code, svg);
    return svg;
  } finally {
    // Mermaid leaves a scratch element behind when rendering fails.
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}

export class MermaidWidget extends WidgetType {
  constructor(readonly code: string) {
    super();
  }

  eq(other: MermaidWidget): boolean {
    return other.code === this.code;
  }

  toDOM(view: EditorView): HTMLElement {
    const element = document.createElement('div');
    element.className = 'cm-md-mermaid';
    editOnClick(element, view);
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', t('preview.diagram'));
    const cached = diagramCache.get(this.code);
    if (cached !== undefined) {
      element.innerHTML = cached;
      return element;
    }
    element.textContent = t('preview.diagramLoading');
    renderDiagram(this.code).then(
      (svg) => (element.innerHTML = svg),
      (error: unknown) => {
        element.classList.add('cm-md-mermaid-error');
        element.textContent = t('preview.diagramError', {
          message: error instanceof Error ? error.message : String(error)
        });
      }
    );
    return element;
  }

  ignoreEvent(): boolean {
    return true;
  }
}

function renderInline(nodes: InlineNode[], parent: HTMLElement): void {
  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        parent.append(node.text);
        break;
      case 'code': {
        const code = document.createElement('code');
        code.className = 'cm-md-code';
        code.textContent = node.text;
        parent.append(code);
        break;
      }
      case 'math': {
        const math = document.createElement('span');
        math.className = 'cm-md-math';
        math.textContent = node.tex;
        renderMath(math, node.tex, false);
        parent.append(math);
        break;
      }
      case 'link': {
        const link = document.createElement('span');
        link.className = 'cm-md-link';
        if (node.href !== null) link.title = node.href;
        renderInline(node.children, link);
        parent.append(link);
        break;
      }
      default: {
        const element = document.createElement(node.type);
        renderInline(node.children, element);
        parent.append(element);
      }
    }
  }
}

export class TableWidget extends WidgetType {
  private readonly key: string;

  constructor(readonly table: TableData) {
    super();
    this.key = JSON.stringify(table);
  }

  eq(other: TableWidget): boolean {
    return other.key === this.key;
  }

  toDOM(view: EditorView): HTMLElement {
    const { header, align, rows } = this.table;
    const wrapper = document.createElement('div');
    wrapper.className = 'cm-md-table-wrap';
    editOnClick(wrapper, view);
    const table = document.createElement('table');
    table.className = 'cm-md-table';

    const addRow = (section: HTMLTableSectionElement, cells: string[], tag: 'th' | 'td') => {
      const row = section.insertRow();
      cells.forEach((text, index) => {
        const cell = document.createElement(tag);
        if (align[index]) cell.style.textAlign = align[index];
        renderInline(parseInline(text), cell);
        row.append(cell);
      });
    };

    addRow(table.createTHead(), header, 'th');
    const body = table.createTBody();
    for (const cells of rows) addRow(body, cells, 'td');

    wrapper.append(table);
    return wrapper;
  }

  ignoreEvent(): boolean {
    return true;
  }
}
