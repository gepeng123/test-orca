/**
 * HTML sanitizer and URL validator for rich text content.
 * Strips unsafe tags, attributes, and scripts while preserving clean semantic formatting.
 */

import { parseHtml, serializeHtml, escapeHtmlText } from './htmlAst.js';

const DROP_WITH_CONTENT_TAGS = new Set([
  'script', 'style', 'iframe', 'object', 'embed', 'applet',
  'noscript', 'template', 'svg', 'math', 'form', 'input',
  'button', 'select', 'textarea', 'meta', 'link', 'base', 'title', 'head',
]);

const TAG_NORMALIZATION = {
  b: 'strong',
  i: 'em',
  strike: 's',
  del: 's',
  h4: 'h3',
  h5: 'h3',
  h6: 'h3',
};

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'p', 'br', 'hr',
  'strong', 'em', 'u', 's',
  'code', 'pre', 'blockquote',
  'ul', 'ol', 'li', 'a', 'div', 'span',
]);

const ALIGNABLE_TAGS = new Set(['h1', 'h2', 'h3', 'p', 'div', 'blockquote', 'li']);
const ALLOWED_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);

/**
 * Validates and normalizes a hyperlink URL.
 * Returns a safe URL string or null if the URL is unsafe or invalid.
 */
export function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  // Remove control characters and surrounding whitespace
  const cleaned = rawUrl.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  if (!cleaned) return null;

  // Relative anchor or path URLs
  if (cleaned.startsWith('#') || cleaned.startsWith('/')) {
    if (cleaned.startsWith('//')) return null; // Disallow protocol-relative URLs
    return cleaned;
  }

  // Allow explicit safe protocols
  const protocolMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(cleaned);
  if (protocolMatch) {
    const protocol = protocolMatch[1].toLowerCase();
    if (protocol === 'http' || protocol === 'https' || protocol === 'mailto') {
      return cleaned;
    }
    return null;
  }

  // Bare domain like "example.com" -> normalize to https://
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(cleaned)) {
    return `https://${cleaned}`;
  }

  return null;
}

function extractSafeTextAlign(styleValue) {
  if (!styleValue || typeof styleValue !== 'string') return null;
  const declarations = styleValue.split(';');
  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim().toLowerCase().replace(/\s*!important$/, '');
    if (prop === 'text-align' && ALLOWED_ALIGNMENTS.has(val)) {
      return val;
    }
  }
  return null;
}

function sanitizeNodeList(nodes) {
  const result = [];
  for (const node of nodes) {
    const cleaned = sanitizeNode(node);
    if (Array.isArray(cleaned)) {
      result.push(...cleaned);
    } else if (cleaned) {
      result.push(cleaned);
    }
  }
  return result;
}

function sanitizeNode(node) {
  if (node.type === 'text') {
    return { type: 'text', value: node.value };
  }
  if (node.type !== 'element') {
    return null;
  }

  const rawTag = node.tag.toLowerCase();
  if (DROP_WITH_CONTENT_TAGS.has(rawTag)) {
    return null;
  }

  const tag = TAG_NORMALIZATION[rawTag] || rawTag;
  const sanitizedChildren = sanitizeNodeList(node.children || []);

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap unknown non-dangerous tags, preserving their safe children
    return sanitizedChildren;
  }

  // Drop empty <span> wrappers that carry no semantic meaning
  if (tag === 'span') {
    return sanitizedChildren;
  }

  const cleanAttrs = {};

  if (ALIGNABLE_TAGS.has(tag)) {
    const alignFromStyle = extractSafeTextAlign(node.attrs?.style);
    const alignAttr = node.attrs?.align?.toLowerCase();
    const align = alignFromStyle || (ALLOWED_ALIGNMENTS.has(alignAttr) ? alignAttr : null);
    if (align && align !== 'left') {
      cleanAttrs.style = `text-align: ${align}`;
    } else if (align === 'left' && alignFromStyle) {
      cleanAttrs.style = 'text-align: left';
    }
  }

  if (tag === 'a') {
    const safeHref = sanitizeUrl(node.attrs?.href || '');
    if (!safeHref) {
      // Unwrap invalid or dangerous links, keeping link text
      return sanitizedChildren;
    }
    cleanAttrs.href = safeHref;
    if (node.attrs?.target === '_blank') {
      cleanAttrs.target = '_blank';
      cleanAttrs.rel = 'noopener noreferrer';
    }
  }

  if (tag === 'code' && node.attrs?.class) {
    const langMatch = /\blanguage-([a-zA-Z0-9_-]+)\b/.exec(node.attrs.class);
    if (langMatch) {
      cleanAttrs.class = `language-${langMatch[1]}`;
    }
  }

  // Normalize top-level <div> without nested block elements into <p> if it only has inline content
  return {
    type: 'element',
    tag,
    attrs: cleanAttrs,
    children: sanitizedChildren,
  };
}

/**
 * Sanitizes an HTML string and returns clean HTML.
 * @param {string} html
 * @param {{ pretty?: boolean }} [options]
 * @returns {string}
 */
export function sanitizeHtml(html, options = {}) {
  if (!html || typeof html !== 'string') return '';
  const ast = parseHtml(html);
  const cleanRoot = {
    type: 'root',
    children: sanitizeNodeList(ast.children),
  };
  return serializeHtml(cleanRoot, { pretty: Boolean(options.pretty) });
}

/**
 * Pretty-prints sanitized HTML for source inspection and export.
 */
export function formatHtml(html) {
  return sanitizeHtml(html, { pretty: true });
}

/**
 * Builds a complete, standalone styled HTML file for download export.
 */
export function buildStandaloneHtmlDocument({ title = '未命名文档', html = '' }) {
  const safeTitle = escapeHtmlText(title || '未命名文档');
  const cleanBody = formatHtml(html);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${safeTitle}</title>
  <style>
    body {
      max-width: 780px;
      margin: 48px auto;
      padding: 0 24px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      line-height: 1.75;
      color: #1f2937;
      background: #ffffff;
    }
    h1, h2, h3 { color: #111827; line-height: 1.3; margin-top: 1.5em; }
    blockquote {
      margin: 1em 0;
      padding: 0.5em 1em;
      border-left: 4px solid #2563eb;
      background: #f8fafc;
      color: #475569;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      background: #f1f5f9;
      padding: 0.15em 0.4em;
      border-radius: 4px;
      font-size: 0.9em;
    }
    pre {
      background: #0f172a;
      color: #e2e8f0;
      padding: 16px;
      border-radius: 8px;
      overflow-x: auto;
    }
    pre code { background: transparent; padding: 0; color: inherit; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 1.75em 0; }
    a { color: #2563eb; }
  </style>
</head>
<body>
${cleanBody}
</body>
</html>
`;
}
