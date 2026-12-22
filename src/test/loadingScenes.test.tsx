import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CommercialMapBootLoader } from "@/features/commercial-map/components/CommercialMapBootLoader";
import {
  beginCommercialMapBoot,
  markCommercialMapStage,
  resetCommercialMapReady,
} from "@/features/commercial-map/utils/performanceDiagnostics";
import { AuthStatus } from "@/features/portal-auth/AuthStatus";
import { CronogramaRouteLoading } from "@/components/cronograma-eventos/CronogramaRouteState";
import { AgendaContentLoading } from "@/components/cronograma-eventos/AgendaContentLoading";
import { VenueLoadingScene } from "@/components/venue-events/VenueLoadingScene";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function report(...marks: string[]) {
  await act(async () => {
    marks.forEach((name) => markCommercialMapStage(name));
  });
}

function expectPercent(percent: number) {
  const meter = screen.getByRole("progressbar", { name: "Preparação do mapa" });
  expect(screen.queryByRole("button", { name: /abrir lista/i })).toBeNull();
  expect(meter).toHaveAttribute("aria-valuenow", String(percent));
  expect(meter.firstElementChild).toHaveStyle({
    transform: "scaleX(" + percent / 100 + ")",
  });
  const value = document.querySelector(".commercial-map-boot__percentage");
  expect(value?.textContent).toBe(percent + "%");
  expect(value).toHaveAttribute("aria-hidden", "true");
}

describe("Mapa Comercial", () => {
  beforeEach(() => {
    beginCommercialMapBoot();
  });

  it("apresenta a medida atual e libera a superfície na própria marca de prontidão", async () => {
    const view = render(<CommercialMapBootLoader />);
    expectPercent(0);
    expect(view.container.querySelector(".boot-landscape")).toHaveAttribute(
      "data-arrival",
    );
    await report("essential-data:ok", "critical-scene:start");
    expectPercent(23);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Montando terreno, vias e lotes",
    );
    await report("critical-scene:end", "texture-upload:start");
    expectPercent(55);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparando as texturas do parque",
    );
    await report("essential-scene:prepared");
    expectPercent(85);
    await report("commercial-map-ready");
    expect(view.container).toBeEmptyDOMElement();
    view.rerender(<CommercialMapBootLoader force />);
    expectPercent(100);
    expect(view.container.querySelector(".boot-landscape")).not.toHaveAttribute(
      "data-arrival",
    );
    expect(screen.getByRole("status")).toHaveTextContent("Mapa preparado");
    expect(view.container.querySelectorAll("[data-state=done]")).toHaveLength(
      4,
    );
    view.rerender(<CommercialMapBootLoader />);
    expect(view.container).toBeEmptyDOMElement();
  });

  it("abre em 85% com os marcos em cache, sem repetir o traço de entrada ao retomar", async () => {
    await report(
      "essential-data:cached",
      "critical-scene:end",
      "essential-scene:prepared",
    );
    const { container, rerender } = render(
      <CommercialMapBootLoader force active={false} />,
    );
    const landscape = container.querySelector(".boot-landscape");
    expectPercent(85);
    expect(landscape).not.toHaveAttribute("data-arrival");
    expect(container.querySelector("[data-map-boot]")).toHaveAttribute(
      "data-inactive",
    );
    rerender(<CommercialMapBootLoader force />);
    expect(container.querySelector(".boot-landscape")).toBe(landscape);
    expect(container.querySelector("[data-map-boot]")).not.toHaveAttribute(
      "data-inactive",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Controles e navegação",
    );
    expectPercent(85);
  });

  it("respeita marcas fora de ordem, cache e recuperação sem contar duas vezes", async () => {
    await report("essential-scene:prepared", "critical-scene:end");
    const { rerender } = render(<CommercialMapBootLoader force />);
    expectPercent(62);
    expect(screen.getByRole("status")).toHaveTextContent("Dados comerciais");
    await report("essential-data:cached", "essential-data:ok");
    expectPercent(85);
    await act(async () => resetCommercialMapReady());
    rerender(<CommercialMapBootLoader force recovering />);
    expectPercent(55);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reconectando ao servidor",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("oferece só a nova tentativa em demora ou erro e mantém o progresso durante a espera", async () => {
    vi.useFakeTimers({
      toFake: ["performance", "setInterval", "clearInterval"],
    });
    const retry = vi.fn();
    const { container, rerender } = render(
      <CommercialMapBootLoader onRetry={retry} active={false} />,
    );
    act(() => vi.advanceTimersByTime(32_000));
    expectPercent(0);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<CommercialMapBootLoader onRetry={retry} />);
    await report("essential-data:ok");
    expect(screen.queryByRole("button")).toBeNull();
    act(() => vi.advanceTimersByTime(30_250));
    expectPercent(23);
    expect(container.querySelector("[data-map-boot=slow]")).toHaveAttribute(
      "data-map-boot-wait",
    );
    expect(screen.queryByText(/lista/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(retry).toHaveBeenCalledOnce();
    rerender(
      <CommercialMapBootLoader onRetry={retry} error="Falha da visualização" />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Falha da visualização",
    );
    expect(screen.queryByText(/lista/i)).toBeNull();
    expect(screen.getByRole("button")).toHaveTextContent("Tentar novamente");
    expectPercent(23);
  });
});

describe("Aberturas sem medição", () => {
  it("anuncia uma mensagem, mantém o rótulo do chamador e deixa a tela sair sem animação", () => {
    const { rerender, container } = render(<AuthStatus />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Verificando sua sessão…",
    );
    rerender(<AuthStatus scene="portal" message="Abrindo o portal…" />);
    expect(screen.getByRole("status")).toHaveTextContent("Abrindo o portal…");
    expect(container).toHaveTextContent("FENASOJA");
    rerender(<CronogramaRouteLoading label="Preparando a Contagem Oficial…" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparando a Contagem Oficial…",
    );
    rerender(<VenueLoadingScene label="Abrindo a agenda…" venueSlug="arena" />);
    expect(container.querySelector("[data-venue=arena]")).toBeInTheDocument();
    rerender(
      <VenueLoadingScene
        label="Carregando a programação…"
        venueSlug="restaurante"
        querying
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Carregando a programação…",
    );
    expect(
      container.querySelector("[data-settled] [data-venue=restaurante]"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(container).not.toHaveTextContent("%");
    rerender(<button>Conteúdo</button>);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button")).toBeEnabled();
  });

  it.each(["timeline", "calendar", "overview", "workspace"] as const)(
    "reserva a região de %s",
    (view) => {
      const { container } = render(
        <AgendaContentLoading view={view} label="Carregando os eventos…" />,
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "Carregando os eventos…",
      );
      expect(container.querySelector("[aria-busy=true]")).toHaveAttribute(
        "data-shape",
        view,
      );
      expect(screen.queryByRole("progressbar")).toBeNull();
    },
  );

  it("isola os vetores e remove os observadores ao desmontar", () => {
    const add = vi.spyOn(document, "addEventListener");
    const remove = vi.spyOn(document, "removeEventListener");
    const { container, unmount } = render(
      <>
        <AuthStatus />
        <AuthStatus />
      </>,
    );
    const ids = Array.from(
      container.querySelectorAll("svg [id]"),
      (node) => node.id,
    );
    expect(new Set(ids).size).toBe(ids.length);
    const listeners = add.mock.calls.filter(
      ([type]) => type === "visibilitychange",
    );
    expect(listeners).toHaveLength(2);
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(container.querySelectorAll("[data-motion-paused]")).toHaveLength(2);
    unmount();
    for (const [type, cb] of listeners)
      expect(remove).toHaveBeenCalledWith(type, cb);
  });
});
