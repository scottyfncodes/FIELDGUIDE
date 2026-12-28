/* ---------- SAVED MAP SQUARES ----------
   Where a saved area's data lives on the device: an IndexedDB database of its
   own, so neither an app update nor the service worker's housekeeping touches
   it. The map and its terrain worker both look here before asking the network.
     areas    one small record per saved area
     trails   that area's trails and other answers, by area id
     tiles    map squares as they came, shared between areas ("f/z/x/y" water,
              parks, roads and names; "t/z/x/y" elevations)
   Any failure reads as "not saved". Only a failed write is reported. */
const DB = "field-guide-areas";
export type Shelf = "areas" | "trails" | "tiles";

let opening: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  return (opening ??= new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { for (const s of ["areas", "trails", "tiles"]) req.result.createObjectStore(s); };
      req.onsuccess = () => {
        /* iOS drops the connection of an app left in the background: open a new one next time */
        req.result.onclose = () => { opening = null; };
        resolve(req.result);
      };
      req.onerror = req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  }));
}

async function ask<T>(shelf: Shelf, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const go = (db: IDBDatabase) => new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(shelf, mode), r = run(tx.objectStore(shelf));
    /* a write counts once the transaction is through: a full disk can fail it after the request succeeds */
    tx.oncomplete = () => resolve(r ? r.result : undefined);
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error("storage"));
  });
  let db = await open();
  if (!db) throw new Error("no storage");
  try { return await go(db); } catch (e) {
    if ((e as DOMException)?.name !== "InvalidStateError") throw e;
    opening = null; db = await open(); // the connection had been closed underneath us
    if (!db) throw e;
    return go(db);
  }
}

export const canKeep = async () => !!(await open());
export const read = <T>(shelf: Shelf, key: string) => ask<T>(shelf, "readonly", (s) => s.get(key)).catch(() => undefined);
export const readAll = <T>(shelf: Shelf) => ask<T[]>(shelf, "readonly", (s) => s.getAll()).then((x) => x ?? [], () => [] as T[]);
export const keysIn = (shelf: Shelf) => ask<IDBValidKey[]>(shelf, "readonly", (s) => s.getAllKeys()).then((x) => new Set((x ?? []).map(String)), () => new Set<string>());
export const write = (shelf: Shelf, key: string, value: unknown) => ask(shelf, "readwrite", (s) => { s.put(value, key); });
export const erase = (shelf: Shelf, keys: string[]) => ask(shelf, "readwrite", (s) => { for (const k of keys) s.delete(k); });

export type TileKind = "f" | "t";
export const tileKey = (kind: TileKind, z: number, x: number, y: number) => `${kind}/${z}/${x}/${y}`;
export const keptTile = (kind: TileKind, z: number, x: number, y: number) => read<ArrayBuffer>("tiles", tileKey(kind, z, x, y));
