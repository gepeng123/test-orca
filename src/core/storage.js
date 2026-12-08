/**
 * LocalStorage persistence manager with safe serialization, backup checkpoints,
 * theme persistence, and graceful fallback when storage is unavailable.
 */

export const STORAGE_KEYS = {
  DOCUMENT: 'orca-rte:document:v1',
  BACKUP: 'orca-rte:backup:v1',
  THEME: 'orca-rte:theme:v1',
};

export class StorageManager {
  /**
   * @param {Storage | null} [storage]
   */
  constructor(storage = null) {
    if (storage) {
      this._storage = storage;
    } else if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      try {
        this._storage = globalThis.localStorage;
      } catch {
        this._storage = null;
      }
    } else {
      this._storage = null;
    }
  }

  isAvailable() {
    if (!this._storage) return false;
    try {
      const probeKey = '__orca_rte_probe__';
      this._storage.setItem(probeKey, '1');
      this._storage.removeItem(probeKey);
      return true;
    } catch {
      return false;
    }
  }

  _writeJson(key, payload) {
    if (!this._storage) return false;
    try {
      this._storage.setItem(key, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  _readJson(key) {
    if (!this._storage) return null;
    try {
      const raw = this._storage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  saveDocument({ title, html }) {
    const record = {
      title: typeof title === 'string' ? title : '',
      html: typeof html === 'string' ? html : '',
      updatedAt: new Date().toISOString(),
    };
    const ok = this._writeJson(STORAGE_KEYS.DOCUMENT, record);
    return ok ? record : null;
  }

  loadDocument() {
    const parsed = this._readJson(STORAGE_KEYS.DOCUMENT);
    if (!parsed || typeof parsed.html !== 'string') return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      html: parsed.html,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  }

  saveBackup({ title, html }) {
    const record = {
      title: typeof title === 'string' ? title : '',
      html: typeof html === 'string' ? html : '',
      savedAt: new Date().toISOString(),
    };
    const ok = this._writeJson(STORAGE_KEYS.BACKUP, record);
    return ok ? record : null;
  }

  loadBackup() {
    const parsed = this._readJson(STORAGE_KEYS.BACKUP);
    if (!parsed || typeof parsed.html !== 'string') return null;
    return {
      title: typeof parsed.title === 'string' ? parsed.title : '',
      html: parsed.html,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : null,
    };
  }

  clearDocument() {
    if (!this._storage) return false;
    try {
      this._storage.removeItem(STORAGE_KEYS.DOCUMENT);
      return true;
    } catch {
      return false;
    }
  }

  saveTheme(theme) {
    if (!this._storage || (theme !== 'light' && theme !== 'dark')) return false;
    try {
      this._storage.setItem(STORAGE_KEYS.THEME, theme);
      return true;
    } catch {
      return false;
    }
  }

  loadTheme() {
    if (!this._storage) return null;
    try {
      const theme = this._storage.getItem(STORAGE_KEYS.THEME);
      return theme === 'dark' || theme === 'light' ? theme : null;
    } catch {
      return null;
    }
  }
}
