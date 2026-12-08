import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HistoryManager } from '../src/core/history.js';

describe('HistoryManager', () => {
  it('supports push, undo, and redo with boundary guards', () => {
    const history = new HistoryManager({ coalesceMs: 500 });
    history.reset({ title: 'T0', html: '<p>0</p>', timestamp: 1000 });

    assert.equal(history.canUndo(), false);
    assert.equal(history.canRedo(), false);
    assert.equal(history.undo(), null);

    history.push({ title: 'T1', html: '<p>1</p>', timestamp: 2000 });
    history.push({ title: 'T2', html: '<p>2</p>', timestamp: 3000 });

    assert.equal(history.canUndo(), true);
    assert.equal(history.undo().html, '<p>1</p>');
    assert.equal(history.undo().html, '<p>0</p>');
    assert.equal(history.canUndo(), false);

    assert.equal(history.canRedo(), true);
    assert.equal(history.redo().html, '<p>1</p>');
    assert.equal(history.redo().html, '<p>2</p>');
    assert.equal(history.canRedo(), false);
  });

  it('coalesces rapid edits unless force is true', () => {
    const history = new HistoryManager({ coalesceMs: 600 });
    history.reset({ title: '', html: '<p>a</p>', timestamp: 1000 });
    history.push({ title: '', html: '<p>ab</p>', timestamp: 2000 });
    history.push({ title: '', html: '<p>abc</p>', timestamp: 2200 });

    assert.equal(history.size(), 2);
    assert.equal(history.current().html, '<p>abc</p>');

    history.push({ title: '', html: '<p><strong>abc</strong></p>', timestamp: 2300 }, { force: true });
    assert.equal(history.size(), 3);
  });

  it('discards redo history when a new edit happens after undo', () => {
    const history = new HistoryManager({ coalesceMs: 0 });
    history.reset({ title: '', html: '<p>1</p>', timestamp: 1 });
    history.push({ title: '', html: '<p>2</p>', timestamp: 2 }, { force: true });
    history.push({ title: '', html: '<p>3</p>', timestamp: 3 }, { force: true });

    history.undo();
    history.push({ title: '', html: '<p>2b</p>', timestamp: 4 }, { force: true });

    assert.equal(history.canRedo(), false);
    assert.equal(history.current().html, '<p>2b</p>');
    assert.equal(history.undo().html, '<p>2</p>');
  });

  it('enforces maxSize limit', () => {
    const history = new HistoryManager({ maxSize: 3, coalesceMs: 0 });
    history.reset({ title: '', html: '<p>0</p>', timestamp: 0 });
    history.push({ title: '', html: '<p>1</p>', timestamp: 1 }, { force: true });
    history.push({ title: '', html: '<p>2</p>', timestamp: 2 }, { force: true });
    history.push({ title: '', html: '<p>3</p>', timestamp: 3 }, { force: true });

    assert.equal(history.size(), 3);
    assert.equal(history.undo().html, '<p>2</p>');
    assert.equal(history.undo().html, '<p>1</p>');
    assert.equal(history.canUndo(), false);
  });
});
