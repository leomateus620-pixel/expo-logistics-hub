export class PublicMapUnavailable extends Error {}
const endpoint = import.meta.env.VITE_SUPABASE_URL;
const apiKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// A public map visit always uses the project's anonymous key, including on preview
// hosts where the same browser may also be signed into the management app.
export async function requestPublicMap(
  path: string,
  body: object,
  signal?: AbortSignal,
) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener("abort", abort, { once: true });
  const timer = window.setTimeout(abort, 20_000);
  try {
    const response = await fetch(endpoint + path, {
      method: "POST",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { apikey: apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if ([401, 403, 404].includes(response.status))
      throw new PublicMapUnavailable();
    if (!response.ok) throw new Error("PARK_NETWORK");
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}
