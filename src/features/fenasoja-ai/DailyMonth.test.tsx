import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MemoryRouter } from "@/lib/app-router-testing";
import { buildCronogramaViewSearchParams } from "@/lib/cronograma-timeline";
import CronogramaEventosPage from "@/pages/CronogramaEventosPage";
import { destinationPath } from "./routes";

const state = vi.hoisted(() => ({ mobile: false, fallback: false }));
vi.mock("@/hooks/useCurrentOrg", () => ({
  useCurrentOrg: () => ({ orgId: "qa" }),
}));
vi.mock("@/hooks/useOrgCommissions", () => ({
  useOrgCommissions: () => ({ units: [], commissions: [] }),
}));
vi.mock("@/hooks/useCronogramaEventos", () => ({
  useCronogramaEventos: () => ({
    events: [
      {
        id: "1",
        title: "Com início no mês",
        status: "concluido",
        startDate: "2026-11-30",
        endDate: "2026-12-03",
      },
      {
        id: "2",
        title: "Com início anterior",
        status: "concluido",
        startDate: "2026-10-31",
        endDate: "2026-11-02",
      },
      {
        id: "3",
        title: "Encerrado por data",
        status: "planejado",
        startDate: "2026-11-13",
      },
      {
        id: "4",
        title: "Sem data exata",
        status: "concluido",
        startDate: "2026-11-15",
      },
    ].map((e) => ({ ...e, sourceYear: 2026, hasExactDate: e.id !== "4" })),
    isSeedFallback: state.fallback,
    create: {},
  }),
  useCronogramaEventHistory: () => ({}),
}));
vi.mock("@/hooks/useCronogramaWeeklySummary", () => ({
  useCronogramaWeeklySummary: () => ({ summary: { eventIds: [] } }),
}));
vi.mock("@/hooks/useCronogramaDashboardActivity", () => ({
  useCronogramaDashboardActivity: () => ({ logs: [] }),
}));
vi.mock("@/hooks/useCronogramaDashboardData", () => ({
  useCronogramaDashboardData: () => ({}),
}));
vi.mock(
  "@/features/agenda-meeting-intelligence/hooks/useMeetingEventPermissions",
  () => ({
    useMeetingEventPermissions: () => null,
    meetingContext: () => null,
  }),
);
vi.mock("@/hooks/useCronogramaMobilePresentation", () => ({
  useCronogramaMobilePresentation: () => state.mobile,
  shouldReleaseClosedMobileSelection: () => false,
}));
vi.mock("@/components/cronograma-eventos/EventDrawer", () => ({
  EventDrawer: () => null,
}));
vi.mock("@/components/cronograma-eventos/mobile/MobileEventScreen", () => ({
  MobileEventScreen: () => null,
}));

function openMonth() {
  const url = destinationPath({ kind: "agenda", month: "2026-11" })!;
  render(
    <MemoryRouter initialEntries={[url]}>
      <CronogramaEventosPage />
    </MemoryRouter>,
  );
}

it.each([false, true])(
  "aplica o mês de início e o status explícito, inclusive após recarga (celular %s)",
  async (mobile) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-15T12:00:00-03:00"));
    state.mobile = mobile;
    state.fallback = false;
    const navigation = vi
      .spyOn(performance, "getEntriesByType")
      .mockReturnValue([{ type: "reload" } as PerformanceNavigationTiming]);
    try {
      openMonth();
      expect(screen.getByText(/^Com início no mês$/i)).toBeVisible();
      expect(screen.getByText("Exibindo 1 de 1 evento.")).toBeInTheDocument();
      expect(screen.queryByText(/^Encerrado por data$/i)).toBeNull();
      expect(screen.queryByText(/^Com início anterior$/i)).toBeNull();
      expect(screen.queryByText(/^Sem data exata$/i)).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Limpar mês" }));
      expect(
        await screen.findByText("Exibindo 4 de 4 eventos."),
      ).toBeInTheDocument();
    } finally {
      navigation.mockRestore();
      vi.useRealTimers();
    }
  },
);

it("ignora dados de exemplo e elimina o recorte ao mudar de aba", () => {
  state.mobile = false;
  state.fallback = true;
  openMonth();
  expect(screen.queryByText(/^Com início no mês$/i)).toBeNull();
  expect(screen.queryByText(/Exibindo 0 de 0/)).toBeNull();
  const search = new URLSearchParams(
    "view=completed&completedMonth=2026-11&event=um",
  );
  const next = buildCronogramaViewSearchParams(search, "completed", "timeline");
  expect(next.get("completedMonth")).toBeNull();
  expect(next.get("event")).toBe("um");
});
