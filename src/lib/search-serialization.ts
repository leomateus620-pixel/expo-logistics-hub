/**
 * Plain query strings, exactly as the address bar shows them. The router's default serializer
 * JSON-encodes values (`?campanha=%222028%22`), which would change every existing link and
 * every `searchParams.get(...)` read in the interface.
 */
export function parsePlainSearch(searchStr: string): Record<string, string | string[]> {
  const search: Record<string, string | string[]> = Object.create(null);
  new URLSearchParams(searchStr).forEach((value, key) => {
    const current = search[key];
    if (current === undefined) search[key] = value;
    else if (Array.isArray(current)) current.push(value);
    else search[key] = [current, value];
  });
  return search;
}

export function stringifyPlainSearch(search: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) value.forEach((item) => params.append(key, String(item)));
    else params.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
  }
  const query = params.toString();
  return query ? '?' + query : '';
}
