import {
  PUBLIC_MAP_AREAS,
  publicAreaUrl,
  type PublicAreaDefinition,
} from "./publicAreaRegistry";
import { PUBLIC_MAP_CANONICAL_ORIGIN } from "./publicMapHost";
import { isPublicAreaToken } from "./publicShareAccess";
import { requestPublicMap } from "./publicMapRequest";

export type DirectoryArea = PublicAreaDefinition & { href: string };

// Only the server grants discovery. The registry supplies display order, names and icons.
export async function getDirectoryAreas(
  signal: AbortSignal,
): Promise<DirectoryArea[]> {
  const rows: unknown = await requestPublicMap(
    "/rest/v1/rpc/public_map_directory",
    {},
    signal,
  );
  if (!Array.isArray(rows)) throw new Error("INVALID_DIRECTORY");
  const tokens = new Map<string, string | null>();
  for (const row of rows) {
    if (typeof row?.slug !== "string") continue;
    tokens.set(
      row.slug,
      isPublicAreaToken(row.token) && !tokens.has(row.slug) ? row.token : null,
    );
  }
  return PUBLIC_MAP_AREAS.flatMap((area) => {
    const token = tokens.get(area.slug);
    return token
      ? [
          {
            ...area,
            href: publicAreaUrl(area.slug, token, PUBLIC_MAP_CANONICAL_ORIGIN),
          },
        ]
      : [];
  });
}
