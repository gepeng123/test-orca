/**
 * Rich text DOM formatting commands and active selection state inspection.
 */

const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'DIV', 'BLOCKQUOTE', 'PRE', 'LI']);
const ALIGNABLE_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'DIV', 'BLOCKQUOTE', 'LI']);

export function isNodeInside(root, node) {
  if (!root || !node) return false;
  return node === root || root.contains(node);
}

export function findClosestTag(root, node, tagNames) {
  const targets = new Set(
    (Array.isArray(tagNames) ? tagNames : [tagNames]).map((t) => t.toUpperCase())
  );
  let current = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  while (current && current !== root) {
    if (targets.has(current.tagName)) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

export function saveSelectionRange(editorEl) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!isNodeInside(editorEl, range.commonAncestorContainer)) return null;
  return range.cloneRange();
}

export function restoreSelectionRange(editorEl, range) {
  editorEl.focus();
  if (!range) return null;
  const sel = window.getSelection();
  if (!sel) return null;
  sel.removeAllRanges();
  sel.addRange(range);
  return range;
}

export function ensureSelectionInEditor(editorEl) {
  editorEl.focus();
  const sel = window.getSelection();
  if (!sel) return null;

  if (sel.rangeCount > 0) {
    const existing = sel.getRangeAt(0);
    if (isNodeInside(editorEl, existing.commonAncestorContainer)) {
      return existing;
    }
  }

  // Place caret at the end of editor
  if (!editorEl.firstChild) {
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    editorEl.appendChild(p);
  }
  const range = document.createRange();
  range.selectNodeContents(editorEl);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
  return range;
}

function setCaretInside(node, toEnd = true) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(!toEnd);
  sel.removeAllRanges();
  sel.addRange(range);
}

function selectNodeContents(node) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(node);
  sel.removeAllRanges();
  sel.addRange(range);
}

function unwrapElement(el) {
  const parent = el.parentNode;
  if (!parent) return null;
  let lastMoved = null;
  while (el.firstChild) {
    lastMoved = el.firstChild;
    parent.insertBefore(lastMoved, el);
  }
  parent.removeChild(el);
  return lastMoved;
}

function getDirectChildBlock(editorEl, node) {
  let current = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  while (current && current.parentElement && current.parentElement !== editorEl) {
    current = current.parentElement;
  }
  return current && current.parentElement === editorEl ? current : null;
}

export function setBlockFormat(editorEl, tagName) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  const targetTag = tagName.toLowerCase();
  const preEl = findClosestTag(editorEl, range.commonAncestorContainer, 'PRE');
  if (preEl) {
    const replacement = document.createElement(targetTag);
    replacement.textContent = preEl.textContent || '';
    preEl.replaceWith(replacement);
    setCaretInside(replacement, true);
    return;
  }

  // Format block via execCommand, then normalize if cursor was directly in editor root
  document.execCommand('formatBlock', false, `<${targetTag.toUpperCase()}>`);

  // Verify the current block actually changed (some browsers ignore <P> inside <div>)
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0) {
    const currentBlock = findClosestTag(editorEl, sel.anchorNode, ['P', 'H1', 'H2', 'H3', 'DIV']);
    if (currentBlock && currentBlock.tagName.toLowerCase() !== targetTag && currentBlock.parentElement === editorEl) {
      const next = document.createElement(targetTag);
      if (currentBlock.style.textAlign) {
        next.style.textAlign = currentBlock.style.textAlign;
      }
      while (currentBlock.firstChild) {
        next.appendChild(currentBlock.firstChild);
      }
      currentBlock.replaceWith(next);
      setCaretInside(next, true);
    }
  }
}

export function toggleInlineStyle(editorEl, commandName) {
  ensureSelectionInEditor(editorEl);
  document.execCommand(commandName, false, null);
}

export function toggleInlineCode(editorEl) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  // Do not toggle inline code when already inside a <pre> code block
  if (findClosestTag(editorEl, range.commonAncestorContainer, 'PRE')) {
    return;
  }

  const existingCode = findClosestTag(editorEl, range.commonAncestorContainer, 'CODE');
  if (existingCode) {
    const moved = unwrapElement(existingCode);
    if (moved) {
      const sel = window.getSelection();
      const nextRange = document.createRange();
      nextRange.selectNode(moved);
      nextRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    return;
  }

  const codeEl = document.createElement('code');
  if (range.collapsed) {
    codeEl.textContent = '代码';
    range.insertNode(codeEl);
    selectNodeContents(codeEl);
  } else {
    const selectedText = range.toString();
    codeEl.textContent = selectedText;
    range.deleteContents();
    range.insertNode(codeEl);
    selectNodeContents(codeEl);
  }
}

export function toggleCodeBlock(editorEl) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  const existingPre = findClosestTag(editorEl, range.commonAncestorContainer, 'PRE');
  if (existingPre) {
    const lines = (existingPre.textContent || '').split('\n');
    const fragment = document.createDocumentFragment();
    let firstP = null;
    for (const line of lines) {
      const p = document.createElement('p');
      if (line) {
        p.textContent = line;
      } else {
        p.innerHTML = '<br>';
      }
      if (!firstP) firstP = p;
      fragment.appendChild(p);
    }
    existingPre.replaceWith(fragment);
    if (firstP) setCaretInside(firstP, true);
    return;
  }

  const pre = document.createElement('pre');
  const code = document.createElement('code');

  const directBlock = getDirectChildBlock(editorEl, range.commonAncestorContainer);
  const selectedText = range.toString();

  if (!range.collapsed && selectedText) {
    code.textContent = selectedText;
    pre.appendChild(code);
    if (directBlock && directBlock.textContent?.trim() === selectedText.trim()) {
      directBlock.replaceWith(pre);
    } else {
      range.deleteContents();
      if (directBlock) {
        directBlock.insertAdjacentElement('afterend', pre);
      } else {
        editorEl.appendChild(pre);
      }
    }
  } else if (directBlock) {
    code.textContent = directBlock.textContent || '// 在此输入代码';
    pre.appendChild(code);
    directBlock.replaceWith(pre);
  } else {
    code.textContent = '// 在此输入代码';
    pre.appendChild(code);
    editorEl.appendChild(pre);
  }

  // Ensure a trailing paragraph exists if <pre> is the last element
  if (!pre.nextElementSibling) {
    const afterP = document.createElement('p');
    afterP.innerHTML = '<br>';
    pre.insertAdjacentElement('afterend', afterP);
  }

  setCaretInside(code, true);
}

export function toggleBlockquote(editorEl) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  const existingQuote = findClosestTag(editorEl, range.commonAncestorContainer, 'BLOCKQUOTE');
  if (existingQuote) {
    const firstChild = existingQuote.firstElementChild;
    unwrapElement(existingQuote);
    if (firstChild) {
      setCaretInside(firstChild, true);
    }
    return;
  }

  const directBlock = getDirectChildBlock(editorEl, range.commonAncestorContainer);
  const quote = document.createElement('blockquote');

  if (directBlock && directBlock.tagName !== 'HR') {
    const parent = directBlock.parentNode;
    parent.insertBefore(quote, directBlock);
    quote.appendChild(directBlock);
    setCaretInside(directBlock, true);
  } else {
    const p = document.createElement('p');
    p.textContent = range.toString() || '引用内容';
    quote.appendChild(p);
    range.deleteContents();
    range.insertNode(quote);
    selectNodeContents(p);
  }
}

export function toggleList(editorEl, ordered = false) {
  ensureSelectionInEditor(editorEl);
  document.execCommand(ordered ? 'insertOrderedList' : 'insertUnorderedList', false, null);
}

export function insertHorizontalRule(editorEl) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  const hr = document.createElement('hr');
  const nextP = document.createElement('p');
  nextP.innerHTML = '<br>';

  const directBlock = getDirectChildBlock(editorEl, range.commonAncestorContainer);
  if (directBlock) {
    directBlock.insertAdjacentElement('afterend', hr);
    hr.insertAdjacentElement('afterend', nextP);
  } else {
    editorEl.appendChild(hr);
    editorEl.appendChild(nextP);
  }
  setCaretInside(nextP, false);
}

export function setAlignment(editorEl, align) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  const validAligns = new Set(['left', 'center', 'right', 'justify']);
  if (!validAligns.has(align)) return;

  const blocks = new Set();

  // Collect all alignable blocks touched by selection
  const walker = document.createTreeWalker(editorEl, NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (ALIGNABLE_TAGS.has(node.tagName) && range.intersectsNode(node)) {
      // Skip wrapper if a child block inside it is also selected
      const hasAlignableChild = Array.from(node.children).some((c) => ALIGNABLE_TAGS.has(c.tagName));
      if (!hasAlignableChild) {
        blocks.add(node);
      }
    }
    node = walker.nextNode();
  }

  if (blocks.size === 0) {
    const closest = findClosestTag(editorEl, range.commonAncestorContainer, Array.from(ALIGNABLE_TAGS));
    if (closest) {
      blocks.add(closest);
    } else {
      // Wrap loose text into a <p>
      document.execCommand('formatBlock', false, '<P>');
      const sel = window.getSelection();
      const created = sel?.anchorNode ? findClosestTag(editorEl, sel.anchorNode, 'P') : null;
      if (created) blocks.add(created);
    }
  }

  for (const block of blocks) {
    block.style.textAlign = align === 'left' ? '' : align;
  }
}

export function getLinkContext(editorEl, range) {
  const activeRange = range || saveSelectionRange(editorEl);
  if (!activeRange) {
    return { existingLink: null, text: '', url: '', openInNewTab: true };
  }
  const existingLink = findClosestTag(editorEl, activeRange.commonAncestorContainer, 'A');
  if (existingLink) {
    return {
      existingLink,
      text: existingLink.textContent || '',
      url: existingLink.getAttribute('href') || '',
      openInNewTab: existingLink.getAttribute('target') === '_blank',
    };
  }
  return {
    existingLink: null,
    text: activeRange.toString(),
    url: '',
    openInNewTab: true,
  };
}

export function applyLink(editorEl, savedRange, { url, text, openInNewTab }) {
  const range = restoreSelectionRange(editorEl, savedRange) || ensureSelectionInEditor(editorEl);
  if (!range) return;

  const existingLink = findClosestTag(editorEl, range.commonAncestorContainer, 'A');
  const displayText = (text || '').trim() || url;

  if (existingLink) {
    existingLink.setAttribute('href', url);
    existingLink.textContent = displayText;
    if (openInNewTab) {
      existingLink.setAttribute('target', '_blank');
      existingLink.setAttribute('rel', 'noopener noreferrer');
    } else {
      existingLink.removeAttribute('target');
      existingLink.removeAttribute('rel');
    }
    setCaretInside(existingLink, true);
    return;
  }

  const anchor = document.createElement('a');
  anchor.setAttribute('href', url);
  anchor.textContent = displayText;
  if (openInNewTab) {
    anchor.setAttribute('target', '_blank');
    anchor.setAttribute('rel', 'noopener noreferrer');
  }

  range.deleteContents();
  range.insertNode(anchor);

  // Move caret right after the link so user can keep typing outside
  anchor.insertAdjacentText('afterend', ' ');
  const sel = window.getSelection();
  if (sel) {
    const afterRange = document.createRange();
    if (anchor.nextSibling) {
      afterRange.setStart(anchor.nextSibling, 1);
      afterRange.collapse(true);
    } else {
      afterRange.setStartAfter(anchor);
      afterRange.collapse(true);
    }
    sel.removeAllRanges();
    sel.addRange(afterRange);
  }
}

export function removeLink(editorEl, savedRange) {
  const range = restoreSelectionRange(editorEl, savedRange) || ensureSelectionInEditor(editorEl);
  if (!range) return;
  const existingLink = findClosestTag(editorEl, range.commonAncestorContainer, 'A');
  if (existingLink) {
    const moved = unwrapElement(existingLink);
    if (moved) {
      const sel = window.getSelection();
      const nextRange = document.createRange();
      nextRange.selectNode(moved);
      nextRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
  }
}

export function clearFormatting(editorEl) {
  const range = ensureSelectionInEditor(editorEl);
  if (!range) return;

  // Remove standard inline formats
  document.execCommand('removeFormat', false, null);

  // Unwrap inline <code> or <a> if selection is inside one
  const codeEl = findClosestTag(editorEl, range.commonAncestorContainer, 'CODE');
  if (codeEl && !findClosestTag(editorEl, codeEl, 'PRE')) {
    unwrapElement(codeEl);
  }
  const linkEl = findClosestTag(editorEl, range.commonAncestorContainer, 'A');
  if (linkEl) {
    unwrapElement(linkEl);
  }

  // Clear alignment and reset heading to <p>
  const sel = window.getSelection();
  const focusNode = sel?.anchorNode || range.commonAncestorContainer;
  const block = findClosestTag(editorEl, focusNode, Array.from(BLOCK_TAGS));
  if (block) {
    block.style.textAlign = '';
    if (['H1', 'H2', 'H3'].includes(block.tagName)) {
      const p = document.createElement('p');
      while (block.firstChild) {
        p.appendChild(block.firstChild);
      }
      block.replaceWith(p);
      setCaretInside(p, true);
    }
  }
}

export function getActiveFormats(editorEl) {
  const defaults = {
    block: 'p',
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    inlineCode: false,
    codeBlock: false,
    blockquote: false,
    orderedList: false,
    unorderedList: false,
    link: false,
    align: 'left',
  };

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return defaults;
  const anchorNode = sel.anchorNode;
  if (!isNodeInside(editorEl, anchorNode)) return defaults;

  const state = { ...defaults };

  try {
    state.bold = document.queryCommandState('bold');
    state.italic = document.queryCommandState('italic');
    state.underline = document.queryCommandState('underline');
    state.strikethrough = document.queryCommandState('strikeThrough');
  } catch {
    // Fallback to ancestor checks below
  }

  let current = anchorNode.nodeType === Node.TEXT_NODE ? anchorNode.parentElement : anchorNode;
  let foundAlign = false;

  while (current && current !== editorEl) {
    const tag = current.tagName;
    if (tag === 'H1' || tag === 'H2' || tag === 'H3') {
      state.block = tag.toLowerCase();
    } else if (tag === 'STRONG' || tag === 'B') {
      state.bold = true;
    } else if (tag === 'EM' || tag === 'I') {
      state.italic = true;
    } else if (tag === 'U') {
      state.underline = true;
    } else if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') {
      state.strikethrough = true;
    } else if (tag === 'CODE') {
      if (current.parentElement?.tagName === 'PRE') {
        state.codeBlock = true;
      } else {
        state.inlineCode = true;
      }
    } else if (tag === 'PRE') {
      state.codeBlock = true;
    } else if (tag === 'BLOCKQUOTE') {
      state.blockquote = true;
    } else if (tag === 'OL') {
      state.orderedList = true;
    } else if (tag === 'UL') {
      state.unorderedList = true;
    } else if (tag === 'A') {
      state.link = true;
    }

    if (!foundAlign && ALIGNABLE_TAGS.has(tag) && current.style?.textAlign) {
      const alignVal = current.style.textAlign.toLowerCase();
      if (['left', 'center', 'right', 'justify'].includes(alignVal)) {
        state.align = alignVal;
        foundAlign = true;
      }
    }

    current = current.parentElement;
  }

  return state;
}
