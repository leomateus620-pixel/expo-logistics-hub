import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "@/lib/app-router-testing";
import { CronogramaModuleShell } from "@/components/cronograma-eventos/CronogramaModuleShell";
import { closeMobileOverlays } from "@/components/cronograma-eventos/mobile/mobileOverlayStore";
import { buildWeeklySummary } from "@/lib/cronograma-weekly-summary";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ signOut: vi.fn() }) }));
vi.mock("@/hooks/useGoogleCalendarConnection", () => ({
  useGoogleCalendarConnection: () => ({
    retry: {},
    connect: {},
    disconnect: {},
    flowPhase: "idle",
  }),
}));
vi.mock("@/hooks/usePushRegistration", () => ({
  usePushRegistration: () => ({
    status: "registered",
    hasDevice: true,
    configured: true,
  }),
}));
vi.mock("@/hooks/useCronogramaWeeklySummary", () => ({
  useCronogramaWeeklySummary: () => ({
    summary: buildWeeklySummary([], { userId: null }),
  }),
}));

afterEach(() => {
  closeMobileOverlays();
  vi.restoreAllMocks();
});

it("agrupa as ferramentas em Mais e compartilha a segunda linha entre resumo e busca", () => {
  const match = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    ...match(query),
    matches: query.includes("max-width"),
  }));
  render(
    <MemoryRouter initialEntries={["/cronograma-eventos"]}>
      <CronogramaModuleShell>
        <main />
      </CronogramaModuleShell>
    </MemoryRouter>,
  );

  const more = screen.getByRole("button", { name: "Mais" });
  const tools = document.getElementById(more.getAttribute("aria-controls")!)!;
  const mobile = document.querySelector<HTMLElement>(
    ".cronograma-command-layer__mobile",
  )!;
  expect(
    within(mobile).getByRole("button", { name: "Sala dos Voluntários" }),
  ).toBeInTheDocument();
  expect(
    within(mobile).getByRole("button", { name: /Resumo da semana/ }),
  ).toBeInTheDocument();
  expect(more).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(more);
  expect(more).toHaveAttribute("aria-expanded", "true");
  for (const name of [
    /Google Agenda/,
    /Preparação/,
    /Sair do sistema/,
    /Notificações/,
  ]) {
    expect(within(tools).getByRole("button", { name })).toBeInTheDocument();
  }
  fireEvent.keyDown(more, { key: "Escape" });
  expect(more).toHaveFocus();
  expect(tools).not.toHaveAttribute("data-open");
  fireEvent.click(more);
  fireEvent.click(screen.getByRole("button", { name: "Abrir busca" }));
  expect(more).toHaveAttribute("aria-expanded", "false");
  expect(within(mobile).getByRole("searchbox")).toBeInTheDocument();
  expect(
    within(mobile).queryByRole("button", { name: /Resumo da semana/ }),
  ).toBeNull();
});
