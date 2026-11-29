export const MAX_GALLERY_IMAGES = 12;
export const MAX_IMAGE_INPUT_BYTES = 10 * 1024 * 1024;

// Keep large phone photos below the hosting request limit before sending them.
export async function prepareUpload(file: File, forDraft = false): Promise<File> {
  if (file.size > MAX_IMAGE_INPUT_BYTES) throw new Error("La imagen supera los 10 MB.");
  const limit = forDraft ? 250_000 : 3_500_000;
  if (file.size <= limit) return file;
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, (forDraft ? 1024 : 1920) / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", forDraft ? 0.65 : 0.8));
    if (!blob || blob.size > limit) throw new Error("No se pudo reducir el tamaño de la imagen.");
    return new File([blob], "foto.webp", { type: blob.type });
  } finally {
    image.close();
  }
}
