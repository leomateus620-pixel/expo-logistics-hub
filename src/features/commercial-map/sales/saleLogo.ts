import { publicSupabase, supabase } from '@/integrations/supabase/client';

const MAX_INPUT = 12 * 1024 * 1024;

/** The public sheet renders the mark at 32 CSS pixels. Keep its presentation
 * rendition on the same private object as the original, shared by the order. */
export async function saleLogoPreview(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Não foi possível preparar a miniatura da marca.');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.8));
    if (preview?.type !== 'image/webp' || preview.size > 16_384) throw new Error('Não foi possível gerar a miniatura WebP.');
    const bytes = new Uint8Array(await preview.arrayBuffer());
    // Browsers can attach a colour profile to a canvas export. Keep just the
    // image chunk. The database independently checks this exact public format.
    const header = new DataView(bytes.buffer);
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
      const size = header.getUint32(offset + 4, true);
      const end = offset + 8 + size + (size % 2);
      if (end > bytes.length) break;
      if (type === 'VP8 ' || type === 'VP8L') {
        const result = new Uint8Array(12 + end - offset);
        result.set(bytes.subarray(0, 12));
        new DataView(result.buffer).setUint32(4, result.length - 8, true);
        result.set(bytes.subarray(offset, end), 12);
        return btoa(String.fromCharCode(...result));
      }
      offset = end;
    }
    throw new Error('A miniatura não contém uma imagem WebP estática.');
  } finally { bitmap.close(); }
}

/** A contained WebP thumbnail with a neutral, clean background. Never guesses a company logo from a portrait. */
export async function prepareSaleLogo(file: File): Promise<Blob> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > MAX_INPUT) throw new Error('Escolha uma imagem PNG, JPG ou WebP de até 12 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const side = 512;
    const canvas = document.createElement('canvas');
    canvas.width = side; canvas.height = side;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Não foi possível tratar a imagem neste dispositivo.');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, side, side);
    const ratio = Math.min(448 / bitmap.width, 448 / bitmap.height);
    const width = bitmap.width * ratio, height = bitmap.height * ratio;
    ctx.drawImage(bitmap, (side - width) / 2, (side - height) / 2, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.8));
    if (!blob || blob.size > 1024 * 1024) throw new Error('Imagem grande demais após o tratamento.');
    return blob;
  } finally { bitmap.close(); }
}

export async function uploadSaleLogo(orderId: string, key: string, image: Blob) {
  const { data: order, error: orderError } = await supabase.from('lot_sale_orders').select('project_id').eq('id', orderId).single();
  if (orderError || !order) throw new Error('Venda registrada, mas não foi possível associar a imagem.');
  const { data: project, error: projectError } = await supabase.from('map_projects').select('org_id').eq('id', order.project_id).single();
  if (projectError || !project) throw new Error('Venda registrada, mas o projeto da imagem não foi localizado.');
  const path = `${project.org_id}/${key}.webp`;
  // A device without WebP encoding can still finish the existing attachment.
  const preview = await saleLogoPreview(image).catch(() => undefined);
  const { error: uploadError } = await supabase.storage.from('commercial-sale-logos').upload(path, image, {
    contentType: 'image/webp', upsert: false, metadata: preview ? { park_preview_webp: preview } : undefined,
  });
  if (uploadError && !uploadError.message.toLowerCase().includes('already exists')) throw new Error('Venda registrada, mas o envio da imagem falhou.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)('attach_commercial_sale_logo', { p_order_id: orderId, p_path: path });
  if (error) throw new Error('Venda registrada, mas a imagem não foi associada.');
}

export async function fetchSaleLogoUrls(input: { projectId: string } | { slug: string; token: string }): Promise<Record<string, string>> {
  const client = 'slug' in input ? publicSupabase : supabase;
  const { data, error } = await client.functions.invoke('commercial-sale-logo-urls', { body: input });
  if (error) return {};
  return data?.logos ?? {};
}
