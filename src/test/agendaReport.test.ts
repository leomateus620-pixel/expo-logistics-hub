import { describe, expect, it, vi } from "vitest";
import { adaptCronogramaEvent } from "@/components/cronograma-eventos/modelAdapter";
import type { CronogramaEvent } from "@/components/cronograma-eventos/types";
import {
  emptyReportFilters,
  indexAgendaReport,
  reportDocument,
  reportFilename,
  selectAgendaReport,
  type ReportFilters,
} from "@/components/cronograma-eventos/dashboard/agendaReport";
import {
  fetchCronogramaDatasetForOrg,
  mergeOfficialSeedWithDb,
} from "@/hooks/useCronogramaEventos";
import { filterCronogramaAgendaMode } from "@/lib/cronograma-agenda-mode";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));

const base: CronogramaEvent = {
  id: "a",
  date: "2026-11-30",
  endDate: "2026-12-02",
  year: 2026,
  title: "Vistoria",
  startTime: "09:30",
  category: "logistica",
  kind: "meeting",
  priority: "medium",
  status: "completed",
  summary: "nota privada",
  location: "SALA DOS VOLUNTÁRIOS",
  locationCode: "casa_fenasoja",
  updatedAt: "2027-02-14",
  commissionsRel: [
    {
      commissionSlug: "recepcao",
      commissionName: "Recepção",
      commissionId: "r",
    },
    {
      commissionSlug: "logistica",
      commissionName: "Logística",
      commissionId: "l",
      isPrimary: true,
    },
  ],
};

function select(
  events: CronogramaEvent[],
  changes: Partial<ReportFilters> = {},
) {
  const index = indexAgendaReport(events);
  const filters = { ...emptyReportFilters, ...changes };
  const { rows, invalid } = selectAgendaReport(index, filters);
  return {
    ids: rows.map((row) => row.event.id),
    invalid,
    index,
    doc: reportDocument(index, rows, filters),
  };
}

describe("Agenda FENASOJA • eventos realizados", () => {
  it("inclui só conclusões, preserva homônimos e ordena data, hora, título, ID e sem data", () => {
    const excluded = (
      [
        "planned",
        "cancelled",
        "rescheduled",
        "overdue",
        "blocked",
        "undated",
      ] as const
    ).map((status) => ({ ...base, id: status, status, date: "2020-01-01" }));
    const result = select([
      ...excluded,
      { ...base, id: "b" },
      base,
      base,
      { ...base, id: "c", date: null },
      { ...base, id: "d", title: "Abertura" },
      { ...base, id: "e", startTime: "08:00" },
      { ...base, id: "f", date: "2026-09-30" },
    ]);
    expect(result.ids).toEqual(["f", "e", "d", "a", "b", "c"]);
    expect(result.doc.events.at(-1)?.period).toBe("Data não informada");
  });

  it("aplica as duas comissões por identidade e nunca reaproveita o local de outro código", () => {
    const events = [
      base,
      { ...base, id: "b", locationCode: null },
      {
        ...base,
        id: "c",
        date: "2026-11-01",
        endDate: null,
      },
    ];
    const day = {
      location: "code:casa_fenasoja",
      from: "2026-12-01",
      to: "2026-12-01",
    };
    for (const commission of ["id:l", "id:r"]) {
      const result = select(events, { commission, ...day });
      expect(result.ids).toEqual(["a"]);
      expect(result.doc.events[0].fields).toContainEqual([
        "Comissões",
        "Logística · Recepção",
      ]);
      expect(result.doc.events[0].period).toBe(
        "30 de novembro de 2026 · 09:30 até 02 de dezembro de 2026",
      );
    }
    expect(
      select(filterCronogramaAgendaMode(events, "volunteers")).ids,
    ).toEqual(["b"]);
    expect(select(events, { from: "2026-12-02" }).ids).toEqual(["a", "b"]);
    expect(select(events, { to: "2026-11-30" }).ids).toEqual(["c", "a", "b"]);
    expect(select(events, { from: "2026-12-03" }).ids).toEqual([]);
    expect(
      select(events, { from: "2026-12-03", to: "2026-12-01" }).invalid,
    ).toBe(true);
    expect(select([{ ...base, date: null }], { to: "2027-01-01" }).ids).toEqual(
      [],
    );
    expect(select(events, { from: "2026-12-03" }).doc.summary[0][1]).toBe(
      "A partir de 03/12/2026",
    );
    expect(select(events, { to: "2026-12-03" }).doc.summary[0][1]).toBe(
      "Até 03/12/2026",
    );
    expect(reportFilename(emptyReportFilters)).toBe(
      "agenda-fenasoja-realizados-todo-periodo.pdf",
    );
  });

  it("normaliza só nomes completos, mantém a grafia histórica e oferece os ausentes", () => {
    const old = {
      ...base,
      locationCode: null,
      commissionsRel: [],
      location: "Auditório São José",
    };
    const events = [
      old,
      { ...old, id: "b", location: "AUDITORIO  SAO JOSE" },
      { ...old, id: "c", location: "Auditório São José Sul" },
      { ...old, id: "d", location: "" },
    ];
    const { index } = select(events);
    expect(index.locations).toHaveLength(3);
    expect(index.locations.at(-1)?.label).toBe("Sem local informado");
    expect(index.commissions.map((c) => c.label)).toEqual([
      "Sem comissão informada",
    ]);
    const result = select(events, { location: index.locations[0].key });
    expect(result.ids).toEqual(["a", "b"]);
    expect(result.doc.events[0].fields[0]).toEqual([
      "Local",
      "Auditório São José",
    ]);
    expect(
      select(events, { commission: "none", location: "none" }).ids,
    ).toEqual(["d"]);
  });

  it("inclui os vínculos próprios do subevento sem exportar contatos, plano privado ou notificações", () => {
    const person = { personId: "p1", name: "Inês D’Ávila", isPrimary: true };
    const result = select(
      [
        {
          ...base,
          notifyAllCommissionMembers: true,
          linkedCommissions: [{ slug: "antiga", name: "Removida" }],
          responsiblesRel: [
            { userId: "co", name: "José", role: "Corresponsável" },
            person,
            person,
            { userId: "a1", name: "André" },
            { userId: "a2", name: "André" },
            { personId: "ext", name: "Ana-Maria", responsibleType: "external" },
          ],
          subevents: [
            {
              title: "Ignorar",
              status: "cancelled",
              guests: [{ name: "Afastado" }],
            },
            {
              title: "Visita",
              commissionSlug: "ccpf",
              owner: "Érica",
              guests: [
                { id: "g", name: "Íris" },
                { id: "g", name: "Íris" },
              ],
              actions: [
                {
                  title: "privado",
                  responsibleName: "Alice",
                  notes: "telefone",
                },
              ],
              budget: [{ item: "privado", amount: 1500 }],
            },
          ],
        },
      ],
      { commission: "slug:ccpf" },
    );
    expect(result.ids).toEqual(["a"]);
    expect(result.index.commissions).toHaveLength(3);
    expect(result.doc.events[0].fields).toEqual([
      ["Local", "CASA FENASOJA"],
      ["Comissões", "Logística · Recepção"],
      ["Responsáveis", "Inês D’Ávila"],
      ["Corresponsáveis", "José"],
      ["Convidados", "André · André"],
      ["Convidados externos", "Ana-Maria"],
      ["Subevento", "Visita"],
      ["Comissões", "CCPF · Conselho Consultivo Permanente FENASOJA"],
      ["Responsáveis", "Érica"],
      ["Convidados", "Íris"],
      ["Responsáveis · Ações", "Alice"],
    ]);
    expect(JSON.stringify(result.doc)).not.toMatch(
      /privad|Removida|telefone|1500|Ignorar|Afastado|p1/,
    );
  });

  it("distingue IDs homônimos, sem inferência por trecho ou associação ambígua", () => {
    const entries = ["1", "2"].map((id) => ({
      ...base,
      id,
      commissionsRel: [{ commissionName: "Logística", commissionId: id }],
    }));
    expect(
      select(
        [...entries, { ...base, commissionsRel: [], commission: "Logística" }],
        { commission: "id:2" },
      ).ids,
    ).toEqual(["2"]);
  });

  it("limita os campos livres a dados de apresentação e mantém os acentos", () => {
    const result = select([
      {
        ...base,
        title: "Encontro 20000000-0000-4000-8000-000000000003",
        owner: "Íris Vaz <iris@example.org>",
        locationCode: null,
        location: "Salão (55) 99999-1234",
        subevents: [
          { title: "Oficina", guests: [{ name: "João CPF 000.000.000-00" }] },
        ],
      },
    ]);
    expect(result.doc.events[0].title).toBe("Encontro");
    expect(result.doc.events[0].fields).toContainEqual([
      "Responsáveis",
      "Íris Vaz",
    ]);
    expect(result.doc.events[0].fields).toContainEqual(["Local", "Salão"]);
    expect(result.doc.events[0].fields).toContainEqual(["Convidados", "João"]);
  });
});

describe("Leitura autorizada e paginada", () => {
  function fixture(
    count: number,
    failure?: "error" | "short" | "repeat" | "tombstones" | "org" | "count",
  ) {
    const offsets: Record<string, number[]> = {};
    from.mockImplementation((table: string) => {
      const tombstones = table.endsWith("tombstones");
      const total = tombstones ? 501 : count;
      return {
        select(_columns: string, options?: { count: string }) {
          return {
            eq(column: string, value: string) {
              expect([column, value]).toEqual(["org_id", "org"]);
              return this;
            },
            order: () => ({
              range(start: number, end: number) {
                (offsets[table] ??= []).push(start);
                expect(end - start).toBe(499);
                if (
                  start === 500 &&
                  failure === (tombstones ? "tombstones" : "error")
                )
                  return { error: new Error("rede") };
                const length =
                  Math.min(500, total - start) -
                  (failure === "short" && start === 500 && !tombstones ? 1 : 0);
                const data = Array.from({ length }, (_, i) => {
                  const n =
                    (failure === "repeat" && start === 500 ? 0 : start) + i + 1;
                  return tombstones
                    ? { org_id: "org", source_key: "apagado-" + n }
                    : {
                        org_id:
                          failure === "org" && n === 501 ? "other" : "org",
                        id: String(n),
                        source_key: "e-" + n,
                        title: "Encontro " + n,
                        status: "concluido",
                        has_exact_date: false,
                        start_date: "2026-11-01",
                        responsible_name: "José",
                        commission_name: "Logística",
                        commission_slug: "logistica",
                        linked_commissions: [
                          { slug: "recepcao", name: "Recepção" },
                        ],
                      };
                });
                return {
                  data,
                  count:
                    options?.count === "exact" && failure !== "count"
                      ? total
                      : null,
                  error: null,
                };
              },
            }),
          };
        },
      };
    });
    return offsets;
  }

  it("faz 500 + 500 + 5, aplica todas as exclusões e conserva nomes históricos do adaptador", async () => {
    const offsets = fixture(1005);
    const data = await fetchCronogramaDatasetForOrg("org");
    expect(offsets).toEqual({
      cronograma_eventos_full: [0, 500, 1000],
      cronograma_evento_tombstones: [0, 500],
    });
    const removed = {
      ...data.events[0],
      id: "tombstone",
      sourceKey: "apagado-501",
    };
    const merged = mergeOfficialSeedWithDb(
      [removed],
      [...data.events, removed],
      new Set(data.deletedSourceKeys),
    );
    const result = select(merged.map((event) => adaptCronogramaEvent(event)));
    expect(result.ids).toEqual(
      Array.from({ length: 1005 }, (_, i) => String(i + 1)),
    );
    expect(result.doc.events[0].fields).toContainEqual([
      "Comissões",
      "Logística · Recepção",
    ]);
    expect(result.doc.events[0].fields).toContainEqual([
      "Responsáveis",
      "José",
    ]);
    expect(result.doc.events[0].period).toBe("Data não informada");
  });

  it.each(["error", "short", "repeat", "tombstones", "org", "count"] as const)(
    "rejeita falha de página (%s)",
    async (failure) => {
      fixture(1005, failure);
      await expect(fetchCronogramaDatasetForOrg("org")).rejects.toThrow();
    },
  );
});
