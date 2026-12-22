/** One FIFO per app instance. IndexedDB revisions still detect other windows. */
export class MutationQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private flights = new Map<string, Promise<unknown>>();
  pending = 0;
  enqueue<T>(work: () => Promise<T>, key?: string): Promise<T> {
    if (key && this.flights.has(key))
      return this.flights.get(key) as Promise<T>;
    this.pending++;
    const task = this.tail.then(work);
    const settled = task.finally(() => {
      this.pending--;
      if (key) this.flights.delete(key);
    });
    this.tail = settled.catch(() => {});
    if (key) this.flights.set(key, settled);
    return settled;
  }
}
