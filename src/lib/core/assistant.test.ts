import { describe, expect, it } from 'vitest';
import { composePrompt } from './assistant';

describe('composePrompt', () => {
  it('leads the question with the document that is open, counted from the folder', () => {
    expect(composePrompt('  Shorten it \n', '/w', '/w/notes/plan.md')).toBe(
      'The document open in the editor is "notes/plan.md".\n\nShorten it'
    );
    expect(composePrompt('Hi', 'C:\\w', 'C:\\w\\notes\\plan.md')).toContain('"notes/plan.md"');
  });

  it('is the question alone without a document, or with one outside the folder', () => {
    expect(composePrompt(' Hi ', '/w', null)).toBe('Hi');
    expect(composePrompt('Hi', '/w', '/else/plan.md')).toBe('Hi');
  });
});
