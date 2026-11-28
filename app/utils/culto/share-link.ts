// Sharing a service's link: by WhatsApp, and its QR as an image (to paste
// in a chat or print).

/** WhatsApp with the text ready to send (the app on a phone, WhatsApp Web on a computer). */
export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/** The QR (SVG markup, dark on white) as a PNG, `size` pixels a side. */
export async function qrPng(svg: string, size = 720): Promise<Blob> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  // Sharp modules: no smoothing when it is scaled up.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, size, size);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b
    ? resolve(b)
    : reject(new Error("png"))), "image/png"));
}

/** Copies the QR as an image; false where the browser cannot. */
export async function copyQrImage(svg: string): Promise<boolean> {
  try {
    if (typeof ClipboardItem === "undefined")
      return false;
    // The promise inside the item keeps Safari's user gesture.
    await navigator.clipboard.write([
      new ClipboardItem({
        "image/png": qrPng(svg),
      }),
    ]);
    return true;
  }
  catch {
    return false;
  }
}

/** Saves the QR as a PNG file. */
export async function downloadQr(svg: string, name: string) {
  const url = URL.createObjectURL(await qrPng(svg));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
