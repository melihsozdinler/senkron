import { describe, expect, it } from 'vitest';
import { splitBlocks } from './blocks';

describe('splitBlocks', () => {
  it('is empty for an empty or blank text', () => {
    expect(splitBlocks('')).toEqual([]);
    expect(splitBlocks('\n\n  \n')).toEqual([]);
  });

  it('separates headings, paragraphs, lists, code and tables', () => {
    const text = [
      '# Title',
      '',
      'A paragraph',
      'on two lines.',
      '',
      '- one',
      '- two',
      '',
      '  nested text',
      '',
      '```js',
      'const a = 1;',
      '',
      'const b = 2;',
      '```',
      '',
      '| a | b |',
      '|---|---|',
      '| 1 | 2 |',
      '',
      '> quote'
    ].join('\n');
    expect(splitBlocks(text)).toEqual([
      '# Title',
      'A paragraph\non two lines.',
      '- one\n- two\n\n  nested text',
      '```js\nconst a = 1;\n\nconst b = 2;\n```',
      '| a | b |\n|---|---|\n| 1 | 2 |',
      '> quote'
    ]);
  });

  it('gives the same blocks whatever the line endings', () => {
    expect(splitBlocks('# A\r\n\r\ntext\r\nmore\r\n')).toEqual(splitBlocks('# A\n\ntext\nmore\n'));
  });
});
