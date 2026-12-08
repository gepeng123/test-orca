import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StorageManager, STORAGE_KEYS } from '../src/core/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

describe('StorageManager', () => {
  it('saves, loads, backs up, and clears documents', () => {
    const mem = createMemoryStorage();
    const mgr = new StorageManager(mem);

    assert.equal(mgr.isAvailable(), true);
    assert.equal(mgr.loadDocument(), null);

    const saved = mgr.saveDocument({ title: 'Doc 1', html: '<p>Hello</p>' });
    assert.equal(saved.title, 'Doc 1');
    assert.equal(saved.html, '<p>Hello</p>');
    assert.ok(saved.updatedAt);

    const loaded = mgr.loadDocument();
    assert.equal(loaded.title, 'Doc 1');
    assert.equal(loaded.html, '<p>Hello</p>');

    mgr.saveBackup({ title: 'Backup', html: '<p>Snap</p>' });
    assert.equal(mgr.loadBackup().html, '<p>Snap</p>');

    mgr.clearDocument();
    assert.equal(mgr.loadDocument(), null);
    assert.equal(mgr.loadBackup().html, '<p>Snap</p>');
  });

  it('persists valid theme values only', () => {
    const mgr = new StorageManager(createMemoryStorage());
    assert.equal(mgr.loadTheme(), null);
    assert.equal(mgr.saveTheme('dark'), true);
    assert.equal(mgr.loadTheme(), 'dark');
    assert.equal(mgr.saveTheme('invalid'), false);
    assert.equal(mgr.loadTheme(), 'dark');
  });

  it('handles corrupted JSON and storage errors gracefully', () => {
    const mem = createMemoryStorage();
    mem.setItem(STORAGE_KEYS.DOCUMENT, '{not valid json');
    const mgr = new StorageManager(mem);
    assert.equal(mgr.loadDocument(), null);

    const failingStorage = {
      getItem: () => { throw new Error('denied'); },
      setItem: () => { throw new Error('quota'); },
      removeItem: () => { throw new Error('denied'); },
    };
    const brokenMgr = new StorageManager(failingStorage);
    assert.equal(brokenMgr.isAvailable(), false);
    assert.equal(brokenMgr.saveDocument({ title: 'a', html: 'b' }), null);
    assert.equal(brokenMgr.loadDocument(), null);
    assert.equal(brokenMgr.clearDocument(), false);
  });
});
