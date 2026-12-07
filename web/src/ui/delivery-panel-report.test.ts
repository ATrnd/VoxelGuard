/**
 * The report as nodes: what a hostile report actually becomes on a page.
 *
 * @vitest-environment happy-dom
 *
 * The parser's own tests say what the report *says*; these say what is in the
 * document afterwards. That is a different question and it is the one that
 * matters here — a span carrying no URL is reassuring, and an element with no
 * `src` attribute in a real tree is the proof.
 */

import { describe, expect, it } from 'vitest';

import { buildReport, parseReport } from './delivery-panel-markdown';

/** Render a report into a detached element, the way the panel does. */
function render(markdown: string): HTMLElement {
  const host = document.createElement('div');
  host.appendChild(buildReport(document, parseReport(markdown)));
  return host;
}

describe('the subset becomes the elements it should', () => {
  it('builds headings, paragraphs, lists, a table and a code block', () => {
    const host = render(
      [
        '# Title',
        '',
        'A paragraph.',
        '',
        '- item',
        '',
        '1. first',
        '',
        '| a | b |',
        '| --- | --- |',
        '| 1 | 2 |',
        '',
        '```',
        'raw',
        '```',
        '',
      ].join('\n'),
    );

    expect(host.querySelector('h1')?.textContent).toBe('Title');
    expect(host.querySelector('p')?.textContent).toBe('A paragraph.');
    expect(host.querySelector('ul li')?.textContent).toBe('item');
    expect(host.querySelector('ol li')?.textContent).toBe('first');
    expect([...host.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual(['a', 'b']);
    expect([...host.querySelectorAll('td')].map((cell) => cell.textContent)).toEqual(['1', '2']);
    expect(host.querySelector('pre code')?.textContent).toBe('raw');
  });

  it('builds bold, italic and inline code as their own elements', () => {
    const host = render('**b** *i* `c`\n');

    expect(host.querySelector('strong')?.textContent).toBe('b');
    expect(host.querySelector('em')?.textContent).toBe('i');
    expect(host.querySelector('p code')?.textContent).toBe('c');
  });

  it('keeps the AI summary heading exactly as written', () => {
    const host = render('## In short (AI-written)\n');

    expect(host.querySelector('h2')?.textContent).toBe('In short (AI-written)');
  });
});

/**
 * The hostile report. Every one of these is an ordinary input: the report comes
 * from the selling agent and carries an AI-written summary.
 */
describe('a hostile report puts nothing dangerous in the document', () => {
  /**
   * The raw-HTML lines and the markdown lines carry **different** targets on
   * purpose. Raw HTML is shown as text, so its URL is supposed to be on the
   * screen as characters; a markdown link's target is supposed to be gone
   * entirely. One URL used for both would make the second claim unassertable.
   */
  const hostile = [
    '<script>globalThis.__owned = true;</script>',
    '',
    '<img src="https://shown-as-text.example/raw.png" onerror="globalThis.__owned = true">',
    '',
    '<div onclick="globalThis.__owned = true">click</div>',
    '',
    '![alt text](https://dropped.example/markdown-image.png)',
    '',
    '[a link](https://dropped.example/markdown-link)',
    '',
    '[js](javascript:globalThis.__owned = true)',
    '',
    '<iframe src="https://shown-as-text.example/frame"></iframe>',
    '',
  ].join('\n');

  it('creates no script, image, iframe, anchor or event handler', () => {
    const host = render(hostile);

    expect(host.querySelector('script')).toBeNull();
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('iframe')).toBeNull();
    expect(host.querySelector('a')).toBeNull();
    expect(host.querySelector('[onerror]')).toBeNull();
    expect(host.querySelector('[onclick]')).toBeNull();
    expect(host.querySelector('[src]')).toBeNull();
    expect(host.querySelector('[href]')).toBeNull();
  });

  it('shows the raw HTML as text instead, so nothing is hidden from the player', () => {
    const host = render(hostile);

    expect(host.textContent).toContain('<script>globalThis.__owned = true;</script>');
    expect(host.textContent).toContain('<iframe src="https://shown-as-text.example/frame">');
  });

  it('keeps a link`s text and an image`s alt text, and neither target', () => {
    const host = render(hostile);
    const text = host.textContent ?? '';

    expect(text).toContain('a link');
    expect(text).toContain('alt text');
    expect(text).not.toContain('dropped.example');
  });

  it('runs nothing', () => {
    render(hostile);

    expect((globalThis as Record<string, unknown>)['__owned']).toBeUndefined();
  });

  it('puts every element it created in one short list of tag names', () => {
    const host = render(hostile);
    const tags = new Set([...host.querySelectorAll('*')].map((node) => node.tagName.toLowerCase()));

    for (const tag of tags) {
      expect([
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'p',
        'ul',
        'ol',
        'li',
        'table',
        'thead',
        'tbody',
        'tr',
        'th',
        'td',
        'pre',
        'code',
        'strong',
        'em',
      ]).toContain(tag);
    }
  });

  it('gives no element any attribute at all', () => {
    const host = render(hostile);

    for (const element of host.querySelectorAll('*')) {
      expect([...element.attributes]).toHaveLength(0);
    }
  });
});
