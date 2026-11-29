import sharp from "sharp";

export async function optimizeImage(file: FormDataEntryValue | null, avatar = false) {
  if (!(file instanceof File) || !file.size || file.size > 3_500_000) {
    throw new Error("Selecciona una imagen de hasta 3.5 MB después de comprimirla.");
  }
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 32_000_000 });
  const { format } = await image.metadata();
  if (!format || !["jpeg", "png", "webp", "gif"].includes(format)) {
    throw new Error("Usa una imagen JPG, PNG, WebP o GIF.");
  }
  const limit = avatar ? 120_000 : 600_000;
  const size = avatar ? 384 : 1600;
  const resized = image.rotate().resize(size, size, { fit: "inside", withoutEnlargement: true });
  for (const quality of [80, 65, 50]) {
    const output = await resized.clone().webp({ quality }).toBuffer();
    if (output.length <= limit) return output;
  }
  throw new Error("No se pudo optimizar la imagen al tamaño permitido.");
}
