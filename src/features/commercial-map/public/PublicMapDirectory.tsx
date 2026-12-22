import {
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Globe2, MapPinned, RefreshCw } from "lucide-react";
import { PARK_SHARE_IMAGE } from "./park/parkShareMetadata";
import { getParkPublicationStatus } from "./park/parkData";
import { PUBLIC_PARK_URL } from "./publicMapHost";
import { getPublicArea } from "./publicAreaRegistry";
import { publicAreaIcon } from "./publicAreaIcon";
import {
  getDirectoryAreas,
  type DirectoryArea,
} from "./publicMapDirectoryData";
import brand from "./park/fenasoja.webp";
import "./public-map-directory.css";

const options = {
  retry: false,
  gcTime: 0,
  networkMode: "always",
  refetchOnWindowFocus: true,
  meta: { persist: false },
} as const;
const groupId = (pavilion: boolean) => (pavilion ? "pavilhoes" : "externas");
const parkId = "parque-completo";

type ReturnPoint = { slug: string; scroll: number };
function readReturnPoint(): ReturnPoint | null {
  const point = history.state?.mapReturn;
  return point &&
    Number.isFinite(point.scroll) &&
    (point.slug === parkId || getPublicArea(point.slug))
    ? point
    : null;
}

// Store only presentation state on this history entry. The browser owns navigation.
function rememberCard(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey
  )
    return;
  const mapReturn = { slug: event.currentTarget.id, scroll: window.scrollY };
  history.replaceState({ ...history.state, mapReturn }, "");
}

function useDirectoryReturn(areasPending: boolean, parkPending: boolean) {
  const client = useQueryClient();
  const [point, setPoint] = useState(readReturnPoint);
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return; // A fresh document already performs both reads.
      setPoint(readReturnPoint());
      void client.resetQueries({ queryKey: ["public-directory"] });
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [client]);

  useLayoutEffect(() => {
    if (!point || areasPending || (point.slug === parkId && parkPending))
      return;
    const { slug, scroll } = point;
    const section =
      slug === parkId
        ? "parque"
        : groupId(getPublicArea(slug)?.kind === "PAVILION");
    const target =
      document.getElementById(slug) ??
      document.getElementById(section) ??
      document.getElementById("areas");
    window.scrollTo(0, scroll);
    target?.focus({ preventScroll: true });
    const rect = target?.getBoundingClientRect();
    if (
      rect &&
      rect.height &&
      (rect.bottom <= 0 || rect.top >= window.innerHeight)
    )
      target?.scrollIntoView({ block: "nearest" });
    setPoint(null);
  }, [point, areasPending, parkPending]);
}

function EnterMark() {
  return (
    <span className="map-directory__enter">
      Entrar
      <span>
        <ArrowRight aria-hidden="true" />
      </span>
    </span>
  );
}

function AreaCard({ area }: { area: DirectoryArea }) {
  const pavilion = area.kind === "PAVILION";
  const { Icon, tone } = publicAreaIcon(area.slug, pavilion);
  const label = pavilion ? area.shortName : area.name;
  return (
    <li>
      <a
        className="map-directory__card"
        data-tone={tone}
        id={area.slug}
        href={area.href}
        onClick={rememberCard}
      >
        <span className="map-directory__icon">
          <Icon aria-hidden="true" />
        </span>
        <span className="map-directory__label">{label}</span>
        <EnterMark />
      </a>
    </li>
  );
}

function AreaGroup({
  pavilion,
  areas,
}: {
  pavilion: boolean;
  areas?: DirectoryArea[];
}) {
  const id = groupId(pavilion);
  const items = areas?.filter(
    (area) => (area.kind === "PAVILION") === pavilion,
  );
  return (
    <section aria-labelledby={id} aria-busy={!items}>
      <h2 id={id} tabIndex={-1}>
        {pavilion ? "Pavilhões" : "Áreas externas"}
      </h2>
      {items?.length === 0 ? (
        <p>Nenhuma opção disponível nesta seção.</p>
      ) : (
        <ul
          className={`map-directory__grid map-directory__grid--${id}`}
          aria-hidden={!items}
        >
          {items
            ? items.map((area) => <AreaCard key={area.slug} area={area} />)
            : Array.from({ length: pavilion ? 7 : 3 }, (_, i) => (
                <li key={i} className="map-directory__placeholder" />
              ))}
        </ul>
      )}
    </section>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <button type="button" onClick={onRetry}>
      <RefreshCw aria-hidden="true" size={17} />
      Tentar novamente
    </button>
  );
}

export default function PublicMapDirectory() {
  const areas = useQuery({
    ...options,
    queryKey: ["public-directory", "areas"],
    queryFn: ({ signal }) => getDirectoryAreas(signal),
  });
  const park = useQuery({
    ...options,
    queryKey: ["public-directory", "park"],
    queryFn: ({ signal }) => getParkPublicationStatus(signal),
  });
  useDirectoryReturn(areas.isPending, park.isPending);
  const published = park.data === true && !park.isError;
  const banner = (
    <>
      <span className="map-directory__icon">
        <MapPinned aria-hidden="true" />
      </span>
      <span className="map-directory__park-text">
        <strong>Parque Completo</strong>
        <span id="park-description">
          {published
            ? "Explore todos os pavilhões e setores publicados no mapa 3D."
            : park.isPending
              ? "Verificando a publicação…"
              : park.isError
                ? "Não foi possível verificar a publicação."
                : "Publicação pausada."}
        </span>
      </span>
    </>
  );

  return (
    <main
      className="map-directory"
      style={{ "--park-image": `url("${PARK_SHARE_IMAGE}")` } as CSSProperties}
    >
      <div className="map-directory__panel">
        <header>
          <Globe2 aria-hidden="true" />
          <h1>Mapa da FENASOJA</h1>
          <p>
            Escolha um pavilhão, uma área externa ou explore o parque completo.
          </p>
          <img src={brand} width="58" height="58" alt="" />
        </header>
        <div className="map-directory__body">
          {areas.isError || areas.data?.length === 0 ? (
            <section
              id="areas"
              tabIndex={-1}
              className="map-directory__message"
              role="status"
            >
              {areas.isError
                ? "Não foi possível carregar as áreas"
                : "Nenhuma área publicada no momento. Tente novamente mais tarde."}
              <Retry onRetry={() => void areas.refetch()} />
            </section>
          ) : (
            <>
              {areas.isPending && (
                <span className="sr-only" role="status">
                  Verificando as áreas disponíveis…
                </span>
              )}
              <AreaGroup pavilion areas={areas.data} />
              <AreaGroup pavilion={false} areas={areas.data} />
            </>
          )}
          <section aria-label="Mapa geral" id="parque" tabIndex={-1}>
            {published ? (
              <a
                className="map-directory__park"
                id={parkId}
                href={PUBLIC_PARK_URL}
                onClick={rememberCard}
              >
                {banner}
                <EnterMark />
              </a>
            ) : (
              <div className="map-directory__park" role="status">
                {banner}
                {park.isError && <Retry onRetry={() => void park.refetch()} />}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
