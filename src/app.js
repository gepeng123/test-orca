/**
 * Main browser application controller for Orca Rich Text Editor.
 */

import { sanitizeHtml, formatHtml, buildStandaloneHtmlDocument } from './core/sanitizer.js';
import { htmlToMarkdown } from './core/markdown.js';
import { computeDocumentStats } from './core/stats.js';
import { HistoryManager } from './core/history.js';
import { StorageManager } from './core/storage.js';
import { SAMPLE_TITLE, SAMPLE_HTML } from './core/sampleContent.js';
import { ICONS } from './ui/icons.js';
import {
  saveSelectionRange,
  setBlockFormat,
  toggleInlineStyle,
  toggleInlineCode,
  toggleCodeBlock,
  toggleBlockquote,
  toggleList,
  insertHorizontalRule,
  setAlignment,
  getLinkContext,
  applyLink,
  removeLink,
  clearFormatting,
  getActiveFormats,
  findClosestTag,
} from './ui/commands.js';
import { DialogController } from './ui/dialogs.js';

const BLOCK_LABELS = {
  p: '正文',
  h1: '标题 1 (H1)',
  h2: '标题 2 (H2)',
  h3: '标题 3 (H3)',
};

class RichTextEditorApp {
  constructor() {
    this.storage = new StorageManager();
    this.history = new HistoryManager({ maxSize: 120, coalesceMs: 650 });
    this.dialogs = new DialogController();

    this.viewMode = 'visual'; // 'visual' | 'split' | 'html' | 'markdown'
    this.sourceTab = 'html'; // 'html' | 'markdown'
    this._saveTimer = null;
    this._isApplyingHistory = false;
    this._openMenuEl = null;

    this._queryDom();
    this._injectIcons();
    this._initTheme();
    this._loadInitialDocument();
    this._bindEvents();
    this._syncAllViews();
    this._updateBackupMeta();
  }

  _queryDom() {
    this.titleInput = document.getElementById('doc-title');
    this.saveStatus = document.getElementById('save-status');
    this.toolbar = document.getElementById('editor-toolbar');
    this.blockSelect = document.getElementById('block-format-select');
    this.workspace = document.getElementById('workspace');
    this.editorPane = document.getElementById('editor-pane');
    this.sourcePane = document.getElementById('source-pane');
    this.editor = document.getElementById('editor');

    this.sourceHtml = document.getElementById('source-html');
    this.sourceMarkdown = document.getElementById('source-markdown');
    this.btnApplyHtml = document.getElementById('btn-apply-html');
    this.btnCopySource = document.getElementById('btn-copy-source');
    this.btnDownloadSource = document.getElementById('btn-download-source');

    this.btnSaveSnapshot = document.getElementById('btn-save-snapshot');
    this.btnRestoreMenu = document.getElementById('btn-restore-menu');
    this.btnExportMenu = document.getElementById('btn-export-menu');
    this.btnShortcuts = document.getElementById('btn-shortcuts');
    this.btnTheme = document.getElementById('btn-theme');

    this.menuRestore = document.getElementById('menu-restore');
    this.menuExport = document.getElementById('menu-export');
    this.backupMeta = document.getElementById('backup-meta');

    this.statWords = document.getElementById('stat-words');
    this.statChars = document.getElementById('stat-chars');
    this.statCharsNoSpace = document.getElementById('stat-chars-no-space');
    this.statParagraphs = document.getElementById('stat-paragraphs');
    this.statReading = document.getElementById('stat-reading');
    this.activeBlockIndicator = document.getElementById('active-block-indicator');

    this.segButtons = Array.from(document.querySelectorAll('.seg-btn'));
    this.sourceTabButtons = Array.from(document.querySelectorAll('.source-tab'));
    this.toolbarButtons = Array.from(document.querySelectorAll('.tb-btn[data-cmd]'));
  }

  _injectIcons() {
    for (const btn of this.toolbarButtons) {
      const cmd = btn.dataset.cmd;
      if (ICONS[cmd]) {
        btn.innerHTML = ICONS[cmd];
      }
    }
    this.btnShortcuts.innerHTML = ICONS.shortcuts;
  }

  _initTheme() {
    const saved = this.storage.loadTheme();
    const theme = saved || 'light';
    this._applyTheme(theme);
  }

  _applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    this.btnTheme.innerHTML = theme === 'dark' ? ICONS.sun : ICONS.moon;
    this.storage.saveTheme(theme);
  }

  _loadInitialDocument() {
    const saved = this.storage.loadDocument();
    if (saved) {
      this.titleInput.value = saved.title;
      this.editor.innerHTML = sanitizeHtml(saved.html) || '<p><br></p>';
      this._setSaveStatus(saved.updatedAt ? `已恢复上次自动保存 (${this._formatTime(saved.updatedAt)})` : '已从本地恢复');
    } else {
      this.titleInput.value = SAMPLE_TITLE;
      this.editor.innerHTML = sanitizeHtml(SAMPLE_HTML);
      this._setSaveStatus('已加载示例文档');
    }

    this.history.reset({
      title: this.titleInput.value,
      html: this._getCleanHtml(),
    });
  }

  _bindEvents() {
    // View mode switcher
    this.segButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setViewMode(btn.dataset.view);
      });
    });

    // Source sub-tabs
    this.sourceTabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setSourceTab(btn.dataset.sourceTab);
      });
    });

    // Prevent toolbar clicks from stealing editor focus/selection
    this.toolbar.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) {
        e.preventDefault();
      }
    });

    this.toolbarButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        this._executeToolbarCommand(btn.dataset.cmd);
      });
    });

    this.blockSelect.addEventListener('change', () => {
      setBlockFormat(this.editor, this.blockSelect.value);
      this._recordChange({ forceHistory: true });
    });

    // Editor input, paste sanitization, keyboard shortcuts
    this.editor.addEventListener('input', () => {
      if (this._isApplyingHistory) return;
      this._recordChange({ forceHistory: false });
    });

    this.editor.addEventListener('paste', (e) => {
      this._handlePaste(e);
    });

    this.editor.addEventListener('keydown', (e) => {
      this._handleEditorKeydown(e);
    });

    // Global shortcuts (Ctrl+S, Ctrl+Z/Y even outside editor focus when appropriate)
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        this._saveManualBackup();
      }
    });

    // Track active selection for toolbar highlighting
    document.addEventListener('selectionchange', () => {
      this._updateToolbarState();
    });
    this.editor.addEventListener('keyup', () => this._updateToolbarState());
    this.editor.addEventListener('mouseup', () => this._updateToolbarState());

    // Title input
    this.titleInput.addEventListener('input', () => {
      if (this._isApplyingHistory) return;
      this._recordChange({ forceHistory: false });
    });

    // Source actions
    this.btnApplyHtml.addEventListener('click', () => {
      const sanitized = sanitizeHtml(this.sourceHtml.value);
      this.editor.innerHTML = sanitized || '<p><br></p>';
      this._recordChange({ forceHistory: true });
      this.dialogs.showToast('已将安全清洗后的 HTML 应用到编辑器');
    });

    this.btnCopySource.addEventListener('click', () => {
      if (this.sourceTab === 'html') {
        this._copyText(formatHtml(this._getCleanHtml()), '已复制 HTML 源码');
      } else {
        this._copyText(htmlToMarkdown(this._getCleanHtml()), '已复制 Markdown 源码');
      }
    });

    this.btnDownloadSource.addEventListener('click', () => {
      if (this.sourceTab === 'html') {
        this._downloadHtml();
      } else {
        this._downloadMarkdown();
      }
    });

    // Header actions
    this.btnSaveSnapshot.addEventListener('click', () => this._saveManualBackup());
    this.btnShortcuts.addEventListener('click', () => this.dialogs.openShortcutsDialog());
    this.btnTheme.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme');
      this._applyTheme(current === 'dark' ? 'light' : 'dark');
    });

    // Dropdown menus
    this.btnRestoreMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleMenu(this.menuRestore, this.btnRestoreMenu);
    });
    this.btnExportMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggleMenu(this.menuExport, this.btnExportMenu);
    });

    document.addEventListener('click', (e) => {
      if (this._openMenuEl && !this._openMenuEl.contains(e.target)) {
        this._closeMenus();
      }
    });

    window.addEventListener('resize', () => this._closeMenus());

    this.menuRestore.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      this._closeMenus();
      this._handleMenuAction(item.dataset.action);
    });

    this.menuExport.addEventListener('click', (e) => {
      const item = e.target.closest('[data-action]');
      if (!item) return;
      this._closeMenus();
      this._handleMenuAction(item.dataset.action);
    });
  }

  _toggleMenu(menuEl, triggerBtn) {
    if (this._openMenuEl === menuEl) {
      this._closeMenus();
      return;
    }
    this._closeMenus();
    this._updateBackupMeta();

    const rect = triggerBtn.getBoundingClientRect();
    menuEl.classList.remove('hidden');
    const menuWidth = menuEl.offsetWidth || 240;
    const left = Math.min(Math.max(8, rect.right - menuWidth), window.innerWidth - menuWidth - 8);
    menuEl.style.top = `${rect.bottom + 6}px`;
    menuEl.style.left = `${left}px`;

    triggerBtn.setAttribute('aria-expanded', 'true');
    this._openMenuEl = menuEl;
  }

  _closeMenus() {
    this.menuRestore.classList.add('hidden');
    this.menuExport.classList.add('hidden');
    this.btnRestoreMenu.setAttribute('aria-expanded', 'false');
    this.btnExportMenu.setAttribute('aria-expanded', 'false');
    this._openMenuEl = null;
  }

  async _handleMenuAction(action) {
    switch (action) {
      case 'copy-html':
        this._copyText(formatHtml(this._getCleanHtml()), '已复制 HTML 源码');
        break;
      case 'copy-markdown':
        this._copyText(htmlToMarkdown(this._getCleanHtml()), '已复制 Markdown 源码');
        break;
      case 'download-html':
        this._downloadHtml();
        break;
      case 'download-markdown':
        this._downloadMarkdown();
        break;
      case 'restore-backup': {
        const backup = this.storage.loadBackup();
        if (!backup) {
          this.dialogs.showToast('当前没有已保存的手动快照，请先点击“保存快照”');
          return;
        }
        const ok = await this.dialogs.openConfirmDialog({
          title: '恢复手动快照',
          message: `确定要恢复保存于 ${this._formatTime(backup.savedAt)} 的快照吗？当前内容可通过撤销找回。`,
          confirmText: '确认恢复',
        });
        if (!ok) return;
        this.titleInput.value = backup.title;
        this.editor.innerHTML = sanitizeHtml(backup.html) || '<p><br></p>';
        this._recordChange({ forceHistory: true });
        this.dialogs.showToast('已恢复手动快照');
        break;
      }
      case 'restore-sample': {
        const ok = await this.dialogs.openConfirmDialog({
          title: '恢复示例文档',
          message: '确定要用内置示例文档替换当前编辑内容吗？你仍可以使用撤销恢复。',
          confirmText: '恢复示例',
        });
        if (!ok) return;
        this.titleInput.value = SAMPLE_TITLE;
        this.editor.innerHTML = sanitizeHtml(SAMPLE_HTML);
        this._recordChange({ forceHistory: true });
        this.dialogs.showToast('已恢复示例文档');
        break;
      }
      case 'reset-document': {
        const ok = await this.dialogs.openConfirmDialog({
          title: '清空并重置文档',
          message: '确定要清空当前文档内容并清除本地自动保存缓存吗？清空后仍可在本次会话中按 Ctrl+Z 撤销。',
          confirmText: '确认清空',
        });
        if (!ok) return;
        this.storage.clearDocument();
        this.titleInput.value = '';
        this.editor.innerHTML = '<p><br></p>';
        this._recordChange({ forceHistory: true, skipAutosave: true });
        this._setSaveStatus('已清空重置');
        this.dialogs.showToast('文档已清空并重置');
        break;
      }
      default:
        break;
    }
  }

  async _executeToolbarCommand(cmd) {
    switch (cmd) {
      case 'undo':
        this._undo();
        return;
      case 'redo':
        this._redo();
        return;
      case 'bold':
        toggleInlineStyle(this.editor, 'bold');
        break;
      case 'italic':
        toggleInlineStyle(this.editor, 'italic');
        break;
      case 'underline':
        toggleInlineStyle(this.editor, 'underline');
        break;
      case 'strikethrough':
        toggleInlineStyle(this.editor, 'strikeThrough');
        break;
      case 'inlineCode':
        toggleInlineCode(this.editor);
        break;
      case 'codeBlock':
        toggleCodeBlock(this.editor);
        break;
      case 'blockquote':
        toggleBlockquote(this.editor);
        break;
      case 'unorderedList':
        toggleList(this.editor, false);
        break;
      case 'orderedList':
        toggleList(this.editor, true);
        break;
      case 'hr':
        insertHorizontalRule(this.editor);
        break;
      case 'alignLeft':
        setAlignment(this.editor, 'left');
        break;
      case 'alignCenter':
        setAlignment(this.editor, 'center');
        break;
      case 'alignRight':
        setAlignment(this.editor, 'right');
        break;
      case 'alignJustify':
        setAlignment(this.editor, 'justify');
        break;
      case 'link': {
        await this._openLinkWorkflow();
        return;
      }
      case 'clearFormat':
        clearFormatting(this.editor);
        break;
      default:
        return;
    }

    this._recordChange({ forceHistory: true });
  }

  async _openLinkWorkflow() {
    const savedRange = saveSelectionRange(this.editor);
    const ctx = getLinkContext(this.editor, savedRange);

    const result = await this.dialogs.openLinkDialog({
      isEdit: Boolean(ctx.existingLink),
      text: ctx.text,
      url: ctx.url,
      openInNewTab: ctx.openInNewTab,
    });

    if (!result) return;

    if (result.action === 'unlink') {
      removeLink(this.editor, savedRange);
      this._recordChange({ forceHistory: true });
      this.dialogs.showToast('已移除链接');
      return;
    }

    if (result.action === 'save') {
      applyLink(this.editor, savedRange, result);
      this._recordChange({ forceHistory: true });
      this.dialogs.showToast(ctx.existingLink ? '链接已更新' : '链接已插入');
    }
  }

  _handleEditorKeydown(e) {
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    // Tab inside <pre> inserts 2 spaces instead of leaving editor
    if (e.key === 'Tab') {
      const sel = window.getSelection();
      const inPre = sel?.anchorNode && findClosestTag(this.editor, sel.anchorNode, 'PRE');
      if (inPre) {
        e.preventDefault();
        document.execCommand('insertText', false, '  ');
        this._recordChange({ forceHistory: false });
        return;
      }
    }

    // Enter inside <pre> inserts newline instead of splitting <pre>
    if (e.key === 'Enter' && !e.shiftKey) {
      const sel = window.getSelection();
      const inPre = sel?.anchorNode && findClosestTag(this.editor, sel.anchorNode, 'PRE');
      if (inPre) {
        e.preventDefault();
        document.execCommand('insertText', false, '\n');
        this._recordChange({ forceHistory: false });
        return;
      }
    }

    if (!mod) return;

    // Undo / Redo
    if (key === 'z' && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      this._undo();
      return;
    }
    if ((key === 'y' && !e.shiftKey) || (key === 'z' && e.shiftKey)) {
      e.preventDefault();
      this._redo();
      return;
    }

    // Inline formatting shortcuts
    if (!e.shiftKey && !e.altKey) {
      if (key === 'b') {
        e.preventDefault();
        this._executeToolbarCommand('bold');
      } else if (key === 'i') {
        e.preventDefault();
        this._executeToolbarCommand('italic');
      } else if (key === 'u') {
        e.preventDefault();
        this._executeToolbarCommand('underline');
      } else if (key === 'e') {
        e.preventDefault();
        this._executeToolbarCommand('inlineCode');
      } else if (key === 'k') {
        e.preventDefault();
        this._executeToolbarCommand('link');
      } else if (e.key === '\\') {
        e.preventDefault();
        this._executeToolbarCommand('clearFormat');
      }
      return;
    }

    // Ctrl+Shift shortcuts
    if (e.shiftKey && !e.altKey) {
      if (key === 'x') {
        e.preventDefault();
        this._executeToolbarCommand('strikethrough');
      } else if (key === 'c') {
        e.preventDefault();
        this._executeToolbarCommand('codeBlock');
      } else if (key === 'q') {
        e.preventDefault();
        this._executeToolbarCommand('blockquote');
      } else if (key === 'h') {
        e.preventDefault();
        this._executeToolbarCommand('hr');
      } else if (e.code === 'Digit7') {
        e.preventDefault();
        this._executeToolbarCommand('orderedList');
      } else if (e.code === 'Digit8') {
        e.preventDefault();
        this._executeToolbarCommand('unorderedList');
      }
      return;
    }

    // Ctrl+Alt+1/2/3/0 for headings / paragraph
    if (e.altKey && !e.shiftKey) {
      const map = { Digit1: 'h1', Digit2: 'h2', Digit3: 'h3', Digit0: 'p' };
      if (map[e.code]) {
        e.preventDefault();
        setBlockFormat(this.editor, map[e.code]);
        this._recordChange({ forceHistory: true });
      }
    }
  }

  _handlePaste(e) {
    const clipboard = e.clipboardData;
    if (!clipboard) return;
    e.preventDefault();

    const htmlData = clipboard.getData('text/html');
    const plainText = clipboard.getData('text/plain');

    if (htmlData) {
      const cleaned = sanitizeHtml(htmlData);
      document.execCommand('insertHTML', false, cleaned);
    } else if (plainText) {
      document.execCommand('insertText', false, plainText);
    }
    this._recordChange({ forceHistory: true });
  }

  _undo() {
    const prev = this.history.undo();
    if (!prev) return;
    this._applySnapshot(prev);
  }

  _redo() {
    const next = this.history.redo();
    if (!next) return;
    this._applySnapshot(next);
  }

  _applySnapshot(snapshot) {
    this._isApplyingHistory = true;
    this.titleInput.value = snapshot.title;
    this.editor.innerHTML = snapshot.html || '<p><br></p>';
    this._isApplyingHistory = false;
    this._syncAllViews();
    this._scheduleAutosave();
  }

  _getCleanHtml() {
    const raw = this.editor.innerHTML;
    // Treat empty placeholder paragraph as empty document
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed === '<br>' || trimmed === '<p><br></p>') {
      return '';
    }
    return sanitizeHtml(raw);
  }

  _recordChange({ forceHistory = false, skipAutosave = false } = {}) {
    const cleanHtml = this._getCleanHtml();
    this.history.push(
      {
        title: this.titleInput.value,
        html: cleanHtml,
      },
      { force: forceHistory }
    );
    this._syncAllViews();
    if (!skipAutosave) {
      this._scheduleAutosave();
    }
  }

  _scheduleAutosave() {
    this.saveStatus.classList.add('unsaved');
    this.saveStatus.textContent = '正在保存...';
    if (this._saveTimer) {
      window.clearTimeout(this._saveTimer);
    }
    this._saveTimer = window.setTimeout(() => {
      const saved = this.storage.saveDocument({
        title: this.titleInput.value,
        html: this._getCleanHtml(),
      });
      if (saved) {
        this._setSaveStatus(`已自动保存 ${this._formatTime(saved.updatedAt)}`);
      } else {
        this._setSaveStatus('本地存储不可用');
      }
    }, 350);
  }

  _saveManualBackup() {
    const payload = {
      title: this.titleInput.value,
      html: this._getCleanHtml(),
    };
    this.storage.saveDocument(payload);
    const backup = this.storage.saveBackup(payload);
    if (backup) {
      this._setSaveStatus(`已保存快照 ${this._formatTime(backup.savedAt)}`);
      this._updateBackupMeta();
      this.dialogs.showToast('已保存当前内容为本地快照');
    } else {
      this.dialogs.showToast('保存失败：浏览器禁用了本地存储');
    }
  }

  _updateBackupMeta() {
    const backup = this.storage.loadBackup();
    if (backup && backup.savedAt) {
      this.backupMeta.textContent = `上次保存：${this._formatTime(backup.savedAt)}`;
    } else {
      this.backupMeta.textContent = '暂无手动快照';
    }
  }

  _setSaveStatus(text) {
    this.saveStatus.classList.remove('unsaved');
    this.saveStatus.textContent = text;
  }

  _formatTime(isoString) {
    try {
      const date = new Date(isoString);
      return date.toLocaleTimeString('zh-CN', { hour12: false });
    } catch {
      return '';
    }
  }

  setViewMode(mode) {
    if (!['visual', 'split', 'html', 'markdown'].includes(mode)) return;
    this.viewMode = mode;
    this.workspace.setAttribute('data-view', mode);

    this.segButtons.forEach((btn) => {
      const active = btn.dataset.view === mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const showEditor = mode === 'visual' || mode === 'split';
    const showSource = mode === 'split' || mode === 'html' || mode === 'markdown';

    this.editorPane.classList.toggle('hidden', !showEditor);
    this.sourcePane.classList.toggle('hidden', !showSource);
    this.toolbar.classList.toggle('disabled', !showEditor);

    if (mode === 'html') {
      this.setSourceTab('html');
    } else if (mode === 'markdown') {
      this.setSourceTab('markdown');
    }

    this._syncSourceViews();
  }

  setSourceTab(tab) {
    if (tab !== 'html' && tab !== 'markdown') return;
    this.sourceTab = tab;

    this.sourceTabButtons.forEach((btn) => {
      const active = btn.dataset.sourceTab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.sourceHtml.classList.toggle('hidden', tab !== 'html');
    this.sourceMarkdown.classList.toggle('hidden', tab !== 'markdown');
    this.btnApplyHtml.classList.toggle('hidden', tab !== 'html');
    this._syncSourceViews();
  }

  _syncAllViews() {
    this._updateEmptyState();
    this._updateStats();
    this._updateToolbarState();
    this._syncSourceViews();
  }

  _updateEmptyState() {
    const cleanHtml = this._getCleanHtml();
    const isEmpty = cleanHtml === '' || this.editor.textContent.trim() === '';
    this.editor.classList.toggle('is-empty', isEmpty);
  }

  _syncSourceViews() {
    const cleanHtml = this._getCleanHtml();
    if (document.activeElement !== this.sourceHtml) {
      this.sourceHtml.value = formatHtml(cleanHtml);
    }
    this.sourceMarkdown.value = htmlToMarkdown(cleanHtml);
  }

  _updateStats() {
    const stats = computeDocumentStats(this._getCleanHtml());
    this.statWords.textContent = String(stats.words);
    this.statChars.textContent = String(stats.characters);
    this.statCharsNoSpace.textContent = String(stats.charactersNoSpaces);
    this.statParagraphs.textContent = String(stats.paragraphs);
    this.statReading.textContent =
      stats.readingTimeMinutes === 0 ? '0 分钟' : `约 ${stats.readingTimeMinutes} 分钟`;
  }

  _updateToolbarState() {
    const formats = getActiveFormats(this.editor);

    this.blockSelect.value = formats.block;
    this.activeBlockIndicator.textContent = formats.codeBlock
      ? '代码块'
      : formats.blockquote
        ? '引用块'
        : BLOCK_LABELS[formats.block] || '正文';

    const activeMap = {
      bold: formats.bold,
      italic: formats.italic,
      underline: formats.underline,
      strikethrough: formats.strikethrough,
      inlineCode: formats.inlineCode,
      codeBlock: formats.codeBlock,
      blockquote: formats.blockquote,
      orderedList: formats.orderedList,
      unorderedList: formats.unorderedList,
      link: formats.link,
      alignLeft: formats.align === 'left',
      alignCenter: formats.align === 'center',
      alignRight: formats.align === 'right',
      alignJustify: formats.align === 'justify',
    };

    for (const btn of this.toolbarButtons) {
      const cmd = btn.dataset.cmd;
      if (cmd === 'undo') {
        btn.disabled = !this.history.canUndo();
      } else if (cmd === 'redo') {
        btn.disabled = !this.history.canRedo();
      } else if (cmd in activeMap) {
        const isActive = Boolean(activeMap[cmd]);
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      }
    }
  }

  async _copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        temp.remove();
      }
      this.dialogs.showToast(successMsg);
    } catch {
      this.dialogs.showToast('复制失败，请手动选中源码复制');
    }
  }

  _slugifyFilename(title) {
    const base = (title || 'rich-text-document')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-')
      .slice(0, 60);
    return base || 'rich-text-document';
  }

  _downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  _downloadHtml() {
    const title = this.titleInput.value.trim() || '未命名文档';
    const doc = buildStandaloneHtmlDocument({
      title,
      html: this._getCleanHtml(),
    });
    this._downloadFile(doc, `${this._slugifyFilename(title)}.html`, 'text/html;charset=utf-8');
    this.dialogs.showToast('已导出 HTML 文件');
  }

  _downloadMarkdown() {
    const title = this.titleInput.value.trim() || '未命名文档';
    const md = htmlToMarkdown(this._getCleanHtml());
    this._downloadFile(md + '\n', `${this._slugifyFilename(title)}.md`, 'text/markdown;charset=utf-8');
    this.dialogs.showToast('已导出 Markdown 文件');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.__ORCA_RTE__ = new RichTextEditorApp();
});
