/* ---------- TILE SHELF ----------
   Keeps recent tiles in memory, asks once for each, and lets a failed one be
   tried again after a pause. Nothing is written to the device. */

type Entry<T> = { state: "wait" } | { state: "ok"; tile: T } | { state: "fail"; at: number };
const RETRY_MS = 20_000;

export class TileShelf<T> {
  private held = new Map<string, Entry<T>>();
  constructor(private load: (z: number, x: number, y: number) => Promise<T>, private cap: number) {}

  get(key: string): T | undefined {
    const e = this.held.get(key);
    if (e?.state !== "ok") return undefined;
    this.held.delete(key); this.held.set(key, e); // most recently used last
    return e.tile;
  }
  failed(key: string) { return this.held.get(key)?.state === "fail"; }

  /** Asks for a tile unless it's here, on its way, or failed a moment ago. */
  want(z: number, x: number, y: number, done: () => void) {
    const key = `${z}/${x}/${y}`, e = this.held.get(key);
    if (e && (e.state !== "fail" || Date.now() - e.at < RETRY_MS)) return;
    this.held.set(key, { state: "wait" });
    this.load(z, x, y).then(
      (tile) => { this.held.set(key, { state: "ok", tile }); this.trim(); },
      () => { this.held.set(key, { state: "fail", at: Date.now() }); },
    ).then(done);
  }
  private trim() {
    for (const [k, e] of this.held) {
      if (this.held.size <= this.cap) return;
      if (e.state !== "wait") this.held.delete(k);
    }
  }
}
