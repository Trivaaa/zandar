/** One native full-screen flow at a time, including offer/loading/receipt work. */
export class AdActionGate {
  private locked = false;
  private waiters: (() => void)[] = [];
  get busy() { return this.locked; }
  acquire() { if (this.locked) return false; this.locked = true; return true; }
  idle(): Promise<void> { return this.locked ? new Promise(resolve => this.waiters.push(resolve)) : Promise.resolve(); }
  release() { this.locked = false; const waiters = this.waiters; this.waiters = []; waiters.forEach(resolve => resolve()); }
}
