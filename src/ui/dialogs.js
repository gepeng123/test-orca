/**
 * Accessible in-app dialogs (Link Editor, Confirm Dialog, Shortcuts Guide)
 * and Toast notifications. Avoids blocking browser prompt/confirm dialogs.
 */

import { sanitizeUrl } from '../core/sanitizer.js';

export class DialogController {
  constructor() {
    this.backdrop = document.getElementById('modal-backdrop');
    this.linkDialog = document.getElementById('dialog-link');
    this.confirmDialog = document.getElementById('dialog-confirm');
    this.shortcutsDialog = document.getElementById('dialog-shortcuts');
    this.toastContainer = document.getElementById('toast-container');

    this.linkForm = document.getElementById('link-form');
    this.linkTitle = document.getElementById('dialog-link-title');
    this.linkTextInput = document.getElementById('link-text-input');
    this.linkUrlInput = document.getElementById('link-url-input');
    this.linkNewTabInput = document.getElementById('link-newtab-input');
    this.linkError = document.getElementById('link-error');
    this.btnUnlink = document.getElementById('btn-unlink');

    this.confirmTitle = document.getElementById('dialog-confirm-title');
    this.confirmMessage = document.getElementById('dialog-confirm-message');
    this.btnConfirmOk = document.getElementById('btn-confirm-ok');

    this._activeDialog = null;
    this._onLinkResolve = null;
    this._onConfirmResolve = null;

    this._bindEvents();
  }

  _bindEvents() {
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) {
        this.close();
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._activeDialog) {
        e.preventDefault();
        this.close();
      }
    });

    this.linkForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const rawUrl = this.linkUrlInput.value.trim();
      const safeUrl = sanitizeUrl(rawUrl);
      if (!safeUrl) {
        this.linkError.textContent = '请输入有效的安全链接（支持 https://、http://、mailto: 或相对路径）';
        this.linkError.classList.remove('hidden');
        this.linkUrlInput.focus();
        return;
      }

      const result = {
        action: 'save',
        url: safeUrl,
        text: this.linkTextInput.value.trim(),
        openInNewTab: this.linkNewTabInput.checked,
      };
      const resolver = this._onLinkResolve;
      this._onLinkResolve = null;
      this.close();
      if (resolver) resolver(result);
    });

    this.btnUnlink.addEventListener('click', () => {
      const resolver = this._onLinkResolve;
      this._onLinkResolve = null;
      this.close();
      if (resolver) resolver({ action: 'unlink' });
    });

    this.btnConfirmOk.addEventListener('click', () => {
      const resolver = this._onConfirmResolve;
      this._onConfirmResolve = null;
      this.close();
      if (resolver) resolver(true);
    });
  }

  _openDialog(dialogEl) {
    this.close();
    this._activeDialog = dialogEl;
    this.backdrop.classList.remove('hidden');
    this.backdrop.setAttribute('aria-hidden', 'false');
    dialogEl.classList.remove('hidden');
  }

  close() {
    if (this._activeDialog) {
      this._activeDialog.classList.add('hidden');
      this._activeDialog = null;
    }
    this.backdrop.classList.add('hidden');
    this.backdrop.setAttribute('aria-hidden', 'true');

    if (this._onLinkResolve) {
      const r = this._onLinkResolve;
      this._onLinkResolve = null;
      r(null);
    }
    if (this._onConfirmResolve) {
      const r = this._onConfirmResolve;
      this._onConfirmResolve = null;
      r(false);
    }
  }

  openLinkDialog({ isEdit = false, text = '', url = '', openInNewTab = true }) {
    return new Promise((resolve) => {
      this._openDialog(this.linkDialog);
      this._onLinkResolve = resolve;

      this.linkTitle.textContent = isEdit ? '编辑链接' : '插入链接';
      this.linkTextInput.value = text;
      this.linkUrlInput.value = url;
      this.linkNewTabInput.checked = openInNewTab;
      this.linkError.classList.add('hidden');
      this.linkError.textContent = '';
      this.btnUnlink.classList.toggle('hidden', !isEdit);

      requestAnimationFrame(() => {
        if (!url) {
          this.linkUrlInput.focus();
        } else {
          this.linkUrlInput.focus();
          this.linkUrlInput.select();
        }
      });
    });
  }

  openConfirmDialog({ title = '确认操作', message = '', confirmText = '确认' }) {
    return new Promise((resolve) => {
      this._openDialog(this.confirmDialog);
      this._onConfirmResolve = resolve;

      this.confirmTitle.textContent = title;
      this.confirmMessage.textContent = message;
      this.btnConfirmOk.textContent = confirmText;

      requestAnimationFrame(() => this.btnConfirmOk.focus());
    });
  }

  openShortcutsDialog() {
    this._openDialog(this.shortcutsDialog);
  }

  showToast(message, durationMs = 2400) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    this.toastContainer.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add('visible'));

    window.setTimeout(() => {
      toast.classList.remove('visible');
      window.setTimeout(() => toast.remove(), 220);
    }, durationMs);
  }
}
