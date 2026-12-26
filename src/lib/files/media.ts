/**
 * Computes SHA-256 hex hash of a file in the browser before uploading to AI,
 * preventing duplicate extraction calls and duplicate invoice records.
 */
export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface PreparedUploadPayload {
  aiBase64: string;
  aiMimeType: string;
  previewDataUrl: string;
  originalBytes: number;
  optimizedBytes: number;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.readAsDataURL(blob);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("No se pudo decodificar la imagen."));
    img.src = dataUrl;
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string {
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * Optimizes large mobile photos for fast AI extraction AND produces a compact
 * Firestore-safe preview thumbnail (strictly < 170 KB) for persistent review.
 */
export async function prepareFileForExtraction(
  file: File
): Promise<PreparedUploadPayload> {
  const originalDataUrl = await readAsDataUrl(file);
  const isPdf = file.type === "application/pdf";

  if (isPdf) {
    const base64 = originalDataUrl.split(",")[1] ?? "";
    // Do not store raw multi-MB PDFs in Firestore documents (1MB cap).
    // Keep a lightweight marker so UI renders a clean PDF summary viewer.
    const previewDataUrl =
      originalDataUrl.length <= 160_000 ? originalDataUrl : `pdf://${encodeURIComponent(file.name)}`;
    return {
      aiBase64: base64,
      aiMimeType: "application/pdf",
      previewDataUrl,
      originalBytes: file.size,
      optimizedBytes: file.size,
    };
  }

  const img = await loadImage(originalDataUrl);

  // High-clarity image for Gemini OCR (max 1800px, quality 0.85)
  const aiDataUrl = renderScaledJpeg(img, 1800, 0.85);
  const aiBase64 = aiDataUrl.split(",")[1] ?? "";

  // Compact persistent preview for Firestore (< 165k chars)
  let previewDataUrl = renderScaledJpeg(img, 960, 0.72);
  if (previewDataUrl.length > 165_000) {
    previewDataUrl = renderScaledJpeg(img, 720, 0.58);
  }
  if (previewDataUrl.length > 165_000) {
    previewDataUrl = renderScaledJpeg(img, 540, 0.45);
  }

  return {
    aiBase64,
    aiMimeType: "image/jpeg",
    previewDataUrl,
    originalBytes: file.size,
    optimizedBytes: Math.round((aiBase64.length * 3) / 4),
  };
}
