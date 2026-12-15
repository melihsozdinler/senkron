import { describe, expect, it } from 'vitest';
import { escapeStrayDollars, markdownParser } from './syntax';

function mathNodes(source: string): string[] {
  const found: string[] = [];
  markdownParser.parse(source).iterate({
    enter(node) {
      if (node.name === 'InlineMath' || node.name === 'BlockMath') {
        found.push(`${node.name}:${source.slice(node.from, node.to)}`);
      }
    }
  });
  return found;
}

describe('math syntax', () => {
  it('parses inline and display math', () => {
    expect(mathNodes('a $x^2$ b $$y$$ c')).toEqual(['InlineMath:$x^2$', 'BlockMath:$$y$$']);
    expect(mathNodes('$$\na = b\n$$')).toEqual(['BlockMath:$$\na = b\n$$']);
  });

  it('finds math after prices in the same sentence', () => {
    expect(mathNodes('costs $5 and $10, but $x$ is math')).toEqual(['InlineMath:$x$']);
    expect(mathNodes('$a$ and $b$')).toEqual(['InlineMath:$a$', 'InlineMath:$b$']);
    expect(mathNodes('$a \\$ b$')).toEqual(['InlineMath:$a \\$ b$']);
  });

  it.each([
    'costs $5 and $10',
    'a $ x $ b',
    'only $ one',
    '$$ $$',
    '`$x$`',
    'a \\$x$ b',
    '$x\\$',
    '$$open'
  ])('does not see math in %j', (source) => {
    expect(mathNodes(source)).toEqual([]);
  });
});

describe('escapeStrayDollars', () => {
  it.each([
    ['no dollars here', 'no dollars here'],
    ['costs $5 and $10', 'costs \\$5 and \\$10'],
    ['math $x$ and price $5', 'math $x$ and price \\$5'],
    ['$$\na\n$$\n\npay $1', '$$\na\n$$\n\npay \\$1'],
    ['code `$PATH` stays', 'code `$PATH` stays'],
    ['```sh\necho $HOME\n```', '```sh\necho $HOME\n```'],
    ['    indented $code', '    indented $code'],
    ['already \\$5 escaped', 'already \\$5 escaped'],
    ['[link](https://x.dev/?a=$b) $', '[link](https://x.dev/?a=$b) \\$'],
    ['<span data-x="$">$</span>', '<span data-x="$">\\$</span>'],
    ['$', '\\$']
  ])('%j -> %j', (source, expected) => {
    expect(escapeStrayDollars(source)).toBe(expected);
  });

  it('leaves the editor seeing the same math afterwards', () => {
    const source = 'pay $5, then $a+b$ and $$c$$, total $20';
    expect(mathNodes(escapeStrayDollars(source))).toEqual(mathNodes(source));
  });
});

function nodes(source: string, wanted: string[]): string[] {
  const found: string[] = [];
  markdownParser.parse(source).iterate({
    enter(node) {
      if (wanted.includes(node.name))
        found.push(`${node.name}:${source.slice(node.from, node.to)}`);
    }
  });
  return found;
}

describe('document link syntax', () => {
  const parts = ['WikiLink', 'WikiTarget', 'WikiLabel'];

  it('parses a name, a heading and a label', () => {
    expect(nodes('a [[Plan]] b', parts)).toEqual(['WikiLink:[[Plan]]', 'WikiTarget:Plan']);
    expect(nodes('[[notes/Plan#Top|the plan]]', parts)).toEqual([
      'WikiLink:[[notes/Plan#Top|the plan]]',
      'WikiTarget:notes/Plan#Top',
      'WikiLabel:the plan'
    ]);
  });

  it('leaves ordinary links and odd brackets as they were', () => {
    expect(nodes('[a](b.md) [[]] [[ ]] [[a|]] [[a|b|c]] [[a\nb]]', parts)).toEqual([]);
    expect(nodes('[a](b.md)', ['Link'])).toEqual(['Link:[a](b.md)']);
    expect(nodes('`[[Plan]]`', parts)).toEqual([]);
  });
});

describe('tag syntax', () => {
  const tags = (source: string) => nodes(source, ['Hashtag']).map((tag) => tag.slice(8));

  it('parses tags at the start of a word', () => {
    expect(tags('#one two #two/three (#four) #beş_6')).toEqual([
      '#one',
      '#two/three',
      '#four',
      '#beş_6'
    ]);
  });

  it('needs a letter, and stops before what trails', () => {
    expect(tags('#1 #2024 #v2 #a-. #b/ a#c #-d')).toEqual(['#v2', '#a', '#b']);
  });

  it('is not a heading, an address or code', () => {
    expect(tags('# Heading\n\n## #inside\n\n`#code` <https://a.example/#x>')).toEqual(['#inside']);
  });
});
