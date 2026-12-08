/**
 * Lightweight, dependency-free HTML parser and serializer.
 * Works identically in both browser and Node.js runtimes.
 */

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const RAW_TEXT_ELEMENTS = new Set(['script', 'style']);

const BLOCK_ELEMENTS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div', 'blockquote',
  'pre', 'ul', 'ol', 'li', 'hr', 'section', 'article', 'header', 'footer',
]);

const HTML_ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '\u2013',
  mdash: '\u2014',
  copy: '\u00a9',
};

export function decodeHtmlEntities(text) {
  if (!text) return '';
  return String(text).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, entity) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x'
        ? parseInt(entity.slice(2), 16)
        : parseInt(entity.slice(1), 10);
      if (!Number.isNaN(code) && code >= 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return match;
    }
    return HTML_ENTITY_MAP[entity.toLowerCase()] ?? match;
  });
}

export function escapeHtmlText(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function escapeHtmlAttr(value) {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function parseAttributes(attrString) {
  const attrs = {};
  if (!attrString) return attrs;
  const attrRegex = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = decodeHtmlEntities(rawValue);
  }
  return attrs;
}

/**
 * Parses an HTML fragment string into a lightweight AST:
 * Root: { type: 'root', children: Node[] }
 * Element: { type: 'element', tag: string, attrs: Record<string, string>, children: Node[] }
 * Text: { type: 'text', value: string }
 */
export function parseHtml(html) {
  const root = { type: 'root', children: [] };
  if (!html || typeof html !== 'string') return root;

  const stack = [root];
  let index = 0;
  const length = html.length;

  while (index < length) {
    const ltIndex = html.indexOf('<', index);

    if (ltIndex === -1) {
      const text = html.slice(index);
      if (text) {
        stack[stack.length - 1].children.push({
          type: 'text',
          value: decodeHtmlEntities(text),
        });
      }
      break;
    }

    if (ltIndex > index) {
      const text = html.slice(index, ltIndex);
      stack[stack.length - 1].children.push({
        type: 'text',
        value: decodeHtmlEntities(text),
      });
    }

    // HTML comment
    if (html.startsWith('<!--', ltIndex)) {
      const endComment = html.indexOf('-->', ltIndex + 4);
      index = endComment === -1 ? length : endComment + 3;
      continue;
    }

    // DOCTYPE or processing instruction
    if (html.startsWith('<!', ltIndex) || html.startsWith('<?', ltIndex)) {
      const gtIndex = html.indexOf('>', ltIndex + 2);
      index = gtIndex === -1 ? length : gtIndex + 1;
      continue;
    }

    // Closing tag
    if (html.startsWith('</', ltIndex)) {
      const gtIndex = html.indexOf('>', ltIndex + 2);
      if (gtIndex === -1) {
        index = length;
        break;
      }
      const closeTag = html.slice(ltIndex + 2, gtIndex).trim().toLowerCase();
      // Pop up to matching tag if found on stack
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === closeTag) {
          stack.length = i;
          break;
        }
      }
      index = gtIndex + 1;
      continue;
    }

    // Opening tag
    const tagMatch = /^<([a-zA-Z][a-zA-Z0-9:-]*)([\s\S]*?)(\/?)>/.exec(html.slice(ltIndex));
    if (!tagMatch) {
      // Stray '<' treated as text
      stack[stack.length - 1].children.push({ type: 'text', value: '<' });
      index = ltIndex + 1;
      continue;
    }

    const [fullMatch, rawTag, rawAttrs, selfClosing] = tagMatch;
    const tag = rawTag.toLowerCase();
    const attrs = parseAttributes(rawAttrs);

    // Implicitly close sibling <li> when a new <li> opens inside the same list
    if (tag === 'li' && stack[stack.length - 1].tag === 'li') {
      stack.pop();
    }
    // Implicitly close <p> when a block element opens
    if (BLOCK_ELEMENTS.has(tag) && stack[stack.length - 1].tag === 'p') {
      stack.pop();
    }

    const element = {
      type: 'element',
      tag,
      attrs,
      children: [],
    };
    stack[stack.length - 1].children.push(element);
    index = ltIndex + fullMatch.length;

    if (RAW_TEXT_ELEMENTS.has(tag) && !selfClosing) {
      const closePattern = new RegExp(`</${tag}\\s*>`, 'i');
      const remaining = html.slice(index);
      const closeMatch = closePattern.exec(remaining);
      if (closeMatch) {
        const rawContent = remaining.slice(0, closeMatch.index);
        if (rawContent) {
          element.children.push({ type: 'text', value: rawContent });
        }
        index += closeMatch.index + closeMatch[0].length;
      } else {
        index = length;
      }
      continue;
    }

    if (!selfClosing && !VOID_ELEMENTS.has(tag)) {
      stack.push(element);
    }
  }

  return root;
}

function serializeAttrs(attrs) {
  if (!attrs) return '';
  const pairs = [];
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === '') continue;
    pairs.push(`${key}="${escapeHtmlAttr(value)}"`);
  }
  return pairs.length > 0 ? ' ' + pairs.join(' ') : '';
}

function serializeNode(node, options, depth) {
  if (node.type === 'text') {
    return escapeHtmlText(node.value);
  }
  if (node.type === 'root') {
    return node.children
      .map((child) => serializeNode(child, options, depth))
      .join(options.pretty ? '\n' : '');
  }

  const { tag, attrs, children } = node;
  const attrStr = serializeAttrs(attrs);

  if (VOID_ELEMENTS.has(tag)) {
    const indent = options.pretty && BLOCK_ELEMENTS.has(tag) ? '  '.repeat(depth) : '';
    return `${indent}<${tag}${attrStr}>`;
  }

  // Preserve whitespace strictly inside <pre>
  if (tag === 'pre') {
    const inner = children
      .map((child) => serializeNode(child, { pretty: false }, 0))
      .join('');
    const indent = options.pretty ? '  '.repeat(depth) : '';
    return `${indent}<pre${attrStr}>${inner}</pre>`;
  }

  if (!options.pretty) {
    const inner = children
      .map((child) => serializeNode(child, options, depth + 1))
      .join('');
    return `<${tag}${attrStr}>${inner}</${tag}>`;
  }

  const isBlock = BLOCK_ELEMENTS.has(tag);
  const indent = isBlock ? '  '.repeat(depth) : '';
  const hasBlockChildren = children.some(
    (c) => c.type === 'element' && BLOCK_ELEMENTS.has(c.tag)
  );

  if (isBlock && hasBlockChildren) {
    const inner = children
      .map((child) => {
        if (child.type === 'text') {
          const trimmed = child.value.trim();
          return trimmed ? `${'  '.repeat(depth + 1)}${escapeHtmlText(trimmed)}` : '';
        }
        return serializeNode(child, options, depth + 1);
      })
      .filter(Boolean)
      .join('\n');
    return `${indent}<${tag}${attrStr}>\n${inner}\n${indent}</${tag}>`;
  }

  const inner = children
    .map((child) => serializeNode(child, { pretty: false }, depth + 1))
    .join('');

  return `${indent}<${tag}${attrStr}>${inner}</${tag}>`;
}

export function serializeHtml(ast, options = {}) {
  const opts = { pretty: Boolean(options.pretty) };
  if (ast.type === 'root') {
    const parts = ast.children
      .map((child) => {
        if (opts.pretty && child.type === 'text' && !child.value.trim()) {
          return '';
        }
        return serializeNode(child, opts, 0);
      })
      .filter((part) => part !== '');
    return parts.join(opts.pretty ? '\n' : '');
  }
  return serializeNode(ast, opts, 0);
}

export function extractPlainText(node) {
  if (!node) return '';
  if (typeof node === 'string') {
    return extractPlainText(parseHtml(node));
  }
  if (node.type === 'text') {
    return node.value;
  }
  if (node.type === 'element') {
    if (node.tag === 'br') return '\n';
    if (node.tag === 'hr') return '\n';
    const inner = node.children.map(extractPlainText).join('');
    if (BLOCK_ELEMENTS.has(node.tag)) {
      return inner + '\n';
    }
    return inner;
  }
  if (node.type === 'root') {
    return node.children.map(extractPlainText).join('');
  }
  return '';
}

export { VOID_ELEMENTS, BLOCK_ELEMENTS };
