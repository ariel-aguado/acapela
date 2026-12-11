import { unzip, zip } from "../zip";
import { htmlToMarkdown, isHtmlFile } from "./import-html";
import { localPicture, markdownMediaIds, replacePictures } from "./markdown";
import { getMedia, importImage, putMedia } from "./media";

// Slides for a service from the files the preacher brings: a PDF (each page
// becomes an image at projection size) or images. PowerPoint, Keynote,
// Google Slides and SúperBiblia export to PDF. Everything stays on this
// device; pdf.js is only loaded when a PDF is imported.

export type ImportProgress = { done: number; total: number; name: string };

async function pdfPages(file: File, onProgress?: (p: ImportProgress) => void): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  const doc = await task.promise;
  const ids: string[] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      onProgress?.({ done: n - 1, total: doc.numPages, name: file.name });
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      // 1920 px on its longer side: sharp on a projector, light to keep.
      const viewport = page.getViewport({ scale: 1920 / Math.max(base.width, base.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      // "print": no requestAnimationFrame, which the browser pauses in a tab
      // that is not in front (the projector window often is).
      await page.render({ canvas, viewport, intent: "print" }).promise;
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(b => b
          ? resolve(b)
          : reject(new Error("no se pudo convertir la página")), "image/webp", 0.9));
      ids.push(await putMedia(blob, `${file.name} · ${n}`));
      page.cleanup();
    }
    onProgress?.({ done: doc.numPages, total: doc.numPages, name: file.name });
  }
  finally {
    await task.destroy();
  }
  return ids;
}

/** Images in IndexedDB, in the files' order (each PDF page after the other). */
export async function importSlides(files: File[], onProgress?: (p: ImportProgress) => void): Promise<string[]> {
  const ids: string[] = [];
  for (const [i, file] of files.entries()) {
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      ids.push(...await pdfPages(file, onProgress));
    }
    else if (file.type.startsWith("image/")) {
      onProgress?.({ done: i, total: files.length, name: file.name });
      ids.push(await importImage(file, file.name));
    }
  }
  return ids;
}

/** A title from the first file's name ("Sermón 29-11.pdf" → "Sermón 29-11"). */
export function titleFromFiles(files: File[]): string {
  return files[0]?.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() ?? "";
}

/**
 * A Markdown talk and the pictures chosen with it: each picture it names
 * («![](fotos/cruz.jpg)», `image: cruz.jpg`) is matched by its file name,
 * kept on this device and written «media:<id>». `missing`: the names that
 * did not come. A presentation made as a web page (.html) comes as Markdown.
 */
export async function importMarkdown(file: File, images: File[]): Promise<{ markdown: string; used: Set<File>; missing: string[] }> {
  const text = isHtmlFile(file)
    ? htmlToMarkdown(await file.text())
    : await file.text();
  const byName = new Map(images.map(f => [
    f.name.toLowerCase(),
    f,
  ]));
  const wanted = new Set<string>();
  replacePictures(text, (ref) => {
    const name = localPicture(ref);
    if (name)
      wanted.add(name.toLowerCase());
    return null;
  });
  const ids = new Map<string, string>();
  const used = new Set<File>();
  for (const name of wanted) {
    const image = byName.get(name);
    if (image) {
      ids.set(name, await importImage(image, image.name, true));
      used.add(image);
    }
  }
  const markdown = replacePictures(text, (ref) => {
    const name = localPicture(ref)?.toLowerCase();
    const id = name && ids.get(name);
    return id
      ? `media:${id}`
      : null;
  });
  return {
    markdown,
    used,
    missing: [...wanted].filter(name => !ids.has(name)),
  };
}

const IMAGE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  svg: "image/svg+xml",
};

/** A talk to open as text: Markdown, or a presentation made as a web page. */
export const isMarkdownFile = (f: File) => /\.(?:md|markdown)$/i.test(f.name) || f.type === "text/markdown" || isHtmlFile(f);
export const isZipFile = (f: File) => /\.zip$/i.test(f.name) || f.type === "application/zip" || f.type === "application/x-zip-compressed";

/** The files inside the .zip files chosen (a talk and its pictures), and the rest as they are. */
export async function expandZips(files: File[]): Promise<File[]> {
  const out: File[] = [];
  for (const file of files) {
    if (!isZipFile(file)) {
      out.push(file);
      continue;
    }
    for (const entry of await unzip(file)) {
      const name = entry.name.split("/").pop()!;
      if (!name || name.startsWith(".") || entry.name.startsWith("__MACOSX/"))
        continue;
      const ext = /\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
      const type = IMAGE_TYPES[ext] ?? (ext === "md" || ext === "markdown"
        ? "text/markdown"
        : ext === "html" || ext === "htm"
          ? "text/html"
          : ext === "pdf"
            ? "application/pdf"
            : "");
      out.push(new File([entry.data as BlobPart], name, { type }));
    }
  }
  return out;
}

export type ChosenTalk = { name: string; markdown: string; missing: string[] };

/**
 * Talks among files just chosen (.md or .html files, or .zip files with them), each
 * with the pictures that came with it; `rest`: the other files (a PDF,
 * pictures no talk names).
 */
export async function talksFromFiles(chosen: File[]): Promise<{ talks: ChosenTalk[]; rest: File[] }> {
  const files = await expandZips(chosen);
  const images = files.filter(f => f.type.startsWith("image/"));
  const talks: ChosenTalk[] = [];
  const used = new Set<File>();
  for (const file of files.filter(isMarkdownFile)) {
    const { markdown, used: own, missing } = await importMarkdown(file, images);
    own.forEach(f => used.add(f));
    talks.push({ name: file.name, markdown, missing });
  }
  return {
    talks,
    rest: files.filter(f => !isMarkdownFile(f) && !used.has(f)),
  };
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
};

/** A file name for each picture of a talk: its own, with the extension of what is kept, never twice the same. */
async function pictureNames(markdown: string): Promise<Map<string, { name: string; blob: Blob }>> {
  const names = new Map<string, { name: string; blob: Blob }>();
  const taken = new Set<string>();
  for (const id of markdownMediaIds(markdown)) {
    const record = await getMedia(id);
    if (!record)
      continue;
    const ext = EXTENSIONS[record.blob.type] ?? "webp";
    const stem = record.name.replace(/\.\w{2,5}$/, "").replace(/[\s()/\\]+/g, "-") || id;
    let name = `${stem}.${ext}`;
    if (taken.has(name.toLowerCase()))
      name = `${stem}-${id.slice(0, 4)}.${ext}`;
    taken.add(name.toLowerCase());
    names.set(id, { name, blob: record.blob });
  }
  return names;
}

/**
 * The talk to take away, named after it: a .md, or a .zip with the .md and
 * its pictures, each «media:…» written as its file's name, so it opens
 * again here (or in Slidev) as it was.
 */
export async function markdownDownload(title: string, markdown: string): Promise<{ blob: Blob; name: string }> {
  const base = (title.trim() || "diapositivas").replace(/[\\/:*?"<>|]+/g, "-");
  const names = await pictureNames(markdown);
  if (!names.size) {
    return {
      blob: new Blob([markdown], { type: "text/markdown;charset=utf-8" }),
      name: `${base}.md`,
    };
  }
  const text = replacePictures(markdown, (ref) => {
    const id = /^media:([\w-]+)$/.exec(ref)?.[1];
    return id && names.has(id)
      ? names.get(id)!.name
      : null;
  });
  const entries = [
    {
      name: `${base}.md`,
      data: new TextEncoder().encode(text),
    },
  ];
  for (const { name, blob } of names.values()) {
    entries.push({
      name,
      data: new Uint8Array(await blob.arrayBuffer()),
    });
  }
  return {
    blob: zip(entries),
    name: `${base}.zip`,
  };
}
