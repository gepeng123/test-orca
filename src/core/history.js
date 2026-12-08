/**
 * Snapshot-based Undo/Redo HistoryManager with typing coalescing and bounded capacity.
 */

export class HistoryManager {
  /**
   * @param {{ maxSize?: number, coalesceMs?: number }} [options]
   */
  constructor(options = {}) {
    this.maxSize = options.maxSize ?? 100;
    this.coalesceMs = options.coalesceMs ?? 600;
    this._stack = [];
    this._index = -1;
  }

  /**
   * Initializes or resets the history stack with an initial snapshot.
   */
  reset(snapshot) {
    const entry = {
      html: snapshot?.html ?? '',
      title: snapshot?.title ?? '',
      timestamp: snapshot?.timestamp ?? Date.now(),
    };
    this._stack = [entry];
    this._index = 0;
    return entry;
  }

  /**
   * Pushes a new snapshot. Rapid consecutive pushes within coalesceMs
   * overwrite the current tip unless `force: true` is passed.
   */
  push(snapshot, options = {}) {
    const now = snapshot?.timestamp ?? Date.now();
    const entry = {
      html: snapshot?.html ?? '',
      title: snapshot?.title ?? '',
      timestamp: now,
    };

    if (this._index === -1) {
      return this.reset(entry);
    }

    const current = this._stack[this._index];
    if (current.html === entry.html && current.title === entry.title) {
      return current;
    }

    // Discard redo branch if we are in the middle of the stack
    if (this._index < this._stack.length - 1) {
      this._stack = this._stack.slice(0, this._index + 1);
    }

    const shouldCoalesce =
      !options.force &&
      this._index > 0 &&
      now - current.timestamp < this.coalesceMs;

    if (shouldCoalesce) {
      this._stack[this._index] = entry;
      return entry;
    }

    this._stack.push(entry);
    if (this._stack.length > this.maxSize) {
      const overflow = this._stack.length - this.maxSize;
      this._stack.splice(0, overflow);
    }
    this._index = this._stack.length - 1;
    return entry;
  }

  canUndo() {
    return this._index > 0;
  }

  canRedo() {
    return this._index >= 0 && this._index < this._stack.length - 1;
  }

  undo() {
    if (!this.canUndo()) return null;
    this._index -= 1;
    return { ...this._stack[this._index] };
  }

  redo() {
    if (!this.canRedo()) return null;
    this._index += 1;
    return { ...this._stack[this._index] };
  }

  current() {
    if (this._index < 0 || this._index >= this._stack.length) return null;
    return { ...this._stack[this._index] };
  }

  size() {
    return this._stack.length;
  }
}
