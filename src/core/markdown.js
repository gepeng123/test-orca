/**
 * Pure-JS HTML-to-Markdown converter powered by the shared HTML AST.
 * Produces clean, readable GitHub-Flavored Markdown.
 */

import { parseHtml, extractPlainText } from './htmlAst.js';
import { sanitizeHtml } from './sanitizer.js';

function escapeMarkdownInline(text) {
  return text.replace(/([\\*_~`[\]])/g, '\\$1');
}

function wrapInlineCode(text) {
  const content = text.replace(/\r?\n/g, ' ');
  // Find longest consecutive backtick sequence to pick safe fence
  const matches = content.match(/`+/g);
  const maxTicks = matches ? Math.max(...matches.map((m) => m.length)) : 0;
  const fence = '`'.repeat(maxTicks + 1);
  const needsSpace = content.startsWith('`') || content.endsWith('`');
  return needsSpace ? `${fence} ${content} ${fence}` : `${fence}${content}${fence}`;
}

function formatCodeFence(codeText, language = '') {
  const normalized = codeText.replace(/\r\n/g, '\n').replace(/\n+$/, '');
  const matches = normalized.match(/`{3,}/g);
  const maxTicks = matches ? Math.max(...matches.map((m) => m.length)) : 2;
  const fence = '`'.repeat(Math.max(3, maxTicks + 1));
  return `${fence}${language}\n${normalized}\n${fence}`;
}

function renderInlineChildren(children, context) {
  return children.map((child) => renderNode(child, context)).join('');
}

function renderList(node, context) {
  const isOrdered = node.tag === 'ol';
  const depth = context.listDepth || 0;
  const indent = '  '.repeat(depth);
  let itemIndex = 1;
  const lines = [];

  for (const child of node.children || []) {
    if (child.type !== 'element' || child.tag !== 'li') continue;
    const prefix = isOrdered ? `${itemIndex++}. ` : '- ';

    const inlineParts = [];
    const nestedBlocks = [];

    for (const liChild of child.children || []) {
      if (liChild.type === 'element' && (liChild.tag === 'ul' || liChild.tag === 'ol')) {
        nestedBlocks.push(renderList(liChild, { ...context, listDepth: depth + 1 }));
      } else if (liChild.type === 'element' && (liChild.tag === 'p' || liChild.tag === 'div')) {
        const text = renderInlineChildren(liChild.children || [], context).trim();
        if (text) inlineParts.push(text);
      } else {
        inlineParts.push(renderNode(liChild, context));
      }
    }

    const head = inlineParts.join('').replace(/\s*\n\s*/g, ' ').trim();
    lines.push(`${indent}${prefix}${head}`);
    for (const nested of nestedBlocks) {
      if (nested) lines.push(nested);
    }
  }

  return lines.join('\n');
}

function renderNode(node, context = {}) {
  if (node.type === 'text') {
    if (context.inPre || context.inCode) {
      return node.value;
    }
    const normalized = node.value.replace(/\u00a0/g, ' ').replace(/[ \t\r\n]+/g, ' ');
    return escapeMarkdownInline(normalized);
  }

  if (node.type === 'root') {
    const blocks = [];
    let inlineBuffer = [];

    const flushInline = () => {
      const text = inlineBuffer.join('').trim();
      if (text) blocks.push(text);
      inlineBuffer = [];
    };

    for (const child of node.children) {
      const isBlock = child.type === 'element' && [
        'h1', 'h2', 'h3', 'p', 'div', 'blockquote', 'pre', 'ul', 'ol', 'hr',
      ].includes(child.tag);

      if (isBlock) {
        flushInline();
        const rendered = renderNode(child, context).trim();
        if (rendered) blocks.push(rendered);
      } else {
        inlineBuffer.push(renderNode(child, context));
      }
    }
    flushInline();
    return blocks.join('\n\n');
  }

  const { tag, attrs = {}, children = [] } = node;

  switch (tag) {
    case 'h1':
    case 'h2':
    case 'h3': {
      const level = Number(tag[1]);
      const content = renderInlineChildren(children, context).trim();
      return content ? `${'#'.repeat(level)} ${content}` : '';
    }

    case 'p':
    case 'div': {
      const content = renderInlineChildren(children, context).trim();
      return content;
    }

    case 'br':
      return '  \n';

    case 'hr':
      return '---';

    case 'strong':
    case 'b': {
      const inner = renderInlineChildren(children, context);
      const trimmed = inner.trim();
      if (!trimmed) return '';
      const lead = /^\s/.test(inner) ? ' ' : '';
      const trail = /\s$/.test(inner) ? ' ' : '';
      return `${lead}**${trimmed}**${trail}`;
    }

    case 'em':
    case 'i': {
      const inner = renderInlineChildren(children, context);
      const trimmed = inner.trim();
      if (!trimmed) return '';
      const lead = /^\s/.test(inner) ? ' ' : '';
      const trail = /\s$/.test(inner) ? ' ' : '';
      return `${lead}*${trimmed}*${trail}`;
    }

    case 'u': {
      const inner = renderInlineChildren(children, context).trim();
      return inner ? `<u>${inner}</u>` : '';
    }

    case 's':
    case 'del':
    case 'strike': {
      const inner = renderInlineChildren(children, context).trim();
      return inner ? `~~${inner}~~` : '';
    }

    case 'code': {
      if (context.inPre) {
        return extractPlainText(node);
      }
      const raw = extractPlainText(node);
      return raw ? wrapInlineCode(raw) : '';
    }

    case 'pre': {
      const codeChild = children.find((c) => c.type === 'element' && c.tag === 'code');
      const langClass = codeChild?.attrs?.class || '';
      const langMatch = /\blanguage-([a-zA-Z0-9_-]+)\b/.exec(langClass);
      const lang = langMatch ? langMatch[1] : '';
      const rawText = codeChild ? extractPlainText(codeChild) : extractPlainText(node);
      return formatCodeFence(rawText, lang);
    }

    case 'blockquote': {
      const innerRoot = { type: 'root', children };
      const innerMd = renderNode(innerRoot, context).trim();
      if (!innerMd) return '';
      return innerMd
        .split('\n')
        .map((line) => (line.trim() ? `> ${line}` : '>'))
        .join('\n');
    }

    case 'ul':
    case 'ol':
      return renderList(node, context);

    case 'a': {
      const href = attrs.href || '';
      const label = renderInlineChildren(children, context).trim() || href;
      if (!href) return label;
      const safeHref = href.replace(/\)/g, '%29');
      return `[${label}](${safeHref})`;
    }

    default:
      return renderInlineChildren(children, context);
  }
}

/**
 * Converts HTML string (sanitized first) into clean Markdown.
 */
export function htmlToMarkdown(html) {
  if (!html || typeof html !== 'string') return '';
  const cleanHtml = sanitizeHtml(html);
  const ast = parseHtml(cleanHtml);
  return renderNode(ast, { listDepth: 0 }).trim();
}
