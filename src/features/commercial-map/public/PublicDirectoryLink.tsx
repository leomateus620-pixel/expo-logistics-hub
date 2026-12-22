import type { MouseEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { PUBLIC_MAP_CANONICAL_ORIGIN, isPublicParkPath } from "./publicMapHost";

// A direct link or QR may have come from another site. Never go back blindly.
// Only traverse known park views when the previous destination is our directory.
function returnToDirectory(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  const navigation = (
    window as Window & {
      navigation?: {
        currentEntry: { index: number } | null;
        entries(): Array<{ url: string | null }>;
      };
    }
  ).navigation;
  if (!navigation?.currentEntry) return;
  const entries = navigation.entries();
  const current = navigation.currentEntry.index;
  for (let i = current - 1; i >= 0; i--) {
    const previous = entries[i]?.url;
    if (!previous) return;
    const url = new URL(previous);
    if (url.origin !== PUBLIC_MAP_CANONICAL_ORIGIN) return;
    if (url.pathname === "/") {
      event.preventDefault();
      history.go(i - current);
      return;
    }
    if (!isPublicParkPath(location.pathname) || !isPublicParkPath(url.pathname))
      return;
  }
}

export function PublicDirectoryLink() {
  return (
    <a
      className="public-directory-link"
      href={PUBLIC_MAP_CANONICAL_ORIGIN + "/"}
      onClick={returnToDirectory}
      referrerPolicy="no-referrer"
      aria-label="Todos os mapas"
    >
      <ArrowLeft aria-hidden="true" />
      <span>Todos os mapas</span>
      <span aria-hidden="true">Mapas</span>
    </a>
  );
}
