import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AgendaReportCard,
  type AgendaReportCardProps,
} from "@/components/cronograma-eventos/dashboard/AgendaReportCard";

const api = vi.hoisted(() => ({
  auth: vi.fn(),
  getSession: vi.fn(),
  retryVerification: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: api.auth }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: api.getSession } },
}));

function login(userId = "admin", sid = "session") {
  const user = { id: userId };
  return {
    user,
    session: {
      user,
      access_token: "a." + btoa(JSON.stringify({ session_id: sid })) + ".b",
    },
  };
}
const props: AgendaReportCardProps = {
  mode: "general",
  org: {
    myRole: "admin",
    orgId: "org",
    isError: false,
    isLoading: false,
    retryVerification: api.retryVerification,
  },
  events: [
    {
      id: "1",
      title: "Vistoria",
      summary: "Não exportar",
      status: "completed",
      category: "logistica",
      kind: "meeting",
      date: "2026-11-03",
      year: 2026,
      priority: "medium",
      owner: "Ana",
      commission: "Logística",
    },
  ],
  source: {
    isLoading: false,
    isRefreshing: false,
    isSeedFallback: false,
    isDatasetApplied: true,
    isSyncingRelationships: false,
    pendingRelationshipCount: 0,
    failedRelationshipCount: 0,
    relationshipSyncUnavailable: false,
    listRefreshFailed: false,
    retryRelationships: vi.fn().mockResolvedValue(undefined),
    refetch: vi.fn(),
  },
};
const start = () => screen.getByLabelText("Data inicial");
const exportButton = () => screen.getByRole("button", { name: "Baixar PDF" });
const download = vi.fn();
const post = vi.fn();
const terminate = vi.fn();
let finish: (data: ArrayBuffer | null) => void;

beforeEach(() => {
  vi.clearAllMocks();
  const auth = login();
  api.auth.mockReturnValue(auth);
  api.getSession.mockResolvedValue({ data: auth });
  api.retryVerification.mockResolvedValue({
    isSuccess: true,
    data: { org_id: "org", role: "admin" },
  });
  vi.stubGlobal(
    "Worker",
    class {
      onmessage!: (event: { data: ArrayBuffer | null }) => void;
      postMessage(report: unknown) {
        post(report);
        finish = (data) => this.onmessage({ data });
      }
      terminate = terminate;
    },
  );
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL() {
        return "blob:local";
      }
      static override revokeObjectURL() {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    download(this.download);
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each(["gestor", "operador", "presidente", "voluntario", null])(
  "oculta a ação para %s",
  (myRole) => {
    const view = render(
      <AgendaReportCard {...props} org={{ ...props.org, myRole }} />,
    );
    expect(view.container).toBeEmptyDOMElement();
    expect(post).not.toHaveBeenCalled();
    expect(api.retryVerification).not.toHaveBeenCalled();
  },
);

it("exige sessão e organização confirmadas", () => {
  const view = render(
    <AgendaReportCard {...props} org={{ ...props.org, orgId: null }} />,
  );
  expect(view.container).toBeEmptyDOMElement();
  for (const changes of [
    { loading: true },
    { verificationError: true },
    { session: null },
    { user: { id: "outro" } },
    { session: { access_token: "invalid" } },
  ]) {
    api.auth.mockReturnValue({ ...login(), ...changes });
    view.rerender(<AgendaReportCard {...props} />);
    expect(view.container).toBeEmptyDOMElement();
  }
});

it("bloqueia períodos invertidos e resultados vazios e limpa apenas o relatório", () => {
  render(<AgendaReportCard {...props} />);
  fireEvent.change(start(), { target: { value: "2026-12-10" } });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Nenhum evento concluído para estes filtros",
  );
  expect(exportButton()).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Data final"), {
    target: { value: "2026-12-09" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "A data final deve ser igual ou posterior à inicial",
  );
  expect(exportButton()).toBeDisabled();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getByRole("status")).toHaveTextContent("1 evento selecionado");
  expect(exportButton()).toBeEnabled();
});

it.each([
  [{ isSeedFallback: true }, "dados locais"],
  [{ listRefreshFailed: true }, "atualização da Agenda falhou"],
  [{ isDatasetApplied: false }, "Atualizando"],
  [{ relationshipSyncUnavailable: true }, "Sincronização indisponível"],
  [{ pendingRelationshipCount: 1 }, "vínculos pendentes"],
  [
    { pendingRelationshipCount: 1, failedRelationshipCount: 1 },
    "sincronização dos vínculos falhou",
  ],
] as const)("não emite uma lista parcial (%s)", (state, message) => {
  const source = { ...props.source, ...state };
  render(<AgendaReportCard {...props} source={source} />);
  expect(screen.getByRole("status")).toHaveTextContent(message);
  expect(exportButton()).toBeDisabled();
  if (source.isDatasetApplied) {
    fireEvent.click(
      screen.getByText(
        source.pendingRelationshipCount
          ? "Sincronizar agora"
          : "Atualizar Agenda",
      ),
    );
    expect(
      source.pendingRelationshipCount
        ? source.retryRelationships
        : source.refetch,
    ).toHaveBeenCalledTimes(1);
  }
});

it("mantém filtros na falha, ignora cliques repetidos e só informa sucesso depois do download", async () => {
  render(<AgendaReportCard {...props} />);
  fireEvent.change(start(), { target: { value: "2026-11-01" } });
  const button = exportButton();
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(start()).toBeDisabled();
  expect(post).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Download iniciado/)).toBeNull();
  await act(async () => finish(null));
  expect(screen.getByRole("alert")).toHaveTextContent("tente novamente");
  expect(start()).toHaveValue("2026-11-01");
  expect(download).not.toHaveBeenCalled();
  fireEvent.click(exportButton());
  await act(async () => finish(new ArrayBuffer(10)));
  expect(api.retryVerification).toHaveBeenCalledTimes(1);
  expect(download).toHaveBeenCalledTimes(1);
  expect(download).toHaveBeenCalledWith(
    "agenda-fenasoja-realizados-desde-2026-11-01.pdf",
  );
  expect(screen.getByRole("status")).toHaveTextContent("Download iniciado");
  expect(terminate).toHaveBeenCalledTimes(2);
});

it.each([
  "logout",
  "usuário",
  "sessão",
  "organização",
  "modo",
  "papel",
  "atualização",
])("descarta a operação ao mudar %s", async (change) => {
  const view = render(<AgendaReportCard {...props} />);
  fireEvent.change(start(), { target: { value: "2026-11-01" } });
  fireEvent.click(exportButton());
  if (change === "logout") api.auth.mockReturnValue({ session: null });
  if (change === "usuário") api.auth.mockReturnValue(login("outro"));
  if (change === "sessão") api.auth.mockReturnValue(login("admin", "nova"));
  const org = { ...props.org };
  if (change === "organização") org.orgId = "nova";
  if (change === "papel") org.myRole = "gestor";
  view.rerender(
    <AgendaReportCard
      org={org}
      events={[]}
      mode={change === "modo" ? "volunteers" : "general"}
      source={{ ...props.source, isRefreshing: change === "atualização" }}
    />,
  );
  await act(async () => finish(new ArrayBuffer(10)));
  expect(terminate).toHaveBeenCalledTimes(1);
  expect(download).not.toHaveBeenCalled();
  expect(screen.queryByText("Logística")).toBeNull();
  if (screen.queryByLabelText("Data inicial") && change !== "atualização")
    expect(start()).toHaveValue("");
});

it.each(["organização", "papel", "sessão", "erro"])(
  "revalida %s depois da geração",
  async (change) => {
    if (change === "sessão")
      api.getSession.mockResolvedValue({ data: login("admin", "nova") });
    api.retryVerification.mockResolvedValue({
      isSuccess: change !== "erro",
      data: {
        role: change === "papel" ? "gestor" : "admin",
        org_id: change === "organização" ? "nova" : "org",
      },
    });
    render(<AgendaReportCard {...props} />);
    fireEvent.click(exportButton());
    await act(async () => finish(new ArrayBuffer(10)));
    expect(download).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeVisible();
  },
);
