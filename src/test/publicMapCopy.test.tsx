import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PublicMapLinksDialog } from "@/features/commercial-map/public/PublicMapLinksDialog";
import { PublicInterestDialog } from "@/features/commercial-map/public/PublicInterestDialog";

vi.mock("@/features/commercial-map/public/usePublicMapLinks", () => ({
  usePublicMapLinks: () => ({
    data: [
      {
        id: "sample",
        slug: "espaco-automovel",
        displayName: "Espaço do Automóvel",
        isActive: true,
        token: "synthetic-user-test-only-0000",
        scopeKind: "ENTITY_SET",
      },
    ],
  }),
}));
vi.mock("@/features/commercial-map/public/publicMapAdminService", () => ({
  fetchPublicMapInterest: async () => ({ areas: [], lots: [], daily: [] }),
  setPublicMapLinkActive: vi.fn(),
}));
vi.mock("@/features/commercial-map/public/park/parkData", () => ({
  getParkPublicationStatus: async () => false,
}));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  [
    PublicMapLinksDialog,
    "Links públicos",
    "Copiar link de Espaço do Automóvel",
  ],
  [PublicInterestDialog, "Interesse por áreas e lotes", "Copiar link"],
] as const)(
  "copia o endereço da área com a versão da prévia em %s",
  async (Dialog, trigger, copy) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "navigator",
      Object.create(navigator, { clipboard: { value: { writeText } } }),
    );
    vi.stubEnv("VITE_PUBLIC_MAP_ORIGIN", "https://mapafenasoja.com");
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <Dialog />
        </TooltipProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: trigger }));
    fireEvent.click(await screen.findByRole("button", { name: copy }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      "https://mapafenasoja.com/areas/espaco-automovel/synthetic-user-test-only-0000?v=2",
    );
  },
);
