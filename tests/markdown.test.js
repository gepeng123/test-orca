import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown } from '../src/core/markdown.js';

describe('htmlToMarkdown', () => {
  it('converts headings, paragraphs, and inline formatting', () => {
    const html = [
      '<h1>Main Title</h1>',
      '<h2>Section</h2>',
      '<h3>Subsection</h3>',
      '<p>Hello <strong>bold</strong>, <em>italic</em>, <u>underlined</u>, and <s>struck</s>.</p>',
    ].join('');

    const expected = [
      '# Main Title',
      '',
      '## Section',
      '',
      '### Subsection',
      '',
      'Hello **bold**, *italic*, <u>underlined</u>, and ~~struck~~.',
    ].join('\n');

    assert.equal(htmlToMarkdown(html), expected);
  });

  it('handles inline code including embedded backticks', () => {
    assert.equal(
      htmlToMarkdown('<p>Run <code>npm test</code> now.</p>'),
      'Run `npm test` now.'
    );
    assert.equal(
      htmlToMarkdown('<p>Use <code>a `b` c</code> here.</p>'),
      'Use ``a `b` c`` here.'
    );
  });

  it('converts fenced code blocks with optional language', () => {
    const html = '<pre><code class="language-js">const x = 1;\nconsole.log(x);</code></pre>';
    assert.equal(htmlToMarkdown(html), '```js\nconst x = 1;\nconsole.log(x);\n```');
  });

  it('converts unordered, ordered, and nested lists', () => {
    const html = `
      <ul>
        <li>Item A<ul><li>Nested A1</li></ul></li>
        <li>Item B</li>
      </ul>
      <ol>
        <li>First</li>
        <li>Second</li>
      </ol>
    `;
    const md = htmlToMarkdown(html);
    assert.equal(
      md,
      [
        '- Item A',
        '  - Nested A1',
        '- Item B',
        '',
        '1. First',
        '2. Second',
      ].join('\n')
    );
  });

  it('converts blockquotes, horizontal rules, and links', () => {
    const html =
      '<blockquote><p>Quoted text</p></blockquote><hr><p>Visit <a href="https://example.com">Example</a></p>';
    assert.equal(
      htmlToMarkdown(html),
      '> Quoted text\n\n---\n\nVisit [Example](https://example.com)'
    );
  });

  it('sanitizes unsafe HTML before converting to Markdown', () => {
    const html = '<p>Safe</p><script>alert("xss")</script><a href="javascript:alert(1)">Bad</a>';
    assert.equal(htmlToMarkdown(html), 'Safe\n\nBad');
  });
});
