import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeHtml,
  sanitizeUrl,
  formatHtml,
  buildStandaloneHtmlDocument,
} from '../src/core/sanitizer.js';

describe('sanitizeUrl', () => {
  it('allows safe protocols and relative paths', () => {
    assert.equal(sanitizeUrl('https://example.com/docs'), 'https://example.com/docs');
    assert.equal(sanitizeUrl('http://localhost:3000'), 'http://localhost:3000');
    assert.equal(sanitizeUrl('mailto:team@example.com'), 'mailto:team@example.com');
    assert.equal(sanitizeUrl('/guide/intro'), '/guide/intro');
    assert.equal(sanitizeUrl('#section-1'), '#section-1');
  });

  it('normalizes bare domains to https', () => {
    assert.equal(sanitizeUrl('example.com/path'), 'https://example.com/path');
  });

  it('rejects dangerous or invalid URLs', () => {
    assert.equal(sanitizeUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeUrl('  JaVaScRiPt:alert(1)'), null);
    assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeUrl('vbscript:msgbox(1)'), null);
    assert.equal(sanitizeUrl('//evil.example.com'), null);
    assert.equal(sanitizeUrl('   '), null);
  });
});

describe('sanitizeHtml', () => {
  it('removes script, style, iframe, and inline event handlers', () => {
    const dirty =
      '<p onclick="alert(1)">Hello</p><script>evil()</script><style>body{display:none}</style><iframe src="https://evil.com"></iframe>';
    assert.equal(sanitizeHtml(dirty), '<p>Hello</p>');
  });

  it('normalizes legacy formatting tags to semantic tags', () => {
    const input = '<p><b>Bold</b> <i>Italic</i> <del>Del</del> <strike>Strike</strike></p><h4>Sub</h4>';
    assert.equal(
      sanitizeHtml(input),
      '<p><strong>Bold</strong> <em>Italic</em> <s>Del</s> <s>Strike</s></p><h3>Sub</h3>'
    );
  });

  it('preserves safe text-align styles while stripping unsafe styles', () => {
    const input = '<p style="color: red; text-align: center; position: fixed">Centered</p>';
    assert.equal(sanitizeHtml(input), '<p style="text-align: center">Centered</p>');
  });

  it('sanitizes links and adds rel="noopener noreferrer" for target="_blank"', () => {
    const safeLink = '<a href="https://example.com" target="_blank" onclick="steal()">Link</a>';
    assert.equal(
      sanitizeHtml(safeLink),
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">Link</a>'
    );

    const badLink = '<a href="javascript:alert(1)">Click me</a>';
    assert.equal(sanitizeHtml(badLink), 'Click me');
  });

  it('pretty-prints HTML while preserving whitespace inside <pre><code>', () => {
    const input = '<h1>Title</h1><pre><code>const a = 1;\n  const b = 2;</code></pre>';
    const formatted = formatHtml(input);
    assert.equal(formatted, '<h1>Title</h1>\n<pre><code>const a = 1;\n  const b = 2;</code></pre>');
  });

  it('builds a standalone HTML document with escaped title', () => {
    const doc = buildStandaloneHtmlDocument({
      title: 'Test <script>Title</script>',
      html: '<p>Body</p>',
    });
    assert.match(doc, /<!DOCTYPE html>/);
    assert.match(doc, /<title>Test &lt;script&gt;Title&lt;\/script&gt;<\/title>/);
    assert.match(doc, /<p>Body<\/p>/);
  });
});
