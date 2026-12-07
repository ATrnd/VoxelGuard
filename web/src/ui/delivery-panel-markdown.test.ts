/**
 * The report's markdown, parsed without a browser.
 *
 * The parser is the half of the renderer that decides what the report *says*;
 * the builder only turns that into nodes. So every question about the subset,
 * and every question about what happens to something outside it, is answered
 * here, with no DOM in sight.
 *
 * The hostile cases are not an afterthought: the report comes from the selling
 * agent and carries an AI-written summary, so a `<script>` arriving in it is an
 * ordinary input rather than an attack to be imagined.
 */

import { describe, expect, it } from 'vitest';

import { parseInline, parseReport, type ReportBlock, type Spans } from './delivery-panel-markdown';

/** Everything a run of spans would read as, with no markup involved. */
function flat(spans: Spans): string {
  return spans.map((span) => span.text).join('');
}

function textOf(block: ReportBlock): string {
  if (block.kind === 'code') return block.text;
  if (block.kind === 'list') return block.items.map(flat).join('\n');
  if (block.kind === 'table') {
    return [block.header, ...block.rows].map((row) => row.map(flat).join(' | ')).join('\n');
  }
  return flat(block.spans);
}

/** Every character the report would put on the screen, blocks and all. */
function rendersAs(markdown: string): string {
  return parseReport(markdown).map(textOf).join('\n');
}

describe('the subset, one construct at a time', () => {
  it('reads the six heading levels', () => {
    const blocks = parseReport('# One\n\n###### Six\n');

    expect(blocks).toEqual([
      { kind: 'heading', level: 1, spans: [{ kind: 'text', text: 'One' }] },
      { kind: 'heading', level: 6, spans: [{ kind: 'text', text: 'Six' }] },
    ]);
  });

  it('keeps the AI summary heading exactly as the agent labels it', () => {
    const blocks = parseReport('## In short (AI-written)\n');

    expect(blocks[0]).toEqual({
      kind: 'heading',
      level: 2,
      spans: [{ kind: 'text', text: 'In short (AI-written)' }],
    });
  });

  it('joins a soft-wrapped paragraph as markdown joins it', () => {
    const blocks = parseReport('EUDemo is trading\nsideways today.\n');

    expect(blocks).toHaveLength(1);
    expect(textOf(blocks[0] as ReportBlock)).toBe('EUDemo is trading sideways today.');
  });

  it('reads an unordered list', () => {
    const blocks = parseReport('- one\n- two\n');

    expect(blocks[0]).toMatchObject({ kind: 'list', ordered: false });
    expect(textOf(blocks[0] as ReportBlock)).toBe('one\ntwo');
  });

  it('reads an ordered list', () => {
    const blocks = parseReport('1. first\n2. second\n');

    expect(blocks[0]).toMatchObject({ kind: 'list', ordered: true });
    expect(textOf(blocks[0] as ReportBlock)).toBe('first\nsecond');
  });

  it('reads a table, header and rows', () => {
    const blocks = parseReport('| what | value |\n| --- | --- |\n| price | 0.25 |\n');

    expect(blocks[0]).toMatchObject({ kind: 'table' });
    expect(textOf(blocks[0] as ReportBlock)).toBe('what | value\nprice | 0.25');
  });

  it('reads a fenced code block without looking inside it', () => {
    const blocks = parseReport('```\n{"a": 1}\n```\n');

    expect(blocks[0]).toEqual({ kind: 'code', text: '{"a": 1}' });
  });

  it('reads bold, italic and inline code', () => {
    expect(parseInline('**b** *i* `c`')).toEqual([
      { kind: 'strong', text: 'b' },
      { kind: 'text', text: ' ' },
      { kind: 'emphasis', text: 'i' },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'c' },
    ]);
  });

  it('reads the underscore spellings of bold and italic too', () => {
    expect(parseInline('__b__ _i_')).toEqual([
      { kind: 'strong', text: 'b' },
      { kind: 'text', text: ' ' },
      { kind: 'emphasis', text: 'i' },
    ]);
  });
});

/**
 * The parser's default is a paragraph, which is what makes this safe *and*
 * honest: a construct outside the subset is still readable, because a report is
 * something the player paid for.
 */
describe('anything outside the subset arrives as text', () => {
  it('keeps a raw HTML block as characters', () => {
    const blocks = parseReport('<div class="x">hello</div>\n');

    expect(blocks[0]?.kind).toBe('paragraph');
    expect(rendersAs('<div class="x">hello</div>\n')).toBe('<div class="x">hello</div>');
  });

  it('keeps a script tag as characters', () => {
    const markdown = '<script>alert(1)</script>\n';

    expect(parseReport(markdown)[0]?.kind).toBe('paragraph');
    expect(rendersAs(markdown)).toBe('<script>alert(1)</script>');
  });

  it('keeps an unterminated fence as a code block of the rest', () => {
    const blocks = parseReport('```\nstill text\nand more\n');

    expect(blocks).toEqual([{ kind: 'code', text: 'still text\nand more' }]);
  });

  it('keeps a table row with a missing cell, rather than padding or dropping it', () => {
    const blocks = parseReport('| a | b |\n| --- | --- |\n| only |\n');

    expect(blocks[0]).toMatchObject({ kind: 'table' });
    expect(textOf(blocks[0] as ReportBlock)).toBe('a | b\nonly');
  });

  it('refuses to call a pipe-bearing line a table without a rule under it', () => {
    const blocks = parseReport('a | b | c\nnot a rule\n');

    expect(blocks[0]?.kind).toBe('paragraph');
  });

  it('keeps a very long single line whole', () => {
    const long = 'x'.repeat(20000);

    expect(rendersAs(`${long}\n`)).toBe(long);
  });

  it('keeps more than six hashes as a paragraph, not a heading', () => {
    expect(parseReport('####### seven\n')[0]?.kind).toBe('paragraph');
  });

  it('leaves an unclosed emphasis marker literal', () => {
    expect(parseInline('a * b')).toEqual([{ kind: 'text', text: 'a * b' }]);
  });

  it('answers something for an empty report rather than throwing', () => {
    expect(parseReport('')).toEqual([]);
    expect(parseInline('')).toEqual([{ kind: 'text', text: '' }]);
  });
});

/**
 * No URL is ever produced. This is the property the panel's safety rests on,
 * and it is stronger than filtering: a target that is never captured into a
 * span cannot reach a node, whatever the node is.
 */
describe('links and images never become links or images', () => {
  it('keeps a link`s text and loses its target', () => {
    const spans = parseInline('see [the chain](https://ccdexplorer.io/evil) for more');

    expect(flat(spans)).toBe('see the chain for more');
    expect(JSON.stringify(spans)).not.toContain('ccdexplorer');
    expect(JSON.stringify(spans)).not.toContain('http');
  });

  it('renders an image as its alt text with no source anywhere', () => {
    const spans = parseInline('![a chart](https://example.com/track.png)');

    expect(flat(spans)).toBe('a chart');
    expect(JSON.stringify(spans)).not.toContain('example.com');
  });

  it('drops a link whose text is empty rather than drawing something', () => {
    expect(flat(parseInline('[](https://example.com)'))).toBe('');
  });

  it('leaves a javascript target nowhere to go', () => {
    const spans = parseInline('[click me](javascript:alert(1))');

    expect(flat(spans)).toBe('click me');
    expect(JSON.stringify(spans)).not.toContain('javascript');
  });

  it('leaves `javascript:` typed as prose as literal characters', () => {
    expect(flat(parseInline('the string javascript:alert(1) is text'))).toBe(
      'the string javascript:alert(1) is text',
    );
  });

  it('leaves a data URI typed as prose as literal characters', () => {
    const line = 'data:text/html;base64,PHNjcmlwdD4=';

    expect(flat(parseInline(line))).toBe(line);
  });

  it('leaves a bare URL as characters, which is not a live link', () => {
    const line = 'https://example.com/x';

    expect(flat(parseInline(line))).toBe(line);
  });

  it('never produces a span kind that could carry a target', () => {
    const spans = parseInline('[a](b) ![c](d) **e** *f* `g`');

    for (const span of spans) {
      expect(['text', 'strong', 'emphasis', 'code']).toContain(span.kind);
      expect(Object.keys(span).sort()).toEqual(['kind', 'text']);
    }
  });
});

describe('a whole report of the shape the agent sends', () => {
  const report = [
    '# Market data report',
    '',
    '## In short (AI-written)',
    '',
    'EUDemo held **steady**, with a `0.25` floor.',
    '',
    '| metric | value |',
    '| --- | --- |',
    '| price | 0.25 EUDemo |',
    '',
    '- one note',
    '- two notes',
    '',
    '```',
    '{"raw": true}',
    '```',
    '',
  ].join('\n');

  it('reads as the eight blocks it is', () => {
    expect(parseReport(report).map((block) => block.kind)).toEqual([
      'heading',
      'heading',
      'paragraph',
      'table',
      'list',
      'code',
    ]);
  });

  it('loses none of its text', () => {
    const rendered = rendersAs(report);

    expect(rendered).toContain('Market data report');
    expect(rendered).toContain('In short (AI-written)');
    expect(rendered).toContain('0.25 EUDemo');
    expect(rendered).toContain('two notes');
    expect(rendered).toContain('{"raw": true}');
  });
});
