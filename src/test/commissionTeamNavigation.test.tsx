import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/lib/app-router-testing";
import { Route, Routes } from "@/lib/app-router";
import { CommissionModuleRoutes } from "@/routes/-app-routes";

vi.mock("@/hooks/useCapabilities", () => ({
  useCapabilities: () => ({
    isLoading: false,
    hasCapability: () => true,
    capSet: new Set(["map.view"]),
  }),
}));
vi.mock("@/hooks/useCurrentOrg", () => ({
  useCurrentOrg: () => ({ isLoading: false, myRole: "admin" }),
}));
vi.mock("@/components/OrgGuard", () => ({
  default: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/components/AuthGuard", () => ({
  default: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/pages/commissions/CommissionVolunteerTeamPage", () => ({
  default: () => <p>Equipe de apoio</p>,
}));
afterEach(cleanup);

it.each([
  "exporural",
  "industria-comercio-servicos",
  "industria-comercio-e-servicos",
  "espaco-automovel",
])(
  "keeps the team of %s when the outgoing commission route sees the new URL",
  async (slug) => {
    render(
      <MemoryRouter initialEntries={["/comissoes/" + slug + "/equipe"]}>
        <Routes>
          <Route
            path="/comissoes/:moduleSlug/*"
            element={<CommissionModuleRoutes />}
          />
          <Route path="/mapa-comercial" element={<p>Mapa completo</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText("Equipe de apoio")).toBeVisible();
    expect(screen.queryByText("Mapa completo")).toBeNull();
  },
);
it("keeps full map access for a map.view user opening the map", async () => {
  render(
    <MemoryRouter initialEntries={["/comissoes/exporural/mapa-comercial"]}>
      <Routes>
        <Route
          path="/comissoes/:moduleSlug/*"
          element={<CommissionModuleRoutes />}
        />
        <Route path="/mapa-comercial" element={<p>Mapa completo</p>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText("Mapa completo")).toBeVisible();
});
