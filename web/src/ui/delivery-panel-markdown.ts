/**
 * The bought report, turned from markdown into nodes — safely.
 *
 * The report comes from the selling agent and carries an AI-written summary, so
 * it is **untrusted text**. The brief's decision 3 fixes the subset: headings,
 * paragraphs, unordered and ordered lists, tables, inline code and code blocks,
 * bold and italic. No raw HTML, no images, no scripts, and links shown as plain
 * text.
 *
 * **Why this is ours rather than a library.** `markdown-it` with `DOMPurify` is
 * the obvious pair and was considered and rejected — see this change's
 * `design.md` decision 1. Both render to an HTML *string*, so using them means
 * `innerHTML` with report content and then trusting a sanitiser to have removed
 * everything dangerous from it, which makes the safety of this panel a property
 * of two dependencies agreeing with each other.
 *
 * **The property that makes this safe is not a filter.** There is no code path
 * here that produces markup, so there is nothing to sanitise: a parser makes
 * plain tokens, and a builder makes nodes with `createElement` and text nodes.
 * A `<script>` in a report is characters in a paragraph, because characters are
 * all this can make.
 *
 * **A link becomes its own text and an image its alt text**, as the brief
 * requires — which means nothing in here ever produces a URL, so there is no
 * `javascript:` question to get wrong and no image that could fetch anything.
 *
 * The two halves are separate on purpose: {@link parseReport} and
 * {@link parseInline} touch no DOM at all and are probed without a browser.
 */

export type InlineSpan =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'strong'; readonly text: string }
  | { readonly kind: 'emphasis'; readonly text: string }
  | { readonly kind: 'code'; readonly text: string };

/** One cell, or one list item: a run of spans. */
export type Spans = readonly InlineSpan[];

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type ReportBlock =
  | { readonly kind: 'heading'; readonly level: HeadingLevel; readonly spans: Spans }
  | { readonly kind: 'paragraph'; readonly spans: Spans }
  | { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly Spans[] }
  | { readonly kind: 'table'; readonly header: readonly Spans[]; readonly rows: readonly Spans[][] }
  /** A fenced block. Its text is never parsed for anything. */
  | { readonly kind: 'code'; readonly text: string };

/**
 * One pass over a line's inline markup.
 *
 * Ordered so that code wins over emphasis — inside backticks nothing is markup
 * — and so an image is recognised before the link it looks like. The label and
 * the alt text are captured; **the target is matched and thrown away**, which
 * is the whole of "no live links".
 */
const INLINE =
  /(`+)([\s\S]*?)\1|!\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)|\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\*([^*\n]+?)\*|_([^_\n]+?)_/g;

const FENCE = /^\s*(?:```|~~~)/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/;
const NUMBERED = /^\s{0,3}\d{1,9}[.)]\s+(.*)$/;
/** A table's second line: `| --- | :--: |`. Nothing else may claim a table. */
const TABLE_RULE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

function text(value: string): InlineSpan {
  return { kind: 'text', text: value };
}

/**
 * Split a line's markup into spans.
 *
 * Anything the pass does not recognise stays exactly as it was written, which
 * is why an unmatched `*`, a stray `<` or a bare URL all survive as characters.
 */
export function parseInline(line: string): Spans {
  const spans: InlineSpan[] = [];
  let at = 0;

  INLINE.lastIndex = 0;
  for (let match = INLINE.exec(line); match !== null; match = INLINE.exec(line)) {
    if (match.index > at) {
      spans.push(text(line.slice(at, match.index)));
    }

    const [, , codeText, altText, linkText, strongStars, strongUnders, emStar, emUnder] = match;

    if (codeText !== undefined) {
      spans.push({ kind: 'code', text: codeText.trim() });
    } else if (altText !== undefined) {
      // An image is its alt text and nothing else. No element, no source, so
      // nothing loads.
      if (altText !== '') spans.push(text(altText));
    } else if (linkText !== undefined) {
      // A link is its own text. The target was matched so that it could be
      // dropped here rather than escaping into the page.
      if (linkText !== '') spans.push(text(linkText));
    } else if (strongStars !== undefined || strongUnders !== undefined) {
      spans.push({ kind: 'strong', text: strongStars ?? strongUnders ?? '' });
    } else {
      spans.push({ kind: 'emphasis', text: emStar ?? emUnder ?? '' });
    }

    at = match.index + match[0].length;
  }

  if (at < line.length) {
    spans.push(text(line.slice(at)));
  }

  return spans.length === 0 ? [text('')] : spans;
}

function cellsOf(line: string): readonly string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function headingLevel(hashes: string): HeadingLevel {
  return Math.min(hashes.length, 6) as HeadingLevel;
}

/**
 * Markdown to blocks, line by line.
 *
 * Deliberately forgiving in one direction only: **anything outside the subset
 * becomes paragraph text rather than being dropped.** A report is something a
 * player paid for, so a construct we do not draw still has to be readable — and
 * a parser whose default is "show it as text" can never hide part of the report
 * by failing to recognise it.
 */
export function parseReport(markdown: string): readonly ReportBlock[] {
  const lines = markdown.replaceAll('\r\n', '\n').replaceAll('\r', '\n').split('\n');
  const blocks: ReportBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    if (FENCE.test(line)) {
      const body: string[] = [];
      index += 1;
      // An unterminated fence takes the rest of the report. That is still text
      // in a code block, so nothing is lost and nothing is markup.
      while (index < lines.length && !FENCE.test(lines[index] ?? '')) {
        body.push(lines[index] ?? '');
        index += 1;
      }
      index += 1;
      // Trailing blank lines go: an unterminated fence runs to the end of the
      // report, and the file's own last newline is not part of the code.
      blocks.push({ kind: 'code', text: body.join('\n').replace(/\n+$/, '') });
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading !== null) {
      blocks.push({
        kind: 'heading',
        level: headingLevel(heading[1] ?? '#'),
        spans: parseInline((heading[2] ?? '').replace(/\s+#*\s*$/, '')),
      });
      index += 1;
      continue;
    }

    const next = lines[index + 1] ?? '';
    if (line.includes('|') && TABLE_RULE.test(next) && next.includes('-')) {
      const header = cellsOf(line).map(parseInline);
      index += 2;
      const rows: Spans[][] = [];
      while (index < lines.length) {
        const row = lines[index] ?? '';
        if (row.trim() === '' || !row.includes('|')) break;
        // A row with fewer or more cells than the header is kept as it came.
        // Padding it would invent a cell; dropping it would hide a figure.
        rows.push(cellsOf(row).map(parseInline));
        index += 1;
      }
      blocks.push({ kind: 'table', header, rows });
      continue;
    }

    const bullet = BULLET.exec(line);
    const numbered = bullet === null ? NUMBERED.exec(line) : null;
    if (bullet !== null || numbered !== null) {
      const ordered = bullet === null;
      const items: Spans[] = [];
      while (index < lines.length) {
        const item = lines[index] ?? '';
        const match = ordered ? NUMBERED.exec(item) : BULLET.exec(item);
        if (match === null) break;
        items.push(parseInline(match[1] ?? ''));
        index += 1;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    // Everything else, including a raw HTML block and anything the subset does
    // not name. Soft-wrapped lines join as markdown joins them.
    const paragraph: string[] = [];
    while (index < lines.length) {
      const candidate = lines[index] ?? '';
      if (
        candidate.trim() === '' ||
        FENCE.test(candidate) ||
        HEADING.test(candidate) ||
        BULLET.test(candidate) ||
        NUMBERED.test(candidate)
      ) {
        break;
      }
      paragraph.push(candidate.trim());
      index += 1;
    }
    blocks.push({ kind: 'paragraph', spans: parseInline(paragraph.join(' ')) });
  }

  return blocks;
}

/**
 * The only part of this module that touches a document.
 *
 * The document is passed in rather than reached for, so the builder is a
 * function of its inputs and a test says which document it drew into. Every
 * string arrives through `createTextNode`; there is no branch here that takes a
 * string and asks a parser to make nodes out of it.
 */
export type NodeMaker = Pick<
  Document,
  'createElement' | 'createTextNode' | 'createDocumentFragment'
>;

function appendSpans(doc: NodeMaker, parent: Element, spans: Spans): void {
  for (const span of spans) {
    if (span.kind === 'text') {
      parent.appendChild(doc.createTextNode(span.text));
      continue;
    }

    const tag = span.kind === 'strong' ? 'strong' : span.kind === 'emphasis' ? 'em' : 'code';
    const element = doc.createElement(tag);
    element.textContent = span.text;
    parent.appendChild(element);
  }
}

function cellInto(doc: NodeMaker, row: Element, tag: 'th' | 'td', spans: Spans): void {
  const cell = doc.createElement(tag);
  appendSpans(doc, cell, spans);
  row.appendChild(cell);
}

/** Blocks to nodes. Nothing else in the panel renders report content. */
export function buildReport(doc: NodeMaker, blocks: readonly ReportBlock[]): DocumentFragment {
  const fragment = doc.createDocumentFragment();

  for (const block of blocks) {
    if (block.kind === 'heading') {
      const heading = doc.createElement(`h${block.level}`);
      appendSpans(doc, heading, block.spans);
      fragment.appendChild(heading);
      continue;
    }

    if (block.kind === 'paragraph') {
      const paragraph = doc.createElement('p');
      appendSpans(doc, paragraph, block.spans);
      fragment.appendChild(paragraph);
      continue;
    }

    if (block.kind === 'list') {
      const list = doc.createElement(block.ordered ? 'ol' : 'ul');
      for (const item of block.items) {
        const entry = doc.createElement('li');
        appendSpans(doc, entry, item);
        list.appendChild(entry);
      }
      fragment.appendChild(list);
      continue;
    }

    if (block.kind === 'code') {
      const pre = doc.createElement('pre');
      const code = doc.createElement('code');
      code.textContent = block.text;
      pre.appendChild(code);
      fragment.appendChild(pre);
      continue;
    }

    const table = doc.createElement('table');
    const head = doc.createElement('thead');
    const headRow = doc.createElement('tr');
    for (const cell of block.header) cellInto(doc, headRow, 'th', cell);
    head.appendChild(headRow);
    table.appendChild(head);

    const body = doc.createElement('tbody');
    for (const row of block.rows) {
      const tableRow = doc.createElement('tr');
      for (const cell of row) cellInto(doc, tableRow, 'td', cell);
      body.appendChild(tableRow);
    }
    table.appendChild(body);
    fragment.appendChild(table);
  }

  return fragment;
}
