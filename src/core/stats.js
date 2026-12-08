/**
 * Document statistics calculator supporting both CJK (Chinese/Japanese/Korean)
 * and Latin/alphanumeric text.
 */

import { parseHtml, extractPlainText } from './htmlAst.js';

// CJK Unified Ideographs + Extensions + Kana + Hangul
const CJK_CHAR_REGEX = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uac00-\ud7af]/g;
const LATIN_WORD_REGEX = /[a-zA-Z0-9]+(?:['’-][a-zA-Z0-9]+)*/g;

/**
 * Computes word, character, paragraph, and reading time statistics from HTML or plain text.
 */
export function computeDocumentStats(html) {
  if (!html || typeof html !== 'string') {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingTimeMinutes: 0,
    };
  }

  const ast = parseHtml(html);
  const rawText = extractPlainText(ast)
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n/g, '\n');

  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingTimeMinutes: 0,
    };
  }

  const lines = rawText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const normalizedSingleLine = lines.join('\n');
  const characters = normalizedSingleLine.replace(/\n/g, '').length;
  const charactersNoSpaces = normalizedSingleLine.replace(/\s+/g, '').length;

  const cjkMatches = normalizedSingleLine.match(CJK_CHAR_REGEX) || [];
  const withoutCjk = normalizedSingleLine.replace(CJK_CHAR_REGEX, ' ');
  const latinMatches = withoutCjk.match(LATIN_WORD_REGEX) || [];

  const cjkCount = cjkMatches.length;
  const latinCount = latinMatches.length;
  const words = cjkCount + latinCount;

  // Reading speed: ~300 CJK chars/min, ~200 Latin words/min
  const rawMinutes = cjkCount / 300 + latinCount / 200;
  const readingTimeMinutes = words > 0 ? Math.max(1, Math.ceil(rawMinutes)) : 0;

  return {
    words,
    characters,
    charactersNoSpaces,
    paragraphs: lines.length,
    readingTimeMinutes,
  };
}
