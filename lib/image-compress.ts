// Reduz a foto no navegador antes do upload para o Supabase Storage.
//
// O site serve as imagens direto do CDN do Supabase (sem o otimizador da
// Vercel, que tem cota mensal e passou a responder 402). Por isso o arquivo
// guardado já precisa estar no tamanho final: no máximo MAX_DIMENSION px no
// lado maior, em WebP.

const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 0.82;

export async function compressProductImage(file: File): Promise<File> {
  // GIF pode ser animado; canvas perderia a animação.
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return file;
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return file;
  }
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", WEBP_QUALITY),
  );

  // Navegador sem encoder WebP devolve PNG ou null; nesse caso, ou se não
  // ficou menor, mantém o original.
  if (!blob || blob.type !== "image/webp" || blob.size >= file.size) {
    return file;
  }

  const baseName = file.name.replace(/\.[^.]+$/, "") || "imagem";
  return new File([blob], `${baseName}.webp`, { type: "image/webp" });
}
