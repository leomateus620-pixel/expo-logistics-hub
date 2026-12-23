import { read } from "./api";
import { fileLimit } from "./domain";
export async function prepareFile(
  file: File,
  kind: string,
  caption: string,
  progress?: (value: number) => void,
) {
  if (file.size > 24 * 1024 * 1024)
    throw new Error("Escolha um arquivo de até 24 MB antes da compressão.");
  let blob: Blob = file,
    thumbnail: string | undefined;
  progress?.(5);
  if (file.type.startsWith("image/")) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      progress?.(25);
      const scale = Math.min(
        1,
        1920 / Math.max(image.naturalWidth, image.naturalHeight),
      );
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx)
        throw new Error("Não foi possível preparar a foto neste aparelho.");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b
              ? resolve(b)
              : reject(new Error("Não foi possível comprimir a foto.")),
          "image/jpeg",
          0.84,
        ),
      );
      // Decode once, re-encode the preview from pixels only and discard its canvas.
      const thumb = document.createElement("canvas");
      const shrink = Math.min(1, 256 / Math.max(canvas.width, canvas.height));
      thumb.width = Math.max(1, Math.round(canvas.width * shrink));
      thumb.height = Math.max(1, Math.round(canvas.height * shrink));
      const small = thumb.getContext("2d");
      if (small) {
        small.drawImage(canvas, 0, 0, thumb.width, thumb.height);
        const preview = thumb.toDataURL("image/jpeg", 0.63);
        if (preview.startsWith("data:image/jpeg;base64,")) {
          const encoded = preview.slice(preview.indexOf(",") + 1);
          if (encoded.length <= 40960 && !atob(encoded).includes("Exif\0\0"))
            thumbnail = encoded;
        }
      }
    } finally {
      URL.revokeObjectURL(url);
    }
  } else if (kind === "history" && /\.csv$/i.test(file.name)) {
    blob = file.slice(0, file.size, "text/csv");
  } else if (file.type !== "application/pdf")
    throw new Error("Use uma foto ou um documento PDF.");
  if (blob.size > fileLimit)
    throw new Error("O arquivo final precisa ter no máximo 4 MB.");
  progress?.(65);
  const bytes = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    r.readAsDataURL(blob);
  });
  progress?.(100);
  return { bytes, mime: blob.type, kind, caption, thumbnail };
}
export function fileURL(bytes: string, type: string) {
  return URL.createObjectURL(
    new Blob([Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))], { type }),
  );
}

export async function downloadFile(scopeId: string, id: string) {
  const { data } = await read<{ mime: string; bytes: string }>(
    scopeId,
    "file",
    { id },
  );
  const a = document.createElement("a");
  a.href = fileURL(data.bytes, data.mime);
  a.download = "evidencia-" + id.slice(0, 8) + "." + data.mime.split("/")[1];
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
