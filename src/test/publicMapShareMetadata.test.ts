import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PUBLIC_MAP_AREAS,
  publicAreaUrl,
} from "@/features/commercial-map/public/publicAreaRegistry";
import { canPreviewPublicArea } from "@/features/commercial-map/public/publicShareAccess";
import {
  publicShareHead,
  applyPublicShareMetadata,
} from "@/features/commercial-map/public/publicShareMetadata";
import { PARK_SHARE_IMAGE } from "@/features/commercial-map/public/park/parkShareMetadata";

const slug = "espaco-automovel";
const token = "synthetic-area-link-0123456789";
const origin = "https://mapafenasoja.com";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.head.innerHTML = "";
});

describe("Prévias individuais do mapa público", () => {
  it("usa uma imagem exclusiva por área, com a mesma URL dos dois fluxos de cópia", () => {
    const images = new Set<string>();
    for (const area of PUBLIC_MAP_AREAS) {
      const head = publicShareHead(area.slug, token, true);
      const value = (key: string) => {
        const entries = head.meta.filter(
          (m) => m.property === key || m.name === key,
        );
        expect(entries).toHaveLength(1);
        return entries[0].content!;
      };
      const url = publicAreaUrl(area.slug, token, origin);
      expect(url).toBe(`${origin}/areas/${area.slug}/${token}?v=2`);
      expect(value("og:url")).toBe(url);
      expect(head.links).toEqual([{ rel: "canonical", href: url }]);
      expect(value("og:title")).toBe(value("twitter:title"));
      expect(value("og:description")).toContain(area.shortName);
      expect(value("og:image:alt")).toContain(area.name);
      expect(value("twitter:card")).toBe("summary_large_image");
      expect(value("robots")).toBe("noindex, nofollow");
      const image = value("og:image");
      expect(image).toBe(value("twitter:image"));
      expect(image).toContain(origin + "/");
      expect(image).toContain(area.slug);
      expect(image).not.toContain(token);
      images.add(image);
    }
    expect(images.size).toBe(PUBLIC_MAP_AREAS.length);
  });

  it("consulta a revisão anônima e não carrega inventário nem sessão", async () => {
    const request = vi
      .fn()
      .mockResolvedValue(Response.json({ slug, revision: "r1" }));
    vi.stubGlobal("fetch", request);
    expect(await canPreviewPublicArea(slug, token)).toBe(true);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/rpc\/public_map_scope_revision$/),
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        body: JSON.stringify({ _slug: slug, _token: token }),
      }),
    );
  });

  it("rejeita área desconhecida e token malformado antes da consulta", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    expect(await canPreviewPublicArea("inexistente", token)).toBe(false);
    expect(await canPreviewPublicArea(slug, "curto")).toBe(false);
    expect(request).not.toHaveBeenCalled();
    expect(
      JSON.stringify(publicShareHead("inexistente", token, true)),
    ).not.toContain(token);
  });

  it.each([
    new Response(null, { status: 403 }),
    new Response(null, { status: 500 }),
    new Response("indisponível"),
    Response.json({ slug: "exporural", revision: "r1" }),
    Response.json({ slug }),
  ])(
    "mantém a prévia neutra com recusa, erro ou escopo divergente (%#)",
    async (response) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
      const allowed = await canPreviewPublicArea(slug, token);
      expect(allowed).toBe(false);
      const content = JSON.stringify(publicShareHead(slug, token, allowed));
      expect(content).toContain(PARK_SHARE_IMAGE);
      expect(content).not.toMatch(
        /Espaço do Automóvel|espaco-automovel|og:url|Gestão Operacional/,
      );
      expect(content).not.toContain(token);
    },
  );

  it("limita a espera pela autorização sem derrubar a rota", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      (_: string, init: RequestInit) =>
        new Promise((_, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new Error("timeout")),
          );
        }),
    );
    const pending = canPreviewPublicArea(slug, token);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await pending).toBe(false);
  });

  it("remove duplicações e limpa o escopo quando o acesso é revogado", () => {
    document.head.innerHTML =
      '<meta property="og:image" content="painel"><meta property="og:image" content="dupla">';
    applyPublicShareMetadata(slug, token, true);
    expect(document.title).toBe("Espaço do Automóvel · Fenasoja 2028");
    expect(document.querySelectorAll('meta[property="og:image"]')).toHaveLength(
      1,
    );
    expect(
      document.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    ).toContain(token);
    applyPublicShareMetadata(slug, token, false);
    expect(document.head.innerHTML).not.toMatch(
      /Espaço do Automóvel|espaco-automovel|og:url|canonical|painel/,
    );
    expect(document.head.innerHTML).not.toContain(token);
    expect(document.head.innerHTML).toContain(PARK_SHARE_IMAGE);
  });
});
