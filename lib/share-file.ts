"use client";

/** Save a file on this device. */
export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/** Phone share sheet (WhatsApp and the rest) with the file; false when the browser can't share files. */
export async function shareFile(name: string, blob: Blob, text: string): Promise<boolean> {
  const file = new File([blob], name, { type: blob.type });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file], text });
  } catch {
    /* closed the share sheet */
  }
  return true;
}
/** Share where the phone can; else download it and open WhatsApp with the text, so it can be attached. */
export async function shareOrDownload(name: string, blob: Blob, text: string) {
  if (await shareFile(name, blob, text)) return "shared" as const;
  downloadBlob(name, blob);
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  return "downloaded" as const;
}
