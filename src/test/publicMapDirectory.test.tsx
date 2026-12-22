import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { PublicMapProviders } from "@/features/commercial-map/public/PublicMapApp";
import PublicMapDirectory from "@/features/commercial-map/public/PublicMapDirectory";
import { PublicDirectoryLink } from "@/features/commercial-map/public/PublicDirectoryLink";
import {
  PUBLIC_MAP_AREAS,
  publicAreaUrl,
} from "@/features/commercial-map/public/publicAreaRegistry";
import {
  isPublicMapRoot,
  PUBLIC_PARK_URL,
  resolveCanonicalRedirect,
} from "@/features/commercial-map/public/publicMapHost";
import {
  directoryShareHead,
  parkShareHead,
} from "@/features/commercial-map/public/park/parkShareMetadata";

const root = "https://mapafenasoja.com/";
const approved = PUBLIC_MAP_AREAS.filter((area) => area.slug !== "pavilhao-7");
const row = (slug: string) => ({ slug, token: crypto.randomUUID() });
const rows = approved.map((area) => row(area.slug));
const show = () =>
  render(
    <PublicMapProviders>
      <PublicMapDirectory />
    </PublicMapProviders>,
  );
const reply = (areas: unknown, park: boolean | Error = true) => {
  const request = vi.fn(async (url: string) => {
    const response = url.endsWith("/public_map_directory") ? areas : park;
    if (response instanceof Error) throw response;
    return Response.json(response);
  });
  vi.stubGlobal("fetch", request);
  return request;
};
const restore = () =>
  fireEvent(window, new PageTransitionEvent("pageshow", { persisted: true }));

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("entrada pública por domínio", () => {
  it("reserva apenas a raiz exata e preserva aliases e consultas do parque", () => {
    expect(isPublicMapRoot("mapafenasoja.com", "/")).toBe(true);
    expect(isPublicMapRoot("www.mapafenasoja.com", "/")).toBe(true);
    for (const host of [
      "localhost",
      "fenasojagestao.com",
      "id-preview--mapa.lovable.app",
      "mapafenasoja.com.exemplo.net",
    ])
      expect(isPublicMapRoot(host, "/")).toBe(false);
    for (const path of [
      "/parque-completo",
      "/q/a",
      "/portal",
      "/mapa-comercial",
      "/areas/exporural/teste",
      "/outro",
    ])
      expect(isPublicMapRoot("mapafenasoja.com", path)).toBe(false);
    const location = {
      hostname: "www.mapafenasoja.com",
      pathname: "/",
      search: "?utm_source=whatsapp",
      hash: "",
    };
    expect(resolveCanonicalRedirect(location)).toBe(root + location.search);
    expect(
      resolveCanonicalRedirect({
        ...location,
        pathname: "/parque-completo",
        search: "?area=exporural&vista=lista",
      }),
    ).toBe(PUBLIC_PARK_URL + "?area=exporural&vista=lista");
  });

  it("mantém prévias próprias sem endereços de área no HTML geral", () => {
    const head = directoryShareHead();
    expect(head.meta).toContainEqual({
      title: "Mapa da FENASOJA | Pavilhões e áreas externas",
    });
    expect(head.meta).toContainEqual({ property: "og:url", content: root });
    expect(head.meta).toContainEqual({
      property: "og:image",
      content: expect.stringMatching(/^https:\/\/mapafenasoja\.com\//),
    });
    expect(head.links).toEqual([{ rel: "canonical", href: root }]);
    expect(JSON.stringify(head)).not.toMatch(
      /Gestão|\/areas\/|token|parque-completo/,
    );
    expect(parkShareHead().links[0].href).toBe(PUBLIC_PARK_URL);
  });
});

describe("diretório de mapas", () => {
  it("faz duas leituras públicas e gera os mesmos dez links da Gestão em ordem cadastral", async () => {
    history.replaceState(null, "", "/?utm_source=whatsapp");
    const request = reply([...rows].reverse());
    show();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    await screen.findByRole("link", { name: "Pavilhão 14 Entrar" });
    const cards = screen.getAllByRole("link");
    expect(cards.map((card) => card.id)).toEqual([
      ...approved.map((area) => area.slug),
      "parque-completo",
    ]);
    for (const [index, area] of approved.entries()) {
      const card = cards[index];
      expect(card).toHaveTextContent(
        area.kind === "PAVILION" ? area.shortName : area.name,
      );
      expect(card).toHaveTextContent("Entrar");
      expect(card).toHaveAttribute(
        "href",
        publicAreaUrl(area.slug, rows[index].token, root.slice(0, -1)),
      );
      expect(card).not.toHaveAttribute("target");
      expect(card.querySelector("button, a")).toBeNull();
    }
    expect(cards.at(-1)).toHaveAttribute("href", PUBLIC_PARK_URL);
    expect(request).toHaveBeenCalledTimes(2);
    for (const rpc of ["public_map_directory", "public_park_is_published"]) {
      expect(request).toHaveBeenCalledWith(
        expect.stringContaining("/rpc/" + rpc),
        expect.objectContaining({
          method: "POST",
          credentials: "omit",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          body: "{}",
          headers: expect.not.objectContaining({
            Authorization: expect.anything(),
          }),
        }),
      );
    }
    expect(document.querySelector("canvas")).toBeNull();
  });

  it("aceita uma nova publicação explícita do 7 e descarta nomes desconhecidos, duplicatas e credenciais inválidas", async () => {
    reply(
      [
        ...rows,
        row("pavilhao-7"),
        row("pavilhao-14"),
        row("desconhecido"),
        { slug: "exporural", token: "inválido" },
      ],
      false,
    );
    show();
    await screen.findByText("Publicação pausada.");
    expect(screen.getAllByRole("link").map((card) => card.id)).toEqual([
      "pavilhao-1",
      "pavilhao-3",
      "pavilhao-5",
      "pavilhao-7",
      "pavilhao-8",
      "pavilhao-12",
      "pavilhao-13",
      "industria-comercio-servicos-externo",
      "espaco-automovel",
    ]);
  });

  it("preserva o parque durante falha das áreas e permite repetir só a consulta que falhou", async () => {
    const request = reply(new Error());
    show();
    await screen.findByText("Não foi possível carregar as áreas");
    expect(screen.getByRole("link")).toHaveAttribute("href", PUBLIC_PARK_URL);
    request.mockResolvedValueOnce(Response.json(rows));
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    await screen.findByText("Exporural");
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("preserva as áreas na falha do parque e trata a ausência de destinos", async () => {
    reply(rows, new Error());
    show();
    await screen.findByText("Não foi possível verificar a publicação.");
    expect(screen.getAllByRole("link")).toHaveLength(10);
    reply([], false);
    restore();
    await screen.findByText(/Nenhuma área publicada/);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("revalida na restauração, troca o endereço rotacionado e devolve o foco à seção de um cartão removido", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 80,
      bottom: 140,
      height: 60,
    } as DOMRect);
    const scroll = vi.spyOn(window, "scrollTo");
    reply(rows);
    show();
    await screen.findByText("Pavilhão 14");
    const rotated = row("exporural");
    history.replaceState(
      { mapReturn: { slug: "pavilhao-14", scroll: 140 } },
      "",
    );
    reply([rotated, row("pavilhao-1")], false);
    restore();
    await waitFor(() => expect(screen.getByText("Pavilhões")).toHaveFocus());
    expect(screen.queryByText("Pavilhão 14")).toBeNull();
    expect(scroll).toHaveBeenCalledWith(0, 140);
    expect(screen.getByText("Exporural").closest("a")?.href).toContain(
      rotated.token,
    );
    expect(JSON.stringify(history.state)).not.toContain(rotated.token);
  });
});

describe("Todos os mapas", () => {
  it("tem destino seguro para uma entrada direta e nunca volta a uma origem externa", () => {
    const go = vi.spyOn(history, "go").mockImplementation(() => {});
    vi.stubGlobal("navigation", {
      currentEntry: { index: 1 },
      entries: () => [{ url: "https://example.org/" }],
    });
    render(<PublicDirectoryLink />);
    const link = screen.getByRole("link", { name: "Todos os mapas" });
    expect(link).toHaveAttribute("href", root);
    expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(go).not.toHaveBeenCalled();
  });

  it("retorna à seleção após mudanças de vista no parque sem interceptar nova aba", () => {
    history.replaceState(null, "", "/parque-completo?area=exporural");
    const go = vi.spyOn(history, "go").mockImplementation(() => {});
    vi.stubGlobal("navigation", {
      currentEntry: { index: 2 },
      entries: () => [{ url: root }, { url: PUBLIC_PARK_URL }],
    });
    render(<PublicDirectoryLink />);
    const link = screen.getByRole("link");
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link, { metaKey: true });
    expect(go).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(go).toHaveBeenCalledExactlyOnceWith(-2);
  });
});
