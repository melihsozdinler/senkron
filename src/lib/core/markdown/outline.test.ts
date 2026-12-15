import { describe, expect, it } from 'vitest';
import { currentHeading, findHeading, outline } from './outline';

describe('outline', () => {
  it('lists headings with their level and position', () => {
    const text = '# One\n\ntext\n\n## Two\n\n### Three ###\n';
    expect(outline(text)).toEqual([
      { level: 1, title: 'One', from: 0 },
      { level: 2, title: 'Two', from: text.indexOf('## Two') },
      { level: 3, title: 'Three', from: text.indexOf('### Three') }
    ]);
  });

  it('removes inline formatting from titles', () => {
    expect(outline('# A **bold** `code` [link](https://x.dev) and $x^2$')[0].title).toBe(
      'A bold code link and x^2'
    );
  });

  it('reads underlined headings', () => {
    expect(outline('Title\n=====\n\nSub\ntitle\n---')).toEqual([
      { level: 1, title: 'Title', from: 0 },
      { level: 2, title: 'Sub title', from: 13 }
    ]);
  });

  it('ignores headings inside code and empty headings', () => {
    const text = '```\n# not a heading\n```\n\n    # nor this\n\n#\n\n# Real';
    expect(outline(text)).toEqual([{ level: 1, title: 'Real', from: text.indexOf('# Real') }]);
  });

  it('finds headings inside quotes and lists', () => {
    expect(outline('> # Quoted\n\n- ## Listed').map((item) => item.title)).toEqual([
      'Quoted',
      'Listed'
    ]);
  });

  it('returns nothing for a document without headings', () => {
    expect(outline('just text')).toEqual([]);
    expect(outline('')).toEqual([]);
  });
});

describe('currentHeading', () => {
  const items = outline('intro\n\n# A\n\ntext\n\n## B\n\nmore');

  it('finds the section the position is in', () => {
    expect(currentHeading(items, 0)).toBe(-1);
    expect(currentHeading(items, items[0].from)).toBe(0);
    expect(currentHeading(items, items[1].from - 1)).toBe(0);
    expect(currentHeading(items, 999)).toBe(1);
    expect(currentHeading([], 5)).toBe(-1);
  });
});

describe('findHeading', () => {
  const items = outline('# Next steps!\n\n## İlk Adım\n\n## next-steps\n');

  it('finds a heading by its title, whatever the case', () => {
    expect(findHeading(items, ' next STEPS! ')?.title).toBe('Next steps!');
    expect(findHeading(items, 'ilk adım')?.title).toBe('İlk Adım');
  });

  it('finds a heading by the form an address gives it', () => {
    expect(findHeading(items, 'ilk-adım')?.title).toBe('İlk Adım');
    expect(findHeading(items, 'Next%20steps')?.title).toBe('Next steps!');
    expect(findHeading(items, 'next-steps')?.title).toBe('next-steps');
  });

  it('has nothing for a heading that is not there', () => {
    expect(findHeading(items, 'missing')).toBeNull();
    expect(findHeading(items, '  ')).toBeNull();
    expect(findHeading(items, '%E0%A4%A')).toBeNull();
  });
});
