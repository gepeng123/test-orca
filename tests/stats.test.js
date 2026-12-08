import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeDocumentStats } from '../src/core/stats.js';

describe('computeDocumentStats', () => {
  it('returns zero counts for empty or blank HTML', () => {
    assert.deepEqual(computeDocumentStats(''), {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingTimeMinutes: 0,
    });
    assert.deepEqual(computeDocumentStats('<p><br></p>   '), {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingTimeMinutes: 0,
    });
  });

  it('counts English words, characters, and paragraphs accurately', () => {
    const html = '<h1>Hello World</h1><p>This is a rich text editor.</p>';
    const stats = computeDocumentStats(html);
    assert.equal(stats.words, 8);
    assert.equal(stats.paragraphs, 2);
    assert.equal(stats.characters, 'Hello World'.length + 'This is a rich text editor.'.length);
    assert.equal(stats.charactersNoSpaces, 'HelloWorldThisisarichtexteditor.'.length);
    assert.equal(stats.readingTimeMinutes, 1);
  });

  it('counts CJK characters and mixed Chinese/English words accurately', () => {
    const html = '<p>你好世界 Hello 2026</p>';
    const stats = computeDocumentStats(html);
    // 4 CJK chars + 2 Latin/number tokens ("Hello", "2026") = 6 words
    assert.equal(stats.words, 6);
    assert.equal(stats.paragraphs, 1);
    assert.equal(stats.readingTimeMinutes, 1);
  });

  it('scales reading time for longer documents', () => {
    const longCjk = `<p>${'中'.repeat(650)}</p>`;
    const stats = computeDocumentStats(longCjk);
    assert.equal(stats.words, 650);
    assert.equal(stats.readingTimeMinutes, 3);
  });
});
