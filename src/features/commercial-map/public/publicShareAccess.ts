import { isPublicAreaSlug } from "./publicAreaRegistry";

export function isPublicAreaToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_+-]{24,128}$/.test(value);
}

/** Só o resultado da autorização vai para o loader, sem inventário, sessão ou dados de venda. */
export async function canPreviewPublicArea(
  slug: string,
  token: string,
): Promise<boolean> {
  if (!isPublicAreaSlug(slug) || !isPublicAreaToken(token)) return false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(
      import.meta.env.VITE_SUPABASE_URL +
        "/rest/v1/rpc/public_map_scope_revision",
      {
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error",
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ _slug: slug, _token: token }),
        signal: controller.signal,
      },
    );
    if (!response.ok) return false;
    const data = await response.json();
    return (
      data?.slug === slug &&
      typeof data.revision === "string" &&
      data.revision.length > 0
    );
  } catch {
    // A página continua disponível para a validação normal do mapa no navegador.
    return false;
  } finally {
    clearTimeout(timer);
  }
}
