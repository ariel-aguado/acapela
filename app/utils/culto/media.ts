import { nanoid } from "nanoid";

// Images of the services (backgrounds, the church's logo, slides from a PDF),
// kept on this device in IndexedDB: localStorage is too small for them and
// there is no server. The console and the projector window share the origin,
// so the projector reads the same images by id.

const DB_NAME = "acapela-media";
const STORE = "media";

export type MediaRecord = {
  id: string;
  blob: Blob;
  name: string;
  createdAt: number;
  /** A picture brought for Markdown slides: listed in «Tus imágenes», to use again by its name. */
  library?: boolean;
};

let dbPromise: Promise<IDBDatabase> | null = null;

// One object URL per image for the life of the page.
const urls = new Map<string, Promise<string | null>>();

function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(database => new Promise<T>((resolve, reject) => {
    const tx = database.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

/** A file's name, plain: «Sembrador final.JPG» → «sembrador-final». */
export function slugOf(name: string): string {
  return name
    .replace(/\.\w{2,5}$/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "") || "imagen";
}

/**
 * A name to write for a picture of this device, from its file's name; if
 * this device already has one so called, the next free one
 * («sembrador-2»). A service brought from another device renames its own
 * when they meet (see transfer.ts).
 */
export async function freeId(name: string): Promise<string> {
  const base = slugOf(name);
  for (let n = 1; ; n++) {
    const id = n === 1
      ? base
      : `${base}-${n}`;
    if (!await getMedia(id))
      return id;
  }
}

export async function putMedia(blob: Blob, name = "", library = false): Promise<string> {
  const id = library
    ? await freeId(name)
    : nanoid(12);
  await run("readwrite", store => store.put({
    id,
    blob,
    name,
    createdAt: Date.now(),
    ...(library
      ? { library }
      : {}),
  } satisfies MediaRecord));
  return id;
}

/** The pictures brought for Markdown slides, newest first. */
export async function libraryMedia(): Promise<Omit<MediaRecord, "blob">[]> {
  const all = await run<MediaRecord[]>("readonly", store => store.getAll());
  return all
    .filter(r => r.library)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(({ blob: _blob, ...rest }) => rest);
}

/**
 * Keeps an image brought with a service under its id, and says the id it
 * got: the same one, or, when this device already has a different picture
 * so called, another free one (the service is then written with it).
 */
export async function putMediaWithId(id: string, blob: Blob, name = "", library = false): Promise<string> {
  const here = await getMedia(id);
  // The same picture (brought before): nothing to keep.
  if (here && here.blob.size === blob.size && here.blob.type === blob.type)
    return id;
  const own = here
    ? library
      ? await freeId(id)
      : nanoid(12)
    : id;
  await run("readwrite", store => store.put({
    id: own,
    blob,
    name,
    createdAt: Date.now(),
    ...(library
      ? { library }
      : {}),
  } satisfies MediaRecord));
  return own;
}

export async function getMedia(id: string): Promise<MediaRecord | undefined> {
  return run<MediaRecord | undefined>("readonly", store => store.get(id));
}

export async function deleteMedia(ids: string[]): Promise<void> {
  if (!ids.length)
    return;
  await run("readwrite", (store) => {
    let last!: IDBRequest;
    for (const id of ids)
      last = store.delete(id);
    return last;
  });
  for (const id of ids) {
    const url = urls.get(id);
    if (url)
      url.then(u => u && URL.revokeObjectURL(u));
    urls.delete(id);
  }
}

export async function allMediaIds(): Promise<string[]> {
  return run<IDBValidKey[]>("readonly", store => store.getAllKeys()).then(keys => keys.map(String));
}

export function mediaUrl(id: string): Promise<string | null> {
  let url = urls.get(id);
  if (!url) {
    url = getMedia(id).then(record => record
      ? URL.createObjectURL(record.blob)
      : null).catch(() => null);
    urls.set(id, url);
  }
  return url;
}

/**
 * An image file reduced to projection size (1920 px wide at most) and
 * re-encoded, so a 12 MB photo from a phone does not fill the storage.
 */
export async function importImage(file: Blob, name = "", library = false): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / bitmap.width, 1920 / bitmap.height);
  if (scale === 1 && file.size < 1_500_000) {
    bitmap.close();
    return putMedia(file, name, library);
  }
  const canvas = new OffscreenCanvas(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.86 });
  return putMedia(blob, name, library);
}
