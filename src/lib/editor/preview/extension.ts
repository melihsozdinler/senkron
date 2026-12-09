import { syntaxTree } from '@codemirror/language';
import { StateField, type EditorState, type Extension, type Range } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet, type WidgetType } from '@codemirror/view';
import { computePreview, selectionRegions, type PreviewItem, type PreviewWidget } from './compute';
import { refreshPreview } from './refresh';
import {
  BulletWidget,
  CheckboxWidget,
  CopyWidget,
  ImageWidget,
  MathWidget,
  MermaidWidget,
  RuleWidget,
  TableWidget
} from './widgets';

export interface PreviewContext {
  /** Turns the target of `![alt](target)` into a loadable URL, or null. */
  resolveImage: (target: string) => string | null;
  /** Whether the image tools can work on the image at `target`. */
  canEditImage?: (target: string) => boolean;
  /** Opens the image tools; resolves to the new target, or null when nothing changed. */
  editImage?: (target: string) => Promise<string | null>;
  /** Puts text on the clipboard; without it code blocks get no copy button. */
  copyText?: (text: string) => Promise<void>;
}

const hidden = Decoration.replace({});

function toWidget(spec: PreviewWidget, context: PreviewContext): WidgetType | null {
  switch (spec.kind) {
    case 'image':
      return new ImageWidget(
        context.resolveImage(spec.target),
        spec.alt,
        spec.target,
        context.editImage && context.canEditImage?.(spec.target) ? context.editImage : null
      );
    case 'checkbox':
      return new CheckboxWidget(spec.checked);
    case 'bullet':
      return new BulletWidget();
    case 'rule':
      return new RuleWidget();
    case 'math':
      return new MathWidget(spec.tex, spec.display);
    case 'mermaid':
      return new MermaidWidget(spec.code);
    case 'copy':
      return context.copyText ? new CopyWidget(spec.code, context.copyText) : null;
    case 'table':
      return new TableWidget(spec.table);
  }
}

function toDecoration(item: PreviewItem, context: PreviewContext): Range<Decoration> | null {
  switch (item.type) {
    case 'hide':
      return hidden.range(item.from, item.to);
    case 'line':
      return Decoration.line({ class: item.class }).range(item.pos);
    case 'mark':
      return Decoration.mark({ class: item.class }).range(item.from, item.to);
    case 'widget': {
      const widget = toWidget(item.widget, context);
      if (widget === null) return null;
      return item.from === item.to
        ? Decoration.widget({ widget, side: 1 }).range(item.to)
        : Decoration.replace({ widget, block: item.block }).range(item.from, item.to);
    }
  }
}

const decorate = (items: PreviewItem[], context: PreviewContext): Range<Decoration>[] =>
  items.map((item) => toDecoration(item, context)).filter((range) => range !== null);

export function buildDecorations(state: EditorState, context: PreviewContext): DecorationSet {
  return Decoration.set(decorate(computePreview(state), context), true);
}

/**
 * Updates the decorations after the selection alone moved. Only the blocks the
 * selection left and the ones it entered can look different, so only those are
 * worked out again; in a long document that is a small part of it.
 */
function moveSelection(
  decorations: DecorationSet,
  before: EditorState,
  after: EditorState,
  context: PreviewContext
): DecorationSet {
  // The text is the same in both states, so positions mean the same in each.
  const regions = [...selectionRegions(before), ...selectionRegions(after)];
  for (const region of regions) {
    decorations = decorations.update({
      filterFrom: region.from,
      filterTo: region.to,
      filter: (from, to) => from < region.from || to > region.to,
      add: decorate(computePreview(after, region), context),
      sort: true
    });
  }
  return decorations;
}

/** Renders Markdown in place while leaving the document text untouched. */
export function livePreview(context: PreviewContext): Extension {
  return StateField.define<DecorationSet>({
    create: (state) => buildDecorations(state, context),
    update(decorations, transaction) {
      const everything =
        transaction.docChanged ||
        syntaxTree(transaction.startState) !== syntaxTree(transaction.state) ||
        transaction.effects.some((effect) => effect.is(refreshPreview));
      if (everything) return buildDecorations(transaction.state, context);
      if (transaction.selection === undefined) return decorations;
      return moveSelection(decorations, transaction.startState, transaction.state, context);
    },
    provide: (field) => EditorView.decorations.from(field)
  });
}
