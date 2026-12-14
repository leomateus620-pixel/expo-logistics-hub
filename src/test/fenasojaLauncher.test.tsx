import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/lib/app-router-testing";
import { LogisticsCycleProvider } from "@/contexts/LogisticsCycleProvider";
import { WorkersLauncherSlot } from "@/components/WorkersLauncherSlot";
import { Entry } from "@/features/fenasoja-ai/Entry";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "test-user" },
    session: { access_token: "test" },
  }),
}));
vi.mock("@/hooks/useCurrentOrg", () => ({
  useCurrentOrg: () => ({ orgId: "test-org" }),
}));
vi.mock("@/features/fenasoja-ai/Orb", () => ({
  Sunrise: () => <canvas />,
  Horizon: () => null,
}));

function show(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={new QueryClient()}>
        <LogisticsCycleProvider>
          <WorkersLauncherSlot surface="map" />
          <WorkersLauncherSlot surface="agenda" />
          <WorkersLauncherSlot />
          <Entry />
        </LogisticsCycleProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("Fenasoja IA nos cabeçalhos", () => {
  it.each([
    ["/mapa-comercial", "map"],
    ["/comissoes/gastronomia/mapa-comercial/", "map"],
    ["/cronograma-eventos/", "agenda"],
    ["/eventos-restaurante-arena", "module"],
  ])(
    "usa um único botão em %s e devolve o foco ao fechar",
    async (path, surface) => {
      show(path);
      const findLauncher = () =>
        screen.findByRole("button", { name: "Abrir Fenasoja IA" });
      const button = await findLauncher();
      expect(button.parentElement).toHaveAttribute(
        "data-workers-launcher-slot",
        surface,
      );
      expect(document.querySelector(".fa-launch")).toBeNull();
      fireEvent.keyDown(window, { ctrlKey: true, shiftKey: true, key: "K" });
      expect(button).toHaveAttribute("aria-expanded", "false");
      fireEvent.keyDown(window, { ctrlKey: true, key: "k" });
      await waitFor(() =>
        expect(document.querySelector(".fa-composer textarea")).toHaveFocus(),
      );
      fireEvent.keyDown(window, { metaKey: true, key: "k" });
      expect(await findLauncher()).toHaveFocus();
      fireEvent.click(await findLauncher());
      expect(
        screen.getByRole("button", { name: "Minimizar Fenasoja IA" }),
      ).toHaveAttribute("aria-expanded", "true");
      fireEvent.keyDown(window, { altKey: true, code: "KeyJ", key: "j" });
      expect(await findLauncher()).toHaveFocus();
    },
  );

  it.each([
    "/equipe-ia",
    "/admin/workers/uso",
    "/login/mapa-comercial",
    "/portal/publico",
  ])("deixa o atalho livre em %s", (path) => {
    show(path);
    expect(fireEvent.keyDown(window, { ctrlKey: true, key: "k" })).toBe(true);
    expect(
      document.querySelector(".workers-launcher-button, .fa-shell"),
    ).toBeNull();
  });
});
