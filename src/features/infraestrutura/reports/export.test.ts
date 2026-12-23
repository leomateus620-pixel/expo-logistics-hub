import { beforeEach, describe, expect, it, vi } from "vitest";
import { allRows, exportReport, type Run } from "./export";
import { detailBook, documentData, spreadsheet } from "./book";
import type { Extract } from "./model";

const api = vi.hoisted(() => ({
  session: vi.fn(),
  read: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: api.session } },
}));
vi.mock("../api", () => ({ read: api.read }));
vi.mock("../documents/output", async (original) => ({
  ...(await original<typeof import("../documents/output")>()),
  download: api.download,
}));

const at = "2028-12-02T15:20:00Z";
const scope = {
  id: "context-a",
  user: "user-a",
  project_id: "p",
  edition: 2028,
  intake: true,
  rights: ["view"],
};
const extract: Extract = {
  columns: ["Protocolo", "Serviço"],
  rows: [{ id: "abc", link: null, cells: ["INF-2028-01", "=ação"] }],
  section: "received",
  clock: "Abertura",
  units: "pedidos",
  total: 1,
};
const request = (signal = new AbortController().signal): Run => ({
  scope,
  filter: { sector: "Leste" },
  slice: { section: "received" },
  mode: "resumo",
  format: "csv",
  progress: vi.fn(),
  signal,
});
const revision = (n: number) => ({
  revision: n,
  server_at: at,
  data: scope.rights,
});
const lines = (n: number) => ({ revision: n, server_at: at, data: extract });
beforeEach(() => {
  vi.resetAllMocks();
  api.session.mockResolvedValue({
    data: { session: { user: { id: scope.user } } },
  });
  api.read.mockImplementation(async (_: string, view: string) =>
    view === "revision" ? revision(1) : lines(1),
  );
});
describe("Exportação fiel ao recorte", () => {
  it("mantém a data de corte do servidor ao paginar e protege texto que parece fórmula", async () => {
    await exportReport(request());
    expect(api.read.mock.calls[1].slice(0, 3)).toEqual([
      scope.id,
      "report_lines",
      expect.objectContaining({
        as_of: at,
        section: "received",
        sector: "Leste",
        offset: 0,
      }),
    ]);
    expect(api.download).toHaveBeenCalledOnce();
    const b = detailBook({ section: "received" }, extract);
    const csv = spreadsheet(
      { edition: scope.edition, at, revision: 1, filter: {} },
      b,
    );
    expect(csv).toContain('"INF-2028-01";"\'=ação"');
  });
  it("repete a coleta inteira uma única vez em caso de revisão concorrente", async () => {
    api.read
      .mockResolvedValueOnce(revision(1))
      .mockResolvedValueOnce(lines(2))
      .mockResolvedValueOnce(revision(2))
      .mockResolvedValueOnce(lines(2))
      .mockResolvedValueOnce(revision(2));
    await exportReport(request());
    expect(api.read).toHaveBeenCalledTimes(5);
    expect(api.download).toHaveBeenCalledOnce();
  });
  it("recusa páginas truncadas e revisões inconsistentes", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce({ revision: 1, data: { ...extract, total: 2 } })
      .mockResolvedValueOnce({
        revision: 1,
        data: { ...extract, total: 2, rows: [] },
      });
    await expect(allRows({}, 1, fetch, vi.fn())).rejects.toThrow(/mudaram/);
    expect(fetch.mock.calls[1][0].offset).toBe(1);
    api.read
      .mockResolvedValueOnce(revision(1))
      .mockResolvedValueOnce(lines(2))
      .mockResolvedValueOnce(revision(2))
      .mockResolvedValueOnce(lines(3));
    await expect(exportReport(request())).rejects.toThrow(/mudaram/);
    expect(api.download).not.toHaveBeenCalled();
  });
  it("impede o download após uma troca de usuário antes de salvar", async () => {
    api.session.mockResolvedValue({
      data: { session: { user: { id: "user-b" } } },
    });
    await expect(exportReport(request())).rejects.toThrow(/sessão mudou/);
    expect(api.download).not.toHaveBeenCalled();
  });
  it("interrompe o arquivo se o contexto é desmontado durante a última leitura", async () => {
    const controller = new AbortController();
    api.read
      .mockResolvedValueOnce(revision(1))
      .mockResolvedValueOnce(lines(1))
      .mockImplementationOnce(async () => {
        controller.abort();
        return revision(1);
      });
    await expect(
      exportReport(request(controller.signal)),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(api.download).not.toHaveBeenCalled();
  });
  it("impede o download se o perfil perder acesso ao extrato", async () => {
    api.read
      .mockResolvedValueOnce(revision(1))
      .mockResolvedValueOnce(lines(1))
      .mockResolvedValueOnce({ ...revision(1), data: [] });
    await expect(exportReport(request())).rejects.toThrow(/permissões mudaram/);
    expect(api.download).not.toHaveBeenCalled();
  });
  it("repete o identificador em grupos de colunas e evita partes vazias", () => {
    const wide = {
      ...extract,
      columns: Array.from({ length: 16 }, (_, i) => "Campo " + i),
      rows: [
        {
          id: "a",
          link: null,
          cells: Array.from({ length: 16 }, (_, i) => "Dado " + i),
        },
      ],
    };
    const doc = (data: Extract) =>
      documentData(
        { edition: scope.edition, at, revision: 1, filter: {} },
        detailBook({ section: "received" }, data),
      );
    const tables = doc(wide).sections.filter((s) => s.rows);
    expect(tables).toHaveLength(3);
    expect(
      tables.every(
        (s) => s.rows![0][0] === "1. Dado 0" && s.columns!.length <= 7,
      ),
    ).toBe(true);
    expect(
      doc({ ...wide, total: 0, rows: [] }).sections.filter((s) =>
        s.text?.includes("Nenhum registro"),
      ),
    ).toHaveLength(1);
  });
});
